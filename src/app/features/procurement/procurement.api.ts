import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../core/config/environment';
import {
  CancelPurchaseOrderRequest,
  CreatePurchaseOrderRequest,
  GoodsReceiptResponse,
  PurchaseOrderResponse,
  PurchaseOrderStatus,
  ReceivePurchaseOrderRequest,
  SaveVendorRequest,
  ShortfallItemDto,
  UpsertVendorQuoteRequest,
  VendorComparisonOptionDto,
  VendorProductQuoteResponse,
  VendorReliabilityDto,
  VendorResponse,
} from './procurement.models';

@Injectable({ providedIn: 'root' })
export class ProcurementApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  getVendors(activeOnly = true, includeDeleted = false): Observable<VendorResponse[]> {
    const params = new HttpParams()
      .set('activeOnly', String(activeOnly))
      .set('includeDeleted', String(includeDeleted));
    return this.http.get<VendorResponse[]>(`${this.baseUrl}/vendors`, { params });
  }

  getVendorById(vendorId: string): Observable<VendorResponse> {
    return this.http.get<VendorResponse>(`${this.baseUrl}/vendors/${vendorId}`);
  }

  getVendorReliabilityScorecards(): Observable<VendorReliabilityDto[]> {
    return this.http.get<VendorReliabilityDto[]>(`${this.baseUrl}/vendors/reliability`);
  }

  createVendor(payload: SaveVendorRequest): Observable<VendorResponse> {
    return this.http.post<VendorResponse>(`${this.baseUrl}/vendors`, payload);
  }

  updateVendor(vendorId: string, payload: SaveVendorRequest): Observable<VendorResponse> {
    return this.http.put<VendorResponse>(`${this.baseUrl}/vendors/${vendorId}`, payload);
  }

  deactivateVendor(vendorId: string): Observable<VendorResponse> {
    return this.http.delete<VendorResponse>(`${this.baseUrl}/vendors/${vendorId}`);
  }

  reactivateVendor(vendorId: string): Observable<VendorResponse> {
    return this.http.patch<VendorResponse>(`${this.baseUrl}/vendors/${vendorId}/reactivate`, {});
  }

  getVendorQuotes(vendorId: string): Observable<VendorProductQuoteResponse[]> {
    return this.http.get<VendorProductQuoteResponse[]>(`${this.baseUrl}/vendors/${vendorId}/quotes`);
  }

  upsertVendorQuote(
    vendorId: string,
    payload: UpsertVendorQuoteRequest,
  ): Observable<VendorProductQuoteResponse> {
    return this.http.put<VendorProductQuoteResponse>(
      `${this.baseUrl}/vendors/${vendorId}/quotes`,
      payload,
    );
  }

  getProductVendorComparison(productId: string): Observable<VendorComparisonOptionDto[]> {
    return this.http.get<VendorComparisonOptionDto[]>(
      `${this.baseUrl}/products/${productId}/vendor-comparison`,
    );
  }

  getShortfallComparisons(): Observable<ShortfallItemDto[]> {
    return this.http.get<ShortfallItemDto[]>(`${this.baseUrl}/procurement/shortfall-comparison`);
  }

  getPurchaseOrders(status?: PurchaseOrderStatus): Observable<PurchaseOrderResponse[]> {
    let params = new HttpParams();
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<PurchaseOrderResponse[]>(`${this.baseUrl}/purchase-orders`, { params });
  }

  getPurchaseOrderById(poId: string): Observable<PurchaseOrderResponse> {
    return this.http.get<PurchaseOrderResponse>(`${this.baseUrl}/purchase-orders/${poId}`);
  }

  createPurchaseOrder(payload: CreatePurchaseOrderRequest): Observable<PurchaseOrderResponse> {
    return this.http.post<PurchaseOrderResponse>(`${this.baseUrl}/purchase-orders`, payload);
  }

  cancelPurchaseOrder(poId: string, cancelReason: string): Observable<PurchaseOrderResponse> {
    const body: CancelPurchaseOrderRequest = { cancelReason };
    return this.http.post<PurchaseOrderResponse>(
      `${this.baseUrl}/purchase-orders/${poId}/cancel`,
      body,
    );
  }

  receivePurchaseOrder(
    poId: string,
    payload: ReceivePurchaseOrderRequest,
  ): Observable<GoodsReceiptResponse> {
    return this.http.post<GoodsReceiptResponse>(
      `${this.baseUrl}/purchase-orders/${poId}/receive`,
      payload,
    );
  }

  getGoodsReceipts(): Observable<GoodsReceiptResponse[]> {
    return this.http.get<GoodsReceiptResponse[]>(`${this.baseUrl}/goods-receipts`);
  }

  getGoodsReceiptById(receiptId: string): Observable<GoodsReceiptResponse> {
    return this.http.get<GoodsReceiptResponse>(`${this.baseUrl}/goods-receipts/${receiptId}`);
  }
}
