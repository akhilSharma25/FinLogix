import type { PagedResponse } from '../../core/models/pagination.models';

export type { PagedResponse };

export type ApprovalEntityType = 'PURCHASE_ORDER' | 'SALES_ORDER';

export type ApprovalStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'CALLBACK_FAILED';

export type ApprovalTriggerReason =
  | 'PO_LIMIT_EXCEEDED'
  | 'PRICE_SPIKE'
  | 'RISKY_VENDOR'
  | 'DISCOUNT_CAP_EXCEEDED';

export type AlertStatus = 'OPEN' | 'RESOLVED' | 'ACKNOWLEDGED';

export type AlertType =
  | 'PRICE_SPIKE_ALERT'
  | 'LOW_STOCK_ALERT'
  | 'VENDOR_QUALITY_ALERT'
  | 'MARGIN_EROSION_ALERT';

/**
 * Matches {@code ApprovalRequestResponse} from {@code governance-service}.
 */
export interface ApprovalRequestResponse {
  readonly approvalId: string;
  readonly entityType: ApprovalEntityType;
  readonly entityId: string;
  readonly displayRef: string;
  readonly triggerReason: ApprovalTriggerReason;
  readonly thresholdText: string | null;
  readonly amountValue: number;
  readonly requestedBy: string;
  readonly requestedByName?: string | null;
  readonly reviewedBy: string | null;
  readonly reviewedByName?: string | null;
  readonly status: ApprovalStatus;
  readonly remarks: string | null;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
  readonly cancelledBy: string | null;
  readonly cancelledAt: string | null;
  readonly cancellationReason: string | null;
}

/**
 * Matches {@code ApprovalDecisionRequest} from {@code governance-service}.
 */
export interface ApprovalDecisionRequest {
  readonly decision: 'APPROVED' | 'REJECTED';
  readonly remarks: string | null;
}

/**
 * Matches {@code FinancialAlertResponse} from {@code governance-service}.
 */
export interface FinancialAlertResponse {
  readonly alertId: string;
  readonly alertType: AlertType;
  readonly productId: string | null;
  readonly vendorId: string | null;
  readonly referenceId: string | null;
  readonly title: string;
  readonly message: string;
  readonly oldValue: number | null;
  readonly newValue: number | null;
  readonly status: AlertStatus;
  readonly deduplicateOpenByProduct: boolean;
  readonly acknowledgedBy: string | null;
  readonly acknowledgedAt: string | null;
  readonly resolvedBy: string | null;
  readonly resolvedAt: string | null;
  readonly createdAt: string;
}

/**
 * Matches {@code RepriceProductRequest} from {@code governance-service}.
 */
export interface RepriceProductRequest {
  readonly newSellingPrice: number;
}

/**
 * Matches {@code RepriceProductResponse} from {@code governance-service}.
 */
export interface RepriceProductResponse {
  readonly productId: string;
  readonly skuCode: string;
  readonly newSellingPrice: number;
  readonly resolvedAlertCount: number;
}

/**
 * Matches {@code SupplyChainShockRequest} from {@code governance-service}.
 */
export interface SupplyChainShockRequest {
  readonly productId: string | null;
  readonly supplierInflationPct: number;
  readonly vendorDefectPct: number;
  readonly currentLandedCost: number | null;
  readonly currentSellingPrice: number | null;
}

/**
 * Matches {@code SupplyChainShockResponse} from {@code governance-service}.
 */
export interface SupplyChainShockResponse {
  readonly productId: string | null;
  readonly skuCode: string;
  readonly currentLandedCost: number;
  readonly currentSellingPrice: number;
  readonly inflatedCost: number;
  readonly effectiveUnitCost: number;
  readonly erodedMarginPct: number;
  readonly recommendedSellingPrice: number;
}
