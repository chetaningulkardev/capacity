import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PlanningWriteService } from './planning-write.service';
import { TeamContextService } from './team-context.service';
import { NotificationService } from './notification.service';
import { environment } from '../../environments/environment';

describe('PlanningWriteService', () => {
  let writes: PlanningWriteService;
  let context: TeamContextService;
  let notifications: NotificationService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    writes = TestBed.inject(PlanningWriteService);
    context = TestBed.inject(TeamContextService);
    notifications = TestBed.inject(NotificationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('refuses a blank team name without troubling the server', () => {
    writes.createTeam('   ');

    expect(notifications.current()?.kind).toBe('error');
    // `httpMock.verify()` asserts no request was made.
  });

  it('trims the name it sends and reloads the list', () => {
    writes.createTeam('  Platform  ');

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/teams`);
    expect(request.request.body).toEqual({ name: 'Platform' });
    request.flush({ id: 1, name: 'Platform' });

    httpMock.expectOne(`${environment.apiBaseUrl}/teams`).flush([{ id: 1, name: 'Platform' }]);
    expect(notifications.current()?.kind).toBe('success');
  });

  it('clears the selection when the selected team is deleted', () => {
    context.setTeams([{ id: 1, name: 'Platform' }] as never);
    context.selectTeam(1);

    writes.deleteTeam(1);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/1`).flush(null);

    // Leaving the id in place would have every page rendering against a team that the
    // server has just removed.
    expect(context.selectedTeamId()).toBeNull();
    httpMock.expectOne(`${environment.apiBaseUrl}/teams`).flush([]);
  });

  it('leaves the selection alone when a different team is deleted', () => {
    context.setTeams([{ id: 1, name: 'A' } as never, { id: 2, name: 'B' } as never]);
    context.selectTeam(1);

    writes.deleteTeam(2);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2`).flush(null);

    expect(context.selectedTeamId()).toBe(1);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams`).flush([]);
  });

  it('converts an allocation percentage to the fraction the API expects', () => {
    context.selectTeam(3);

    writes.createMember({ name: 'Asha', allocationPct: 80, role: 'Developer', skills: 'React' });

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/members`);
    // 80% is 0.8 on the wire; sending 80 would have made everyone eighty times over-allocated.
    expect(request.request.body.allocationPercent).toBe(0.8);
    request.flush({ id: 7 });
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/members`).flush([]);
  });

  it('refuses to add a member with no team selected', () => {
    writes.createMember({ name: 'Asha', allocationPct: 100 });

    expect(notifications.current()?.kind).toBe('error');
  });

  it('reports how many rows of a bulk import actually landed', () => {
    context.selectTeam(3);

    writes.bulkImportMembers([
      { name: 'A', allocationPct: 100 },
      { name: 'B', allocationPct: 100 }
    ]);

    const requests = httpMock.match(`${environment.apiBaseUrl}/teams/3/members`);
    expect(requests.length).toBe(2);
    requests[0].flush({ id: 1 });
    requests[1].flush(null, { status: 400, statusText: 'Bad Request' });

    // Reporting plain success here is what let a paste of thirty names quietly become two.
    expect(notifications.current()?.kind).toBe('error');
    expect(notifications.current()?.message).toContain('1 of 2');
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/members`).flush([]);
  });

  it('patches one member in place rather than refetching the team', () => {
    context.setMembers([
      { id: 7, teamId: 3, name: 'Asha', allocationPct: 100 } as never,
      { id: 8, teamId: 3, name: 'Ben', allocationPct: 100 } as never
    ]);

    writes.updateMember(7, { name: 'Asha Patel', allocationPct: 90 });
    httpMock
      .expectOne(`${environment.apiBaseUrl}/members/7`)
      .flush({ id: 7, teamId: 3, name: 'Asha Patel', allocationPct: 90 });

    expect(context.members()[0].name).toBe('Asha Patel');
    expect(context.members()[1].name).toBe('Ben');
  });
});
