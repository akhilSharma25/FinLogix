import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { roundMoney } from '../../core/utils/currency';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { AppModalComponent } from '../../shared/components/app-modal.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { MetricBarComponent } from '../../shared/metric-bar.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { ProductResponse } from '../inventory/inventory.models';
import { applyDeliveryModeRules } from './sales-order.helpers';
import { SalesApiService } from './sales.api';
import {
  CreateSalesOrderItemRequest,
  CustomerResponse,
  DeliveryMode,
  SalesOrderResponse,
  SalesOrderStatus,
} from './sales.models';

type SoStatusFilter = 'ALL' | SalesOrderStatus;

interface SoFormSnapshot {
  readonly customerId: string;
  readonly deliveryMode: DeliveryMode;
  readonly deliveryCharge: number;
  readonly discountPct: number;
  readonly items: readonly {
    readonly productId: string;
    readonly quantity: number;
    readonly unitSellingPrice: number;
  }[];
}

@Component({
  selector: 'app-sales-orders-tab',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    InrCurrencyPipe,
    MetricBarComponent,
    StatusBadgeComponent,
    AppModalComponent,
    AlertBannerComponent,
  ],
  templateUrl: './sales-orders.component.html',
  styleUrl: './sales-orders.component.css',
})
export class SalesOrdersComponent {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(SalesApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  readonly salesOrders = input.required<readonly SalesOrderResponse[]>();
  readonly customers = input.required<readonly CustomerResponse[]>();
  readonly products = input.required<readonly ProductResponse[]>();
  readonly policy = input<ShopPolicyResponse | null>(null);
  readonly loading = input<boolean>(false);

  readonly ordersChanged = output<void>();

  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<SoStatusFilter>('ALL');

  protected readonly detailOrder = signal<SalesOrderResponse | null>(null);
  protected readonly createModalOpen = signal(false);
  protected readonly creatingOrder = signal(false);
  protected readonly createError = signal<string | null>(null);

  protected readonly completeTarget = signal<SalesOrderResponse | null>(null);
  protected readonly completing = signal(false);
  protected readonly completeError = signal<string | null>(null);
  protected readonly quickAddProductId = signal('');

  protected readonly canCreateSalesOrder = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT', 'ROLE_SALES_OFFICER']),
  );
  protected readonly canCompleteSale = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_SALES_OFFICER']),
  );

  protected readonly activeCustomers = computed(() =>
    this.customers().filter((c) => c.status === 'ACTIVE' && !c.deleted),
  );

  protected readonly activeProducts = computed(() =>
    this.products().filter((p) => p.active),
  );

  protected readonly statusPills: readonly { value: SoStatusFilter; label: string }[] = [
    { value: 'ALL', label: 'All' },
    { value: 'PENDING_APPROVAL', label: 'Pending Approval' },
    { value: 'AUTO_APPROVED', label: 'Auto Approved' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'COMPLETED', label: 'Completed' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: 'CANCELLED', label: 'Cancelled' },
  ];

  protected readonly filteredOrders = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const status = this.statusFilter();

    return this.salesOrders().filter((so) => {
      if (status !== 'ALL' && so.status !== status) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        so.orderNumber.toLowerCase().includes(query) ||
        this.customerName(so.customerId).toLowerCase().includes(query)
      );
    });
  });

  protected readonly soForm = this.fb.group({
    customerId: this.fb.nonNullable.control('', [Validators.required]),
    deliveryMode: this.fb.nonNullable.control<DeliveryMode>('SHOP_PICKUP', [Validators.required]),
    deliveryCharge: this.fb.nonNullable.control(0, [Validators.min(0)]),
    discountPct: this.fb.nonNullable.control(0, [Validators.min(0), Validators.max(100)]),
    items: this.fb.array<FormGroup>([]),
  });

  private readonly formSnapshot = signal<SoFormSnapshot>({
    customerId: '',
    deliveryMode: 'SHOP_PICKUP',
    deliveryCharge: 0,
    discountPct: 0,
    items: [],
  });

  protected readonly selectedCustomer = computed(() => {
    const cid = this.formSnapshot().customerId;
    return this.activeCustomers().find((c) => c.customerId === cid) ?? null;
  });

  protected readonly liveTotals = computed(() => {
    const snap = this.formSnapshot();
    const materialSubtotal = roundMoney(
      snap.items.reduce((sum, line) => {
        const qty = Number(line.quantity) || 0;
        const price = Number(line.unitSellingPrice) || 0;
        return sum + (qty > 0 && price > 0 ? qty * price : 0);
      }, 0),
    );
    const discountPct = Math.min(100, Math.max(0, Number(snap.discountPct) || 0));
    const discountAmount = roundMoney((materialSubtotal * discountPct) / 100);
    const cust = this.selectedCustomer();
    const effectiveDeliveryCharge =
      cust?.customerType === 'WALK_IN' || snap.deliveryMode === 'SHOP_PICKUP'
        ? 0
        : Math.max(0, roundMoney(Number(snap.deliveryCharge) || 0));
    const netPayable = roundMoney(materialSubtotal - discountAmount + effectiveDeliveryCharge);
    return {
      materialSubtotal,
      discountPct,
      discountAmount,
      deliveryCharge: effectiveDeliveryCharge,
      netPayable,
    };
  });

  protected readonly creditPreview = computed(() => {
    const cust = this.selectedCustomer();
    const netPayable = this.liveTotals().netPayable;
    if (!cust || cust.customerType !== 'B2B') {
      return { openExposure: 0, projectedExposure: 0, exceeded: false };
    }
    const openExposure = roundMoney(
      this.salesOrders()
        .filter(
          (so) =>
            so.customerId === cust.customerId &&
            (so.status === 'PENDING_APPROVAL' ||
              so.status === 'AUTO_APPROVED' ||
              so.status === 'APPROVED'),
        )
        .reduce((sum, so) => sum + so.netPayable, 0),
    );
    const projectedExposure = roundMoney(openExposure + netPayable);
    return {
      openExposure,
      projectedExposure,
      exceeded: projectedExposure > cust.creditLimit,
    };
  });

  protected readonly discountBreached = computed(() => {
    const policy = this.policy();
    if (!policy) {
      return false;
    }
    return this.liveTotals().discountPct > policy.maxDiscountPct;
  });

  constructor() {
    this.soForm.valueChanges.subscribe(() => {
      this.syncSnapshot();
    });
  }

  get itemControls(): FormGroup[] {
    return this.itemsArray.controls as FormGroup[];
  }

  private get itemsArray(): FormArray {
    return this.soForm.controls.items;
  }

  protected onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected isCompletable(status: SalesOrderStatus): boolean {
    return status === 'AUTO_APPROVED' || status === 'APPROVED';
  }

  protected isCancellable(status: SalesOrderStatus): boolean {
    return status === 'PENDING_APPROVAL' || status === 'AUTO_APPROVED' || status === 'APPROVED';
  }

  protected customerName(customerId: string): string {
    return this.customers().find((c) => c.customerId === customerId)?.companyName ?? customerId;
  }

  protected customerTypeLabel(customerId: string): string {
    const c = this.customers().find((cust) => cust.customerId === customerId);
    if (!c) {
      return '';
    }
    return c.customerType === 'WALK_IN' ? 'Walk-In Cash' : 'B2B Account';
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
    const qty = Number(line.quantity) || 0;
    const price = Number(line.unitSellingPrice) || 0;
    return qty > 0 && price > 0 ? roundMoney(qty * price) : 0;
  }

  protected openDetailDrawer(orderId: string): void {
    this.api.getSalesOrderById(orderId).subscribe({
      next: (so) => this.detailOrder.set(so),
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Unable to load sales order detail.'));
      },
    });
  }

  protected openCreateModal(): void {
    this.createError.set(null);
    this.quickAddProductId.set('');
    this.itemsArray.clear();
    this.soForm.reset({
      customerId: '',
      deliveryMode: 'SHOP_PICKUP',
      deliveryCharge: 0,
      discountPct: 0,
    });
    this.soForm.controls.deliveryMode.enable({ emitEvent: false });
    this.soForm.controls.deliveryCharge.setValue(0, { emitEvent: false });
    this.soForm.controls.deliveryCharge.disable({ emitEvent: false });
    this.itemsArray.push(this.buildLineGroup());
    this.syncSnapshot();
    this.createModalOpen.set(true);
  }

  protected closeCreateModal(): void {
    this.createModalOpen.set(false);
    this.createError.set(null);
  }

  protected onCustomerChange(): void {
    this.syncSnapshot();
    this.applyDeliveryRules();
    this.syncSnapshot();
  }

  protected onDeliveryModeChange(): void {
    this.applyDeliveryRules();
    this.syncSnapshot();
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
      const nextQty = Math.max(1, Math.trunc(Number(existing.get('quantity')?.value ?? 0)) + 1);
      existing.patchValue({ quantity: nextQty });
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
        quantity: 1,
        unitSellingPrice: product.sellingPrice,
      });
    } else {
      const newGroup = this.buildLineGroup();
      newGroup.patchValue({
        productId,
        quantity: 1,
        unitSellingPrice: product.sellingPrice,
      });
      this.itemsArray.push(newGroup);
    }
    this.syncSnapshot();
  }

  protected addLineItem(): void {
    this.itemsArray.push(this.buildLineGroup());
    this.syncSnapshot();
  }

  protected adjustLineQty(index: number, delta: number): void {
    const group = this.itemsArray.at(index) as FormGroup | undefined;
    if (!group) {
      return;
    }
    const current = Math.trunc(Number(group.get('quantity')?.value ?? 1)) || 1;
    group.patchValue({ quantity: Math.max(1, current + delta) });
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
    const group = this.itemsArray.at(index) as FormGroup | undefined;
    if (!group) {
      return;
    }
    const productId = String(group.get('productId')?.value ?? '');
    const product = this.products().find((p) => p.productId === productId);

    if (productId) {
      const duplicateIdx = this.itemsArray.controls.findIndex(
        (ctrl, i) => i !== index && String(ctrl.get('productId')?.value ?? '') === productId,
      );
      if (duplicateIdx >= 0) {
        const target = this.itemsArray.at(duplicateIdx) as FormGroup;
        const targetQty = Math.max(0, Math.trunc(Number(target.get('quantity')?.value ?? 0)));
        const addedQty = Math.max(1, Math.trunc(Number(group.get('quantity')?.value ?? 1)));
        const mergedQty = targetQty + addedQty;
        target.patchValue({ quantity: mergedQty });
        if (this.itemsArray.length > 1) {
          this.itemsArray.removeAt(index);
        } else {
          group.patchValue({ productId: '', quantity: 1, unitSellingPrice: 0 });
        }
        this.syncSnapshot();
        this.toastService.info(
          `Merged ${product?.productName ?? 'item'} into existing row (Total qty: ${mergedQty}).`,
        );
        return;
      }
    }

    if (product) {
      group.patchValue({ unitSellingPrice: product.sellingPrice });
    }
    this.syncSnapshot();
  }

  protected submitSalesOrder(): void {
    this.createError.set(null);
    this.soForm.markAllAsTouched();
    this.syncSnapshot();

    const raw = this.soForm.getRawValue();
    if (!raw.customerId) {
      this.createError.set('Please select who you are selling these goods to before submitting.');
      return;
    }

    const dedupMap = new Map<string, CreateSalesOrderItemRequest>();
    for (const row of raw.items as Record<string, unknown>[]) {
      const productId = String(row['productId'] ?? '');
      const quantity = Math.trunc(Number(row['quantity'] ?? 0));
      const unitSellingPrice = Number(row['unitSellingPrice'] ?? 0);
      if (!productId || !Number.isFinite(quantity) || quantity < 1 || unitSellingPrice <= 0) {
        this.createError.set(
          'Every line item requires an active product, integer quantity >= 1, and positive selling price.',
        );
        return;
      }
      const existing = dedupMap.get(productId);
      if (existing) {
        dedupMap.set(productId, { ...existing, quantity: existing.quantity + quantity });
      } else {
        dedupMap.set(productId, { productId, quantity, unitSellingPrice });
      }
    }
    const mappedItems = Array.from(dedupMap.values());

    const discountPct = Number(raw.discountPct ?? 0);
    if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > 100) {
      this.createError.set('Discount percentage must be between 0% and 100%.');
      return;
    }

    const deliveryCharge = Number(raw.deliveryCharge ?? 0);
    if (!Number.isFinite(deliveryCharge) || deliveryCharge < 0) {
      this.createError.set('Delivery charge must be zero or positive.');
      return;
    }

    this.creatingOrder.set(true);
    this.api
      .createSalesOrder({
        customerId: raw.customerId,
        discountPct,
        deliveryMode: raw.deliveryMode,
        deliveryCharge: raw.deliveryMode === 'SHOP_PICKUP' ? 0 : deliveryCharge,
        items: mappedItems,
      })
      .pipe(finalize(() => this.creatingOrder.set(false)))
      .subscribe({
        next: (created) => {
          if (created.status === 'PENDING_APPROVAL') {
            this.toastService.warning(
              `Sales Order ${created.orderNumber} submitted for Shop Owner / Accountant discount approval.`,
              'Approval Required',
            );
          } else {
            this.toastService.success(
              `Sales Order ${created.orderNumber} was auto-approved and is ready to complete.`,
            );
          }
          this.closeCreateModal();
          this.ordersChanged.emit();
        },
        error: (err: unknown) => {
          this.createError.set(formatApiError(err, 'Unable to submit sales order.'));
        },
      });
  }

  protected openCompleteModal(order: SalesOrderResponse): void {
    this.completeError.set(null);
    this.completeTarget.set(order);
  }

  protected closeCompleteModal(): void {
    this.completeTarget.set(null);
    this.completeError.set(null);
  }

  protected confirmCompleteSale(): void {
    const target = this.completeTarget();
    if (!target) {
      return;
    }
    this.completing.set(true);
    this.completeError.set(null);

    this.api
      .completeSalesOrder(target.orderId)
      .pipe(finalize(() => this.completing.set(false)))
      .subscribe({
        next: (completed) => {
          this.toastService.success(
            `Order ${completed.orderNumber} completed and stock deducted cleanly.`,
          );
          if (this.detailOrder()?.orderId === completed.orderId) {
            this.detailOrder.set(completed);
          }
          this.closeCompleteModal();
          this.ordersChanged.emit();
        },
        error: (err: unknown) => {
          const msg = formatApiError(
            err,
            'Unable to complete sale due to stock or state restrictions.',
          );
          this.completeError.set(msg);
          this.toastService.error(msg);
        },
      });
  }

  protected cancelOrder(order: SalesOrderResponse): void {
    this.api.cancelSalesOrder(order.orderId).subscribe({
      next: () => {
        this.toastService.warning(`Sales Order ${order.orderNumber} cancelled.`, 'Order Cancelled');
        if (this.detailOrder()?.orderId === order.orderId) {
          this.detailOrder.set(null);
        }
        this.ordersChanged.emit();
      },
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Unable to cancel sales order.'));
      },
    });
  }

  private applyDeliveryRules(): void {
    const raw = this.soForm.getRawValue();
    const cust = this.activeCustomers().find((c) => c.customerId === raw.customerId);
    applyDeliveryModeRules(
      cust?.customerType,
      this.soForm.controls.deliveryMode,
      this.soForm.controls.deliveryCharge,
    );
  }

  private buildLineGroup(): FormGroup {
    return this.fb.group({
      productId: this.fb.nonNullable.control('', [Validators.required]),
      quantity: this.fb.nonNullable.control(1, [Validators.required, Validators.min(1)]),
      unitSellingPrice: this.fb.nonNullable.control(0, [Validators.required, Validators.min(0.01)]),
    });
  }

  private syncSnapshot(): void {
    const raw = this.soForm.getRawValue();
    this.formSnapshot.set({
      customerId: raw.customerId,
      deliveryMode: raw.deliveryMode,
      deliveryCharge: Number(raw.deliveryCharge ?? 0),
      discountPct: Number(raw.discountPct ?? 0),
      items: (raw.items as Record<string, unknown>[]).map((row) => ({
        productId: String(row['productId'] ?? ''),
        quantity: Number(row['quantity'] ?? 0),
        unitSellingPrice: Number(row['unitSellingPrice'] ?? 0),
      })),
    });
  }
}
