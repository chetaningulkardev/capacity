import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BurndownComponent } from './burndown.component';
import { environment } from '../../environments/environment';
import { Sprint } from '../models';

/**
 * The burndown chart used to be computed from a `localStorage` array, so it only ever
 * showed what this browser had logged.
 */
describe('BurndownComponent', () => {
  let httpMock: HttpTestingController;

  const sprint: Sprint = {
    id: 5,
    teamId: 1,
    name: 'Sprint 1',
    startDate: '2026-04-01',
    endDate: '2026-04-14',
    workingDays: 10,
    hoursPerDay: 8,
    focusFactor: 1,
    goal: null,
    status: 'ACTIVE',
    version: 0
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BurndownComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createComponent(points: unknown[] = []) {
    const fixture = TestBed.createComponent(BurndownComponent);
    fixture.componentRef.setInput('selectedSprint', sprint);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/burndown`).flush(points);
    return fixture;
  }

  it('reads the history from the server', () => {
    const fixture = createComponent([
      { id: 1, sprintId: 5, date: '2026-04-01', remainingPoints: 40 },
      { id: 2, sprintId: 5, date: '2026-04-02', remainingPoints: 30 }
    ]);

    expect(fixture.componentInstance.burndownPoints().length).toBe(2);
  });

  it('plots the highest remaining figure at the top of the chart', () => {
    const fixture = createComponent([
      { id: 1, sprintId: 5, date: '2026-04-01', remainingPoints: 40 },
      { id: 2, sprintId: 5, date: '2026-04-02', remainingPoints: 20 }
    ]);

    const [first, second] = fixture.componentInstance.chartPoints();
    // Lower y is higher on screen, so the larger remaining figure must sit above.
    expect(first.y).toBeLessThan(second.y);
  });

  it("records today's figure and reloads rather than trusting its own copy", () => {
    const fixture = createComponent();
    fixture.componentInstance.burndownTodayValue = 25;

    fixture.componentInstance.logPoint();

    const put = httpMock.expectOne(
      (request) => request.url === `${environment.apiBaseUrl}/sprints/5/burndown` && request.method === 'PUT'
    );
    expect(put.request.body.remainingPoints).toBe(25);
    put.flush({ id: 3, sprintId: 5, date: put.request.body.date, remainingPoints: 25 });

    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/burndown`).flush([]);
  });

  it('deletes a single point by id', () => {
    const fixture = createComponent([{ id: 9, sprintId: 5, date: '2026-04-01', remainingPoints: 40 }]);

    fixture.componentInstance.removePoint(fixture.componentInstance.burndownPoints()[0]);

    httpMock.expectOne(`${environment.apiBaseUrl}/burndown/9`).flush(null);
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/burndown`).flush([]);
  });
});
