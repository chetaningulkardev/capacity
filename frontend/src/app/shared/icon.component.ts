import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

/**
 * The application's icon set.
 *
 * Replaces emoji, which were the cause of two problems that looked like one. Emoji are
 * *text*, so every glyph carries its own advance width, baseline and side bearings — a
 * dustbin and a pause bar do not agree on where the middle is, so a row of them can never
 * line up no matter what the container does. They also render from whichever font the
 * operating system picks, which is full colour on macOS, flat monochrome on most Linux,
 * and something else again on Windows: the same screen looks like three different products.
 *
 * These are drawn on one 24×24 grid with a single stroke weight, so every icon has the
 * same optical centre and the same visual weight. They inherit `currentColor`, which means
 * one definition works on a light surface, on a dark surface and inside a danger button
 * without a second copy — and it is why dark mode needed no icon work at all.
 *
 * Decorative by default (`aria-hidden`), because an icon almost always sits beside a
 * label or inside a button that already carries an accessible name. Announcing it too
 * would say everything twice.
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  imports: [CommonModule],
  template: `
    <svg
      class="icon"
      [attr.width]="pixelSize"
      [attr.height]="pixelSize"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="strokeWidth"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <ng-container [ngSwitch]="name">
        <!-- Actions -->
        <g *ngSwitchCase="'trash'">
          <path d="M4 6h16" />
          <path d="M9 6V4h6v2" />
          <path d="M6 6l1 14h10l1-14" />
          <path d="M10 11v5M14 11v5" />
        </g>
        <g *ngSwitchCase="'edit'">
          <path d="M4 20h4l10-10-4-4L4 16v4z" />
          <path d="M14 6l4 4" />
        </g>
        <g *ngSwitchCase="'check'"><path d="M4 12l5 5L20 6" /></g>
        <g *ngSwitchCase="'close'"><path d="M6 6l12 12M18 6L6 18" /></g>
        <g *ngSwitchCase="'plus'"><path d="M12 5v14M5 12h14" /></g>
        <g *ngSwitchCase="'minus'"><path d="M5 12h14" /></g>
        <g *ngSwitchCase="'copy'">
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V5a2 2 0 012-2h8" />
        </g>
        <g *ngSwitchCase="'refresh'">
          <path d="M20 12a8 8 0 10-2.6 5.9" />
          <path d="M20 5v5h-5" />
        </g>
        <g *ngSwitchCase="'pause'"><path d="M9 5v14M15 5v14" /></g>
        <g *ngSwitchCase="'play'"><path d="M7 4l12 8-12 8V4z" /></g>
        <g *ngSwitchCase="'key'">
          <circle cx="8" cy="12" r="4" />
          <path d="M12 12h9M18 12v3M21 12v2" />
        </g>
        <g *ngSwitchCase="'search'">
          <circle cx="11" cy="11" r="6" />
          <path d="M16 16l4 4" />
        </g>
        <g *ngSwitchCase="'download'">
          <path d="M12 4v11M7 11l5 5 5-5" />
          <path d="M5 20h14" />
        </g>
        <g *ngSwitchCase="'upload'">
          <path d="M12 20V9M7 13l5-5 5 5" />
          <path d="M5 4h14" />
        </g>
        <g *ngSwitchCase="'save'">
          <path d="M5 4h11l3 3v13H5z" />
          <path d="M9 4v5h6V4M8 20v-6h8v6" />
        </g>
        <g *ngSwitchCase="'logout'">
          <path d="M14 4h5v16h-5" />
          <path d="M4 12h11M11 8l4 4-4 4" />
        </g>
        <g *ngSwitchCase="'settings'">
          <circle cx="12" cy="12" r="3" />
          <path
            d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"
          />
        </g>

        <!-- Domain -->
        <g *ngSwitchCase="'users'">
          <circle cx="9" cy="8" r="3" />
          <path d="M3 20a6 6 0 0112 0" />
          <path d="M16 5.5a3 3 0 010 5.8M17 20a6 6 0 00-2-4.5" />
        </g>
        <g *ngSwitchCase="'user'">
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20a7 7 0 0114 0" />
        </g>
        <g *ngSwitchCase="'sprint'">
          <path d="M4 20V5M4 5h13l-2.5 4L17 13H4" />
        </g>
        <g *ngSwitchCase="'chart-bar'">
          <path d="M4 20h16" />
          <path d="M7 20v-6M12 20V6M17 20v-9" />
        </g>
        <g *ngSwitchCase="'chart-line'">
          <path d="M4 20h16" />
          <path d="M5 15l4-5 4 3 5-7" />
        </g>
        <g *ngSwitchCase="'calendar'">
          <rect x="4" y="5" width="16" height="16" rx="2" />
          <path d="M4 10h16M9 3v4M15 3v4" />
        </g>
        <g *ngSwitchCase="'clipboard'">
          <path d="M9 4h6v3H9z" />
          <path d="M9 5H6v16h12V5h-3" />
          <path d="M9 12h6M9 16h4" />
        </g>
        <g *ngSwitchCase="'grid'">
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M4 10h16M4 15h16M10 4v16" />
        </g>
        <g *ngSwitchCase="'warning'">
          <path d="M12 4l9 16H3l9-16z" />
          <path d="M12 10v4M12 17v.5" />
        </g>
        <g *ngSwitchCase="'link'">
          <path d="M10 14a4 4 0 006 .5l2-2a4 4 0 00-5.7-5.7L11 8" />
          <path d="M14 10a4 4 0 00-6-.5l-2 2a4 4 0 005.7 5.7L13 16" />
        </g>
        <g *ngSwitchCase="'bell'">
          <path d="M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z" />
          <path d="M10 19a2 2 0 004 0" />
        </g>
        <g *ngSwitchCase="'shield'">
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
        </g>
        <g *ngSwitchCase="'target'">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="12" cy="12" r="1" />
        </g>
        <g *ngSwitchCase="'dice'">
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <circle cx="9" cy="9" r="1" />
          <circle cx="15" cy="15" r="1" />
          <circle cx="12" cy="12" r="1" />
        </g>
        <g *ngSwitchCase="'pulse'">
          <path d="M3 12h4l2-6 4 12 2-6h6" />
        </g>
        <g *ngSwitchCase="'globe'">
          <circle cx="12" cy="12" r="8" />
          <path d="M4 12h16M12 4c2.5 3 2.5 13 0 16M12 4c-2.5 3-2.5 13 0 16" />
        </g>
        <g *ngSwitchCase="'flame'">
          <path d="M12 3c4 4 6 6.5 6 10a6 6 0 01-12 0c0-2 1-3.5 2.5-5 .5 1.5 1.5 2 2.5 2 0-3 .5-5 1-7z" />
        </g>
        <g *ngSwitchCase="'file-text'">
          <path d="M13 3H7a1 1 0 00-1 1v16a1 1 0 001 1h10a1 1 0 001-1V8l-5-5z" />
          <path d="M13 3v5h5M9 13h6M9 17h4" />
        </g>
        <g *ngSwitchCase="'clock'">
          <circle cx="12" cy="12" r="8" />
          <path d="M12 7v5l3 2" />
        </g>
        <g *ngSwitchCase="'party'">
          <path d="M4 20l5-13 8 8-13 5z" />
          <path d="M14 4v2M18 6l1.5-1.5M19 11h2" />
        </g>
        <g *ngSwitchCase="'crystal-ball'">
          <circle cx="12" cy="10" r="6" />
          <path d="M7 19h10M9 16l-1 3M15 16l1 3" />
        </g>
        <g *ngSwitchCase="'chevron-left'"><path d="M15 5l-7 7 7 7" /></g>
        <g *ngSwitchCase="'chevron-right'"><path d="M9 5l7 7-7 7" /></g>
        <g *ngSwitchCase="'chevron-down'"><path d="M5 9l7 7 7-7" /></g>
        <g *ngSwitchCase="'arrow-right'"><path d="M4 12h15M14 7l5 5-5 5" /></g>
        <g *ngSwitchCase="'arrow-up'"><path d="M12 20V5M7 10l5-5 5 5" /></g>
        <g *ngSwitchCase="'menu'"><path d="M4 7h16M4 12h16M4 17h16" /></g>
        <g *ngSwitchCase="'sun'">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" />
        </g>
        <g *ngSwitchCase="'moon'"><path d="M20 14A8 8 0 019.5 3.5 8.5 8.5 0 1020 14z" /></g>
        <g *ngSwitchCase="'star'">
          <path d="M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8L12 4z" />
        </g>

        <!-- Anything unmapped: a visible placeholder, so a missing name is obvious in
             review rather than silently rendering nothing. -->
        <g *ngSwitchDefault>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v5M12 16v.5" />
        </g>
      </ng-container>
    </svg>
  `,
  styles: [
    `
      /*
       * Block, with the parent aligning it, rather than inline. An inline SVG sits on the
       * text baseline and inherits line-height, which is the other half of why emoji never
       * lined up. Taking it out of the text flow entirely means alignment is decided by
       * flexbox rather than by font metrics.
       *
       * (No backticks in this comment: it lives inside a template literal, and one would
       * end the string.)
       */
      .icon {
        display: block;
        flex-shrink: 0;
      }
    `
  ]
})
export class IconComponent {
  @Input({ required: true }) name!: string;

  /** Matches the type scale rather than inventing a second one. */
  @Input() size: 'sm' | 'md' | 'lg' = 'md';

  get pixelSize(): number {
    if (this.size === 'sm') return 14;
    return this.size === 'lg' ? 22 : 16;
  }

  /**
   * Thinner strokes on larger icons.
   *
   * A constant width looks heavy when scaled up and disappears when scaled down, because
   * stroke width is absolute while the shape is not.
   */
  get strokeWidth(): number {
    if (this.size === 'sm') return 2;
    return this.size === 'lg' ? 1.6 : 1.8;
  }
}
