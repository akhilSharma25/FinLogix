/**
 * Matches {@code ProductResponse} from {@code inventory-service}.
 * Note: {@code landedCost} and {@code unitMarginPct} are {@code null} when masked for Sales Officers.
 */
export interface ProductResponse {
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
  readonly landedCost: number | null;
  readonly sellingPrice: number;
  readonly unitMarginPct: number | null;
  readonly lowStock: boolean;
  readonly version: number;
  readonly active: boolean;
  readonly updatedAt: string;
}

/**
 * Matches {@code CreateProductRequest} from {@code inventory-service}.
 */
export interface CreateProductRequest {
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
}

/**
 * Matches {@code UpdateProductRequest} from {@code inventory-service}.
 */
export interface UpdateProductRequest {
  readonly skuCode: string;
  readonly productName: string;
  readonly brand: string;
  readonly sportCategory: string;
  readonly sizeSpec: string | null;
  readonly unitOfMeasure: string;
  readonly safetyBuffer: number;
  readonly reorderPoint: number;
  readonly landedCost: number;
  readonly sellingPrice: number;
  readonly expectedVersion: number | null;
}

/**
 * Matches {@code AdjustStockRequest} from {@code inventory-service}.
 */
export interface AdjustStockRequest {
  readonly delta: number;
}
