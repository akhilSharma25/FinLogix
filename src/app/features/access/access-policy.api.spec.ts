import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccessPolicyApiService } from './access-policy.api.service';
import { CreateUserRequest, UpdateShopPolicyRequest, UpdateUserRequest } from './access-policy.models';

describe('AccessPolicyApiService', () => {
  let service: AccessPolicyApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AccessPolicyApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches users, roles, and singleton shop policy from exact /api/v1 endpoints', () => {
    service.getUsers().subscribe();
    expect(httpMock.expectOne('/api/v1/users').request.method).toBe('GET');

    service.getRoles().subscribe();
    expect(httpMock.expectOne('/api/v1/roles').request.method).toBe('GET');

    service.getPolicy().subscribe();
    expect(httpMock.expectOne('/api/v1/policy').request.method).toBe('GET');
  });

  it('posts CreateUserRequest without forged actor fields', () => {
    const payload: CreateUserRequest = {
      fullName: 'Neha Kapoor',
      email: 'neha@victorysports.in',
      phone: '9845122334',
      rawPassword: 'FinLogix@2026',
      roleCodes: ['ROLE_STOREKEEPER'],
    };

    service.createUser(payload).subscribe();

    const req = httpMock.expectOne('/api/v1/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    expect('createdBy' in req.request.body).toBe(false);
    expect('actorId' in req.request.body).toBe(false);
    req.flush({});
  });

  it('sends PUT /users/{id}, PATCH /users/{id}/status, and PUT /policy cleanly without actor spoofing', () => {
    const userId = '20000000-0000-4000-8000-000000000003';
    const updatePayload: UpdateUserRequest = {
      fullName: 'Arjun Mehta',
      email: 'arjun@victorysports.in',
      phone: '9811045203',
      rawPassword: null,
      status: 'ACTIVE',
      roleCodes: ['ROLE_STOREKEEPER', 'ROLE_PROCUREMENT_CLERK'],
    };

    service.updateUser(userId, updatePayload).subscribe();
    const putUserReq = httpMock.expectOne(`/api/v1/users/${userId}`);
    expect(putUserReq.request.method).toBe('PUT');
    expect(putUserReq.request.body).toEqual(updatePayload);
    putUserReq.flush({});

    service.updateUserStatus(userId, 'SUSPENDED').subscribe();
    const patchStatusReq = httpMock.expectOne(`/api/v1/users/${userId}/status`);
    expect(patchStatusReq.request.method).toBe('PATCH');
    expect(patchStatusReq.request.body).toEqual({ status: 'SUSPENDED' });
    patchStatusReq.flush({});

    const policyPayload: UpdateShopPolicyRequest = {
      shopName: 'Victory Sports Emporium',
      shopGstin: '09AABCV4821M1Z5',
      shopAddress: 'Meerut, UP',
      currency: 'INR',
      poApprovalLimit: 0,
      maxDiscountPct: 0,
      priceSpikeAlertPct: 10,
      minAcceptableMarginPct: 15,
      maxVendorDefectPct: 5,
      minVendorOntimePct: 80,
    };

    service.updatePolicy(policyPayload).subscribe();
    const putPolicyReq = httpMock.expectOne('/api/v1/policy');
    expect(putPolicyReq.request.method).toBe('PUT');
    expect(putPolicyReq.request.body).toEqual(policyPayload);
    expect('updatedBy' in putPolicyReq.request.body).toBe(false);
    expect('actorId' in putPolicyReq.request.body).toBe(false);
    putPolicyReq.flush({});
  });
});
