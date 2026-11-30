import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CalendarComponent } from './calendar.component';
import { Sprint } from '../models';

/**
 * A calendar is tabular data. These tests hold that in place, along with the meaning that
 * previously lived only in `title` attributes — invisible to keyboard and touch users.
 */
describe('CalendarComponent', () => {
  let httpMock: HttpTestingController;

  const sprint: Sprint = {
    id: 1,
    teamId: 1,
    name: 'Sprint 1',
    startDate: '2026-04-06',
    endDate: '2026-04-17',
    workingDays: 10,
    hoursPerDay: 8,
    focusFactor: 1,
    goal: null,
    status: 'ACTIVE',
    version: 0
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CalendarComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function render(sprints: Sprint[] = []) {
    const fixture = TestBed.createComponent(CalendarComponent);
    fixture.componentInstance.sprints = sprints;
    fixture.componentInstance.calYear = 2026;
    fixture.componentInstance.calMonth = 3; // April
    fixture.detectChanges();
    return fixture;
  }

  it('renders the month as a table with seven scoped column headers', () => {
    const fixture = render();

    // It was nested divs before: a wall of numbers with no notion of weeks or columns.
    expect(fixture.nativeElement.querySelector('table.cal-table')).toBeTruthy();
    const headers: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.cal-table th'));
    expect(headers.length).toBe(7);
    headers.forEach((header) => expect(header.getAttribute('scope')).toBe('col'));
  });

  it('groups the days into weeks of seven', () => {
    const fixture = render();

    const weeks = fixture.componentInstance.calendarWeeks();
    expect(weeks.length).toBeGreaterThan(3);
    weeks.forEach((week) => expect(week.length).toBe(7));
  });

  it('gives every day a machine-readable date and a spoken one', () => {
    const fixture = render();

    const firstCell: HTMLElement = fixture.nativeElement.querySelector('time.cal-date');
    expect(firstCell.getAttribute('datetime')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // "14" alone tells a screen reader nothing about which day it is.
    expect(firstCell.textContent).toContain('2026');
  });

  it('announces the sprint on every day it covers, not only where the label is drawn', () => {
    const fixture = render([sprint]);

    const announced: HTMLElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('.cal-sprint-band .visually-hidden')
    );

    // The band is labelled once per week visually; the name is spoken on each day.
    expect(announced.length).toBeGreaterThan(2);
    expect(announced[0].textContent).toContain('Sprint: Sprint 1');
  });

  it('marks today with aria-current so it is findable, not just coloured', () => {
    const fixture = TestBed.createComponent(CalendarComponent);
    fixture.componentInstance.goToday();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[aria-current="date"]')).toBeTruthy();
  });

  it('moves between months and back to today', () => {
    const fixture = render();
    const component = fixture.componentInstance;

    component.calMonth = 0;
    component.prevMonth();
    expect(component.calMonth).toBe(11);
    expect(component.calYear).toBe(2025);

    component.nextMonth();
    expect(component.calMonth).toBe(0);
    expect(component.calYear).toBe(2026);
  });

  it('lists only the sprints that overlap the month on show', () => {
    const other: Sprint = { ...sprint, id: 2, startDate: '2026-09-01', endDate: '2026-09-14' };
    const fixture = render([sprint, other]);

    const names = fixture.componentInstance.sprintsInMonth().map((s) => s.id);
    expect(names).toEqual([1]);
  });
});
