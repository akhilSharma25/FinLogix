import { Component, computed, input } from '@angular/core';

export type AlertBannerTone = 'info' | 'warning' | 'danger' | 'success';

const BANNER_STYLE_MAP: Readonly<Record<AlertBannerTone, string>> = {
  info: 'alert-banner--info',
  warning: 'alert-banner--warning',
  danger: 'alert-banner--danger',
  success: 'alert-banner--success',
};

@Component({
  selector: 'app-alert-banner',
  standalone: true,
  templateUrl: './alert-banner.component.html',
  styleUrl: './alert-banner.component.css',
})
export class AlertBannerComponent {
  readonly tone = input<AlertBannerTone>('info');
  readonly title = input<string | null>(null);
  readonly message = input<string | null>(null);

  protected readonly containerClasses = computed(() => BANNER_STYLE_MAP[this.tone()]);

  protected readonly ariaRole = computed(() =>
    this.tone() === 'danger' || this.tone() === 'warning' ? 'alert' : 'status',
  );
}
