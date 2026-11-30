import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

/**
 * A placeholder in the shape of the content that is coming.
 *
 * The application had one global loading bar at the top of the page. It says something is
 * happening, but not where, so a table that arrives a second later still shoves the page
 * around as it lands — and on a section that was previously empty there is nothing at all
 * to suggest waiting is worthwhile.
 *
 * A skeleton holds the space. The layout stops jumping, and the wait reads as progress
 * rather than as an empty screen.
 *
 * It is `aria-hidden`, with a single polite status message alongside: a screen reader
 * should hear "loading" once, not a description of eight grey rectangles.
 */
@Component({
  selector: 'app-skeleton',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="skeleton" [class.skeleton-table]="variant === 'table'" aria-hidden="true">
      <div
        class="skeleton-row"
        *ngFor="let row of placeholders"
        [style.width.%]="variant === 'text' ? textWidth(row) : 100"
      ></div>
    </div>
    <p class="visually-hidden" role="status">{{ message }}</p>
  `,
  styles: [
    `
      .skeleton {
        display: grid;
        gap: var(--space-2);
        padding: var(--space-2) 0;
      }

      .skeleton-row {
        height: 20px;
        border-radius: var(--radius-sm);
        background: linear-gradient(
          90deg,
          var(--surface-sunken) 25%,
          var(--border) 37%,
          var(--surface-sunken) 63%
        );
        background-size: 400% 100%;
        animation: skeleton-shimmer 1.4s ease infinite;
      }

      .skeleton-table .skeleton-row {
        height: 28px;
      }

      @keyframes skeleton-shimmer {
        0% {
          background-position: 100% 50%;
        }
        100% {
          background-position: 0 50%;
        }
      }

      /* A shimmer is decoration; somebody who asked for less motion should not get it. */
      @media (prefers-reduced-motion: reduce) {
        .skeleton-row {
          animation: none;
        }
      }
    `
  ]
})
export class SkeletonComponent {
  /** `table` gives taller rows; `text` staggers the widths so it reads as prose. */
  @Input() variant: 'table' | 'text' = 'table';

  /** Enough to read as content, few enough that it is plainly not data. */
  @Input() rows = 3;

  @Input() message = 'Loading…';

  get placeholders(): number[] {
    return Array.from({ length: Math.max(1, this.rows) }, (_, index) => index);
  }

  /** Uneven line lengths; a stack of identical bars looks like a table, not text. */
  textWidth(row: number): number {
    return [100, 92, 78][row % 3];
  }
}
