import { CommonModule } from '@angular/common';
import { Component, ElementRef, ViewChild, inject } from '@angular/core';
import { ConfirmService } from '../core/confirm.service';

/**
 * The one confirmation dialog.
 *
 * Rendered once at the root, driven by {@link ConfirmService}, so every destructive action
 * in the application asks the same question in the same way — rather than the three
 * different behaviours that existed before.
 *
 * Two details matter more than they look:
 *
 *   * **Cancel takes focus, not the confirm button.** If a stray Enter lands on an open
 *     dialog, the safe answer should win.
 *   * **The confirming button says what it does** — "Delete sprint", not "OK". A user
 *     reading only the button should still know what they are agreeing to.
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule],
  template: `
    <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -->
    <div
      class="confirm-backdrop"
      *ngIf="confirm.current() as request"
      (click)="onBackdrop($event)"
      (keydown.escape)="confirm.cancel()"
    >
      <div
        class="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
      >
        <h2 id="confirm-dialog-title" class="confirm-title">
          <span class="confirm-icon" [class.danger]="request.tone === 'danger'" aria-hidden="true">
            {{ request.tone === 'danger' ? '⚠️' : '❓' }}
          </span>
          {{ request.title }}
        </h2>

        <p id="confirm-dialog-message" class="confirm-message">{{ request.message }}</p>
        <p class="confirm-detail" *ngIf="request.detail">{{ request.detail }}</p>

        <div class="confirm-actions">
          <!-- Focused on open: a stray Enter should choose the harmless option. -->
          <button #cancelButton class="secondary" (click)="confirm.cancel()">
            {{ request.cancelLabel }}
          </button>
          <button [class.danger]="request.tone === 'danger'" (click)="confirm.accept()">
            {{ request.confirmLabel }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .confirm-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.55);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-4);
        z-index: 200;
      }

      .confirm-dialog {
        background: var(--card);
        color: var(--text);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg);
        box-shadow: var(--shadow-xl);
        padding: var(--space-6);
        width: min(460px, 100%);
      }

      .confirm-title {
        margin: 0 0 var(--space-3);
        font-size: var(--text-lg);
        font-weight: var(--weight-semibold);
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }

      .confirm-message {
        margin: 0;
        color: var(--text);
      }

      .confirm-detail {
        margin: var(--space-3) 0 0;
        padding: var(--space-3);
        background: var(--surface-sunken);
        border-radius: var(--radius-md);
        font-size: var(--text-sm);
        color: var(--muted);
      }

      /* Confirm sits last, where the eye finishes; cancel is the easier target to reach. */
      .confirm-actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-2);
        margin-top: var(--space-5);
      }
    `
  ]
})
export class ConfirmDialogComponent {
  readonly confirm = inject(ConfirmService);

  @ViewChild('cancelButton')
  set cancelButton(button: ElementRef<HTMLButtonElement> | undefined) {
    // Focus follows the dialog into existence, so the keyboard is inside it immediately.
    button?.nativeElement.focus();
  }

  /** Only a click on the backdrop itself dismisses; a click inside the dialog does not. */
  onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.confirm.cancel();
    }
  }
}
