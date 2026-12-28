import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ShopContextStore } from '../../core/state/shop-context.store';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { AccessPolicyApiService } from '../access/access-policy.api.service';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { InventoryApiService } from '../inventory/inventory.api.service';
import { ProductResponse } from '../inventory/inventory.models';
import { GoodsReceiptComponent } from './goods-receipt.component';
import { ProcurementDraftStore } from './procurement-draft.store';
import { ProcurementApiService } from './procurement.api';
import {
  DraftPurchaseOrderPrefill,
  GoodsReceiptResponse,
  PurchaseOrderResponse,
  ShortfallItemDto,
  VendorResponse,
} from './procurement.models';
import { PurchaseOrdersComponent } from './purchase-orders.component';
import { VendorComparisonComponent } from './vendor-comparison.component';
import { VendorsTabComponent } from './vendors-tab.component';

export type ProcurementView = 'hub' | 'quotes' | 'orders';

@Component({
  selector: 'app-procurement-page',
  standalone: true,
  imports: [
    RouterLink,
    InrCurrencyPipe,
    StatusBadgeComponent,
    PageHeaderComponent,
    VendorComparisonComponent,
    PurchaseOrdersComponent,
    GoodsReceiptComponent,
    VendorsTabComponent,
  ],
  templateUrl: './procurement-page.component.html',
  styleUrl: './procurement-page.component.css',
})
export class ProcurementPageComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  protected readonly draftStore = inject(ProcurementDraftStore);
  private readonly shopContext = inject(ShopContextStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly procurementApi = inject(ProcurementApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly accessPolicyApi = inject(AccessPolicyApiService);

  protected readonly activeView = signal<ProcurementView>('hub');
  protected readonly loading = signal(false);
  protected readonly includeDeletedVendors = signal(false);

  protected readonly vendors = signal<readonly VendorResponse[]>([]);
  protected readonly products = signal<readonly ProductResponse[]>([]);
  protected readonly shortfalls = signal<readonly ShortfallItemDto[]>([]);
  protected readonly purchaseOrders = signal<readonly PurchaseOrderResponse[]>([]);
  protected readonly goodsReceipts = signal<readonly GoodsReceiptResponse[]>([]);
  protected readonly policy = signal<ShopPolicyResponse | null>(null);

  protected readonly selectedComparisonProductId = signal<string | null>(null);
  protected readonly receiveTargetPo = signal<PurchaseOrderResponse | null>(null);

  protected readonly activePoCount = computed(
    () =>
      this.purchaseOrders().filter(
        (po) => po.status === 'PENDING_APPROVAL' || po.status === 'APPROVED',
      ).length,
  );

  protected readonly activePoTotalValue = computed(() =>
    this.purchaseOrders()
      .filter((po) => po.status === 'PENDING_APPROVAL' || po.status === 'APPROVED')
      .reduce((sum, po) => sum + po.totalAmount, 0),
  );

  protected readonly pendingApprovalCount = computed(
    () => this.purchaseOrders().filter((po) => po.status === 'PENDING_APPROVAL').length,
  );

  protected readonly approvedPoCount = computed(
    () => this.purchaseOrders().filter((po) => po.status === 'APPROVED').length,
  );

  protected readonly activeVendorCount = computed(
    () => this.vendors().filter((v) => v.active && !v.deleted).length,
  );

  protected readonly highRiskVendorCount = computed(
    () =>
      this.vendors().filter(
        (v) => v.active && !v.deleted && v.reliability?.reliabilityStatus === 'HIGH_RISK',
      ).length,
  );

  ngOnInit(): void {
    const view = this.route.snapshot?.data?.['view'] as ProcurementView | undefined;
    if (view) {
      this.activeView.set(view);
    }
    this.route.data?.subscribe((data) => {
      const nextView = data?.['view'] as ProcurementView | undefined;
      if (nextView) {
        this.activeView.set(nextView);
      }
    });

    const initialProductId = this.route.snapshot?.queryParamMap?.get('productId');
    if (initialProductId) {
      this.selectedComparisonProductId.set(initialProductId);
      if (this.activeView() === 'hub') {
        this.activeView.set('quotes');
      }
    }

    this.route.queryParamMap?.subscribe((params) => {
      const pid = params.get('productId');
      if (pid && pid !== this.selectedComparisonProductId()) {
        this.selectedComparisonProductId.set(pid);
        if (this.activeView() === 'hub') {
          this.activeView.set('quotes');
        }
      }
    });

    this.reloadAll();
  }

  protected reloadAll(): void {
    this.loading.set(true);
    forkJoin({
      vendors: this.procurementApi
        .getVendors(false, this.includeDeletedVendors())
        .pipe(catchError(() => of([] as VendorResponse[]))),
      products: this.inventoryApi
        .getProducts(false)
        .pipe(catchError(() => of([] as ProductResponse[]))),
      shortfalls: this.procurementApi
        .getShortfallComparisons()
        .pipe(catchError(() => of([] as ShortfallItemDto[]))),
      purchaseOrders: this.procurementApi
        .getPurchaseOrders()
        .pipe(catchError(() => of([] as PurchaseOrderResponse[]))),
      goodsReceipts: this.procurementApi
        .getGoodsReceipts()
        .pipe(catchError(() => of([] as GoodsReceiptResponse[]))),
      policy: this.accessPolicyApi.getPolicy().pipe(catchError(() => of(null))),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe((res) => {
        this.vendors.set(res.vendors);
        this.products.set(res.products);
        this.shortfalls.set(res.shortfalls);
        this.purchaseOrders.set(res.purchaseOrders);
        this.goodsReceipts.set(res.goodsReceipts);
        this.policy.set(res.policy);

        if (!this.selectedComparisonProductId() && res.shortfalls.length > 0) {
          this.selectedComparisonProductId.set(res.shortfalls[0]!.productId);
        }
      });
  }

  protected onIncludeDeletedChange(includeDeleted: boolean): void {
    this.includeDeletedVendors.set(includeDeleted);
    this.reloadVendorsAndShortfalls();
  }

  protected reloadVendorsAndShortfalls(): void {
    this.procurementApi
      .getVendors(false, this.includeDeletedVendors())
      .pipe(catchError(() => of([] as VendorResponse[])))
      .subscribe((list) => this.vendors.set(list));
    this.reloadShortfallsOnly();
  }

  protected reloadShortfallsOnly(): void {
    this.procurementApi
      .getShortfallComparisons()
      .pipe(catchError(() => of([] as ShortfallItemDto[])))
      .subscribe((list) => this.shortfalls.set(list));
  }

  protected handleDraftPo(prefill: DraftPurchaseOrderPrefill): void {
    this.draftStore.setPrefill(prefill);
    void this.router.navigate(['/procurement/orders']);
  }

  protected handleReceivePo(po: PurchaseOrderResponse): void {
    this.receiveTargetPo.set(po);
  }

  protected onOrdersChanged(): void {
    this.reloadAll();
    this.shopContext.refreshBadges();
  }

  protected onReceiptRecorded(): void {
    this.reloadAll();
    this.shopContext.refreshBadges();
  }
}
