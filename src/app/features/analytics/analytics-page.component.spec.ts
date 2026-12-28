import { HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { ToastService } from '../../shared/toast.service';
import { AnalyticsSummaryDto, SkuTraceabilityDto } from './analytics.models';
import { AnalyticsPageComponent } from './analytics-page.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeOwnerJwt(): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000001',
      email: 'vikram@victorysports.in',
      roles: ['ROLE_SHOP_OWNER'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

const ZERO_SUMMARY: AnalyticsSummaryDto = {
  totalLandedValue: 0,
  totalCatalogValue: 0,
  embeddedProfit: 0,
  portfolioMarginPct: 0,
  discountLeakage: 0,
  totalCommittedVendorSpend: 0,
  totalDamageLossInr: 0,
  totalOpenB2bExposure: 0,
  activeProductCount: 1,
  lowStockProductCount: 0,
  openAlertsCount: 0,
  pendingApprovalsCount: 0,
  categoryValuations: [
    {
      sportCategory: 'Cricket',
      productCount: 1,
      totalUnits: 0,
      landedValue: 0,
      catalogValue: 0,
      embeddedProfit: 0,
      categoryMarginPct: 0,
    },
  ],
  vendorSpendBreakdown: [],
  customerCreditAudits: [
    {
      customerId: 'cust-zero',
      companyName: 'Zero Limit Account',
      customerType: 'B2B',
      status: 'ACTIVE',
      creditLimit: 0,
      openExposure: 0,
      remainingHeadroom: 0,
      utilizationPct: 0,
      cumulativeDiscountGranted: 0,
      openOrderCount: 0,
    },
  ],
  skuUnitEconomics: [
    {
      productId: 'prod-zero',
      skuCode: 'SPT-ZERO-01',
      productName: 'Sample Promotional Ball',
      sportCategory: 'Cricket',
      availableQty: 0,
      reorderPoint: 10,
      landedCost: 0,
      sellingPrice: 0,
      unitMarginPct: 0,
      lockedCapital: 0,
      catalogValue: 0,
      lowStock: true,
      active: true,
    },
  ],
};

const RICH_SUMMARY: AnalyticsSummaryDto = {
  totalLandedValue: 185000,
  totalCatalogValue: 265000,
  embeddedProfit: 80000,
  portfolioMarginPct: 30.19,
  discountLeakage: 4200,
  totalCommittedVendorSpend: 140000,
  totalDamageLossInr: 6500,
  totalOpenB2bExposure: 95000,
  activeProductCount: 2,
  lowStockProductCount: 1,
  openAlertsCount: 1,
  pendingApprovalsCount: 1,
  categoryValuations: [
    {
      sportCategory: 'Badminton',
      productCount: 1,
      totalUnits: 20,
      landedValue: 40000,
      catalogValue: 65000,
      embeddedProfit: 25000,
      categoryMarginPct: 38.46,
    },
    {
      sportCategory: 'Cricket',
      productCount: 1,
      totalUnits: 100,
      landedValue: 145000,
      catalogValue: 200000,
      embeddedProfit: 55000,
      categoryMarginPct: 27.5,
    },
  ],
  vendorSpendBreakdown: [
    {
      vendorId: 'v-inactive',
      legalName: 'Retired Legacy Bats Co.',
      active: false,
      poCount: 2,
      committedSpend: 60000,
      spendSharePct: 42.9,
      deliveredOrders: 2,
      onTimeRatePct: 50.0,
      defectRatePct: 12.0,
      totalDamageLossInr: 6500,
      reliabilityStatus: 'HIGH_RISK',
    },
    {
      vendorId: 'v-active',
      legalName: 'Apex Sporting Goods Co.',
      active: true,
      poCount: 4,
      committedSpend: 80000,
      spendSharePct: 57.1,
      deliveredOrders: 4,
      onTimeRatePct: 100.0,
      defectRatePct: 0.0,
      totalDamageLossInr: 0,
      reliabilityStatus: 'RELIABLE',
    },
  ],
  customerCreditAudits: [
    {
      customerId: 'c-red',
      companyName: 'Overlimit Gym',
      customerType: 'B2B',
      status: 'INACTIVE',
      creditLimit: 50000,
      openExposure: 48000,
      remainingHeadroom: 2000,
      utilizationPct: 96.0,
      cumulativeDiscountGranted: 2200,
      openOrderCount: 1,
    },
    {
      customerId: 'c-amber',
      companyName: 'Royal Cricket Academy',
      customerType: 'B2B',
      status: 'ACTIVE',
      creditLimit: 50000,
      openExposure: 40000,
      remainingHeadroom: 10000,
      utilizationPct: 80.0,
      cumulativeDiscountGranted: 2000,
      openOrderCount: 2,
    },
  ],
  skuUnitEconomics: [
    {
      productId: '40000000-0000-4000-8000-000000000001',
      skuCode: 'SPT-BAT-KW01',
      productName: 'Kashmir Willow Cricket Bat',
      sportCategory: 'Cricket',
      availableQty: 100,
      reorderPoint: 30,
      landedCost: 1450,
      sellingPrice: 2000,
      unitMarginPct: 27.5,
      lockedCapital: 145000,
      catalogValue: 200000,
      lowStock: false,
      active: true,
    },
  ],
};

const TRACE_FIXTURE: SkuTraceabilityDto = {
  productId: '40000000-0000-4000-8000-000000000001',
  skuCode: 'SPT-BAT-KW01',
  productName: 'Kashmir Willow Cricket Bat',
  brand: 'SG',
  sportCategory: 'Cricket',
  sizeSpec: 'Short Handle',
  unitOfMeasure: 'PCS',
  availableQty: 100,
  safetyBuffer: 15,
  reorderPoint: 30,
  landedCost: 1450,
  sellingPrice: 2000,
  unitMarginPct: 27.5,
  lockedCapital: 145000,
  lowStock: false,
  active: true,
  purchaseHistory: [
    {
      poId: 'po-1',
      poNumber: 'PO-2026-001',
      status: 'RECEIVED',
      vendorId: 'v-active',
      vendorName: 'Apex Sporting Goods Co.',
      orderedQty: 50,
      unitPrice: 1450,
      baselinePrice: 1450,
      lineTotal: 72500,
      createdAt: '2026-11-01T10:00:00Z',
    },
  ],
  goodsReceiptHistory: [
    {
      receiptId: 'grn-1',
      receiptRefNumber: 'GRN-2026-001',
      poId: 'po-1',
      poNumber: 'PO-2026-001',
      vendorName: 'Apex Sporting Goods Co.',
      actualReceivedDate: '2026-11-05',
      delayDays: 0,
      receivedQty: 50,
      damagedQty: 2,
      usableQty: 48,
      issueTag: 'BROKEN_IN_TRANSIT',
      createdAt: '2026-11-05T15:00:00Z',
    },
  ],
  salesHistory: [
    {
      orderId: 'so-1',
      orderNumber: 'SO-2026-101',
      status: 'COMPLETED',
      customerId: 'c-amber',
      customerName: 'Royal Cricket Academy',
      quantity: 10,
      unitSellingPrice: 2000,
      unitCostSnapshot: 1450,
      lineTotal: 20000,
      createdAt: '2026-11-10T12:00:00Z',
    },
  ],
};

describe('AnalyticsPageComponent', () => {
  let httpMock: HttpTestingController;

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function setup(queryProductId: string | null = null) {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeOwnerJwt());
    const paramMap = convertToParamMap(
      queryProductId ? { productId: queryProductId } : {},
    );
    TestBed.configureTestingModule({
      imports: [AnalyticsPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: paramMap },
            queryParamMap: of(paramMap),
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AnalyticsPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('handles empty/zero values cleanly with zero NaN or Infinity strings across Overview and SKUs', () => {
    const fixture = setup();
    httpMock.expectOne('/api/v1/analytics/summary').flush(ZERO_SUMMARY);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('NaN');
    expect(el.textContent).not.toContain('Infinity');
    expect(el.textContent).toContain('Zero Limit Account');
    expect(el.textContent).toContain('SPT-ZERO-01');
    expect(el.textContent).toContain('0.0%');
  });

  it('renders charts, preserves historical inactive vendors/customers, and exports CSV cleanly', () => {
    const createUrlSpy = spyOn(URL, 'createObjectURL').and.returnValue('blob:analytics-csv');
    const revokeUrlSpy = spyOn(URL, 'revokeObjectURL').and.stub();
    spyOn(HTMLAnchorElement.prototype, 'click').and.stub();

    const fixture = setup();
    const toastSpy = spyOn(TestBed.inject(ToastService), 'success');
    httpMock.expectOne('/api/v1/analytics/summary').flush(RICH_SUMMARY);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';

    // Inline SVG chart & historical vendor/customer preservation
    expect(el.querySelector('svg[role="img"]')).toBeTruthy();
    expect(text).toContain('Retired Legacy Bats Co.');
    expect(text).toContain('Historical Inactive');
    expect(text).toContain('Overlimit Gym');
    expect(text).toContain('96.0%');
    expect(text).toContain('Royal Cricket Academy');

    // Trigger authenticated CSV export
    const exportBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Export CSV'),
    );
    exportBtn!.click();

    const csvReq = httpMock.expectOne('/api/v1/analytics/export/csv');
    expect(csvReq.request.responseType).toBe('blob');
    csvReq.flush(new Blob(['sku\n'], { type: 'text/csv' }), {
      headers: new HttpHeaders({
        'Content-Disposition': 'attachment; filename="custom-sports-skus.csv"',
      }),
    });

    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:analytics-csv');
    expect(toastSpy).toHaveBeenCalledWith('Downloaded custom-sports-skus.csv cleanly.', 'CSV Exported');
  });

  it('honors ?productId query param on load, triggers Trace SKU from table, and handles 404 errors', () => {
    const fixture = setup(TRACE_FIXTURE.productId);

    httpMock.expectOne('/api/v1/analytics/summary').flush(RICH_SUMMARY);
    const traceReq = httpMock.expectOne(
      `/api/v1/analytics/products/${TRACE_FIXTURE.productId}/traceability`,
    );
    expect(traceReq.request.method).toBe('GET');
    traceReq.flush(TRACE_FIXTURE);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('PO-2026-001');
    expect(el.textContent).toContain('GRN-2026-001');
    expect(el.textContent).toContain('SO-2026-101');

    // Trigger Trace SKU directly from visible SKU table on a product whose backend traceability 404s
    const traceBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Trace SKU'),
    );
    traceBtn!.click();

    const failReq = httpMock.expectOne(
      `/api/v1/analytics/products/${TRACE_FIXTURE.productId}/traceability`,
    );
    failReq.flush(
      {
        status: 404,
        errorCode: 'RESOURCE_NOT_FOUND',
        message: 'Product not found in analytics catalog.',
        path: `/api/v1/analytics/products/${TRACE_FIXTURE.productId}/traceability`,
      },
      { status: 404, statusText: 'Not Found' },
    );
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Product not found in analytics catalog.',
    );
  });
});
