import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { RoleCode } from '../../core/models/auth.models';
import { DashboardComponent } from './dashboard.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeJwt(roles: RoleCode[]): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000005',
      email: 'staff@victorysports.in',
      roles,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

describe('DashboardComponent', () => {
  let httpMock: HttpTestingController;

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function setup(roles: RoleCode[]) {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(roles));
    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('prevents unauthorized calls for ROLE_SALES_OFFICER and renders operational cards', () => {
    const fixture = setup(['ROLE_SALES_OFFICER']);

    httpMock.expectNone('/api/v1/analytics/summary');
    httpMock.expectNone('/api/v1/approvals?page=0&size=5');
    httpMock.expectNone('/api/v1/finance/alerts?page=0&size=5');
    httpMock.expectNone('/api/v1/products/shortfalls');

    httpMock.expectOne('/api/v1/policy').flush({
      policyId: '30000000-0000-4000-8000-000000000001',
      shopName: 'Victory Sports Emporium',
      shopGstin: '09AABCV4821M1Z5',
      shopAddress: 'Meerut',
      currency: 'INR',
      poApprovalLimit: 50000,
      maxDiscountPct: 5,
      priceSpikeAlertPct: 10,
      minAcceptableMarginPct: 15,
      maxVendorDefectPct: 5,
      minVendorOntimePct: 80,
      updatedBy: null,
      updatedAt: '2026-12-01T09:00:00Z',
    });

    httpMock.expectOne('/api/v1/products?activeOnly=true').flush([
      {
        productId: '40000000-0000-4000-8000-000000000001',
        skuCode: 'SPT-BAT-KW01',
        productName: 'Kashmir Willow Cricket Bat',
        brand: 'SG',
        sportCategory: 'Cricket',
        sizeSpec: null,
        unitOfMeasure: 'PCS',
        availableQty: 12,
        safetyBuffer: 15,
        reorderPoint: 30,
        landedCost: null,
        sellingPrice: 2000,
        unitMarginPct: null,
        lowStock: true,
        version: 1,
        active: true,
        updatedAt: '2026-12-01T09:00:00Z',
      },
    ]);

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Operations Workspace Overview');
    expect(text).toContain('5.0% Cap');
    expect(text).toContain('Kashmir Willow Cricket Bat');
    expect(text).toContain('SPT-BAT-KW01');
    expect(text).not.toContain('Shop Management Services');
  });

  it('renders available widgets gracefully when analytics service is offline for ROLE_SHOP_OWNER', () => {
    const fixture = setup(['ROLE_SHOP_OWNER']);

    httpMock.expectOne('/api/v1/policy').flush({
      policyId: '30000000-0000-4000-8000-000000000001',
      shopName: 'Victory Sports Emporium',
      shopGstin: '09AABCV4821M1Z5',
      shopAddress: 'Meerut',
      currency: 'INR',
      poApprovalLimit: 50000,
      maxDiscountPct: 5,
      priceSpikeAlertPct: 10,
      minAcceptableMarginPct: 15,
      maxVendorDefectPct: 5,
      minVendorOntimePct: 80,
      updatedBy: null,
      updatedAt: '2026-12-01T09:00:00Z',
    });

    httpMock.expectOne('/api/v1/products/shortfalls').flush([
      {
        productId: '40000000-0000-4000-8000-000000000001',
        skuCode: 'SPT-BAT-KW01',
        productName: 'Kashmir Willow Cricket Bat',
        brand: 'SG',
        sportCategory: 'Cricket',
        sizeSpec: null,
        unitOfMeasure: 'PCS',
        availableQty: 12,
        safetyBuffer: 15,
        reorderPoint: 30,
        landedCost: 1450,
        sellingPrice: 2000,
        unitMarginPct: 27.5,
        lowStock: true,
        version: 1,
        active: true,
        updatedAt: '2026-12-01T09:00:00Z',
      },
    ]);

    httpMock
      .expectOne('/api/v1/analytics/summary')
      .flush({ message: 'Service down' }, { status: 503, statusText: 'Service Unavailable' });

    httpMock.expectOne('/api/v1/approvals?page=0&size=5').flush({
      content: [],
      page: 0,
      size: 5,
      totalElements: 2,
      totalPages: 1,
      last: true,
    });

    httpMock.expectOne('/api/v1/finance/alerts?page=0&size=5').flush({
      content: [],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
      last: true,
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Executive Operations Dashboard');
    expect(text).toContain('Analytics Offline');
    expect(text).toContain('Kashmir Willow Cricket Bat');
    expect(text).toContain('SPT-BAT-KW01');
    expect(text).not.toContain('Shop Management Services');
    expect(text).not.toContain('Role-Filtered Shortcuts');
  });
});
