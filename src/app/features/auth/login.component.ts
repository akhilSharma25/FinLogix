import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { RoleCode } from '../../core/models/auth.models';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { ToastService } from '../../shared/toast.service';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, AlertBannerComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toastService = inject(ToastService);

  protected readonly showPassword = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.pattern(EMAIL_PATTERN)]],
    password: ['', [Validators.required]],
  });

  protected get emailInvalid(): boolean {
    const ctrl = this.loginForm.controls.email;
    return ctrl.invalid && (ctrl.dirty || ctrl.touched);
  }

  protected get passwordInvalid(): boolean {
    const ctrl = this.loginForm.controls.password;
    return ctrl.invalid && (ctrl.dirty || ctrl.touched);
  }

  ngOnInit(): void {
    if (this.authStore.isAuthenticated()) {
      void this.router.navigateByUrl(this.resolveReturnUrl(this.authStore.roles()));
    }
  }

  protected togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  protected onSubmit(): void {
    this.errorMessage.set(null);

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      this.errorMessage.set('Please enter a valid email address and password.');
      return;
    }

    const { email, password } = this.loginForm.getRawValue();
    this.submitting.set(true);

    this.authStore
      .login({ email: email.trim(), password })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (user) => {
          this.toastService.success(`Signed in as ${user.fullName}.`, 'Welcome to FinLogix');
          void this.router.navigateByUrl(this.resolveReturnUrl(user.roleCodes));
        },
        error: (err: unknown) => {
          this.errorMessage.set(
            formatApiError(err, 'Sign-in failed due to an unexpected error. Please try again.'),
          );
        },
      });
  }

  private resolveReturnUrl(roles: readonly RoleCode[]): string {
    const candidate = this.route.snapshot.queryParamMap.get('returnUrl');
    if (
      candidate &&
      candidate.startsWith('/') &&
      !candidate.startsWith('//') &&
      !candidate.startsWith('/login')
    ) {
      return candidate;
    }
    if (roles.includes('ROLE_SHOP_OWNER') || roles.includes('ROLE_ACCOUNTANT')) {
      return '/dashboard';
    }
    if (roles.includes('ROLE_STOREKEEPER')) {
      return '/inventory';
    }
    if (roles.includes('ROLE_PROCUREMENT_CLERK')) {
      return '/procurement';
    }
    if (roles.includes('ROLE_SALES_OFFICER')) {
      return '/sales';
    }
    return '/dashboard';
  }
}
