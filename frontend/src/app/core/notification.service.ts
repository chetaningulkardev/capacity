import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error';

export interface Toast {
  kind: ToastKind;
  message: string;
}

/**
 * Application-wide toast state. Lets any layer (including HTTP interceptors) raise
 * user-visible feedback without depending on the shell component.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly toast = signal<Toast | null>(null);
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly current = this.toast.asReadonly();

  success(message: string, timeoutMs = 4000): void {
    this.push({ kind: 'success', message }, timeoutMs);
  }

  error(message: string, timeoutMs = 6000): void {
    this.push({ kind: 'error', message }, timeoutMs);
  }

  dismiss(): void {
    this.clearTimer();
    this.toast.set(null);
  }

  private push(toast: Toast, timeoutMs: number): void {
    this.clearTimer();
    this.toast.set(toast);
    this.timer = setTimeout(() => this.toast.set(null), timeoutMs);
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
