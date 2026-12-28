export type RoleCode =
  | 'ROLE_SHOP_OWNER'
  | 'ROLE_ACCOUNTANT'
  | 'ROLE_STOREKEEPER'
  | 'ROLE_PROCUREMENT_CLERK'
  | 'ROLE_SALES_OFFICER';

export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'REVOKED';

export interface RoleMetadata {
  readonly code: RoleCode;
  readonly displayName: string;
  readonly authorityLevel: number;
  readonly levelLabel: string;
}

export const ROLE_METADATA: Readonly<Record<RoleCode, RoleMetadata>> = {
  ROLE_SHOP_OWNER: {
    code: 'ROLE_SHOP_OWNER',
    displayName: 'Shop Owner',
    authorityLevel: 1,
    levelLabel: 'L1',
  },
  ROLE_ACCOUNTANT: {
    code: 'ROLE_ACCOUNTANT',
    displayName: 'Accountant',
    authorityLevel: 2,
    levelLabel: 'L2',
  },
  ROLE_STOREKEEPER: {
    code: 'ROLE_STOREKEEPER',
    displayName: 'Storekeeper',
    authorityLevel: 3,
    levelLabel: 'L3',
  },
  ROLE_PROCUREMENT_CLERK: {
    code: 'ROLE_PROCUREMENT_CLERK',
    displayName: 'Procurement Clerk',
    authorityLevel: 3,
    levelLabel: 'L3',
  },
  ROLE_SALES_OFFICER: {
    code: 'ROLE_SALES_OFFICER',
    displayName: 'Sales Officer',
    authorityLevel: 3,
    levelLabel: 'L3',
  },
};

export const ALL_ROLE_CODES: readonly RoleCode[] = [
  'ROLE_SHOP_OWNER',
  'ROLE_ACCOUNTANT',
  'ROLE_STOREKEEPER',
  'ROLE_PROCUREMENT_CLERK',
  'ROLE_SALES_OFFICER',
];

/**
 * Matches {@code UserResponse} from {@code auth-policy-service}.
 */
export interface AuthUser {
  readonly userId: string;
  readonly fullName: string;
  readonly email: string;
  readonly phone: string | null;
  readonly status: UserStatus;
  readonly createdBy: string | null;
  readonly createdAt: string;
  readonly roleCodes: readonly RoleCode[];
  readonly roleDisplayNames: readonly string[];
  readonly authorityLevel: number | null;
}

/**
 * Matches {@code LoginRequest} from {@code auth-policy-service}.
 */
export interface LoginRequest {
  readonly email: string;
  readonly password: string;
}

/**
 * Matches {@code LoginResponse} from {@code auth-policy-service}.
 */
export interface LoginResponse {
  readonly accessToken: string;
  readonly tokenType: string;
  readonly expiresInMs: number;
  readonly user: AuthUser;
}

/**
 * Matches {@code ApiErrorResponse} from all backend microservices and {@code GatewayApiErrorResponse}.
 */
export interface ApiErrorResponse {
  readonly timestamp: string;
  readonly status: number;
  readonly errorCode: string;
  readonly message: string;
  readonly path: string;
  readonly fieldErrors?: Readonly<Record<string, string>>;
}

export interface JwtClaimsPayload {
  readonly sub?: string;
  readonly email?: string;
  readonly roles?: unknown;
  readonly iat?: number;
  readonly exp?: number;
}
