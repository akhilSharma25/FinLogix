import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { ProductResponse } from '../inventory/inventory.models';
import { PurchaseOrderResponse, VendorResponse } from './procurement.models';
import { PurchaseOrdersComponent } from './purchase-orders.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeOwnerJwt(): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000001',
      email: 'vikram@victorysports.in',
      roles: ['ROLE_SHOP_OWNER'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

const RELIABLE_VENDOR: VendorResponse = {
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
  reliability: {
    vendorId: '50000000-0000-4000-8000-000000000001',
    legalName: 'Apex Sporting Goods Co.',
    deliveredOrders: 10,
    avgLateDays: 0.2,
    onTimeRatePct: 95,
    defectRatePct: 1.5,
    totalDamageLossInr: 400,
    reliabilityStatus: 'RELIABLE',
  },
};

const RISKY_VENDOR: VendorResponse = {
  vendorId: '50000000-0000-4000-8000-000000000002',
  legalName: 'Risky Gear Traders',
  gstin: '09AABCR7777K1Z3',
  contactPerson: 'Mohan',
  phone: '9822334455',
  email: null,
  paymentTerms: 'Net 30 Days',
  active: true,
  deleted: false,
  deletedAt: null,
  deletedBy: null,
  createdAt: '2026-04-05T10:00:00Z',
  reliability: {
    vendorId: '50000000-0000-4000-8000-000000000002',
    legalName: 'Risky Gear Traders',
    deliveredOrders: 6,
    avgLateDays: 4.1,
    onTimeRatePct: 55,
    defectRatePct: 12,
    totalDamageLossInr: 9000,
    reliabilityStatus: 'HIGH_RISK',
  },
};

const SUSPENDED_VENDOR: VendorResponse = {
  vendorId: '50000000-0000-4000-8000-000000000003',
  legalName: 'Suspended Sports Supplier',
  gstin: '07AABCS4321F1Z2',
  contactPerson: 'Suresh',
  phone: '9876543210',
  email: null,
  paymentTerms: '100% Advance',
  active: false,
  deleted: true,
  deletedAt: '2026-11-18T11:30:00Z',
  deletedBy: '20000000-0000-4000-8000-000000000001',
  createdAt: '2026-04-08T10:00:00Z',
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
  landedCost: 1000,
  sellingPrice: 1800,
  unitMarginPct: 44.44,
  lowStock: true,
  version: 1,
  active: true,
  updatedAt: '2026-11-20T09:00:00Z',
};

const SAMPLE_POLICY: ShopPolicyResponse = {
  policyId: '30000000-0000-4000-8000-000000000001',
  shopName: 'Victory Sports Emporium',
  shopGstin: '09AABCV4821M1Z5',
  shopAddress: 'Meerut',
  currency: 'INR',
  poApprovalLimit: 50000,
  maxDiscountPct: 5,
  priceSpikeAlertPct: 10,
  minAcceptableMarginPct: 15,
  maxVendorDefectPct: 5,
  minVendorOntimePct: 80,
  updatedBy: '20000000-0000-4000-8000-000000000001',
  updatedAt: '2026-11-20T09:00:00Z',
};

const SAMPLE_ORDERS: PurchaseOrderResponse[] = [
  {
    poId: 'po-pending',
    poNumber: 'PO-2026-101',
    vendorId: RELIABLE_VENDOR.vendorId,
    createdBy: 'u2',
    approvedBy: null,
    status: 'PENDING_APPROVAL',
    totalAmount: 60000,
    expectedDeliveryDate: '2026-12-20',
    riskyVendorOrder: false,
    cancelReason: null,
    createdAt: '2026-12-01T10:00:00Z',
    items: [],
  },
  {
    poId: 'po-approved',
    poNumber: 'PO-2026-102',
    vendorId: RELIABLE_VENDOR.vendorId,
    createdBy: 'u2',
    approvedBy: 'u1',
    status: 'APPROVED',
    totalAmount: 20000,
    expectedDeliveryDate: '2026-12-20',
    riskyVendorOrder: false,
    cancelReason: null,
    createdAt: '2026-12-02T10:00:00Z',
    items: [],
  },
  {
    poId: 'po-received',
    poNumber: 'PO-2026-103',
    vendorId: RELIABLE_VENDOR.vendorId,
    createdBy: 'u2',
    approvedBy: 'u1',
    status: 'RECEIVED',
    totalAmount: 15000,
    expectedDeliveryDate: '2026-12-05',
    riskyVendorOrder: false,
    cancelReason: null,
    createdAt: '2026-12-01T10:00:00Z',
    items: [],
  },
  {
    poId: 'po-cancelled',
    poNumber: 'PO-2026-104',
    vendorId: RELIABLE_VENDOR.vendorId,
    createdBy: 'u2',
    approvedBy: null,
    status: 'CANCELLED',
    totalAmount: 12000,
    expectedDeliveryDate: '2026-12-08',
    riskyVendorOrder: false,
    cancelReason: 'Vendor stockout',
    createdAt: '2026-12-01T10:00:00Z',
    items: [],
  },
  {
    poId: 'po-rejected',
    poNumber: 'PO-2026-105',
    vendorId: RELIABLE_VENDOR.vendorId,
    createdBy: 'u2',
    approvedBy: 'u1',
    status: 'REJECTED',
    totalAmount: 18000,
    expectedDeliveryDate: '2026-12-09',
    riskyVendorOrder: false,
    cancelReason: 'Budget hold',
    createdAt: '2026-12-01T10:00:00Z',
    items: [],
  },
];

describe('PurchaseOrdersComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeOwnerJwt());
    TestBed.configureTestingModule({
      imports: [PurchaseOrdersComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('excludes suspended/inactive vendors from Create PO vendor dropdown', () => {
    const fixture = TestBed.createComponent(PurchaseOrdersComponent);
    fixture.componentRef.setInput('purchaseOrders', []);
    fixture.componentRef.setInput('vendors', [RELIABLE_VENDOR, RISKY_VENDOR, SUSPENDED_VENDOR]);
    fixture.componentRef.setInput('products', [PRODUCT]);
    fixture.componentRef.setInput('policy', SAMPLE_POLICY);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const createBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Create Purchase Order'),
    );
    createBtn!.click();
    fixture.detectChanges();

    const optionTexts = Array.from(
      el.querySelectorAll('#po-vendor option'),
    ).map((opt) => opt.textContent ?? '');
    expect(optionTexts.some((t) => t.includes('Apex Sporting Goods Co.'))).toBe(true);
    expect(optionTexts.some((t) => t.includes('Risky Gear Traders'))).toBe(true);
    expect(optionTexts.some((t) => t.includes('Suspended Sports Supplier'))).toBe(false);
  });

  it('computes guardrail precedence (RISKY_VENDOR > PRICE_SPIKE > PO_LIMIT_EXCEEDED) including exact 0.00 PO limit', () => {
    const fixture = TestBed.createComponent(PurchaseOrdersComponent);
    fixture.componentRef.setInput('purchaseOrders', []);
    fixture.componentRef.setInput('vendors', [RELIABLE_VENDOR, RISKY_VENDOR]);
    fixture.componentRef.setInput('products', [PRODUCT]);
    fixture.componentRef.setInput('policy', { ...SAMPLE_POLICY, poApprovalLimit: 0 });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const createBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Create Purchase Order'),
    );
    createBtn!.click();
    fixture.detectChanges();

    const vendorSelect = el.querySelector('#po-vendor') as HTMLSelectElement;
    const lineProductSelect = el.querySelector(
      '[formarrayname="items"] select',
    ) as HTMLSelectElement;
    const qtyInput = el.querySelector(
      '[formarrayname="items"] input[formcontrolname="orderedQty"]',
    ) as HTMLInputElement;
    const priceInput = el.querySelector(
      '[formarrayname="items"] input[formcontrolname="unitPrice"]',
    ) as HTMLInputElement;
    const baselineInput = el.querySelector(
      '[formarrayname="items"] input[formcontrolname="baselinePrice"]',
    ) as HTMLInputElement;

    // Case 1: Reliable vendor, no price spike (1000 == baseline 1000), but total 5000 > exact 0.00 PO limit
    vendorSelect.value = RELIABLE_VENDOR.vendorId;
    vendorSelect.dispatchEvent(new Event('change'));
    lineProductSelect.value = PRODUCT.productId;
    lineProductSelect.dispatchEvent(new Event('change'));
    qtyInput.value = '5';
    qtyInput.dispatchEvent(new Event('input'));
    priceInput.value = '1000';
    priceInput.dispatchEvent(new Event('input'));
    baselineInput.value = '1000';
    baselineInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(el.textContent).toContain('Order total exceeds limit');
    expect(el.textContent).toContain('Amount Limit');

    // Case 2: Reliable vendor + Price spike (1200 vs baseline 1000 = +20% > 10%) -> Price Notice wins over Amount Limit
    priceInput.value = '1200';
    priceInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Price increase above baseline');
    expect(el.textContent).toContain('Price notice: Quoted cost is above the normal cost threshold');

    // Case 3: Switch to HIGH_RISK vendor while spike + limit also tripped -> High-risk supplier wins precedence
    vendorSelect.value = RISKY_VENDOR.vendorId;
    vendorSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(el.textContent).toContain('High-risk supplier');

    // Submit PO cleanly without forged actor fields
    const form = el.querySelector('[aria-label="Create Purchase Order"] form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const postReq = httpMock.expectOne('/api/v1/purchase-orders');
    expect(postReq.request.method).toBe('POST');
    expect('createdBy' in postReq.request.body).toBe(false);
    expect('actorId' in postReq.request.body).toBe(false);
    postReq.flush({
      poId: 'po-new',
      poNumber: 'PO-2026-999',
      vendorId: RISKY_VENDOR.vendorId,
      createdBy: 'u1',
      approvedBy: null,
      status: 'PENDING_APPROVAL',
      totalAmount: 6000,
      expectedDeliveryDate: '2026-12-20',
      riskyVendorOrder: true,
      cancelReason: null,
      createdAt: '2026-12-10T10:00:00Z',
      items: [],
    });
  });

  it('shows Cancel button only for PENDING_APPROVAL and APPROVED POs and blocks blank cancelReason', () => {
    const fixture = TestBed.createComponent(PurchaseOrdersComponent);
    fixture.componentRef.setInput('purchaseOrders', SAMPLE_ORDERS);
    fixture.componentRef.setInput('vendors', [RELIABLE_VENDOR]);
    fixture.componentRef.setInput('products', [PRODUCT]);
    fixture.componentRef.setInput('policy', SAMPLE_POLICY);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const rows = Array.from(el.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(5);

    const hasCancelButton = (row: Element) =>
      Array.from(row.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Cancel');

    // PENDING_APPROVAL & APPROVED show Cancel
    expect(hasCancelButton(rows[0]!)).toBe(true);
    expect(hasCancelButton(rows[1]!)).toBe(true);
    // RECEIVED, CANCELLED, REJECTED do NOT show Cancel
    expect(hasCancelButton(rows[2]!)).toBe(false);
    expect(hasCancelButton(rows[3]!)).toBe(false);
    expect(hasCancelButton(rows[4]!)).toBe(false);

    // Click Cancel on first row
    const cancelBtn = Array.from(rows[0]!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel',
    );
    cancelBtn!.click();
    fixture.detectChanges();

    const dialog = el.querySelector('[aria-label="Cancel Purchase Order"]') as HTMLElement;
    expect(dialog).toBeTruthy();

    const confirmBtn = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Confirm Cancellation',
    ) as HTMLButtonElement;
    const reasonInput = dialog.querySelector('#po-cancel-reason') as HTMLTextAreaElement;

    // Blank / whitespace reason keeps submit disabled and blocks submission
    reasonInput.value = '   ';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(confirmBtn.disabled).toBe(true);

    const cancelForm = dialog.querySelector('form') as HTMLFormElement;
    cancelForm.dispatchEvent(new Event('submit'));
    httpMock.expectNone(`/api/v1/purchase-orders/${SAMPLE_ORDERS[0]!.poId}/cancel`);

    // Valid non-blank reason submits POST /cancel
    reasonInput.value = 'Duplicate order placed by mistake';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(confirmBtn.disabled).toBe(false);

    cancelForm.dispatchEvent(new Event('submit'));
    const cancelReq = httpMock.expectOne(
      `/api/v1/purchase-orders/${SAMPLE_ORDERS[0]!.poId}/cancel`,
    );
    expect(cancelReq.request.method).toBe('POST');
    expect(cancelReq.request.body).toEqual({ cancelReason: 'Duplicate order placed by mistake' });
    cancelReq.flush({ ...SAMPLE_ORDERS[0], status: 'CANCELLED' });
  });

  it('merges duplicate PO item selections into one row with steppers and opens PO Details as popup modal', () => {
    const fixture = TestBed.createComponent(PurchaseOrdersComponent);
    fixture.componentRef.setInput('purchaseOrders', SAMPLE_ORDERS);
    fixture.componentRef.setInput('vendors', [RELIABLE_VENDOR]);
    fixture.componentRef.setInput('products', [PRODUCT]);
    fixture.componentRef.setInput('policy', SAMPLE_POLICY);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;

    // 1. Open PO Details popup modal
    const detailBtn = Array.from(el.querySelectorAll('tbody tr')[0]!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Detail',
    );
    detailBtn!.click();
    httpMock.expectOne(`/api/v1/purchase-orders/${SAMPLE_ORDERS[0]!.poId}`).flush({
      ...SAMPLE_ORDERS[0],
      items: [
        {
          poItemId: 'poi-1',
          productId: PRODUCT.productId,
          orderedQty: 5,
          unitPrice: 1200,
          baselinePrice: 1000,
          lineTotal: 6000,
        },
      ],
    });
    fixture.detectChanges();

    const detailModal = el.querySelector('[aria-label="Purchase Order Details"]') as HTMLElement;
    expect(detailModal).toBeTruthy();
    expect(detailModal.textContent).toContain('Kashmir Willow Cricket Bat');
    expect(detailModal.textContent).toContain('SPT-BAT-KW01');

    const closeDetailBtn = Array.from(detailModal.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Close',
    );
    closeDetailBtn!.click();
    fixture.detectChanges();
    expect(el.querySelector('[aria-label="Purchase Order Details"]')).toBeNull();

    // 2. Open Create PO modal (size="square" -> modal-dialog--square) and test duplicate merging + qty steppers
    const createBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Create Purchase Order'),
    );
    createBtn!.click();
    fixture.detectChanges();

    const createDialog = el.querySelector('[aria-label="Create Purchase Order"]') as HTMLElement;
    expect(createDialog.querySelector('.modal-dialog--square')).toBeTruthy();

    const quickSelect = createDialog.querySelector(
      '[aria-label="Quick add catalog product"]',
    ) as HTMLSelectElement;
    const quickBtn = Array.from(createDialog.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Add / Merge Item'),
    );

    quickSelect.value = PRODUCT.productId;
    quickSelect.dispatchEvent(new Event('change'));
    quickBtn!.click();
    fixture.detectChanges();
    // Adding same item a second time increments existing row instead of duplicating rows
    quickBtn!.click();
    fixture.detectChanges();

    const rows = createDialog.querySelectorAll('[formarrayname="items"] > div');
    expect(rows.length).toBe(1);
    const qtyInput = createDialog.querySelector(
      '[formarrayname="items"] input[formcontrolname="orderedQty"]',
    ) as HTMLInputElement;
    expect(qtyInput.value).toBe('2');

    // Increase button bumps to 3
    const incBtn = createDialog.querySelector('[aria-label="Increase quantity"]') as HTMLButtonElement;
    incBtn.click();
    fixture.detectChanges();
    expect(qtyInput.value).toBe('3');
  });
});
