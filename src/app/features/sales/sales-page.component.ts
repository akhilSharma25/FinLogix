import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OperatorFunction, catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ShopContextStore } from '../../core/state/shop-context.store';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { AccessPolicyApiService } from '../access/access-policy.api.service';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { InventoryApiService } from '../inventory/inventory.api.service';
import { ProductResponse } from '../inventory/inventory.models';
import { CustomersTabComponent } from './customers-tab.component';
import { SalesDraftStore } from './sales-draft.store';
import { SalesOrdersComponent } from './sales-orders.component';
import { SalesApiService } from './sales.api';
import { CustomerResponse, SalesOrderResponse } from './sales.models';

export type SalesView = 'hub' | 'orders' | 'stock';

@Component({
  selector: 'app-sales-page',
  standalone: true,
  imports: [
    RouterLink,
    InrCurrencyPipe,
    StatusBadgeComponent,
    PageHeaderComponent,
    SalesOrdersComponent,
    CustomersTabComponent,
  ],
  templateUrl: './sales-page.component.html',
  styleUrl: './sales-page.component.css',
})
export class SalesPageComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  private readonly shopContext = inject(ShopContextStore);
  private readonly draftStore = inject(SalesDraftStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly salesApi = inject(SalesApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly accessPolicyApi = inject(AccessPolicyApiService);
  private readonly toastService = inject(ToastService);

  protected readonly activeView = signal<SalesView>('hub');
  protected readonly stockQuery = signal('');
  protected readonly loading = signal(false);
  protected readonly includeDeletedCustomers = signal(false);

  protected readonly salesOrders = signal<readonly SalesOrderResponse[]>([]);
  protected readonly customers = signal<readonly CustomerResponse[]>([]);
  protected readonly products = signal<readonly ProductResponse[]>([]);
  protected readonly policy = signal<ShopPolicyResponse | null>(null);

  protected readonly readyToCompleteCount = computed(
    () =>
      this.salesOrders().filter(
        (so) => so.status === 'AUTO_APPROVED' || so.status === 'APPROVED',
      ).length,
  );

  protected readonly pendingApprovalCount = computed(
    () => this.salesOrders().filter((so) => so.status === 'PENDING_APPROVAL').length,
  );

  protected readonly completedSalesValue = computed(() =>
    this.salesOrders()
      .filter((so) => so.status === 'COMPLETED')
      .reduce((sum, so) => sum + so.netPayable, 0),
  );

  protected readonly activeCustomerCount = computed(
    () => this.customers().filter((c) => c.status === 'ACTIVE' && !c.deleted).length,
  );

  protected readonly inStockCount = computed(
    () => this.products().filter((p) => p.active && p.availableQty > 0).length,
  );

  protected readonly filteredStockProducts = computed(() => {
    const q = this.stockQuery().trim().toLowerCase();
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

  ngOnInit(): void {
    const view = this.route.snapshot.data?.['view'] as SalesView | undefined;
    if (view) {
      this.activeView.set(view);
    }
    this.route.data.subscribe((data) => {
      const nextView = data?.['view'] as SalesView | undefined;
      if (nextView) {
        this.activeView.set(nextView);
      }
    });
    this.reloadAll();
  }

  protected onStockSearch(event: Event): void {
    this.stockQuery.set((event.target as HTMLInputElement).value);
  }

  protected quickAddToDraftAndStartSale(product: ProductResponse): void {
    this.draftStore.upsertItem({
      productId: product.productId,
      skuCode: product.skuCode,
      productName: product.productName,
      unitOfMeasure: product.unitOfMeasure,
      availableQty: product.availableQty,
      unitSellingPrice: product.sellingPrice,
      quantity: 1,
    });
    void this.router.navigate(['/sales/new/customer']);
  }

  protected onOrdersChanged(): void {
    this.reloadAll();
    this.shopContext.refreshBadges();
  }

  protected reloadAll(): void {
    this.loading.set(true);
    // [CHANGE START] Show Service Unavailable toast when sales services fail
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
        .getProducts(false)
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
}
