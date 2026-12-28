import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { RoleCode } from '../../core/models/auth.models';
import { VendorResponse } from './procurement.models';
import { VendorsTabComponent } from './vendors-tab.component';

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

const ACTIVE_VENDOR: VendorResponse = {
  vendorId: '50000000-0000-4000-8000-000000000001',
  legalName: 'Apex Sporting Goods Co.',
  gstin: '09AAACB2041D1ZM',
  contactPerson: 'Rakesh Sharma',
  phone: '9811223344',
  email: 'orders@apexsports.in',
  paymentTerms: 'Net 15 Days',
  active: true,
  deleted: false,
  deletedAt: null,
  deletedBy: null,
  createdAt: '2026-04-01T10:00:00Z',
  reliability: {
    vendorId: '50000000-0000-4000-8000-000000000001',
    legalName: 'Apex Sporting Goods Co.',
    deliveredOrders: 12,
    avgLateDays: 0.4,
    onTimeRatePct: 91.7,
    defectRatePct: 2.0,
    totalDamageLossInr: 1500,
    reliabilityStatus: 'RELIABLE',
  },
};

const SUSPENDED_VENDOR: VendorResponse = {
  vendorId: '50000000-0000-4000-8000-000000000002',
  legalName: 'Shoddy Bat Co.',
  gstin: '07AABCS4321F1Z2',
  contactPerson: 'Suresh Kumar',
  phone: '9876543210',
  email: 'sales@shoddybat.in',
  paymentTerms: '100% Advance',
  active: false,
  deleted: true,
  deletedAt: '2026-11-18T11:30:00Z',
  deletedBy: '20000000-0000-4000-8000-000000000001',
  createdAt: '2026-04-05T10:00:00Z',
  reliability: {
    vendorId: '50000000-0000-4000-8000-000000000002',
    legalName: 'Shoddy Bat Co.',
    deliveredOrders: 5,
    avgLateDays: 4.5,
    onTimeRatePct: 52.0,
    defectRatePct: 14.0,
    totalDamageLossInr: 12000,
    reliabilityStatus: 'HIGH_RISK',
  },
};

