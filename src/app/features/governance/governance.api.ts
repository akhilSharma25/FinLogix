import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../core/config/environment';
import {
  AlertStatus,
  AlertType,
  ApprovalDecisionRequest,
  ApprovalEntityType,
  ApprovalRequestResponse,
  ApprovalStatus,
  FinancialAlertResponse,
  PagedResponse,
  RepriceProductRequest,
  RepriceProductResponse,
  SupplyChainShockRequest,
  SupplyChainShockResponse,
} from './governance.models';

export interface ApprovalListFilters {
  readonly status?: ApprovalStatus | null;
  readonly entityType?: ApprovalEntityType | null;
  readonly entityId?: string | null;
  readonly page?: number;
  readonly size?: number;
}

export interface AlertListFilters {
  readonly status?: AlertStatus | null;
  readonly alertType?: AlertType | null;
  readonly productId?: string | null;
  readonly vendorId?: string | null;
  readonly page?: number;
  readonly size?: number;
}

@Injectable({ providedIn: 'root' })
export class GovernanceApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  getApprovals(
    filters: ApprovalListFilters = {},
  ): Observable<PagedResponse<ApprovalRequestResponse>> {
    let params = new HttpParams()
      .set('page', String(filters.page ?? 0))
      .set('size', String(filters.size ?? 50));

    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.entityType) {
      params = params.set('entityType', filters.entityType);
    }
    if (filters.entityId) {
      params = params.set('entityId', filters.entityId);
    }

    return this.http.get<PagedResponse<ApprovalRequestResponse>>(`${this.baseUrl}/approvals`, {
      params,
    });
  }

  decideApproval(
    approvalId: string,
    payload: ApprovalDecisionRequest,
  ): Observable<ApprovalRequestResponse> {
    return this.http.post<ApprovalRequestResponse>(
      `${this.baseUrl}/approvals/${approvalId}/decision`,
      payload,
    );
  }

  retryApprovalCallback(
    approvalId: string,
    payload: ApprovalDecisionRequest,
  ): Observable<ApprovalRequestResponse> {
    return this.http.post<ApprovalRequestResponse>(
      `${this.baseUrl}/approvals/${approvalId}/retry`,
      payload,
    );
  }

  getAlerts(filters: AlertListFilters = {}): Observable<PagedResponse<FinancialAlertResponse>> {
    let params = new HttpParams()
      .set('page', String(filters.page ?? 0))
      .set('size', String(filters.size ?? 50));

    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.alertType) {
      params = params.set('alertType', filters.alertType);
    }
    if (filters.productId) {
      params = params.set('productId', filters.productId);
    }
    if (filters.vendorId) {
      params = params.set('vendorId', filters.vendorId);
    }

    return this.http.get<PagedResponse<FinancialAlertResponse>>(`${this.baseUrl}/finance/alerts`, {
      params,
    });
  }

  acknowledgeAlert(alertId: string): Observable<FinancialAlertResponse> {
    return this.http.post<FinancialAlertResponse>(
      `${this.baseUrl}/finance/alerts/${alertId}/acknowledge`,
      {},
    );
  }

  resolveAlert(alertId: string): Observable<FinancialAlertResponse> {
    return this.http.post<FinancialAlertResponse>(
      `${this.baseUrl}/finance/alerts/${alertId}/resolve`,
      {},
    );
  }

  resolveAlertWithPriceRevision(
    alertId: string,
    newSellingPrice: number,
  ): Observable<FinancialAlertResponse> {
    const body: RepriceProductRequest = { newSellingPrice };
    return this.http.post<FinancialAlertResponse>(
      `${this.baseUrl}/finance/alerts/${alertId}/resolve-reprice`,
      body,
    );
  }

  repriceProduct(productId: string, newSellingPrice: number): Observable<RepriceProductResponse> {
    const body: RepriceProductRequest = { newSellingPrice };
    return this.http.post<RepriceProductResponse>(
      `${this.baseUrl}/finance/products/${productId}/reprice`,
      body,
    );
  }

  simulateShock(payload: SupplyChainShockRequest): Observable<SupplyChainShockResponse> {
    return this.http.post<SupplyChainShockResponse>(
      `${this.baseUrl}/finance/shock-simulation`,
      payload,
    );
  }
}
