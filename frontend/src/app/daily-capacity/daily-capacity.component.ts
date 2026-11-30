import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DailyCapacityOverride, Member, Sprint } from '../models';
import { CapacityApiService } from '../capacity-api.service';
import { NotificationService } from '../core/notification.service';
import { ConfirmService } from '../core/confirm.service';
import { isWeekend, parseDateInput, toDateKey } from '../core/date.utils';
import { IconComponent } from '../shared/icon.component';

/**
 * Per-member, per-day capacity.
 *
 * The grid used to write `localStorage` keys the capacity engine never read, so editing
 * it changed no reported number. Each cell is a stored override now: a blank cell means
 * "the sprint's standard day", and a value replaces it for that one person on that one
 * day — which is exactly what the server subtracts.
 */
@Component({
  selector: 'app-daily-capacity',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedTeamId">
      <div class="empty-state"><p class="muted">Step 1 of 2: Select a team above.</p></div>
    </section>
    <section class="card" *ngIf="selectedTeamId && !selectedSprint">
      <div class="empty-state"><p class="muted">Step 2 of 2: Select a sprint to view daily grid.</p></div>
    </section>
    <section class="card" *ngIf="selectedSprint">
      <h2><app-icon name="calendar" /> Daily Capacity Grid — {{ selectedSprint.name }}</h2>
      <p class="muted">
        Hours per member per day. A cell left at the standard day is not stored; changing one records an
        override that the sprint's capacity actually uses.
      </p>
      <button (click)="resetToAllocation()" class="secondary" [disabled]="!overrides.size">
        ↺ Reset to allocation
      </button>
      <button (click)="exportGrid()" class="secondary" [disabled]="!members.length">
        <app-icon name="upload" /> Export CSV
      </button>
      <div class="sheet-wrap" style="margin-top: 14px;" *ngIf="members.length > 0">
        <table class="sheet-table">
          <thead>
            <tr>
              <th style="position: sticky; left: 0; background: #f8fafc; z-index: 2;">Member</th>
              <th *ngFor="let day of sprintDays" [class.weekend-col]="isWeekend(day)">
                <div class="day-header">
                  <small>{{ dayName(day) }}</small>
                  <span>{{ dayShort(day) }}</span>
                </div>
              </th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let m of members">
              <td style="position: sticky; left: 0; background: white; z-index: 1;">
                <strong>{{ m.name }}</strong>
              </td>
              <td *ngFor="let day of sprintDays" [class.weekend-col]="isWeekend(day)">
                <input
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  [class.overridden]="hasOverride(m.id, day)"
                  [ngModel]="hoursFor(m.id, day)"
                  (ngModelChange)="setHours(m, day, $event)"
                  [disabled]="isWeekend(day) || readOnly"
                />
              </td>
              <td>
                <strong>{{ memberTotal(m) | number: '1.0-1' }}h</strong>
              </td>
            </tr>
            <tr style="background: #f8fafc; font-weight: 700;">
              <td>Daily Total</td>
              <td *ngFor="let day of sprintDays" [class.weekend-col]="isWeekend(day)">
                {{ dayTotal(day) | number: '1.0-1' }}
              </td>
              <td>{{ grandTotal() | number: '1.0-1' }}h</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted" *ngIf="members.length === 0">No members. Add members first.</p>
    </section>
  `,
  styles: [
    `
      input.overridden {
        font-weight: 700;
      }
    `
  ]
})
export class DailyCapacityComponent implements OnChanges {
  private readonly api = inject(CapacityApiService);
  private readonly notifications = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);

  @Input() selectedTeamId: number | null = null;
  @Input() selectedSprint: Sprint | null = null;
  @Input() members: Member[] = [];
  @Input() readOnly = false;

  /** Raised whenever a stored override changes, so the shell can refresh capacity. */
  @Output() overridesChanged = new EventEmitter<void>();

  sprintDays: Date[] = [];

  /** Keyed by `memberId|yyyy-MM-dd`; absent means the sprint's standard day. */
  overrides = new Map<string, DailyCapacityOverride>();

  readonly isWeekend = isWeekend;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedSprint']) {
      this.buildSprintDays();
      this.loadOverrides();
    }
  }

  private buildSprintDays(): void {
    if (!this.selectedSprint) {
      this.sprintDays = [];
      return;
    }
    const days: Date[] = [];
    const cursor = parseDateInput(this.selectedSprint.startDate);
    const end = parseDateInput(this.selectedSprint.endDate);
    while (cursor <= end) {
      days.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    this.sprintDays = days;
  }

  private loadOverrides(): void {
    this.overrides.clear();
    if (!this.selectedSprint) {
      return;
    }
    this.api.listDailyOverrides(this.selectedSprint.id).subscribe({
      next: (rows) => {
        this.overrides = new Map(rows.map((row) => [this.key(row.memberId, row.date), row]));
      },
      error: () => this.notifications.error('Could not load the daily capacity grid')
    });
  }

  dayName(date: Date): string {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()];
  }

  dayShort(date: Date): string {
    return `${date.getDate()}/${date.getMonth() + 1}`;
  }

  hasOverride(memberId: number, date: Date): boolean {
    return this.overrides.has(this.key(memberId, toDateKey(date)));
  }

  /** The stored override if there is one, otherwise the member's standard day. */
  hoursFor(memberId: number, date: Date): number {
    const override = this.overrides.get(this.key(memberId, toDateKey(date)));
    if (override) {
      return override.hours;
    }
    return this.standardHours(
      this.members.find((m) => m.id === memberId),
      date
    );
  }

  setHours(member: Member, date: Date, value: number): void {
    if (!this.selectedSprint || this.readOnly) {
      return;
    }
    const hours = Number(value) || 0;
    const dateKey = toDateKey(date);
    const existing = this.overrides.get(this.key(member.id, dateKey));

    // Typing the standard day back in removes the override rather than storing a value
    // identical to the default, which keeps the "overridden" markers honest.
    if (hours === this.standardHours(member, date)) {
      if (!existing) {
        return;
      }
      this.api.deleteDailyOverride(existing.id).subscribe({
        next: () => {
          this.overrides.delete(this.key(member.id, dateKey));
          this.overridesChanged.emit();
        }
      });
      return;
    }

    this.api.setDailyOverride(this.selectedSprint.id, member.id, dateKey, hours).subscribe({
      next: (saved) => {
        this.overrides.set(this.key(member.id, dateKey), saved);
        this.overridesChanged.emit();
      }
    });
  }

  resetToAllocation(): void {
    this.confirm
      .ask({
        title: 'Reset the grid?',
        message: 'Every stored override for this sprint will be removed.',
        detail: 'Each member returns to their standard day, which changes the sprint capacity.',
        confirmLabel: 'Reset grid'
      })
      .subscribe(() => this.removeAllOverrides());
  }

  private removeAllOverrides(): void {
    const stored = [...this.overrides.values()];
    let remaining = stored.length;
    stored.forEach((override) => {
      this.api.deleteDailyOverride(override.id).subscribe({
        next: () => {
          this.overrides.delete(this.key(override.memberId, override.date));
          if (--remaining === 0) {
            this.overridesChanged.emit();
          }
        }
      });
    });
  }

  memberTotal(member: Member): number {
    return this.sprintDays.reduce((sum, day) => sum + this.hoursFor(member.id, day), 0);
  }

  dayTotal(date: Date): number {
    return this.members.reduce((sum, member) => sum + this.hoursFor(member.id, date), 0);
  }

  grandTotal(): number {
    return this.members.reduce((sum, member) => sum + this.memberTotal(member), 0);
  }

  exportGrid(): void {
    if (!this.selectedSprint) {
      return;
    }
    const header = [
      'Member',
      ...this.sprintDays.map((d) => `${this.dayName(d)} ${this.dayShort(d)}`),
      'Total'
    ];
    const rows = [header.join(',')];
    this.members.forEach((member) => {
      const row = [member.name];
      this.sprintDays.forEach((day) => row.push(String(this.hoursFor(member.id, day))));
      row.push(this.memberTotal(member).toFixed(1));
      rows.push(row.join(','));
    });
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `daily-${this.selectedSprint.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private standardHours(member: Member | undefined, date: Date): number {
    if (!member || !this.selectedSprint || isWeekend(date)) {
      return 0;
    }
    return this.selectedSprint.hoursPerDay * member.allocationPercent;
  }

  private key(memberId: number, date: string): string {
    return `${memberId}|${date}`;
  }
}
