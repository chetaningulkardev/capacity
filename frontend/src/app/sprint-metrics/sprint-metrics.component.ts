import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { Member, Sprint, StorySummary } from '../models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-sprint-metrics',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="card">
      <h2><app-icon name="chart-bar" /> Sprint Metrics & Velocity</h2>
      <p class="muted" *ngIf="!sprints.length">No sprints to analyze.</p>
      <div *ngIf="sprints.length > 0">
        <div class="kpi-grid">
          <div class="kpi">
            <p class="kpi-title">Avg Velocity</p>
            <p class="kpi-value">{{ avgVelocity() | number: '1.0-0' }} pts</p>
          </div>
          <div class="kpi">
            <p class="kpi-title">Avg Commitment Hit</p>
            <p class="kpi-value">{{ avgCommitmentHit() | number: '1.0-0' }}%</p>
          </div>
          <div class="kpi">
            <p class="kpi-title">Total Sprints</p>
            <p class="kpi-value">{{ sprints.length }}</p>
          </div>
          <div class="kpi">
            <p class="kpi-title">Active</p>
            <p class="kpi-value">{{ activeSprintCount() }}</p>
          </div>
        </div>
        <div class="member-card-grid" style="margin-top: 14px;">
          <div class="member-card" *ngFor="let s of sprints">
            <h3>{{ s.name }}</h3>
            <div class="member-stat">
              <span>Sprint Capacity:</span> <strong>{{ sprintCapacitySP(s) }} SP</strong>
            </div>
            <div class="member-stat">
              <span>Total SP in Sprint:</span> <strong>{{ totalSPInSprint(s.id) }} SP</strong>
            </div>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th scope="col">Sprint</th>
              <th scope="col">Status</th>
              <th scope="col">Period</th>
              <th scope="col">Goal</th>
              <th scope="col">Committed</th>
              <th scope="col">Delivered</th>
              <th scope="col">Velocity</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let s of sprints">
              <td>
                <strong>{{ s.name }}</strong>
              </td>
              <td>
                <span class="status-badge" [ngClass]="'status-' + getStatus(s.id)">{{
                  getStatus(s.id)
                }}</span>
              </td>
              <td class="small">{{ s.startDate }} → {{ s.endDate }}</td>
              <td class="small">{{ getGoal(s.id) || '—' }}</td>
              <td>{{ getCommitted(s.id) }} pts</td>
              <td>{{ getDelivered(s.id) }} pts</td>
              <td>
                <strong [ngClass]="velocityClass(s.id)">{{ getVelocity(s.id) }}%</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  `
})
export class SprintMetricsComponent {
  @Input() sprints: Sprint[] = [];
  @Input() members: Member[] = [];
  @Input() hoursPerSP = 8;
  /** Server-derived story totals per sprint id. */
  @Input() summaries: Record<number, StorySummary> = {};

  /** Lower-cased so the existing status badges keep working; CLOSED reads as "completed". */
  getStatus(id: number): string {
    const status = this.sprints.find((sprint) => sprint.id === id)?.status ?? 'PLANNING';
    return status === 'CLOSED' ? 'completed' : status.toLowerCase();
  }
  getGoal(id: number): string {
    return this.sprints.find((sprint) => sprint.id === id)?.goal ?? '';
  }
  getCommitted(id: number): number {
    return this.summaries[id]?.committedPoints ?? 0;
  }
  getDelivered(id: number): number {
    return this.summaries[id]?.deliveredPoints ?? 0;
  }
  getVelocity(id: number): number {
    const c = this.getCommitted(id);
    const d = this.getDelivered(id);
    return c > 0 ? Math.round((d / c) * 100) : 0;
  }
  velocityClass(id: number): string {
    const v = this.getVelocity(id);
    return v >= 90 ? 'velocity-high' : v >= 70 ? 'velocity-mid' : 'velocity-low';
  }
  activeSprintCount(): number {
    return this.sprints.filter((s) => this.getStatus(s.id) === 'active').length;
  }
  avgVelocity(): number {
    const ss = this.sprints.filter((s) => this.getCommitted(s.id) > 0);
    return ss.length ? ss.reduce((sum, s) => sum + this.getDelivered(s.id), 0) / ss.length : 0;
  }
  avgCommitmentHit(): number {
    const ss = this.sprints.filter((s) => this.getCommitted(s.id) > 0);
    return ss.length ? ss.reduce((sum, s) => sum + this.getVelocity(s.id), 0) / ss.length : 0;
  }
  sprintCapacitySP(sprint: Sprint): number {
    const gross = this.members.reduce(
      (sum, m) => sum + sprint.workingDays * sprint.hoursPerDay * m.allocationPercent,
      0
    );
    return Math.round(((gross * sprint.focusFactor) / this.hoursPerSP) * 2) / 2;
  }
  totalSPInSprint(sprintId: number): number {
    return Math.round(this.getCommitted(sprintId) * 2) / 2;
  }
}
