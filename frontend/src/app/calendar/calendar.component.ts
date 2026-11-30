import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PublicHoliday, Sprint, Team } from '../models';
import { CapacityApiService } from '../capacity-api.service';
import { isWeekend, toDateKey } from '../core/date.utils';
import { IconComponent } from '../shared/icon.component';

/** One sprint's appearance on one day, which is what draws the coloured band. */
interface CalendarSprintBand {
  name: string;
  startDate: string;
  endDate: string;
  isStart: boolean;
  isEnd: boolean;
  colorIdx: number;
}

/** One square of the month grid. */
interface CalendarCell {
  date: Date;
  /** ISO date, used for the `datetime` attribute so the value is machine-readable. */
  iso: string;
  day: number;
  /** The full date, spoken by assistive technology in place of a bare number. */
  fullLabel: string;
  otherMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  isFirstOfWeek: boolean;
  sprints: CalendarSprintBand[];
  holidays: string[];
}

/**
 * The month view.
 *
 * A calendar is tabular data — days across, weeks down — but this one was built from
 * nested `div`s, so a screen reader met a wall of unlabelled numbers with no sense of
 * columns, weeks or even that it was a calendar. It is a real `<table>` now, and every
 * cell carries its full date rather than just "14".
 *
 * The other fix was less visible and more serious: holiday names, sprint ranges and leave
 * were all conveyed by `title` attributes. A tooltip is invisible to keyboard and touch
 * users, and screen reader support for it is inconsistent, so on this page the meaning was
 * simply missing for anyone not hovering a mouse.
 */
