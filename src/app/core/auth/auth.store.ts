import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../config/environment';
import {
  ALL_ROLE_CODES,
  AuthUser,
  JwtClaimsPayload,
  LoginRequest,
  LoginResponse,
  ROLE_METADATA,
  RoleCode,
} from '../models/auth.models';

export const FINLOGIX_JWT_STORAGE_KEY = 'finlogix_jwt';

const ROLE_CODE_SET = new Set<string>(ALL_ROLE_CODES);

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(this.readStoredToken());
  private readonly _user = signal<AuthUser | null>(null);
  private readonly _initialized = signal<boolean>(false);

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly initialized = this._initialized.asReadonly();

  readonly roles = computed<readonly RoleCode[]>(() => {
    const profile = this._user();
    if (profile) {
      return profile.roleCodes;
    }
    return this.extractRolesFromToken(this._token());
  });

  readonly isAuthenticated = computed<boolean>(() => {
    const token = this._token();
    return Boolean(token && !this.isTokenExpired(token));
  });

  readonly isOwner = computed<boolean>(() => this.roles().includes('ROLE_SHOP_OWNER'));

  readonly currentUserId = computed<string | null>(() => {
    const profile = this._user();
    if (profile) {
      return profile.userId;
    }
    return this.extractSubjectFromToken(this._token());
  });

  readonly roleDisplayNames = computed<readonly string[]>(() => {
    const profile = this._user();
    if (profile && profile.roleDisplayNames.length > 0) {
      return profile.roleDisplayNames;
    }
    return this.roles().map((code) => ROLE_METADATA[code].displayName);
  });

  hasRole(role: RoleCode): boolean {
    return this.roles().includes(role);
  }

  hasAnyRole(allowedRoles: readonly RoleCode[]): boolean {
    if (allowedRoles.length === 0) {
      return true;
    }
    const assigned = this.roles();
    return allowedRoles.some((role) => assigned.includes(role));
  }

  login(credentials: LoginRequest): Observable<AuthUser> {
    return this.http
      .post<LoginResponse>(`${environment.apiBaseUrl}/auth/login`, credentials)
      .pipe(
        tap((response) => {
          this.persistToken(response.accessToken);
          this._token.set(response.accessToken);
          this._user.set(response.user);
          this._initialized.set(true);
        }),
        map((response) => response.user),
      );
  }

  restoreSession(): Observable<AuthUser | null> {
    const token = this.readStoredToken();
    if (!token || this.isTokenExpired(token)) {
      this.clearSession();
      this._initialized.set(true);
      return of(null);
    }

    this._token.set(token);

    return this.http.get<AuthUser>(`${environment.apiBaseUrl}/auth/me`).pipe(
      tap((user) => {
        this._user.set(user);
        this._initialized.set(true);
      }),
      catchError(() => {
        this.clearSession();
        this._initialized.set(true);
        return of(null);
      }),
    );
  }

  logout(redirect = true): void {
    this.clearSession();
    if (redirect) {
      void this.router.navigate(['/login']);
    }
  }

  clearSession(): void {
    this.removeStoredToken();
    this._token.set(null);
    this._user.set(null);
  }

  decodeClaims(token: string | null): JwtClaimsPayload | null {
    if (!token) {
      return null;
    }
    const parts = token.trim().split('.');
    if (parts.length !== 3 || !parts[1]) {
      return null;
    }
    try {
      const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      const json = new TextDecoder().decode(bytes);
      const parsed: unknown = JSON.parse(json);
      if (parsed && typeof parsed === 'object') {
        return parsed as JwtClaimsPayload;
      }
      return null;
    } catch {
      return null;
    }
  }

  isTokenExpired(token: string | null): boolean {
    const claims = this.decodeClaims(token);
    if (!claims || typeof claims.exp !== 'number') {
      return true;
    }
    return claims.exp * 1000 <= Date.now();
  }

  private extractSubjectFromToken(token: string | null): string | null {
    const claims = this.decodeClaims(token);
    if (!claims || typeof claims.sub !== 'string' || claims.sub.trim().length === 0) {
      return null;
    }
    return claims.sub.trim();
  }

  private extractRolesFromToken(token: string | null): readonly RoleCode[] {
    const claims = this.decodeClaims(token);
    if (!claims || !Array.isArray(claims.roles)) {
      return [];
    }
    const validRoles: RoleCode[] = [];
    for (const item of claims.roles) {
      if (typeof item === 'string' && ROLE_CODE_SET.has(item)) {
        validRoles.push(item as RoleCode);
      }
    }
    return validRoles;
  }

  private readStoredToken(): string | null {
    try {
      if (typeof localStorage === 'undefined') {
        return null;
      }
      const raw = localStorage.getItem(FINLOGIX_JWT_STORAGE_KEY);
      return raw && raw.trim().length > 0 ? raw.trim() : null;
    } catch {
      return null;
    }
  }

  private persistToken(token: string): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(FINLOGIX_JWT_STORAGE_KEY, token);
      }
    } catch {
      // Ignore storage failures in restricted browser modes.
    }
  }

  private removeStoredToken(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(FINLOGIX_JWT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage failures in restricted browser modes.
    }
  }
}
