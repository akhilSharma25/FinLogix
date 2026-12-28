import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../core/config/environment';
import {
  CreateCustomerRequest,
  CreateSalesOrderRequest,
  CustomerResponse,
  CustomerStatus,
  CustomerType,
  SalesOrderResponse,
  SalesOrderStatus,
  UpdateCustomerCreditLimitRequest,
  UpdateCustomerRequest,
} from './sales.models';

@Injectable({ providedIn: 'root' })
export class SalesApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  getCustomers(
    activeOnly = true,
    includeDeleted = false,
    type?: CustomerType | null,
  ): Observable<CustomerResponse[]> {
    let params = new HttpParams()
      .set('activeOnly', String(activeOnly))
      .set('includeDeleted', String(includeDeleted));
    if (type) {
      params = params.set('type', type);
    }
    return this.http.get<CustomerResponse[]>(`${this.baseUrl}/customers`, { params });
  }

  getCustomerById(customerId: string): Observable<CustomerResponse> {
    return this.http.get<CustomerResponse>(`${this.baseUrl}/customers/${customerId}`);
  }

  createCustomer(payload: CreateCustomerRequest): Observable<CustomerResponse> {
    return this.http.post<CustomerResponse>(`${this.baseUrl}/customers`, payload);
  }

  updateCustomer(customerId: string, payload: UpdateCustomerRequest): Observable<CustomerResponse> {
    return this.http.put<CustomerResponse>(`${this.baseUrl}/customers/${customerId}`, payload);
  }

  updateCustomerCreditLimit(
    customerId: string,
    creditLimit: number,
  ): Observable<CustomerResponse> {
    const body: UpdateCustomerCreditLimitRequest = { creditLimit };
    return this.http.patch<CustomerResponse>(
      `${this.baseUrl}/customers/${customerId}/credit-limit`,
      body,
    );
  }

  updateCustomerStatus(customerId: string, status: CustomerStatus): Observable<CustomerResponse> {
    const params = new HttpParams().set('status', status);
    return this.http.patch<CustomerResponse>(
      `${this.baseUrl}/customers/${customerId}/status`,
      {},
      { params },
    );
  }

  deactivateCustomer(customerId: string): Observable<CustomerResponse> {
    return this.http.delete<CustomerResponse>(`${this.baseUrl}/customers/${customerId}`);
  }

  reactivateCustomer(customerId: string): Observable<CustomerResponse> {
    return this.http.patch<CustomerResponse>(
      `${this.baseUrl}/customers/${customerId}/reactivate`,
      {},
    );
  }

  getSalesOrders(status?: SalesOrderStatus | null): Observable<SalesOrderResponse[]> {
    let params = new HttpParams();
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<SalesOrderResponse[]>(`${this.baseUrl}/sales-orders`, { params });
  }

  getSalesOrderById(orderId: string): Observable<SalesOrderResponse> {
    return this.http.get<SalesOrderResponse>(`${this.baseUrl}/sales-orders/${orderId}`);
  }

  createSalesOrder(payload: CreateSalesOrderRequest): Observable<SalesOrderResponse> {
    return this.http.post<SalesOrderResponse>(`${this.baseUrl}/sales-orders`, payload);
  }

  completeSalesOrder(orderId: string): Observable<SalesOrderResponse> {
    return this.http.post<SalesOrderResponse>(
      `${this.baseUrl}/sales-orders/${orderId}/complete`,
      {},
    );
  }

  cancelSalesOrder(orderId: string): Observable<SalesOrderResponse> {
    return this.http.post<SalesOrderResponse>(
      `${this.baseUrl}/sales-orders/${orderId}/cancel`,
      {},
    );
  }
}
