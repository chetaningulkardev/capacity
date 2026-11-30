import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { Sprint, SprintCapacity, Story } from '../models';
import { isWeekend, parseDateInput, toDateKey } from '../core/date.utils';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-sprint-capacity-reports',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedTeamId">
      <div class="empty-state"><p class="muted">Step 1 of 2: Select a team above.</p></div>
    </section>
    <section class="card" *ngIf="selectedTeamId && !selectedSprint">
      <div class="empty-state">
        <p class="muted">Step 2 of 2: Select a sprint to view Sprint Capacity Reports.</p>
      </div>
    </section>
    <section class="card" *ngIf="selectedSprint && capacity">
      <h2><app-icon name="calendar" /> Sprint Capacity Reports — {{ selectedSprint.name }}</h2>
      <p class="muted">
        Calendar shows only working days (Mon-Fri). Dated leave/training entries are shown against actual
        dates.
      </p>
      <div class="sheet-wrap" style="margin-top: 12px;">
        <table class="sheet-table">
          <thead>
            <tr>
              <th style="position: sticky; left: 0; background: #f8fafc; z-index: 2; min-width: 160px;">
                Member Name
              </th>
              <th *ngFor="let day of businessDays()" style="min-width: 95px;">
                <div class="day-header">
                  <small>{{ dayName(day) }}</small>
                  <span>{{ dayShort(day) }}</span>
                </div>
              </th>
              <th style="min-width: 110px;">Leave (h)</th>
              <th style="min-width: 110px;">Training (h)</th>
              <th style="min-width: 110px;">Assigned SP</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let m of capacity.memberCapacities">
              <td style="position: sticky; left: 0; background: white; z-index: 1;">
                <strong>{{ m.memberName }}</strong>
              </td>
              <td *ngFor="let day of businessDays()">
                <span>{{ dayActivityLabel(m.memberId, toDateKey(day)) }}</span>
              </td>
              <td>{{ memberLeaveTotal(m.memberId) | number: '1.0-1' }}</td>
              <td>{{ memberTrainingTotal(m.memberId) | number: '1.0-1' }}</td>
              <td>
                <strong>{{ assignedSP(m.memberId) }}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  `
})
export class SprintCapacityReportsComponent implements OnChanges {
  @Input() selectedTeamId: number | null = null;
  @Input() selectedSprint: Sprint | null = null;
  @Input() capacity: SprintCapacity | null = null;
  @Input() vacationEntries: Array<{
    id: number;
    memberId: number;
    date: string;
    hours: number;
    type: 'LEAVE' | 'TRAINING';
  }> = [];
  /** Stories loaded from the API for this sprint. */
  @Input() stories: Story[] = [];

  sprintDays: Date[] = [];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedSprint']) this.buildSprintDays();
  }

  buildSprintDays(): void {
    if (!this.selectedSprint) {
      this.sprintDays = [];
      return;
    }
    const days: Date[] = [];
    const start = parseDateInput(this.selectedSprint.startDate);
    const end = parseDateInput(this.selectedSprint.endDate);
    const cur = new Date(start);
    while (cur <= end) {
      days.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
    }
    this.sprintDays = days;
  }

  businessDays(): Date[] {
    return this.sprintDays.filter((d) => !isWeekend(d));
  }

  dayName(d: Date): string {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
  }
  dayShort(d: Date): string {
    return `${d.getDate()}/${d.getMonth() + 1}`;
  }

  toDateKey(d: Date): string {
    return toDateKey(d);
  }

  dayActivityLabel(memberId: number, date: string): string {
    const leave = this.vacationEntries
      .filter((v) => v.memberId === memberId && v.date === date && v.type === 'LEAVE')
      .reduce((s, v) => s + v.hours, 0);
    const training = this.vacationEntries
      .filter((v) => v.memberId === memberId && v.date === date && v.type === 'TRAINING')
      .reduce((s, v) => s + v.hours, 0);
    if (!leave && !training) return '—';
    if (leave && training) return `L${leave}h / T${training}h`;
    return leave ? `L${leave}h` : `T${training}h`;
  }

  memberLeaveTotal(memberId: number): number {
    return this.vacationEntries
      .filter((v) => v.memberId === memberId && v.type === 'LEAVE')
      .reduce((s, v) => s + v.hours, 0);
  }

  memberTrainingTotal(memberId: number): number {
    return this.vacationEntries
      .filter((v) => v.memberId === memberId && v.type === 'TRAINING')
      .reduce((s, v) => s + v.hours, 0);
  }

  assignedSP(memberId: number): number {
    const total = this.stories
      .filter((s) => s.memberId === memberId)
      .reduce((sum, s) => sum + (s.storyPoints || 0), 0);
    return Math.round(total * 2) / 2;
  }
}
