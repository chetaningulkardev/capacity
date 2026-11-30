import { TestBed } from '@angular/core/testing';
import { SprintsComponent } from './sprints.component';
import { Sprint, Team } from '../models';

/**
 * These pin the three defects the rewrite fixed, because they are the ones most likely to
 * creep back: a second status control, a filter that hides everything including its own
 * explanation, and a create form that lets an impossible date range through.
 */
describe('SprintsComponent', () => {
  const team: Team = { id: 1, name: 'Customer Experience' };

  function sprint(id: number, name: string, status: Sprint['status'] = 'PLANNING'): Sprint {
    return {
      id,
      teamId: 1,
      name,
      startDate: '2026-04-01',
      endDate: '2026-04-14',
      workingDays: 10,
      hoursPerDay: 8,
      focusFactor: 0.85,
      goal: null,
      status,
      version: 0
    };
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SprintsComponent] }).compileComponents();
  });

  function render(inputs: Partial<SprintsComponent> = {}) {
    const fixture = TestBed.createComponent(SprintsComponent);
    Object.assign(fixture.componentInstance, { selectedTeam: team }, inputs);
    fixture.detectChanges();
    return fixture;
  }

  it('offers exactly one status control per sprint', () => {
    const fixture = render({ sprints: [sprint(1, 'Sprint 1')], selectedSprintId: 1 });

    // There used to be a second one in the goal panel, using the server's own vocabulary,
    // so the two disagreed about what "completed" was called.
    const statusSelects = fixture.nativeElement.querySelectorAll('.status-select');
    expect(statusSelects.length).toBe(1);
  });

  it('maps the server CLOSED state onto the UI word the rest of the app uses', () => {
    const fixture = render({ sprints: [sprint(1, 'Sprint 1', 'CLOSED')] });

    expect(fixture.componentInstance.getSprintStatus(1)).toBe('completed');
  });

  it('explains an empty search result instead of rendering a blank card', () => {
    const fixture = render({ sprints: [sprint(1, 'Sprint 1')] });

    fixture.componentInstance.sprintSearch = 'nothing matches this';
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('No sprint matches');
    expect(text).toContain('Clear search');
  });

  it('refuses an end date that falls before the start date', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    let emitted = false;
    component.createSprint.subscribe(() => (emitted = true));

    component.newSprintName = 'Sprint 9';
    component.newSprintStartDate = '2026-04-14';
    component.newSprintEndDate = '2026-04-01';

    expect(component.datesOutOfOrder()).toBeTrue();
    component.onCreateSprint();
    // The server rejects this too, but a 400 a second later is a worse way to find out.
    expect(emitted).toBeFalse();
  });

  it('reports a missing name on submit rather than failing silently', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    let emitted = false;
    component.createSprint.subscribe(() => (emitted = true));

    component.newSprintStartDate = '2026-04-01';
    component.newSprintEndDate = '2026-04-14';
    component.onCreateSprint();
    fixture.detectChanges();

    expect(emitted).toBeFalse();
    expect(component.submitted).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Give the sprint a name');
  });

  it('creates a sprint once the form is valid', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    let payload: unknown = null;
    component.createSprint.subscribe((event) => (payload = event));

    component.newSprintName = '  Sprint 9  ';
    component.newSprintStartDate = '2026-04-01';
    component.newSprintEndDate = '2026-04-14';
    component.onCreateSprint();

    expect(payload).toEqual(
      jasmine.objectContaining({ name: 'Sprint 9', startDate: '2026-04-01', endDate: '2026-04-14' })
    );
  });

  it('gives every action button a label that names its sprint', () => {
    const fixture = render({ sprints: [sprint(1, 'Sprint 1')] });

    const labels: string[] = Array.from(fixture.nativeElement.querySelectorAll('.row-actions button')).map(
      (button) => (button as HTMLElement).getAttribute('aria-label') ?? ''
    );

    // Out of context, fifteen identical "Delete" buttons are indistinguishable.
    expect(labels).toContain('Delete Sprint 1');
    expect(labels).toContain('Edit Sprint 1');
  });

  it('labels every inline edit input, which had no label at all before', () => {
    const fixture = render({ sprints: [sprint(1, 'Sprint 1')] });

    fixture.componentInstance.startEditSprint(sprint(1, 'Sprint 1'));
    fixture.detectChanges();

    const inputs: HTMLInputElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody input'));
    expect(inputs.length).toBeGreaterThan(0);
    inputs.forEach((input) => {
      expect(fixture.nativeElement.querySelector(`label[for="${input.id}"]`)).toBeTruthy();
    });
  });

  it('counts working days from the chosen dates', () => {
    const fixture = render();
    const component = fixture.componentInstance;

    component.newSprintStartDate = '2026-04-01';
    component.newSprintEndDate = '2026-04-14';
    component.autoCalcWorkingDays();

    expect(component.newSprintWorkingDays).toBe(10);
  });
});
