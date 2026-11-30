import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AccessControlComponent } from './access-control.component';
import { AuthService } from '../core/auth.service';
import { environment } from '../../environments/environment';

/**
 * Account administration replaced a page that could only change which password this
 * browser sent. The behaviours worth pinning down are the ones that stop a user being
 * signed out or shown controls they cannot use.
 */
describe('AccessControlComponent', () => {
  let httpMock: HttpTestingController;
  let auth: AuthService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccessControlComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.setCredentials('admin', 'first-password', 'PLANNER');
  });

  afterEach(() => {
    httpMock.verify();
    auth.clear();
  });

  /** Every reload asks for users and for the team list the access picker renders. */
  function flushReload(users?: unknown[]) {
    httpMock.expectOne(`${environment.apiBaseUrl}/users`).flush(
      users ?? [
        { id: 1, username: 'admin', role: 'PLANNER', enabled: true, allTeams: true, teamIds: [] },
        {
          id: 2,
          username: 'viewer',
          role: 'VIEWER',
          enabled: true,
          allTeams: false,
          teamIds: [7]
        }
      ]
    );
    httpMock.expectOne(`${environment.apiBaseUrl}/teams`).flush([
      { id: 7, name: 'Alpha' },
      { id: 8, name: 'Beta' }
    ]);
  }

  function createPlannerComponent() {
    const fixture = TestBed.createComponent(AccessControlComponent);
    fixture.detectChanges();
    flushReload();
    return fixture;
  }

  it('loads the user list for a planner', () => {
    const fixture = createPlannerComponent();

    expect(fixture.componentInstance.users.length).toBe(2);
    expect(fixture.componentInstance.currentUsername).toBe('admin');
  });

  it('does not ask for the user list when the signed-in user cannot write', () => {
    auth.setCredentials('viewer', 'secret', 'VIEWER');

    const fixture = TestBed.createComponent(AccessControlComponent);
    fixture.detectChanges();

    // A viewer is refused by the server anyway; not asking avoids a pointless 403.
    httpMock.verify();
    expect(fixture.componentInstance.canWrite).toBeFalse();
  });

  it('changes the password without disturbing the session', () => {
    const fixture = createPlannerComponent();
    const component = fixture.componentInstance;
    const before = auth.authorizationHeader();

    component.currentPassword = 'first-password';
    component.newPassword = 'second-password';
    component.changeOwnPassword();

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/users/me/password`);
    expect(request.request.body).toEqual({
      currentPassword: 'first-password',
      newPassword: 'second-password'
    });
    request.flush(null);

    // The bearer token is signed, not derived from the password, so it keeps working
    // until it expires. Under Basic auth the stored credential had to be rebuilt here or
    // the very next request would have signed the user out.
    expect(auth.authorizationHeader()).toBe(before);
  });

  it('reloads the table when the server refuses a role change', () => {
    const fixture = createPlannerComponent();

    fixture.componentInstance.changeRole(fixture.componentInstance.users[0], 'VIEWER');
    httpMock
      .expectOne(`${environment.apiBaseUrl}/users/1`)
      .flush({ detail: 'last planner' }, { status: 409, statusText: 'Conflict' });

    // Reloading is what stops the table showing a change that was never accepted.
    flushReload([]);
  });

  it('summarises how many teams a restricted account can reach', () => {
    const fixture = createPlannerComponent();
    const [unrestricted, restricted] = fixture.componentInstance.users;

    expect(fixture.componentInstance.scopeSummary(unrestricted)).toBe('All teams');
    expect(fixture.componentInstance.scopeSummary(restricted)).toBe('1 team');
  });

  it('sends the picked teams when narrowing an account', () => {
    const fixture = createPlannerComponent();
    const component = fixture.componentInstance;

    component.editScope(component.users[0]);
    component.scopeAllTeams = false;
    component.toggleScopeTeam(8);
    component.saveScope(component.users[0]);

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/users/1`);
    expect(request.request.body).toEqual({ allTeams: false, teamIds: [8] });
    request.flush({});
    flushReload([]);
  });

  it('drops the team list when an account is widened to everything', () => {
    const fixture = createPlannerComponent();
    const component = fixture.componentInstance;

    component.editScope(component.users[1]);
    expect(component.scopeTeamIds).toEqual([7]);
    component.scopeAllTeams = true;
    component.saveScope(component.users[1]);

    // Keeping the stale ids would leave a list that quietly reappears if the account is
    // narrowed again later.
    const request = httpMock.expectOne(`${environment.apiBaseUrl}/users/2`);
    expect(request.request.body).toEqual({ allTeams: true, teamIds: [] });
    request.flush({});
    flushReload([]);
  });

  it('refuses to create a restricted account with no teams', () => {
    const fixture = createPlannerComponent();
    const component = fixture.componentInstance;

    component.newUsername = 'scoped';
    component.newUserPassword = 'a-long-password';
    component.newUserAllTeams = false;

    // The server rejects this; disabling the button explains it before the round trip.
    expect(component.canCreate).toBeFalse();
    component.toggleNewUserTeam(7);
    expect(component.canCreate).toBeTrue();
  });

  it('sends the scope when creating a user', () => {
    const fixture = createPlannerComponent();
    const component = fixture.componentInstance;

    component.newUsername = 'scoped';
    component.newUserPassword = 'a-long-password';
    component.newUserAllTeams = false;
    component.toggleNewUserTeam(7);
    component.create();

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/users`);
    expect(request.request.body).toEqual({
      username: 'scoped',
      password: 'a-long-password',
      role: 'VIEWER',
      allTeams: false,
      teamIds: [7]
    });
    request.flush({});
    flushReload([]);
  });
});