describe('VendorsTabComponent', () => {
  let httpMock: HttpTestingController;

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function setup(roles: readonly RoleCode[], includeDeleted = false) {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(roles));
    TestBed.configureTestingModule({
      imports: [VendorsTabComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(VendorsTabComponent);
    fixture.componentRef.setInput(
      'vendors',
      includeDeleted ? [ACTIVE_VENDOR, SUSPENDED_VENDOR] : [ACTIVE_VENDOR],
    );
    fixture.componentRef.setInput('includeDeleted', includeDeleted);
    fixture.detectChanges();
    return fixture;
  }

  it('validates 15-char Indian GSTIN and 10-digit Indian phone before creating vendor', () => {
    const fixture = setup(['ROLE_SHOP_OWNER']);
    const el = fixture.nativeElement as HTMLElement;

    const registerBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Register Vendor'),
    );
    expect(registerBtn).toBeTruthy();
    registerBtn!.click();
    fixture.detectChanges();

    const nameInput = el.querySelector('#vendor-legal-name') as HTMLInputElement;
    const gstinInput = el.querySelector('#vendor-gstin') as HTMLInputElement;
    const phoneInput = el.querySelector('#vendor-phone') as HTMLInputElement;

    nameInput.value = 'Meerut Willow Co.';
    nameInput.dispatchEvent(new Event('input'));
    gstinInput.value = 'INVALID-GSTIN';
    gstinInput.dispatchEvent(new Event('input'));
    phoneInput.value = '5123456789';
    phoneInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(el.textContent).toContain('Must match 15-character Indian GSTIN format.');
    expect(el.textContent).toContain('Must be 10 digits starting with 6, 7, 8, or 9.');
    httpMock.expectNone('/api/v1/vendors');

    // Fix GSTIN (lowercase auto-uppercased) and valid Indian mobile
    gstinInput.value = '09aaacm5555k1z7';
    gstinInput.dispatchEvent(new Event('input'));
    phoneInput.value = '9811099887';
    phoneInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit'));
    const req = httpMock.expectOne('/api/v1/vendors');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.gstin).toBe('09AAACM5555K1Z7');
    expect(req.request.body.phone).toBe('9811099887');
    req.flush(ACTIVE_VENDOR);
  });

  it('shows Owner-only Suspend, Reactivate, and includeDeleted toggle, and hides them for Procurement Clerk', () => {
    // 1. Shop Owner view with includeDeleted=true
    const ownerFixture = setup(['ROLE_SHOP_OWNER'], true);
    const ownerEl = ownerFixture.nativeElement as HTMLElement;

    expect(ownerEl.textContent).toContain('Include Suspended / Deactivated');
    const ownerButtons = Array.from(ownerEl.querySelectorAll('button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(ownerButtons).toContain('Suspend');
    expect(ownerButtons).toContain('Reactivate');

    let emittedIncludeDeleted: boolean | undefined;
    ownerFixture.componentInstance.includeDeletedChange.subscribe((val) => {
      emittedIncludeDeleted = val;
    });
    const toggleCheckbox = ownerEl.querySelector('input[type="checkbox"]') as HTMLInputElement;
    toggleCheckbox.checked = false;
    toggleCheckbox.dispatchEvent(new Event('change'));
    expect(emittedIncludeDeleted).toBe(false);

    // Click Reactivate on suspended row
    const reactivateBtn = Array.from(ownerEl.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Reactivate',
    );
    reactivateBtn!.click();
    const reactivateReq = httpMock.expectOne(
      `/api/v1/vendors/${SUSPENDED_VENDOR.vendorId}/reactivate`,
    );
    expect(reactivateReq.request.method).toBe('PATCH');
    reactivateReq.flush({ ...SUSPENDED_VENDOR, active: true, deleted: false });

    // 2. Non-owner (Procurement Clerk) view
    TestBed.resetTestingModule();
    const clerkFixture = setup(['ROLE_PROCUREMENT_CLERK'], true);
    const clerkEl = clerkFixture.nativeElement as HTMLElement;

    expect(clerkEl.textContent).not.toContain('Include Suspended / Deactivated');
    const clerkButtons = Array.from(clerkEl.querySelectorAll('button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(clerkButtons).toContain('+ Register Vendor');
    expect(clerkButtons).toContain('Edit');
    expect(clerkButtons).not.toContain('Suspend');
    expect(clerkButtons).not.toContain('Reactivate');
  });

  it('displays 409 blocking error cleanly when suspending a vendor with active POs', () => {
    const fixture = setup(['ROLE_SHOP_OWNER'], false);
    const el = fixture.nativeElement as HTMLElement;

    const suspendBtn = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Suspend',
    );
    expect(suspendBtn).toBeTruthy();
    suspendBtn!.click();
    fixture.detectChanges();

    const dialog = el.querySelector('[aria-label="Confirm Vendor Suspension"]') as HTMLElement;
    expect(dialog).toBeTruthy();

    const confirmBtn = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Confirm Suspend',
    );
    confirmBtn!.click();

    const req = httpMock.expectOne(`/api/v1/vendors/${ACTIVE_VENDOR.vendorId}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(
      {
        status: 409,
        errorCode: 'VENDOR_DEACTIVATION_BLOCKED',
        message: 'Cannot deactivate vendor with open PENDING_APPROVAL or APPROVED Purchase Orders.',
        path: `/api/v1/vendors/${ACTIVE_VENDOR.vendorId}`,
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    const alert = dialog.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain(
      'Cannot deactivate vendor with open Pending Approval or Approved Purchase Orders.',
    );
    // Underlying vendor table row remains intact
    expect(el.textContent).toContain('Apex Sporting Goods Co.');
  });
});
