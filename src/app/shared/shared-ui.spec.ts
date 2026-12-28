import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { formatApiError, humanizeTechnicalCopy } from '../core/utils/error-formatter';
import { AlertBannerComponent } from './components/alert-banner.component';
import { AppModalComponent } from './components/app-modal.component';
import { HorizontalBarChartComponent } from './components/horizontal-bar-chart.component';
import { MetricBarComponent } from './metric-bar.component';
import { StatusBadgeComponent } from './status-badge.component';
import { ToastService } from './toast.service';

@Component({
  standalone: true,
  imports: [AppModalComponent],
  template: `
    <app-modal
      [open]="open()"
      [size]="size()"
      title="Modal Title"
      subtitle="Modal Subtitle"
      (closed)="closedCount = closedCount + 1"
    >
      <span modal-header-extra>ExtraBadge</span>
      <p>Modal Body Content</p>
      <button modal-footer type="button">Footer Action</button>
    </app-modal>
  `,
})
class TestModalHostComponent {
  readonly open = signal(true);
  readonly size = signal<'sm' | 'md' | 'lg' | 'xl'>('xl');
  closedCount = 0;
}

describe('Shared UI Primitives', () => {
  describe('ToastService', () => {
    let service: ToastService;

    beforeEach(() => {
      jasmine.clock().install();
      service = TestBed.inject(ToastService);
      service.clearAll();
    });

    afterEach(() => {
      service.clearAll();
      jasmine.clock().uninstall();
    });

    it('adds, auto-dismisses, and manually dismisses toasts', () => {
      const id = service.success('PO created.', undefined, 3000);
      expect(service.toasts().length).toBe(1);
      expect(service.toasts()[0]?.title).toBe('Operation Successful');

      jasmine.clock().tick(3000);
      expect(service.toasts().length).toBe(0);

      const secondId = service.warning('Discount cap exceeded.', 'Policy Alert', 0);
      expect(service.toasts().length).toBe(1);
      service.dismiss(secondId);
      expect(service.toasts().length).toBe(0);
      expect(id).toBeGreaterThan(0);
    });
  });

  describe('StatusBadgeComponent', () => {
    it('renders normalized status label and semantic tone classes', async () => {
      await TestBed.configureTestingModule({
        imports: [StatusBadgeComponent],
      }).compileComponents();

      const fixture = TestBed.createComponent(StatusBadgeComponent);
      fixture.componentRef.setInput('status', 'HIGH_RISK');
      fixture.detectChanges();

      const span = (fixture.nativeElement as HTMLElement).querySelector('span');
      expect(span?.textContent?.trim()).toBe('HIGH RISK');
      expect(span?.className).toContain('status-badge--danger');
    });
  });

  describe('MetricBarComponent', () => {
    it('computes bounded width percentage, subLabel, and progressbar attributes', async () => {
      await TestBed.configureTestingModule({
        imports: [MetricBarComponent],
      }).compileComponents();

      const fixture = TestBed.createComponent(MetricBarComponent);
      fixture.componentRef.setInput('label', 'Kashmir Willow Cricket Bat');
      fixture.componentRef.setInput('subLabel', 'SPT-BAT-KW01');
      fixture.componentRef.setInput('value', 68500);
      fixture.componentRef.setInput('max', 100000);
      fixture.componentRef.setInput('displayValue', '₹68,500');
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const bar = el.querySelector('[role="progressbar"]');
      expect(bar?.getAttribute('aria-valuenow')).toBe('69');
      expect(el.textContent).toContain('Kashmir Willow Cricket Bat');
      expect(el.textContent).toContain('SPT-BAT-KW01');
      expect(el.textContent).toContain('₹68,500');
    });
  });

  describe('AppModalComponent', () => {
    it('renders size variants, projects header/footer slots, and closes on Escape or close button', async () => {
      await TestBed.configureTestingModule({
        imports: [TestModalHostComponent],
      }).compileComponents();

      const fixture = TestBed.createComponent(TestModalHostComponent);
      fixture.detectChanges();

      const host = fixture.componentInstance;
      const el = fixture.nativeElement as HTMLElement;
      const dialog = el.querySelector('[role="dialog"]') as HTMLElement;
      expect(dialog).toBeTruthy();
      expect(el.textContent).toContain('Modal Title');
      expect(el.textContent).toContain('ExtraBadge');
      expect(el.textContent).toContain('Modal Body Content');
      expect(el.textContent).toContain('Footer Action');
      expect(dialog.querySelector('.max-w-5xl')).toBeTruthy();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(host.closedCount).toBe(1);

      const closeBtn = el.querySelector('button[aria-label="Close modal"]') as HTMLButtonElement;
      closeBtn.click();
      expect(host.closedCount).toBe(2);

      host.open.set(false);
      fixture.detectChanges();
      expect(el.querySelector('[role="dialog"]')).toBeNull();
    });
  });

  describe('AlertBannerComponent & HorizontalBarChartComponent & error formatter', () => {
    it('renders alert banner tones and centered SVG bars', async () => {
      await TestBed.configureTestingModule({
        imports: [AlertBannerComponent, HorizontalBarChartComponent],
      }).compileComponents();

      const bannerFix = TestBed.createComponent(AlertBannerComponent);
      bannerFix.componentRef.setInput('tone', 'warning');
      bannerFix.componentRef.setInput('title', 'Approval Required');
      bannerFix.componentRef.setInput('message', 'Customer selection required');
      bannerFix.detectChanges();

      const bannerEl = bannerFix.nativeElement as HTMLElement;
      expect(bannerEl.querySelector('[role="alert"]')).toBeTruthy();
      expect(bannerEl.textContent).toContain('Customer selection required');

      const chartFix = TestBed.createComponent(HorizontalBarChartComponent);
      chartFix.componentRef.setInput('title', 'Category Margin Comparison');
      chartFix.componentRef.setInput('items', [
        { label: 'Cricket', value: 33.3, displayValue: '33.3%' },
        { label: 'Football', value: 41.7, displayValue: '41.7%' },
      ]);
      chartFix.detectChanges();

      const chartEl = chartFix.nativeElement as HTMLElement;
      expect(chartEl.querySelector('svg')).toBeTruthy();
      expect(chartEl.textContent).toContain('33.3%');
      expect(chartEl.textContent).toContain('41.7%');
    });

    it('humanizes technical backend errors cleanly', () => {
      expect(
        humanizeTechnicalCopy('Insufficient stock for SKU SPT-BAT-KW01: available=3, requested=5'),
      ).toContain('Not enough stock for item SPT-BAT-KW01: only 3 available, but 5 requested.');

      const selfApprovalErr = new HttpErrorResponse({
        status: 403,
        error: { errorCode: 'SELF_APPROVAL_FORBIDDEN', message: 'Self approval' },
      });
      expect(formatApiError(selfApprovalErr, 'Fallback')).toContain(
        'you cannot approve or reject an order that you submitted yourself',
      );
    });
  });
});
