import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ScenarioComponent } from './scenario.component';
import { TeamContextService } from '../core/team-context.service';
import { CapacityStoreService } from '../core/capacity-store.service';
import { environment } from '../../environments/environment';
import { ScenarioComparison, Sprint, SprintCapacity } from '../models';

/**
 * Story 7.2. The behaviours worth pinning are the ones that make the answer trustworthy:
 * the allocation conversion, and the promise that asking changes nothing.
 */
describe('ScenarioComponent', () => {
  let httpMock: HttpTestingController;
  let context: TeamContextService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScenarioComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    context = TestBed.inject(TeamContextService);
    TestBed.inject(CapacityStoreService);

    context.setSprints([{ id: 5, teamId: 1, name: 'S1' } as Sprint]);
    context.selectSprint(5);
    TestBed.flushEffects();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/capacity`).flush({
      sprintId: 5,
      sprintName: 'S1',
      focusFactor: 0.8,
      totalGrossHours: 120,
      totalNetHours: 100,
      totalEffectiveHours: 80,
      memberCapacities: [{ memberId: 7, memberName: 'Asha', effectiveHours: 48 }]
    });
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function render() {
    const fixture = TestBed.createComponent(ScenarioComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('will not ask an empty question', () => {
    const component = render().componentInstance;

    // Running with nothing set would return the plan compared against itself, which reads
    // as a working feature that always answers "no change".
    expect(component.hasQuestion()).toBeFalse();
    component.run();
  });

  it('converts an allocation percentage to the fraction the API expects', () => {
    const component = render().componentInstance;
    component.hireName = 'New Hire';
    component.hireAllocation = 50;
    component.run();

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/capacity/scenario`);
    // Sending 50 would model somebody working fifty times a full week.
    expect(request.request.body.extraMembers[0].allocationPercent).toBe(0.5);
    request.flush(comparison(-10, -1.25));
  });

  it('sends extra leave for the chosen member only', () => {
    const component = render().componentInstance;
    component.leaveMemberId = 7;
    component.leaveHours = 16;
    component.run();

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/capacity/scenario`);
    expect(request.request.body.extraLeave).toEqual([{ memberId: 7, hours: 16 }]);
    expect(request.request.body.absentMembers).toEqual([]);
    request.flush(comparison(-12.8, -1.6));
  });

  it('states the result as a sentence, not just a number', () => {
    const component = render().componentInstance;

    // A table of figures is not a conclusion; the planner has to be told what it means.
    expect(component.headline(comparison(-12.8, -1.6))).toContain('lose');
    expect(component.headline(comparison(12.8, 1.6))).toContain('gain');
    expect(component.headline(comparison(0, 0))).toBe('No change to capacity.');
  });

  it('signs the change so a loss cannot be read as a gain', () => {
    const component = render().componentInstance;

    expect(component.signed(4.25)).toBe('+4.3');
    expect(component.signed(-4.25)).toBe('-4.3');
  });

  it('clears the result when the question is cleared', () => {
    const component = render().componentInstance;
    component.leaveMemberId = 7;
    component.run();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/capacity/scenario`).flush(comparison(-8, -1));
    expect(component.comparison()).not.toBeNull();

    component.reset();

    // A stale result beside a cleared form reads as the answer to the empty question.
    expect(component.comparison()).toBeNull();
    expect(component.hasQuestion()).toBeFalse();
  });

  function comparison(deltaHours: number, deltaPoints: number): ScenarioComparison {
    const capacity = (effective: number) =>
      ({ totalEffectiveHours: effective, memberCapacities: [] }) as unknown as SprintCapacity;
    return {
      baseline: capacity(80),
      scenario: capacity(80 + deltaHours),
      deltaEffectiveHours: deltaHours,
      deltaStoryPoints: deltaPoints
    };
  }
});
