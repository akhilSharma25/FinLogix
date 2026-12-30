import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { RoleCode } from '../../core/models/auth.models';
import { ProcurementPageComponent, ProcurementView } from './procurement-page.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeJwt(roles: RoleCode[]): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000004',
      email: 'clerk@shop.local',
      roles,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

describe('ProcurementPageComponent Hub & Sub-Routes', () => {
  let httpMock: HttpTestingController;

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function setup(view: ProcurementView) {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(['ROLE_PROCUREMENT_CLERK']));
    TestBed.configureTestingModule({
      imports: [ProcurementPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { view }, queryParamMap: convertToParamMap({}) },
            data: of({ view }),
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ProcurementPageComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/vendors?activeOnly=false&includeDeleted=false').flush([]);
    httpMock.expectOne('/api/v1/products?activeOnly=false').flush([]);
    httpMock.expectOne('/api/v1/procurement/shortfall-comparison').flush([]);
    httpMock.expectOne('/api/v1/purchase-orders').flush([]);
    httpMock.expectOne('/api/v1/goods-receipts').flush([]);
    httpMock.expectOne('/api/v1/policy').flush(null);
    fixture.detectChanges();
    return fixture;
  }

  it('renders Hub service cards linking to /procurement/quotes, Vendor Details, and /procurement/orders', () => {
    const fixture = setup('hub');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/procurement/quotes"]')).not.toBeNull();
    expect(el.querySelector('a[href="/procurement/quotes?tab=vendors"]')).not.toBeNull();
    expect(el.querySelector('a[href="/procurement/orders"]')).not.toBeNull();
  });

  it('renders Back to Procurement Hub link and GRN section on /procurement/orders', () => {
    const fixture = setup('orders');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/procurement"]')?.textContent).toContain(
      'Back to Procurement Hub',
    );
    expect(el.textContent).toContain('Goods Receipt Notes (GRN)');
  });
});
