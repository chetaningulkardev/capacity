import { TestBed } from '@angular/core/testing';
import { TeamCapacityComponent } from './team-capacity.component';
import { MemberCapacity, SprintCapacity, Story } from '../models';

/**
 * The point of these is the one the rewrite was for: this page displays the server's
 * numbers and no longer derives its own. A future change that reintroduces the formula
 * here would make the table disagree with the CSV export, silently.
 */
describe('TeamCapacityComponent', () => {
  function member(overrides: Partial<MemberCapacity> = {}): MemberCapacity {
    return {
      memberId: 1,
      memberName: 'Asha',
      grossHours: 80,
      leaveHours: 8,
      trainingHours: 0,
      ceremonyHours: 4,
      holidayHours: 0,
      reservedHours: 6,
      netHours: 62,
      effectiveHours: 52.7,
      ...overrides
    };
  }

  const capacity: SprintCapacity = {
    sprintId: 5,
    sprintName: 'Sprint 1',
    focusFactor: 0.85,
    totalGrossHours: 80,
    totalNetHours: 62,
    totalEffectiveHours: 52.7,
    memberCapacities: [member()]
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TeamCapacityComponent] }).compileComponents();
  });

  function render(inputs: Partial<TeamCapacityComponent> = {}) {
    const fixture = TestBed.createComponent(TeamCapacityComponent);
    Object.assign(fixture.componentInstance, { selectedSprintId: 5, capacity }, inputs);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the net hours the server calculated rather than recomputing them', () => {
    // The server deducts reserved hours itself. If this page subtracted them again the
    // figure would drift the moment either formula changed.
    const fixture = render();

    const cells = Array.from(fixture.nativeElement.querySelectorAll('tbody td')).map((cell) =>
      (cell as HTMLElement).textContent?.trim()
    );
    expect(cells).toContain('62');
    expect(cells).toContain('52.7');
  });

  it('reads reserved hours from the member the server returned', async () => {
    const fixture = render();
    // ngModel writes to the DOM asynchronously, so the first pass sees an empty input.
    await fixture.whenStable();
    fixture.detectChanges();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('.reserved-input');
    expect(input.value).toBe('6');
  });

  it('converts hours to story points, which is the only arithmetic it still owns', () => {
    const fixture = render();

    // 52.7 / 8 = 6.5875, quoted in halves.
    expect(fixture.componentInstance.toStoryPoints(52.7)).toBe(6.5);
  });

  it('labels the reserved input for every member', () => {
    const fixture = render();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('.reserved-input');
    const label = fixture.nativeElement.querySelector(`label[for="${input.id}"]`);
    expect(label.textContent).toContain('Reserved hours for Asha');
  });

  it('uses a row header per member, so figures are announced with a name', () => {
    const fixture = render();

    const rowHeader: HTMLElement = fixture.nativeElement.querySelector('tbody th[scope="row"]');
    expect(rowHeader.textContent?.trim()).toBe('Asha');
  });

  it('puts the totals in a tfoot rather than disguising them as a data row', () => {
    const fixture = render();

    const foot = fixture.nativeElement.querySelector('tfoot');
    expect(foot).toBeTruthy();
    expect(foot.textContent).toContain('Total (1 members)');
  });

  it('states over-capacity in words, not only as a colour and an emoji', () => {
    const stories: Story[] = [
      {
        id: 1,
        sprintId: 5,
        memberId: 1,
        title: 'Big one',
        type: 'STORY',
        storyPoints: 20,
        complexity: 3,
        status: 'TODO',
        acceptance: '',
        version: 0
      }
    ];
    const fixture = render({ stories });

    expect(fixture.componentInstance.isOverCapacity()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.capacity-verdict').textContent).toContain('Over capacity');
  });

  it('reports within capacity when assigned work fits', () => {
    const fixture = render({ stories: [] });

    expect(fixture.componentInstance.isOverCapacity()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.capacity-verdict').textContent).toContain('Within capacity');
  });

  it('emits a reserved-hours change for the shell to persist', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    let emitted: unknown = null;
    component.reservedChanged.subscribe((event) => (emitted = event));

    component.setReserved(1, 12);

    expect(emitted).toEqual({ memberId: 1, hours: 12 });
  });
});
