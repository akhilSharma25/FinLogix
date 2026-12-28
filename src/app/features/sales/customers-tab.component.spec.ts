import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { RoleCode } from '../../core/models/auth.models';
import { CustomersTabComponent } from './customers-tab.component';
import { CustomerResponse } from './sales.models';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeJwt(roles: readonly RoleCode[]): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000001',
      email: 'actor@victorysports.in',
      roles,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

const B2B_CUSTOMER: CustomerResponse = {
  customerId: '80000000-0000-4000-8000-000000000001',
  customerType: 'B2B',
  companyName: 'Royal Cricket Academy',
  contactPerson: 'Coach Sandeep',
  phone: '9811223344',
  city: 'Meerut',
  gstin: '09AABCR8821C1Z4',
  creditLimit: 150000,
  status: 'ACTIVE',
  deleted: false,
  deletedAt: null,
  deletedBy: null,
  createdAt: '2026-04-01T10:00:00Z',
};

const SUSPENDED_CUSTOMER: CustomerResponse = {
  customerId: '80000000-0000-4000-8000-000000000002',
  customerType: 'B2B',
  companyName: 'Defaulter Gym Club',
  contactPerson: 'Amit',
  phone: '9822334455',
  city: 'Noida',
  gstin: '09AABCD1122E1Z9',
  creditLimit: 50000,
  status: 'INACTIVE',
  deleted: true,
  deletedAt: '2026-11-22T09:15:00Z',
  deletedBy: '20000000-0000-4000-8000-000000000001',
  createdAt: '2026-04-02T10:00:00Z',
};

describe('CustomersTabComponent', () => {
  let httpMock: HttpTestingController;

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function setup(roles: readonly RoleCode[], includeDeleted = false) {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(roles));
    TestBed.configureTestingModule({
      imports: [CustomersTabComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CustomersTabComponent);
    fixture.componentRef.setInput(
      'customers',
      includeDeleted ? [B2B_CUSTOMER, SUSPENDED_CUSTOMER] : [B2B_CUSTOMER],
    );
    fixture.componentRef.setInput('includeDeleted', includeDeleted);
    fixture.detectChanges();
    return fixture;
  }

  it('validates B2B GSTIN/phone and clears gstin + forces creditLimit = 0 when switching to WALK_IN', () => {
    const fixture = setup(['ROLE_SHOP_OWNER']);
    const el = fixture.nativeElement as HTMLElement;

    const registerBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Register Customer'),
    );
    registerBtn!.click();
    fixture.detectChanges();

    const typeSelect = el.querySelector('#cust-type') as HTMLSelectElement;
    const companyInput = el.querySelector('#cust-company') as HTMLInputElement;
    const phoneInput = el.querySelector('#cust-phone') as HTMLInputElement;
    const gstinInput = el.querySelector('#cust-gstin') as HTMLInputElement;
    const creditInput = el.querySelector('#cust-credit-limit') as HTMLInputElement;

    // Invalid B2B GSTIN and invalid mobile blocked client-side
    companyInput.value = 'Meerut Sports Academy';
    companyInput.dispatchEvent(new Event('input'));
    phoneInput.value = '4123456789';
    phoneInput.dispatchEvent(new Event('input'));
    gstinInput.value = 'BAD-GSTIN';
    gstinInput.dispatchEvent(new Event('input'));
    creditInput.value = '75000';
    creditInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(el.textContent).toContain('Must be 10 digits starting with 6, 7, 8, or 9.');
    httpMock.expectNone('/api/v1/customers');

    // Switch to WALK_IN: clears GSTIN & forces creditLimit = 0.00
    typeSelect.value = 'WALK_IN';
    typeSelect.dispatchEvent(new Event('change'));
    phoneInput.value = '9811099887';
    phoneInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(gstinInput.disabled).toBe(true);
    expect(gstinInput.value).toBe('');
    expect(creditInput.disabled).toBe(true);
    expect(creditInput.value).toBe('0');

    form.dispatchEvent(new Event('submit'));
    const req = httpMock.expectOne('/api/v1/customers');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      customerType: 'WALK_IN',
      companyName: 'Meerut Sports Academy',
      contactPerson: null,
      phone: '9811099887',
      city: 'Meerut',
      gstin: null,
      creditLimit: 0,
    });
    req.flush(B2B_CUSTOMER);
  });

  it('shows Owner-only Suspend/Reactivate & includeDeleted toggle, and hides them for Sales Officer', () => {
    const ownerFixture = setup(['ROLE_SHOP_OWNER'], true);
    const ownerEl = ownerFixture.nativeElement as HTMLElement;

    expect(ownerEl.textContent).toContain('Include Suspended / Deactivated');
    const ownerButtons = Array.from(ownerEl.querySelectorAll('button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(ownerButtons).toContain('Suspend');
    expect(ownerButtons).toContain('Reactivate');

    const reactivateBtn = Array.from(ownerEl.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Reactivate',
    );
    reactivateBtn!.click();
    const reactivateReq = httpMock.expectOne(
      `/api/v1/customers/${SUSPENDED_CUSTOMER.customerId}/reactivate`,
    );
    expect(reactivateReq.request.method).toBe('PATCH');
    reactivateReq.flush({ ...SUSPENDED_CUSTOMER, deleted: false, status: 'ACTIVE' });

    TestBed.resetTestingModule();
    const officerFixture = setup(['ROLE_SALES_OFFICER'], true);
    const officerEl = officerFixture.nativeElement as HTMLElement;

    expect(officerEl.textContent).not.toContain('Include Suspended / Deactivated');
    const officerButtons = Array.from(officerEl.querySelectorAll('button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(officerButtons).toContain('+ Register Customer');
    expect(officerButtons).toContain('Edit');
    expect(officerButtons).not.toContain('Credit Limit');
    expect(officerButtons).not.toContain('Suspend');
    expect(officerButtons).not.toContain('Reactivate');
  });

  it('renders 409 open-SO blocking error cleanly without corrupting customer list', () => {
    const fixture = setup(['ROLE_SHOP_OWNER'], false);
    const el = fixture.nativeElement as HTMLElement;

    const suspendBtn = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Suspend',
    );
    suspendBtn!.click();
    fixture.detectChanges();

    const dialog = el.querySelector('[aria-label="Confirm Customer Suspension"]') as HTMLElement;
    expect(dialog).toBeTruthy();

    const confirmBtn = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Confirm Suspend',
    );
    confirmBtn!.click();

    const req = httpMock.expectOne(`/api/v1/customers/${B2B_CUSTOMER.customerId}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(
      {
        status: 409,
        errorCode: 'INVALID_STATE_TRANSITION',
        message: 'Cannot deactivate customer with open Sales Orders.',
        path: `/api/v1/customers/${B2B_CUSTOMER.customerId}`,
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'Cannot deactivate customer with open Sales Orders.',
    );
    expect(el.textContent).toContain('Royal Cricket Academy');
  });
});
