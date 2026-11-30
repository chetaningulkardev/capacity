import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { refreshInterceptor } from './refresh.interceptor';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

/**
 * Access tokens are short-lived on purpose, which only works if expiry is invisible.
 * These cover the conditions that decide whether a retry is right — each one prevents a
 * specific way this can go wrong.
 */
describe('refreshInterceptor', () => {
  let httpMock: HttpTestingController;
  let http: HttpClient;
  let auth: AuthService;

  const teamsUrl = `${environment.apiBaseUrl}/teams`;
  const refreshUrl = `${environment.apiBaseUrl}/auth/refresh`;

  function tokens(accessToken: string) {
    return {
      accessToken,
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
      expiresIn: 1800,
      username: 'admin',
      role: 'PLANNER',
      roles: ['PLANNER'],
      canWrite: true
    };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, refreshInterceptor])),
        provideHttpClientTesting()
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    http = TestBed.inject(HttpClient);
    auth = TestBed.inject(AuthService);
    auth.clear();
  });

  afterEach(() => {
    httpMock.verify();
    auth.clear();
  });

  /** Puts a session in place with both tokens, as a real sign-in would. */
  function signIn(): void {
    http.post(`${environment.apiBaseUrl}/auth/login`, {}).subscribe();
    const login = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    login.flush(tokens('expired-token'));
    // storeTokens is private, so drive it the way the application does.
    (auth as unknown as { storeTokens: (t: unknown) => void }).storeTokens(tokens('expired-token'));
  }

  it('retries once with a fresh token when the old one has expired', () => {
    signIn();
    let succeeded = false;
    http.get(teamsUrl).subscribe(() => (succeeded = true));

    httpMock.expectOne(teamsUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectOne(refreshUrl).flush(tokens('fresh-token'));

    const retried = httpMock.expectOne(teamsUrl);
    // The original request still carried the expired header, so it has to be replaced.
    expect(retried.request.headers.get('Authorization')).toBe('Bearer fresh-token');
    retried.flush([]);

    expect(succeeded).toBeTrue();
  });

  it('does not refresh on a 403, which a new token would not fix', () => {
    signIn();
    let failed = 0;
    http.get(teamsUrl).subscribe({ error: () => failed++ });

    httpMock.expectOne(teamsUrl).flush({}, { status: 403, statusText: 'Forbidden' });

    // A 403 means the token is valid and the user may not do this.
    httpMock.verify();
    expect(failed).toBe(1);
  });

  it('does not refresh when there is no refresh token to exchange', () => {
    auth.setCredentials('admin', 'password', 'PLANNER');
    let failed = 0;
    http.get(teamsUrl).subscribe({ error: () => failed++ });

    httpMock.expectOne(teamsUrl).flush({}, { status: 401, statusText: 'Unauthorized' });

    httpMock.verify();
    expect(failed).toBe(1);
  });

  it('signs the user out when the refresh is itself rejected', () => {
    signIn();
    let failed = 0;
    http.get(teamsUrl).subscribe({ error: () => failed++ });

    httpMock.expectOne(teamsUrl).flush({}, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectOne(refreshUrl).flush({}, { status: 401, statusText: 'Unauthorized' });

    // Leaving stale credentials behind would make every later call fail in silence.
    expect(auth.isAuthenticated()).toBeFalse();
    expect(failed).toBe(1);
  });

  it('never tries to refresh a failed refresh, which would loop', () => {
    signIn();
    let failed = 0;
    http.post(refreshUrl, { refreshToken: 'refresh-token' }).subscribe({ error: () => failed++ });

    httpMock.expectOne(refreshUrl).flush({}, { status: 401, statusText: 'Unauthorized' });

    httpMock.verify();
    expect(failed).toBe(1);
  });
});
