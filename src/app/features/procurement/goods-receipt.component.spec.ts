import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProductResponse } from '../inventory/inventory.models';
import { GoodsReceiptComponent, calculateDelayDays } from './goods-receipt.component';
import { PurchaseOrderResponse, VendorResponse } from './procurement.models';

const VENDOR: VendorResponse = {
  vendorId: '50000000-0000-4000-8000-000000000001',
  legalName: 'Apex Sporting Goods Co.',
  gstin: '09AAACB2041D1ZM',
  contactPerson: 'Rakesh',
  phone: '9811223344',
  email: null,
  paymentTerms: 'Net 15 Days',
  active: true,
  deleted: false,
  deletedAt: null,
  deletedBy: null,
  createdAt: '2026-04-01T10:00:00Z',
  reliability: null,
};

const PRODUCT: ProductResponse = {
  productId: '40000000-0000-4000-8000-000000000001',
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
};

const APPROVED_PO: PurchaseOrderResponse = {
  poId: '60000000-0000-4000-8000-000000000001',
  poNumber: 'PO-2026-205',
  vendorId: VENDOR.vendorId,
  createdBy: '20000000-0000-4000-8000-000000000002',
  approvedBy: '20000000-0000-4000-8000-000000000001',
  status: 'APPROVED',
  totalAmount: 27600,
  expectedDeliveryDate: '2026-12-20',
  riskyVendorOrder: false,
  cancelReason: null,
  createdAt: '2026-12-10T10:00:00Z',
  items: [
    {
      poItemId: '61000000-0000-4000-8000-000000000001',
      productId: PRODUCT.productId,
      orderedQty: 20,
      unitPrice: 1380,
      baselinePrice: 1450,
      lineTotal: 27600,
    },
  ],
};

describe('GoodsReceiptComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GoodsReceiptComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function mountReceiveModal() {
    const fixture = TestBed.createComponent(GoodsReceiptComponent);
    fixture.componentRef.setInput('goodsReceipts', []);
    fixture.componentRef.setInput('purchaseOrders', [APPROVED_PO]);
    fixture.componentRef.setInput('vendors', [VENDOR]);
    fixture.componentRef.setInput('products', [PRODUCT]);
    fixture.componentRef.setInput('receiveTargetPo', APPROVED_PO);
    fixture.detectChanges();
    return fixture;
  }

  it('calculates delayDays floored at 0 and updates modal Computed Delay badge live', () => {
    expect(calculateDelayDays('2026-12-20', '2026-12-18')).toBe(0);
    expect(calculateDelayDays('2026-12-20', '2026-12-20')).toBe(0);
    expect(calculateDelayDays('2026-12-20', '2026-12-24')).toBe(4);

    const fixture = mountReceiveModal();
    const el = fixture.nativeElement as HTMLElement;
    const dateInput = el.querySelector('#grn-date') as HTMLInputElement;

    dateInput.value = '2026-12-18';
    dateInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).toContain('On-Time (0 days)');

    dateInput.value = '2026-12-24';
    dateInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).toContain('4 Day(s) Late');
  });

  it('computes live usableQty and rejects damagedQty > receivedQty', () => {
    const fixture = mountReceiveModal();
    const el = fixture.nativeElement as HTMLElement;

    const receivedInput = el.querySelector('input[aria-label="Received quantity"]') as HTMLInputElement;
    const damagedInput = el.querySelector('input[aria-label="Damaged quantity"]') as HTMLInputElement;
    const submitBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Confirm Receipt & Update Stock'),
    ) as HTMLButtonElement;

    // 20 received - 2 damaged => +18 usable
    receivedInput.value = '20';
    receivedInput.dispatchEvent(new Event('input'));
    damagedInput.value = '2';
    damagedInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(el.textContent).toContain('+18');
    expect(submitBtn.disabled).toBe(false);

    // 25 damaged > 20 received => rejected
    damagedInput.value = '25';
    damagedInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(el.textContent).toContain('Damaged cannot exceed received');
    expect(el.textContent).toContain('Invalid');
    expect(submitBtn.disabled).toBe(true);

    const form = el.querySelector('[aria-label="Receive Purchase Order Goods"] form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    httpMock.expectNone(`/api/v1/purchase-orders/${APPROVED_PO.poId}/receive`);
  });

  it('allows damagedQty == receivedQty with zero usable stock notice and submits GRN cleanly', () => {
    const fixture = mountReceiveModal();
    const el = fixture.nativeElement as HTMLElement;

    const dateInput = el.querySelector('#grn-date') as HTMLInputElement;
    const receivedInput = el.querySelector('input[aria-label="Received quantity"]') as HTMLInputElement;
    const damagedInput = el.querySelector('input[aria-label="Damaged quantity"]') as HTMLInputElement;
    const issueSelect = el.querySelector('select[aria-label="Issue tag"]') as HTMLSelectElement;
    const submitBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Confirm Receipt & Update Stock'),
    ) as HTMLButtonElement;

    dateInput.value = '2026-12-20';
    dateInput.dispatchEvent(new Event('input'));
    receivedInput.value = '10';
    receivedInput.dispatchEvent(new Event('input'));
    damagedInput.value = '10';
    damagedInput.dispatchEvent(new Event('input'));
    issueSelect.value = 'BROKEN_IN_TRANSIT';
    issueSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(el.textContent).toContain(
      'All received units are marked damaged — 0 usable stock will be added to warehouse inventory.',
    );
    expect(submitBtn.disabled).toBe(false);

    const form = el.querySelector('[aria-label="Receive Purchase Order Goods"] form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne(`/api/v1/purchase-orders/${APPROVED_PO.poId}/receive`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.actualReceivedDate).toBe('2026-12-20');
    expect(req.request.body.items).toEqual([
      {
        poItemId: APPROVED_PO.items[0]!.poItemId,
        receivedQty: 10,
        damagedQty: 10,
        issueTag: 'BROKEN_IN_TRANSIT',
      },
    ]);
    expect('receivedBy' in req.request.body).toBe(false);
    expect('actorId' in req.request.body).toBe(false);

    req.flush({
      receiptId: 'grn-1',
      poId: APPROVED_PO.poId,
      receivedBy: 'u1',
      receiptRefNumber: 'GRN-PO-2026-205',
      documentUrl: 'https://victorysports.in/docs/grn/po-2026-205.pdf',
      actualReceivedDate: '2026-12-20',
      delayDays: 0,
      remarks: null,
      createdAt: '2026-12-20T12:00:00Z',
      items: [
        {
          receiptItemId: 'ri-1',
          poItemId: APPROVED_PO.items[0]!.poItemId,
          receivedQty: 10,
          damagedQty: 10,
          usableQty: 0,
          issueTag: 'BROKEN_IN_TRANSIT',
        },
      ],
    });
  });
});
