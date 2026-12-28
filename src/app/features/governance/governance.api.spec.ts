import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GovernanceApiService } from './governance.api';
import { ApprovalDecisionRequest, SupplyChainShockRequest } from './governance.models';

describe('GovernanceApiService', () => {
  let service: GovernanceApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GovernanceApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('calls approval list, decision, and retry endpoints cleanly without forged actor IDs', () => {
    const approvalId = 'a0000000-0000-4000-8000-000000000001';

    service.getApprovals({ status: 'PENDING', entityType: 'PURCHASE_ORDER', page: 0, size: 25 }).subscribe();
    const listReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/v1/approvals' &&
        r.params.get('status') === 'PENDING' &&
        r.params.get('entityType') === 'PURCHASE_ORDER' &&
        r.params.get('page') === '0' &&
        r.params.get('size') === '25',
    );
    expect(listReq.request.method).toBe('GET');
    listReq.flush({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0, last: true });

    const decisionPayload: ApprovalDecisionRequest = {
      decision: 'APPROVED',
      remarks: 'Verified supplier track record',
    };
    service.decideApproval(approvalId, decisionPayload).subscribe();
    const decideReq = httpMock.expectOne(`/api/v1/approvals/${approvalId}/decision`);
    expect(decideReq.request.method).toBe('POST');
    expect(decideReq.request.body).toEqual(decisionPayload);
    expect('reviewedBy' in decideReq.request.body).toBe(false);
    expect('actorId' in decideReq.request.body).toBe(false);
    decideReq.flush({});

    service.retryApprovalCallback(approvalId, decisionPayload).subscribe();
    expect(httpMock.expectOne(`/api/v1/approvals/${approvalId}/retry`).request.method).toBe('POST');
  });

  it('calls finance alerts, reprice, and shock simulation endpoints without forged actor fields', () => {
    const alertId = 'b0000000-0000-4000-8000-000000000001';
    const productId = '40000000-0000-4000-8000-000000000001';

    service.getAlerts({ status: 'OPEN', alertType: 'PRICE_SPIKE_ALERT', page: 0, size: 50 }).subscribe();
    const alertsReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/v1/finance/alerts' &&
        r.params.get('status') === 'OPEN' &&
        r.params.get('alertType') === 'PRICE_SPIKE_ALERT' &&
        r.params.get('page') === '0' &&
        r.params.get('size') === '50',
    );
    expect(alertsReq.request.method).toBe('GET');
    alertsReq.flush({ content: [], page: 0, size: 50, totalElements: 0, totalPages: 0, last: true });

    service.acknowledgeAlert(alertId).subscribe();
    expect(httpMock.expectOne(`/api/v1/finance/alerts/${alertId}/acknowledge`).request.method).toBe(
      'POST',
    );

    service.resolveAlert(alertId).subscribe();
    const resolveReq = httpMock.expectOne(`/api/v1/finance/alerts/${alertId}/resolve`);
    expect(resolveReq.request.method).toBe('POST');
    expect('resolvedBy' in resolveReq.request.body).toBe(false);
    resolveReq.flush({});

    service.resolveAlertWithPriceRevision(alertId, 2350).subscribe();
    const resolveRepriceReq = httpMock.expectOne(
      `/api/v1/finance/alerts/${alertId}/resolve-reprice`,
    );
    expect(resolveRepriceReq.request.method).toBe('POST');
    expect(resolveRepriceReq.request.body).toEqual({ newSellingPrice: 2350 });
    resolveRepriceReq.flush({});

    service.repriceProduct(productId, 2299.5).subscribe();
    const repriceReq = httpMock.expectOne(`/api/v1/finance/products/${productId}/reprice`);
    expect(repriceReq.request.method).toBe('POST');
    expect(repriceReq.request.body).toEqual({ newSellingPrice: 2299.5 });
    expect('actorId' in repriceReq.request.body).toBe(false);
    repriceReq.flush({});

    const shockPayload: SupplyChainShockRequest = {
      productId,
      supplierInflationPct: 14.5,
      vendorDefectPct: 10,
      currentLandedCost: null,
      currentSellingPrice: null,
    };
    service.simulateShock(shockPayload).subscribe();
    const simReq = httpMock.expectOne('/api/v1/finance/shock-simulation');
    expect(simReq.request.method).toBe('POST');
    expect(simReq.request.body).toEqual(shockPayload);
    expect('actorId' in simReq.request.body).toBe(false);
    simReq.flush({});
  });
});
