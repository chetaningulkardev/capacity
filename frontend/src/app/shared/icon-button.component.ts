import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IconComponent } from './icon.component';

/**
 * A square action button for table rows.
 *
 * Row actions used to be full-text buttons — four per row, each a different width because
 * the verbs differ in length, repeating "Edit / Delete / Clone" all the way down a column.
 * At a glance the column read as a wall of words rather than as a set of controls.
 *
 * Icon-only is the right pattern here for two reasons: the actions are the same on every
 * row, so the label carries no per-row information, and a fixed square means the column
 * lines up however many actions a row has.
 *
 * Icon-only is also the pattern most often done badly, so three things are non-negotiable
 * and are built in rather than left to each caller:
 *
 *   * an `aria-label` naming the subject — "Delete Sprint 14", not "Delete";
 *   * a visible tooltip on hover and on keyboard focus, because an icon alone is a
 *     guessing game for anyone who has not learned it yet;
 *   * a real `<button>`, so it is reachable, focusable and announced as a control.
 */
@Component({
  selector: 'app-icon-button',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <span class="icon-button-wrap">
      <button
        type="button"
        class="icon-button"
        [class.danger]="variant === 'danger'"
        [class.primary]="variant === 'primary'"
        [disabled]="disabled"
        [attr.aria-label]="label"
        (click)="action.emit()"
      >
        <app-icon [name]="icon" size="sm" />
      </button>
      <!--
        aria-hidden: the button already carries the same words as its accessible name, so
        exposing the tooltip too would have a screen reader say them twice.
      -->
      <span class="tooltip" role="presentation" aria-hidden="true">{{ tooltip || label }}</span>
    </span>
  `,
  styles: [
    `
      .icon-button-wrap {
        position: relative;
        display: inline-flex;
      }

      /*
       * Square by construction: width equals the control height, so a column of actions
       * lines up exactly regardless of which icon is inside.
       */
      .icon-button {
        width: var(--control-height-sm);
        height: var(--control-height-sm);
        min-height: var(--control-height-sm);
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: transparent;
        color: var(--muted);
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        font-size: var(--text-sm);
        line-height: 1;
        cursor: pointer;
        transition:
          background var(--transition-fast),
          border-color var(--transition-fast),
          color var(--transition-fast);
      }

      .icon-button:hover:not(:disabled) {
        background: var(--surface-sunken);
        border-color: var(--primary);
        color: var(--primary);
      }

      .icon-button.primary:hover:not(:disabled) {
        border-color: var(--primary);
        color: var(--primary);
      }

      /* Destructive actions only turn red on approach, so a row is not a wall of alarm. */
      .icon-button.danger:hover:not(:disabled) {
        background: var(--danger-bg);
        border-color: var(--danger-accent);
        color: var(--danger-fg);
      }

      .icon-button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }

      .tooltip {
        position: absolute;
        bottom: calc(100% + 6px);
        left: 50%;
        transform: translateX(-50%);
        background: var(--slate-900);
        color: #ffffff;
        padding: var(--space-1) var(--space-2);
        border-radius: var(--radius-sm);
        font-size: var(--text-xs);
        font-weight: var(--weight-medium);
        white-space: nowrap;
        opacity: 0;
        pointer-events: none;
        transition: opacity var(--transition-fast);
        z-index: 20;
      }

      /*
       * Shown on focus as well as hover. A tooltip that only appears for a mouse leaves
       * keyboard users to guess what the icon means.
       */
      .icon-button:hover + .tooltip,
      .icon-button:focus-visible + .tooltip {
        opacity: 1;
      }
    `
  ]
})
export class IconButtonComponent {
  /** The glyph. Decorative: the accessible name comes from `label`. */
  @Input() icon = '•';

  /** The accessible name. Should name the subject, e.g. "Delete Sprint 14". */
  @Input() label = '';

  /** Tooltip text; falls back to the label, which is usually what you want. */
  @Input() tooltip = '';

  @Input() variant: 'default' | 'primary' | 'danger' = 'default';

  @Input() disabled = false;

  @Output() action = new EventEmitter<void>();
}
