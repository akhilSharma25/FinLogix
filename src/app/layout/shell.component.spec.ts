import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthStore, FINLOGIX_JWT_STORAGE_KEY } from '../core/auth/auth.store';
import { RoleCode } from '../core/models/auth.models';
import { ShellComponent } from './shell.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeJwt(roles: RoleCode[]): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000001',
      email: 'staff@victorysports.in',
      roles,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

async function renderShellForRoles(roles: RoleCode[]) {
  localStorage.clear();
  localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(roles));

  await TestBed.configureTestingModule({
    imports: [ShellComponent],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();

  const fixture = TestBed.createComponent(ShellComponent);
  fixture.detectChanges();
  await fixture.whenStable();

  const navLabels = Array.from(
    (fixture.nativeElement as HTMLElement).querySelectorAll('aside nav a'),
  ).map((el) => el.textContent?.replace(/\s+/g, ' ').trim() ?? '');

  return { fixture, navLabels, authStore: TestBed.inject(AuthStore) };
}

describe('ShellComponent', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('shows all 8 workspace modules for ROLE_SHOP_OWNER', async () => {
    const { navLabels } = await renderShellForRoles(['ROLE_SHOP_OWNER']);

    expect(navLabels.some((t) => t.includes('Dashboard'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Analytics'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Finance & Accounting'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Inventory'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Procurement'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Sales'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Approvals'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Access Control'))).toBe(true);
    expect(navLabels.length).toBe(8);
  });

  it('hides restricted sections for ROLE_SALES_OFFICER', async () => {
    const { navLabels } = await renderShellForRoles(['ROLE_SALES_OFFICER']);

    expect(navLabels.some((t) => t.includes('Dashboard'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Inventory'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Sales'))).toBe(true);

    expect(navLabels.some((t) => t.includes('Access Control'))).toBe(false);
    expect(navLabels.some((t) => t.includes('Procurement'))).toBe(false);
    expect(navLabels.some((t) => t.includes('Approvals'))).toBe(false);
    expect(navLabels.some((t) => t.includes('Finance & Accounting'))).toBe(false);
    expect(navLabels.some((t) => t.includes('Analytics'))).toBe(false);
  });

  it('hides operational and owner-only sections for ROLE_ACCOUNTANT', async () => {
    const { navLabels } = await renderShellForRoles(['ROLE_ACCOUNTANT']);

    expect(navLabels.some((t) => t.includes('Dashboard'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Analytics'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Finance & Accounting'))).toBe(true);
    expect(navLabels.some((t) => t.includes('Approvals'))).toBe(true);

    expect(navLabels.some((t) => t.includes('Access Control'))).toBe(false);
    expect(navLabels.some((t) => t.includes('Inventory'))).toBe(false);
    expect(navLabels.some((t) => t.includes('Procurement'))).toBe(false);
    expect(navLabels.some((t) => t.includes('Sales'))).toBe(false);
  });

  it('logs out cleanly when clicking Sign Out inside the profile menu', async () => {
    const { fixture, authStore } = await renderShellForRoles(['ROLE_PROCUREMENT_CLERK']);
    const logoutSpy = spyOn(authStore, 'logout').and.stub();

    const host = fixture.nativeElement as HTMLElement;
    const profileBtn = host.querySelector('#btn-profile-menu') as HTMLButtonElement | null;
    expect(profileBtn).toBeTruthy();
    profileBtn?.click();
    fixture.detectChanges();

    const logoutBtn = host.querySelector('#btn-logout') as HTMLButtonElement | null;
    expect(logoutBtn).toBeTruthy();

    logoutBtn?.click();
    expect(logoutSpy).toHaveBeenCalledWith(true);
  });

  it('loads live shopName and topbar Active Alerts / Pending Approvals badges for Owner', async () => {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(['ROLE_SHOP_OWNER']));

    await TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const { HttpTestingController } = await import('@angular/common/http/testing');
    const httpMock = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/policy').flush({
      policyId: '30000000-0000-4000-8000-000000000001',
      shopName: 'Dynamic Retail Shop',
      shopGstin: '09AABCV4821M1Z5',
      shopAddress: 'Main Road',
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
      totalElements: 4,
      totalPages: 1,
      last: true,
    });

    httpMock.expectOne('/api/v1/approvals?page=0&size=1&status=PENDING').flush({
      content: [],
      page: 0,
      size: 1,
      totalElements: 3,
      totalPages: 1,
      last: true,
    });

    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const bellBtn = host.querySelector('#btn-notifications') as HTMLButtonElement | null;
    bellBtn?.click();

    httpMock.expectOne('/api/v1/finance/alerts?page=0&size=1&status=OPEN').flush({
      content: [],
      page: 0,
      size: 1,
      totalElements: 4,
      totalPages: 1,
      last: true,
    });
    httpMock.expectOne('/api/v1/approvals?page=0&size=1&status=PENDING').flush({
      content: [],
      page: 0,
      size: 1,
      totalElements: 3,
      totalPages: 1,
      last: true,
    });
    fixture.detectChanges();

    const headerText = host.querySelector('header')?.textContent ?? '';
    expect(headerText).toContain('Dynamic Retail Shop');
    expect(headerText).toContain('Active Alerts');
    expect(headerText).toContain('4');
    expect(headerText).toContain('Pending Approvals');
    expect(headerText).toContain('3');
    httpMock.verify();
  });
});
