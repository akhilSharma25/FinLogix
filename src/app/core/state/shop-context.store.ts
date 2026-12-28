import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthStore } from '../auth/auth.store';
import { AccessPolicyApiService } from '../../features/access/access-policy.api.service';
import { ShopPolicyResponse } from '../../features/access/access-policy.models';
import { GovernanceApiService } from '../../features/governance/governance.api';

/**
 * Shared application context hydrated from the live backend policy and
 * governance endpoints so no shop identity or demo metrics are hardcoded in UI code.
 */
@Injectable({ providedIn: 'root' })
export class ShopContextStore {
  private readonly authStore = inject(AuthStore);
  private readonly accessPolicyApi = inject(AccessPolicyApiService);
  private readonly governanceApi = inject(GovernanceApiService);
  private readonly document = inject(DOCUMENT);

  private readonly _policy = signal<ShopPolicyResponse | null>(null);
  private readonly _openAlertCount = signal(0);
  private readonly _pendingApprovalCount = signal(0);
  private readonly _loaded = signal(false);

  readonly policy = this._policy.asReadonly();
  readonly openAlertCount = this._openAlertCount.asReadonly();
  readonly pendingApprovalCount = this._pendingApprovalCount.asReadonly();
  readonly loaded = this._loaded.asReadonly();

  readonly shopName = computed(() => this._policy()?.shopName?.trim() || 'FinLogix Shop');
  readonly shopGstin = computed(() => this._policy()?.shopGstin?.trim() || '—');
  readonly shopAddress = computed(() => this._policy()?.shopAddress?.trim() || '');
  readonly currency = computed(() => this._policy()?.currency?.trim() || 'INR');

  loadContext(): void {
    if (!this.authStore.isAuthenticated()) {
      this.reset();
      return;
    }

    this.accessPolicyApi
      .getPolicy()
      .pipe(catchError(() => of(null)))
      .subscribe((policy) => {
        if (policy) {
          this.setPolicy(policy);
        }
        this._loaded.set(true);
      });

    this.refreshBadges();
  }

  refreshBadges(): void {
    if (
      !this.authStore.isAuthenticated() ||
      !this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT'])
    ) {
      this._openAlertCount.set(0);
      this._pendingApprovalCount.set(0);
      return;
    }

    forkJoin({
      alerts: this.governanceApi
        .getAlerts({ status: 'OPEN', page: 0, size: 1 })
        .pipe(catchError(() => of(null))),
      approvals: this.governanceApi
        .getApprovals({ status: 'PENDING', page: 0, size: 1 })
        .pipe(catchError(() => of(null))),
    }).subscribe(({ alerts, approvals }) => {
      if (alerts) {
        this._openAlertCount.set(alerts.totalElements);
      }
      if (approvals) {
        this._pendingApprovalCount.set(approvals.totalElements);
      }
    });
  }

  setPolicy(policy: ShopPolicyResponse): void {
    this._policy.set(policy);
    if (policy.shopName?.trim()) {
      this.document.title = `FinLogix — ${policy.shopName.trim()}`;
    }
  }

  reset(): void {
    this._policy.set(null);
    this._openAlertCount.set(0);
    this._pendingApprovalCount.set(0);
    this._loaded.set(false);
    this.document.title = 'FinLogix — Business Operations Platform';
  }
}
