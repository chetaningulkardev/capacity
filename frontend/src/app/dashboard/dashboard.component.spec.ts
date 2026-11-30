import { TestBed } from '@angular/core/testing';
import { DashboardComponent } from './dashboard.component';
import { Sprint, Team } from '../models';

/**
 * These cover the three defects the rewrite fixed, because they are the ones a future
 * change is most likely to reintroduce: unreachable tiles, bars with no announced value,
 * and a loading state that swaps the layout out from under the reader.
 */
describe('DashboardComponent', () => {
  const team: Team = { id: 1, name: 'Customer Experience' };

  const sprint: Sprint = {
    id: 5,
    teamId: 1,
    name: 'Sprint 1',
    startDate: '2026-04-01',
    endDate: '2026-04-14',
    workingDays: 10,
    hoursPerDay: 8,
    focusFactor: 1,
    goal: 'Ship the login page',
    status: 'ACTIVE',
    version: 0
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DashboardComponent] }).compileComponents();
  });

  function render(inputs: Partial<DashboardComponent> = {}) {
    const fixture = TestBed.createComponent(DashboardComponent);
    Object.assign(fixture.componentInstance, inputs);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the clickable tiles as buttons, so a keyboard can reach them', () => {
    const fixture = render({ teams: [team], membersCount: 4 });

    const tiles: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.kpi-button'));

    expect(tiles.length).toBe(3);
    // A div with a click handler looks identical and is unusable without a mouse.
    tiles.forEach((tile) => expect(tile.tagName).toBe('BUTTON'));
  });

  it('announces each capacity bar as a value, not just a width', () => {
    const fixture = render({
      selectedSprint: sprint,
      capacity: {
        sprintId: 5,
        sprintName: 'Sprint 1',
        focusFactor: 1,
        totalGrossHours: 120,
        totalNetHours: 100,
        totalEffectiveHours: 80,
        memberCapacities: []
      },
      utilizationRate: () => 66,
      netRate: () => 83
    });

    const bars: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('[role="progressbar"]'));

    expect(bars.length).toBe(2);
    expect(bars[0].getAttribute('aria-valuenow')).toBe('80');
    expect(bars[0].getAttribute('aria-valuemax')).toBe('120');
    expect(bars[0].getAttribute('aria-label')).toContain('80 of 120');
  });

  it('holds the table shape while leave is loading instead of collapsing it', () => {
    const fixture = render({ todayLeaveLoading: true });

    expect(fixture.nativeElement.querySelector('.skeleton-table')).toBeTruthy();
    // The skeleton is decoration; the status message is what gets announced.
    expect(fixture.nativeElement.querySelector('.skeleton-table').getAttribute('aria-hidden')).toBe('true');
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('Loading');
  });

  it('gives every table header a scope so the columns are navigable', () => {
    const fixture = render({ teams: [team], sprints: [sprint] });

    const headers: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('th'));

    expect(headers.length).toBeGreaterThan(0);
    headers.forEach((header) => expect(header.getAttribute('scope')).toBe('col'));
  });

  it('reads the sprint goal from the sprint rather than a passed-in lookup', () => {
    const fixture = render({ selectedSprint: sprint, sprintStatus: () => 'active' });

    expect(fixture.nativeElement.textContent).toContain('Ship the login page');
  });

  it('says what to do next when there is nothing to show', () => {
    const fixture = render({ teams: [], sprints: [] });

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Create your first team');
    expect(text).toContain('Select a team to see its sprints');
  });

  it('hides every decorative emoji from assistive technology', () => {
    const fixture = render({ teams: [team], sprints: [sprint], selectedSprint: sprint });

    const emojiSpans: HTMLElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('.kpi-title span, .section-title span')
    );

    expect(emojiSpans.length).toBeGreaterThan(0);
    emojiSpans.forEach((span) => expect(span.getAttribute('aria-hidden')).toBe('true'));
  });
});
