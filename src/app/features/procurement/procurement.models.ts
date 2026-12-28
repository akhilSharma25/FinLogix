export type ReliabilityStatus = 'NEW_VENDOR' | 'RELIABLE' | 'HIGH_RISK';

export type PurchaseOrderStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'RECEIVED'
  | 'CANCELLED'
  | 'REJECTED';

export type GoodsReceiptIssueTag =
  | 'NONE'
  | 'BROKEN_IN_TRANSIT'
  | 'DEFECTIVE'
  | 'SHORT_SUPPLY'
  | 'WRONG_SPEC';

export const GOODS_RECEIPT_ISSUE_TAGS: readonly GoodsReceiptIssueTag[] = [
  'NONE',
  'BROKEN_IN_TRANSIT',
  'DEFECTIVE',
  'SHORT_SUPPLY',
  'WRONG_SPEC',
];

/**
 * Matches {@code VendorReliabilityDto} from {@code procurement-service}.
 */
export interface VendorReliabilityDto {
  readonly vendorId: string;
  readonly legalName: string;
  readonly deliveredOrders: number;
  readonly avgLateDays: number;
  readonly onTimeRatePct: number;
  readonly defectRatePct: number;
  readonly totalDamageLossInr: number;
  readonly reliabilityStatus: ReliabilityStatus;
}

/**
 * Matches {@code VendorResponse} from {@code procurement-service}.
 */
export interface VendorResponse {
  readonly vendorId: string;
  readonly legalName: string;
  readonly gstin: string;
  readonly contactPerson: string | null;
  readonly phone: string;
  readonly email: string | null;
  readonly paymentTerms: string;
  readonly active: boolean;
  readonly deleted: boolean;
  readonly deletedAt: string | null;
  readonly deletedBy: string | null;
  readonly createdAt: string;
  readonly reliability: VendorReliabilityDto | null;
}

/**
 * Matches {@code CreateVendorRequest} & {@code UpdateVendorRequest}.
 */
export interface SaveVendorRequest {
  readonly legalName: string;
  readonly gstin: string;
  readonly contactPerson: string | null;
  readonly phone: string;
  readonly email: string | null;
  readonly paymentTerms: string | null;
}

/**
 * Matches {@code VendorProductQuoteResponse}.
 */
export interface VendorProductQuoteResponse {
  readonly quoteId: string;
  readonly vendorId: string;
  readonly productId: string;
  readonly quotedUnitPrice: number;
  readonly leadTimeDays: number;
  readonly updatedAt: string;
}

/**
 * Matches {@code UpsertVendorQuoteRequest}.
 */
export interface UpsertVendorQuoteRequest {
  readonly productId: string;
  readonly quotedUnitPrice: number;
  readonly leadTimeDays: number;
}

/**
 * Matches {@code VendorComparisonOptionDto}.
 */
export interface VendorComparisonOptionDto {
  readonly productId: string;
  readonly skuCode: string;
  readonly productName: string;
  readonly vendorId: string;
  readonly legalName: string;
  readonly quotedUnitPrice: number;
  readonly leadTimeDays: number;
  readonly onTimeRatePct: number;
  readonly defectRatePct: number;
  readonly avgLateDays: number;
  readonly reliabilityStatus: ReliabilityStatus;
  readonly effectiveUnitCost: number | null;
  readonly recommended: boolean;
  readonly requiresOwnerApproval: boolean;
}

/**
 * Matches {@code ShortfallItemDto}.
 */
export interface ShortfallItemDto {
  readonly productId: string;
  readonly skuCode: string;
  readonly productName: string;
  readonly sportCategory: string;
  readonly availableQty: number;
  readonly safetyBuffer: number;
  readonly reorderPoint: number;
  readonly deficitQty: number;
  readonly landedCost: number;
  readonly vendorOptions: readonly VendorComparisonOptionDto[];
}

/**
 * Matches {@code PurchaseOrderItemResponse}.
 */
export interface PurchaseOrderItemResponse {
  readonly poItemId: string;
  readonly productId: string;
  readonly orderedQty: number;
  readonly unitPrice: number;
  readonly baselinePrice: number;
  readonly lineTotal: number;
}

/**
 * Matches {@code PurchaseOrderResponse}.
 */
export interface PurchaseOrderResponse {
  readonly poId: string;
  readonly poNumber: string;
  readonly vendorId: string;
  readonly createdBy: string;
  readonly approvedBy: string | null;
  readonly status: PurchaseOrderStatus;
  readonly totalAmount: number;
  readonly expectedDeliveryDate: string;
  readonly riskyVendorOrder: boolean;
  readonly cancelReason: string | null;
  readonly createdAt: string;
  readonly items: readonly PurchaseOrderItemResponse[];
}

/**
 * Matches {@code CreatePurchaseOrderItemRequest}.
 */
export interface CreatePurchaseOrderItemRequest {
  readonly productId: string;
  readonly orderedQty: number;
  readonly unitPrice: number;
  readonly baselinePrice: number | null;
}

/**
 * Matches {@code CreatePurchaseOrderRequest}.
 */
export interface CreatePurchaseOrderRequest {
  readonly poNumber?: string | null;
  readonly vendorId: string;
  readonly expectedDeliveryDate: string;
  readonly items: readonly CreatePurchaseOrderItemRequest[];
}

/**
 * Matches {@code CancelPurchaseOrderRequest}.
 */
export interface CancelPurchaseOrderRequest {
  readonly cancelReason: string;
}

/**
 * Matches {@code ReceivePurchaseOrderItemRequest}.
 */
export interface ReceivePurchaseOrderItemRequest {
  readonly poItemId: string;
  readonly receivedQty: number;
  readonly damagedQty: number;
  readonly issueTag: GoodsReceiptIssueTag;
}

/**
 * Matches {@code ReceivePurchaseOrderRequest}.
 */
export interface ReceivePurchaseOrderRequest {
  readonly receiptRefNumber: string;
  readonly documentUrl: string;
  readonly actualReceivedDate: string;
  readonly remarks: string | null;
  readonly items: readonly ReceivePurchaseOrderItemRequest[];
}

/**
 * Matches {@code GoodsReceiptItemResponse}.
 */
export interface GoodsReceiptItemResponse {
  readonly receiptItemId: string;
  readonly poItemId: string;
  readonly receivedQty: number;
  readonly damagedQty: number;
  readonly usableQty: number;
  readonly issueTag: GoodsReceiptIssueTag;
}

/**
 * Matches {@code GoodsReceiptResponse}.
 */
export interface GoodsReceiptResponse {
  readonly receiptId: string;
  readonly poId: string;
  readonly receivedBy: string;
  readonly receiptRefNumber: string;
  readonly documentUrl: string;
  readonly actualReceivedDate: string;
  readonly delayDays: number;
  readonly remarks: string | null;
  readonly createdAt: string;
  readonly items: readonly GoodsReceiptItemResponse[];
}

/**
 * Used to prefill the Create PO modal from Vendor Comparison ("Draft PO").
 */
export interface DraftPurchaseOrderPrefill {
  readonly vendorId: string;
  readonly productId: string;
  readonly quotedUnitPrice: number;
  readonly orderedQty: number;
  readonly leadTimeDays: number;
}
