import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BurndownPoint, Sprint } from '../models';
import { todayKey } from '../core/date.utils';
import { CapacityApiService } from '../capacity-api.service';
import { NotificationService } from '../core/notification.service';
import { ConfirmService } from '../core/confirm.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-burndown',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedSprint">
      <p class="muted">Select a sprint to view burndown chart.</p>
    </section>
    <section class="card" *ngIf="selectedSprint">
      <h2><app-icon name="flame" /> Burndown Chart — {{ selectedSprint.name }}</h2>
      <p class="muted">Track remaining work over the sprint timeline.</p>
      <div class="field-row">
        <label
          >Today's remaining points<input type="number" min="0" [(ngModel)]="burndownTodayValue"
        /></label>
        <button (click)="logPoint()">📌 Log Today's Point</button>
        <button (click)="clearAll()" class="secondary">Clear</button>
      </div>
      <div class="chart-container">
        <svg
          [attr.viewBox]="'0 0 600 300'"
          class="burndown-svg"
          *ngIf="burndownPoints().length > 0"
          role="img"
          [attr.aria-label]="chartSummary()"
        >
          <line
            *ngFor="let y of [0, 75, 150, 225, 300]"
            [attr.x1]="50"
            [attr.y1]="y"
            [attr.x2]="600"
            [attr.y2]="y"
            class="grid-line"
          />
          <text *ngFor="let v of yLabels()" [attr.x]="40" [attr.y]="v.y" class="axis-label" text-anchor="end">
            {{ v.label }}
          </text>
          <line [attr.x1]="50" [attr.y1]="10" [attr.x2]="590" [attr.y2]="290" class="ideal-line" />
          <polyline [attr.points]="actualPath()" class="actual-line" />
          <circle
            *ngFor="let p of chartPoints()"
            [attr.cx]="p.x"
            [attr.cy]="p.y"
            [attr.r]="4"
            class="data-point"
          />
          <line x1="450" y1="20" x2="480" y2="20" class="ideal-line" />
          <text x="485" y="24" class="axis-label">Ideal</text>
          <line x1="450" y1="40" x2="480" y2="40" class="actual-line" />
          <text x="485" y="44" class="axis-label">Actual</text>
        </svg>
        <p class="muted" *ngIf="burndownPoints().length === 0">
          No data yet. Log today's remaining points to start tracking.
        </p>
      </div>
      <h3 style="margin-top: 20px;">Burndown Log</h3>
      <table *ngIf="burndownPoints().length > 0">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col" class="col-numeric">Remaining</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let p of burndownPoints()">
            <th scope="row" class="nowrap">{{ p.date | date: 'EEE d MMM' }}</th>
            <td class="col-numeric">{{ p.remainingPoints | number: '1.0-1' }}</td>
            <td>
              <button
                (click)="removePoint(p)"
                class="small danger"
                [attr.aria-label]="'Delete the point for ' + p.date"
              >
                <span aria-hidden="true">🗑️</span>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  `,
  styles: [
    `
      .col-numeric {
        text-align: right;
      }

      .nowrap {
        white-space: nowrap;
      }

      tbody th[scope='row'] {
        text-align: left;
        font-weight: var(--weight-semibold);
      }
    `
  ]
})
export class BurndownComponent implements OnChanges {
  private readonly api = inject(CapacityApiService);
  private readonly notifications = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);

  @Input() selectedSprint: Sprint | null = null;
  @Output() pointLogged = new EventEmitter<{ date: string; value: number }>();

  burndownTodayValue = 0;

  private points: BurndownPoint[] = [];

  /** One sentence standing in for the graphic, which is all `role="img"` exposes. */
  chartSummary(): string {
    const points = this.points;
    if (points.length === 0) {
      return 'Burndown chart with no data.';
    }
    const first = points[0];
    const last = points[points.length - 1];
    return (
      `Burndown for ${this.selectedSprint?.name ?? 'this sprint'}: ` +
      `${points.length} points recorded, from ${first.remainingPoints} remaining on ${first.date} ` +
      `to ${last.remainingPoints} remaining on ${last.date}.`
    );
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedSprint']) {
      this.load();
    }
  }

  /**
   * The stored history for this sprint.
   *
   * It used to be read from `localStorage` on every change detection pass, which meant
   * the chart only ever showed what this browser had logged.
   */
  burndownPoints(): BurndownPoint[] {
    return this.points;
  }

  private load(): void {
    this.points = [];
    if (!this.selectedSprint) {
      return;
    }
    this.api.listBurndown(this.selectedSprint.id).subscribe({
      next: (points) => (this.points = points),
      error: () => this.notifications.error('Could not load the burndown history')
    });
  }

  logPoint(): void {
    if (!this.selectedSprint) {
      return;
    }
    const today = todayKey();
    this.api.recordBurndown(this.selectedSprint.id, today, this.burndownTodayValue).subscribe({
      next: () => {
        this.load();
        this.pointLogged.emit({ date: today, value: this.burndownTodayValue });
      }
    });
  }

  removePoint(point: BurndownPoint): void {
    this.api.deleteBurndownPoint(point.id).subscribe({ next: () => this.load() });
  }

  clearAll(): void {
    const sprint = this.selectedSprint;
    if (!sprint) {
      return;
    }
    this.confirm
      .ask({
        title: 'Clear the burndown history?',
        message: `Every recorded point for ${sprint.name} will be deleted.`,
        detail: 'The chart is rebuilt from these points, so the sprint loses its trend line.',
        confirmLabel: 'Clear history'
      })
      .subscribe(() => this.api.clearBurndown(sprint.id).subscribe({ next: () => this.load() }));
  }

  actualPath(): string {
    return this.chartPoints()
      .map((point) => `${point.x},${point.y}`)
      .join(' ');
  }

  chartPoints(): Array<{ x: number; y: number }> {
    const points = this.burndownPoints();
    if (!points.length) {
      return [];
    }
    const max = Math.max(...points.map((p) => p.remainingPoints), 1);
    return points.map((point, index) => ({
      x: 50 + (index / Math.max(points.length - 1, 1)) * 540,
      y: 10 + (1 - point.remainingPoints / max) * 280
    }));
  }

  yLabels(): Array<{ y: number; label: string }> {
    const max = Math.max(...this.burndownPoints().map((p) => p.remainingPoints), 10);
    return [
      { y: 14, label: String(Math.round(max)) },
      { y: 79, label: String(Math.round(max * 0.75)) },
      { y: 154, label: String(Math.round(max * 0.5)) },
      { y: 229, label: String(Math.round(max * 0.25)) },
      { y: 294, label: '0' }
    ];
  }
}
