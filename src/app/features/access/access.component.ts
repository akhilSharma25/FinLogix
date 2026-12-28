import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { AuthUser, RoleCode, UserStatus } from '../../core/models/auth.models';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { AppModalComponent } from '../../shared/components/app-modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { AccessPolicyApiService } from './access-policy.api.service';
import {
  CreateUserRequest,
  RoleResponse,
  UpdateUserRequest,
} from './access-policy.models';

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

const INDIAN_PHONE_PATTERN = /^[6-9]\d{9}$/;

@Component({
  selector: 'app-access-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    StatusBadgeComponent,
    PageHeaderComponent,
    AppModalComponent,
    AlertBannerComponent,
  ],
  templateUrl: './access.component.html',
  styleUrl: './access.component.css',
})
export class AccessComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  private readonly api = inject(AccessPolicyApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  protected readonly usersLoading = signal(false);
  protected readonly userSaving = signal(false);

  protected readonly users = signal<readonly AuthUser[]>([]);
  protected readonly roles = signal<readonly RoleResponse[]>([]);

  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<StatusFilter>('ALL');
  protected readonly roleFilter = signal<'ALL' | RoleCode>('ALL');

  protected readonly userModalOpen = signal(false);
  protected readonly editingUser = signal<AuthUser | null>(null);
  protected readonly selectedRoleCodes = signal<readonly RoleCode[]>([]);
  protected readonly userModalError = signal<string | null>(null);
  protected readonly confirmingStatusUserId = signal<string | null>(null);

  protected readonly statusPills: readonly { label: string; value: StatusFilter }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'ACTIVE', value: 'ACTIVE' },
    { label: 'INACTIVE', value: 'INACTIVE' },
  ];

  protected readonly canManageUsers = computed(() => this.authStore.hasRole('ROLE_SHOP_OWNER'));

  protected readonly activeUsersCount = computed(
    () => this.users().filter((u) => u.status === 'ACTIVE').length,
  );
  protected readonly seniorStaffCount = computed(
    () => this.users().filter((u) => u.authorityLevel !== null && u.authorityLevel <= 2).length,
  );
  protected readonly inactiveUsersCount = computed(
    () => this.users().filter((u) => u.status !== 'ACTIVE').length,
  );

  protected readonly filteredUsers = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const st = this.statusFilter();
    const role = this.roleFilter();

    return this.users().filter((u) => {
      const matchesQuery =
        !query ||
        u.fullName.toLowerCase().includes(query) ||
        u.email.toLowerCase().includes(query);

      const matchesStatus =
        st === 'ALL' ||
        (st === 'ACTIVE' && u.status === 'ACTIVE') ||
        (st === 'INACTIVE' && u.status !== 'ACTIVE');

      const matchesRole = role === 'ALL' || u.roleCodes.includes(role);

      return matchesQuery && matchesStatus && matchesRole;
    });
  });

  protected readonly userForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.pattern(INDIAN_PHONE_PATTERN)]],
    rawPassword: [''],
    status: ['ACTIVE' as UserStatus, [Validators.required]],
  });

  ngOnInit(): void {
    if (this.canManageUsers()) {
      this.loadUsersAndRoles();
    }
  }

  protected onSearchChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchQuery.set(input.value);
  }

  protected openCreateUserModal(): void {
    this.editingUser.set(null);
    this.userModalError.set(null);
    this.selectedRoleCodes.set(['ROLE_STOREKEEPER']);
    this.userForm.reset({
      fullName: '',
      email: '',
      phone: '',
      rawPassword: '',
      status: 'ACTIVE',
    });
    this.userForm.controls.rawPassword.setValidators([Validators.required, Validators.minLength(6)]);
    this.userForm.controls.rawPassword.updateValueAndValidity();
    this.userModalOpen.set(true);
  }

  protected openEditUserModal(user: AuthUser): void {
    this.editingUser.set(user);
    this.userModalError.set(null);
    this.selectedRoleCodes.set([...user.roleCodes]);
    this.userForm.reset({
      fullName: user.fullName,
      email: user.email,
      phone: user.phone ?? '',
      rawPassword: '',
      status: user.status,
    });
    this.userForm.controls.rawPassword.clearValidators();
    this.userForm.controls.rawPassword.updateValueAndValidity();
    this.userModalOpen.set(true);
  }

  protected closeUserModal(): void {
    this.userModalOpen.set(false);
    this.userModalError.set(null);
  }

  protected isRoleSelected(roleCode: RoleCode): boolean {
    return this.selectedRoleCodes().includes(roleCode);
  }

  protected toggleRoleSelection(roleCode: RoleCode): void {
    this.selectedRoleCodes.update((current) =>
      current.includes(roleCode) ? current.filter((c) => c !== roleCode) : [...current, roleCode],
    );
  }

  protected submitUserForm(): void {
    this.userModalError.set(null);

    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      this.userModalError.set(
        'Please complete all required staff fields (valid email, 10-digit Indian mobile starting with 6-9, and password when creating).',
      );
      return;
    }

    const chosenRoles = this.selectedRoleCodes();
    if (chosenRoles.length === 0) {
      this.userModalError.set('Select at least one RBAC role for this user.');
      return;
    }

    const raw = this.userForm.getRawValue();
    const editing = this.editingUser();
    this.userSaving.set(true);

    if (editing) {
      const payload: UpdateUserRequest = {
        fullName: raw.fullName.trim(),
        email: raw.email.trim(),
        phone: raw.phone.trim(),
        rawPassword: raw.rawPassword.trim().length > 0 ? raw.rawPassword.trim() : null,
        status: raw.status,
        roleCodes: chosenRoles,
      };
      this.api
        .updateUser(editing.userId, payload)
        .pipe(finalize(() => this.userSaving.set(false)))
        .subscribe({
          next: (updated) => {
            this.users.update((list) =>
              list.map((item) => (item.userId === updated.userId ? updated : item)),
            );
            this.toastService.success(`Updated staff profile for ${updated.fullName}.`);
            this.closeUserModal();
          },
          error: (err: unknown) => {
            this.userModalError.set(formatApiError(err, 'Failed to update staff user.'));
          },
        });
      return;
    }

    const payload: CreateUserRequest = {
      fullName: raw.fullName.trim(),
      email: raw.email.trim(),
      phone: raw.phone.trim(),
      rawPassword: raw.rawPassword.trim(),
      roleCodes: chosenRoles,
    };
    this.api
      .createUser(payload)
      .pipe(finalize(() => this.userSaving.set(false)))
      .subscribe({
        next: (created) => {
          this.users.update((list) => [...list, created]);
          this.toastService.success(`Created staff account for ${created.fullName}.`);
          this.closeUserModal();
        },
        error: (err: unknown) => {
          this.userModalError.set(formatApiError(err, 'Failed to create staff user.'));
        },
      });
  }

  protected requestToggleStatus(user: AuthUser): void {
    if (user.userId === this.authStore.currentUserId() && user.status === 'ACTIVE') {
      this.toastService.warning('You cannot deactivate your own active session.');
      return;
    }
    this.confirmingStatusUserId.set(user.userId);
  }

  protected confirmToggleStatus(user: AuthUser): void {
    const nextStatus: UserStatus = user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    this.confirmingStatusUserId.set(null);

    this.api.updateUserStatus(user.userId, nextStatus).subscribe({
      next: (updated) => {
        this.users.update((list) =>
          list.map((item) => (item.userId === updated.userId ? updated : item)),
        );
        this.toastService.success(`${updated.fullName} status changed to ${updated.status}.`);
      },
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Unable to update account status.'));
      },
    });
  }

  private loadUsersAndRoles(): void {
    this.usersLoading.set(true);
    this.api
      .getUsers()
      .pipe(finalize(() => this.usersLoading.set(false)))
      .subscribe({
        next: (list) => this.users.set(list),
        error: (err: unknown) => {
          this.toastService.error(formatApiError(err, 'Unable to load staff roster.'));
        },
      });

    this.api.getRoles().subscribe({
      next: (list) => this.roles.set(list),
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Unable to load RBAC role catalog.'));
      },
    });
  }
}
