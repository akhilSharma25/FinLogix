import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../core/config/environment';
import { AuthUser, UserStatus } from '../../core/models/auth.models';
import {
  CreateUserRequest,
  RoleResponse,
  ShopPolicyResponse,
  UpdateShopPolicyRequest,
  UpdateUserRequest,
  UpdateUserStatusRequest,
} from './access-policy.models';

@Injectable({ providedIn: 'root' })
export class AccessPolicyApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  getUsers(): Observable<AuthUser[]> {
    return this.http.get<AuthUser[]>(`${this.baseUrl}/users`);
  }

  getUserById(userId: string): Observable<AuthUser> {
    return this.http.get<AuthUser>(`${this.baseUrl}/users/${userId}`);
  }

  getRoles(): Observable<RoleResponse[]> {
    return this.http.get<RoleResponse[]>(`${this.baseUrl}/roles`);
  }

  createUser(payload: CreateUserRequest): Observable<AuthUser> {
    return this.http.post<AuthUser>(`${this.baseUrl}/users`, payload);
  }

  updateUser(userId: string, payload: UpdateUserRequest): Observable<AuthUser> {
    return this.http.put<AuthUser>(`${this.baseUrl}/users/${userId}`, payload);
  }

  updateUserStatus(userId: string, status: UserStatus): Observable<AuthUser> {
    const body: UpdateUserStatusRequest = { status };
    return this.http.patch<AuthUser>(`${this.baseUrl}/users/${userId}/status`, body);
  }

  getPolicy(): Observable<ShopPolicyResponse> {
    return this.http.get<ShopPolicyResponse>(`${this.baseUrl}/policy`);
  }

  updatePolicy(payload: UpdateShopPolicyRequest): Observable<ShopPolicyResponse> {
    return this.http.put<ShopPolicyResponse>(`${this.baseUrl}/policy`, payload);
  }
}
