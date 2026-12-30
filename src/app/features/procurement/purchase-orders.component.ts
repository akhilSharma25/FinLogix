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
import { AuthStore } from '../../core/auth/auth.store';
import { formatInr, roundMoney } from '../../core/utils/currency';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { AppModalComponent } from '../../shared/components/app-modal.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { ProductResponse } from '../inventory/inventory.models';
import { ProcurementApiService } from './procurement.api';
import {
  CreatePurchaseOrderItemRequest,
  DraftPurchaseOrderPrefill,
  PurchaseOrderResponse,
  PurchaseOrderStatus,
  VendorResponse,
} from './procurement.models';

type PoStatusFilter = 'ALL' | PurchaseOrderStatus;

interface GuardrailPreview {
  readonly requiresApproval: boolean;
  readonly primaryReasonLabel: string | null;
  readonly triggers: readonly string[];
  readonly spikedLineIndexes: ReadonlySet<number>;
}

interface PoFormSnapshot {
  readonly vendorId: string;
  readonly expectedDeliveryDate: string;
  readonly items: readonly {
    readonly productId: string;
    readonly orderedQty: number;
    readonly unitPrice: number;
    readonly baselinePrice: number | null;
  }[];
}

function addDaysIso(days: number): string {
  const dt = new Date(Date.now() + Math.max(0, days) * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

@Component({
  selector: 'app-purchase-orders-tab',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    InrCurrencyPipe,
    StatusBadgeComponent,
    AppModalComponent,
    AlertBannerComponent,
  ],
  templateUrl: './purchase-orders.component.html',
  styleUrl: './purchase-orders.component.css',
})
export class PurchaseOrdersComponent implements OnChanges {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(ProcurementApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  readonly purchaseOrders = input.required<readonly PurchaseOrderResponse[]>();
  readonly vendors = input.required<readonly VendorResponse[]>();
  readonly products = input.required<readonly ProductResponse[]>();
  readonly policy = input<ShopPolicyResponse | null>(null);
  readonly loading = input<boolean>(false);
  readonly draftPrefill = input<DraftPurchaseOrderPrefill | null>(null);

  readonly draftPrefillConsumed = output<void>();
  readonly ordersChanged = output<void>();
  readonly receivePoRequested = output<PurchaseOrderResponse>();

  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<PoStatusFilter>('ALL');
  protected readonly riskyOnly = signal(false);

  protected readonly detailOrder = signal<PurchaseOrderResponse | null>(null);
  protected readonly createModalOpen = signal(false);
  protected readonly creatingPo = signal(false);
  protected readonly createError = signal<string | null>(null);

  protected readonly cancelTarget = signal<PurchaseOrderResponse | null>(null);
  protected readonly cancellingPo = signal(false);
  protected readonly cancelError = signal<string | null>(null);
  protected readonly quickAddProductId = signal('');

  protected readonly formSnapshot = signal<PoFormSnapshot>({
    vendorId: '',
    expectedDeliveryDate: addDaysIso(7),
    items: [],
  });

  protected readonly statusPills: readonly { label: string; value: PoStatusFilter }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'Pending Approval', value: 'PENDING_APPROVAL' },
    { label: 'Approved', value: 'APPROVED' },
    { label: 'Received', value: 'RECEIVED' },
    { label: 'Rejected', value: 'REJECTED' },
    { label: 'Cancelled', value: 'CANCELLED' },
  ];

  protected readonly canCreatePo = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_PROCUREMENT_CLERK']),
  );

  protected readonly canCancelPo = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT', 'ROLE_PROCUREMENT_CLERK']),
  );

  protected readonly canReceivePo = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_STOREKEEPER']),
  );

  protected readonly activeVendors = computed(() =>
    this.vendors().filter((v) => v.active && !v.deleted),
  );

  protected readonly activeProducts = computed(() =>
    this.products().filter((p) => p.active),
  );

  protected readonly filteredOrders = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const st = this.statusFilter();
    const onlyRisky = this.riskyOnly();

    return this.purchaseOrders().filter((po) => {
      const vName = this.vendorName(po.vendorId).toLowerCase();
      const matchesQuery =
        !query || po.poNumber.toLowerCase().includes(query) || vName.includes(query);
      const matchesStatus = st === 'ALL' || po.status === st;
      const matchesRisky = !onlyRisky || po.riskyVendorOrder;
      return matchesQuery && matchesStatus && matchesRisky;
    });
  });

  protected readonly poGrandTotal = computed(() => {
    const snap = this.formSnapshot();
    let total = 0;
    for (const line of snap.items) {
      const qty = Number(line.orderedQty) || 0;
      const price = Number(line.unitPrice) || 0;
      if (qty > 0 && price > 0) {
        total += qty * price;
      }
    }
    return roundMoney(total);
  });

  protected readonly guardrailPreview = computed<GuardrailPreview>(() => {
    const snap = this.formSnapshot();
    const policy = this.policy();
    const vendor = this.activeVendors().find((v) => v.vendorId === snap.vendorId);
    const total = this.poGrandTotal();

    const relStatus = vendor?.reliability?.reliabilityStatus;
    const isRiskyVendor =
      relStatus === 'HIGH_RISK' ||
      (policy !== null &&
        vendor?.reliability != null &&
        vendor.reliability.deliveredOrders > 0 &&
        (vendor.reliability.defectRatePct > policy.maxVendorDefectPct ||
          vendor.reliability.onTimeRatePct < policy.minVendorOntimePct));

    const spikedSet = new Set<number>();
    if (policy !== null) {
      snap.items.forEach((line, index) => {
        const product = this.products().find((p) => p.productId === line.productId);
        const baseline =
          line.baselinePrice !== null && line.baselinePrice !== undefined && String(line.baselinePrice) !== ''
            ? Number(line.baselinePrice)
            : (product?.landedCost ?? 0);
        const unitPrice = Number(line.unitPrice) || 0;
        if (baseline > 0 && unitPrice > 0) {
          const spikePct = ((unitPrice - baseline) / baseline) * 100;
          if (spikePct > policy.priceSpikeAlertPct) {
            spikedSet.add(index);
          }
        }
      });
    }

    const isPriceSpike = spikedSet.size > 0;
    const isLimitExceeded = policy !== null && total > policy.poApprovalLimit;

    const triggers: string[] = [];
    if (isRiskyVendor) {
      triggers.push(
        'Approval Required: This supplier has a high defect or late-delivery history, so the Shop Owner or Accountant will need to approve this order.',
      );
    }
    if (isPriceSpike && policy) {
      triggers.push(
        `Price Notice: One or more items are priced more than ${policy.priceSpikeAlertPct.toFixed(1)}% above the normal cost threshold. Finance will be alerted to review selling prices.`,
      );
    }
    if (isLimitExceeded && policy) {
      const limitFmt = formatInr(policy.poApprovalLimit);
      const totalFmt = formatInr(total);
      triggers.push(
        `Amount Limit: The order total (${totalFmt}) is above the ${limitFmt} auto-approval limit.`,
      );
    }

    const primaryReasonLabel: string | null = isRiskyVendor
      ? 'High-risk supplier'
      : isPriceSpike
        ? 'Price increase above baseline'
        : isLimitExceeded
          ? 'Order total exceeds limit'
          : null;

    return {
      requiresApproval: isRiskyVendor || isPriceSpike || isLimitExceeded,
      primaryReasonLabel,
      triggers,
      spikedLineIndexes: spikedSet,
    };
  });

  protected readonly poForm = this.fb.group({
    vendorId: this.fb.nonNullable.control('', [Validators.required]),
    expectedDeliveryDate: this.fb.nonNullable.control(addDaysIso(7), [Validators.required]),
    items: this.fb.array<FormGroup>([]),
  });

  protected readonly cancelForm = this.fb.nonNullable.group({
    cancelReason: ['', [Validators.required]],
  });

  constructor() {
    this.poForm.valueChanges.subscribe(() => {
      this.syncSnapshot();
    });
  }

  get itemControls(): FormGroup[] {
    return this.itemsArray.controls as FormGroup[];
  }

  private get itemsArray(): FormArray {
    return this.poForm.controls.items;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ('draftPrefill' in changes) {
      const prefill = this.draftPrefill();
      if (prefill) {
        this.openCreatePoModal(prefill);
        this.draftPrefillConsumed.emit();
      }
    }
  }

  protected onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected isCancellable(status: PurchaseOrderStatus): boolean {
    return status === 'PENDING_APPROVAL' || status === 'APPROVED';
  }

  protected vendorName(vendorId: string): string {
    return this.vendors().find((v) => v.vendorId === vendorId)?.legalName ?? vendorId;
  }

  protected productSku(productId: string): string {
    return this.products().find((p) => p.productId === productId)?.skuCode ?? productId;
  }

  protected productName(productId: string): string {
    return this.products().find((p) => p.productId === productId)?.productName ?? '';
  }

  protected lineTotalAt(index: number): number {
    const line = this.formSnapshot().items[index];
    if (!line) {
      return 0;
    }
    const qty = Number(line.orderedQty) || 0;
    const price = Number(line.unitPrice) || 0;
    return qty > 0 && price > 0 ? roundMoney(qty * price) : 0;
  }

  protected openDetailDrawer(poId: string): void {
    this.api.getPurchaseOrderById(poId).subscribe({
      next: (po) => this.detailOrder.set(po),
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Unable to load PO detail.'));
      },
    });
  }

  protected openCreatePoModal(prefill?: DraftPurchaseOrderPrefill): void {
    this.createError.set(null);
    this.quickAddProductId.set('');
    this.itemsArray.clear();

    if (prefill) {
      const product = this.products().find((p) => p.productId === prefill.productId);
      this.poForm.patchValue({
        vendorId: prefill.vendorId,
        expectedDeliveryDate: addDaysIso(prefill.leadTimeDays),
      });
      this.itemsArray.push(
        this.buildLineGroup(
          prefill.productId,
          prefill.orderedQty,
          prefill.quotedUnitPrice,
          product?.landedCost ?? null,
        ),
      );
    } else {
      this.poForm.patchValue({
        vendorId: '',
        expectedDeliveryDate: addDaysIso(7),
      });
      this.itemsArray.push(this.buildLineGroup('', 10, 0, null));
    }

    this.syncSnapshot();
    this.createModalOpen.set(true);
  }

  protected closeCreatePoModal(): void {
    this.createModalOpen.set(false);
    this.createError.set(null);
  }

  protected friendlyReliability(status: string | null | undefined): string {
    switch (status) {
      case 'RELIABLE':
        return 'Reliable';
      case 'WATCHLIST':
        return 'Watchlist';
      case 'HIGH_RISK':
        return 'High Risk';
      default:
        return 'New Supplier';
    }
  }

  protected onQuickAddProductSelect(event: Event): void {
    this.quickAddProductId.set((event.target as HTMLSelectElement).value);
  }

  protected quickAddSelectedProduct(): void {
    const productId = this.quickAddProductId();
    if (!productId) {
      this.addLineItem();
      return;
    }
    const product = this.activeProducts().find((p) => p.productId === productId);
    if (!product) {
      return;
    }

    const existingIdx = this.itemsArray.controls.findIndex(
      (ctrl) => String(ctrl.get('productId')?.value ?? '') === productId,
    );
    if (existingIdx >= 0) {
      const existing = this.itemsArray.at(existingIdx) as FormGroup;
      const nextQty = Math.max(1, Math.trunc(Number(existing.get('orderedQty')?.value ?? 0)) + 1);
      existing.patchValue({ orderedQty: nextQty });
      this.syncSnapshot();
      this.toastService.info(`Updated ${product.productName} quantity to ${nextQty}.`);
      return;
    }

    const emptyIdx = this.itemsArray.controls.findIndex(
      (ctrl) => !String(ctrl.get('productId')?.value ?? ''),
    );
    if (emptyIdx >= 0) {
      const emptyGroup = this.itemsArray.at(emptyIdx) as FormGroup;
      emptyGroup.patchValue({
        productId,
        orderedQty: 1,
        unitPrice: product.landedCost ?? 0,
        baselinePrice: product.landedCost ?? null,
      });
    } else {
      this.itemsArray.push(
        this.buildLineGroup(productId, 1, product.landedCost ?? 0, product.landedCost ?? null),
      );
    }
    this.syncSnapshot();
  }

  protected addLineItem(): void {
    this.itemsArray.push(this.buildLineGroup('', 10, 0, null));
    this.syncSnapshot();
  }

  protected adjustLineQty(index: number, delta: number): void {
    const grp = this.itemsArray.at(index) as FormGroup | undefined;
    const qtyCtrl = grp?.get('orderedQty');
    if (!grp || !qtyCtrl) {
      return;
    }
    const rawVal = Number(qtyCtrl.value);
    const current = Number.isFinite(rawVal) && rawVal >= 1 ? Math.trunc(rawVal) : 1;
    const next = Math.max(1, current + delta);
    qtyCtrl.setValue(next);
    qtyCtrl.markAsDirty();
    qtyCtrl.markAsTouched();
    this.syncSnapshot();
  }

  protected removeLineItem(index: number): void {
    if (this.itemsArray.length <= 1) {
      return;
    }
    this.itemsArray.removeAt(index);
    this.syncSnapshot();
  }

  protected onLineProductChange(index: number): void {
    const grp = this.itemsArray.at(index) as FormGroup;
    const productId = String(grp.get('productId')?.value ?? '');
    const product = this.products().find((p) => p.productId === productId);

    if (productId) {
      const duplicateIdx = this.itemsArray.controls.findIndex(
        (ctrl, i) => i !== index && String(ctrl.get('productId')?.value ?? '') === productId,
      );
      if (duplicateIdx >= 0) {
        const target = this.itemsArray.at(duplicateIdx) as FormGroup;
        const targetQty = Math.max(0, Math.trunc(Number(target.get('orderedQty')?.value ?? 0)));
        const addedQty = Math.max(1, Math.trunc(Number(grp.get('orderedQty')?.value ?? 1)));
        const mergedQty = targetQty + addedQty;
        target.patchValue({ orderedQty: mergedQty });
        if (this.itemsArray.length > 1) {
          this.itemsArray.removeAt(index);
        } else {
          grp.patchValue({ productId: '', orderedQty: 1, unitPrice: 0, baselinePrice: null });
        }
        this.syncSnapshot();
        this.toastService.info(
          `Merged ${product?.productName ?? 'item'} into existing row (Total qty: ${mergedQty}).`,
        );
        return;
      }
    }

    if (product && product.landedCost !== null) {
      grp.patchValue({ baselinePrice: product.landedCost });
      if (!grp.get('unitPrice')?.value) {
        grp.patchValue({ unitPrice: product.landedCost });
      }
    }
    this.syncSnapshot();
  }

  protected submitCreatePo(): void {
    this.createError.set(null);
    if (this.poForm.invalid || this.itemsArray.length === 0) {
      this.poForm.markAllAsTouched();
      this.createError.set('Select an active supplier, expected delivery date, and valid line items.');
      return;
    }

    const raw = this.poForm.getRawValue();
    const dedupMap = new Map<string, CreatePurchaseOrderItemRequest>();
    for (const ctrl of this.itemsArray.controls) {
      const val = ctrl.getRawValue();
      const pid = String(val.productId);
      const qty = Math.trunc(Number(val.orderedQty));
      const unitPrice = Number(val.unitPrice);
      const baselinePrice =
        val.baselinePrice !== null && val.baselinePrice !== '' && val.baselinePrice !== undefined
          ? Number(val.baselinePrice)
          : null;
      const existing = dedupMap.get(pid);
      if (existing) {
        dedupMap.set(pid, {
          ...existing,
          orderedQty: existing.orderedQty + qty,
        });
      } else {
        dedupMap.set(pid, {
          productId: pid,
          orderedQty: qty,
          unitPrice,
          baselinePrice,
        });
      }
    }
    const items = Array.from(dedupMap.values());

    this.creatingPo.set(true);
    this.api
      .createPurchaseOrder({
        vendorId: raw.vendorId,
        expectedDeliveryDate: raw.expectedDeliveryDate,
        items,
      })
      .pipe(finalize(() => this.creatingPo.set(false)))
      .subscribe({
        next: (created) => {
          const msg =
            created.status === 'PENDING_APPROVAL'
              ? `Purchase Order ${created.poNumber} submitted for Shop Owner / Accountant approval.`
              : `Purchase Order ${created.poNumber} was auto-approved and is ready for delivery.`;
          if (created.status === 'PENDING_APPROVAL') {
            this.toastService.warning(msg, 'Approval Required');
          } else {
            this.toastService.success(msg, 'Purchase Order Approved');
          }
          this.closeCreatePoModal();
          this.ordersChanged.emit();
        },
        error: (err: unknown) => {
          this.createError.set(formatApiError(err, 'Failed to create purchase order.'));
        },
      });
  }

  protected openCancelModal(po: PurchaseOrderResponse): void {
    this.cancelError.set(null);
    this.cancelForm.reset({ cancelReason: '' });
    this.cancelTarget.set(po);
  }

  protected closeCancelModal(): void {
    this.cancelTarget.set(null);
    this.cancelError.set(null);
  }

  protected submitCancelPo(): void {
    const target = this.cancelTarget();
    if (!target) {
      return;
    }
    const reason = this.cancelForm.controls.cancelReason.value.trim();
    if (!reason) {
      this.cancelError.set('Cancellation reason is required.');
      return;
    }

    this.cancellingPo.set(true);
    this.api
      .cancelPurchaseOrder(target.poId, reason)
      .pipe(finalize(() => this.cancellingPo.set(false)))
      .subscribe({
        next: (updated) => {
          this.toastService.info(`Purchase Order ${updated.poNumber} cancelled.`);
          if (this.detailOrder()?.poId === updated.poId) {
            this.detailOrder.set(updated);
          }
          this.closeCancelModal();
          this.ordersChanged.emit();
        },
        error: (err: unknown) => {
          this.cancelError.set(formatApiError(err, 'Unable to cancel purchase order.'));
        },
      });
  }

  private buildLineGroup(
    productId: string,
    orderedQty: number,
    unitPrice: number,
    baselinePrice: number | null,
  ): FormGroup {
    return this.fb.group({
      productId: this.fb.nonNullable.control(productId, [Validators.required]),
      orderedQty: this.fb.nonNullable.control(orderedQty, [Validators.required, Validators.min(1)]),
      unitPrice: this.fb.nonNullable.control(unitPrice, [Validators.required, Validators.min(0.01)]),
      baselinePrice: this.fb.control<number | null>(baselinePrice, [Validators.min(0)]),
    });
  }

  private syncSnapshot(): void {
    const raw = this.poForm.getRawValue();
    this.formSnapshot.set({
      vendorId: raw.vendorId,
      expectedDeliveryDate: raw.expectedDeliveryDate,
      items: (raw.items as Record<string, unknown>[]).map((item) => ({
        productId: String(item['productId'] ?? ''),
        orderedQty: Number(item['orderedQty'] ?? 0),
        unitPrice: Number(item['unitPrice'] ?? 0),
        baselinePrice:
          item['baselinePrice'] !== null &&
            item['baselinePrice'] !== undefined &&
            item['baselinePrice'] !== ''
            ? Number(item['baselinePrice'])
            : null,
      })),
    });
  }
}
