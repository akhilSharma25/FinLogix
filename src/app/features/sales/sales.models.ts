export type CustomerType = 'B2B' | 'WALK_IN';

export type CustomerStatus = 'ACTIVE' | 'HOLD' | 'INACTIVE';

export type DeliveryMode = 'SHOP_PICKUP' | 'LOCAL_DELIVERY';

export type SalesOrderStatus =
  | 'PENDING_APPROVAL'
  | 'AUTO_APPROVED'
  | 'APPROVED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

/**
 * Matches {@code CustomerResponse} from {@code sales-service}.
 */
export interface CustomerResponse {
  readonly customerId: string;
  readonly customerType: CustomerType;
  readonly companyName: string;
  readonly contactPerson: string | null;
  readonly phone: string | null;
  readonly city: string | null;
  readonly gstin: string | null;
  readonly creditLimit: number;
  readonly status: CustomerStatus;
  readonly deleted: boolean;
  readonly deletedAt: string | null;
  readonly deletedBy: string | null;
  readonly createdAt: string;
}

/**
 * Matches {@code CreateCustomerRequest} from {@code sales-service}.
 */
export interface CreateCustomerRequest {
  readonly customerType: CustomerType;
  readonly companyName: string;
  readonly contactPerson: string | null;
  readonly phone: string | null;
  readonly city: string | null;
  readonly gstin: string | null;
  readonly creditLimit: number | null;
}

/**
 * Matches {@code UpdateCustomerRequest} from {@code sales-service}.
 */
export interface UpdateCustomerRequest {
  readonly customerType: CustomerType;
  readonly companyName: string;
  readonly contactPerson: string | null;
  readonly phone: string | null;
  readonly city: string | null;
  readonly gstin: string | null;
  readonly creditLimit: number | null;
  readonly status: CustomerStatus;
}

/**
 * Matches {@code UpdateCustomerCreditLimitRequest} from {@code sales-service}.
 */
export interface UpdateCustomerCreditLimitRequest {
  readonly creditLimit: number;
}

/**
 * Matches {@code SalesOrderItemResponse} from {@code sales-service}.
 */
export interface SalesOrderItemResponse {
  readonly orderItemId: string;
  readonly productId: string;
  readonly quantity: number;
  readonly unitSellingPrice: number;
  readonly unitCostSnapshot: number | null;
  readonly lineTotal: number;
}

/**
 * Matches {@code SalesOrderResponse} from {@code sales-service}.
 */
export interface SalesOrderResponse {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly customerId: string;
  readonly createdBy: string;
  readonly approvedBy: string | null;
  readonly materialSubtotal: number;
  readonly discountPct: number;
  readonly discountAmount: number;
  readonly deliveryMode: DeliveryMode;
  readonly deliveryCharge: number;
  readonly netPayable: number;
  readonly status: SalesOrderStatus;
  readonly createdAt: string;
  readonly items: readonly SalesOrderItemResponse[];
}

/**
 * Matches {@code CreateSalesOrderItemRequest} from {@code sales-service}.
 */
export interface CreateSalesOrderItemRequest {
  readonly productId: string;
  readonly quantity: number;
  readonly unitSellingPrice: number | null;
}

/**
 * Matches {@code CreateSalesOrderRequest} from {@code sales-service}.
 */
export interface CreateSalesOrderRequest {
  readonly orderNumber?: string | null;
  readonly customerId: string;
  readonly discountPct: number | null;
  readonly deliveryMode: DeliveryMode | null;
  readonly deliveryCharge: number | null;
  readonly items: readonly CreateSalesOrderItemRequest[];
}
