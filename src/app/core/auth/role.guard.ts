import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ToastService } from '../../shared/toast.service';
import { RoleCode } from '../models/auth.models';
import { AuthStore } from './auth.store';

export const roleGuard: CanActivateFn = (route) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  const toastService = inject(ToastService);

  if (!authStore.isAuthenticated()) {
    return router.createUrlTree(['/login']);
  }

  const allowedRoles = (route.data?.['roles'] as readonly RoleCode[] | undefined) ?? [];
  if (allowedRoles.length === 0 || authStore.hasAnyRole(allowedRoles)) {
    return true;
  }

  toastService.warning('You do not have permission to access this module.', 'Access Restricted');
  return router.createUrlTree(['/dashboard']);
};