@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="card">
      <div class="cal-toolbar">
        <div class="cal-nav">
          <button (click)="prevMonth()" class="secondary" aria-label="Previous month">
            <app-icon name="chevron-left" /> Prev
          </button>
          <!-- aria-live: moving months changes the heading, and that is the feedback. -->
          <h2 class="cal-title" aria-live="polite">{{ monthLabel() }}</h2>
          <button (click)="nextMonth()" class="secondary" aria-label="Next month">
            Next <app-icon name="chevron-right" />
          </button>
          <button (click)="goToday()" class="secondary">Today</button>
        </div>

        <!-- Each key names what it marks, so the legend is not colour alone. -->
        <ul class="cal-legend">
          <li class="cal-legend-item sprint">Sprint</li>
          <li class="cal-legend-item holiday">Holiday</li>
          <li class="cal-legend-item today-legend">Today</li>
        </ul>
      </div>

      <div class="team-picker" *ngIf="!selectedTeamId">
        <label for="calendar-team">Overlay holidays from</label>
        <select id="calendar-team" [(ngModel)]="localTeamId" (change)="onTeamChanged()">
          <option [ngValue]="null">All teams</option>
          <option *ngFor="let team of teams" [ngValue]="team.id">{{ team.name }}</option>
        </select>
      </div>

      <div class="table-scroll">
        <table class="cal-table">
          <caption class="visually-hidden">
            {{
              monthLabel()
            }}: sprints and public holidays by day
          </caption>
          <thead>
            <tr>
              <!-- abbr gives the short heading a full word when it is announced. -->
              <th scope="col" *ngFor="let day of weekdays" [attr.abbr]="day.full">
                <span aria-hidden="true">{{ day.short }}</span>
                <span class="visually-hidden">{{ day.full }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let week of calendarWeeks()">
              <td
                *ngFor="let cell of week"
                class="cal-cell"
                [class.cal-today]="cell.isToday"
                [class.cal-weekend]="cell.isWeekend"
                [class.cal-other-month]="cell.otherMonth"
                [class.cal-has-sprint]="cell.sprints.length > 0"
                [attr.aria-current]="cell.isToday ? 'date' : null"
              >
                <!-- A machine-readable date, and a spoken one that is not just "14". -->
                <time class="cal-date" [attr.datetime]="cell.iso">
                  <span aria-hidden="true">{{ cell.day }}</span>
                  <span class="visually-hidden">{{ cell.fullLabel }}</span>
                </time>

                <p class="cal-holiday-bar" *ngFor="let holiday of cell.holidays">
                  <span class="dot dot-holiday" aria-hidden="true"></span>
                  <span class="visually-hidden">Holiday: </span>{{ holiday }}
                </p>

                <p
                  *ngFor="let band of cell.sprints"
                  class="cal-sprint-band"
                  [class.sprint-start]="band.isStart"
                  [class.sprint-end]="band.isEnd"
                  [ngClass]="'sprint-color-' + (band.colorIdx % 6)"
                >
                  <!--
                    The name is drawn once per week to keep the band readable, but it is
                    announced on every day the sprint covers.
                  -->
                  <span *ngIf="band.isStart || cell.isFirstOfWeek" aria-hidden="true">{{ band.name }}</span>
                  <span class="visually-hidden">Sprint: {{ band.name }}</span>
                </p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div class="grid-2 month-detail">
      <section class="card">
        <h3 class="section-title"><app-icon name="sprint" /> Sprints this month</h3>

        <div class="table-scroll" *ngIf="sprintsInMonth().length > 0">
          <table>
            <thead>
              <tr>
                <th scope="col">Sprint</th>
                <th scope="col">Status</th>
                <th scope="col">Period</th>
                <th scope="col" class="col-numeric">Days</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let sprint of sprintsInMonth()">
                <td>
                  <strong>{{ sprint.name }}</strong>
                </td>
                <td>
                  <span class="status-badge" [ngClass]="'status-' + getStatus(sprint.id)">
                    {{ getStatus(sprint.id) | titlecase }}
                  </span>
                </td>
                <td class="nowrap small">
                  {{ sprint.startDate | date: 'd MMM' }} – {{ sprint.endDate | date: 'd MMM y' }}
                </td>
                <td class="col-numeric">{{ sprint.workingDays }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p class="muted" *ngIf="sprintsInMonth().length === 0">No sprints overlap this month.</p>
      </section>

      <section class="card">
        <h3 class="section-title"><app-icon name="party" /> Holidays this month</h3>

        <div class="table-scroll" *ngIf="holidaysInMonth().length > 0">
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Holiday</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let holiday of holidaysInMonth()">
                <td class="nowrap">{{ holiday.date | date: 'EEE d MMM' }}</td>
                <td>{{ holiday.name }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p class="muted" *ngIf="holidaysInMonth().length === 0">
          {{
            (localTeamId ?? selectedTeamId)
              ? 'No holidays this month.'
              : 'Choose a team above to see its public holidays.'
          }}
        </p>
      </section>
    </div>
  `,
  styles: [
    `
      .cal-toolbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--space-4);
        flex-wrap: wrap;
        margin-bottom: var(--space-4);
      }

      .cal-nav {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        flex-wrap: wrap;
      }

      .cal-title {
        margin: 0;
        font-size: var(--text-lg);
        min-width: 190px;
        text-align: center;
      }

      .cal-legend {
        display: flex;
        gap: var(--space-3);
        list-style: none;
        margin: 0;
        padding: 0;
        font-size: var(--text-xs);
      }

      .team-picker {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        margin-bottom: var(--space-4);
        flex-wrap: wrap;
      }

      .team-picker label {
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
        white-space: nowrap;
      }

      .team-picker select {
        width: auto;
        min-width: 200px;
      }

      .table-scroll {
        overflow-x: auto;
      }

      /* Fixed layout keeps all seven columns equal however much a cell contains. */
      .cal-table {
        width: 100%;
        table-layout: fixed;
        border-collapse: collapse;
        min-width: 640px;
      }

      .cal-table th {
        text-align: left;
        font-size: var(--text-xs);
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: var(--space-2);
      }

      .cal-table td {
        vertical-align: top;
        height: 92px;
        padding: var(--space-1);
        border: 1px solid var(--border);
      }

      .cal-date {
        display: block;
        font-size: var(--text-sm);
        font-weight: var(--weight-semibold);
        margin-bottom: var(--space-1);
      }

      .cal-holiday-bar,
      .cal-sprint-band {
        margin: 0 0 2px;
        font-size: var(--text-xs);
        border-radius: var(--radius-sm);
        padding: 1px var(--space-1);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .month-detail {
        margin-top: var(--space-4);
      }

      .section-title {
        margin: 0 0 var(--space-3);
        font-size: var(--text-base);
        font-weight: var(--weight-semibold);
      }

      .col-numeric {
        text-align: right;
      }

      .nowrap {
        white-space: nowrap;
      }

      @media (max-width: 720px) {
        .cal-title {
          min-width: 0;
          flex: 1;
        }
      }
    `
  ]
})
export class CalendarComponent implements OnChanges {
  @Input() teams: Team[] = [];
  @Input() sprints: Sprint[] = [];
  @Input() selectedTeamId: number | null = null;
  @Output() teamChanged = new EventEmitter<number | null>();

  private readonly api = inject(CapacityApiService);

  localTeamId: number | null = null;
  calYear = new Date().getFullYear();
  calMonth = new Date().getMonth();
  holidays: PublicHoliday[] = [];

  /** Monday first, matching the grid the working-day calculation assumes. */
  readonly weekdays = [
    { short: 'Mon', full: 'Monday' },
    { short: 'Tue', full: 'Tuesday' },
    { short: 'Wed', full: 'Wednesday' },
    { short: 'Thu', full: 'Thursday' },
    { short: 'Fri', full: 'Friday' },
    { short: 'Sat', full: 'Saturday' },
    { short: 'Sun', full: 'Sunday' }
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedTeamId']) {
      this.localTeamId = this.selectedTeamId;
      this.loadHolidays();
    }
  }

  onTeamChanged(): void {
    this.teamChanged.emit(this.localTeamId);
    this.loadHolidays();
  }

  /** Holidays live on the server; the old `holidays_<teamId>` key is no longer written. */
  private loadHolidays(): void {
    const teamId = this.localTeamId ?? this.selectedTeamId;
    if (!teamId) {
      this.holidays = [];
      return;
    }
    this.api.listHolidays(teamId).subscribe({
      next: (holidays) => (this.holidays = holidays),
      error: () => (this.holidays = [])
    });
  }

  monthLabel(): string {
    return new Date(this.calYear, this.calMonth, 1).toLocaleString('default', {
      month: 'long',
      year: 'numeric'
    });
  }

  prevMonth(): void {
    if (this.calMonth === 0) {
      this.calMonth = 11;
      this.calYear--;
    } else {
      this.calMonth--;
    }
  }

  nextMonth(): void {
    if (this.calMonth === 11) {
      this.calMonth = 0;
      this.calYear++;
    } else {
      this.calMonth++;
    }
  }

  goToday(): void {
    const now = new Date();
    this.calYear = now.getFullYear();
    this.calMonth = now.getMonth();
  }

  dateStr(date: Date): string {
    return toDateKey(date);
  }

  getStatus(id: number): string {
    const status = this.sprints.find((sprint) => sprint.id === id)?.status ?? 'PLANNING';
    return status === 'CLOSED' ? 'completed' : status.toLowerCase();
  }

  /** The grid as rows of seven, because a table needs weeks rather than 42 loose days. */
  calendarWeeks(): CalendarCell[][] {
    const cells = this.calendarCells();
    const weeks: CalendarCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }

  calendarCells(): CalendarCell[] {
    const today = this.dateStr(new Date());
    const firstOfMonth = new Date(this.calYear, this.calMonth, 1);

    // JavaScript weeks start on Sunday; this grid starts on Monday.
    let startDow = firstOfMonth.getDay();
    startDow = startDow === 0 ? 6 : startDow - 1;
    const gridStart = new Date(firstOfMonth);
    gridStart.setDate(gridStart.getDate() - startDow);

    const sprintColorMap = new Map<number, number>();
    this.sprints.forEach((sprint, index) => sprintColorMap.set(sprint.id, index));

    const holidayMap = new Map<string, string[]>();
    this.holidays.forEach((holiday) => {
      if (!holidayMap.has(holiday.date)) {
        holidayMap.set(holiday.date, []);
      }
      holidayMap.get(holiday.date)!.push(holiday.name);
    });

    const cells: CalendarCell[] = [];
    const cursor = new Date(gridStart);

    for (let i = 0; i < 42; i++) {
      const iso = this.dateStr(cursor);
      const daySprints: CalendarSprintBand[] = this.sprints
        .filter((sprint) => iso >= sprint.startDate && iso <= sprint.endDate)
        .map((sprint) => ({
          name: sprint.name,
          startDate: sprint.startDate,
          endDate: sprint.endDate,
          isStart: iso === sprint.startDate,
          isEnd: iso === sprint.endDate,
          colorIdx: sprintColorMap.get(sprint.id) ?? 0
        }));

      cells.push({
        date: new Date(cursor),
        iso,
        day: cursor.getDate(),
        fullLabel: cursor.toLocaleDateString('default', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        }),
        otherMonth: cursor.getMonth() !== this.calMonth,
        isToday: iso === today,
        isWeekend: isWeekend(cursor),
        isFirstOfWeek: cursor.getDay() === 1 || i === 0,
        sprints: daySprints,
        holidays: holidayMap.get(iso) ?? []
      });
      cursor.setDate(cursor.getDate() + 1);
    }

    // A trailing week belonging entirely to the next month is noise; drop it.
    while (cells.length > 7) {
      const lastWeek = cells.slice(-7);
      const empty = lastWeek.every(
        (cell) => cell.otherMonth && cell.sprints.length === 0 && cell.holidays.length === 0
      );
      if (!empty) {
        break;
      }
      cells.splice(-7);
    }

    return cells;
  }

  sprintsInMonth(): Sprint[] {
    return this.sprints.filter(
      (sprint) => sprint.startDate <= this.monthEnd() && sprint.endDate >= this.monthStart()
    );
  }

  holidaysInMonth(): PublicHoliday[] {
    return this.holidays.filter(
      (holiday) => holiday.date >= this.monthStart() && holiday.date <= this.monthEnd()
    );
  }

  private monthStart(): string {
    return toDateKey(new Date(this.calYear, this.calMonth, 1));
  }

  /** Day 0 of the next month is the last day of this one. */
  private monthEnd(): string {
    return toDateKey(new Date(this.calYear, this.calMonth + 1, 0));
  }
}
