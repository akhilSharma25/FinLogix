import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ShopContextStore } from '../../core/state/shop-context.store';
import { formatApiError, humanizeTechnicalCopy } from '../../core/utils/error-formatter';
import {
  HorizontalBarChartComponent,
  HorizontalBarChartItem,
} from '../../shared/components/horizontal-bar-chart.component';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { MetricBarComponent, MetricBarTone } from '../../shared/metric-bar.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { AccessPolicyApiService } from '../access/access-policy.api.service';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { AnalyticsApiService } from '../analytics/analytics.api';
import { AnalyticsSummaryDto } from '../analytics/analytics.models';
import { GovernanceApiService } from '../governance/governance.api';
import { ApprovalRequestResponse, FinancialAlertResponse } from '../governance/governance.models';
import { InventoryApiService } from '../inventory/inventory.api.service';
import { ProductResponse } from '../inventory/inventory.models';

interface WidgetState<T> {
  readonly loading: boolean;
  readonly unavailable: boolean;
  readonly data: T;
}

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    RouterLink,
    InrCurrencyPipe,
    MetricBarComponent,
    StatusBadgeComponent,
    PageHeaderComponent,
    HorizontalBarChartComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  private readonly analyticsApi = inject(AnalyticsApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly accessPolicyApi = inject(AccessPolicyApiService);
  private readonly governanceApi = inject(GovernanceApiService);
  private readonly shopContext = inject(ShopContextStore);
  private readonly toastService = inject(ToastService);

  protected readonly canViewExecutive = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT']),
  );

  protected readonly canViewShortfalls = computed(() =>
    this.authStore.hasAnyRole([
      'ROLE_SHOP_OWNER',
      'ROLE_ACCOUNTANT',
      'ROLE_STOREKEEPER',
      'ROLE_PROCUREMENT_CLERK',
    ]),
  );

  protected readonly isSalesOnly = computed(
    () =>
      this.authStore.hasRole('ROLE_SALES_OFFICER') &&
      !this.authStore.hasAnyRole([
        'ROLE_SHOP_OWNER',
        'ROLE_ACCOUNTANT',
        'ROLE_STOREKEEPER',
        'ROLE_PROCUREMENT_CLERK',
      ]),
  );

  protected readonly analyticsState = signal<WidgetState<AnalyticsSummaryDto | null>>({
    loading: false,
    unavailable: false,
    data: null,
  });

  protected readonly approvalsState = signal<WidgetState<readonly ApprovalRequestResponse[]>>({
    loading: false,
    unavailable: false,
    data: [],
  });
  protected readonly totalPendingApprovals = signal(0);

  protected readonly alertsState = signal<WidgetState<readonly FinancialAlertResponse[]>>({
    loading: false,
    unavailable: false,
    data: [],
  });
  protected readonly totalOpenAlerts = signal(0);

  protected readonly shortfallsState = signal<WidgetState<readonly ProductResponse[]>>({
    loading: false,
    unavailable: false,
    data: [],
  });

  protected readonly productsState = signal<WidgetState<readonly ProductResponse[]>>({
    loading: false,
    unavailable: false,
    data: [],
  });

  protected readonly policyState = signal<WidgetState<ShopPolicyResponse | null>>({
    loading: false,
    unavailable: false,
    data: null,
  });

  protected readonly lowStockProducts = computed(() => {
    if (this.canViewShortfalls()) {
      return this.shortfallsState().data;
    }
    return this.productsState().data.filter((p) => p.lowStock || p.availableQty < p.reorderPoint);
  });

  protected readonly shortfallSourceUnavailable = computed(() =>
    this.canViewShortfalls() ? this.shortfallsState().unavailable : this.productsState().unavailable,
  );

  protected readonly totalAvailableUnits = computed(() =>
    this.productsState().data.reduce((sum, item) => sum + item.availableQty, 0),
  );

  protected readonly criticalBufferCount = computed(
    () => this.productsState().data.filter((item) => item.availableQty <= item.safetyBuffer).length,
  );

  protected readonly categoryValuations = computed(
    () => this.analyticsState().data?.categoryValuations ?? [],
  );

  protected readonly maxCategoryLandedValue = computed(() => {
    const vals = this.categoryValuations().map((c) => c.landedValue);
    return vals.length > 0 ? Math.max(...vals, 1) : 1;
  });

  protected readonly categoryMarginChartItems = computed<readonly HorizontalBarChartItem[]>(() =>
    this.categoryValuations().map((cat) => ({
      label: cat.sportCategory,
      value: Math.max(0, Math.min(100, cat.categoryMarginPct)),
      displayValue: `${cat.categoryMarginPct.toFixed(1)}%`,
      color: '#059669',
    })),
  );

  protected readonly pendingApprovalsCount = computed(() => {
    if (!this.approvalsState().unavailable) {
      return this.totalPendingApprovals();
    }
    return this.analyticsState().data?.pendingApprovalsCount ?? 0;
  });

  protected readonly openAlertsCount = computed(() => {
    if (!this.alertsState().unavailable) {
      return this.totalOpenAlerts();
    }
    return this.analyticsState().data?.openAlertsCount ?? 0;
  });

  ngOnInit(): void {
    this.loadDashboard();
  }

  protected loadDashboard(): void {
    // [CHANGE START] Show Service Unavailable toast when any dashboard service fails
    const onServiceError = () => {
      this.toastService.error(
        'This service is currently unavailable or under maintenance. Please try again in a moment.',
        'Service Unavailable',
      );
      return of(null);
    };
    // [CHANGE END]

    const policy$ = this.accessPolicyApi.getPolicy().pipe(catchError(onServiceError));

    const shortfalls$ = this.canViewShortfalls()
      ? this.inventoryApi.getShortfalls().pipe(catchError(onServiceError))
      : of([] as ProductResponse[]);

    const products$ = !this.canViewExecutive()
      ? this.inventoryApi.getProducts(true).pipe(catchError(onServiceError))
      : of([] as ProductResponse[]);

    const analytics$ = this.canViewExecutive()
      ? this.analyticsApi.getSummary().pipe(catchError(onServiceError))
      : of(null);

    const approvals$ = this.canViewExecutive()
      ? this.governanceApi.getApprovals({ page: 0, size: 5 }).pipe(catchError(onServiceError))
      : of(null);

    const alerts$ = this.canViewExecutive()
      ? this.governanceApi.getAlerts({ page: 0, size: 5 }).pipe(catchError(onServiceError))
      : of(null);

    forkJoin({
      policy: policy$,
      shortfalls: shortfalls$,
      products: products$,
      analytics: analytics$,
      approvals: approvals$,
      alerts: alerts$,
    }).subscribe((res) => {
      this.policyState.set({
        loading: false,
        unavailable: res.policy === null,
        data: res.policy,
      });

      if (this.canViewShortfalls()) {
        this.shortfallsState.set({
          loading: false,
          unavailable: res.shortfalls === null,
          data: res.shortfalls ?? [],
        });
      }

      if (!this.canViewExecutive()) {
        this.productsState.set({
          loading: false,
          unavailable: res.products === null,
          data: res.products ?? [],
        });
      }

      if (this.canViewExecutive()) {
        this.analyticsState.set({
          loading: false,
          unavailable: res.analytics === null,
          data: res.analytics,
        });

        this.approvalsState.set({
          loading: false,
          unavailable: res.approvals === null,
          data: res.approvals?.content ?? [],
        });
        this.totalPendingApprovals.set(res.approvals?.totalElements ?? 0);

        this.alertsState.set({
          loading: false,
          unavailable: res.alerts === null,
          data: res.alerts?.content ?? [],
        });
        this.totalOpenAlerts.set(res.alerts?.totalElements ?? 0);
      }
    });
  }

  protected quickResolveAlert(alert: FinancialAlertResponse): void {
    this.governanceApi.resolveAlert(alert.alertId).subscribe({
      next: () => {
        this.toastService.success('Financial alert resolved.', alert.title);
        this.loadDashboard();
        this.shopContext.refreshBadges();
      },
      error: (err: unknown) => {
        this.toastService.error(
          formatApiError(err, 'Could not resolve alert right now.'),
          'Governance Error',
        );
      },
    });
  }

  protected humanizeThreshold(text: string): string {
    return humanizeTechnicalCopy(text);
  }

  protected shortfallTone(item: ProductResponse): MetricBarTone {
    return item.availableQty <= item.safetyBuffer ? 'danger' : 'warn';
  }

  protected categoryTone(index: number): MetricBarTone {
    const tones: readonly MetricBarTone[] = ['primary', 'accent', 'warn', 'primary'];
    return tones[index % tones.length] ?? 'primary';
  }
}
