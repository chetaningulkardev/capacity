import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { NotificationService } from '../core/notification.service';

/**
 * Renders whatever {@link NotificationService} is currently showing.
 *
 * There was no renderer at all until now. The shell had its own `successMessage` /
 * `errorMessage` pair with its own markup, and every routed page and interceptor raised
 * toasts through `NotificationService` instead — 26 calls across eight components, none of
 * which ever appeared on screen. "Password changed", "Backup restored" and "User created"
 * all completed in silence.
 *
 * One source, one renderer, mounted once by the shell.
 */
@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="toast-container">
      <div
        class="toast"
        *ngIf="notifications.current() as toast"
        [class.toast-success]="toast.kind === 'success'"
        [class.toast-error]="toast.kind === 'error'"
        role="status"
        aria-live="polite"
      >
        <span class="toast-icon" aria-hidden="true">{{ toast.kind === 'success' ? '✓' : '⚠' }}</span>
        <span>{{ toast.message }}</span>
        <button class="close-btn" type="button" (click)="notifications.dismiss()" aria-label="Dismiss">
          ✖
        </button>
      </div>
    </div>
  `
})
export class ToastComponent {
  readonly notifications = inject(NotificationService);
}
