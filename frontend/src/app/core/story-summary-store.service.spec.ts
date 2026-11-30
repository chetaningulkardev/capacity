import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StorySummaryStoreService } from './story-summary-store.service';
import { TeamContextService } from './team-context.service';
import { environment } from '../../environments/environment';
import { Sprint } from '../models';

function summary(sprintId: number, committed: number, delivered: number) {
  return { sprintId, committedPoints: committed, deliveredPoints: delivered };
}

describe('StorySummaryStoreService', () => {
  let store: StorySummaryStoreService;
  let context: TeamContextService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    context = TestBed.inject(TeamContextService);
    store = TestBed.inject(StorySummaryStoreService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function settle(): void {
    TestBed.flushEffects();
  }

  function setSprints(...ids: number[]): void {
    context.setSprints(ids.map((id) => ({ id, teamId: 1, name: `S${id}` }) as Sprint));
    settle();
  }

  it('loads a summary for every sprint in the team, not only the selected one', () => {
    setSprints(1, 2);

    // The velocity trend plots the whole team's history, so one sprint is not enough.
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/stories/summary`).flush(summary(1, 20, 18));
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/2/stories/summary`).flush(summary(2, 25, 25));

    expect(store.committedPoints(1)).toBe(20);
    expect(store.deliveredPoints(2)).toBe(25);
  });

  it('treats a sprint with no summary as zero rather than an error', () => {
    setSprints(1);
    httpMock
      .expectOne(`${environment.apiBaseUrl}/sprints/1/stories/summary`)
      .flush(null, { status: 404, statusText: 'Not Found' });

    // Every reader already renders a missing summary as zero; surfacing it as a failure
    // would put an error banner on a sprint that simply has no stories yet.
    expect(store.committedPoints(1)).toBe(0);
    expect(store.summaries()[1]).toBeUndefined();
  });

  it('drops the previous team\u2019s summaries when the sprint list changes', () => {
    setSprints(1);
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/stories/summary`).flush(summary(1, 20, 18));

    setSprints(9);
    expect(store.summaries()[1]).toBeUndefined();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/9/stories/summary`).flush(summary(9, 5, 5));
  });

  it('exposes the summary for the selected sprint', () => {
    setSprints(1, 2);
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/stories/summary`).flush(summary(1, 20, 18));
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/2/stories/summary`).flush(summary(2, 25, 25));

    expect(store.selectedSummary()).toBeNull();
    context.selectSprint(2);
    expect(store.selectedSummary()?.committedPoints).toBe(25);
  });

  it('refreshes every sprint after points change elsewhere', () => {
    setSprints(1);
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/stories/summary`).flush(summary(1, 20, 18));

    // A Jira sync rewrites points without this store seeing it.
    store.refresh();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/1/stories/summary`).flush(summary(1, 30, 28));

    expect(store.committedPoints(1)).toBe(30);
  });
});
