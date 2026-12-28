import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../core/config/environment';
import {
  AdjustStockRequest,
  CreateProductRequest,
  ProductResponse,
  UpdateProductRequest,
} from './inventory.models';

@Injectable({ providedIn: 'root' })
export class InventoryApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/products`;

  getProducts(activeOnly = false, sportCategory?: string): Observable<ProductResponse[]> {
    let params = new HttpParams().set('activeOnly', String(activeOnly));
    if (sportCategory && sportCategory.trim().length > 0) {
      params = params.set('sportCategory', sportCategory.trim());
    }
    return this.http.get<ProductResponse[]>(this.baseUrl, { params });
  }

  getShortfalls(): Observable<ProductResponse[]> {
    return this.http.get<ProductResponse[]>(`${this.baseUrl}/shortfalls`);
  }

  getProductById(productId: string): Observable<ProductResponse> {
    return this.http.get<ProductResponse>(`${this.baseUrl}/${productId}`);
  }

  createProduct(payload: CreateProductRequest): Observable<ProductResponse> {
    return this.http.post<ProductResponse>(this.baseUrl, payload);
  }

  updateProduct(productId: string, payload: UpdateProductRequest): Observable<ProductResponse> {
    return this.http.put<ProductResponse>(`${this.baseUrl}/${productId}`, payload);
  }

  adjustStock(productId: string, delta: number): Observable<ProductResponse> {
    const body: AdjustStockRequest = { delta };
    return this.http.patch<ProductResponse>(`${this.baseUrl}/${productId}/stock`, body);
  }

  deactivateProduct(productId: string): Observable<ProductResponse> {
    return this.http.patch<ProductResponse>(`${this.baseUrl}/${productId}/deactivate`, {});
  }

  reactivateProduct(productId: string): Observable<ProductResponse> {
    return this.http.patch<ProductResponse>(`${this.baseUrl}/${productId}/reactivate`, {});
  }
}
