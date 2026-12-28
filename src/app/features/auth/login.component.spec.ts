import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { LoginResponse } from '../../core/models/auth.models';
import { LoginComponent } from './login.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeJwt(): string {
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

describe('LoginComponent', () => {
  let httpMock: HttpTestingController;
  let router: Router;

  function setup(queryParams: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  }

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('validates invalid form inputs without submitting HTTP login', () => {
    localStorage.clear();
    setup();
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    httpMock.expectNone('/api/v1/auth/login');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('valid email address');
  });

  it('logs in via /api/v1/auth/login and redirects to returnUrl or /dashboard', () => {
    localStorage.clear();
    setup({ returnUrl: '/inventory' });
    const navigateByUrlSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const emailInput = el.querySelector('#login-email') as HTMLInputElement;
    const passInput = el.querySelector('#login-password') as HTMLInputElement;
    emailInput.value = 'vikram@victorysports.in';
    emailInput.dispatchEvent(new Event('input'));
    passInput.value = 'FinLogix@2026';
    passInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const token = makeJwt();
    const loginRes: LoginResponse = {
      accessToken: token,
      tokenType: 'Bearer',
      expiresInMs: 86_400_000,
      user: {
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
    };

    const req = httpMock.expectOne('/api/v1/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      email: 'vikram@victorysports.in',
      password: 'FinLogix@2026',
    });
    req.flush(loginRes);
    fixture.detectChanges();

    expect(navigateByUrlSpy).toHaveBeenCalledWith('/inventory');
  });

  it('displays backend error message inline when credentials are rejected with 401', () => {
    localStorage.clear();
    setup();
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const emailInput = el.querySelector('#login-email') as HTMLInputElement;
    const passInput = el.querySelector('#login-password') as HTMLInputElement;
    emailInput.value = 'vikram@victorysports.in';
    emailInput.dispatchEvent(new Event('input'));
    passInput.value = 'WrongPassword';
    passInput.dispatchEvent(new Event('input'));

    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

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
    fixture.detectChanges();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Invalid email or password.');
  });

  it('redirects already-authenticated users immediately to /dashboard on init', () => {
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeJwt());
    setup();
    const navigateByUrlSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    expect(navigateByUrlSpy).toHaveBeenCalledWith('/dashboard');
  });

  it('redirects Sales Officer without returnUrl to /sales after sign-in', () => {
    localStorage.clear();
    setup();
    const navigateByUrlSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;

    const emailInput = el.querySelector('#login-email') as HTMLInputElement;
    const passInput = el.querySelector('#login-password') as HTMLInputElement;
    emailInput.value = 'sales@shop.local';
    emailInput.dispatchEvent(new Event('input'));
    passInput.value = 'FinLogix@2026';
    passInput.dispatchEvent(new Event('input'));

    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const salesJwt = [
      encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
      encodeBase64Url({
        sub: '20000000-0000-4000-8000-000000000005',
        email: 'sales@shop.local',
        roles: ['ROLE_SALES_OFFICER'],
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
      'sig',
    ].join('.');

    const req = httpMock.expectOne('/api/v1/auth/login');
    req.flush({
      accessToken: salesJwt,
      tokenType: 'Bearer',
      expiresInMs: 86_400_000,
      user: {
        userId: '20000000-0000-4000-8000-000000000005',
        fullName: 'Sales User',
        email: 'sales@shop.local',
        phone: '9800000005',
        status: 'ACTIVE',
        createdBy: null,
        createdAt: '2026-04-01T09:00:00Z',
        roleCodes: ['ROLE_SALES_OFFICER'],
        roleDisplayNames: ['Sales Officer'],
        authorityLevel: 3,
      },
    } satisfies LoginResponse);
    fixture.detectChanges();

    expect(navigateByUrlSpy).toHaveBeenCalledWith('/sales');
  });
});
