import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { ToastService } from '../../shared/toast.service';
import { RoleCode } from '../models/auth.models';
import { authGuard } from './auth.guard';
import { AuthStore, FINLOGIX_JWT_STORAGE_KEY } from './auth.store';
import { roleGuard } from './role.guard';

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

function createRoute(roles?: RoleCode[]): ActivatedRouteSnapshot {
  const snapshot = new ActivatedRouteSnapshot();
  snapshot.data = roles ? { roles } : {};
  return snapshot;
}

describe('authGuard & roleGuard', () => {
  const dummyState = { url: '/access' } as RouterStateSnapshot;

  afterEach(() => {
    localStorage.clear();
  });

  function setup(storedRoles?: RoleCode[]) {
    localStorage.clear();
    if (storedRoles) {
      localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt(storedRoles));
    }
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      router: TestBed.inject(Router),
      toastService: TestBed.inject(ToastService),
      authStore: TestBed.inject(AuthStore),
    };
  }

  it('allows authorized roles through roleGuard', () => {
    setup(['ROLE_ACCOUNTANT']);
    const result = TestBed.runInInjectionContext(() =>
      roleGuard(createRoute(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT']), dummyState),
    );
    expect(result).toBe(true);
  });

  it('redirects unauthenticated users to /login (preserving returnUrl in authGuard)', () => {
    const { router } = setup();

    const authResult = TestBed.runInInjectionContext(() => authGuard(createRoute(), dummyState));
    const roleResult = TestBed.runInInjectionContext(() =>
      roleGuard(createRoute(['ROLE_SHOP_OWNER']), dummyState),
    );

    expect(authResult instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(authResult as UrlTree)).toBe('/login?returnUrl=%2Faccess');
    expect(roleResult instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(roleResult as UrlTree)).toBe('/login');
  });

  it('blocks unauthorized roles with redirect to /dashboard and warning toast', () => {
    const { router, toastService } = setup(['ROLE_SALES_OFFICER']);

    const result = TestBed.runInInjectionContext(() =>
      roleGuard(createRoute(['ROLE_SHOP_OWNER']), dummyState),
    );

    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe('/dashboard');
    expect(toastService.toasts().some((t) => t.type === 'warning')).toBe(true);
    toastService.clearAll();
  });
});
