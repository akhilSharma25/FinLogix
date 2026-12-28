import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { AppModalComponent } from '../../shared/components/app-modal.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { MetricBarComponent } from '../../shared/metric-bar.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { SalesApiService } from './sales.api';
import {
  CustomerResponse,
  CustomerStatus,
  CustomerType,
  SalesOrderResponse,
} from './sales.models';

type TypeFilter = 'ALL' | CustomerType;
type StatusFilter = 'ALL' | CustomerStatus;

const INDIAN_GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const INDIAN_PHONE_PATTERN = /^[6-9]\d{9}$/;

@Component({
  selector: 'app-customers-tab',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    InrCurrencyPipe,
    MetricBarComponent,
    StatusBadgeComponent,
    AppModalComponent,
    AlertBannerComponent,
  ],
  templateUrl: './customers-tab.component.html',
  styleUrl: './customers-tab.component.css',
})
export class CustomersTabComponent {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(SalesApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  readonly customers = input.required<readonly CustomerResponse[]>();
  readonly salesOrders = input<readonly SalesOrderResponse[]>([]);
  readonly includeDeleted = input<boolean>(false);
  readonly loading = input<boolean>(false);

  readonly includeDeletedChange = output<boolean>();
  readonly customersChanged = output<void>();

  protected readonly searchQuery = signal('');
  protected readonly typeFilter = signal<TypeFilter>('ALL');
  protected readonly statusFilter = signal<StatusFilter>('ALL');
  protected readonly actionError = signal<string | null>(null);

  protected readonly customerModalOpen = signal(false);
  protected readonly editingCustomer = signal<CustomerResponse | null>(null);
  protected readonly saving = signal(false);
  protected readonly modalError = signal<string | null>(null);
  protected readonly selectedCustomerType = signal<CustomerType>('B2B');

  protected readonly creditLimitTarget = signal<CustomerResponse | null>(null);
  protected readonly updatingCredit = signal(false);
  protected readonly creditModalError = signal<string | null>(null);

  protected readonly suspendCandidate = signal<CustomerResponse | null>(null);
  protected readonly suspending = signal(false);
  protected readonly suspendError = signal<string | null>(null);

  protected readonly isOwner = this.authStore.isOwner;
  protected readonly canManageCustomers = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT', 'ROLE_SALES_OFFICER']),
  );
  protected readonly canAdjustCreditLimit = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT']),
  );

  protected readonly typePills: readonly { value: TypeFilter; label: string }[] = [
    { value: 'ALL', label: 'All Types' },
    { value: 'B2B', label: 'B2B' },
    { value: 'WALK_IN', label: 'Walk-In' },
  ];

  protected readonly statusPills: readonly { value: StatusFilter; label: string }[] = [
    { value: 'ALL', label: 'All Statuses' },
    { value: 'ACTIVE', label: 'ACTIVE' },
    { value: 'HOLD', label: 'HOLD' },
    { value: 'INACTIVE', label: 'INACTIVE' },
  ];

  protected readonly isWalkInSelected = computed(() => this.selectedCustomerType() === 'WALK_IN');

  protected readonly openExposureMap = computed(() => {
    const map = new Map<string, number>();
    for (const order of this.salesOrders()) {
      if (
        order.status === 'PENDING_APPROVAL' ||
        order.status === 'AUTO_APPROVED' ||
        order.status === 'APPROVED'
      ) {
        map.set(order.customerId, (map.get(order.customerId) ?? 0) + order.netPayable);
      }
    }
    return map;
  });

  protected readonly filteredCustomers = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const type = this.typeFilter();
    const status = this.statusFilter();

    return this.customers().filter((c) => {
      if (!this.includeDeleted() && c.deleted) {
        return false;
      }
      if (type !== 'ALL' && c.customerType !== type) {
        return false;
      }
      if (status !== 'ALL' && c.status !== status) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        c.companyName.toLowerCase().includes(query) ||
        (c.gstin ?? '').toLowerCase().includes(query) ||
        (c.phone ?? '').toLowerCase().includes(query) ||
        (c.city ?? '').toLowerCase().includes(query)
      );
    });
  });

  protected readonly customerForm = this.fb.nonNullable.group({
    customerType: ['B2B' as CustomerType, [Validators.required]],
    companyName: ['', [Validators.required]],
    contactPerson: [''],
    phone: ['', [Validators.pattern(/^$|^([6-9]\d{9})$/)]],
    city: ['Meerut'],
    gstin: [''],
    creditLimit: [0, [Validators.min(0)]],
    status: ['ACTIVE' as CustomerStatus, [Validators.required]],
  });

  protected readonly creditLimitForm = this.fb.nonNullable.group({
    creditLimit: [0, [Validators.required, Validators.min(0)]],
  });

  protected get companyInvalid(): boolean {
    const ctrl = this.customerForm.controls.companyName;
    return (ctrl.touched || ctrl.dirty) && ctrl.value.trim().length === 0;
  }

  protected get phoneInvalid(): boolean {
    const ctrl = this.customerForm.controls.phone;
    const val = ctrl.value.trim();
    return (ctrl.touched || ctrl.dirty) && val.length > 0 && !INDIAN_PHONE_PATTERN.test(val);
  }

  protected get gstinInvalid(): boolean {
    if (this.isWalkInSelected()) {
      return false;
    }
    const ctrl = this.customerForm.controls.gstin;
    return (
      (ctrl.touched || ctrl.dirty) &&
      !INDIAN_GSTIN_PATTERN.test(ctrl.value.trim().toUpperCase())
    );
  }

  protected get creditLimitInvalid(): boolean {
    if (this.isWalkInSelected()) {
      return false;
    }
    const ctrl = this.customerForm.controls.creditLimit;
    return (ctrl.touched || ctrl.dirty) && Number(ctrl.value) < 0;
  }

  protected openExposureFor(customerId: string): number {
    return this.openExposureMap().get(customerId) ?? 0;
  }

  protected onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected onIncludeDeletedToggle(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.includeDeletedChange.emit(checked);
  }

  protected onGstinInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const upper = inputEl.value.toUpperCase();
    if (inputEl.value !== upper) {
      inputEl.value = upper;
    }
    this.customerForm.controls.gstin.setValue(upper, { emitEvent: false });
  }

  protected onCustomerTypeChange(): void {
    const type = this.customerForm.controls.customerType.value;
    this.selectedCustomerType.set(type);
    this.syncWalkInAndCreditControls(type, false);
  }

  protected openCreateCustomerModal(): void {
    this.editingCustomer.set(null);
    this.modalError.set(null);
    this.selectedCustomerType.set('B2B');
    this.customerForm.reset({
      customerType: 'B2B',
      companyName: '',
      contactPerson: '',
      phone: '',
      city: 'Meerut',
      gstin: '',
      creditLimit: 0,
      status: 'ACTIVE',
    });
    this.syncWalkInAndCreditControls('B2B', false);
    this.customerModalOpen.set(true);
  }

  protected openEditCustomerModal(customer: CustomerResponse): void {
    this.editingCustomer.set(customer);
    this.modalError.set(null);
    this.selectedCustomerType.set(customer.customerType);
    this.customerForm.reset({
      customerType: customer.customerType,
      companyName: customer.companyName,
      contactPerson: customer.contactPerson ?? '',
      phone: customer.phone ?? '',
      city: customer.city ?? 'Local',
      gstin: customer.gstin ?? '',
      creditLimit: customer.creditLimit,
      status: customer.status,
    });
    this.syncWalkInAndCreditControls(customer.customerType, true);
    this.customerModalOpen.set(true);
  }

  protected closeCustomerModal(): void {
    this.customerModalOpen.set(false);
    this.editingCustomer.set(null);
    this.modalError.set(null);
  }

  protected submitCustomerForm(): void {
    this.modalError.set(null);
    this.customerForm.markAllAsTouched();

    const raw = this.customerForm.getRawValue();
    const trimmedCompany = raw.companyName.trim();
    const trimmedPhone = raw.phone.trim();
    const trimmedGstin = raw.gstin.trim().toUpperCase();
    const trimmedCity = raw.city.trim();

    if (!trimmedCompany) {
      this.modalError.set('Customer or company name is required.');
      return;
    }
    if (trimmedPhone && !INDIAN_PHONE_PATTERN.test(trimmedPhone)) {
      this.modalError.set('Phone must be 10 digits starting with 6, 7, 8, or 9.');
      return;
    }

    if (raw.customerType === 'B2B') {
      if (!INDIAN_GSTIN_PATTERN.test(trimmedGstin)) {
        this.modalError.set('B2B customers require a valid 15-character Indian GSTIN.');
        return;
      }
      if (!Number.isFinite(Number(raw.creditLimit)) || Number(raw.creditLimit) < 0) {
        this.modalError.set('Credit limit must be zero or positive.');
        return;
      }
    }

    const payloadBase = {
      customerType: raw.customerType,
      companyName: trimmedCompany,
      contactPerson: raw.contactPerson.trim() || null,
      phone: trimmedPhone || null,
      city: trimmedCity || 'Local',
      gstin: raw.customerType === 'WALK_IN' ? null : trimmedGstin,
      creditLimit: raw.customerType === 'WALK_IN' ? 0 : Number(raw.creditLimit),
    };

    const editing = this.editingCustomer();
    this.saving.set(true);

    const request$ = editing
      ? this.api.updateCustomer(editing.customerId, { ...payloadBase, status: raw.status })
      : this.api.createCustomer(payloadBase);

    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.toastService.success(
          editing ? 'Customer profile updated.' : 'Customer registered successfully.',
        );
        this.closeCustomerModal();
        this.customersChanged.emit();
      },
      error: (err: unknown) => {
        this.modalError.set(formatApiError(err, 'Unable to save customer profile.'));
      },
    });
  }

  protected openCreditLimitModal(customer: CustomerResponse): void {
    this.creditLimitTarget.set(customer);
    this.creditModalError.set(null);
    this.creditLimitForm.reset({ creditLimit: customer.creditLimit });
  }

  protected closeCreditLimitModal(): void {
    this.creditLimitTarget.set(null);
    this.creditModalError.set(null);
  }

  protected submitCreditLimit(): void {
    const target = this.creditLimitTarget();
    if (!target || this.creditLimitForm.invalid) {
      return;
    }
    this.creditModalError.set(null);
    const nextLimit = Number(this.creditLimitForm.controls.creditLimit.value);
    if (!Number.isFinite(nextLimit) || nextLimit < 0) {
      this.creditModalError.set('Credit limit must be ₹0.00 or higher.');
      return;
    }

    this.updatingCredit.set(true);
    this.api
      .updateCustomerCreditLimit(target.customerId, nextLimit)
      .pipe(finalize(() => this.updatingCredit.set(false)))
      .subscribe({
        next: () => {
          this.toastService.success(`Credit limit updated for ${target.companyName}.`);
          this.closeCreditLimitModal();
          this.customersChanged.emit();
        },
        error: (err: unknown) => {
          this.creditModalError.set(
            formatApiError(err, 'Unable to update B2B credit limit.'),
          );
        },
      });
  }

  protected requestSuspendCustomer(customer: CustomerResponse): void {
    this.suspendError.set(null);
    this.suspendCandidate.set(customer);
  }

  protected closeSuspendDialog(): void {
    this.suspendCandidate.set(null);
    this.suspendError.set(null);
  }

  protected confirmSuspendCustomer(): void {
    const target = this.suspendCandidate();
    if (!target) {
      return;
    }
    this.suspending.set(true);
    this.suspendError.set(null);

    this.api
      .deactivateCustomer(target.customerId)
      .pipe(finalize(() => this.suspending.set(false)))
      .subscribe({
        next: () => {
          this.toastService.warning(`${target.companyName} suspended cleanly.`, 'Customer Suspended');
          this.closeSuspendDialog();
          this.customersChanged.emit();
        },
        error: (err: unknown) => {
          this.suspendError.set(
            formatApiError(
              err,
              'Cannot suspend customer while open Sales Orders exist.',
            ),
          );
        },
      });
  }

  protected reactivateCustomer(customer: CustomerResponse): void {
    this.actionError.set(null);
    this.api.reactivateCustomer(customer.customerId).subscribe({
      next: () => {
        this.toastService.success(`${customer.companyName} reactivated cleanly.`);
        this.customersChanged.emit();
      },
      error: (err: unknown) => {
        const msg = formatApiError(err, 'Unable to reactivate customer.');
        this.actionError.set(msg);
        this.toastService.error(msg);
      },
    });
  }

  private syncWalkInAndCreditControls(type: CustomerType, isEditing: boolean): void {
    const gstinCtrl = this.customerForm.controls.gstin;
    const creditCtrl = this.customerForm.controls.creditLimit;

    if (type === 'WALK_IN') {
      gstinCtrl.setValue('');
      gstinCtrl.disable({ emitEvent: false });
      creditCtrl.setValue(0);
      creditCtrl.disable({ emitEvent: false });
      return;
    }

    gstinCtrl.enable({ emitEvent: false });
    if (this.canAdjustCreditLimit()) {
      creditCtrl.enable({ emitEvent: false });
    } else {
      if (!isEditing) {
        creditCtrl.setValue(0);
      }
      creditCtrl.disable({ emitEvent: false });
    }
  }
}
