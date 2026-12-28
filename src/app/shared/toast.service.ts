import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  readonly id: number;
  readonly type: ToastType;
  readonly title: string;
  readonly message: string;
  readonly durationMs: number;
}

const DEFAULT_TITLES: Readonly<Record<ToastType, string>> = {
  success: 'Operation Successful',
  error: 'Validation Error',
  warning: 'Attention Required',
  info: 'System Notification',
};

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  private readonly _toasts = signal<readonly ToastMessage[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(message: string, type: ToastType = 'info', title?: string, durationMs = 5000): number {
    const id = this.nextId++;
    const entry: ToastMessage = {
      id,
      type,
      title: title?.trim() || DEFAULT_TITLES[type],
      message,
      durationMs,
    };

    this._toasts.update((list) => [...list, entry]);

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
      this.timers.set(id, timer);
    }

    return id;
  }

  success(message: string, title?: string, durationMs = 5000): number {
    return this.show(message, 'success', title, durationMs);
  }

  error(message: string, title?: string, durationMs = 5000): number {
    return this.show(message, 'error', title, durationMs);
  }

  warning(message: string, title?: string, durationMs = 5000): number {
    return this.show(message, 'warning', title, durationMs);
  }

  info(message: string, title?: string, durationMs = 5000): number {
    return this.show(message, 'info', title, durationMs);
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this._toasts.update((list) => list.filter((item) => item.id !== id));
  }

  clearAll(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this._toasts.set([]);
  }
}
