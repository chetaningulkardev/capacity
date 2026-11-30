import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IconComponent } from '../shared/icon.component';

/**
 * A star rating.
 *
 * It replaces three copies of the same `<span (click)>` widget — one in the create form
 * and one in each of the two story tables. None could be reached by keyboard, and none
 * announced a value, so a screen reader was told a story's complexity was "★★★★★"
 * whatever it actually was.
 *
 * Built on real radio inputs rather than on ARIA. The browser then supplies arrow-key
 * navigation, focus management and the announcement for free, and none of it can drift
 * out of step with the visuals the way a hand-rolled `role="radiogroup"` eventually does.
 */
@Component({
  selector: 'app-star-rating',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <fieldset class="stars">
      <legend class="visually-hidden">{{ label }}</legend>

      <ng-container *ngIf="!readOnly">
        <ng-container *ngFor="let star of stars">
          <input
            type="radio"
            class="visually-hidden star-input"
            [id]="name + '-' + star"
            [name]="name"
            [value]="star"
            [checked]="value === star"
            (change)="select(star)"
          />
          <label [for]="name + '-' + star" class="star" [class.filled]="value >= star">
            <app-icon name="star" />
            <span class="visually-hidden">{{ star }} out of {{ stars.length }}</span>
          </label>
        </ng-container>
      </ng-container>

      <!--
        Read-only shows one text value rather than five graphics: repeating "star" five
        times tells a screen reader nothing that the number does not say better.
      -->
      <span *ngIf="readOnly" class="stars-display">
        <span aria-hidden="true">
          <span class="star" *ngFor="let star of stars" [class.filled]="value >= star">★</span>
        </span>
        <span class="visually-hidden">{{ label }}: {{ value }} out of {{ stars.length }}</span>
      </span>
    </fieldset>
  `,
  styles: [
    `
      .stars {
        border: 0;
        padding: 0;
        margin: 0;
        display: inline-flex;
        align-items: center;
        gap: 2px;
      }

      .star {
        cursor: pointer;
        font-size: var(--text-lg);
        line-height: 1;
        color: var(--border-strong);
        transition: color var(--transition-fast);
      }

      .star.filled {
        color: var(--warning-accent);
      }

      .star:hover {
        color: var(--warning-accent);
      }

      /* The input itself is hidden, so the ring is drawn on the label it controls. */
      .star-input:focus-visible + .star {
        outline: var(--focus-ring);
        outline-offset: var(--focus-offset);
        border-radius: var(--radius-sm);
      }

      .stars-display .star {
        cursor: default;
      }
    `
  ]
})
export class StarRatingComponent {
  /** Announced as the group's name, e.g. "Complexity for Login page". */
  @Input() label = 'Rating';

  /**
   * Radio inputs are grouped by name, so two ratings on one page need distinct names or
   * choosing a star in one clears the other.
   */
  @Input() name = 'rating';

  @Input() value = 0;
  @Input() readOnly = false;

  @Output() valueChange = new EventEmitter<number>();

  readonly stars = [1, 2, 3, 4, 5];

  select(star: number): void {
    this.value = star;
    this.valueChange.emit(star);
  }
}
