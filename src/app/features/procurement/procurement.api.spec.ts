import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProcurementApiService } from './procurement.api';
import {
  CreatePurchaseOrderRequest,
  ReceivePurchaseOrderRequest,
  SaveVendorRequest,
  UpsertVendorQuoteRequest,
} from './procurement.models';

describe('ProcurementApiService', () => {
  let service: ProcurementApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProcurementApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('calls GET /api/v1/vendors with activeOnly and includeDeleted query params and reliability endpoints', () => {
    service.getVendors(false, true).subscribe();
    const vendorsReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/v1/vendors' &&
        r.params.get('activeOnly') === 'false' &&
        r.params.get('includeDeleted') === 'true',
    );
    expect(vendorsReq.request.method).toBe('GET');
    vendorsReq.flush([]);

    const vendorId = '50000000-0000-4000-8000-000000000001';
    service.getVendorById(vendorId).subscribe();
    expect(httpMock.expectOne(`/api/v1/vendors/${vendorId}`).request.method).toBe('GET');

    service.getVendorReliabilityScorecards().subscribe();
    expect(httpMock.expectOne('/api/v1/vendors/reliability').request.method).toBe('GET');
  });

  it('calls POST/PUT/DELETE/PATCH vendor lifecycle endpoints without forged actor fields', () => {
    const vendorId = '50000000-0000-4000-8000-000000000002';
    const payload: SaveVendorRequest = {
      legalName: 'Meerut willow Craft Pvt Ltd',
      gstin: '09AABCM1234K1Z9',
      contactPerson: 'Rajesh Sharma',
      phone: '9837011223',
      email: 'sales@meerutwillow.in',
      paymentTerms: 'Net 15 Days',
    };

    service.createVendor(payload).subscribe();
    const postReq = httpMock.expectOne('/api/v1/vendors');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual(payload);
    expect('createdBy' in postReq.request.body).toBe(false);
    expect('deletedBy' in postReq.request.body).toBe(false);
    expect('actorId' in postReq.request.body).toBe(false);
    postReq.flush({});

    service.updateVendor(vendorId, payload).subscribe();
    const putReq = httpMock.expectOne(`/api/v1/vendors/${vendorId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(payload);
    putReq.flush({});

    service.deactivateVendor(vendorId).subscribe();
    const deleteReq = httpMock.expectOne(`/api/v1/vendors/${vendorId}`);
    expect(deleteReq.request.method).toBe('DELETE');
    deleteReq.flush({});

    service.reactivateVendor(vendorId).subscribe();
    const reactivateReq = httpMock.expectOne(`/api/v1/vendors/${vendorId}/reactivate`);
    expect(reactivateReq.request.method).toBe('PATCH');
    expect(reactivateReq.request.body).toEqual({});
    reactivateReq.flush({});
  });

  it('calls vendor quotes, product comparison, and shortfall comparison endpoints', () => {
    const vendorId = '50000000-0000-4000-8000-000000000001';
    const productId = '40000000-0000-4000-8000-000000000001';

    service.getVendorQuotes(vendorId).subscribe();
    expect(httpMock.expectOne(`/api/v1/vendors/${vendorId}/quotes`).request.method).toBe('GET');

    const quotePayload: UpsertVendorQuoteRequest = {
      productId,
      quotedUnitPrice: 1380,
      leadTimeDays: 4,
    };
    service.upsertVendorQuote(vendorId, quotePayload).subscribe();
    const putQuoteReq = httpMock.expectOne(`/api/v1/vendors/${vendorId}/quotes`);
    expect(putQuoteReq.request.method).toBe('PUT');
    expect(putQuoteReq.request.body).toEqual(quotePayload);
    expect('actorId' in putQuoteReq.request.body).toBe(false);
    putQuoteReq.flush({});

    service.getProductVendorComparison(productId).subscribe();
    expect(httpMock.expectOne(`/api/v1/products/${productId}/vendor-comparison`).request.method).toBe(
      'GET',
    );

    service.getShortfallComparisons().subscribe();
    expect(httpMock.expectOne('/api/v1/procurement/shortfall-comparison').request.method).toBe(
      'GET',
    );
  });

  it('calls purchase order and GRN endpoints with exact verbs and clean payloads', () => {
    const poId = '60000000-0000-4000-8000-000000000001';
    const receiptId = '70000000-0000-4000-8000-000000000001';

    service.getPurchaseOrders('APPROVED').subscribe();
    const listReq = httpMock.expectOne(
      (r) => r.url === '/api/v1/purchase-orders' && r.params.get('status') === 'APPROVED',
    );
    expect(listReq.request.method).toBe('GET');
    listReq.flush([]);

    service.getPurchaseOrderById(poId).subscribe();
    expect(httpMock.expectOne(`/api/v1/purchase-orders/${poId}`).request.method).toBe('GET');

    const createPoPayload: CreatePurchaseOrderRequest = {
      vendorId: '50000000-0000-4000-8000-000000000001',
      expectedDeliveryDate: '2026-12-20',
      items: [
        {
          productId: '40000000-0000-4000-8000-000000000001',
          orderedQty: 20,
          unitPrice: 1380,
          baselinePrice: 1400,
        },
      ],
    };
    service.createPurchaseOrder(createPoPayload).subscribe();
    const postPoReq = httpMock.expectOne('/api/v1/purchase-orders');
    expect(postPoReq.request.method).toBe('POST');
    expect(postPoReq.request.body).toEqual(createPoPayload);
    expect('createdBy' in postPoReq.request.body).toBe(false);
    expect('actorId' in postPoReq.request.body).toBe(false);
    postPoReq.flush({});

    service.cancelPurchaseOrder(poId, 'Supplier price spike').subscribe();
    const cancelReq = httpMock.expectOne(`/api/v1/purchase-orders/${poId}/cancel`);
    expect(cancelReq.request.method).toBe('POST');
    expect(cancelReq.request.body).toEqual({ cancelReason: 'Supplier price spike' });
    cancelReq.flush({});

    const receivePayload: ReceivePurchaseOrderRequest = {
      receiptRefNumber: 'GRN-2026-099',
      documentUrl: 'https://victorysports.in/docs/grn-099.pdf',
      actualReceivedDate: '2026-12-19',
      remarks: 'Verified at godown dock',
      items: [
        {
          poItemId: '61000000-0000-4000-8000-000000000001',
          receivedQty: 20,
          damagedQty: 2,
          issueTag: 'BROKEN_IN_TRANSIT',
        },
      ],
    };
    service.receivePurchaseOrder(poId, receivePayload).subscribe();
    const receiveReq = httpMock.expectOne(`/api/v1/purchase-orders/${poId}/receive`);
    expect(receiveReq.request.method).toBe('POST');
    expect(receiveReq.request.body).toEqual(receivePayload);
    expect('receivedBy' in receiveReq.request.body).toBe(false);
    expect('actorId' in receiveReq.request.body).toBe(false);
    receiveReq.flush({});

    service.getGoodsReceipts().subscribe();
    expect(httpMock.expectOne('/api/v1/goods-receipts').request.method).toBe('GET');

    service.getGoodsReceiptById(receiptId).subscribe();
    expect(httpMock.expectOne(`/api/v1/goods-receipts/${receiptId}`).request.method).toBe('GET');
  });
});
