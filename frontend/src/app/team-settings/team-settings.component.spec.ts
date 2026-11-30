import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TeamSettingsComponent } from './team-settings.component';
import { environment } from '../../environments/environment';

/**
 * Team defaults replaced per-browser preferences, so two planners could previously derive
 * different numbers from identical server data.
 */
describe('TeamSettingsComponent', () => {
  let httpMock: HttpTestingController;

  const defaults = { teamId: 1, focusFactor: 0.85, hoursPerDay: 8, workingDays: 10, hoursPerPoint: 6 };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeamSettingsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createComponent() {
    const fixture = TestBed.createComponent(TeamSettingsComponent);
    fixture.componentRef.setInput('selectedTeam', { id: 1, name: 'Squad A' });
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/1/settings`).flush(defaults);
    return fixture;
  }

  it('loads the team defaults instead of assuming them', () => {
    const fixture = createComponent();

    expect(fixture.componentInstance.settings).toEqual(defaults);
  });

  it('saves the defaults and tells the shell so the next sprint uses them', () => {
    const fixture = createComponent();
    const component = fixture.componentInstance;
    let emitted: unknown = null;
    component.settingsSaved.subscribe((settings) => (emitted = settings));

    component.settings!.focusFactor = 0.7;
    component.save();

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/teams/1/settings`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.focusFactor).toBe(0.7);
    request.flush({ ...defaults, focusFactor: 0.7 });

    expect(emitted).toEqual({ ...defaults, focusFactor: 0.7 });
    expect(component.saving).toBeFalse();
  });

  it('asks for nothing when no team is selected', () => {
    const fixture = TestBed.createComponent(TeamSettingsComponent);
    fixture.detectChanges();

    httpMock.verify();
    expect(fixture.componentInstance.settings).toBeNull();
  });
});
