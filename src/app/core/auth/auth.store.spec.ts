import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthUser, LoginResponse, RoleCode } from '../models/auth.models';
import { AuthStore, FINLOGIX_JWT_STORAGE_KEY } from './auth.store';

function encodeBase64Url(obj: unknown): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeJwt(claims: { sub: string; email: string; roles: RoleCode[]; exp: number }): string {
  const header = encodeBase64Url({ alg: 'HS256', typ: 'JWT' });
  const payload = encodeBase64Url(claims);
  return `${header}.${payload}.test-signature`;
}

const OWNER_USER: AuthUser = {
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
};

describe('AuthStore', () => {
  let store: AuthStore;
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(AuthStore);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('persists JWT and user profile on login and evaluates roles accurately', async () => {
    const token = makeJwt({
      sub: OWNER_USER.userId,
      email: OWNER_USER.email,
      roles: ['ROLE_SHOP_OWNER'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const response: LoginResponse = {
      accessToken: token,
      tokenType: 'Bearer',
      expiresInMs: 86_400_000,
      user: OWNER_USER,
    };

    const loginPromise = firstValueFrom(
      store.login({ email: OWNER_USER.email, password: 'FinLogix@2026' }),
    );

    const req = httpMock.expectOne('/api/v1/auth/login');
    expect(req.request.method).toBe('POST');
    req.flush(response);

    const user = await loginPromise;
    expect(user.fullName).toBe('Vikram Malhotra');
    expect(localStorage.getItem(FINLOGIX_JWT_STORAGE_KEY)).toBe(token);
    expect(store.token()).toBe(token);
    expect(store.isAuthenticated()).toBe(true);
    expect(store.isOwner()).toBe(true);
    expect(store.hasRole('ROLE_SHOP_OWNER')).toBe(true);
    expect(store.hasAnyRole(['ROLE_ACCOUNTANT', 'ROLE_SHOP_OWNER'])).toBe(true);
    expect(store.hasAnyRole(['ROLE_SALES_OFFICER'])).toBe(false);
    expect(store.currentUserId()).toBe(OWNER_USER.userId);
  });

  it('restores session via GET /api/v1/auth/me when a valid stored JWT exists', async () => {
    const validToken = makeJwt({
      sub: '20000000-0000-4000-8000-000000000002',
      email: 'sunita@victorysports.in',
      roles: ['ROLE_ACCOUNTANT'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, validToken);

    const accountantUser: AuthUser = {
      ...OWNER_USER,
      userId: '20000000-0000-4000-8000-000000000002',
      fullName: 'Sunita Rao',
      email: 'sunita@victorysports.in',
      roleCodes: ['ROLE_ACCOUNTANT'],
      roleDisplayNames: ['Accountant'],
      authorityLevel: 2,
    };

    const restorePromise = firstValueFrom(store.restoreSession());

    const req = httpMock.expectOne('/api/v1/auth/me');
    expect(req.request.method).toBe('GET');
    req.flush(accountantUser);

    const restored = await restorePromise;
    expect(restored?.email).toBe('sunita@victorysports.in');
    expect(store.initialized()).toBe(true);
    expect(store.isAuthenticated()).toBe(true);
    expect(store.isOwner()).toBe(false);
    expect(store.hasRole('ROLE_ACCOUNTANT')).toBe(true);
  });

  it('clears expired tokens without calling /api/v1/auth/me', async () => {
    const expiredToken = makeJwt({
      sub: OWNER_USER.userId,
      email: OWNER_USER.email,
      roles: ['ROLE_SHOP_OWNER'],
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, expiredToken);

    const restored = await firstValueFrom(store.restoreSession());

    httpMock.expectNone('/api/v1/auth/me');
    expect(restored).toBeNull();
    expect(localStorage.getItem(FINLOGIX_JWT_STORAGE_KEY)).toBeNull();
    expect(store.isAuthenticated()).toBe(false);
    expect(store.initialized()).toBe(true);
  });

  it('clears session if /api/v1/auth/me fails with 401', async () => {
    const validToken = makeJwt({
      sub: OWNER_USER.userId,
      email: OWNER_USER.email,
      roles: ['ROLE_SHOP_OWNER'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, validToken);

    const restorePromise = firstValueFrom(store.restoreSession());

    const req = httpMock.expectOne('/api/v1/auth/me');
    req.flush({ message: 'Revoked token' }, { status: 401, statusText: 'Unauthorized' });

    const restored = await restorePromise;
    expect(restored).toBeNull();
    expect(localStorage.getItem(FINLOGIX_JWT_STORAGE_KEY)).toBeNull();
    expect(store.isAuthenticated()).toBe(false);
    expect(store.user()).toBeNull();
  });

  it('clears storage, resets signals, and navigates to /login on logout', async () => {
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);
    const validToken = makeJwt({
      sub: OWNER_USER.userId,
      email: OWNER_USER.email,
      roles: ['ROLE_SHOP_OWNER'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, validToken);
    const restorePromise = firstValueFrom(store.restoreSession());
    httpMock.expectOne('/api/v1/auth/me').flush(OWNER_USER);
    await restorePromise;

    store.logout(true);

    expect(localStorage.getItem(FINLOGIX_JWT_STORAGE_KEY)).toBeNull();
    expect(store.token()).toBeNull();
    expect(store.user()).toBeNull();
    expect(store.isAuthenticated()).toBe(false);
    expect(navigateSpy).toHaveBeenCalledWith(['/login']);
  });
});
