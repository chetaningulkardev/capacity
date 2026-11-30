import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { LeaveTodayRow, Sprint, SprintCapacity, Team } from '../models';
import { SkeletonComponent } from '../shared/skeleton.component';
import { IconComponent } from '../shared/icon.component';

/**
 * The landing page.
 *
 * The rewrite was about three things the previous version got wrong rather than about
 * appearance:
 *
 *   * the KPI tiles were `div`s with click handlers, so a keyboard user could neither
 *     reach nor activate them — they are buttons now;
 *   * the capacity bars conveyed their value only as a width, so a screen reader was
 *     told nothing at all — they are progressbars carrying real values now;
 *   * "Loading leave data…" replaced the table wholesale, so the page jumped when the
 *     data landed — a skeleton of the right shape holds the space instead.
 *
 * Emoji are kept, because they are part of this product's voice, but each one is
 * `aria-hidden` and paired with text. They decorate a label; they are never the label.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, SkeletonComponent, IconComponent],
  template: `
    <div class="dashboard">
      <section class="hero card">
        <div class="hero-copy">
          <p class="eyebrow">Welcome back</p>
          <h1>Capacity Planning Dashboard</h1>
          <p class="muted">
            <ng-container *ngIf="selectedTeam; else noTeamContext">
              Showing <strong>{{ selectedTeam.name }}</strong>
              <ng-container *ngIf="selectedSprint">
                · <strong>{{ selectedSprint.name }}</strong>
              </ng-container>
            </ng-container>
            <ng-template #noTeamContext>
              Select a team to see its capacity, sprints and commitments.
            </ng-template>
          </p>
        </div>
        <div class="hero-actions">
          <button (click)="navigate.emit('teams')">Manage teams</button>
          <button class="secondary" (click)="navigate.emit('capacity-sheet')">Capacity sheet</button>
        </div>
      </section>

      <!--
        Buttons, not clickable divs. The previous tiles could not be reached by keyboard,
        which is the most common way a dashboard quietly excludes people.
      -->
      <div class="kpi-grid">
        <button type="button" class="kpi kpi-button" (click)="navigate.emit('teams')">
          <span class="kpi-title"><app-icon name="users" /> Teams</span>
          <span class="kpi-value">{{ teams.length }}</span>
          <span class="kpi-sub">Manage teams</span>
        </button>

        <button type="button" class="kpi kpi-button" (click)="navigate.emit('members')">
          <span class="kpi-title"><app-icon name="user" /> Members</span>
          <span class="kpi-value">{{ membersCount }}</span>
          <span class="kpi-sub">{{ selectedTeam ? selectedTeam.name : 'No team selected' }}</span>
        </button>

        <button type="button" class="kpi kpi-button" (click)="navigate.emit('sprints')">
          <span class="kpi-title"><app-icon name="sprint" /> Active sprints</span>
          <span class="kpi-value">{{ activeSprintCount() }}</span>
          <span class="kpi-sub">{{ sprints.length }} total</span>
        </button>

        <!--
          Not a button: there is nowhere useful to send someone from here. The status word
          carries the meaning, so it survives without the colour.
        -->
        <div
          class="kpi kpi-health"
          [class.health-green]="dashboardHealth() === 'healthy'"
          [class.health-yellow]="dashboardHealth() === 'warning'"
          [class.health-red]="dashboardHealth() === 'critical'"
        >
          <span class="kpi-title"
            ><span aria-hidden="true">{{ healthEmoji() }}</span> Capacity health</span
          >
          <span class="kpi-value">{{ dashboardHealth() | titlecase }}</span>
          <span class="kpi-sub">{{ healthMessage() }}</span>
        </div>
      </div>

      <section class="card" *ngIf="selectedSprint">
        <div class="section-header">
          <div>
            <h2 class="section-title"><app-icon name="target" /> {{ selectedSprint.name }}</h2>
            <p class="muted small">
              {{ selectedSprint.goal ? 'Goal: ' + selectedSprint.goal : 'No goal recorded yet.' }}
            </p>
          </div>
          <span class="status-badge" [ngClass]="'status-' + sprintStatus(selectedSprint.id)">
            {{ sprintStatus(selectedSprint.id) | titlecase }}
          </span>
        </div>

        <!--
          Each bar reports its own value. A width alone tells a screen reader nothing, and
          "80 of 120 hours" is the entire point of the chart.
        -->
        <div class="capacity-bars" *ngIf="capacity">
          <div class="capacity-bar-item">
            <div class="bar-label">
              <span>Effective capacity</span>
              <strong>{{ capacity.totalEffectiveHours | number: '1.0-1' }}h</strong>
            </div>
            <div
              class="bar-track"
              role="progressbar"
              [attr.aria-valuenow]="capacity.totalEffectiveHours"
              [attr.aria-valuemin]="0"
              [attr.aria-valuemax]="capacity.totalGrossHours"
              [attr.aria-label]="
                'Effective capacity: ' +
                capacity.totalEffectiveHours +
                ' of ' +
                capacity.totalGrossHours +
                ' gross hours'
              "
            >
              <div class="bar-fill effective" [style.width.%]="utilizationRate()"></div>
            </div>
          </div>

          <div class="capacity-bar-item">
            <div class="bar-label">
              <span>Net capacity</span>
              <strong>{{ capacity.totalNetHours | number: '1.0-1' }}h</strong>
            </div>
            <div
              class="bar-track"
              role="progressbar"
              [attr.aria-valuenow]="capacity.totalNetHours"
              [attr.aria-valuemin]="0"
              [attr.aria-valuemax]="capacity.totalGrossHours"
              [attr.aria-label]="
                'Net capacity: ' + capacity.totalNetHours + ' of ' + capacity.totalGrossHours + ' gross hours'
              "
            >
              <div class="bar-fill net" [style.width.%]="netRate()"></div>
            </div>
          </div>

          <div class="capacity-bar-item">
            <div class="bar-label">
              <span>Gross capacity</span>
              <strong>{{ capacity.totalGrossHours | number: '1.0-1' }}h</strong>
            </div>
            <!-- The baseline the other two are measured against, so it is decoration. -->
            <div class="bar-track" aria-hidden="true">
              <div class="bar-fill gross"></div>
            </div>
          </div>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <h2 class="section-title"><app-icon name="clipboard" /> Recent teams</h2>

          <div class="table-scroll" *ngIf="teams.length > 0">
            <table>
              <caption class="visually-hidden">
                The five most recently added teams
              </caption>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col" class="col-action">Action</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let team of teams.slice(0, 5)">
                  <td>{{ team.name }}</td>
                  <td class="col-action">
                    <!-- The team name is in the label, so the purpose survives out of context. -->
                    <button
                      class="small secondary"
                      (click)="quickSelectTeam.emit(team.id)"
                      [attr.aria-label]="'View ' + team.name"
                    >
                      View
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="empty-state" *ngIf="teams.length === 0">
            <p class="empty-icon" aria-hidden="true">📋</p>
            <p class="muted">No teams yet. A team is where members and sprints live.</p>
            <button (click)="navigate.emit('teams')">Create your first team</button>
          </div>
        </section>

        <section class="card">
          <h2 class="section-title"><app-icon name="sprint" /> Recent sprints</h2>

          <div class="table-scroll" *ngIf="sprints.length > 0">
            <table>
              <caption class="visually-hidden">
                The five most recent sprints for the selected team
              </caption>
              <thead>
                <tr>
                  <th scope="col">Sprint</th>
                  <th scope="col">Status</th>
                  <th scope="col">Period</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let sprint of sprints.slice(0, 5)">
                  <td>{{ sprint.name }}</td>
                  <td>
                    <span class="status-badge" [ngClass]="'status-' + sprintStatus(sprint.id)">
                      {{ sprintStatus(sprint.id) | titlecase }}
                    </span>
                  </td>
                  <!-- Readable dates; the raw ISO strings were a database detail on screen. -->
                  <td class="small nowrap">
                    {{ sprint.startDate | date: 'd MMM' }} – {{ sprint.endDate | date: 'd MMM y' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="empty-state" *ngIf="sprints.length === 0">
            <p class="empty-icon" aria-hidden="true">🏃</p>
            <p class="muted">
              {{ selectedTeam ? 'No sprints in ' + selectedTeam.name : 'Select a team to see its sprints' }}.
            </p>
            <button *ngIf="selectedTeam" (click)="navigate.emit('sprints')">Create a sprint</button>
          </div>
        </section>
      </div>

      <section class="card">
        <div class="section-header">
          <h2 class="section-title"><span aria-hidden="true">🏖️</span> On leave today</h2>
          <span class="muted small">{{ todayDateKey | date: 'EEEE d MMMM y' }}</span>
        </div>

        <!--
          A skeleton in the table's own shape rather than a line of text: the layout stops
          jumping when the data lands, and the wait reads as progress.
        -->
        <app-skeleton *ngIf="todayLeaveLoading" [rows]="3" message="Loading today's leave." />

        <div class="table-scroll" *ngIf="!todayLeaveLoading && todayLeaveRows.length > 0">
          <table>
            <thead>
              <tr>
                <th scope="col">Team</th>
                <th scope="col">Member</th>
                <th scope="col">Sprint</th>
                <th scope="col" class="col-numeric">Hours</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of todayLeaveRows">
                <td>{{ row.teamName }}</td>
                <td>
                  <strong>{{ row.memberName }}</strong>
                </td>
                <td>{{ row.sprintName }}</td>
                <td class="col-numeric">{{ row.hours | number: '1.0-1' }}h</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="empty-state" *ngIf="!todayLeaveLoading && todayLeaveRows.length === 0">
          <p class="empty-icon" aria-hidden="true">☀️</p>
          <p class="muted">Everyone is in today.</p>
        </div>
      </section>
    </div>
  `,
  styles: [
    `
      /* Every value here comes from the token layer; nothing is invented locally. */
      .dashboard {
        display: grid;
        gap: var(--space-4);
      }

      .hero {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: var(--space-4);
        flex-wrap: wrap;
      }

      .hero-copy h1 {
        margin: var(--space-1) 0 var(--space-2);
        font-size: var(--text-2xl);
        line-height: var(--leading-tight);
      }

      .hero-actions {
        display: flex;
        gap: var(--space-2);
        flex-wrap: wrap;
      }

      .section-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: var(--space-3);
        flex-wrap: wrap;
        margin-bottom: var(--space-3);
      }

      .section-title {
        margin: 0 0 var(--space-2);
        font-size: var(--text-lg);
        font-weight: var(--weight-semibold);
      }

      /* A tile is a button now, so the browser's own defaults have to be undone. */
      .kpi-button {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-1);
        text-align: left;
        width: 100%;
        background: var(--card);
        color: var(--text);
        border: 1px solid var(--border);
        cursor: pointer;
        transition:
          transform var(--transition-fast),
          box-shadow var(--transition-fast),
          border-color var(--transition-fast);
      }

      .kpi-button:hover {
        background: var(--card);
        border-color: var(--primary);
        box-shadow: var(--shadow-md);
        transform: translateY(-1px);
      }

      .kpi-health {
        display: flex;
        flex-direction: column;
        gap: var(--space-1);
      }

      .kpi-title {
        font-size: var(--text-sm);
        color: var(--muted);
        font-weight: var(--weight-medium);
      }

      .kpi-value {
        font-size: var(--text-2xl);
        font-weight: var(--weight-bold);
        line-height: var(--leading-tight);
      }

      .kpi-sub {
        font-size: var(--text-xs);
        color: var(--text-subtle);
      }

      .capacity-bars {
        display: grid;
        gap: var(--space-3);
      }

      .bar-label {
        display: flex;
        justify-content: space-between;
        font-size: var(--text-sm);
        margin-bottom: var(--space-1);
      }

      .bar-fill.gross {
        width: 100%;
      }

      /* A table that cannot shrink should scroll rather than break the page. */
      .table-scroll {
        overflow-x: auto;
      }

      .col-numeric {
        text-align: right;
      }

      .col-action {
        width: 1%;
        white-space: nowrap;
      }

      .nowrap {
        white-space: nowrap;
      }

      .empty-state {
        text-align: center;
        padding: var(--space-6) var(--space-4);
      }

      .empty-icon {
        font-size: var(--text-2xl);
        margin: 0 0 var(--space-2);
      }

      .empty-state button {
        margin-top: var(--space-3);
      }

      /* Available to screen readers, invisible on screen. */

      @media (max-width: 720px) {
        .hero-actions {
          width: 100%;
        }

        .hero-actions button {
          flex: 1;
        }
      }
    `
  ]
})
export class DashboardComponent {
  @Input() teams: Team[] = [];
  @Input() sprints: Sprint[] = [];
  @Input() selectedTeam: Team | null = null;
  @Input() selectedSprint: Sprint | null = null;
  @Input() capacity: SprintCapacity | null = null;
  @Input() membersCount = 0;
  @Input() todayDateKey = '';
  @Input() todayLeaveLoading = false;
  @Input() todayLeaveRows: LeaveTodayRow[] = [];

  @Output() navigate = new EventEmitter<string>();
  @Output() quickSelectTeam = new EventEmitter<number>();

  /*
   * These were seven `@Input()` callbacks, each passed in as `method.bind(this)` from the
   * shell. That bound the dashboard to one particular parent — it could not be rendered
   * anywhere else, or in a test, without reconstructing seven functions — and it was the
   * single thing keeping this page from becoming a routed component.
   *
   * Every one of them is a pure derivation of `sprints` and `capacity`, both of which are
   * already inputs, so they belong here.
   */

  activeSprintCount(): number {
    return this.sprints.filter((sprint) => this.sprintStatus(sprint.id) === 'active').length;
  }

  /** The label this page shows for a sprint's state, which is not the server's wording. */
  sprintStatus(sprintId: number): string {
    const status = this.sprints.find((sprint) => sprint.id === sprintId)?.status ?? 'PLANNING';
    return status === 'CLOSED' ? 'completed' : status.toLowerCase();
  }

  /** Share of gross hours that survives as effective hours, as a percentage. */
  utilizationRate(): number {
    if (!this.capacity || this.capacity.totalGrossHours === 0) {
      return 0;
    }
    return (this.capacity.totalEffectiveHours / this.capacity.totalGrossHours) * 100;
  }

  /** Share of gross hours left after leave, holidays, ceremonies and reserved time. */
  netRate(): number {
    if (!this.capacity || this.capacity.totalGrossHours === 0) {
      return 0;
    }
    return (this.capacity.totalNetHours / this.capacity.totalGrossHours) * 100;
  }

  dashboardHealth(): string {
    if (!this.capacity) {
      return 'unknown';
    }
    const utilization = this.utilizationRate();
    if (utilization >= 70) {
      return 'healthy';
    }
    return utilization >= 50 ? 'warning' : 'critical';
  }

  healthEmoji(): string {
    const health = this.dashboardHealth();
    if (health === 'healthy') return '💚';
    if (health === 'warning') return '⚠️';
    return health === 'critical' ? '🔴' : '⚪';
  }

  healthMessage(): string {
    const health = this.dashboardHealth();
    if (health === 'unknown') return 'Select a sprint';
    if (health === 'healthy') return 'On track';
    return health === 'warning' ? 'Review overhead' : 'High overhead';
  }
}
