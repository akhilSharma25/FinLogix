import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { SalesPageComponent, SalesView } from './sales-page.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeSalesJwt(): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000005',
      email: 'sales@shop.local',
      roles: ['ROLE_SALES_OFFICER'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

describe('SalesPageComponent Hub & Stock Lookup', () => {
  let httpMock: HttpTestingController;

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function setup(view: SalesView) {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeSalesJwt());
    TestBed.configureTestingModule({
      imports: [SalesPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { view } },
            data: of({ view }),
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SalesPageComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/customers?activeOnly=false&includeDeleted=false').flush([]);
    httpMock.expectOne('/api/v1/sales-orders').flush([]);
    httpMock.expectOne('/api/v1/products?activeOnly=false').flush([
      {
        productId: 'p1',
        skuCode: 'SKU-SALE-01',
        productName: 'Stock Lookup Item',
        brand: 'Pro',
        sportCategory: 'Cricket',
        sizeSpec: null,
        unitOfMeasure: 'PCS',
        availableQty: 8,
        safetyBuffer: 5,
        reorderPoint: 10,
        landedCost: null,
        sellingPrice: 1500,
        unitMarginPct: null,
        lowStock: true,
        version: 1,
        active: true,
        updatedAt: '2026-12-01T09:00:00Z',
      },
    ]);
    httpMock.expectOne('/api/v1/policy').flush(null);
    fixture.detectChanges();
    return fixture;
  }

  it('renders Sales Hub links to /sales/new/customer, /sales/orders, and /sales/stock', () => {
    const fixture = setup('hub');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/sales/new/customer"]')).not.toBeNull();
    expect(el.querySelector('a[href="/sales/orders"]')).not.toBeNull();
    expect(el.querySelector('a[href="/sales/stock"]')).not.toBeNull();
  });

  it('renders masked Godown Stock Availability on /sales/stock', () => {
    const fixture = setup('stock');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/sales"]')?.textContent).toContain('Back to Sales Hub');
    expect(el.textContent).toContain('SKU-SALE-01');
    expect(el.textContent).toContain('₹1,500.00');
    expect(el.textContent).not.toContain('Landed Cost');
  });
});
