import { DatePipe } from '@angular/common';
import {
  Component,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { AppModalComponent } from '../../shared/components/app-modal.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { ProductResponse } from '../inventory/inventory.models';
import { ProcurementApiService } from './procurement.api';
import {
  GOODS_RECEIPT_ISSUE_TAGS,
  GoodsReceiptIssueTag,
  GoodsReceiptResponse,
  PurchaseOrderResponse,
  ReceivePurchaseOrderItemRequest,
  VendorResponse,
} from './procurement.models';

interface ReceiveLineSnapshot {
  readonly poItemId: string;
  readonly productId: string;
  readonly orderedQty: number;
  readonly receivedQty: number;
  readonly damagedQty: number;
  readonly issueTag: GoodsReceiptIssueTag;
}

function parseUtcDayMs(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return null;
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function calculateDelayDays(expectedDate: string, actualDate: string): number {
  const expMs = parseUtcDayMs(expectedDate);
  const actMs = parseUtcDayMs(actualDate);
  if (expMs === null || actMs === null) {
    return 0;
  }
  return Math.max(0, Math.round((actMs - expMs) / 86_400_000));
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

@Component({
  selector: 'app-goods-receipt-tab',
  standalone: true,
  imports: [ReactiveFormsModule, DatePipe, StatusBadgeComponent, AppModalComponent, AlertBannerComponent],
  templateUrl: './goods-receipt.component.html',
  styleUrl: './goods-receipt.component.css',
})
export class GoodsReceiptComponent implements OnChanges {
  private readonly api = inject(ProcurementApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  readonly goodsReceipts = input.required<readonly GoodsReceiptResponse[]>();
  readonly purchaseOrders = input.required<readonly PurchaseOrderResponse[]>();
  readonly vendors = input.required<readonly VendorResponse[]>();
  readonly products = input.required<readonly ProductResponse[]>();
  readonly loading = input<boolean>(false);
  readonly receiveTargetPo = input<PurchaseOrderResponse | null>(null);

  readonly receiveClosed = output<void>();
  readonly receiptRecorded = output<GoodsReceiptResponse>();

  protected readonly issueTags = GOODS_RECEIPT_ISSUE_TAGS;
  protected readonly selectedReceipt = signal<GoodsReceiptResponse | null>(null);
  protected readonly submitting = signal(false);
  protected readonly receiveError = signal<string | null>(null);

  protected readonly lineSnapshots = signal<readonly ReceiveLineSnapshot[]>([]);
  protected readonly actualDateSnapshot = signal<string>(todayIsoDate());

  protected readonly liveDelayDays = computed(() => {
    const po = this.receiveTargetPo();
    if (!po) {
      return 0;
    }
    return calculateDelayDays(po.expectedDeliveryDate, this.actualDateSnapshot());
  });

  protected readonly hasLineDamageError = computed(() =>
    this.lineSnapshots().some(
      (line) => line.receivedQty < 0 || line.damagedQty < 0 || line.damagedQty > line.receivedQty,
    ),
  );

  protected readonly totalReceived = computed(() =>
    this.lineSnapshots().reduce((sum, l) => sum + Math.max(0, l.receivedQty), 0),
  );

  protected readonly totalDamaged = computed(() =>
    this.lineSnapshots().reduce((sum, l) => sum + Math.max(0, l.damagedQty), 0),
  );

  protected readonly totalUsable = computed(() =>
    Math.max(0, this.totalReceived() - this.totalDamaged()),
  );

  protected readonly receiveForm = this.fb.group({
    receiptRefNumber: this.fb.nonNullable.control('', [Validators.required]),
    documentUrl: this.fb.nonNullable.control('', [Validators.required]),
    actualReceivedDate: this.fb.nonNullable.control(todayIsoDate(), [Validators.required]),
    remarks: this.fb.nonNullable.control(''),
    items: this.fb.array<FormGroup>([]),
  });

  constructor() {
    this.receiveForm.valueChanges.subscribe(() => {
      this.syncReceiveSnapshot();
    });
  }

  private get itemsArray(): FormArray {
    return this.receiveForm.controls.items;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ('receiveTargetPo' in changes) {
      const po = this.receiveTargetPo();
      if (po) {
        this.initReceiveForm(po);
      }
    }
  }

  protected poNumber(poId: string): string {
    return this.purchaseOrders().find((p) => p.poId === poId)?.poNumber ?? poId;
  }

  protected vendorName(vendorId: string): string {
    return this.vendors().find((v) => v.vendorId === vendorId)?.legalName ?? vendorId;
  }

  protected vendorForPo(poId: string): string {
    const po = this.purchaseOrders().find((p) => p.poId === poId);
    return po ? this.vendorName(po.vendorId) : '—';
  }

  protected productSku(productId: string): string {
    return this.products().find((p) => p.productId === productId)?.skuCode ?? productId;
  }

  protected productName(productId: string): string {
    return this.products().find((p) => p.productId === productId)?.productName ?? '';
  }

  protected itemProductLabel(poId: string, poItemId: string): string {
    const po = this.purchaseOrders().find((p) => p.poId === poId);
    const poItem = po?.items.find((i) => i.poItemId === poItemId);
    if (!poItem) {
      return poItemId;
    }
    return `${this.productSku(poItem.productId)} — ${this.productName(poItem.productId)}`;
  }

  protected sumReceived(grn: GoodsReceiptResponse): number {
    return grn.items.reduce((sum, i) => sum + i.receivedQty, 0);
  }

  protected sumDamaged(grn: GoodsReceiptResponse): number {
    return grn.items.reduce((sum, i) => sum + i.damagedQty, 0);
  }

  protected sumUsable(grn: GoodsReceiptResponse): number {
    return grn.items.reduce((sum, i) => sum + i.usableQty, 0);
  }

  protected openGrnDetail(receiptId: string): void {
    this.api.getGoodsReceiptById(receiptId).subscribe({
      next: (grn) => this.selectedReceipt.set(grn),
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Unable to load GRN details.'));
      },
    });
  }

  protected closeReceiveModal(): void {
    this.receiveError.set(null);
    this.receiveClosed.emit();
  }

  protected submitReceive(): void {
    const po = this.receiveTargetPo();
    if (!po) {
      return;
    }
    this.receiveError.set(null);

    if (this.hasLineDamageError()) {
      this.receiveError.set('Damaged quantity cannot exceed received quantity on any line item.');
      return;
    }
    if (this.receiveForm.invalid) {
      this.receiveForm.markAllAsTouched();
      this.receiveError.set('Receipt reference, document URL, and received date are required.');
      return;
    }

    const raw = this.receiveForm.getRawValue();
    const items: ReceivePurchaseOrderItemRequest[] = this.lineSnapshots().map((line) => ({
      poItemId: line.poItemId,
      receivedQty: line.receivedQty,
      damagedQty: line.damagedQty,
      issueTag: line.issueTag,
    }));

    this.submitting.set(true);
    this.api
      .receivePurchaseOrder(po.poId, {
        receiptRefNumber: raw.receiptRefNumber.trim(),
        documentUrl: raw.documentUrl.trim(),
        actualReceivedDate: raw.actualReceivedDate,
        remarks: raw.remarks.trim() || null,
        items,
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (saved) => {
          const usableAdded = this.sumUsable(saved);
          this.toastService.success(
            `GRN ${saved.receiptRefNumber} recorded (+${usableAdded} usable units added to stock).`,
            'Goods Receipt Logged',
          );
          this.receiptRecorded.emit(saved);
          this.closeReceiveModal();
        },
        error: (err: unknown) => {
          this.receiveError.set(formatApiError(err, 'Failed to record goods receipt.'));
        },
      });
  }

  private initReceiveForm(po: PurchaseOrderResponse): void {
    this.receiveError.set(null);
    this.itemsArray.clear();
    const today = todayIsoDate();
    this.receiveForm.patchValue({
      receiptRefNumber: `GRN-${po.poNumber}`,
      documentUrl: `https://victorysports.in/docs/grn/${po.poNumber.toLowerCase()}.pdf`,
      actualReceivedDate: today,
      remarks: '',
    });

    for (const item of po.items) {
      this.itemsArray.push(
        this.fb.group({
          poItemId: this.fb.nonNullable.control(item.poItemId),
          productId: this.fb.nonNullable.control(item.productId),
          orderedQty: this.fb.nonNullable.control(item.orderedQty),
          receivedQty: this.fb.nonNullable.control(item.orderedQty, [Validators.required, Validators.min(0)]),
          damagedQty: this.fb.nonNullable.control(0, [Validators.required, Validators.min(0)]),
          issueTag: this.fb.nonNullable.control<GoodsReceiptIssueTag>('NONE'),
        }),
      );
    }
    this.syncReceiveSnapshot();
  }

  private syncReceiveSnapshot(): void {
    const raw = this.receiveForm.getRawValue();
    this.actualDateSnapshot.set(raw.actualReceivedDate);
    this.lineSnapshots.set(
      (raw.items as Record<string, unknown>[]).map((row) => ({
        poItemId: String(row['poItemId'] ?? ''),
        productId: String(row['productId'] ?? ''),
        orderedQty: Math.trunc(Number(row['orderedQty'] ?? 0)),
        receivedQty: Math.trunc(Number(row['receivedQty'] ?? 0)),
        damagedQty: Math.trunc(Number(row['damagedQty'] ?? 0)),
        issueTag: (row['issueTag'] as GoodsReceiptIssueTag) ?? 'NONE',
      })),
    );
  }
}
