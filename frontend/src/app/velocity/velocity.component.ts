import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { Sprint, StorySummary } from '../models';
import { IconComponent } from '../shared/icon.component';

/** One sprint's committed and delivered totals, as the chart and table both read them. */
interface VelocityPoint {
  sprintId: number;
  sprint: string;
  committed: number;
  delivered: number;
}

/** The geometry of one sprint's pair of bars. */
interface VelocityBar {
  x: number;
  width: number;
  committedY: number;
  committedH: number;
  deliveredY: number;
  deliveredH: number;
  label: string;
}

/**
 * Sprint-over-sprint velocity.
 *
 * The chart was an SVG with no accessible alternative at all: a screen reader was handed
 * a graphic and a scattering of disconnected axis numbers, so the figures the page exists
 * to communicate were simply unavailable. It is `role="img"` with a one-line summary now,
 * and the same data is published as a real table — visible to everyone, because a reader
 * who wants the exact numbers rather than the shape is not necessarily using a screen
 * reader.
 *
 * The empty-state copy was also out of date. It read "set committed/delivered points on
 * each sprint", which stopped being possible when those totals became derived from the
 * sprint's stories; it told people to do something the product no longer offers.
 */
@Component({
  selector: 'app-velocity',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="card">
      <h2 class="section-title"><app-icon name="chart-line" /> Velocity trend</h2>
      <p class="muted">Sprint-over-sprint delivery, used to forecast what the team can take on next.</p>

      <div class="empty-state" *ngIf="!sprints.length">
        <p class="empty-icon" aria-hidden="true">📈</p>
        <p class="muted">Select a team with sprints to see its velocity.</p>
      </div>

      <ng-container *ngIf="sprints.length > 0">
        <dl class="kpi-grid">
          <div class="kpi">
            <dt class="kpi-title">Average velocity</dt>
            <dd class="kpi-value">{{ avgVelocity() | number: '1.0-0' }} pts</dd>
          </div>
          <div class="kpi">
            <dt class="kpi-title">Last three sprints</dt>
            <dd class="kpi-value">{{ rollingAvg(3) | number: '1.0-0' }} pts</dd>
          </div>
          <div class="kpi">
            <dt class="kpi-title">Best sprint</dt>
            <dd class="kpi-value">{{ bestVelocity() | number: '1.0-0' }} pts</dd>
          </div>
          <div class="kpi">
            <dt class="kpi-title">Predictability</dt>
            <dd class="kpi-value">{{ predictability() | number: '1.0-0' }}%</dd>
            <dd class="kpi-sub">Sprints delivering at least 80% of what they committed</dd>
          </div>
        </dl>

        <ng-container *ngIf="chartData().length > 0">
          <div class="chart-container">
            <!--
              role="img" with a summary: without it a screen reader walks the individual
              <text> nodes and reads a meaningless run of axis numbers.
            -->
            <svg viewBox="0 0 700 320" class="burndown-svg" role="img" [attr.aria-label]="chartSummary()">
              <line
                *ngFor="let y of [10, 80, 150, 220, 290]"
                [attr.x1]="60"
                [attr.y1]="y"
                [attr.x2]="690"
                [attr.y2]="y"
                class="grid-line"
              />
              <text
                *ngFor="let tick of yLabels()"
                [attr.x]="50"
                [attr.y]="tick.y"
                class="axis-label"
                text-anchor="end"
              >
                {{ tick.label }}
              </text>
              <g *ngFor="let bar of bars()">
                <rect
                  [attr.x]="bar.x"
                  [attr.y]="bar.committedY"
                  [attr.width]="bar.width"
                  [attr.height]="bar.committedH"
                  class="bar-committed"
                />
                <rect
                  [attr.x]="bar.x + bar.width + 2"
                  [attr.y]="bar.deliveredY"
                  [attr.width]="bar.width"
                  [attr.height]="bar.deliveredH"
                  class="bar-delivered"
                />
                <text [attr.x]="bar.x + bar.width" [attr.y]="305" class="axis-label" text-anchor="middle">
                  {{ bar.label }}
                </text>
              </g>
              <rect x="540" y="14" width="14" height="14" class="bar-committed" />
              <text x="560" y="25" class="axis-label">Committed</text>
              <rect x="540" y="34" width="14" height="14" class="bar-delivered" />
              <text x="560" y="45" class="axis-label">Delivered</text>
            </svg>
          </div>

          <!--
            The same figures as a table. Axis labels are truncated to fit the chart, so
            this is also the only place the full sprint names appear.
          -->
          <details class="chart-data">
            <summary>Show the figures behind this chart</summary>
            <div class="table-scroll">
              <table>
                <caption class="visually-hidden">
                  Committed and delivered story points per sprint
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Sprint</th>
                    <th scope="col" class="col-numeric">Committed</th>
                    <th scope="col" class="col-numeric">Delivered</th>
                    <th scope="col" class="col-numeric">Velocity</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let point of chartData()">
                    <th scope="row">{{ point.sprint }}</th>
                    <td class="col-numeric">{{ point.committed | number: '1.0-1' }}</td>
                    <td class="col-numeric">{{ point.delivered | number: '1.0-1' }}</td>
                    <td class="col-numeric">{{ getVelocity(point.sprintId) | number: '1.0-0' }}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        </ng-container>

        <div class="empty-state" *ngIf="chartData().length === 0">
          <p class="empty-icon" aria-hidden="true">📈</p>
          <!-- Was "set committed/delivered points on each sprint", which is no longer a thing. -->
          <p class="muted">
            No velocity yet. Committed and delivered points are derived from each sprint's stories, so add
            stories to a sprint to see a trend here.
          </p>
        </div>
      </ng-container>
    </section>
  `,
  styles: [
    `
      .section-title {
        margin: 0 0 var(--space-2);
        font-size: var(--text-lg);
        font-weight: var(--weight-semibold);
      }

      .kpi-title {
        font-size: var(--text-sm);
        color: var(--muted);
        font-weight: var(--weight-medium);
      }

      .kpi-value {
        margin: var(--space-1) 0 0;
        font-size: var(--text-xl);
        font-weight: var(--weight-bold);
      }

      .kpi-sub {
        margin: var(--space-1) 0 0;
        font-size: var(--text-xs);
        color: var(--text-subtle);
      }

      .chart-data {
        margin-top: var(--space-4);
      }

      .chart-data summary {
        cursor: pointer;
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
        padding: var(--space-2) 0;
      }

      .table-scroll {
        overflow-x: auto;
      }

      tbody th[scope='row'] {
        text-align: left;
        font-weight: var(--weight-semibold);
      }

      .col-numeric {
        text-align: right;
      }

      .empty-state {
        text-align: center;
        padding: var(--space-6) var(--space-4);
      }

      .empty-icon {
        font-size: var(--text-2xl);
        margin: 0 0 var(--space-2);
      }
    `
  ]
})
export class VelocityComponent {
  @Input() sprints: Sprint[] = [];

  /**
   * Server-derived totals per sprint id.
   *
   * Derived from the stories themselves rather than typed in, which is what stops the
   * velocity chart disagreeing with the backlog it summarises.
   */
  @Input() summaries: Record<number, StorySummary> = {};

  getCommitted(id: number): number {
    return this.summaries[id]?.committedPoints ?? 0;
  }

  getDelivered(id: number): number {
    return this.summaries[id]?.deliveredPoints ?? 0;
  }

  getVelocity(id: number): number {
    const committed = this.getCommitted(id);
    return committed > 0 ? Math.round((this.getDelivered(id) / committed) * 100) : 0;
  }

  avgVelocity(): number {
    const withCommitment = this.sprints.filter((sprint) => this.getCommitted(sprint.id) > 0);
    return withCommitment.length
      ? withCommitment.reduce((sum, sprint) => sum + this.getDelivered(sprint.id), 0) / withCommitment.length
      : 0;
  }

  rollingAvg(count: number): number {
    const recent = this.sprints.slice(-count).filter((sprint) => this.getCommitted(sprint.id) > 0);
    return recent.length
      ? recent.reduce((sum, sprint) => sum + this.getDelivered(sprint.id), 0) / recent.length
      : 0;
  }

  bestVelocity(): number {
    return this.sprints.reduce((max, sprint) => Math.max(max, this.getDelivered(sprint.id)), 0);
  }

  /** The share of sprints that delivered at least 80% of what they committed to. */
  predictability(): number {
    const withCommitment = this.sprints.filter((sprint) => this.getCommitted(sprint.id) > 0);
    if (!withCommitment.length) {
      return 0;
    }
    const onTarget = withCommitment.filter((sprint) => this.getVelocity(sprint.id) >= 80).length;
    return (onTarget / withCommitment.length) * 100;
  }

  chartData(): VelocityPoint[] {
    return this.sprints
      .filter((sprint) => this.getCommitted(sprint.id) > 0)
      .map((sprint) => ({
        sprintId: sprint.id,
        sprint: sprint.name,
        committed: this.getCommitted(sprint.id),
        delivered: this.getDelivered(sprint.id)
      }));
  }

  /** One sentence standing in for the graphic, which is all `role="img"` exposes. */
  chartSummary(): string {
    const data = this.chartData();
    if (data.length === 0) {
      return 'Velocity chart with no data.';
    }
    const first = data[0];
    const last = data[data.length - 1];
    return (
      `Bar chart of committed against delivered story points across ${data.length} sprints, ` +
      `from ${first.sprint} (${first.committed} committed, ${first.delivered} delivered) ` +
      `to ${last.sprint} (${last.committed} committed, ${last.delivered} delivered). ` +
      `Average delivered ${Math.round(this.avgVelocity())} points.`
    );
  }

  yLabels(): Array<{ y: number; label: string }> {
    const max = this.chartMax();
    return [
      { y: 14, label: String(Math.round(max)) },
      { y: 84, label: String(Math.round(max * 0.75)) },
      { y: 154, label: String(Math.round(max * 0.5)) },
      { y: 224, label: String(Math.round(max * 0.25)) },
      { y: 294, label: '0' }
    ];
  }

  bars(): VelocityBar[] {
    const data = this.chartData();
    const max = this.chartMax();
    const chartHeight = 280;
    const baseY = 290;
    const slotWidth = 600 / Math.max(data.length, 1);
    const barWidth = Math.min(slotWidth / 3, 40);

    return data.map((point, index) => {
      const committedH = (point.committed / max) * chartHeight;
      const deliveredH = (point.delivered / max) * chartHeight;
      return {
        x: 70 + index * slotWidth + (slotWidth - barWidth * 2 - 2) / 2,
        width: barWidth,
        committedY: baseY - committedH,
        committedH,
        deliveredY: baseY - deliveredH,
        deliveredH,
        // Truncated to fit the axis; the table below carries the full name.
        label: point.sprint.substring(0, 8)
      };
    });
  }

  /** Floored at 10 so a team with tiny numbers still gets a readable axis. */
  private chartMax(): number {
    const data = this.chartData();
    return Math.max(...data.map((point) => Math.max(point.committed, point.delivered)), 10);
  }
}
