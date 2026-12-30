import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ShopContextStore } from '../../core/state/shop-context.store';
import { roundMoney } from '../../core/utils/currency';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { AppModalComponent } from '../../shared/components/app-modal.component';
import {
  HorizontalBarChartComponent,
  HorizontalBarChartItem,
} from '../../shared/components/horizontal-bar-chart.component';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { AccessPolicyApiService } from '../access/access-policy.api.service';
import { ShopPolicyResponse, UpdateShopPolicyRequest } from '../access/access-policy.models';
import { InventoryApiService } from '../inventory/inventory.api.service';
import { ProductResponse } from '../inventory/inventory.models';
import { GovernanceApiService } from '../governance/governance.api';
import {
  AlertStatus,
  AlertType,
  FinancialAlertResponse,
  SupplyChainShockResponse,
} from '../governance/governance.models';

type AlertTypeFilter = 'ALL' | AlertType;
type AlertStatusFilter = AlertStatus | 'ALL';
type FinanceTab = 'ALL' | 'ALERTS' | 'SIMULATOR' | 'POLICY';

const INDIAN_GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

interface RepriceModalTarget {
  readonly productId: string;
  readonly skuCode: string;
  readonly productName: string;
  readonly referenceCost: number;
  readonly currentSellingPrice: number;
  readonly suggestedPrice: number;
  readonly spikeAlert: FinancialAlertResponse | null;
}

