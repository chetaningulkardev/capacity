import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { IntegrationsComponent } from './integrations.component';
import { TeamContextService } from '../core/team-context.service';
import { environment } from '../../environments/environment';

/**
 * Story 7.9. The behaviour worth pinning is that the webhook URL — a bearer credential —
 * never lingers anywhere it could be read.
 */
describe('IntegrationsComponent', () => {
  let httpMock: HttpTestingController;
  let context: TeamContextService;

  const WEBHOOK = {
    id: 1,
    teamId: 3,
    label: '#alpha',
    event: 'OVER_COMMITMENT',
    enabled: true,
    urlHint: 'hooks.slack.com/…abcd',
    version: 0
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IntegrationsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    context = TestBed.inject(TeamContextService);
    context.selectTeam(3);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function render() {
    const fixture = TestBed.createComponent(IntegrationsComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/webhooks`).flush([WEBHOOK]);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the hint rather than the URL, which it never receives', () => {
    const fixture = render();

    expect(fixture.nativeElement.textContent).toContain('hooks.slack.com/…abcd');
  });

  it('refuses a URL that is not https', () => {
    const component = render().componentInstance;
    component.label = '#alpha';
    component.url = 'http://hooks.slack.com/services/a/b/c';

    // The server refuses it too, but a disabled button explains it before the round trip.
    expect(component.canCreate()).toBeFalse();
    component.url = 'https://hooks.slack.com/services/a/b/c';
    expect(component.canCreate()).toBeTrue();
  });

  it('clears the URL from the form once it has been saved', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    component.label = '#alpha';
    component.url = 'https://hooks.slack.com/services/SECRET';
    component.create();

    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/webhooks`).flush(WEBHOOK);
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/webhooks`).flush([WEBHOOK]);

    // A credential has no reason to sit in a form field after it has been stored, where a
    // screenshot or a shoulder would pick it up.
    expect(component.url).toBe('');
  });

  it('disables a destination without deleting it', () => {
    const fixture = render();
    fixture.componentInstance.toggle(WEBHOOK as never);

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/webhooks/1/enabled?enabled=false`);
    request.flush({ ...WEBHOOK, enabled: false });
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/webhooks`).flush([]);
  });
});
