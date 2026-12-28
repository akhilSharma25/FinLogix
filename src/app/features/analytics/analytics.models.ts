import { GoodsReceiptIssueTag, PurchaseOrderStatus, ReliabilityStatus } from '../procurement/procurement.models';
import { CustomerStatus, CustomerType, SalesOrderStatus } from '../sales/sales.models';

/**
 * Matches {@code CategoryValuationDto} from {@code analytics-service}.
 */
export interface CategoryValuationDto {
  readonly sportCategory: string;
  readonly productCount: number;
  readonly totalUnits: number;
  readonly landedValue: number;
  readonly catalogValue: number;
  readonly embeddedProfit: number;
  readonly categoryMarginPct: number;
}

/**
 * Matches {@code VendorSpendDto} from {@code analytics-service}.
 */
export interface VendorSpendDto {
  readonly vendorId: string;
  readonly legalName: string;
  readonly active: boolean;
  readonly poCount: number;
  readonly committedSpend: number;
  readonly spendSharePct: number;
  readonly deliveredOrders: number;
  readonly onTimeRatePct: number;
  readonly defectRatePct: number;
  readonly totalDamageLossInr: number;
  readonly reliabilityStatus: ReliabilityStatus;
}

/**
 * Matches {@code CustomerCreditAuditDto} from {@code analytics-service}.
 */
export interface CustomerCreditAuditDto {
  readonly customerId: string;
  readonly companyName: string;
  readonly customerType: CustomerType;
  readonly status: CustomerStatus;
  readonly creditLimit: number;
  readonly openExposure: number;
  readonly remainingHeadroom: number;
  readonly utilizationPct: number;
  readonly cumulativeDiscountGranted: number;
  readonly openOrderCount: number;
}

/**
 * Matches {@code SkuUnitEconomicsDto} from {@code analytics-service}.
 */
export interface SkuUnitEconomicsDto {
  readonly productId: string;
  readonly skuCode: string;
  readonly productName: string;
  readonly sportCategory: string;
  readonly availableQty: number;
  readonly reorderPoint: number;
  readonly landedCost: number;
  readonly sellingPrice: number;
  readonly unitMarginPct: number;
  readonly lockedCapital: number;
  readonly catalogValue: number;
  readonly lowStock: boolean;
  readonly active: boolean;
}

/**
 * Matches {@code AnalyticsSummaryDto} from {@code analytics-service}.
 */
export interface AnalyticsSummaryDto {
  readonly totalLandedValue: number;
  readonly totalCatalogValue: number;
  readonly embeddedProfit: number;
  readonly portfolioMarginPct: number;
  readonly discountLeakage: number;
  readonly totalCommittedVendorSpend: number;
  readonly totalDamageLossInr: number;
  readonly totalOpenB2bExposure: number;
  readonly activeProductCount: number;
  readonly lowStockProductCount: number;
  readonly openAlertsCount: number;
  readonly pendingApprovalsCount: number;
  readonly categoryValuations: readonly CategoryValuationDto[];
  readonly vendorSpendBreakdown: readonly VendorSpendDto[];
  readonly customerCreditAudits: readonly CustomerCreditAuditDto[];
  readonly skuUnitEconomics: readonly SkuUnitEconomicsDto[];
}

/**
 * Matches {@code SkuTraceabilityDto.PurchaseTraceEntry}.
 */
export interface PurchaseTraceEntry {
  readonly poId: string;
  readonly poNumber: string;
  readonly status: PurchaseOrderStatus;
  readonly vendorId: string;
  readonly vendorName: string;
  readonly orderedQty: number;
  readonly unitPrice: number;
  readonly baselinePrice: number;
  readonly lineTotal: number;
  readonly createdAt: string;
}

/**
 * Matches {@code SkuTraceabilityDto.GoodsReceiptTraceEntry}.
 */
export interface GoodsReceiptTraceEntry {
  readonly receiptId: string;
  readonly receiptRefNumber: string;
  readonly poId: string;
  readonly poNumber: string;
  readonly vendorName: string;
  readonly actualReceivedDate: string;
  readonly delayDays: number;
  readonly receivedQty: number;
  readonly damagedQty: number;
  readonly usableQty: number;
  readonly issueTag: GoodsReceiptIssueTag;
  readonly createdAt: string;
}

/**
 * Matches {@code SkuTraceabilityDto.SalesTraceEntry}.
 */
export interface SalesTraceEntry {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly status: SalesOrderStatus;
  readonly customerId: string;
  readonly customerName: string;
  readonly quantity: number;
  readonly unitSellingPrice: number;
  readonly unitCostSnapshot: number | null;
  readonly lineTotal: number;
  readonly createdAt: string;
}

/**
 * Matches {@code SkuTraceabilityDto} from {@code analytics-service}.
 */
export interface SkuTraceabilityDto {
  readonly productId: string;
  readonly skuCode: string;
  readonly productName: string;
  readonly brand: string;
  readonly sportCategory: string;
  readonly sizeSpec: string | null;
  readonly unitOfMeasure: string;
  readonly availableQty: number;
  readonly safetyBuffer: number;
  readonly reorderPoint: number;
  readonly landedCost: number;
  readonly sellingPrice: number;
  readonly unitMarginPct: number;
  readonly lockedCapital: number;
  readonly lowStock: boolean;
  readonly active: boolean;
  readonly purchaseHistory: readonly PurchaseTraceEntry[];
  readonly goodsReceiptHistory: readonly GoodsReceiptTraceEntry[];
  readonly salesHistory: readonly SalesTraceEntry[];
}
