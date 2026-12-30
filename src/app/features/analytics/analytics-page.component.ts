import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import {
  HorizontalBarChartComponent,
  HorizontalBarChartItem,
} from '../../shared/components/horizontal-bar-chart.component';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { MetricBarComponent, MetricBarTone } from '../../shared/metric-bar.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { AnalyticsApiService } from './analytics.api';
import {
  AnalyticsSummaryDto,
  CategoryValuationDto,
  CustomerCreditAuditDto,
  SkuTraceabilityDto,
  SkuUnitEconomicsDto,
  VendorSpendDto,
} from './analytics.models';

type SkuSortKey =
  | 'lockedCapitalDesc'
  | 'lockedCapitalAsc'
  | 'unitMarginDesc'
  | 'unitMarginAsc'
  | 'stockAsc'
  | 'skuAsc';

function finiteOrZero(val: number | null | undefined): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
}

@Component({
  selector: 'app-analytics-page',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    InrCurrencyPipe,
    MetricBarComponent,
    StatusBadgeComponent,
    PageHeaderComponent,
    AlertBannerComponent,
    HorizontalBarChartComponent,
  ],
  templateUrl: './analytics-page.component.html',
  styleUrl: './analytics-page.component.css',
})
export class AnalyticsPageComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(AnalyticsApiService);
  private readonly toastService = inject(ToastService);

  protected readonly loading = signal(false);
  protected readonly summaryError = signal<string | null>(null);
  protected readonly exportingCsv = signal(false);

  protected readonly summary = signal<AnalyticsSummaryDto | null>(null);

  protected readonly skuSearchQuery = signal('');
  protected readonly skuCategoryFilter = signal('ALL');
  protected readonly skuSortKey = signal<SkuSortKey>('lockedCapitalDesc');

  protected readonly selectedTraceProductId = signal<string | null>(null);
  protected readonly traceLoading = signal(false);
  protected readonly traceError = signal<string | null>(null);
  protected readonly traceData = signal<SkuTraceabilityDto | null>(null);

  protected readonly safeSummary = computed(() => {
    const s = this.summary();
    return {
      totalLandedValue: finiteOrZero(s?.totalLandedValue),
      totalCatalogValue: finiteOrZero(s?.totalCatalogValue),
      embeddedProfit: finiteOrZero(s?.embeddedProfit),
      portfolioMarginPct: finiteOrZero(s?.portfolioMarginPct),
      discountLeakage: finiteOrZero(s?.discountLeakage),
      totalCommittedVendorSpend: finiteOrZero(s?.totalCommittedVendorSpend),
      totalDamageLossInr: finiteOrZero(s?.totalDamageLossInr),
      totalOpenB2bExposure: finiteOrZero(s?.totalOpenB2bExposure),
      activeProductCount: s?.activeProductCount ?? 0,
      lowStockProductCount: s?.lowStockProductCount ?? 0,
    };
  });

  protected readonly sortedCategories = computed<readonly CategoryValuationDto[]>(() => {
    const list = this.summary()?.categoryValuations ?? [];
    return [...list].sort((a, b) => finiteOrZero(b.landedValue) - finiteOrZero(a.landedValue));
  });

  protected readonly maxCategoryLandedValue = computed(() => {
    const vals = this.sortedCategories().map((c) => finiteOrZero(c.landedValue));
    return vals.length > 0 ? Math.max(...vals, 1) : 1;
  });

  protected readonly vendorSpendList = computed<readonly VendorSpendDto[]>(() => {
    const list = this.summary()?.vendorSpendBreakdown ?? [];
    return [...list].sort((a, b) => finiteOrZero(b.committedSpend) - finiteOrZero(a.committedSpend));
  });

  protected readonly customerAuditList = computed<readonly CustomerCreditAuditDto[]>(() => {
    const list = this.summary()?.customerCreditAudits ?? [];
    return [...list].sort((a, b) => finiteOrZero(b.openExposure) - finiteOrZero(a.openExposure));
  });

  protected readonly skuList = computed<readonly SkuUnitEconomicsDto[]>(
    () => this.summary()?.skuUnitEconomics ?? [],
  );

  protected readonly skuCategories = computed(() => {
    const set = new Set<string>();
    for (const s of this.skuList()) {
      if (s.sportCategory) {
        set.add(s.sportCategory);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  });

  protected readonly filteredSkus = computed(() => {
    const query = this.skuSearchQuery().trim().toLowerCase();
    const cat = this.skuCategoryFilter();
    const sortKey = this.skuSortKey();

    const filtered = this.skuList().filter((sku) => {
      if (cat !== 'ALL' && sku.sportCategory !== cat) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        sku.skuCode.toLowerCase().includes(query) ||
        sku.productName.toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'lockedCapitalAsc':
          return finiteOrZero(a.lockedCapital) - finiteOrZero(b.lockedCapital);
        case 'unitMarginDesc':
          return finiteOrZero(b.unitMarginPct) - finiteOrZero(a.unitMarginPct);
        case 'unitMarginAsc':
          return finiteOrZero(a.unitMarginPct) - finiteOrZero(b.unitMarginPct);
        case 'stockAsc':
          return a.availableQty - b.availableQty;
        case 'skuAsc':
          return a.skuCode.localeCompare(b.skuCode);
        case 'lockedCapitalDesc':
        default:
          return finiteOrZero(b.lockedCapital) - finiteOrZero(a.lockedCapital);
      }
    });
  });

  ngOnInit(): void {
    const initialPid = this.route.snapshot.queryParamMap.get('productId');
    this.loadSummary();

    if (initialPid) {
      this.traceSku(initialPid);
    }

    this.route.queryParamMap.subscribe((params) => {
      const pid = params.get('productId');
      if (pid && pid !== this.selectedTraceProductId()) {
        this.traceSku(pid);
      }
    });
  }

  protected loadSummary(): void {
    this.loading.set(true);
    this.summaryError.set(null);

    this.api
      .getSummary()
      .pipe(
        // [CHANGE START] Show Service Unavailable toast on analytics load failure
        catchError((err: unknown) => {
          const msg = formatApiError(err, 'Unable to load analytics executive summary.');
          this.summaryError.set(msg);
          this.toastService.error(
            'This service is currently unavailable or under maintenance. Please try again in a moment.',
            'Service Unavailable',
          );
          return of(null);
        }),
        // [CHANGE END]
        finalize(() => this.loading.set(false)),
      )
      .subscribe((data) => {
        if (data) {
          this.summary.set(data);
        }
      });
  }

  protected onExportCsv(): void {
    this.exportingCsv.set(true);
    this.api
      .exportSkuUnitEconomicsCsv()
      .pipe(finalize(() => this.exportingCsv.set(false)))
      .subscribe({
        next: (filename) => {
          this.toastService.success(`Downloaded ${filename} cleanly.`, 'CSV Exported');
        },
        error: (err: unknown) => {
          this.toastService.error(
            formatApiError(err, 'Unable to download SKU unit economics CSV.'),
          );
        },
      });
  }

  protected categorySharePct(cat: CategoryValuationDto): number {
    const total = this.safeSummary().totalLandedValue;
    if (total <= 0) {
      return 0;
    }
    const share = (finiteOrZero(cat.landedValue) / total) * 100;
    return Number.isFinite(share) ? Math.max(0, Math.min(100, share)) : 0;
  }

  protected readonly categoryShareChartItems = computed<readonly HorizontalBarChartItem[]>(() => {
    const palette = ['#059669', '#10b981', '#0284c7', '#d97706', '#475569'];
    return this.sortedCategories().map((cat, index) => {
      const share = this.categorySharePct(cat);
      return {
        label: cat.sportCategory,
        value: share,
        displayValue: `${share.toFixed(1)}%`,
        color: palette[index % palette.length] ?? '#059669',
      };
    });
  });

  protected safeCreditUtilization(cust: CustomerCreditAuditDto): number {
    if (cust.creditLimit <= 0) {
      return cust.openExposure > 0 ? 100 : 0;
    }
    const raw = Number.isFinite(cust.utilizationPct)
      ? cust.utilizationPct
      : (cust.openExposure / cust.creditLimit) * 100;
    return Number.isFinite(raw) ? Math.max(0, raw) : 0;
  }

  protected creditUtilizationTone(cust: CustomerCreditAuditDto): MetricBarTone {
    const util = this.safeCreditUtilization(cust);
    if (cust.creditLimit <= 0 && cust.openExposure > 0) {
      return 'danger';
    }
    if (util > 90) {
      return 'danger';
    }
    if (util >= 70) {
      return 'warn';
    }
    return 'primary';
  }

  protected formatUnitMarginPct(sku: SkuUnitEconomicsDto): string {
    if (!Number.isFinite(sku.sellingPrice) || sku.sellingPrice <= 0) {
      return '0.0%';
    }
    const pct = Number.isFinite(sku.unitMarginPct) ? sku.unitMarginPct : 0;
    return `${pct.toFixed(1)}%`;
  }

  protected onSkuSearchInput(event: Event): void {
    this.skuSearchQuery.set((event.target as HTMLInputElement).value);
  }

  protected onSkuCategoryChange(event: Event): void {
    this.skuCategoryFilter.set((event.target as HTMLSelectElement).value);
  }

  protected onSkuSortChange(event: Event): void {
    this.skuSortKey.set((event.target as HTMLSelectElement).value as SkuSortKey);
  }

  protected onTraceSelectChange(event: Event): void {
    const pid = (event.target as HTMLSelectElement).value;
    if (pid) {
      this.traceSku(pid);
    } else {
      this.selectedTraceProductId.set(null);
      this.traceData.set(null);
      this.traceError.set(null);
    }
  }

  protected traceSku(productId: string): void {
    this.selectedTraceProductId.set(productId);
    this.traceLoading.set(true);
    this.traceError.set(null);

    this.api
      .getSkuTraceability(productId)
      .pipe(finalize(() => this.traceLoading.set(false)))
      .subscribe({
        next: (data) => {
          this.traceData.set(data);
        },
        error: (err: unknown) => {
          this.traceData.set(null);
          this.traceError.set(
            formatApiError(err, `Unable to trace SKU ${productId}.`),
          );
        },
      });
  }
}
