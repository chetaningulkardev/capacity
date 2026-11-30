import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TeamHealthComponent } from './team-health.component';
import { TeamContextService } from '../core/team-context.service';
import { environment } from '../../environments/environment';

/** Story 7.8. */
describe('TeamHealthComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeamHealthComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    TestBed.inject(TeamContextService).selectTeam(3);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function render(health: object) {
    const fixture = TestBed.createComponent(TeamHealthComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/teams/3/health`).flush(health);
    fixture.detectChanges();
    return fixture;
  }

  it('explains that there is no history rather than reporting zero', () => {
    const fixture = render({
      planningAccuracy: 0,
      spilloverRate: 0,
      churnRate: 0,
      sprintsAnalysed: 0,
      sprints: []
    });

    // Zero percent accuracy reads as a catastrophically bad team, not a new one.
    expect(fixture.nativeElement.textContent).toContain('No closed sprints');
    expect(fixture.nativeElement.textContent).not.toContain('0%');
  });

  it('reads the accuracy figure rather than leaving it to be interpreted', () => {
    const component = render({
      planningAccuracy: 100,
      spilloverRate: 0,
      churnRate: 0,
      sprintsAnalysed: 1,
      sprints: []
    }).componentInstance;

    expect(component.accuracyReading(100)).toContain('match');
    expect(component.accuracyReading(60)).toContain('over-committing');
    // The comfortable failure, and therefore the one that survives longest unchallenged.
    expect(component.accuracyReading(140)).toContain('under-committing');
  });

  it('shows each sprint, so one bad sprint is visible as one bad sprint', () => {
    const fixture = render({
      planningAccuracy: 75,
      spilloverRate: 25,
      churnRate: 10,
      sprintsAnalysed: 2,
      sprints: [
        {
          sprintId: 1,
          sprintName: 'Sprint 1',
          committedPoints: 20,
          deliveredPoints: 20,
          planningAccuracy: 100,
          totalStories: 5,
          addedAfterStart: 0
        },
        {
          sprintId: 2,
          sprintName: 'Sprint 2',
          committedPoints: 20,
          deliveredPoints: 10,
          planningAccuracy: 50,
          totalStories: 5,
          addedAfterStart: 2
        }
      ]
    });

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Sprint 1');
    expect(text).toContain('Sprint 2');
  });
});
