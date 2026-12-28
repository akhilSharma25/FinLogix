import { Component, computed, input } from '@angular/core';

export type MetricBarTone = 'primary' | 'accent' | 'warn' | 'danger' | 'muted';

const BAR_FILL_CLASSES: Readonly<Record<MetricBarTone, string>> = {
  primary: 'metric-bar-fill--primary',
  accent: 'metric-bar-fill--accent',
  warn: 'metric-bar-fill--warn',
  danger: 'metric-bar-fill--danger',
  muted: 'metric-bar-fill--muted',
};

@Component({
  selector: 'app-metric-bar',
  standalone: true,
  templateUrl: './metric-bar.component.html',
  styleUrl: './metric-bar.component.css',
})
export class MetricBarComponent {
  readonly label = input.required<string>();
  readonly subLabel = input<string | null>(null);
  readonly value = input<number>(0);
  readonly max = input<number>(100);
  readonly displayValue = input<string>('');
  readonly tone = input<MetricBarTone>('primary');

  protected readonly percentage = computed(() => {
    const maxVal = this.max();
    if (!Number.isFinite(maxVal) || maxVal <= 0) {
      return 0;
    }
    const raw = (this.value() / maxVal) * 100;
    if (!Number.isFinite(raw)) {
      return 0;
    }
    return Math.min(100, Math.max(0, Math.round(raw)));
  });

  protected readonly fillClass = computed(() => BAR_FILL_CLASSES[this.tone()]);

  protected readonly rightText = computed(() => {
    const custom = this.displayValue();
    return custom ? custom : `${this.percentage()}%`;
  });
}
