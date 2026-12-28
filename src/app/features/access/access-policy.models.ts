import { RoleCode, UserStatus } from '../../core/models/auth.models';

/**
 * Matches {@code RoleResponse} from {@code auth-policy-service}.
 */
export interface RoleResponse {
  readonly roleId: string;
  readonly roleCode: RoleCode;
  readonly displayName: string;
  readonly authorityLevel: number;
}

/**
 * Matches {@code CreateUserRequest} from {@code auth-policy-service}.
 */
export interface CreateUserRequest {
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly rawPassword: string;
  readonly roleCodes: readonly RoleCode[];
}

/**
 * Matches {@code UpdateUserRequest} from {@code auth-policy-service}.
 */
export interface UpdateUserRequest {
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly rawPassword: string | null;
  readonly status: UserStatus;
  readonly roleCodes: readonly RoleCode[];
}

/**
 * Matches {@code UpdateUserStatusRequest} from {@code auth-policy-service}.
 */
export interface UpdateUserStatusRequest {
  readonly status: UserStatus;
}

/**
 * Matches {@code ShopPolicyResponse} from {@code auth-policy-service}.
 */
export interface ShopPolicyResponse {
  readonly policyId: string;
  readonly shopName: string;
  readonly shopGstin: string;
  readonly shopAddress: string | null;
  readonly currency: string;
  readonly poApprovalLimit: number;
  readonly maxDiscountPct: number;
  readonly priceSpikeAlertPct: number;
  readonly minAcceptableMarginPct: number;
  readonly maxVendorDefectPct: number;
  readonly minVendorOntimePct: number;
  readonly updatedBy: string | null;
  readonly updatedAt: string;
}

/**
 * Matches {@code UpdateShopPolicyRequest} from {@code auth-policy-service}.
 */
export interface UpdateShopPolicyRequest {
  readonly shopName: string;
  readonly shopGstin: string;
  readonly shopAddress: string | null;
  readonly currency: string;
  readonly poApprovalLimit: number;
  readonly maxDiscountPct: number;
  readonly priceSpikeAlertPct: number;
  readonly minAcceptableMarginPct: number;
  readonly maxVendorDefectPct: number;
  readonly minVendorOntimePct: number;
}
