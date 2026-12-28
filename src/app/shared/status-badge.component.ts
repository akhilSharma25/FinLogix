import { Component, computed, input } from '@angular/core';

type BadgeTone = 'success' | 'primary' | 'warn' | 'danger' | 'info' | 'muted';

const STATUS_TONE_MAP: Readonly<Record<string, BadgeTone>> = {
  APPROVED: 'success',
  AUTO_APPROVED: 'success',
  RECEIVED: 'success',
  COMPLETED: 'success',
  RELIABLE: 'success',
  ACTIVE: 'success',
  RESOLVED: 'success',

  PENDING_APPROVAL: 'warn',
  PENDING: 'warn',
  PROCESSING: 'info',
  HOLD: 'warn',
  WATCHLIST: 'warn',
  ACKNOWLEDGED: 'warn',
  LOW_STOCK_ALERT: 'warn',
  PO_LIMIT_EXCEEDED: 'warn',
  DISCOUNT_CAP_EXCEEDED: 'warn',

  REJECTED: 'danger',
  CALLBACK_FAILED: 'danger',
  HIGH_RISK: 'danger',
  SUSPENDED: 'danger',
  REVOKED: 'danger',
  OPEN: 'danger',
  PRICE_SPIKE_ALERT: 'danger',
  PRICE_SPIKE: 'danger',
  RISKY_VENDOR: 'danger',
  VENDOR_QUALITY_ALERT: 'danger',
  MARGIN_EROSION_ALERT: 'danger',

  NEW_VENDOR: 'info',
  WALK_IN: 'info',
  PURCHASE_ORDER: 'info',
  B2B: 'primary',
  SALES_ORDER: 'primary',

  CANCELLED: 'muted',
  INACTIVE: 'muted',
};

const TONE_CLASS_MAP: Readonly<Record<BadgeTone, string>> = {
  success: 'status-badge--success',
  primary: 'status-badge--primary',
  warn: 'status-badge--warn',
  danger: 'status-badge--danger',
  info: 'status-badge--info',
  muted: 'status-badge--muted',
};

@Component({
  selector: 'app-status-badge',
  standalone: true,
  templateUrl: './status-badge.component.html',
  styleUrl: './status-badge.component.css',
})
export class StatusBadgeComponent {
  readonly status = input.required<string>();
  readonly label = input<string | null>(null);

  protected readonly toneClasses = computed(() => {
    const normalized = this.status().trim().toUpperCase();
    const tone = STATUS_TONE_MAP[normalized] ?? 'muted';
    return TONE_CLASS_MAP[tone];
  });

  protected readonly displayText = computed(() => {
    const customLabel = this.label();
    if (customLabel && customLabel.trim().length > 0) {
      return customLabel;
    }
    return this.status().trim().replace(/_/g, ' ');
  });
}
