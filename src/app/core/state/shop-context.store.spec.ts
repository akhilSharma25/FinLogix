import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../auth/auth.store';
import { RoleCode } from '../models/auth.models';
import { ShopContextStore } from './shop-context.store';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeJwt(roles: RoleCode[]): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000001',
      email: 'staff@shop.local',
      roles,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

describe('ShopContextStore', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('loads policy and skips governance badge calls for non-reviewer roles', () => {
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(['ROLE_STOREKEEPER']));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(ShopContextStore);

    store.loadContext();

    httpMock.expectOne('/api/v1/policy').flush({
      policyId: '30000000-0000-4000-8000-000000000001',
      shopName: 'Live Storefront Goods',
      shopGstin: '09AABCV4821M1Z5',
      shopAddress: 'Shop Street',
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
    httpMock.expectNone('/api/v1/finance/alerts?page=0&size=1&status=OPEN');
    httpMock.expectNone('/api/v1/approvals?page=0&size=1&status=PENDING');

    expect(store.shopName()).toBe('Live Storefront Goods');
    expect(store.openAlertCount()).toBe(0);
    expect(store.pendingApprovalCount()).toBe(0);

    store.reset();
    expect(store.shopName()).toBe('FinLogix Shop');
  });

  it('hydrates open alert and pending approval badge counts for Shop Owner / Accountant', () => {
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(['ROLE_ACCOUNTANT']));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(ShopContextStore);

    store.loadContext();
    httpMock.expectOne('/api/v1/policy').flush({
      policyId: '30000000-0000-4000-8000-000000000001',
      shopName: 'Owner Ledger Co.',
      shopGstin: '09AABCV4821M1Z5',
      shopAddress: null,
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
    httpMock.expectOne('/api/v1/finance/alerts?page=0&size=1&status=OPEN').flush({
      content: [],
      page: 0,
      size: 1,
      totalElements: 6,
      totalPages: 6,
      last: false,
    });
    httpMock.expectOne('/api/v1/approvals?page=0&size=1&status=PENDING').flush({
      content: [],
      page: 0,
      size: 1,
      totalElements: 2,
      totalPages: 2,
      last: false,
    });

    expect(store.shopName()).toBe('Owner Ledger Co.');
    expect(store.openAlertCount()).toBe(6);
    expect(store.pendingApprovalCount()).toBe(2);
  });
});
