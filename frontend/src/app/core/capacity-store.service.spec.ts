import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CapacityStoreService } from './capacity-store.service';
import { TeamContextService } from './team-context.service';
import { environment } from '../../environments/environment';
import { Sprint, SprintCapacity } from '../models';

function capacity(sprintId: number, name: string): SprintCapacity {
  return {
    sprintId,
    sprintName: name,
    focusFactor: 0.8,
    totalGrossHours: 100,
    totalNetHours: 90,
    totalEffectiveHours: 72,
    memberCapacities: []
  };
}

describe('CapacityStoreService', () => {
  let store: CapacityStoreService;
  let context: TeamContextService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    context = TestBed.inject(TeamContextService);
    store = TestBed.inject(CapacityStoreService);
    httpMock = TestBed.inject(HttpTestingController);
    context.setSprints([
      { id: 1, teamId: 1, name: 'S1' } as Sprint,
      { id: 2, teamId: 1, name: 'S2' } as Sprint
    ]);
  });

  afterEach(() => httpMock.verify());

  /** The effect only runs during change detection, which `flushEffects` drives in a test. */
  function settle(): void {
    TestBed.flushEffects();
  }

  it('loads the capacity when a sprint is selected', () => {
    context.selectSprint(1);
    settle();

    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/capacity`).flush(capacity(1, 'S1'));
    expect(store.capacity()?.sprintName).toBe('S1');
  });

  it('clears the previous figures the moment the sprint changes', () => {
    context.selectSprint(1);
    settle();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/capacity`).flush(capacity(1, 'S1'));

    context.selectSprint(2);
    settle();

    // Cleared before the new response lands, so no page can show S1's hours under S2's
    // name while the request is in flight.
    expect(store.capacity()).toBeNull();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/2/capacity`).flush(capacity(2, 'S2'));
    expect(store.capacity()?.sprintName).toBe('S2');
  });

  it('ignores a reply for a sprint the user has already left', () => {
    context.selectSprint(1);
    settle();
    const stale = httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/capacity`);

    context.selectSprint(2);
    settle();
    const current = httpMock.expectOne(`${environment.apiBaseUrl}/sprints/2/capacity`);

    // The slow first request answers last. Without the guard it would overwrite the
    // sprint the user is actually looking at.
    current.flush(capacity(2, 'S2'));
    stale.flush(capacity(1, 'S1'));

    expect(store.capacity()?.sprintName).toBe('S2');
  });

  it('loads nothing when the sprint is deselected', () => {
    context.selectSprint(null);
    settle();

    expect(store.capacity()).toBeNull();
  });

  it('refreshes on demand for an edit it cannot observe', () => {
    context.selectSprint(1);
    settle();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/capacity`).flush(capacity(1, 'S1'));

    // A holiday or a reserved-hours change feeds the formula but is invisible from here.
    store.refresh();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/capacity`).flush(capacity(1, 'S1'));
  });

  it('does not refresh when no sprint is selected', () => {
    store.refresh();
  });
});
