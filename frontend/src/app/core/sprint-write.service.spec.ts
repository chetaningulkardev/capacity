import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SprintWriteService } from './sprint-write.service';
import { TeamContextService } from './team-context.service';
import { NotificationService } from './notification.service';
import { environment } from '../../environments/environment';
import { Sprint } from '../models';

const SPRINT = {
  id: 5,
  teamId: 1,
  name: 'Sprint 21',
  startDate: '2026-03-02',
  endDate: '2026-03-13',
  workingDays: 10,
  hoursPerDay: 8,
  focusFactor: 0.8,
  status: 'PLANNING',
  version: 3
} as Sprint;

describe('SprintWriteService', () => {
  let writes: SprintWriteService;
  let context: TeamContextService;
  let notifications: NotificationService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    writes = TestBed.inject(SprintWriteService);
    context = TestBed.inject(TeamContextService);
    notifications = TestBed.inject(NotificationService);
    httpMock = TestBed.inject(HttpTestingController);
    context.setTeams([{ id: 1, name: 'Alpha' }] as never);
    context.setSprints([SPRINT]);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('sends the whole sprint back with the version when changing status', () => {
    writes.setStatus(5, 'active');

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5`);
    // The endpoint replaces the row, so omitting a field would blank it — and omitting
    // `version` fails the optimistic-locking check outright.
    expect(request.request.body.name).toBe('Sprint 21');
    expect(request.request.body.version).toBe(3);
    expect(request.request.body.status).toBe('ACTIVE');
    request.flush({ ...SPRINT, status: 'ACTIVE' });
  });

  it('translates the page\u2019s labels into the server\u2019s vocabulary', () => {
    writes.setStatus(5, 'completed');

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5`);
    expect(request.request.body.status).toBe('CLOSED');
    request.flush(SPRINT);
  });

  it('refuses an activity dated outside the sprint', () => {
    context.selectSprint(5);
    writes.addActivity({ memberId: 7, category: 'vacation', hours: 8, date: '2026-04-01' });

    // The server would accept it and deduct nothing, so the user would see no change and
    // no explanation.
    expect(notifications.current()?.kind).toBe('error');
  });

  it('refuses an activity dated on a weekend', () => {
    context.selectSprint(5);
    // 2026-03-07 is a Saturday, inside the sprint.
    writes.addActivity({ memberId: 7, category: 'vacation', hours: 8, date: '2026-03-07' });

    expect(notifications.current()?.message).toContain('weekend');
  });

  it('records leave on a working day inside the sprint', () => {
    context.selectSprint(5);
    writes.addActivity({ memberId: 7, category: 'vacation', hours: 8, date: '2026-03-04' });

    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/leaves`).flush({});
    // Leave feeds the capacity formula, so the cached figures are refetched.
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/capacity`).flush(null);
    expect(notifications.current()?.kind).toBe('success');
  });

  it('routes training to the training endpoint, not leave', () => {
    context.selectSprint(5);
    writes.addActivity({ memberId: 7, category: 'training', hours: 4, date: '2026-03-04' });

    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/trainings`).flush({});
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/capacity`).flush(null);
  });

  it('clones a sprint into the slot after it, carrying its ceremonies', () => {
    context.selectTeam(1);
    writes.clone(SPRINT);

    const create = httpMock.expectOne(`${environment.apiBaseUrl}/teams/1/sprints`);
    // Starts the day the previous one ends and runs the same length: a fixed cadence.
    expect(create.request.body.name).toBe('Sprint 22');
    expect(create.request.body.startDate).toBe('2026-03-14');
    expect(create.request.body.endDate).toBe('2026-03-25');
    create.flush({ ...SPRINT, id: 6, name: 'Sprint 22' });

    // Ceremonies are the part nobody wants to retype, and the reason cloning exists.
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/ceremonies`).flush([]);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/1/sprints`).flush([]);
  });

  it('falls back to "(copy)" when the name has no number to increment', () => {
    context.selectTeam(1);
    writes.clone({ ...SPRINT, name: 'Hardening' } as Sprint);

    const create = httpMock.expectOne(`${environment.apiBaseUrl}/teams/1/sprints`);
    expect(create.request.body.name).toBe('Hardening (copy)');
    create.flush({ ...SPRINT, id: 6 });
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/ceremonies`).flush([]);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/1/sprints`).flush([]);
  });

  it('clears the selection when the selected sprint is deleted', () => {
    context.selectTeam(1);
    context.selectSprint(5);

    writes.delete(5);
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5`).flush(null);

    expect(context.selectedSprintId()).toBeNull();
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/1/sprints`).flush([]);
  });

  it('reports how many standard ceremonies actually landed', () => {
    context.selectSprint(5);
    writes.addStandardCeremonies();

    const requests = httpMock.match(`${environment.apiBaseUrl}/sprints/5/ceremonies`);
    expect(requests.length).toBe(5);
    requests.slice(0, 4).forEach((request) => request.flush({}));
    requests[4].flush(null, { status: 400, statusText: 'Bad Request' });

    // Silence on partial failure hid ceremonies that were never created.
    expect(notifications.current()?.message).toContain('4 of 5');
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/ceremonies`).flush([]);
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/capacity`).flush(null);
  });
});
