import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { AuthUser } from '../../core/models/auth.models';
import { AccessComponent } from './access.component';
import { RoleResponse } from './access-policy.models';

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

const SAMPLE_USERS: AuthUser[] = [
  {
    userId: '20000000-0000-4000-8000-000000000001',
    fullName: 'Vikram Malhotra',
    email: 'vikram@victorysports.in',
    phone: '9811045201',
    status: 'ACTIVE',
    createdBy: null,
    createdAt: '2026-04-01T09:00:00Z',
    roleCodes: ['ROLE_SHOP_OWNER'],
    roleDisplayNames: ['Shop Owner'],
    authorityLevel: 1,
  },
  {
    userId: '20000000-0000-4000-8000-000000000003',
    fullName: 'Arjun Mehta',
    email: 'arjun@victorysports.in',
    phone: '9811045203',
    status: 'SUSPENDED',
    createdBy: '20000000-0000-4000-8000-000000000001',
    createdAt: '2026-04-03T11:00:00Z',
    roleCodes: ['ROLE_STOREKEEPER'],
    roleDisplayNames: ['Storekeeper'],
    authorityLevel: 3,
  },
];

const SAMPLE_ROLES: RoleResponse[] = [
  { roleId: 'r1', roleCode: 'ROLE_SHOP_OWNER', displayName: 'Shop Owner', authorityLevel: 1 },
  { roleId: 'r2', roleCode: 'ROLE_ACCOUNTANT', displayName: 'Accountant', authorityLevel: 2 },
  { roleId: 'r3', roleCode: 'ROLE_STOREKEEPER', displayName: 'Storekeeper', authorityLevel: 3 },
];

describe('AccessComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeOwnerJwt());
    TestBed.configureTestingModule({
      imports: [AccessComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function createAndHydrate() {
    const fixture = TestBed.createComponent(AccessComponent);
    fixture.detectChanges();
    httpMock.expectOne('/api/v1/users').flush(SAMPLE_USERS);
    httpMock.expectOne('/api/v1/roles').flush(SAMPLE_ROLES);
    fixture.detectChanges();
    return fixture;
  }

  it('filters users by search query and ACTIVE / INACTIVE pills', () => {
    const fixture = createAndHydrate();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('tbody tr').length).toBe(2);

    const inactiveBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === 'INACTIVE',
    );
    inactiveBtn?.click();
    fixture.detectChanges();

    const rowsAfterInactive = el.querySelectorAll('tbody tr');
    expect(rowsAfterInactive.length).toBe(1);
    expect(rowsAfterInactive[0]?.textContent).toContain('Arjun Mehta');

    const allBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === 'All',
    );
    allBtn?.click();
    fixture.detectChanges();

    const searchInput = el.querySelector('input[type="search"]') as HTMLInputElement;
    searchInput.value = 'vikram';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const rowsAfterSearch = el.querySelectorAll('tbody tr');
    expect(rowsAfterSearch.length).toBe(1);
    expect(rowsAfterSearch[0]?.textContent).toContain('Vikram Malhotra');
  });

  it('validates user creation inputs and surfaces 409 duplicate email inline', () => {
    const fixture = createAndHydrate();
    const el = fixture.nativeElement as HTMLElement;

    const openCreateBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Create New User'),
    );
    openCreateBtn?.click();
    fixture.detectChanges();

    const dialog = el.querySelector('[role="dialog"]') as HTMLElement;
    const modalForm = dialog.querySelector('form') as HTMLFormElement;
    modalForm.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    httpMock.expectNone('/api/v1/users');
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('required staff fields');

    const nameEl = dialog.querySelector('#user-full-name') as HTMLInputElement;
    const emailEl = dialog.querySelector('#user-email') as HTMLInputElement;
    const phoneEl = dialog.querySelector('#user-phone') as HTMLInputElement;
    const passEl = dialog.querySelector('#user-password') as HTMLInputElement;

    nameEl.value = 'Vikram Clone';
    nameEl.dispatchEvent(new Event('input'));
    emailEl.value = 'vikram@victorysports.in';
    emailEl.dispatchEvent(new Event('input'));
    phoneEl.value = '9876543210';
    phoneEl.dispatchEvent(new Event('input'));
    passEl.value = 'FinLogix@2026';
    passEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    modalForm.dispatchEvent(new Event('submit'));

    const postReq = httpMock.expectOne('/api/v1/users');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body.rawPassword).toBe('FinLogix@2026');
    postReq.flush(
      {
        timestamp: '2026-12-12T10:00:00Z',
        status: 409,
        errorCode: 'DUPLICATE_RESOURCE',
        message: 'A staff account already exists with email: vikram@victorysports.in',
        path: '/api/v1/users',
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'already exists with email',
    );
  });
});
