import { Component, HostListener, computed, input, output } from '@angular/core';

// [CHANGE START] Added 'square' modal size option
export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'square';
export type ModalTone = 'default' | 'danger';

const SIZE_CLASS_MAP: Readonly<Record<ModalSize, string>> = {
  sm: 'modal-dialog--sm',
  md: 'modal-dialog--md',
  lg: 'modal-dialog--lg',
  xl: 'modal-dialog--xl',
  square: 'modal-dialog--square',
};
// [CHANGE END]

@Component({
  selector: 'app-modal',
  standalone: true,
  templateUrl: './app-modal.component.html',
  styleUrl: './app-modal.component.css',
})
export class AppModalComponent {
  readonly open = input<boolean>(true);
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly size = input<ModalSize>('md');
  readonly tone = input<ModalTone>('default');
  readonly ariaLabel = input<string | null>(null);
  readonly closeAriaLabel = input<string>('Close modal');
  readonly closeOnBackdrop = input<boolean>(true);

  readonly closed = output<void>();

  protected readonly containerClasses = computed(() => {
    const sizeCls = SIZE_CLASS_MAP[this.size()];
    const borderCls = this.tone() === 'danger' ? 'modal-dialog--danger' : '';
    return borderCls ? `${sizeCls} ${borderCls}` : sizeCls;
  });

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.open()) {
      this.close();
    }
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (this.closeOnBackdrop() && event.target === event.currentTarget) {
      this.close();
    }
  }

  protected close(): void {
    this.closed.emit();
  }
}
