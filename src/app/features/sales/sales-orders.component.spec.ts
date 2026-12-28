import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { ProductResponse } from '../inventory/inventory.models';
import { CustomerResponse, SalesOrderResponse } from './sales.models';
import { SalesOrdersComponent } from './sales-orders.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeSalesOfficerJwt(): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000005',
      email: 'sales@victorysports.in',
      roles: ['ROLE_SALES_OFFICER'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

const ACTIVE_B2B: CustomerResponse = {
  customerId: '80000000-0000-4000-8000-000000000001',
  customerType: 'B2B',
  companyName: 'Royal Cricket Academy',
  contactPerson: 'Sandeep',
  phone: '9811223344',
  city: 'Meerut',
  gstin: '09AABCR8821C1Z4',
  creditLimit: 50000,
  status: 'ACTIVE',
  deleted: false,
  deletedAt: null,
  deletedBy: null,
  createdAt: '2026-04-01T10:00:00Z',
};

const ACTIVE_WALKIN: CustomerResponse = {
  customerId: '80000000-0000-4000-8000-000000000002',
  customerType: 'WALK_IN',
  companyName: 'Counter Walk-In Cash',
  contactPerson: null,
  phone: null,
  city: 'Local',
  gstin: null,
  creditLimit: 0,
  status: 'ACTIVE',
  deleted: false,
  deletedAt: null,
  deletedBy: null,
  createdAt: '2026-04-01T10:00:00Z',
};

const SUSPENDED_CUSTOMER: CustomerResponse = {
  customerId: '80000000-0000-4000-8000-000000000003',
  customerType: 'B2B',
  companyName: 'Blocked Inactive Club',
  contactPerson: 'Vikash',
  phone: '9899887766',
  city: 'Delhi',
  gstin: '07AABCB9999K1Z1',
  creditLimit: 10000,
  status: 'INACTIVE',
  deleted: true,
  deletedAt: '2026-11-20T09:00:00Z',
  deletedBy: '20000000-0000-4000-8000-000000000001',
  createdAt: '2026-04-05T10:00:00Z',
};

const MASKED_PRODUCT: ProductResponse = {
  productId: '40000000-0000-4000-8000-000000000001',
  skuCode: 'SPT-BAT-KW01',
  productName: 'Kashmir Willow Cricket Bat',
  brand: 'SG',
  sportCategory: 'Cricket',
  sizeSpec: 'Short Handle',
  unitOfMeasure: 'PCS',
  availableQty: 12,
  safetyBuffer: 5,
  reorderPoint: 10,
  landedCost: null,
  sellingPrice: 2000,
  unitMarginPct: null,
  lowStock: false,
  version: 2,
  active: true,
  updatedAt: '2026-11-20T09:00:00Z',
};

const POLICY_ZERO_CAP: ShopPolicyResponse = {
  policyId: '30000000-0000-4000-8000-000000000001',
  shopName: 'Victory Sports Emporium',
  shopGstin: '09AABCV4821M1Z5',
  shopAddress: 'Meerut',
  currency: 'INR',
  poApprovalLimit: 50000,
  maxDiscountPct: 0,
  priceSpikeAlertPct: 10,
  minAcceptableMarginPct: 15,
  maxVendorDefectPct: 5,
  minVendorOntimePct: 80,
  updatedBy: '20000000-0000-4000-8000-000000000001',
  updatedAt: '2026-11-20T09:00:00Z',
};

const SAMPLE_ORDERS: SalesOrderResponse[] = [
  {
    orderId: 'so-auto',
    orderNumber: 'SO-2026-101',
    customerId: ACTIVE_B2B.customerId,
    createdBy: '20000000-0000-4000-8000-000000000005',
    approvedBy: null,
    materialSubtotal: 10000,
    discountPct: 0,
    discountAmount: 0,
    deliveryMode: 'SHOP_PICKUP',
    deliveryCharge: 0,
    netPayable: 10000,
    status: 'AUTO_APPROVED',
    createdAt: '2026-12-01T10:00:00Z',
    items: [
      {
        orderItemId: 'soi-1',
        productId: MASKED_PRODUCT.productId,
        quantity: 5,
        unitSellingPrice: 2000,
        unitCostSnapshot: null,
        lineTotal: 10000,
      },
    ],
  },
  {
    orderId: 'so-approved',
    orderNumber: 'SO-2026-102',
    customerId: ACTIVE_B2B.customerId,
    createdBy: '20000000-0000-4000-8000-000000000005',
    approvedBy: '20000000-0000-4000-8000-000000000001',
    materialSubtotal: 6000,
    discountPct: 5,
    discountAmount: 300,
    deliveryMode: 'LOCAL_DELIVERY',
    deliveryCharge: 150,
    netPayable: 5850,
    status: 'APPROVED',
    createdAt: '2026-12-02T10:00:00Z',
    items: [],
  },
  {
    orderId: 'so-pending',
    orderNumber: 'SO-2026-103',
    customerId: ACTIVE_B2B.customerId,
    createdBy: '20000000-0000-4000-8000-000000000005',
    approvedBy: null,
    materialSubtotal: 4000,
    discountPct: 12,
    discountAmount: 480,
    deliveryMode: 'SHOP_PICKUP',
    deliveryCharge: 0,
    netPayable: 3520,
    status: 'PENDING_APPROVAL',
    createdAt: '2026-12-03T10:00:00Z',
    items: [],
  },
  {
    orderId: 'so-completed',
    orderNumber: 'SO-2026-104',
    customerId: ACTIVE_WALKIN.customerId,
    createdBy: '20000000-0000-4000-8000-000000000005',
    approvedBy: null,
    materialSubtotal: 2000,
    discountPct: 0,
    discountAmount: 0,
    deliveryMode: 'SHOP_PICKUP',
    deliveryCharge: 0,
    netPayable: 2000,
    status: 'COMPLETED',
    createdAt: '2026-12-04T10:00:00Z',
    items: [],
  },
];

describe('SalesOrdersComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeSalesOfficerJwt());
    TestBed.configureTestingModule({
      imports: [SalesOrdersComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('excludes suspended/inactive customers, enforces WALK_IN/SHOP_PICKUP delivery rules, and submits cleanly when landedCost is null', () => {
    const fixture = TestBed.createComponent(SalesOrdersComponent);
    fixture.componentRef.setInput('salesOrders', []);
    fixture.componentRef.setInput('customers', [ACTIVE_B2B, ACTIVE_WALKIN, SUSPENDED_CUSTOMER]);
    fixture.componentRef.setInput('products', [MASKED_PRODUCT]);
    fixture.componentRef.setInput('policy', POLICY_ZERO_CAP);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const createBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Create Sales Order'),
    );
    createBtn!.click();
    fixture.detectChanges();

    const optionTexts = Array.from(el.querySelectorAll('#so-customer option')).map(
      (opt) => opt.textContent ?? '',
    );
    expect(optionTexts.some((t) => t.includes('Royal Cricket Academy'))).toBe(true);
    expect(optionTexts.some((t) => t.includes('Counter Walk-In Cash'))).toBe(true);
    expect(optionTexts.some((t) => t.includes('Blocked Inactive Club'))).toBe(false);

    const custSelect = el.querySelector('#so-customer') as HTMLSelectElement;
    const modeSelect = el.querySelector('#so-delivery-mode') as HTMLSelectElement;
    const chargeInput = el.querySelector('#so-delivery-charge') as HTMLInputElement;

    // WALK_IN locks SHOP_PICKUP and deliveryCharge = 0.00
    custSelect.value = ACTIVE_WALKIN.customerId;
    custSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(modeSelect.value).toBe('SHOP_PICKUP');
    expect(modeSelect.disabled).toBe(true);
    expect(chargeInput.disabled).toBe(true);
    expect(chargeInput.value).toBe('0');

    // Switch to B2B -> SHOP_PICKUP keeps charge disabled at 0; LOCAL_DELIVERY unlocks charge
    custSelect.value = ACTIVE_B2B.customerId;
    custSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(modeSelect.disabled).toBe(false);
    expect(chargeInput.disabled).toBe(true);

    modeSelect.value = 'LOCAL_DELIVERY';
    modeSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(chargeInput.disabled).toBe(false);

    chargeInput.value = '250';
    chargeInput.dispatchEvent(new Event('input'));

    const productSelect = el.querySelector('[formarrayname="items"] select') as HTMLSelectElement;
    const qtyInput = el.querySelector(
      '[formarrayname="items"] input[formcontrolname="quantity"]',
    ) as HTMLInputElement;
    const discountInput = el.querySelector('#so-discount') as HTMLInputElement;

    productSelect.value = MASKED_PRODUCT.productId;
    productSelect.dispatchEvent(new Event('change'));
    qtyInput.value = '3';
    qtyInput.dispatchEvent(new Event('input'));
    discountInput.value = '2';
    discountInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    // Policy has exact 0.00 cap -> 2% discount triggers friendly approval warning cleanly
    expect(el.textContent).toContain('Approval Required: Discount exceeds policy limit');
    expect(el.textContent).toContain('exceeds the 0.00% policy limit');

    const form = el.querySelector('[aria-label="Create Sales Order"] form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne('/api/v1/sales-orders');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      customerId: ACTIVE_B2B.customerId,
      discountPct: 2,
      deliveryMode: 'LOCAL_DELIVERY',
      deliveryCharge: 250,
      items: [
        {
          productId: MASKED_PRODUCT.productId,
          quantity: 3,
          unitSellingPrice: 2000,
        },
      ],
    });
    expect('createdBy' in req.request.body).toBe(false);
    expect('actorId' in req.request.body).toBe(false);
    req.flush(SAMPLE_ORDERS[2]);
  });

  it('renders Complete Sale only for AUTO_APPROVED and APPROVED orders and displays InsufficientStockException errors cleanly', () => {
    const fixture = TestBed.createComponent(SalesOrdersComponent);
    fixture.componentRef.setInput('salesOrders', SAMPLE_ORDERS);
    fixture.componentRef.setInput('customers', [ACTIVE_B2B, ACTIVE_WALKIN]);
    fixture.componentRef.setInput('products', [MASKED_PRODUCT]);
    fixture.componentRef.setInput('policy', POLICY_ZERO_CAP);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const rows = Array.from(el.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(4);

    const hasCompleteBtn = (row: Element) =>
      Array.from(row.querySelectorAll('button')).some(
        (b) => b.textContent?.trim() === 'Complete Sale',
      );

    expect(hasCompleteBtn(rows[0]!)).toBe(true); // AUTO_APPROVED
    expect(hasCompleteBtn(rows[1]!)).toBe(true); // APPROVED
    expect(hasCompleteBtn(rows[2]!)).toBe(false); // PENDING_APPROVAL
    expect(hasCompleteBtn(rows[3]!)).toBe(false); // COMPLETED

    const completeBtn = Array.from(rows[0]!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Complete Sale',
    );
    completeBtn!.click();
    fixture.detectChanges();

    const dialog = el.querySelector('[aria-label="Confirm Sale Completion"]') as HTMLElement;
    expect(dialog).toBeTruthy();

    const confirmBtn = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Confirm & Deduct Stock',
    );
    confirmBtn!.click();

    const req = httpMock.expectOne(`/api/v1/sales-orders/${SAMPLE_ORDERS[0]!.orderId}/complete`);
    expect(req.request.method).toBe('POST');
    req.flush(
      {
        status: 409,
        errorCode: 'INSUFFICIENT_STOCK',
        message: 'Insufficient stock for SPT-BAT-KW01: available 3, requested 5.',
        path: `/api/v1/sales-orders/${SAMPLE_ORDERS[0]!.orderId}/complete`,
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'Insufficient stock for SPT-BAT-KW01: available 3, requested 5.',
    );
  });

  it('merges duplicate SO items into one row and renders Sales Order Details as popup modal', () => {
    const fixture = TestBed.createComponent(SalesOrdersComponent);
    fixture.componentRef.setInput('salesOrders', SAMPLE_ORDERS);
    fixture.componentRef.setInput('customers', [ACTIVE_B2B, ACTIVE_WALKIN]);
    fixture.componentRef.setInput('products', [MASKED_PRODUCT]);
    fixture.componentRef.setInput('policy', POLICY_ZERO_CAP);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;

    // 1. Sales Order Details opens as popup modal
    const detailBtn = Array.from(el.querySelectorAll('tbody tr')[0]!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Detail',
    );
    detailBtn!.click();
    httpMock.expectOne(`/api/v1/sales-orders/${SAMPLE_ORDERS[0]!.orderId}`).flush({
      ...SAMPLE_ORDERS[0],
      items: [
        {
          orderItemId: 'soi-1',
          productId: MASKED_PRODUCT.productId,
          quantity: 2,
          unitSellingPrice: 2000,
          lineTotal: 4000,
        },
      ],
    });
    fixture.detectChanges();

    const detailModal = el.querySelector('[aria-label="Sales Order Details"]') as HTMLElement;
    expect(detailModal).toBeTruthy();
    expect(detailModal.textContent).toContain('Kashmir Willow Cricket Bat');

    const closeBtn = Array.from(detailModal.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Close',
    );
    closeBtn!.click();
    fixture.detectChanges();
    expect(el.querySelector('[aria-label="Sales Order Details"]')).toBeNull();

    // 2. Duplicate SO item merges cleanly into one row with stepper
    const createBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Create Sales Order'),
    );
    createBtn!.click();
    fixture.detectChanges();

    const dialog = el.querySelector('[aria-label="Create Sales Order"]') as HTMLElement;
    const quickSelect = dialog.querySelector(
      '[aria-label="Quick add catalog product"]',
    ) as HTMLSelectElement;
    const quickBtn = Array.from(dialog.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Add / Merge Item'),
    );

    quickSelect.value = MASKED_PRODUCT.productId;
    quickSelect.dispatchEvent(new Event('change'));
    quickBtn!.click();
    quickBtn!.click();
    fixture.detectChanges();

    expect(dialog.querySelectorAll('[formarrayname="items"] > div').length).toBe(1);
    const qtyInput = dialog.querySelector(
      '[formarrayname="items"] input[formcontrolname="quantity"]',
    ) as HTMLInputElement;
    expect(qtyInput.value).toBe('2');
  });
});
