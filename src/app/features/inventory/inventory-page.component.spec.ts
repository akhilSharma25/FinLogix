import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { RoleCode } from '../../core/models/auth.models';
import { InventoryComponent, InventoryView } from './inventory.component';
import { ProductResponse } from './inventory.models';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeJwt(roles: RoleCode[]): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000003',
      email: 'staff@victorysports.in',
      roles,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

const MASKED_PRODUCTS: ProductResponse[] = [
  {
    productId: '40000000-0000-4000-8000-000000000001',
    skuCode: 'SPT-BAT-KW01',
    productName: 'Kashmir Willow Cricket Bat',
    brand: 'SG',
    sportCategory: 'Cricket',
    sizeSpec: 'Short Handle',
    unitOfMeasure: 'PCS',
    availableQty: 12,
    safetyBuffer: 15,
    reorderPoint: 30,
    landedCost: null,
    sellingPrice: 2000,
    unitMarginPct: null,
    lowStock: true,
    version: 2,
    active: true,
    updatedAt: '2026-12-01T09:00:00Z',
  },
];

const UNMASKED_PRODUCTS: ProductResponse[] = [
  {
    ...MASKED_PRODUCTS[0]!,
    landedCost: 1450,
    unitMarginPct: 27.5,
  },
  {
    productId: '40000000-0000-4000-8000-000000000002',
    skuCode: 'SPT-FB-PRO2',
    productName: 'FIFA Match Football',
    brand: 'Nivia',
    sportCategory: 'Football',
    sizeSpec: 'Size 5',
    unitOfMeasure: 'PCS',
    availableQty: 22,
    safetyBuffer: 10,
    reorderPoint: 30,
    landedCost: 700,
    sellingPrice: 1200,
    unitMarginPct: 41.7,
    lowStock: true,
    version: 1,
    active: true,
    updatedAt: '2026-12-01T09:00:00Z',
  },
];

describe('InventoryComponent', () => {
  let httpMock: HttpTestingController;

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function setup(roles: RoleCode[], view: InventoryView = 'hub') {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(roles));
    TestBed.configureTestingModule({
      imports: [InventoryComponent],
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
    const fixture = TestBed.createComponent(InventoryComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('masks landedCost and hides write/shortfall controls on ledger and hub for ROLE_SALES_OFFICER', () => {
    const fixture = setup(['ROLE_SALES_OFFICER'], 'ledger');

    httpMock.expectOne('/api/v1/products?activeOnly=false').flush(MASKED_PRODUCTS);
    httpMock.expectNone('/api/v1/products/shortfalls');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';
    expect(text).toContain('Landed Costs Masked');
    expect(text).toContain('₹2,000.00');
    expect(text).not.toContain('Landed Cost (INR)');
    expect(text).not.toContain('NaN%');
    expect(text).not.toContain('Infinity%');
    expect(text).not.toContain('₹0.00');
    expect(text).not.toContain('+ Add Product SKU');
    expect(text).not.toContain('Shortfalls');
  });

  it('computes projected stock in adjustment modal on ledger route, blocks negative stock, and saves valid delta', () => {
    const fixture = setup(['ROLE_STOREKEEPER'], 'ledger');

    httpMock.expectOne('/api/v1/products?activeOnly=false').flush(UNMASKED_PRODUCTS);
    httpMock.expectOne('/api/v1/products/shortfalls').flush(UNMASKED_PRODUCTS);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const adjustBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === 'Adjust Stock',
    );
    adjustBtn?.click();
    fixture.detectChanges();

    const dialog = el.querySelector('[role="dialog"]') as HTMLElement;
    const deltaInput = dialog.querySelector('#adjust-delta') as HTMLInputElement;
    const submitBtn = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Apply Adjustment'),
    );

    // Negative result: 12 + (-20) = -8 -> blocked
    deltaInput.value = '-20';
    deltaInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(dialog.textContent).toContain('-8 PCS');
    expect(dialog.textContent).toContain('Resulting stock cannot drop below 0');
    expect(submitBtn?.disabled).toBe(true);

    // Valid positive delta: 12 + 10 = 22
    deltaInput.value = '10';
    deltaInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(dialog.textContent).toContain('22 PCS');
    expect(submitBtn?.disabled).toBe(false);

    const form = dialog.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const patchReq = httpMock.expectOne(
      '/api/v1/products/40000000-0000-4000-8000-000000000001/stock',
    );
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ delta: 10 });
    patchReq.flush({ ...UNMASKED_PRODUCTS[0]!, availableQty: 22 });
    httpMock.expectOne('/api/v1/products/shortfalls').flush(UNMASKED_PRODUCTS);
    fixture.detectChanges();

    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders shortfalls route sorted by deficit with MetricBar and Compare Vendors link', () => {
    const fixture = setup(['ROLE_PROCUREMENT_CLERK'], 'shortfalls');

    httpMock.expectOne('/api/v1/products?activeOnly=false').flush(UNMASKED_PRODUCTS);
    httpMock.expectOne('/api/v1/products/shortfalls').flush([
      UNMASKED_PRODUCTS[1]!, // deficit 8
      UNMASKED_PRODUCTS[0]!, // deficit 18
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const bars = el.querySelectorAll('[role="progressbar"]');
    expect(bars.length).toBe(2);
    expect(bars[0]?.getAttribute('aria-label')).toBe('Kashmir Willow Cricket Bat'); // highest deficit first
    expect(bars[1]?.getAttribute('aria-label')).toBe('FIFA Match Football');
    expect(el.textContent).toContain('SPT-BAT-KW01');

    const compareLink = el.querySelector('a[href*="/procurement/quotes"]') as HTMLAnchorElement;
    expect(compareLink).not.toBeNull();
    expect(compareLink.getAttribute('href')).toContain(
      'productId=40000000-0000-4000-8000-000000000001',
    );
  });
});
