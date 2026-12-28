import { Component, inject, input } from '@angular/core';
import { AuthStore } from '../../core/auth/auth.store';

@Component({
  selector: 'app-page-header',
  standalone: true,
  templateUrl: './page-header.component.html',
  styleUrl: './page-header.component.css',
})
export class PageHeaderComponent {
  protected readonly authStore = inject(AuthStore);

  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly showRoles = input<boolean>(true);
  readonly hasCustomBadges = input<boolean>(false);
}
