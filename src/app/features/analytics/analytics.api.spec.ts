import { HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AnalyticsApiService, DEFAULT_CSV_FILENAME, extractCsvFilename } from './analytics.api';

describe('AnalyticsApiService', () => {
  let service: AnalyticsApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AnalyticsApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('calls summary, categories, skus, vendors, credit-audit, and traceability endpoints cleanly', () => {
    const productId = '40000000-0000-4000-8000-000000000001';

    service.getSummary().subscribe();
    expect(httpMock.expectOne('/api/v1/analytics/summary').request.method).toBe('GET');

    service.getCategories().subscribe();
    expect(httpMock.expectOne('/api/v1/analytics/categories').request.method).toBe('GET');

    service.getSkus().subscribe();
    expect(httpMock.expectOne('/api/v1/analytics/skus').request.method).toBe('GET');

    service.getVendorSpend().subscribe();
    expect(httpMock.expectOne('/api/v1/analytics/vendors').request.method).toBe('GET');

    service.getCustomerCreditAudit().subscribe();
    expect(httpMock.expectOne('/api/v1/analytics/customers/credit-audit').request.method).toBe(
      'GET',
    );

    service.getSkuTraceability(productId).subscribe();
    expect(httpMock.expectOne(`/api/v1/analytics/products/${productId}/traceability`).request.method).toBe(
      'GET',
    );
  });

  it('extracts Content-Disposition filenames cleanly with default fallback', () => {
    expect(extractCsvFilename('attachment; filename="custom-report.csv"')).toBe(
      'custom-report.csv',
    );
    expect(extractCsvFilename("attachment; filename*=UTF-8''finlogix%20skus.csv")).toBe(
      'finlogix skus.csv',
    );
    expect(extractCsvFilename('attachment; filename=plain-name.csv')).toBe('plain-name.csv');
    expect(extractCsvFilename(null)).toBe(DEFAULT_CSV_FILENAME);
  });

  it('requests CSV export as blob, downloads via object URL, and revokes URL in finally', () => {
    const createUrlSpy = spyOn(URL, 'createObjectURL').and.returnValue('blob:mock-csv-url');
    const revokeUrlSpy = spyOn(URL, 'revokeObjectURL').and.stub();
    const clickSpy = spyOn(HTMLAnchorElement.prototype, 'click').and.stub();

    let resolvedFilename = '';
    service.exportSkuUnitEconomicsCsv().subscribe((name) => {
      resolvedFilename = name;
    });

    const req = httpMock.expectOne('/api/v1/analytics/export/csv');
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');

    const csvBlob = new Blob(['SKU,Name\nSPT-BAT-KW01,Cricket Bat\n'], { type: 'text/csv' });
    req.flush(csvBlob, {
      headers: new HttpHeaders({
        'Content-Disposition': 'attachment; filename="finlogix-sku-unit-economics.csv"',
      }),
    });

    expect(resolvedFilename).toBe('finlogix-sku-unit-economics.csv');
    expect(createUrlSpy).toHaveBeenCalledWith(csvBlob);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-csv-url');
  });
});
