import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FINLOGIX_JWT_STORAGE_KEY } from '../../core/auth/auth.store';
import { ShopPolicyResponse } from '../access/access-policy.models';
import { ProductResponse } from '../inventory/inventory.models';
import { SalesDraftStore } from './sales-draft.store';
import { CustomerResponse } from './sales.models';
import { SalesWizardComponent, WizardStep } from './sales-wizard.component';

function encodeBase64Url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeSalesJwt(): string {
  return [
    encodeBase64Url({ alg: 'HS256', typ: 'JWT' }),
    encodeBase64Url({
      sub: '20000000-0000-4000-8000-000000000005',
      email: 'sales@shop.local',
      roles: ['ROLE_SALES_OFFICER'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    'sig',
  ].join('.');
}

const SAMPLE_CUSTOMER: CustomerResponse = {
  customerId: '80000000-0000-4000-8000-000000000001',
  customerType: 'B2B',
  companyName: 'National Sports Academy',
  gstin: '09AABCN1122K1Z3',
  contactPerson: 'Coach Nair',
  phone: '9811000001',
  city: 'Meerut',
  creditLimit: 50000,
  status: 'ACTIVE',
  deleted: false,
  deletedAt: null,
  deletedBy: null,
  createdAt: '2026-10-01T10:00:00Z',
};

const WALKIN_CUSTOMER: CustomerResponse = {
  customerId: '80000000-0000-4000-8000-000000000002',
  customerType: 'WALK_IN',
  companyName: 'Counter Walk-In Cash',
  gstin: null,
  contactPerson: null,
  phone: null,
  city: 'Local',
  creditLimit: 0,
  status: 'ACTIVE',
  deleted: false,
  deletedAt: null,
  deletedBy: null,
  createdAt: '2026-10-02T10:00:00Z',
};

const SAMPLE_PRODUCT: ProductResponse = {
  productId: '40000000-0000-4000-8000-000000000001',
  skuCode: 'SKU-PRO-01',
  productName: 'Match Grade Sports Item',
  brand: 'ProBrand',
  sportCategory: 'Cricket',
  sizeSpec: null,
  unitOfMeasure: 'PCS',
  availableQty: 15,
  safetyBuffer: 5,
  reorderPoint: 10,
  landedCost: null,
  sellingPrice: 2000,
  unitMarginPct: null,
  lowStock: false,
  version: 1,
  active: true,
  updatedAt: '2026-12-01T09:00:00Z',
};

const SAMPLE_POLICY: ShopPolicyResponse = {
  policyId: '30000000-0000-4000-8000-000000000001',
  shopName: 'Dynamic Retail Shop',
  shopGstin: '09AABCV4821M1Z5',
  shopAddress: 'Main Road',
  currency: 'INR',
  poApprovalLimit: 50000,
  maxDiscountPct: 5,
  priceSpikeAlertPct: 10,
  minAcceptableMarginPct: 15,
  maxVendorDefectPct: 5,
  minVendorOntimePct: 80,
  updatedBy: null,
  updatedAt: '2026-12-01T09:00:00Z',
};

describe('SalesWizardComponent', () => {
  let httpMock: HttpTestingController;
  let router: Router;
  let draftStore: SalesDraftStore;

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function mountStep(step: WizardStep) {
    localStorage.clear();
    localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, makeSalesJwt());
    TestBed.configureTestingModule({
      imports: [SalesWizardComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { step } },
            data: of({ step }),
          },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    draftStore = TestBed.inject(SalesDraftStore);

    const fixture = TestBed.createComponent(SalesWizardComponent);
    fixture.detectChanges();

    httpMock
      .expectOne('/api/v1/customers?activeOnly=false&includeDeleted=false')
      .flush([SAMPLE_CUSTOMER, WALKIN_CUSTOMER]);
    httpMock.expectOne('/api/v1/sales-orders').flush([]);
    httpMock.expectOne('/api/v1/products?activeOnly=true').flush([SAMPLE_PRODUCT]);
    httpMock.expectOne('/api/v1/policy').flush(SAMPLE_POLICY);
    fixture.detectChanges();
    return fixture;
  }

  it('warns when discount exceeds live policy cap in Step 3 and submits quotation order cleanly', () => {
    const fixture = mountStep(3);
    const navSpy = spyOn(router, 'navigate').and.resolveTo(true);

    draftStore.selectCustomer(SAMPLE_CUSTOMER);
    draftStore.upsertItem({
      productId: SAMPLE_PRODUCT.productId,
      skuCode: SAMPLE_PRODUCT.skuCode,
      productName: SAMPLE_PRODUCT.productName,
      unitOfMeasure: SAMPLE_PRODUCT.unitOfMeasure,
      availableQty: SAMPLE_PRODUCT.availableQty,
      unitSellingPrice: SAMPLE_PRODUCT.sellingPrice,
      quantity: 3,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const discInput = el.querySelector('#wiz-discount-pct') as HTMLInputElement;
    discInput.value = '10';
    discInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(el.textContent).toContain('Approval Required');
    expect(el.textContent).toContain('Requested 10.00% discount exceeds the 5.00% policy limit');

    const submitBtn = el.querySelector('#btn-submit-wizard-order') as HTMLButtonElement;
    submitBtn.click();

    const postReq = httpMock.expectOne('/api/v1/sales-orders');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      customerId: SAMPLE_CUSTOMER.customerId,
      deliveryMode: 'SHOP_PICKUP',
      deliveryCharge: 0,
      discountPct: 10,
      items: [
        {
          productId: SAMPLE_PRODUCT.productId,
          quantity: 3,
          unitSellingPrice: 2000,
        },
      ],
    });
    postReq.flush({
      orderId: 'so-new-1',
      orderNumber: 'SO-2026-999',
      customerId: SAMPLE_CUSTOMER.customerId,
      createdBy: '20000000-0000-4000-8000-000000000005',
      approvedBy: null,
      materialSubtotal: 6000,
      discountPct: 10,
      discountAmount: 600,
      deliveryMode: 'SHOP_PICKUP',
      deliveryCharge: 0,
      netPayable: 5400,
      status: 'PENDING_APPROVAL',
      createdAt: '2026-12-13T10:00:00Z',
      items: [],
    });

    expect(navSpy).toHaveBeenCalledWith(['/sales/orders']);
    expect(draftStore.selectedCustomer()).toBeNull();
  });

  it('blocks proceeding from Step 1 without customer selection, prompts clearly, and shows Next button once selected', () => {
    const fixture = mountStep(1);
    const navSpy = spyOn(router, 'navigate').and.resolveTo(true);
    const el = fixture.nativeElement as HTMLElement;

    const nextFooterBtn = el.querySelector('#btn-step1-next') as HTMLButtonElement;
    expect(nextFooterBtn).toBeTruthy();
    expect(nextFooterBtn.getAttribute('aria-disabled')).toBe('true');

    // Attempt to advance without picking a customer -> blocked with warning banner
    nextFooterBtn.click();
    fixture.detectChanges();

    expect(navSpy).not.toHaveBeenCalled();
    expect(el.textContent).toContain(
      'Please select who you are selling these goods to before moving to the next step.',
    );

    // Clicking Step 2 tab also stays on Step 1
    const step2Link = el.querySelector('a[href="/sales/new/items"]') as HTMLAnchorElement;
    step2Link.click();
    fixture.detectChanges();
    expect(navSpy).not.toHaveBeenCalled();

    // Select customer -> warning clears, button activates, selected pill appears, advances cleanly
    const customerCard = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('National Sports Academy'),
    );
    customerCard!.click();
    fixture.detectChanges();

    expect(el.textContent).toContain('Selected: National Sports Academy');
    expect(nextFooterBtn.getAttribute('aria-disabled')).toBe('false');

    nextFooterBtn.click();
    expect(navSpy).toHaveBeenCalledWith(['/sales/new/items']);
  });

  it('merges duplicate products into a single Step 2 row and disables deliveryCharge when deliveryMode is SHOP_PICKUP', () => {
    const fixture = mountStep(2);
    draftStore.selectCustomer(SAMPLE_CUSTOMER);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const productSelect = el.querySelector('#wiz-quick-product') as HTMLSelectElement;
    const qtyInput = el.querySelector('#wiz-quick-qty') as HTMLInputElement;
    const addBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Add / Merge Item'),
    )!;

    productSelect.value = SAMPLE_PRODUCT.productId;
    productSelect.dispatchEvent(new Event('change'));
    qtyInput.value = '2';
    qtyInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    addBtn.click();
    fixture.detectChanges();

    productSelect.value = SAMPLE_PRODUCT.productId;
    productSelect.dispatchEvent(new Event('change'));
    qtyInput.value = '3';
    qtyInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    addBtn.click();
    fixture.detectChanges();

    expect(draftStore.cartItems().length).toBe(1);
    expect(draftStore.cartItems()[0]?.quantity).toBe(5);
    expect(el.querySelectorAll('tbody tr').length).toBe(1);

    // Move to Step 3 inside same component via step change
    TestBed.resetTestingModule();
    const step3Fixture = mountStep(3);
    const s3NavSpy = spyOn(router, 'navigate').and.resolveTo(true);
    draftStore.selectCustomer(SAMPLE_CUSTOMER);
    draftStore.upsertItem({
      productId: SAMPLE_PRODUCT.productId,
      skuCode: SAMPLE_PRODUCT.skuCode,
      productName: SAMPLE_PRODUCT.productName,
      unitOfMeasure: SAMPLE_PRODUCT.unitOfMeasure,
      availableQty: SAMPLE_PRODUCT.availableQty,
      unitSellingPrice: SAMPLE_PRODUCT.sellingPrice,
      quantity: 2,
    });
    step3Fixture.detectChanges();

    const s3El = step3Fixture.nativeElement as HTMLElement;
    const modeSelect = s3El.querySelector('#wiz-delivery-mode') as HTMLSelectElement;
    const chargeInput = s3El.querySelector('#wiz-delivery-charge') as HTMLInputElement;

    // Default SHOP_PICKUP disables deliveryCharge at 0
    expect(modeSelect.disabled).toBe(false);
    expect(chargeInput.disabled).toBe(true);
    expect(chargeInput.value).toBe('0');
    expect(s3El.textContent).toContain('disabled for Shop Pickup');

    // LOCAL_DELIVERY enables deliveryCharge
    modeSelect.value = 'LOCAL_DELIVERY';
    modeSelect.dispatchEvent(new Event('change'));
    step3Fixture.detectChanges();
    expect(chargeInput.disabled).toBe(false);

    chargeInput.value = '250';
    chargeInput.dispatchEvent(new Event('input'));
    step3Fixture.detectChanges();
    expect(draftStore.effectiveDeliveryCharge()).toBe(250);

    // Switching back to SHOP_PICKUP resets to 0 and disables input
    modeSelect.value = 'SHOP_PICKUP';
    modeSelect.dispatchEvent(new Event('change'));
    step3Fixture.detectChanges();
    expect(chargeInput.disabled).toBe(true);
    expect(chargeInput.value).toBe('0');
    expect(draftStore.effectiveDeliveryCharge()).toBe(0);

    // WALK_IN customer locks both deliveryMode and deliveryCharge
    draftStore.selectCustomer(WALKIN_CUSTOMER);
    step3Fixture.detectChanges();
    expect(modeSelect.value).toBe('SHOP_PICKUP');
    expect(modeSelect.disabled).toBe(true);
    expect(chargeInput.disabled).toBe(true);
    expect(chargeInput.value).toBe('0');

    // Submitting sends deliveryCharge = 0 cleanly
    const submitBtn = s3El.querySelector('#btn-submit-wizard-order') as HTMLButtonElement;
    submitBtn.click();
    const postReq = httpMock.expectOne('/api/v1/sales-orders');
    expect(postReq.request.body.deliveryMode).toBe('SHOP_PICKUP');
    expect(postReq.request.body.deliveryCharge).toBe(0);
    postReq.flush({
      orderId: 'so-walkin-1',
      orderNumber: 'SO-2026-888',
      customerId: WALKIN_CUSTOMER.customerId,
      createdBy: '20000000-0000-4000-8000-000000000005',
      approvedBy: null,
      materialSubtotal: 4000,
      discountPct: 0,
      discountAmount: 0,
      deliveryMode: 'SHOP_PICKUP',
      deliveryCharge: 0,
      netPayable: 4000,
      status: 'AUTO_APPROVED',
      createdAt: '2026-12-13T10:00:00Z',
      items: [],
    });
    expect(s3NavSpy).toHaveBeenCalledWith(['/sales/orders']);
  });
});
