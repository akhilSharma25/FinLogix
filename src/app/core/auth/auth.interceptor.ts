import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ToastService } from '../../shared/toast.service';
import { environment } from '../config/environment';
import { ApiErrorResponse } from '../models/auth.models';
import { AuthStore } from './auth.store';

function isApiRequest(url: string): boolean {
  return url.startsWith(environment.apiBaseUrl) || url.includes('/api/v1/');
}

function isLoginEndpoint(url: string): boolean {
  return /\/api\/v1\/auth\/login(?:[/?#]|$)/.test(url);
}

export function normalizeApiError(err: HttpErrorResponse): ApiErrorResponse {
  const payload = err.error;
  if (payload && typeof payload === 'object' && 'errorCode' in payload && 'message' in payload) {
    const candidate = payload as Partial<ApiErrorResponse>;
    return {
      timestamp: candidate.timestamp ?? new Date().toISOString(),
      status: typeof candidate.status === 'number' ? candidate.status : err.status,
      errorCode: candidate.errorCode ?? `HTTP_${err.status || 0}`,
      message: candidate.message ?? (err.message || 'An unexpected error occurred.'),
      path: candidate.path ?? err.url ?? '',
      fieldErrors: candidate.fieldErrors,
    };
  }

  const fallbackMessage =
    typeof payload === 'string' && payload.trim().length > 0
      ? payload
      : err.status === 0
        ? 'Unable to reach FinLogix API Gateway.'
        : err.statusText || err.message || 'An unexpected error occurred.';

  return {
    timestamp: new Date().toISOString(),
    status: err.status,
    errorCode: err.status === 401 ? 'UNAUTHORIZED' : err.status === 403 ? 'FORBIDDEN' : `HTTP_${err.status || 0}`,
    message: fallbackMessage,
    path: err.url ?? '',
  };
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authStore = inject(AuthStore);
  const toastService = inject(ToastService);

  const apiCall = isApiRequest(req.url);
  const loginCall = isLoginEndpoint(req.url);
  const token = authStore.token();

  const outgoingReq =
    apiCall && !loginCall && token
      ? req.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`,
          },
        })
      : req;

  return next(outgoingReq).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        const normalized = normalizeApiError(error);

        if (error.status === 401 && !loginCall) {
          authStore.logout(true);
          toastService.error('Your session has expired. Please sign in again.', 'Session Expired');
        } else if (error.status === 403) {
          toastService.error(
            normalized.message || 'You do not have permission to perform this action.',
            'Access Denied',
          );
        }

        const normalizedError = new HttpErrorResponse({
          error: normalized,
          headers: error.headers,
          status: error.status,
          statusText: error.statusText,
          url: error.url ?? undefined,
        });
        return throwError(() => normalizedError);
      }

      return throwError(() => error);
    }),
  );
};
