import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../core/config/environment';
import {
  AnalyticsSummaryDto,
  CategoryValuationDto,
  CustomerCreditAuditDto,
  SkuTraceabilityDto,
  SkuUnitEconomicsDto,
  VendorSpendDto,
} from './analytics.models';

export const DEFAULT_CSV_FILENAME = 'finlogix-sku-unit-economics.csv';

/**
 * Extracts attachment filename cleanly from an HTTP {@code Content-Disposition} header.
 */
export function extractCsvFilename(
  contentDisposition: string | null | undefined,
  fallback = DEFAULT_CSV_FILENAME,
): string {
  if (!contentDisposition) {
    return fallback;
  }

  const utfMatch = /filename\*=UTF-8''([^;\r\n]+)/i.exec(contentDisposition);
  if (utfMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(utfMatch[1].trim());
      if (decoded.length > 0) {
        return decoded;
      }
    } catch {
      // Fallback to standard filename parsing
    }
  }

  const quotedMatch = /filename="([^"]+)"/i.exec(contentDisposition);
  if (quotedMatch?.[1]?.trim()) {
    return quotedMatch[1].trim();
  }

  const plainMatch = /filename=([^;\r\n]+)/i.exec(contentDisposition);
  if (plainMatch?.[1]?.trim()) {
    return plainMatch[1].trim();
  }

  return fallback;
}

@Injectable({ providedIn: 'root' })
export class AnalyticsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  getSummary(): Observable<AnalyticsSummaryDto> {
    return this.http.get<AnalyticsSummaryDto>(`${this.baseUrl}/analytics/summary`);
  }

  getCategories(): Observable<CategoryValuationDto[]> {
    return this.http.get<CategoryValuationDto[]>(`${this.baseUrl}/analytics/categories`);
  }

  getSkus(): Observable<SkuUnitEconomicsDto[]> {
    return this.http.get<SkuUnitEconomicsDto[]>(`${this.baseUrl}/analytics/skus`);
  }

  getVendorSpend(): Observable<VendorSpendDto[]> {
    return this.http.get<VendorSpendDto[]>(`${this.baseUrl}/analytics/vendors`);
  }

  getCustomerCreditAudit(): Observable<CustomerCreditAuditDto[]> {
    return this.http.get<CustomerCreditAuditDto[]>(`${this.baseUrl}/analytics/customers/credit-audit`);
  }

  getSkuTraceability(productId: string): Observable<SkuTraceabilityDto> {
    return this.http.get<SkuTraceabilityDto>(
      `${this.baseUrl}/analytics/products/${productId}/traceability`,
    );
  }

  fetchSkuUnitEconomicsCsvResponse(): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.baseUrl}/analytics/export/csv`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  /**
   * Fetches RFC-4180 CSV via authenticated {@code HttpClient}, triggers browser download,
   * and guarantees object URL cleanup in {@code finally}.
   */
  exportSkuUnitEconomicsCsv(): Observable<string> {
    return this.fetchSkuUnitEconomicsCsvResponse().pipe(
      map((response) => {
        const blob = response.body;
        if (!blob) {
          throw new Error('Empty CSV export response.');
        }
        const filename = extractCsvFilename(response.headers.get('Content-Disposition'));
        const objectUrl = URL.createObjectURL(blob);
        try {
          const anchor = document.createElement('a');
          anchor.href = objectUrl;
          anchor.download = filename;
          anchor.style.display = 'none';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
        return filename;
      }),
    );
  }
}
