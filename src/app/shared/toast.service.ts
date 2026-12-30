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
  error: 'Something Went Wrong',
  warning: 'Service Notice',
  info: 'System Notification',
};

// [CHANGE START] Single toast at a time (4s auto-dismiss) + friendly Service Unavailable formatting
const MAX_VISIBLE_TOASTS = 1;
const DEFAULT_DURATION_MS = 4000;

function formatFriendlyToast(
  message: string,
  type: ToastType,
  title?: string,
): { title: string; message: string } {
  const trimmedMsg = (message ?? '').trim();
  const trimmedTitle = title?.trim() || DEFAULT_TITLES[type];
  const lower = `${trimmedTitle} ${trimmedMsg}`.toLowerCase();

  const isServiceDown =
    lower.includes('unable to reach') ||
    lower.includes('service is currently unavailable') ||
    lower.includes('currently unavailable') ||
    lower.includes('under maintenance') ||
    lower.includes('internal server error') ||
    lower.includes('bad gateway') ||
    lower.includes('gateway timeout') ||
    lower.includes('service unavailable') ||
    lower.includes('http failure response') ||
    lower.includes('failed to fetch') ||
    /\b50[0234]\b/.test(lower);

  if (isServiceDown) {
    return {
      title: trimmedTitle === DEFAULT_TITLES[type] ? 'Service Unavailable' : trimmedTitle,
      message:
        'This service is currently unavailable or under maintenance. Please try again in a moment.',
    };
  }

  return {
    title: trimmedTitle,
    message: trimmedMsg,
  };
}
// [CHANGE END]

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  private readonly _toasts = signal<readonly ToastMessage[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(
    message: string,
    type: ToastType = 'info',
    title?: string,
    durationMs = DEFAULT_DURATION_MS,
  ): number {
    const formatted = formatFriendlyToast(message, type, title);

    const existing = this._toasts().find(
      (t) =>
        t.type === type &&
        t.title === formatted.title &&
        t.message === formatted.message,
    );
    if (existing) {
      this.resetTimer(existing.id, durationMs);
      return existing.id;
    }

    const id = this.nextId++;
    const entry: ToastMessage = {
      id,
      type,
      title: formatted.title,
      message: formatted.message,
      durationMs,
    };

    this._toasts.update((list) => {
      const next = [...list, entry];
      if (next.length > MAX_VISIBLE_TOASTS) {
        const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
        for (const item of evicted) {
          this.clearTimer(item.id);
        }
        return next.slice(next.length - MAX_VISIBLE_TOASTS);
      }
      return next;
    });

    this.resetTimer(id, durationMs);
    return id;
  }

  success(message: string, title?: string, durationMs = DEFAULT_DURATION_MS): number {
    return this.show(message, 'success', title, durationMs);
  }

  error(message: string, title?: string, durationMs = DEFAULT_DURATION_MS): number {
    return this.show(message, 'error', title, durationMs);
  }

  warning(message: string, title?: string, durationMs = DEFAULT_DURATION_MS): number {
    return this.show(message, 'warning', title, durationMs);
  }

  info(message: string, title?: string, durationMs = DEFAULT_DURATION_MS): number {
    return this.show(message, 'info', title, durationMs);
  }

  dismiss(id: number): void {
    this.clearTimer(id);
    this._toasts.update((list) => list.filter((item) => item.id !== id));
  }

  clearAll(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this._toasts.set([]);
  }

  private resetTimer(id: number, durationMs: number): void {
    this.clearTimer(id);
    if (durationMs > 0) {
      const timer = setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
      this.timers.set(id, timer);
    }
  }

  private clearTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }
}
