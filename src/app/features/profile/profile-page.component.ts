import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { environment } from '../../core/config/environment';
import { AuthUser } from '../../core/models/auth.models';
import { ShopContextStore } from '../../core/state/shop-context.store';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';

@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [DatePipe, RouterLink, PageHeaderComponent, StatusBadgeComponent],
  templateUrl: './profile-page.component.html',
  styleUrl: './profile-page.component.css',
})
export class ProfilePageComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  protected readonly shopContext = inject(ShopContextStore);
  private readonly http = inject(HttpClient);
  private readonly toastService = inject(ToastService);

  protected readonly loading = signal(false);
  protected readonly liveUser = signal<AuthUser | null>(null);

  protected readonly activeUser = computed(() => this.liveUser() ?? this.authStore.user());

  protected readonly initials = computed(() => {
    const name = this.activeUser()?.fullName?.trim() || 'FL';
    const parts = name.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  ngOnInit(): void {
    this.refreshProfile(true);
  }

  protected refreshProfile(silent = false): void {
    this.loading.set(true);
    this.http
      .get<AuthUser>(`${environment.apiBaseUrl}/auth/me`)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (user) => {
          this.liveUser.set(user);
          if (!silent) {
            this.toastService.success('Profile synced with server.', 'Profile Updated');
          }
        },
        error: () => {
          if (!silent) {
            this.toastService.info('Showing cached session profile.', 'Offline Fallback');
          }
        },
      });
  }

  protected onLogout(): void {
    this.shopContext.reset();
    this.toastService.info('You have been signed out safely.', 'Signed Out');
    this.authStore.logout(true);
  }
}
