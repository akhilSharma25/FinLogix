import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { ProductResponse } from '../inventory/inventory.models';
import { ProcurementPageComponent } from './procurement-page.component';
import {
  DraftPurchaseOrderPrefill,
  ShortfallItemDto,
  VendorComparisonOptionDto,
  VendorResponse,
} from './procurement.models';
import { VendorComparisonComponent } from './vendor-comparison.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeProcurementJwt(): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000002',
      email: 'clerk@victorysports.in',
      roles: ['ROLE_PROCUREMENT_CLERK'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

const PRODUCT_ID = '40000000-0000-4000-8000-000000000001';

const SAMPLE_PRODUCTS: ProductResponse[] = [
  {
    productId: PRODUCT_ID,
    skuCode: 'SPT-BAT-KW01',
    productName: 'Kashmir Willow Cricket Bat',
    brand: 'SG',
    sportCategory: 'Cricket',
    sizeSpec: 'Short Handle',
    unitOfMeasure: 'PCS',
    availableQty: 8,
    safetyBuffer: 15,
    reorderPoint: 30,
    landedCost: 1450,
    sellingPrice: 2000,
    unitMarginPct: 27.5,
    lowStock: true,
    version: 1,
    active: true,
    updatedAt: '2026-11-20T09:00:00Z',
  },
];

const SAMPLE_VENDORS: VendorResponse[] = [
  {
    vendorId: '50000000-0000-4000-8000-000000000001',
    legalName: 'Apex Sporting Goods Co.',
    gstin: '09AAACB2041D1ZM',
    contactPerson: 'Rakesh Sharma',
    phone: '9811223344',
    email: 'orders@apexsports.in',
    paymentTerms: 'Net 15 Days',
    active: true,
    deleted: false,
    deletedAt: null,
    deletedBy: null,
    createdAt: '2026-04-01T10:00:00Z',
    reliability: null,
  },
];

const SAMPLE_SHORTFALLS: ShortfallItemDto[] = [
  {
    productId: PRODUCT_ID,
    skuCode: 'SPT-BAT-KW01',
    productName: 'Kashmir Willow Cricket Bat',
    sportCategory: 'Cricket',
    availableQty: 8,
    safetyBuffer: 15,
    reorderPoint: 30,
    deficitQty: 22,
    landedCost: 1450,
    vendorOptions: [],
  },
];

const SAMPLE_OPTIONS: VendorComparisonOptionDto[] = [
  {
    productId: PRODUCT_ID,
    skuCode: 'SPT-BAT-KW01',
    productName: 'Kashmir Willow Cricket Bat',
    vendorId: '50000000-0000-4000-8000-000000000001',
    legalName: 'Apex Sporting Goods Co.',
    quotedUnitPrice: 1380,
    leadTimeDays: 4,
    onTimeRatePct: 92.0,
    defectRatePct: 2.0,
    avgLateDays: 0.4,
    reliabilityStatus: 'RELIABLE',
    effectiveUnitCost: 1408.16,
    recommended: true,
    requiresOwnerApproval: false,
  },
  {
    productId: PRODUCT_ID,
    skuCode: 'SPT-BAT-KW01',
    productName: 'Kashmir Willow Cricket Bat',
    vendorId: '50000000-0000-4000-8000-000000000002',
    legalName: 'Shoddy Bat Co.',
    quotedUnitPrice: 1200,
    leadTimeDays: 7,
    onTimeRatePct: 50.0,
    defectRatePct: 100.0,
    avgLateDays: 5.0,
    reliabilityStatus: 'HIGH_RISK',
    effectiveUnitCost: null,
    recommended: false,
    requiresOwnerApproval: true,
  },
];

describe('VendorComparisonComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeProcurementJwt());
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('honors ?productId query param in ProcurementPageComponent and fetches vendor comparison on load', () => {
    const paramMap = convertToParamMap({ productId: PRODUCT_ID });
    TestBed.configureTestingModule({
      imports: [ProcurementPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: paramMap },
            queryParamMap: of(paramMap),
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);

    const fixture = TestBed.createComponent(ProcurementPageComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/vendors?activeOnly=false&includeDeleted=false').flush(SAMPLE_VENDORS);
    httpMock.expectOne('/api/v1/products?activeOnly=false').flush(SAMPLE_PRODUCTS);
    httpMock.expectOne('/api/v1/procurement/shortfall-comparison').flush(SAMPLE_SHORTFALLS);
    httpMock.expectOne('/api/v1/purchase-orders').flush([]);
    httpMock.expectOne('/api/v1/goods-receipts').flush([]);
    httpMock
      .expectOne('/api/v1/policy')
      .flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });

    const compareReq = httpMock.expectOne(`/api/v1/products/${PRODUCT_ID}/vendor-comparison`);
    expect(compareReq.request.method).toBe('GET');
    compareReq.flush(SAMPLE_OPTIONS);

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Apex Sporting Goods Co.');
    expect(text).toContain('Shoddy Bat Co.');
  });

  it('renders null effectiveUnitCost safely as N/A (100% defect) without NaN or ₹0.00', () => {
    TestBed.configureTestingModule({
      imports: [VendorComparisonComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);

    const fixture = TestBed.createComponent(VendorComparisonComponent);
    fixture.componentRef.setInput('vendors', SAMPLE_VENDORS);
    fixture.componentRef.setInput('products', SAMPLE_PRODUCTS);
    fixture.componentRef.setInput('shortfalls', SAMPLE_SHORTFALLS);
    fixture.componentRef.setInput('selectedProductId', PRODUCT_ID);
    fixture.detectChanges();

    httpMock.expectOne(`/api/v1/products/${PRODUCT_ID}/vendor-comparison`).flush(SAMPLE_OPTIONS);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Recommended');
    expect(text).toContain('Owner Approval Required');
    expect(text).toContain('N/A (100% defect)');
    expect(text).not.toContain('NaN');
    expect(text).not.toContain('₹0.00');
  });

  it('emits prefilled DraftPurchaseOrderPrefill when Draft PO is clicked and supports quote upsert', () => {
    TestBed.configureTestingModule({
      imports: [VendorComparisonComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);

    const fixture = TestBed.createComponent(VendorComparisonComponent);
    fixture.componentRef.setInput('vendors', SAMPLE_VENDORS);
    fixture.componentRef.setInput('products', SAMPLE_PRODUCTS);
    fixture.componentRef.setInput('shortfalls', SAMPLE_SHORTFALLS);
    fixture.componentRef.setInput('selectedProductId', PRODUCT_ID);
    fixture.detectChanges();

    httpMock.expectOne(`/api/v1/products/${PRODUCT_ID}/vendor-comparison`).flush(SAMPLE_OPTIONS);
    fixture.detectChanges();

    let capturedDraft: DraftPurchaseOrderPrefill | undefined;
    fixture.componentInstance.draftPoRequested.subscribe((d) => {
      capturedDraft = d;
    });

    const el = fixture.nativeElement as HTMLElement;
    const draftButtons = Array.from(el.querySelectorAll('button')).filter((b) =>
      b.textContent?.includes('Draft PO'),
    );
    expect(draftButtons.length).toBe(2);
    draftButtons[0]!.click();

    expect(capturedDraft).toEqual({
      vendorId: '50000000-0000-4000-8000-000000000001',
      productId: PRODUCT_ID,
      quotedUnitPrice: 1380,
      orderedQty: 22,
      leadTimeDays: 4,
    });

    // Test vendor quote selection & upsert
    const vendorSelect = el.querySelector('#quote-vendor-select') as HTMLSelectElement;
    vendorSelect.value = SAMPLE_VENDORS[0]!.vendorId;
    vendorSelect.dispatchEvent(new Event('change'));
    httpMock.expectOne(`/api/v1/vendors/${SAMPLE_VENDORS[0]!.vendorId}/quotes`).flush([]);
    fixture.detectChanges();

    const quoteProductSelect = el.querySelector('#quote-product') as HTMLSelectElement;
    const quotePriceInput = el.querySelector('#quote-price') as HTMLInputElement;
    const quoteLeadInput = el.querySelector('#quote-lead') as HTMLInputElement;
    quoteProductSelect.value = PRODUCT_ID;
    quoteProductSelect.dispatchEvent(new Event('change'));
    quotePriceInput.value = '1360';
    quotePriceInput.dispatchEvent(new Event('input'));
    quoteLeadInput.value = '3';
    quoteLeadInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const quoteForm = quoteProductSelect.closest('form') as HTMLFormElement;
    quoteForm.dispatchEvent(new Event('submit'));

    const putQuoteReq = httpMock.expectOne(`/api/v1/vendors/${SAMPLE_VENDORS[0]!.vendorId}/quotes`);
    expect(putQuoteReq.request.method).toBe('PUT');
    expect(putQuoteReq.request.body).toEqual({
      productId: PRODUCT_ID,
      quotedUnitPrice: 1360,
      leadTimeDays: 3,
    });
    putQuoteReq.flush({
      quoteId: 'q1',
      vendorId: SAMPLE_VENDORS[0]!.vendorId,
      productId: PRODUCT_ID,
      quotedUnitPrice: 1360,
      leadTimeDays: 3,
      updatedAt: '2026-12-10T10:00:00Z',
    });

    // Reload triggered for vendor quotes and comparison
    httpMock.expectOne(`/api/v1/vendors/${SAMPLE_VENDORS[0]!.vendorId}/quotes`).flush([]);
    httpMock.expectOne(`/api/v1/products/${PRODUCT_ID}/vendor-comparison`).flush(SAMPLE_OPTIONS);
  });
});
