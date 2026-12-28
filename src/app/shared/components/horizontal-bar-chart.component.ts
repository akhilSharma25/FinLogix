import { Component, computed, input } from '@angular/core';

export interface HorizontalBarChartItem {
  readonly label: string;
  readonly value: number;
  readonly displayValue: string;
  readonly color?: string;
}

@Component({
  selector: 'app-horizontal-bar-chart',
  standalone: true,
  templateUrl: './horizontal-bar-chart.component.html',
  styleUrl: './horizontal-bar-chart.component.css',
})
export class HorizontalBarChartComponent {
  readonly items = input.required<readonly HorizontalBarChartItem[]>();
  readonly max = input<number>(100);
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly ariaLabel = input<string>('Horizontal comparison bar chart');

  protected readonly gridTicks = [
    { x: 156, label: '0%' },
    { x: 241, label: '25%' },
    { x: 326, label: '50%' },
    { x: 411, label: '75%' },
    { x: 496, label: '100%' },
  ] as const;

  protected readonly svgHeight = computed(() => Math.max(76, this.items().length * 36 + 26));

  protected readonly normalizedRows = computed(() => {
    const maxVal = this.max();
    const safeMax = Number.isFinite(maxVal) && maxVal > 0 ? maxVal : 100;
    return this.items().map((item) => {
      const ratio = Math.min(1, Math.max(0, (Number(item.value) || 0) / safeMax));
      const shortLabel =
        item.label.length > 22 ? `${item.label.slice(0, 20).trimEnd()}…` : item.label;
      return {
        ...item,
        shortLabel,
        barWidth: Math.round(ratio * 340),
        color: item.color ?? '#059669',
      };
    });
  });
}
