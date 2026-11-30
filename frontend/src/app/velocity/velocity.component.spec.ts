import { TestBed } from '@angular/core/testing';
import { VelocityComponent } from './velocity.component';
import { Sprint, StorySummary } from '../models';

/**
 * A chart that exists only as a graphic is unreadable to a screen reader, and its axis
 * labels are truncated for everyone. These hold the alternatives in place.
 */
describe('VelocityComponent', () => {
  function sprint(id: number, name: string): Sprint {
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
      status: 'CLOSED',
      version: 0
    };
  }

  function summary(sprintId: number, committed: number, delivered: number): StorySummary {
    return {
      sprintId,
      totalStories: 5,
      doneStories: 3,
      committedPoints: committed,
      deliveredPoints: delivered,
      averageComplexity: 3,
      progressPercent: 60
    };
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [VelocityComponent] }).compileComponents();
  });

  function render(inputs: Partial<VelocityComponent> = {}) {
    const fixture = TestBed.createComponent(VelocityComponent);
    Object.assign(fixture.componentInstance, inputs);
    fixture.detectChanges();
    return fixture;
  }

  const sprints = [sprint(1, 'Sprint One Long Name'), sprint(2, 'Sprint Two')];
  const summaries = { 1: summary(1, 20, 18), 2: summary(2, 30, 21) };

  it('describes the chart in one sentence for anyone who cannot see it', () => {
    const fixture = render({ sprints, summaries });

    const svg: SVGElement = fixture.nativeElement.querySelector('svg[role="img"]');
    expect(svg.getAttribute('role')).toBe('img');

    const label = svg.getAttribute('aria-label') ?? '';
    expect(label).toContain('2 sprints');
    expect(label).toContain('Sprint One Long Name');
    expect(label).toContain('Average delivered');
  });

  it('publishes the same figures as a table, since the axis labels are truncated', () => {
    const fixture = render({ sprints, summaries });

    const rowHeaders = Array.from(fixture.nativeElement.querySelectorAll('tbody th[scope="row"]')).map(
      (cell) => (cell as HTMLElement).textContent?.trim()
    );

    // The chart clips the label to eight characters; this is where the full name lives.
    expect(rowHeaders).toContain('Sprint One Long Name');
    expect(fixture.componentInstance.bars()[0].label).toBe('Sprint O');
  });

  it('computes velocity as delivered over committed', () => {
    const fixture = render({ sprints, summaries });

    expect(fixture.componentInstance.getVelocity(1)).toBe(90);
    expect(fixture.componentInstance.getVelocity(2)).toBe(70);
  });

  it('counts predictability as sprints delivering at least 80% of their commitment', () => {
    const fixture = render({ sprints, summaries });

    // One of the two sprints hit 90%; the other managed 70%.
    expect(fixture.componentInstance.predictability()).toBe(50);
  });

  it('ignores sprints that committed to nothing when averaging', () => {
    const fixture = render({
      sprints: [...sprints, sprint(3, 'Empty')],
      summaries: { ...summaries, 3: summary(3, 0, 0) }
    });

    // (18 + 21) / 2, not / 3.
    expect(fixture.componentInstance.avgVelocity()).toBe(19.5);
  });

  it('explains where velocity comes from when there is none yet', () => {
    const fixture = render({ sprints, summaries: {} });

    // The old copy told people to set points on the sprint, which is no longer possible.
    const text = fixture.nativeElement.textContent;
    expect(text).toContain("derived from each sprint's stories");
    expect(text).not.toContain('Set committed/delivered points');
  });
});
