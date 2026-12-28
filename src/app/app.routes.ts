import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { roleGuard } from './core/auth/role.guard';
import { ALL_ROLE_CODES, RoleCode } from './core/models/auth.models';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
    data: { title: 'Sign In' },
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        canActivate: [roleGuard],
        data: {
          title: 'Dashboard',
          roles: ALL_ROLE_CODES,
        },
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'profile',
        canActivate: [roleGuard],
        data: {
          title: 'My Profile',
          roles: ALL_ROLE_CODES,
        },
        loadComponent: () =>
          import('./features/profile/profile-page.component').then((m) => m.ProfilePageComponent),
      },
      {
        path: 'policy',
        canActivate: [roleGuard],
        data: {
          title: 'Shop Policy & Guardrails',
          roles: ALL_ROLE_CODES,
        },
        loadComponent: () =>
          import('./features/policy/policy-page.component').then((m) => m.PolicyPageComponent),
      },
      {
        path: 'access',
        canActivate: [roleGuard],
        data: {
          title: 'Access Control',
          roles: ['ROLE_SHOP_OWNER'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/access/access.component').then((m) => m.AccessComponent),
      },
      {
        path: 'inventory',
        canActivate: [roleGuard],
        data: {
          title: 'Inventory',
          view: 'hub',
          roles: [
            'ROLE_SHOP_OWNER',
            'ROLE_STOREKEEPER',
            'ROLE_PROCUREMENT_CLERK',
            'ROLE_SALES_OFFICER',
          ] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/inventory/inventory.component').then((m) => m.InventoryComponent),
      },
      {
        path: 'inventory/ledger',
        canActivate: [roleGuard],
        data: {
          title: 'Shop Stock Ledger',
          view: 'ledger',
          roles: [
            'ROLE_SHOP_OWNER',
            'ROLE_STOREKEEPER',
            'ROLE_PROCUREMENT_CLERK',
            'ROLE_SALES_OFFICER',
          ] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/inventory/inventory.component').then((m) => m.InventoryComponent),
      },
      {
        path: 'inventory/shortfalls',
        canActivate: [roleGuard],
        data: {
          title: 'Stock Shortfalls',
          view: 'shortfalls',
          roles: [
            'ROLE_SHOP_OWNER',
            'ROLE_STOREKEEPER',
            'ROLE_PROCUREMENT_CLERK',
          ] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/inventory/inventory.component').then((m) => m.InventoryComponent),
      },
      {
        path: 'procurement',
        canActivate: [roleGuard],
        data: {
          title: 'Procurement',
          view: 'hub',
          roles: [
            'ROLE_SHOP_OWNER',
            'ROLE_PROCUREMENT_CLERK',
            'ROLE_STOREKEEPER',
          ] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/procurement/procurement-page.component').then(
            (m) => m.ProcurementPageComponent,
          ),
      },
      {
        path: 'procurement/quotes',
        canActivate: [roleGuard],
        data: {
          title: 'Vendor Quotes & Directory',
          view: 'quotes',
          roles: [
            'ROLE_SHOP_OWNER',
            'ROLE_PROCUREMENT_CLERK',
            'ROLE_STOREKEEPER',
          ] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/procurement/procurement-page.component').then(
            (m) => m.ProcurementPageComponent,
          ),
      },
      {
        path: 'procurement/orders',
        canActivate: [roleGuard],
        data: {
          title: 'Purchase Orders & GRN',
          view: 'orders',
          roles: [
            'ROLE_SHOP_OWNER',
            'ROLE_PROCUREMENT_CLERK',
            'ROLE_STOREKEEPER',
          ] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/procurement/procurement-page.component').then(
            (m) => m.ProcurementPageComponent,
          ),
      },
      {
        path: 'sales',
        canActivate: [roleGuard],
        data: {
          title: 'Sales',
          view: 'hub',
          roles: ['ROLE_SHOP_OWNER', 'ROLE_SALES_OFFICER'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/sales/sales-page.component').then((m) => m.SalesPageComponent),
      },
      {
        path: 'sales/orders',
        canActivate: [roleGuard],
        data: {
          title: 'Sales Orders & Customers',
          view: 'orders',
          roles: ['ROLE_SHOP_OWNER', 'ROLE_SALES_OFFICER'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/sales/sales-page.component').then((m) => m.SalesPageComponent),
      },
      {
        path: 'sales/stock',
        canActivate: [roleGuard],
        data: {
          title: 'Godown Stock Availability',
          view: 'stock',
          roles: ['ROLE_SHOP_OWNER', 'ROLE_SALES_OFFICER'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/sales/sales-page.component').then((m) => m.SalesPageComponent),
      },
      {
        path: 'sales/new',
        pathMatch: 'full',
        redirectTo: 'sales/new/customer',
      },
      {
        path: 'sales/new/customer',
        canActivate: [roleGuard],
        data: {
          title: 'New Sale — Select Customer',
          step: 1,
          roles: ['ROLE_SHOP_OWNER', 'ROLE_SALES_OFFICER'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/sales/sales-wizard.component').then((m) => m.SalesWizardComponent),
      },
      {
        path: 'sales/new/items',
        canActivate: [roleGuard],
        data: {
          title: 'New Sale — Select Items',
          step: 2,
          roles: ['ROLE_SHOP_OWNER', 'ROLE_SALES_OFFICER'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/sales/sales-wizard.component').then((m) => m.SalesWizardComponent),
      },
      {
        path: 'sales/new/quotation',
        canActivate: [roleGuard],
        data: {
          title: 'New Sale — Quotation Review',
          step: 3,
          roles: ['ROLE_SHOP_OWNER', 'ROLE_SALES_OFFICER'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/sales/sales-wizard.component').then((m) => m.SalesWizardComponent),
      },
      {
        path: 'approvals',
        canActivate: [roleGuard],
        data: {
          title: 'Approvals',
          roles: ['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/approvals/approvals-page.component').then(
            (m) => m.ApprovalsPageComponent,
          ),
      },
      {
        path: 'finance',
        canActivate: [roleGuard],
        data: {
          title: 'Finance & Accounting',
          roles: ['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/finance/finance-page.component').then((m) => m.FinancePageComponent),
      },
      {
        path: 'analytics',
        canActivate: [roleGuard],
        data: {
          title: 'Analytics',
          roles: ['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT'] satisfies readonly RoleCode[],
        },
        loadComponent: () =>
          import('./features/analytics/analytics-page.component').then(
            (m) => m.AnalyticsPageComponent,
          ),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
