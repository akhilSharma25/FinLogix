import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { ApprovalRequestResponse } from '../governance/governance.models';
import { ApprovalsPageComponent } from './approvals-page.component';

const OWNER_ID = '20000000-0000-4000-8000-000000000001';
const CLERK_ID = '20000000-0000-4000-8000-000000000002';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeOwnerJwt(): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: OWNER_ID,
      email: 'vikram@victorysports.in',
      roles: ['ROLE_SHOP_OWNER'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

const SELF_APPROVAL: ApprovalRequestResponse = {
  approvalId: 'apr-self-1',
  entityType: 'PURCHASE_ORDER',
  entityId: '60000000-0000-4000-8000-000000000001',
  displayRef: 'PO-2026-301',
  triggerReason: 'PO_LIMIT_EXCEEDED',
  thresholdText: 'PO total ₹75,000.00 exceeds Shop Policy limit ₹50,000.00',
  amountValue: 75000,
  requestedBy: OWNER_ID,
  requestedByName: 'Vikram Malhotra',
  reviewedBy: null,
  reviewedByName: null,
  status: 'PENDING',
  remarks: null,
  createdAt: '2026-12-08T10:00:00Z',
  reviewedAt: null,
  cancelledBy: null,
  cancelledAt: null,
  cancellationReason: null,
};

const PEER_APPROVAL: ApprovalRequestResponse = {
  approvalId: 'apr-peer-2',
  entityType: 'SALES_ORDER',
  entityId: '90000000-0000-4000-8000-000000000002',
  displayRef: 'SO-2026-402',
  triggerReason: 'DISCOUNT_CAP_EXCEEDED',
  thresholdText: 'Discount 12.00% > 5.00% Max Cap',
  amountValue: 17600,
  requestedBy: CLERK_ID,
  requestedByName: 'Priya Sharma',
  reviewedBy: null,
  reviewedByName: null,
  status: 'PENDING',
  remarks: null,
  createdAt: '2026-12-09T11:00:00Z',
  reviewedAt: null,
  cancelledBy: null,
  cancelledAt: null,
  cancellationReason: null,
};

describe('ApprovalsPageComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeOwnerJwt());
    TestBed.configureTestingModule({
      imports: [ApprovalsPageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('disables BOTH Approve and Reject with Maker != Checker indicator on owner self-initiated requests', () => {
    const fixture = TestBed.createComponent(ApprovalsPageComponent);
    fixture.detectChanges();

    const listReq = httpMock.expectOne('/api/v1/approvals?page=0&size=100');
    listReq.flush({
      content: [SELF_APPROVAL, PEER_APPROVAL],
      page: 0,
      size: 100,
      totalElements: 2,
      totalPages: 1,
      last: true,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const rows = Array.from(el.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(2);

    // Self-initiated request row (even though active user is ROLE_SHOP_OWNER)
    const selfRow = rows[0]!;
    expect(selfRow.textContent).toContain('Vikram Malhotra');
    expect(selfRow.textContent).not.toContain(OWNER_ID);
    expect(selfRow.textContent).toContain('Self-review blocked (Maker != Checker)');
    const selfButtons = Array.from(selfRow.querySelectorAll('button'));
    const selfApprove = selfButtons.find((b) => b.textContent?.trim() === 'Approve');
    const selfReject = selfButtons.find((b) => b.textContent?.trim() === 'Reject');
    expect(selfApprove?.disabled).toBe(true);
    expect(selfReject?.disabled).toBe(true);

    // Peer-initiated request row displays full name (not UUID) and horizontal actions
    const peerRow = rows[1]!;
    expect(peerRow.textContent).toContain('Priya Sharma');
    expect(peerRow.textContent).not.toContain(CLERK_ID);
    expect(peerRow.textContent).not.toContain('Self-review blocked');
    const actionBar = peerRow.querySelector('td:last-child > div') as HTMLElement;
    expect(actionBar.className).toContain('flex-row');
    expect(actionBar.className).toContain('flex-nowrap');
    expect(peerRow.querySelector('a')?.textContent?.trim()).toBe('View Order');
    const peerButtons = Array.from(peerRow.querySelectorAll('button'));
    const peerApprove = peerButtons.find((b) => b.textContent?.trim() === 'Approve');
    const peerReject = peerButtons.find((b) => b.textContent?.trim() === 'Reject');
    expect(peerApprove?.disabled).toBe(false);
    expect(peerReject?.disabled).toBe(false);
  });

  it('submits decision for another user request and removes the processed approval from the queue', () => {
    const fixture = TestBed.createComponent(ApprovalsPageComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/approvals?page=0&size=100').flush({
      content: [SELF_APPROVAL, PEER_APPROVAL],
      page: 0,
      size: 100,
      totalElements: 2,
      totalPages: 1,
      last: true,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const peerRow = Array.from(el.querySelectorAll('tbody tr'))[1]!;
    const approveBtn = Array.from(peerRow.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Approve',
    );
    approveBtn!.click();
    fixture.detectChanges();

    const modal = el.querySelector('[aria-label="Confirm Governance Decision"]') as HTMLElement;
    expect(modal).toBeTruthy();

    const remarksInput = modal.querySelector('#approval-remarks') as HTMLTextAreaElement;
    remarksInput.value = 'Bulk academy order approved';
    remarksInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = modal.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const decisionReq = httpMock.expectOne(`/api/v1/approvals/${PEER_APPROVAL.approvalId}/decision`);
    expect(decisionReq.request.method).toBe('POST');
    expect(decisionReq.request.body).toEqual({
      decision: 'APPROVED',
      remarks: 'Bulk academy order approved',
    });
    expect('reviewedBy' in decisionReq.request.body).toBe(false);
    expect('actorId' in decisionReq.request.body).toBe(false);
    decisionReq.flush({ ...PEER_APPROVAL, status: 'APPROVED', reviewedBy: OWNER_ID });
    fixture.detectChanges();

    expect(remainingRows(el).length).toBe(1);
    expect(remainingRows(el)[0]?.textContent).toContain('PO-2026-301');

    httpMock.expectOne('/api/v1/finance/alerts?page=0&size=1&status=OPEN').flush({
      content: [],
      page: 0,
      size: 1,
      totalElements: 0,
      totalPages: 1,
      last: true,
    });
    httpMock.expectOne('/api/v1/approvals?page=0&size=1&status=PENDING').flush({
      content: [SELF_APPROVAL],
      page: 0,
      size: 1,
      totalElements: 1,
      totalPages: 1,
      last: true,
    });
  });
});

function remainingRows(el: HTMLElement): HTMLTableRowElement[] {
  return Array.from(el.querySelectorAll<HTMLTableRowElement>('tbody tr'));
}
