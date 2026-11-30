import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TeamContextService } from './team-context.service';
import { environment } from '../../environments/environment';

/**
 * The team and sprint every page reads.
 *
 * The behaviour worth pinning is the split between holding state and fetching it: the two
 * were tangled here, and the shell's own loaders ran alongside this service's, so a single
 * team selection issued six requests where three were needed.
 */
describe('TeamContextService', () => {
  let service: TeamContextService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(TeamContextService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('selecting a team records it without fetching anything', () => {
    service.selectTeam(1);

    expect(service.selectedTeamId()).toBe(1);
    // `httpMock.verify()` in afterEach is the assertion: any request would fail it. This
    // is the double-fetch guard — the shell loads and pushes the results back in.
  });

  it('drops the previous team\u2019s lists and sprint when the team changes', () => {
    service.setMembers([{ id: 9, teamId: 1, name: 'Asha', allocationPct: 100 } as never]);
    service.setSprints([{ id: 4, teamId: 1, name: 'S1' } as never]);
    service.selectSprint(4);

    service.selectTeam(2);

    // Keeping any of these would leave a page rendering one team's numbers under
    // another team's name.
    expect(service.members()).toEqual([]);
    expect(service.sprints()).toEqual([]);
    expect(service.selectedSprintId()).toBeNull();
  });

  it('loads the lists only when asked, for a caller with no loader of its own', () => {
    service.selectTeam(3);
    service.loadSelectedTeam();

    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/members`).flush([]);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/sprints`).flush([]);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/settings`).flush(null);
  });

  it('loads nothing when no team is selected', () => {
    service.selectTeam(null);
    service.loadSelectedTeam();
  });

  it('restores the team a user last looked at', () => {
    // Without this, every refresh and every deep link arrived at "Select a team".
    localStorage.setItem('selectedTeamId', '2');
    service.setTeams([{ id: 1, name: 'A' } as never, { id: 2, name: 'B' } as never]);

    service.restoreSelection();

    expect(service.selectedTeamId()).toBe(2);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2/members`).flush([]);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2/sprints`).flush([]);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2/settings`).flush(null);
  });

  it('restores the sprint too, but only if it still belongs to that team', () => {
    localStorage.setItem('selectedTeamId', '2');
    localStorage.setItem('selectedSprintId', '5');
    service.setTeams([{ id: 2, name: 'B' } as never]);

    service.restoreSelection();
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2/members`).flush([]);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2/settings`).flush(null);

    // Confirmed against the list already being fetched, not a second request for it.
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2/sprints`).flush([{ id: 5, teamId: 2 }]);
    expect(service.selectedSprintId()).toBe(5);
  });

  it('does not restore a sprint that has since been deleted', () => {
    localStorage.setItem('selectedTeamId', '2');
    localStorage.setItem('selectedSprintId', '5');
    service.setTeams([{ id: 2, name: 'B' } as never]);

    service.restoreSelection();
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2/members`).flush([]);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2/settings`).flush(null);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/2/sprints`).flush([{ id: 6, teamId: 2 }]);

    expect(service.selectedSprintId()).toBeNull();
  });

  it('discards a remembered team the account can no longer reach', () => {
    localStorage.setItem('selectedTeamId', '99');
    service.setTeams([{ id: 1, name: 'A' } as never]);

    service.restoreSelection();

    // A deleted team, or one this user has been scoped out of, must not be restored into
    // a page that would then fail to load it.
    expect(service.selectedTeamId()).toBeNull();
  });

  it('forgets the selection when the context is cleared', () => {
    service.selectTeam(3);
    expect(localStorage.getItem('selectedTeamId')).toBe('3');

    service.clear();

    // A restore replaces the server's data, so a remembered id may no longer mean anything.
    expect(localStorage.getItem('selectedTeamId')).toBeNull();
  });

  it('derives the selected team from the list so the two cannot disagree', () => {
    service.setTeams([
      { id: 1, name: 'Customer Experience' },
      { id: 2, name: 'Guardians' }
    ] as never);
    service.selectTeam(2);

    expect(service.selectedTeam()?.name).toBe('Guardians');

    // A team that is no longer in the list resolves to null rather than to a stale copy.
    service.setTeams([{ id: 1, name: 'Customer Experience' }] as never);
    expect(service.selectedTeam()).toBeNull();
  });
});
