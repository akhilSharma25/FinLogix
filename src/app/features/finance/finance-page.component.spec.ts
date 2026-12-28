import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { FinancialAlertResponse } from '../governance/governance.models';
import { ProductResponse } from '../inventory/inventory.models';
import { FinancePageComponent } from './finance-page.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeAccountantJwt(): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000004',
      email: 'priya@victorysports.in',
      roles: ['ROLE_ACCOUNTANT'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

const PRODUCT_ID = '40000000-0000-4000-8000-000000000001';

const SAMPLE_POLICY: ShopPolicyResponse = {
  policyId: '30000000-0000-4000-8000-000000000001',
  shopName: 'Victory Sports Emporium',
  shopGstin: '09AABCV4821M1Z5',
  shopAddress: 'Plot 14, Sports Complex Road, Meerut',
  currency: 'INR',
  poApprovalLimit: 50000,
  maxDiscountPct: 5,
  priceSpikeAlertPct: 10,
  minAcceptableMarginPct: 15,
  maxVendorDefectPct: 5,
  minVendorOntimePct: 80,
  updatedBy: '20000000-0000-4000-8000-000000000001',
  updatedAt: '2026-11-20T09:00:00Z',
};

const SAMPLE_PRODUCTS: ProductResponse[] = [
  {
    productId: PRODUCT_ID,
    skuCode: 'SPT-BAT-KW01',
    productName: 'Kashmir Willow Cricket Bat',
    brand: 'SG',
    sportCategory: 'Cricket',
    sizeSpec: 'Short Handle',
    unitOfMeasure: 'PCS',
    availableQty: 15,
    safetyBuffer: 10,
    reorderPoint: 20,
    landedCost: 1450,
    sellingPrice: 2000,
    unitMarginPct: 27.5,
    lowStock: false,
    version: 1,
    active: true,
    updatedAt: '2026-11-20T09:00:00Z',
  },
];

const SAMPLE_ALERTS: FinancialAlertResponse[] = [
  {
    alertId: 'alt-spike-1',
    alertType: 'PRICE_SPIKE_ALERT',
    productId: PRODUCT_ID,
    vendorId: '50000000-0000-4000-8000-000000000001',
    referenceId: '60000000-0000-4000-8000-000000000001',
    title: 'Price Spike Detected: SPT-BAT-KW01',
    message: 'Quoted ₹1,700.00 vs baseline ₹1,450.00 (+17.2%).',
    oldValue: 1450,
    newValue: 1700,
    status: 'OPEN',
    deduplicateOpenByProduct: true,
    acknowledgedBy: null,
    acknowledgedAt: null,
    resolvedBy: null,
    resolvedAt: null,
    createdAt: '2026-12-08T10:00:00Z',
  },
  {
    alertId: 'alt-stock-2',
    alertType: 'LOW_STOCK_ALERT',
    productId: PRODUCT_ID,
    vendorId: null,
    referenceId: '90000000-0000-4000-8000-000000000001',
    title: 'Low Stock Alert: SPT-BAT-KW01',
    message: 'Available stock dropped below reorder point.',
    oldValue: 20,
    newValue: 8,
    status: 'OPEN',
    deduplicateOpenByProduct: true,
    acknowledgedBy: null,
    acknowledgedAt: null,
    resolvedBy: null,
    resolvedAt: null,
    createdAt: '2026-12-09T11:00:00Z',
  },
];

describe('FinancePageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeAccountantJwt());
    TestBed.configureTestingModule({
      imports: [FinancePageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function mountAndHydrate() {
    const fixture = TestBed.createComponent(FinancePageComponent);
    fixture.detectChanges();
    httpMock.expectOne('/api/v1/finance/alerts?page=0&size=100&status=OPEN').flush({
      content: SAMPLE_ALERTS,
      page: 0,
      size: 100,
      totalElements: 2,
      totalPages: 1,
      last: true,
    });
    httpMock.expectOne('/api/v1/products?activeOnly=false').flush(SAMPLE_PRODUCTS);
    httpMock.expectOne('/api/v1/policy').flush(SAMPLE_POLICY);
    fixture.detectChanges();
    return fixture;
  }

  it('filters alerts by AlertType, validates newSellingPrice > 0, and submits reprice cleanly', () => {
    const fixture = mountAndHydrate();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('article').length).toBe(2);

    const lowStockPill = Array.from(
      el.querySelectorAll<HTMLButtonElement>('[aria-label="Filter by alert type"] button'),
    ).find((b) => b.textContent?.trim() === 'Low Stock');
    lowStockPill!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('article').length).toBe(1);
    expect(el.textContent).toContain('Low Stock Alert: SPT-BAT-KW01');

    const spikePill = Array.from(
      el.querySelectorAll<HTMLButtonElement>('[aria-label="Filter by alert type"] button'),
    ).find((b) => b.textContent?.trim() === 'Price Spike');
    spikePill!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('article').length).toBe(1);
    expect(el.textContent).toContain('Price Spike Detected: SPT-BAT-KW01');

    const repriceBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reprice & Resolve Spike'),
    );
    repriceBtn!.click();
    fixture.detectChanges();

    const modal = el.querySelector('[aria-label="Reprice Catalog Product"]') as HTMLElement;
    expect(modal).toBeTruthy();

    const priceInput = modal.querySelector('#reprice-new-price') as HTMLInputElement;
    priceInput.value = '0';
    priceInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = modal.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(modal.querySelector('[role="alert"]')?.textContent).toContain(
      'New selling price must be strictly greater than ₹0.00.',
    );
    httpMock.expectNone(`/api/v1/finance/products/${PRODUCT_ID}/reprice`);

    priceInput.value = '2350';
    priceInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));

    const repriceReq = httpMock.expectOne(`/api/v1/finance/products/${PRODUCT_ID}/reprice`);
    expect(repriceReq.request.method).toBe('POST');
    expect(repriceReq.request.body).toEqual({ newSellingPrice: 2350 });
    repriceReq.flush({
      productId: PRODUCT_ID,
      skuCode: 'SPT-BAT-KW01',
      newSellingPrice: 2350,
      resolvedAlertCount: 1,
    });

    // Reload after reprice (includes policy & badge refresh)
    httpMock.expectOne('/api/v1/finance/alerts?page=0&size=100&status=OPEN').flush({
      content: [SAMPLE_ALERTS[1]],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
      last: true,
    });
    httpMock.expectOne('/api/v1/products?activeOnly=false').flush(SAMPLE_PRODUCTS);
    httpMock.expectOne('/api/v1/policy').flush(SAMPLE_POLICY);
    httpMock.expectOne('/api/v1/finance/alerts?page=0&size=1&status=OPEN').flush({
      content: [SAMPLE_ALERTS[1]],
      page: 0,
      size: 1,
      totalElements: 1,
      totalPages: 1,
      last: true,
    });
    httpMock.expectOne('/api/v1/approvals?page=0&size=1&status=PENDING').flush({
      content: [],
      page: 0,
      size: 1,
      totalElements: 0,
      totalPages: 1,
      last: true,
    });
  });

  it('rejects vendorDefectPct >= 100 inline, submits valid shock simulation, and prefills Apply Recommended Price', () => {
    const fixture = mountAndHydrate();
    const el = fixture.nativeElement as HTMLElement;

    const defectInput = el.querySelector('#sim-defect') as HTMLInputElement;
    const form = defectInput.closest('form') as HTMLFormElement;

    // 100% defect rejected inline without API call
    defectInput.value = '100';
    defectInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Vendor defect rate must be strictly < 100%');
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    httpMock.expectNone('/api/v1/finance/shock-simulation');

    // > 100% rejected inline without API call
    defectInput.value = '115';
    defectInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));
    httpMock.expectNone('/api/v1/finance/shock-simulation');

    // Valid simulation (10% defect)
    defectInput.value = '10';
    defectInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit'));

    const simReq = httpMock.expectOne('/api/v1/finance/shock-simulation');
    expect(simReq.request.method).toBe('POST');
    expect(simReq.request.body).toEqual({
      productId: PRODUCT_ID,
      supplierInflationPct: 14.5,
      vendorDefectPct: 10,
      currentLandedCost: null,
      currentSellingPrice: null,
    });
    simReq.flush({
      productId: PRODUCT_ID,
      skuCode: 'SPT-BAT-KW01',
      currentLandedCost: 1450,
      currentSellingPrice: 2000,
      inflatedCost: 1660.25,
      effectiveUnitCost: 1844.72,
      erodedMarginPct: 7.76,
      recommendedSellingPrice: 2544.44,
    });
    fixture.detectChanges();

    expect(el.textContent).toContain('Baseline Margin');
    expect(el.textContent).toContain('Shocked Margin');
    expect(el.textContent).toContain('Post-Reprice');
    expect(el.querySelector('svg[role="img"]')).toBeTruthy();

    const applyBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Apply Recommended Price'),
    );
    expect(applyBtn).toBeTruthy();
    applyBtn!.click();
    fixture.detectChanges();

    const modal = el.querySelector('[aria-label="Reprice Catalog Product"]') as HTMLElement;
    expect(modal).toBeTruthy();
    const prefilledInput = modal.querySelector('#reprice-new-price') as HTMLInputElement;
    expect(prefilledInput.value).toBe('2544.44');
  });

  it('allows exact 0.00 shop policy thresholds while rejecting negative values inside Finance', () => {
    const fixture = mountAndHydrate();
    const el = fixture.nativeElement as HTMLElement;

    const poLimitInput = el.querySelector('#policy-po-limit') as HTMLInputElement;
    const maxDiscInput = el.querySelector('#policy-max-discount') as HTMLInputElement;
    const form = poLimitInput.closest('form') as HTMLFormElement;

    poLimitInput.value = '-10';
    poLimitInput.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    httpMock.expectNone('/api/v1/policy');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('thresholds are >= 0');

    poLimitInput.value = '0';
    poLimitInput.dispatchEvent(new Event('input'));
    maxDiscInput.value = '0';
    maxDiscInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit'));

    const putReq = httpMock.expectOne('/api/v1/policy');
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.poApprovalLimit).toBe(0);
    expect(putReq.request.body.maxDiscountPct).toBe(0);
    putReq.flush({ ...SAMPLE_POLICY, poApprovalLimit: 0, maxDiscountPct: 0 });
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('renders 4 balanced KPI cards, alert chips, and allows switching tabs cleanly without layout regressions', () => {
    const fixture = mountAndHydrate();
    const el = fixture.nativeElement as HTMLElement;

    // Confirm KPI summary strip holds exactly 4 sibling cards (guards against unclosed card div regression)
    const kpiGrid = el.querySelector('.grid.lg-grid-4') as HTMLElement;
    expect(kpiGrid).toBeTruthy();
    expect(kpiGrid.children.length).toBe(4);

    // Alert comparison chips formatted in INR
    const firstAlert = el.querySelector('article')!;
    expect(firstAlert.textContent).toContain('₹1,450.00');
    expect(firstAlert.textContent).toContain('₹1,700.00');

    // Switch to Shock Simulator tab cleanly
    const simTab = Array.from(el.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent?.includes('Supply Chain Shock Simulator'),
    ) as HTMLButtonElement;
    simTab.click();
    fixture.detectChanges();
    expect(el.querySelector('#sim-defect')).toBeTruthy();
    expect(el.querySelectorAll('article').length).toBe(0);

    // Switch to Alerts tab cleanly
    const alertsTab = Array.from(el.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent?.includes('Financial Alerts & Repricing'),
    ) as HTMLButtonElement;
    alertsTab.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('article').length).toBe(2);
    expect(el.querySelector('#sim-defect')).toBeNull();
  });
});
