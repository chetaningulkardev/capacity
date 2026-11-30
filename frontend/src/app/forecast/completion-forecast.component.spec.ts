import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CompletionForecastComponent } from './completion-forecast.component';
import { errorInterceptor } from '../core/error.interceptor';
import { TeamContextService } from '../core/team-context.service';
import { environment } from '../../environments/environment';

/** Story 7.3. */
describe('CompletionForecastComponent', () => {
  let httpMock: HttpTestingController;
  let context: TeamContextService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CompletionForecastComponent],
      // The real error interceptor, because it is what turns an RFC 7807 body into the
      // ApiError this component reads. Stubbing its output would test a shape nothing
      // produces.
      providers: [provideHttpClient(withInterceptors([errorInterceptor])), provideHttpClientTesting()]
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
    const fixture = TestBed.createComponent(CompletionForecastComponent);
    fixture.detectChanges();
    return fixture;
  }

  const FORECAST = {
    backlogPoints: 100,
    sampleSprints: 4,
    observedVelocities: [20, 30, 25, 35],
    percentiles: [
      { confidence: 50, sprints: 4 },
      { confidence: 85, sprints: 5 }
    ],
    trials: 10000
  };

  it('asks for the selected team', () => {
    const fixture = render();
    fixture.componentInstance.backlogPoints = 100;
    fixture.componentInstance.run();

    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/forecast?backlogPoints=100`).flush(FORECAST);
    expect(fixture.componentInstance.forecast()?.sampleSprints).toBe(4);
  });

  it('shows the sprints it was derived from', () => {
    const fixture = render();
    fixture.componentInstance.run();
    httpMock.expectOne((request) => request.url.includes('/forecast')).flush(FORECAST);
    fixture.detectChanges();

    // A forecast that hides its inputs invites more trust than it has earned.
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('4 completed sprints');
    expect(text).toContain('20, 30, 25, 35');
  });

  it("surfaces the server's explanation when there is too little history", () => {
    const fixture = render();
    fixture.componentInstance.run();
    httpMock
      .expectOne((request) => request.url.includes('/forecast'))
      .flush(
        { detail: 'Need at least 3 completed sprints with delivered points to forecast.' },
        { status: 400, statusText: 'Bad Request' }
      );
    fixture.detectChanges();

    // "Could not forecast" would leave the user with nothing to act on; the server knows
    // exactly how many sprints are missing.
    expect(fixture.componentInstance.problem()).toContain('3 completed sprints');
    expect(fixture.componentInstance.forecast()).toBeNull();
  });

  it('does not ask for a backlog of zero', () => {
    const fixture = render();
    fixture.componentInstance.backlogPoints = 0;
    fixture.componentInstance.run();
    // httpMock.verify() in afterEach is the assertion.
  });
});
