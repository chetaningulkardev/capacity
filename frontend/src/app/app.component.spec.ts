import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { AuthService } from './core/auth.service';
import { PreferencesService } from './core/preferences.service';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.inject(AuthService).clear();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('holds the welcome tour back until the user is signed in', () => {
    // The tour is a modal overlay rendered as a sibling of the sign-in panel. While it
    // showed for a signed-out user it covered the form and swallowed the click on
    // "Sign in", so a fresh browser could not sign in at all. Found by the e2e suite.
    expect(TestBed.inject(PreferencesService).hasCompletedOnboarding()).toBeFalse();

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.isAuthenticated()).toBeFalse();
    expect(fixture.nativeElement.querySelector('[aria-label="Welcome tour"]')).toBeNull();
  });

  it('shows the welcome tour once a first-time user has signed in', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    TestBed.inject(AuthService).setCredentials('admin', 'a-password', 'PLANNER');
    fixture.componentInstance.onSignedIn('admin');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[aria-label="Welcome tour"]')).not.toBeNull();
  });
});
