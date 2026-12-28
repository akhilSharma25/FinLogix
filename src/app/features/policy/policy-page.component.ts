import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ShopContextStore } from '../../core/state/shop-context.store';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { ToastService } from '../../shared/toast.service';
import { AccessPolicyApiService } from '../access/access-policy.api.service';
import { ShopPolicyResponse, UpdateShopPolicyRequest } from '../access/access-policy.models';

const INDIAN_GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

@Component({
  selector: 'app-policy-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    InrCurrencyPipe,
    PageHeaderComponent,
    AlertBannerComponent,
  ],
  templateUrl: './policy-page.component.html',
  styleUrl: './policy-page.component.css',
})
export class PolicyPageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(AccessPolicyApiService);
  private readonly authStore = inject(AuthStore);
  private readonly shopContext = inject(ShopContextStore);
  private readonly toastService = inject(ToastService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly policy = signal<ShopPolicyResponse | null>(null);

  protected readonly canEditPolicy = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT']),
  );

  protected readonly policyForm = this.fb.nonNullable.group({
    shopName: ['', [Validators.required]],
    shopGstin: ['', [Validators.required, Validators.pattern(INDIAN_GSTIN_PATTERN)]],
    shopAddress: ['', [Validators.required]],
    currency: ['INR', [Validators.required]],
    poApprovalLimit: [0, [Validators.required, Validators.min(0)]],
    maxDiscountPct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    priceSpikeAlertPct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    minAcceptableMarginPct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    maxVendorDefectPct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    minVendorOntimePct: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
  });

  ngOnInit(): void {
    if (!this.canEditPolicy()) {
      this.policyForm.disable();
    }
    this.loadPolicy();
  }

  protected loadPolicy(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.api
      .getPolicy()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (pol) => {
          this.policy.set(pol);
          this.patchForm(pol);
        },
        error: (err: unknown) => {
          this.errorMessage.set(formatApiError(err, 'Unable to load shop policy settings.'));
        },
      });
  }

  protected resetToLoaded(): void {
    const pol = this.policy();
    if (pol) {
      this.patchForm(pol);
    }
  }

  protected onSavePolicy(): void {
    if (!this.canEditPolicy() || this.policyForm.invalid) {
      this.policyForm.markAllAsTouched();
      return;
    }

    const raw = this.policyForm.getRawValue();
    const payload: UpdateShopPolicyRequest = {
      shopName: raw.shopName.trim(),
      shopGstin: raw.shopGstin.trim().toUpperCase(),
      shopAddress: raw.shopAddress.trim(),
      currency: raw.currency.trim().toUpperCase(),
      poApprovalLimit: Number(raw.poApprovalLimit),
      maxDiscountPct: Number(raw.maxDiscountPct),
      priceSpikeAlertPct: Number(raw.priceSpikeAlertPct),
      minAcceptableMarginPct: Number(raw.minAcceptableMarginPct),
      maxVendorDefectPct: Number(raw.maxVendorDefectPct),
      minVendorOntimePct: Number(raw.minVendorOntimePct),
    };

    this.saving.set(true);
    this.errorMessage.set(null);
    this.api
      .updatePolicy(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (updated) => {
          this.policy.set(updated);
          this.patchForm(updated);
          this.shopContext.loadContext();
          this.toastService.success('Shop policy guardrails updated.', 'Policy Saved');
        },
        error: (err: unknown) => {
          this.errorMessage.set(formatApiError(err, 'Failed to update shop policy.'));
        },
      });
  }

  private patchForm(pol: ShopPolicyResponse): void {
    this.policyForm.patchValue({
      shopName: pol.shopName,
      shopGstin: pol.shopGstin,
      shopAddress: pol.shopAddress ?? '',
      currency: pol.currency,
      poApprovalLimit: pol.poApprovalLimit,
      maxDiscountPct: pol.maxDiscountPct,
      priceSpikeAlertPct: pol.priceSpikeAlertPct,
      minAcceptableMarginPct: pol.minAcceptableMarginPct,
      maxVendorDefectPct: pol.maxVendorDefectPct,
      minVendorOntimePct: pol.minVendorOntimePct,
    });
  }
}
