import { TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LoginComponent } from './login.component';
import { AuthService } from '../core/auth.service';
import { errorInterceptor } from '../core/error.interceptor';
import { environment } from '../../environments/environment';

/**
 * The behaviours worth pinning down are the ones the old inline form got wrong: telling
 * a wrong password apart from a rate-limit block, never leaving a password on screen
 * after a failure, and only reporting success once the server has actually accepted the
 * credentials.
 */
describe('LoginComponent', () => {
  let httpMock: HttpTestingController;
  let auth: AuthService;

  // Sign-in is a token exchange now: the password goes to /auth/login once, and every
  // later request carries a bearer token instead.
  const loginUrl = `${environment.apiBaseUrl}/auth/login`;

  function tokenResponse(username = 'admin', canWrite = true) {
    return {
      accessToken: 'header.payload.signature',
      refreshToken: 'refresh.payload.signature',
      tokenType: 'Bearer',
      expiresIn: 1800,
      username,
      role: canWrite ? 'PLANNER' : 'VIEWER',
      roles: [canWrite ? 'PLANNER' : 'VIEWER'],
      canWrite
    };
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        // The real interceptor, because normalising the failure — including reading
        // Retry-After — is part of what these tests are checking.
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting()
      ]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.clear();
    localStorage.removeItem('capacity-management.username');
  });

  afterEach(() => {
    httpMock.verify();
    auth.clear();
    localStorage.removeItem('capacity-management.username');
  });

  function createComponent() {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function attemptSignIn(component: LoginComponent, username = 'admin', password = 'admin123') {
    component.username = username;
    component.password = password;
    component.submit();
    return httpMock.expectOne(loginUrl);
  }

  it('reports success only after the server accepts the credentials', () => {
    const component = createComponent();
    let signedInAs = '';
    component.signedIn.subscribe((username) => (signedInAs = username));

    attemptSignIn(component).flush(tokenResponse());

    expect(signedInAs).toBe('admin');
    expect(auth.isPlanner()).toBeTrue();
    // The bearer token, not a base64 password.
    expect(auth.authorizationHeader()).toBe('Bearer header.payload.signature');
  });

  it('does not sign in, or call the server, when a field is empty', () => {
    const component = createComponent();

    component.username = '  ';
    component.password = '';
    component.submit();

    httpMock.verify();
    expect(component.showUsernameError()).toBeTrue();
    expect(component.showPasswordError()).toBeTrue();
  });

  it('sends the password exactly once, to the sign-in endpoint', () => {
    const component = createComponent();

    const request = attemptSignIn(component, 'admin', 'admin123');

    // Under HTTP Basic this went out on every call; now it is sent once per session.
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ username: 'admin', password: 'admin123' });
    request.flush(tokenResponse());
  });

  it('clears the stored token when the credentials are rejected', () => {
    const component = createComponent();

    attemptSignIn(component).flush({}, { status: 401, statusText: 'Unauthorized' });

    // A stored token the server refuses is worse than none: every later call fails.
    expect(auth.isAuthenticated()).toBeFalse();
    expect(component.errorMessage).toContain('not correct');
  });

  it('never leaves the password on screen after a failure', () => {
    const component = createComponent();
    component.passwordVisible = true;

    attemptSignIn(component).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(component.password).toBe('');
    expect(component.passwordVisible).toBeFalse();
  });

  it('tells a rate-limit block apart from a wrong password', fakeAsync(() => {
    const component = createComponent();

    attemptSignIn(component).flush(
      {},
      { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '90' } }
    );

    // Saying "wrong password" here would invite exactly the retries that keep the block alive.
    expect(component.errorMessage).toContain('Too many failed attempts');
    expect(component.blockedSeconds).toBe(90);
    expect(component.submitLabel()).toBe('Try again in 90s');

    tick(1000);
    expect(component.blockedSeconds).toBe(89);

    discardPeriodicTasks();
  }));

  it('clears the block once the countdown reaches zero', fakeAsync(() => {
    const component = createComponent();

    attemptSignIn(component).flush(
      {},
      { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '2' } }
    );
    tick(2000);

    expect(component.blockedSeconds).toBe(0);
    expect(component.errorMessage).toBe('');

    discardPeriodicTasks();
  }));

  it('says the server is unreachable rather than blaming the credentials', () => {
    const component = createComponent();

    attemptSignIn(component).error(new ProgressEvent('network error'), { status: 0 });

    expect(component.errorMessage).toContain('Cannot reach the server');
  });

  it('remembers the username, and never the password', () => {
    const component = createComponent();
    component.rememberMe = true;

    attemptSignIn(component, 'asha', 'a-strong-password').flush(tokenResponse('asha', false));

    expect(auth.rememberedUsername()).toBe('asha');
    expect(localStorage.getItem('capacity-management.username')).toBe('asha');
    expect(JSON.stringify(localStorage)).not.toContain('a-strong-password');
  });

  it('forgets the username when the box is cleared', () => {
    localStorage.setItem('capacity-management.username', 'asha');
    const component = createComponent();

    expect(component.username).toBe('asha');
    expect(component.rememberMe).toBeTrue();

    component.rememberMe = false;
    attemptSignIn(component, 'asha').flush(tokenResponse('asha'));

    expect(auth.rememberedUsername()).toBe('');
  });

  it('describes the password field only by messages that are on screen', () => {
    const component = createComponent();

    expect(component.describedByForPassword()).toBeNull();

    component.submitted = true;
    component.password = '';
    expect(component.describedByForPassword()).toBe('login-password-error');

    component.capsLockOn = true;
    expect(component.describedByForPassword()).toBe('login-password-error login-capslock');
  });

  it('warns about Caps Lock, which is the usual cause of a password that should work', () => {
    const component = createComponent();

    component.detectCapsLock({
      getModifierState: (key: string) => key === 'CapsLock'
    } as unknown as KeyboardEvent);

    expect(component.capsLockOn).toBeTrue();
  });
});
