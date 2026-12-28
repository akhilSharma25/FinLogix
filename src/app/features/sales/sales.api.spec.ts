import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SalesApiService } from './sales.api';
import { CreateCustomerRequest, CreateSalesOrderRequest, UpdateCustomerRequest } from './sales.models';

describe('SalesApiService', () => {
  let service: SalesApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SalesApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('calls GET/POST/PUT/PATCH/DELETE customer endpoints with query params and zero forged actor fields', () => {
    service.getCustomers(false, true, 'B2B').subscribe();
    const listReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/v1/customers' &&
        r.params.get('activeOnly') === 'false' &&
        r.params.get('includeDeleted') === 'true' &&
        r.params.get('type') === 'B2B',
    );
    expect(listReq.request.method).toBe('GET');
    listReq.flush([]);

    const customerId = '80000000-0000-4000-8000-000000000001';
    service.getCustomerById(customerId).subscribe();
    expect(httpMock.expectOne(`/api/v1/customers/${customerId}`).request.method).toBe('GET');

    const createPayload: CreateCustomerRequest = {
      customerType: 'B2B',
      companyName: 'Royal Cricket Academy',
      contactPerson: 'Sandeep Verma',
      phone: '9811223344',
      city: 'Meerut',
      gstin: '09AABCR8821C1Z4',
      creditLimit: 100000,
    };
    service.createCustomer(createPayload).subscribe();
    const postReq = httpMock.expectOne('/api/v1/customers');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual(createPayload);
    expect('createdBy' in postReq.request.body).toBe(false);
    expect('deletedBy' in postReq.request.body).toBe(false);
    expect('actorId' in postReq.request.body).toBe(false);
    postReq.flush({});

    const updatePayload: UpdateCustomerRequest = {
      ...createPayload,
      status: 'ACTIVE',
    };
    service.updateCustomer(customerId, updatePayload).subscribe();
    const putReq = httpMock.expectOne(`/api/v1/customers/${customerId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updatePayload);
    putReq.flush({});

    service.updateCustomerCreditLimit(customerId, 150000).subscribe();
    const limitReq = httpMock.expectOne(`/api/v1/customers/${customerId}/credit-limit`);
    expect(limitReq.request.method).toBe('PATCH');
    expect(limitReq.request.body).toEqual({ creditLimit: 150000 });
    limitReq.flush({});

    service.updateCustomerStatus(customerId, 'HOLD').subscribe();
    const statusReq = httpMock.expectOne(
      (r) => r.url === `/api/v1/customers/${customerId}/status` && r.params.get('status') === 'HOLD',
    );
    expect(statusReq.request.method).toBe('PATCH');
    statusReq.flush({});

    service.deactivateCustomer(customerId).subscribe();
    expect(httpMock.expectOne(`/api/v1/customers/${customerId}`).request.method).toBe('DELETE');

    service.reactivateCustomer(customerId).subscribe();
    const reactivateReq = httpMock.expectOne(`/api/v1/customers/${customerId}/reactivate`);
    expect(reactivateReq.request.method).toBe('PATCH');
    expect(reactivateReq.request.body).toEqual({});
    reactivateReq.flush({});
  });

  it('calls sales order endpoints cleanly without forged actor IDs', () => {
    const orderId = '90000000-0000-4000-8000-000000000001';

    service.getSalesOrders('APPROVED').subscribe();
    const listReq = httpMock.expectOne(
      (r) => r.url === '/api/v1/sales-orders' && r.params.get('status') === 'APPROVED',
    );
    expect(listReq.request.method).toBe('GET');
    listReq.flush([]);

    service.getSalesOrderById(orderId).subscribe();
    expect(httpMock.expectOne(`/api/v1/sales-orders/${orderId}`).request.method).toBe('GET');

    const createOrderPayload: CreateSalesOrderRequest = {
      customerId: '80000000-0000-4000-8000-000000000001',
      discountPct: 4.5,
      deliveryMode: 'LOCAL_DELIVERY',
      deliveryCharge: 250,
      items: [
        {
          productId: '40000000-0000-4000-8000-000000000001',
          quantity: 5,
          unitSellingPrice: 2000,
        },
      ],
    };
    service.createSalesOrder(createOrderPayload).subscribe();
    const postOrderReq = httpMock.expectOne('/api/v1/sales-orders');
    expect(postOrderReq.request.method).toBe('POST');
    expect(postOrderReq.request.body).toEqual(createOrderPayload);
    expect('createdBy' in postOrderReq.request.body).toBe(false);
    expect('actorId' in postOrderReq.request.body).toBe(false);
    postOrderReq.flush({});

    service.completeSalesOrder(orderId).subscribe();
    expect(httpMock.expectOne(`/api/v1/sales-orders/${orderId}/complete`).request.method).toBe(
      'POST',
    );

    service.cancelSalesOrder(orderId).subscribe();
    expect(httpMock.expectOne(`/api/v1/sales-orders/${orderId}/cancel`).request.method).toBe('POST');
  });
});
