import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OperatorFunction, catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ShopContextStore } from '../../core/state/shop-context.store';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { MetricBarComponent } from '../../shared/metric-bar.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { AccessPolicyApiService } from '../access/access-policy.api.service';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { InventoryApiService } from '../inventory/inventory.api.service';
import { ProductResponse } from '../inventory/inventory.models';
import { CustomersTabComponent } from './customers-tab.component';
import { SalesDraftStore } from './sales-draft.store';
import { applyDeliveryModeRules } from './sales-order.helpers';
import { SalesApiService } from './sales.api';
import {
  CreateSalesOrderRequest,
  CustomerResponse,
  DeliveryMode,
  SalesOrderResponse,
} from './sales.models';

export type WizardStep = 1 | 2 | 3;
type CustomerClassificationFilter = 'ALL' | 'B2B' | 'WALK_IN';

@Component({
  selector: 'app-sales-wizard',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    InrCurrencyPipe,
    MetricBarComponent,
    StatusBadgeComponent,
    CustomersTabComponent,
    PageHeaderComponent,
    AlertBannerComponent,
  ],
  templateUrl: './sales-wizard.component.html',
  styleUrl: './sales-wizard.component.css',
})
export class SalesWizardComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  protected readonly draft = inject(SalesDraftStore);
  private readonly shopContext = inject(ShopContextStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly salesApi = inject(SalesApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly accessPolicyApi = inject(AccessPolicyApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  protected readonly step = signal<WizardStep>(1);
  protected readonly loading = signal(false);
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly customerGateWarning = signal<string | null>(null);
  protected readonly showCustomerManager = signal(false);
  protected readonly includeDeletedCustomers = signal(false);

  protected readonly customerQuery = signal('');
  protected readonly customerTypeFilter = signal<CustomerClassificationFilter>('ALL');
  protected readonly productQuery = signal('');
  protected readonly quickAddProductId = signal('');
  protected readonly quickAddQty = signal(1);

  protected readonly customerTypePills: readonly {
    value: CustomerClassificationFilter;
    label: string;
  }[] = [
    { value: 'ALL', label: 'All Customers' },
    { value: 'B2B', label: 'B2B Accounts' },
    { value: 'WALK_IN', label: 'Walk-In Cash' },
  ];

  protected readonly customers = signal<readonly CustomerResponse[]>([]);
  protected readonly salesOrders = signal<readonly SalesOrderResponse[]>([]);
  protected readonly products = signal<readonly ProductResponse[]>([]);
  protected readonly policy = signal<ShopPolicyResponse | null>(null);

  protected readonly termsForm = this.fb.nonNullable.group({
    deliveryMode: [this.draft.deliveryMode() as DeliveryMode, [Validators.required]],
    deliveryCharge: [this.draft.deliveryCharge(), [Validators.min(0)]],
    discountPct: [this.draft.discountPct(), [Validators.min(0), Validators.max(100)]],
  });

  protected readonly activeCustomers = computed(() => {
    const q = this.customerQuery().trim().toLowerCase();
    const typeFilter = this.customerTypeFilter();
    return this.customers().filter((c) => {
      if (c.status !== 'ACTIVE' || c.deleted) {
        return false;
      }
      if (typeFilter !== 'ALL' && c.customerType !== typeFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        c.companyName.toLowerCase().includes(q) ||
        (c.city ?? '').toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q)
      );
    });
  });

  protected readonly activeInStockProducts = computed(() =>
    this.products().filter((p) => p.active && p.availableQty > 0),
  );

  protected readonly filteredProducts = computed(() => {
    const q = this.productQuery().trim().toLowerCase();
    return this.products().filter((p) => {
      if (!p.active) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        p.skuCode.toLowerCase().includes(q) ||
        p.productName.toLowerCase().includes(q) ||
        p.sportCategory.toLowerCase().includes(q)
      );
    });
  });

  protected readonly exceedsDiscountCap = computed(() => {
    const cap = this.policy()?.maxDiscountPct ?? 0;
    return this.draft.discountPct() > cap;
  });

  protected readonly exceedsB2bCreditLimit = computed(() => {
    const c = this.draft.selectedCustomer();
    if (!c || c.customerType !== 'B2B') {
      return false;
    }
    return this.openExposureFor(c.customerId) + this.draft.netPayable() > c.creditLimit;
  });

  protected openExposureFor(customerId: string): number {
    return this.salesOrders()
      .filter(
        (so) =>
          so.customerId === customerId &&
          (so.status === 'PENDING_APPROVAL' ||
            so.status === 'AUTO_APPROVED' ||
            so.status === 'APPROVED'),
      )
      .reduce((sum, so) => sum + so.netPayable, 0);
  }

  constructor() {
    effect(
      () => {
        this.draft.selectedCustomer();
        this.applyDeliveryRules();
      },
      { allowSignalWrites: true },
    );
  }

  ngOnInit(): void {
    const s = this.route.snapshot.data?.['step'] as WizardStep | undefined;
    if (s) {
      this.step.set(s);
    }
    this.route.data.subscribe((data) => {
      const nextStep = data?.['step'] as WizardStep | undefined;
      if (nextStep) {
        this.step.set(nextStep);
      }
    });
    this.applyDeliveryRules();
    this.loadData();
  }

  protected loadData(): void {
    this.loading.set(true);
    // [CHANGE START] Show Service Unavailable toast when sales wizard services fail
    const notifyUnavailable = <T>(fallback: T): OperatorFunction<T, T> =>
      catchError(() => {
        this.toastService.error(
          'This service is currently unavailable or under maintenance. Please try again in a moment.',
          'Service Unavailable',
        );
        return of(fallback);
      });
    // [CHANGE END]

    forkJoin({
      customers: this.salesApi
        .getCustomers(false, this.includeDeletedCustomers())
        .pipe(notifyUnavailable([] as CustomerResponse[])),
      salesOrders: this.salesApi
        .getSalesOrders()
        .pipe(notifyUnavailable([] as SalesOrderResponse[])),
      products: this.inventoryApi
        .getProducts(true)
        .pipe(notifyUnavailable([] as ProductResponse[])),
      policy: this.accessPolicyApi.getPolicy().pipe(notifyUnavailable<ShopPolicyResponse | null>(null)),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe((res) => {
        this.customers.set(res.customers);
        this.salesOrders.set(res.salesOrders);
        this.products.set(res.products);
        this.policy.set(res.policy);
      });
  }

  protected onIncludeDeletedChange(includeDeleted: boolean): void {
    this.includeDeletedCustomers.set(includeDeleted);
    this.reloadCustomers();
  }

  protected reloadCustomers(): void {
    this.salesApi
      .getCustomers(false, this.includeDeletedCustomers())
      .pipe(
        catchError(() => {
          this.toastService.error(
            'This service is currently unavailable or under maintenance. Please try again in a moment.',
            'Service Unavailable',
          );
          return of([] as CustomerResponse[]);
        }),
      )
      .subscribe((list) => this.customers.set(list));
  }

  protected onCustomerSearch(event: Event): void {
    this.customerQuery.set((event.target as HTMLInputElement).value);
  }

  protected onProductSearch(event: Event): void {
    this.productQuery.set((event.target as HTMLInputElement).value);
  }

  protected pickCustomer(cust: CustomerResponse): void {
    this.customerGateWarning.set(null);
    this.draft.selectCustomer(cust);
    this.applyDeliveryRules();
  }

  protected onQuickAddProductChange(event: Event): void {
    this.quickAddProductId.set((event.target as HTMLSelectElement).value);
  }

  protected onQuickAddQtyChange(event: Event): void {
    const qty = Math.trunc(Number((event.target as HTMLInputElement).value) || 1);
    this.quickAddQty.set(Math.max(1, qty));
  }

  protected quickAddToCart(): void {
    const productId = this.quickAddProductId();
    if (!productId) {
      return;
    }
    const product = this.products().find((p) => p.productId === productId);
    if (!product || product.availableQty <= 0) {
      return;
    }
    const existingQty = this.cartQtyFor(productId);
    const requestedAdd = Math.max(1, this.quickAddQty());
    const mergedQty = Math.min(product.availableQty, existingQty + requestedAdd);
    this.draft.upsertItem({
      productId: product.productId,
      skuCode: product.skuCode,
      productName: product.productName,
      unitOfMeasure: product.unitOfMeasure,
      availableQty: product.availableQty,
      unitSellingPrice: product.sellingPrice,
      quantity: mergedQty,
    });
    if (existingQty > 0) {
      this.toastService.info(`Updated ${product.productName} quantity to ${mergedQty}.`);
    }
    this.quickAddProductId.set('');
    this.quickAddQty.set(1);
  }

  protected adjustCartItemById(productId: string, delta: number): void {
    const item = this.draft.cartItems().find((i) => i.productId === productId);
    if (!item) {
      return;
    }
    const nextQty = Math.max(0, Math.min(item.availableQty, item.quantity + delta));
    this.draft.upsertItem({ ...item, quantity: nextQty });
  }

  protected onCartRowQtyInput(productId: string, event: Event): void {
    const item = this.draft.cartItems().find((i) => i.productId === productId);
    if (!item) {
      return;
    }
    const rawVal = Number((event.target as HTMLInputElement).value);
    const bounded = Math.max(1, Math.min(item.availableQty, Math.trunc(rawVal || 1)));
    this.draft.upsertItem({ ...item, quantity: bounded });
  }

  protected cartQtyFor(productId: string): number {
    return this.draft.cartItems().find((i) => i.productId === productId)?.quantity ?? 0;
  }

  protected adjustCartQty(product: ProductResponse, delta: number): void {
    const current = this.cartQtyFor(product.productId);
    const bounded = Math.max(0, Math.min(product.availableQty, current + delta));
    this.draft.upsertItem({
      productId: product.productId,
      skuCode: product.skuCode,
      productName: product.productName,
      unitOfMeasure: product.unitOfMeasure,
      availableQty: product.availableQty,
      unitSellingPrice: product.sellingPrice,
      quantity: bounded,
    });
  }

  protected onDeliveryModeChange(): void {
    this.applyDeliveryRules();
  }

  protected syncDraftTerms(): void {
    const raw = this.termsForm.getRawValue();
    this.draft.deliveryMode.set(raw.deliveryMode);
    this.draft.deliveryCharge.set(
      raw.deliveryMode === 'SHOP_PICKUP' ? 0 : Math.max(0, Number(raw.deliveryCharge) || 0),
    );
    this.draft.discountPct.set(Math.max(0, Math.min(100, Number(raw.discountPct) || 0)));
  }

  private applyDeliveryRules(): void {
    const customer = this.draft.selectedCustomer();
    applyDeliveryModeRules(
      customer?.customerType,
      this.termsForm.controls.deliveryMode,
      this.termsForm.controls.deliveryCharge,
    );
    this.syncDraftTerms();
  }

  protected onStepNavClick(target: WizardStep, event: Event): void {
    if (target > 1 && !this.draft.selectedCustomer()) {
      event.preventDefault();
      this.step.set(1);
      this.customerGateWarning.set(
        'Please select who you are selling these goods to before moving to the next step.',
      );
    }
  }

  protected goToStep(target: WizardStep): void {
    if (target > 1 && !this.draft.selectedCustomer()) {
      this.step.set(1);
      this.customerGateWarning.set(
        'Please select who you are selling these goods to before moving to the next step.',
      );
      return;
    }
    this.customerGateWarning.set(null);
    const path =
      target === 1
        ? '/sales/new/customer'
        : target === 2
          ? '/sales/new/items'
          : '/sales/new/quotation';
    void this.router.navigate([path]);
  }

  protected resetWizard(): void {
    this.customerGateWarning.set(null);
    this.draft.reset();
    this.termsForm.reset({
      deliveryMode: 'SHOP_PICKUP',
      deliveryCharge: 0,
      discountPct: 0,
    });
    this.applyDeliveryRules();
    void this.router.navigate(['/sales/new/customer']);
  }

  protected submitOrder(): void {
    this.submitError.set(null);
    this.syncDraftTerms();

    const customer = this.draft.selectedCustomer();
    const items = this.draft.cartItems();
    if (!customer || items.length === 0) {
      this.submitError.set('Select an active customer and at least one product SKU.');
      return;
    }

    const payload: CreateSalesOrderRequest = {
      customerId: customer.customerId,
      deliveryMode: this.draft.deliveryMode(),
      deliveryCharge: this.draft.effectiveDeliveryCharge(),
      discountPct: this.draft.discountPct(),
      items: items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitSellingPrice: item.unitSellingPrice,
      })),
    };

    this.submitting.set(true);
    this.salesApi
      .createSalesOrder(payload)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (created) => {
          this.toastService.success(
            `Sales Order ${created.orderNumber} submitted.`,
            'Order Submitted',
          );
          this.draft.reset();
          this.shopContext.refreshBadges();
          void this.router.navigate(['/sales/orders']);
        },
        error: (err: unknown) => {
          this.submitError.set(formatApiError(err, 'Failed to submit sales order.'));
        },
      });
  }
}
