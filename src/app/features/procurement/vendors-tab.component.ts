import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { AppModalComponent } from '../../shared/components/app-modal.component';
import { MetricBarComponent } from '../../shared/metric-bar.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { ProcurementApiService } from './procurement.api';
import {
  ReliabilityStatus,
  SaveVendorRequest,
  VendorResponse,
} from './procurement.models';

type ReliabilityFilter = 'ALL' | ReliabilityStatus;

const INDIAN_GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const INDIAN_PHONE_PATTERN = /^[6-9]\d{9}$/;

@Component({
  selector: 'app-vendors-tab',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    StatusBadgeComponent,
    MetricBarComponent,
    AppModalComponent,
    AlertBannerComponent,
  ],
  templateUrl: './vendors-tab.component.html',
  styleUrl: './vendors-tab.component.css',
})
export class VendorsTabComponent {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(ProcurementApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  readonly vendors = input.required<readonly VendorResponse[]>();
  readonly includeDeleted = input<boolean>(false);
  readonly loading = input<boolean>(false);

  readonly includeDeletedChange = output<boolean>();
  readonly vendorsChanged = output<void>();

  protected readonly searchQuery = signal('');
  protected readonly reliabilityFilter = signal<ReliabilityFilter>('ALL');

  protected readonly vendorModalOpen = signal(false);
  protected readonly editingVendor = signal<VendorResponse | null>(null);
  protected readonly saving = signal(false);
  protected readonly modalError = signal<string | null>(null);

  protected readonly suspendCandidate = signal<VendorResponse | null>(null);
  protected readonly suspending = signal(false);
  protected readonly suspendError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);

  protected readonly reliabilityPills: readonly { label: string; value: ReliabilityFilter }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'RELIABLE', value: 'RELIABLE' },
    { label: 'NEW VENDOR', value: 'NEW_VENDOR' },
    { label: 'HIGH RISK', value: 'HIGH_RISK' },
  ];

  protected readonly isOwner = this.authStore.isOwner;
  protected readonly canManageVendors = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_PROCUREMENT_CLERK']),
  );

  protected readonly filteredVendors = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const rel = this.reliabilityFilter();

    return this.vendors().filter((v) => {
      const matchesQuery =
        !query ||
        v.legalName.toLowerCase().includes(query) ||
        v.gstin.toLowerCase().includes(query) ||
        v.phone.includes(query);

      const vendorRel: ReliabilityStatus = v.reliability?.reliabilityStatus ?? 'NEW_VENDOR';
      const matchesRel = rel === 'ALL' || vendorRel === rel;

      return matchesQuery && matchesRel;
    });
  });

  protected readonly vendorForm = this.fb.nonNullable.group({
    legalName: ['', [Validators.required]],
    gstin: ['', [Validators.required, Validators.pattern(INDIAN_GSTIN_PATTERN)]],
    phone: ['', [Validators.required, Validators.pattern(INDIAN_PHONE_PATTERN)]],
    contactPerson: [''],
    email: ['', [Validators.email]],
    paymentTerms: ['Net 15 Days', [Validators.required]],
  });

  protected get gstinInvalid(): boolean {
    const ctrl = this.vendorForm.controls.gstin;
    return ctrl.invalid && (ctrl.dirty || ctrl.touched);
  }

  protected get phoneInvalid(): boolean {
    const ctrl = this.vendorForm.controls.phone;
    return ctrl.invalid && (ctrl.dirty || ctrl.touched);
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
    const upper = inputEl.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);
    if (inputEl.value !== upper) {
      inputEl.value = upper;
    }
    this.vendorForm.controls.gstin.setValue(upper, { emitEvent: false });
    this.vendorForm.controls.gstin.updateValueAndValidity();
  }

  protected openCreateVendorModal(): void {
    this.editingVendor.set(null);
    this.modalError.set(null);
    this.vendorForm.reset({
      legalName: '',
      gstin: '',
      phone: '',
      contactPerson: '',
      email: '',
      paymentTerms: 'Net 15 Days',
    });
    this.vendorModalOpen.set(true);
  }

  protected openEditVendorModal(vendor: VendorResponse): void {
    this.editingVendor.set(vendor);
    this.modalError.set(null);
    this.vendorForm.reset({
      legalName: vendor.legalName,
      gstin: vendor.gstin,
      phone: vendor.phone,
      contactPerson: vendor.contactPerson ?? '',
      email: vendor.email ?? '',
      paymentTerms: vendor.paymentTerms || 'Net 15 Days',
    });
    this.vendorModalOpen.set(true);
  }

  protected closeVendorModal(): void {
    this.vendorModalOpen.set(false);
    this.modalError.set(null);
  }

  protected submitVendorForm(): void {
    this.modalError.set(null);

    if (this.vendorForm.invalid) {
      this.vendorForm.markAllAsTouched();
      this.modalError.set(
        'Please enter a valid legal name, 15-character Indian GSTIN, and 10-digit Indian mobile.',
      );
      return;
    }

    const raw = this.vendorForm.getRawValue();
    const payload: SaveVendorRequest = {
      legalName: raw.legalName.trim(),
      gstin: raw.gstin.trim().toUpperCase(),
      contactPerson: raw.contactPerson.trim() || null,
      phone: raw.phone.trim(),
      email: raw.email.trim() || null,
      paymentTerms: raw.paymentTerms.trim() || 'Net 15 Days',
    };

    const editing = this.editingVendor();
    this.saving.set(true);

    const request$ = editing
      ? this.api.updateVendor(editing.vendorId, payload)
      : this.api.createVendor(payload);

    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (saved) => {
        this.toastService.success(
          editing ? `Updated vendor ${saved.legalName}.` : `Registered vendor ${saved.legalName}.`,
        );
        this.closeVendorModal();
        this.vendorsChanged.emit();
      },
      error: (err: unknown) => {
        this.modalError.set(formatApiError(err, 'Failed to save vendor profile.'));
      },
    });
  }

  protected requestSuspendVendor(vendor: VendorResponse): void {
    this.actionError.set(null);
    this.suspendError.set(null);
    this.suspendCandidate.set(vendor);
  }

  protected closeSuspendDialog(): void {
    this.suspendCandidate.set(null);
    this.suspendError.set(null);
  }

  protected confirmSuspendVendor(): void {
    const target = this.suspendCandidate();
    if (!target) {
      return;
    }
    this.suspendError.set(null);
    this.actionError.set(null);
    this.suspending.set(true);

    this.api
      .deactivateVendor(target.vendorId)
      .pipe(finalize(() => this.suspending.set(false)))
      .subscribe({
        next: (updated) => {
          this.toastService.warning(`Vendor ${updated.legalName} suspended.`);
          this.closeSuspendDialog();
          this.vendorsChanged.emit();
        },
        error: (err: unknown) => {
          const message = formatApiError(
            err,
            'Unable to suspend vendor while active orders exist.',
          );
          this.suspendError.set(message);
          this.actionError.set(message);
        },
      });
  }

  protected reactivateVendor(vendor: VendorResponse): void {
    this.actionError.set(null);
    this.api.reactivateVendor(vendor.vendorId).subscribe({
      next: (updated) => {
        this.toastService.success(`Reactivated vendor ${updated.legalName}.`);
        this.vendorsChanged.emit();
      },
      error: (err: unknown) => {
        this.actionError.set(formatApiError(err, 'Unable to reactivate vendor.'));
      },
    });
  }
}
