import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ShopContextStore } from '../../core/state/shop-context.store';
import { formatApiError, humanizeTechnicalCopy } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { AppModalComponent } from '../../shared/components/app-modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { GovernanceApiService } from '../governance/governance.api';
import {
  ApprovalEntityType,
  ApprovalRequestResponse,
  ApprovalStatus,
  ApprovalTriggerReason,
} from '../governance/governance.models';

type EntityFilter = 'ALL' | ApprovalEntityType;
type TriggerFilter = 'ALL' | ApprovalTriggerReason;
type StatusQueueFilter = 'ACTIVE_QUEUE' | ApprovalStatus;

@Component({
  selector: 'app-approvals-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    RouterLink,
    InrCurrencyPipe,
    StatusBadgeComponent,
    PageHeaderComponent,
    AppModalComponent,
    AlertBannerComponent,
  ],
  templateUrl: './approvals-page.component.html',
  styleUrl: './approvals-page.component.css',
})
export class ApprovalsPageComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  private readonly api = inject(GovernanceApiService);
  private readonly shopContext = inject(ShopContextStore);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  protected readonly loading = signal(false);
  protected readonly approvals = signal<readonly ApprovalRequestResponse[]>([]);
  protected readonly selectedApproval = signal<ApprovalRequestResponse | null>(null);
  protected readonly statusFilter = signal<StatusQueueFilter>('ACTIVE_QUEUE');
  protected readonly entityFilter = signal<EntityFilter>('ALL');
  protected readonly triggerFilter = signal<TriggerFilter>('ALL');

  protected readonly statusPills: readonly { value: StatusQueueFilter; label: string }[] = [
    { value: 'ACTIVE_QUEUE', label: 'Pending Queue' },
    { value: 'CALLBACK_FAILED', label: 'Callback Failed' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: 'CANCELLED', label: 'Cancelled' },
  ];

  protected readonly decisionTarget = signal<ApprovalRequestResponse | null>(null);
  protected readonly plannedDecision = signal<'APPROVED' | 'REJECTED'>('APPROVED');
  protected readonly submittingDecision = signal(false);
  protected readonly decisionError = signal<string | null>(null);

  protected readonly entityPills: readonly { value: EntityFilter; label: string }[] = [
    { value: 'ALL', label: 'All Entities' },
    { value: 'PURCHASE_ORDER', label: 'Purchase Orders' },
    { value: 'SALES_ORDER', label: 'Sales Orders' },
  ];

  protected readonly triggerPills: readonly { value: TriggerFilter; label: string }[] = [
    { value: 'ALL', label: 'All Triggers' },
    { value: 'RISKY_VENDOR', label: 'Risky Vendor' },
    { value: 'PRICE_SPIKE', label: 'Price Spike' },
    { value: 'PO_LIMIT_EXCEEDED', label: 'PO Limit Exceeded' },
    { value: 'DISCOUNT_CAP_EXCEEDED', label: 'Discount Cap Exceeded' },
  ];

  protected readonly decisionForm = this.fb.nonNullable.group({
    remarks: [''],
  });

  protected readonly filteredApprovals = computed(() => {
    const entity = this.entityFilter();
    const trigger = this.triggerFilter();

    return this.approvals().filter((item) => {
      if (entity !== 'ALL' && item.entityType !== entity) {
        return false;
      }
      if (trigger !== 'ALL' && item.triggerReason !== trigger) {
        return false;
      }
      return true;
    });
  });

  protected readonly poApprovalCount = computed(
    () => this.approvals().filter((a) => a.entityType === 'PURCHASE_ORDER').length,
  );

  protected readonly soApprovalCount = computed(
    () => this.approvals().filter((a) => a.entityType === 'SALES_ORDER').length,
  );

  protected readonly selfBlockedCount = computed(
    () => this.approvals().filter((a) => this.isSelfRequested(a)).length,
  );

  protected readonly actionableCount = computed(
    () => this.approvals().length - this.selfBlockedCount(),
  );

  ngOnInit(): void {
    this.loadApprovals();
  }

  protected loadApprovals(): void {
    this.loading.set(true);
    const st = this.statusFilter();
    this.api
      .getApprovals({ status: st === 'ACTIVE_QUEUE' ? null : st, page: 0, size: 100 })
      .pipe(
        catchError((err: unknown) => {
          this.toastService.error(formatApiError(err, 'Unable to load pending approvals.'));
          return of({
            content: [] as ApprovalRequestResponse[],
            page: 0,
            size: 100,
            totalElements: 0,
            totalPages: 0,
            last: true,
          });
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((page) => {
        this.approvals.set(page.content);
        this.selectedApproval.set(page.content[0] ?? null);
      });
  }

  protected changeStatusFilter(status: StatusQueueFilter): void {
    this.statusFilter.set(status);
    this.loadApprovals();
  }

  protected selectRow(approval: ApprovalRequestResponse): void {
    this.selectedApproval.set(approval);
  }

  protected isDecisionEligible(approval: ApprovalRequestResponse): boolean {
    return approval.status === 'PENDING' || approval.status === 'CALLBACK_FAILED';
  }

  protected isSelfRequested(approval: ApprovalRequestResponse): boolean {
    const actorId = this.authStore.currentUserId();
    return Boolean(actorId && approval.requestedBy === actorId);
  }

  protected openDecisionModal(
    approval: ApprovalRequestResponse,
    decision: 'APPROVED' | 'REJECTED',
  ): void {
    if (this.isSelfRequested(approval)) {
      this.toastService.warning('Maker != Checker violation: cannot review your own request.');
      return;
    }
    this.decisionError.set(null);
    this.plannedDecision.set(decision);
    this.decisionTarget.set(approval);
    this.decisionForm.reset({ remarks: '' });
  }

  protected closeDecisionModal(): void {
    this.decisionTarget.set(null);
    this.decisionError.set(null);
  }

  protected submitDecision(): void {
    const target = this.decisionTarget();
    if (!target) {
      return;
    }
    const decision = this.plannedDecision();
    const remarks = this.decisionForm.controls.remarks.value.trim() || null;

    this.submittingDecision.set(true);
    this.decisionError.set(null);

    const request$ =
      target.status === 'CALLBACK_FAILED'
        ? this.api.retryApprovalCallback(target.approvalId, { decision, remarks })
        : this.api.decideApproval(target.approvalId, { decision, remarks });

    request$.pipe(finalize(() => this.submittingDecision.set(false))).subscribe({
      next: () => {
        this.approvals.update((list) =>
          list.filter((item) => item.approvalId !== target.approvalId),
        );
        if (this.selectedApproval()?.approvalId === target.approvalId) {
          this.selectedApproval.set(this.approvals()[0] ?? null);
        }
        const entityLabel =
          target.entityType === 'PURCHASE_ORDER' ? 'Purchase Order' : 'Sales Order';
        this.toastService.success(
          `${target.displayRef} ${decision.toLowerCase()} cleanly; decision cascaded to ${entityLabel}.`,
          decision === 'APPROVED' ? 'Approved' : 'Rejected',
        );
        this.closeDecisionModal();
        this.shopContext.refreshBadges();
      },
      error: (err: unknown) => {
        this.decisionError.set(
          formatApiError(err, 'Unable to record approval decision.'),
        );
      },
    });
  }

  protected humanizeThreshold(text: string): string {
    return humanizeTechnicalCopy(text);
  }
}
