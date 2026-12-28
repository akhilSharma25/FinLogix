import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ToastService } from '../../shared/toast.service';
import { authInterceptor } from './auth.interceptor';
import { AuthStore, FINLOGIX_JWT_STORAGE_KEY } from './auth.store';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeValidJwt(): string {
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

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authStore: AuthStore;
  let toastService: ToastService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeValidJwt());

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);
    toastService = TestBed.inject(ToastService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
    toastService.clearAll();
    localStorage.clear();
  });

  it('attaches Authorization Bearer header on protected /api/v1/** requests', () => {
    http.get('/api/v1/products').subscribe();

    const req = httpMock.expectOne('/api/v1/products');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${authStore.token()}`);
    req.flush([]);
  });

  it('skips Authorization header on /api/v1/auth/login', () => {
    http.post('/api/v1/auth/login', { email: 'vikram@victorysports.in', password: 'secret' }).subscribe();

    const req = httpMock.expectOne('/api/v1/auth/login');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('logs out and redirects to /login on 401 from protected endpoints', () => {
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);
    let capturedError: HttpErrorResponse | undefined;

    http.get('/api/v1/products').subscribe({
      error: (err: HttpErrorResponse) => {
        capturedError = err;
      },
    });

    const req = httpMock.expectOne('/api/v1/products');
    req.flush(
      {
        timestamp: '2026-12-12T10:00:00Z',
        status: 401,
        errorCode: 'UNAUTHORIZED',
        message: 'Token expired.',
        path: '/api/v1/products',
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(authStore.token()).toBeNull();
    expect(localStorage.getItem(FINLOGIX_JWT_STORAGE_KEY)).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith(['/login']);
    expect(toastService.toasts().some((t) => t.type === 'error')).toBe(true);
    expect(capturedError?.error?.errorCode).toBe('UNAUTHORIZED');
  });

  it('does not trigger logout redirect on 401 from /api/v1/auth/login', () => {
    const logoutSpy = spyOn(authStore, 'logout');

    http.post('/api/v1/auth/login', { email: 'bad@victorysports.in', password: 'wrong' }).subscribe({
      error: () => {
        // expected
      },
    });

    const req = httpMock.expectOne('/api/v1/auth/login');
    req.flush(
      {
        timestamp: '2026-12-12T10:00:00Z',
        status: 401,
        errorCode: 'UNAUTHORIZED',
        message: 'Invalid email or password.',
        path: '/api/v1/auth/login',
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(logoutSpy).not.toHaveBeenCalled();
  });

  it('shows access denied toast and preserves ApiErrorResponse on 403', () => {
    let capturedError: HttpErrorResponse | undefined;

    http.delete('/api/v1/vendors/123').subscribe({
      error: (err: HttpErrorResponse) => {
        capturedError = err;
      },
    });

    const req = httpMock.expectOne('/api/v1/vendors/123');
    req.flush(
      {
        timestamp: '2026-12-12T10:00:00Z',
        status: 403,
        errorCode: 'FORBIDDEN',
        message: 'Only Shop Owner may deactivate vendors.',
        path: '/api/v1/vendors/123',
      },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(toastService.toasts().some((t) => t.type === 'error' && t.title === 'Access Denied')).toBe(
      true,
    );
    expect(capturedError?.error?.message).toBe('Only Shop Owner may deactivate vendors.');
  });
});
