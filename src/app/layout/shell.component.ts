import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, startWith } from 'rxjs';
import { AuthStore } from '../core/auth/auth.store';
import { ALL_ROLE_CODES, RoleCode } from '../core/models/auth.models';
import { ShopContextStore } from '../core/state/shop-context.store';
import { ToastService } from '../shared/toast.service';

export interface NavItem {
  readonly label: string;
  readonly path: string;
  readonly group: 'overview' | 'operations' | 'governance';
  readonly icon:
    | 'dashboard'
    | 'analytics'
    | 'finance'
    | 'inventory'
    | 'procurement'
    | 'sales'
    | 'approvals'
    | 'access';
  readonly roles: readonly RoleCode[];
}

export const SHELL_NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'Dashboard',
    path: '/dashboard',
    group: 'overview',
    icon: 'dashboard',
    roles: ALL_ROLE_CODES,
  },
  {
    label: 'Analytics',
    path: '/analytics',
    group: 'overview',
    icon: 'analytics',
    roles: ['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT'],
  },
  {
    label: 'Inventory',
    path: '/inventory',
    group: 'operations',
    icon: 'inventory',
    roles: [
      'ROLE_SHOP_OWNER',
      'ROLE_STOREKEEPER',
      'ROLE_PROCUREMENT_CLERK',
      'ROLE_SALES_OFFICER',
    ],
  },
  {
    label: 'Procurement',
    path: '/procurement',
    group: 'operations',
    icon: 'procurement',
    roles: ['ROLE_SHOP_OWNER', 'ROLE_PROCUREMENT_CLERK', 'ROLE_STOREKEEPER'],
  },
  {
    label: 'Sales',
    path: '/sales',
    group: 'operations',
    icon: 'sales',
    roles: ['ROLE_SHOP_OWNER', 'ROLE_SALES_OFFICER'],
  },
  {
    label: 'Finance & Accounting',
    path: '/finance',
    group: 'governance',
    icon: 'finance',
    roles: ['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT'],
  },
  {
    label: 'Approvals',
    path: '/approvals',
    group: 'governance',
    icon: 'approvals',
    roles: ['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT'],
  },
  {
    label: 'Access Control',
    path: '/access',
    group: 'governance',
    icon: 'access',
    roles: ['ROLE_SHOP_OWNER'],
  },
];

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
})
export class ShellComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  protected readonly shopContext = inject(ShopContextStore);
  private readonly router = inject(Router);
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly toastService = inject(ToastService);
  private readonly hostEl = inject(ElementRef<HTMLElement>);

  protected readonly sidebarOpen = signal(false);
  protected readonly notificationsOpen = signal(false);
  protected readonly profileMenuOpen = signal(false);
  protected readonly currentTitle = signal('Workspace');

  protected readonly isGovernanceReviewer = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT']),
  );

  protected readonly totalNotificationCount = computed(() =>
    this.isGovernanceReviewer()
      ? this.shopContext.openAlertCount() + this.shopContext.pendingApprovalCount()
      : 0,
  );

  protected readonly activeUserName = computed(
    () => this.authStore.user()?.fullName ?? this.authStore.user()?.email ?? 'Authenticated Staff',
  );

  protected readonly userInitials = computed(() => {
    const name = this.activeUserName().trim();
    const parts = name.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase() || 'FL';
  });

  protected readonly visibleNavItems = computed(() =>
    SHELL_NAV_ITEMS.filter((item) => this.authStore.hasAnyRole(item.roles)),
  );

  protected readonly navSections = computed(() => {
    const visible = this.visibleNavItems();
    const groups: Array<{ label: string; key: NavItem['group'] }> = [
      { label: 'Overview', key: 'overview' },
      { label: 'Operations', key: 'operations' },
      { label: 'Governance', key: 'governance' },
    ];
    return groups
      .map((g) => ({
        label: g.label,
        items: visible.filter((item) => item.group === g.key),
      }))
      .filter((section) => section.items.length > 0);
  });

  private lastNotifiedAlerts = 0;
  private lastNotifiedApprovals = 0;

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        startWith(null),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.currentTitle.set(this.resolveRouteTitle());
      });

    effect(
      () => {
        if (!this.isGovernanceReviewer()) {
          return;
        }
        const alerts = this.shopContext.openAlertCount();
        const approvals = this.shopContext.pendingApprovalCount();

        if (alerts > this.lastNotifiedAlerts && alerts > 0) {
          this.toastService.error(
            `${alerts} active financial alert(s) require attention.`,
            'Active Alerts',
          );
        }
        this.lastNotifiedAlerts = alerts;

        if (approvals > this.lastNotifiedApprovals && approvals > 0) {
          this.toastService.warning(
            `${approvals} pending approval(s) awaiting review.`,
            'Pending Approvals',
          );
        }
        this.lastNotifiedApprovals = approvals;
      },
      { allowSignalWrites: true },
    );
  }

  ngOnInit(): void {
    this.shopContext.loadContext();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.closeMenus();
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.hostEl.nativeElement.contains(event.target as Node)) {
      this.closeMenus();
    } else if (this.notificationsOpen() || this.profileMenuOpen()) {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('#btn-notifications') && !target?.closest('#btn-profile-menu')) {
        this.closeMenus();
      }
    }
  }

  protected toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }

  protected closeSidebar(): void {
    this.sidebarOpen.set(false);
  }

  protected toggleNotifications(event: MouseEvent): void {
    event.stopPropagation();
    this.profileMenuOpen.set(false);
    this.notificationsOpen.update((open) => {
      const next = !open;
      if (next) {
        this.shopContext.refreshBadges();
      }
      return next;
    });
  }

  protected toggleProfileMenu(event: MouseEvent): void {
    event.stopPropagation();
    this.notificationsOpen.set(false);
    this.profileMenuOpen.update((open) => !open);
  }

  protected closeMenus(): void {
    this.notificationsOpen.set(false);
    this.profileMenuOpen.set(false);
  }

  protected onLogout(): void {
    this.closeMenus();
    this.shopContext.reset();
    this.toastService.info('You have been signed out safely.', 'Signed Out');
    this.authStore.logout(true);
  }

  private resolveRouteTitle(): string {
    let cursor: ActivatedRoute | null = this.activatedRoute;
    let resolved = 'Workspace';
    while (cursor) {
      const title = cursor.snapshot?.data?.['title'];
      if (typeof title === 'string' && title.trim().length > 0) {
        resolved = title;
      }
      cursor = cursor.firstChild;
    }
    return resolved;
  }
}
