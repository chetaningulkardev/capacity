import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SprintCommitmentComponent } from './sprint-commitment.component';
import { environment } from '../../environments/environment';
import { Sprint } from '../models';

/**
 * The commitment report used to be keyed in the browser by a free-text sprint name, so
 * two people typing "Sprint 14" and "sprint-14" produced two private reports of the same
 * sprint. It belongs to the sprint now.
 */
describe('SprintCommitmentComponent', () => {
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

  const storedRow = {
    id: 11,
    sprintId: 5,
    teamName: 'Squad A',
    scope: 'Login',
    committedPoints: 21,
    confidence: 'MEDIUM',
    remarksJira: 'READY',
    capacityHours: 80,
    overspill: '',
    todoSupport: '',
    position: 0
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SprintCommitmentComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createComponent(rows: unknown[] = []) {
    const fixture = TestBed.createComponent(SprintCommitmentComponent);
    fixture.componentRef.setInput('sprints', [sprint]);
    fixture.componentRef.setInput('selectedSprint', sprint);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/commitments`).flush(rows);
    return fixture;
  }

  it('loads the report for the sprint the rest of the application is looking at', () => {
    const fixture = createComponent([storedRow]);

    expect(fixture.componentInstance.selectedSprintId).toBe(5);
    expect(fixture.componentInstance.rows[0].teamName).toBe('Squad A');
    expect(fixture.componentInstance.rows[0].missionStatement).toBe('Login');
  });

  it('derives capacity in story points from the hours, at eight hours a point', () => {
    const fixture = createComponent([storedRow]);

    expect(fixture.componentInstance.capacitySP(fixture.componentInstance.rows[0])).toBe(10);
  });

  it('posts a row that has never been saved and puts one that has', () => {
    const fixture = createComponent([storedRow]);
    const component = fixture.componentInstance;

    component.saveRow(0);
    const update = httpMock.expectOne(`${environment.apiBaseUrl}/commitments/11`);
    expect(update.request.method).toBe('PUT');
    update.flush(storedRow);

    component.addRow();
    component.rows[1].teamName = 'Squad B';
    component.saveRow(1);
    const create = httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/commitments`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body.teamName).toBe('Squad B');
    create.flush({ ...storedRow, id: 12, teamName: 'Squad B', position: 1 });
  });

  it('removes an unsaved row locally without calling the server', () => {
    const fixture = createComponent();
    const component = fixture.componentInstance;

    component.addRow();
    component.deleteRow(0);

    expect(component.rows.length).toBe(0);
    httpMock.verify();
  });

  it('marks a row with overspill as overcommitted', () => {
    const fixture = createComponent([{ ...storedRow, overspill: '5 points' }]);

    expect(fixture.componentInstance.rowStatus(fixture.componentInstance.rows[0])).toBe('overcommitted');
  });
});