@Component({
  selector: 'app-finance-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    InrCurrencyPipe,
    StatusBadgeComponent,
    PageHeaderComponent,
    AppModalComponent,
    AlertBannerComponent,
    HorizontalBarChartComponent,
  ],
  templateUrl: './finance-page.component.html',
  styleUrl: './finance-page.component.css',
})
export class FinancePageComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  private readonly governanceApi = inject(GovernanceApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly accessPolicyApi = inject(AccessPolicyApiService);
  private readonly shopContext = inject(ShopContextStore);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  protected readonly loadingAlerts = signal(false);
  protected readonly alerts = signal<readonly FinancialAlertResponse[]>([]);
  protected readonly products = signal<readonly ProductResponse[]>([]);
  protected readonly policy = signal<ShopPolicyResponse | null>(null);
  protected readonly policyLoading = signal(false);
  protected readonly policySaving = signal(false);
  protected readonly policyError = signal<string | null>(null);
  protected readonly typeFilter = signal<AlertTypeFilter>('ALL');
  protected readonly statusFilter = signal<AlertStatusFilter>('OPEN');
  protected readonly activeTab = signal<FinanceTab>('ALL');

  protected readonly financeTabs: readonly { value: FinanceTab; label: string }[] = [
    { value: 'ALL', label: 'All Finance Sections' },
    { value: 'ALERTS', label: 'Financial Alerts & Repricing' },
    { value: 'SIMULATOR', label: 'Supply Chain Shock Simulator' },
    { value: 'POLICY', label: 'Shop Policy Guardrails' },
  ];

  protected readonly canEditPolicy = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT']),
  );

  protected readonly policyForm = this.fb.nonNullable.group({
    shopName: ['', [Validators.required]],
    shopGstin: ['', [Validators.required, Validators.pattern(INDIAN_GSTIN_PATTERN)]],
    shopAddress: [''],
    currency: ['INR', [Validators.required]],
    poApprovalLimit: [0, [Validators.required, Validators.min(0)]],
    maxDiscountPct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    priceSpikeAlertPct: [0, [Validators.required, Validators.min(0)]],
    minAcceptableMarginPct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    maxVendorDefectPct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    minVendorOntimePct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
  });

  protected readonly repriceTarget = signal<RepriceModalTarget | null>(null);
  protected readonly repriceInputSnapshot = signal(0);
  protected readonly repricing = signal(false);
  protected readonly repriceError = signal<string | null>(null);

  protected readonly simulating = signal(false);
  protected readonly simError = signal<string | null>(null);
  protected readonly shockResult = signal<SupplyChainShockResponse | null>(null);
  protected readonly simDefectSnapshot = signal(10);

  protected readonly alertTypePills: readonly { value: AlertTypeFilter; label: string }[] = [
    { value: 'ALL', label: 'All Types' },
    { value: 'PRICE_SPIKE_ALERT', label: 'Price Spike' },
    { value: 'LOW_STOCK_ALERT', label: 'Low Stock' },
    { value: 'VENDOR_QUALITY_ALERT', label: 'Vendor Quality' },
    { value: 'MARGIN_EROSION_ALERT', label: 'Margin Erosion' },
  ];

  protected readonly alertStatusPills: readonly { value: AlertStatusFilter; label: string }[] = [
    { value: 'OPEN', label: 'Open' },
    { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
    { value: 'RESOLVED', label: 'Resolved' },
    { value: 'ALL', label: 'All Statuses' },
  ];

  protected readonly activeProducts = computed(() => this.products().filter((p) => p.active));

  protected readonly filteredAlerts = computed(() => {
    const type = this.typeFilter();
    return this.alerts().filter((a) => type === 'ALL' || a.alertType === type);
  });

  protected readonly repriceForm = this.fb.nonNullable.group({
    newSellingPrice: [0, [Validators.required, Validators.min(0.01)]],
  });

  protected readonly shockForm = this.fb.nonNullable.group({
    productId: [''],
    supplierInflationPct: [14.5, [Validators.required, Validators.min(0)]],
    vendorDefectPct: [10, [Validators.required, Validators.min(0)]],
    currentLandedCost: [1450, [Validators.min(0)]],
    currentSellingPrice: [2000, [Validators.min(0.01)]],
  });

  protected readonly defectRateOutOfBounds = computed(() => {
    const val = Number(this.simDefectSnapshot());
    return Number.isFinite(val) && val >= 100;
  });

  protected readonly projectedRepriceMarginPct = computed(() => {
    const target = this.repriceTarget();
    const sell = Number(this.repriceInputSnapshot());
    if (!target || !Number.isFinite(sell) || sell <= 0) {
      return 0;
    }
    return ((sell - target.referenceCost) / sell) * 100;
  });

  protected readonly marginChartBars = computed<readonly HorizontalBarChartItem[]>(() => {
    const res = this.shockResult();
    if (!res) {
      return [];
    }
    const baselineMarginPct =
      res.currentSellingPrice > 0
        ? ((res.currentSellingPrice - res.currentLandedCost) / res.currentSellingPrice) * 100
        : 0;
    const shockedMarginPct = res.erodedMarginPct;
    const postRepriceMarginPct =
      res.recommendedSellingPrice > 0
        ? ((res.recommendedSellingPrice - res.effectiveUnitCost) / res.recommendedSellingPrice) *
          100
        : 0;

    const toBar = (label: string, pct: number, positiveFill: string): HorizontalBarChartItem => ({
      label,
      value: Math.max(0, Math.min(100, pct)),
      displayValue: `${pct.toFixed(1)}%`,
      color: pct < 15 ? '#be123c' : positiveFill,
    });

    return [
      toBar('Baseline Margin', baselineMarginPct, '#64748b'),
      toBar('Shocked Margin', shockedMarginPct, '#d97706'),
      toBar('Post-Reprice', postRepriceMarginPct, '#059669'),
    ];
  });

  constructor() {
    this.shockForm.controls.vendorDefectPct.valueChanges.subscribe((val) => {
      this.simDefectSnapshot.set(Number(val));
    });
  }

  ngOnInit(): void {
    this.reloadAll();
  }

  protected reloadAll(): void {
    this.loadingAlerts.set(true);
    this.policyLoading.set(true);
    this.policyError.set(null);
    const status = this.statusFilter();
    forkJoin({
      alerts: this.governanceApi
        .getAlerts({
          status: status === 'ALL' ? null : status,
          page: 0,
          size: 100,
        })
        //**************** */
        // [CHANGE START] Show Service Unavailable toast when finance/governance services fail
        .pipe(
          catchError((err: unknown) => {
            this.toastService.error(
              formatApiError(err, 'Finance & Governance service is currently unavailable.'),
              'Service Unavailable',
            );
            return of({
              content: [] as FinancialAlertResponse[],
              page: 0,
              size: 100,
              totalElements: 0,
              totalPages: 0,
              last: true,
            });
          }),
        ),
        // [CHANGE END]
        //**************** */
      products: this.inventoryApi.getProducts(false).pipe(
        catchError(() => {
          this.toastService.error(
            'This service is currently unavailable or under maintenance. Please try again in a moment.',
            'Service Unavailable',
          );
          return of([] as ProductResponse[]);
        }),
      ),
      policy: this.accessPolicyApi.getPolicy().pipe(
        catchError(() => {
          this.toastService.error(
            'This service is currently unavailable or under maintenance. Please try again in a moment.',
            'Service Unavailable',
          );
          return of(null);
        }),
      ),
    })
      .pipe(
        finalize(() => {
          this.loadingAlerts.set(false);
          this.policyLoading.set(false);
        }),
      )
      .subscribe((res) => {
        this.alerts.set(res.alerts.content);
        this.products.set(res.products);
        if (res.policy) {
          this.policy.set(res.policy);
          this.patchPolicyForm(res.policy);
        }
        const currentPid = this.shockForm.controls.productId.value;
        if (!currentPid && res.products.length > 0) {
          const active = res.products.find((p) => p.active);
          if (active) {
            this.shockForm.patchValue({ productId: active.productId });
          }
        }
      });
  }

  protected savePolicy(): void {
    this.policyError.set(null);
    if (this.policyForm.invalid) {
      this.policyForm.markAllAsTouched();
      this.policyError.set(
        'Please verify shop GSTIN (15-char uppercase) and ensure all thresholds are >= 0 (percentages 0.00–100.00).',
      );
      return;
    }

    const raw = this.policyForm.getRawValue();
    const payload: UpdateShopPolicyRequest = {
      shopName: raw.shopName.trim(),
      shopGstin: raw.shopGstin.trim().toUpperCase(),
      shopAddress: raw.shopAddress.trim() || null,
      currency: raw.currency.trim().toUpperCase(),
      poApprovalLimit: Number(raw.poApprovalLimit),
      maxDiscountPct: Number(raw.maxDiscountPct),
      priceSpikeAlertPct: Number(raw.priceSpikeAlertPct),
      minAcceptableMarginPct: Number(raw.minAcceptableMarginPct),
      maxVendorDefectPct: Number(raw.maxVendorDefectPct),
      minVendorOntimePct: Number(raw.minVendorOntimePct),
    };

    this.policySaving.set(true);
    this.accessPolicyApi
      .updatePolicy(payload)
      .pipe(finalize(() => this.policySaving.set(false)))
      .subscribe({
        next: (saved) => {
          this.policy.set(saved);
          this.patchPolicyForm(saved);
          this.shopContext.setPolicy(saved);
          this.toastService.success('Shop policy guardrails saved.', 'Policy Updated');
        },
        error: (err: unknown) => {
          this.policyError.set(formatApiError(err, 'Failed to update shop policy.'));
        },
      });
  }

  private patchPolicyForm(p: ShopPolicyResponse): void {
    this.policyForm.reset({
      shopName: p.shopName,
      shopGstin: p.shopGstin,
      shopAddress: p.shopAddress ?? '',
      currency: p.currency,
      poApprovalLimit: p.poApprovalLimit,
      maxDiscountPct: p.maxDiscountPct,
      priceSpikeAlertPct: p.priceSpikeAlertPct,
      minAcceptableMarginPct: p.minAcceptableMarginPct,
      maxVendorDefectPct: p.maxVendorDefectPct,
      minVendorOntimePct: p.minVendorOntimePct,
    });
  }

  protected changeStatusFilter(status: AlertStatusFilter): void {
    this.statusFilter.set(status);
    this.reloadAll();
  }

  protected countActiveByType(type: AlertType): number {
    return this.alerts().filter((a) => a.alertType === type && a.status !== 'RESOLVED').length;
  }

  protected productNameFor(productId: string | null): string {
    if (!productId) {
      return '';
    }
    const product = this.products().find((p) => p.productId === productId);
    return product?.productName ?? 'Catalog Product';
  }

  protected productSkuFor(productId: string | null): string | null {
    if (!productId) {
      return null;
    }
    return this.products().find((p) => p.productId === productId)?.skuCode ?? null;
  }

  protected isCurrencyAlert(alert: FinancialAlertResponse): boolean {
    return alert.alertType === 'PRICE_SPIKE_ALERT' || alert.alertType === 'MARGIN_EROSION_ALERT';
  }

  protected formatMetricValue(alert: FinancialAlertResponse, value: number): string {
    if (alert.alertType === 'VENDOR_QUALITY_ALERT') {
      return `${value.toFixed(1)}%`;
    }
    return `${value} units`;
  }

  protected acknowledgeAlert(alert: FinancialAlertResponse): void {
    this.governanceApi.acknowledgeAlert(alert.alertId).subscribe({
      next: () => {
        this.toastService.info('Alert acknowledged.');
        this.reloadAll();
        this.shopContext.refreshBadges();
      },
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Unable to acknowledge alert.'));
      },
    });
  }

  protected resolveAlert(alert: FinancialAlertResponse): void {
    this.governanceApi.resolveAlert(alert.alertId).subscribe({
      next: () => {
        this.toastService.success('Financial alert marked resolved.');
        this.reloadAll();
        this.shopContext.refreshBadges();
      },
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Unable to resolve alert.'));
      },
    });
  }

  protected openRepriceFromAlert(alert: FinancialAlertResponse): void {
    if (!alert.productId) {
      return;
    }
    const product = this.products().find((p) => p.productId === alert.productId);
    const baseCost = Number(alert.oldValue ?? product?.landedCost ?? 0);
    const spikeCost = Number(alert.newValue ?? product?.landedCost ?? baseCost);
    const currentSell = Number(product?.sellingPrice ?? 0);

    let suggested = currentSell;
    if (spikeCost > 0) {
      const rawRatio =
        currentSell > 0 && currentSell > baseCost ? (currentSell - baseCost) / currentSell : 0.25;
      const ratio = rawRatio > 0 && rawRatio < 1 ? Math.min(rawRatio, 0.95) : 0.25;
      suggested = Math.max(currentSell, roundMoney(spikeCost / (1 - ratio)));
    }

    this.openRepriceModal({
      productId: alert.productId,
      skuCode: product?.skuCode ?? alert.productId,
      productName: product?.productName ?? 'Catalog Product',
      referenceCost: spikeCost > 0 ? spikeCost : baseCost,
      currentSellingPrice: currentSell,
      suggestedPrice: suggested > 0 ? suggested : 1,
      spikeAlert: alert,
    });
  }

  protected applyRecommendedPrice(res: SupplyChainShockResponse): void {
    if (!res.productId) {
      return;
    }
    const product = this.products().find((p) => p.productId === res.productId);
    this.openRepriceModal({
      productId: res.productId,
      skuCode: res.skuCode,
      productName: product?.productName ?? res.skuCode,
      referenceCost: res.effectiveUnitCost,
      currentSellingPrice: res.currentSellingPrice,
      suggestedPrice: res.recommendedSellingPrice,
      spikeAlert: null,
    });
  }

  protected onRepricePriceInput(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.repriceInputSnapshot.set(val);
  }

  protected closeRepriceModal(): void {
    this.repriceTarget.set(null);
    this.repriceError.set(null);
  }

  protected submitReprice(): void {
    const target = this.repriceTarget();
    if (!target) {
      return;
    }
    this.repriceError.set(null);
    const newPrice = Number(this.repriceForm.controls.newSellingPrice.value);
    if (!Number.isFinite(newPrice) || newPrice <= 0) {
      this.repriceError.set('New selling price must be strictly greater than ₹0.00.');
      return;
    }

    this.repricing.set(true);
    this.governanceApi
      .repriceProduct(target.productId, roundMoney(newPrice))
      .pipe(finalize(() => this.repricing.set(false)))
      .subscribe({
        next: (resp) => {
          this.toastService.success(
            `${resp.skuCode} repriced to ₹${resp.newSellingPrice.toFixed(2)} (${resp.resolvedAlertCount} spike alert(s) resolved).`,
          );
          this.closeRepriceModal();
          this.reloadAll();
          this.shopContext.refreshBadges();
        },
        error: (err: unknown) => {
          this.repriceError.set(formatApiError(err, 'Unable to reprice product.'));
        },
      });
  }

  protected onSimProductChange(): void {
    this.simError.set(null);
    const pid = this.shockForm.controls.productId.value;
    const product = this.products().find((p) => p.productId === pid);
    if (product) {
      this.shockForm.patchValue({
        currentLandedCost: product.landedCost ?? 0,
        currentSellingPrice: product.sellingPrice,
      });
    }
  }

  protected runShockSimulation(): void {
    this.simError.set(null);
    const raw = this.shockForm.getRawValue();
    const inflationPct = Number(raw.supplierInflationPct);
    const defectPct = Number(raw.vendorDefectPct);

    if (!Number.isFinite(inflationPct) || inflationPct < 0) {
      this.simError.set('Supplier inflation % must be zero or positive.');
      return;
    }
    if (!Number.isFinite(defectPct) || defectPct < 0 || defectPct >= 100) {
      this.simError.set(
        'Vendor defect rate must be >= 0% and strictly < 100% (100% defect prevents division by zero).',
      );
      return;
    }

    const useProduct = raw.productId.trim().length > 0;
    if (!useProduct) {
      if (Number(raw.currentLandedCost) < 0 || Number(raw.currentSellingPrice) <= 0) {
        this.simError.set(
          'Custom simulation requires non-negative landed cost and positive selling price.',
        );
        return;
      }
    }

    this.simulating.set(true);
    this.governanceApi
      .simulateShock({
        productId: useProduct ? raw.productId : null,
        supplierInflationPct: inflationPct,
        vendorDefectPct: defectPct,
        currentLandedCost: useProduct ? null : Number(raw.currentLandedCost),
        currentSellingPrice: useProduct ? null : Number(raw.currentSellingPrice),
      })
      .pipe(finalize(() => this.simulating.set(false)))
      .subscribe({
        next: (result) => {
          this.shockResult.set(result);
        },
        error: (err: unknown) => {
          this.simError.set(formatApiError(err, 'Unable to run supply chain shock simulation.'));
        },
      });
  }

  private openRepriceModal(target: RepriceModalTarget): void {
    this.repriceError.set(null);
    this.repriceTarget.set(target);
    this.repriceForm.reset({ newSellingPrice: target.suggestedPrice });
    this.repriceInputSnapshot.set(target.suggestedPrice);
  }
}
