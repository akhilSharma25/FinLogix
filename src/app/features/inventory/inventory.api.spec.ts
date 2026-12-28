import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { InventoryApiService } from './inventory.api.service';
import { CreateProductRequest, UpdateProductRequest } from './inventory.models';

describe('InventoryApiService', () => {
  let service: InventoryApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InventoryApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('calls GET /api/v1/products with query parameters and GET /api/v1/products/shortfalls', () => {
    service.getProducts(true, 'Cricket').subscribe();
    const productsReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/v1/products' &&
        r.params.get('activeOnly') === 'true' &&
        r.params.get('sportCategory') === 'Cricket',
    );
    expect(productsReq.request.method).toBe('GET');
    productsReq.flush([]);

    service.getShortfalls().subscribe();
    const shortfallReq = httpMock.expectOne('/api/v1/products/shortfalls');
    expect(shortfallReq.request.method).toBe('GET');
    shortfallReq.flush([]);
  });

  it('calls POST/PUT/PATCH endpoints cleanly with zero forged actor fields', () => {
    const productId = '40000000-0000-4000-8000-000000000001';
    const createPayload: CreateProductRequest = {
      skuCode: 'SPT-BAT-KW01',
      productName: 'Kashmir Willow Cricket Bat',
      brand: 'SG',
      sportCategory: 'Cricket',
      sizeSpec: 'Short Handle',
      unitOfMeasure: 'PCS',
      availableQty: 12,
      safetyBuffer: 15,
      reorderPoint: 30,
      landedCost: 1450,
      sellingPrice: 2000,
    };

    service.createProduct(createPayload).subscribe();
    const postReq = httpMock.expectOne('/api/v1/products');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual(createPayload);
    expect('actorId' in postReq.request.body).toBe(false);
    postReq.flush({});

    const updatePayload: UpdateProductRequest = {
      skuCode: 'SPT-BAT-KW01',
      productName: 'Kashmir Willow Cricket Bat',
      brand: 'SG',
      sportCategory: 'Cricket',
      sizeSpec: 'Short Handle',
      unitOfMeasure: 'PCS',
      safetyBuffer: 15,
      reorderPoint: 30,
      landedCost: 1450,
      sellingPrice: 2100,
      expectedVersion: 3,
    };
    service.updateProduct(productId, updatePayload).subscribe();
    const putReq = httpMock.expectOne(`/api/v1/products/${productId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updatePayload);
    putReq.flush({});

    service.adjustStock(productId, -5).subscribe();
    const patchStockReq = httpMock.expectOne(`/api/v1/products/${productId}/stock`);
    expect(patchStockReq.request.method).toBe('PATCH');
    expect(patchStockReq.request.body).toEqual({ delta: -5 });
    patchStockReq.flush({});

    service.deactivateProduct(productId).subscribe();
    expect(httpMock.expectOne(`/api/v1/products/${productId}/deactivate`).request.method).toBe('PATCH');

    service.reactivateProduct(productId).subscribe();
    expect(httpMock.expectOne(`/api/v1/products/${productId}/reactivate`).request.method).toBe('PATCH');
  });
});
