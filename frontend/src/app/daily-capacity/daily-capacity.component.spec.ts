import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DailyCapacityComponent } from './daily-capacity.component';
import { environment } from '../../environments/environment';
import { Member, Sprint } from '../models';

/**
 * The grid's contract: a cell showing the standard day is not stored, and changing one
 * records an override the server's capacity formula actually uses.
 */
describe('DailyCapacityComponent', () => {
  let httpMock: HttpTestingController;

  const sprint: Sprint = {
    id: 5,
    teamId: 1,
    name: 'Sprint 1',
    startDate: '2026-04-01',
    endDate: '2026-04-03',
    workingDays: 3,
    hoursPerDay: 8,
    focusFactor: 1,
    goal: null,
    status: 'ACTIVE',
    version: 0
  };

  const member: Member = {
    id: 9,
    teamId: 1,
    name: 'Asha',
    allocationPercent: 1,
    role: 'Developer',
    skills: null
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DailyCapacityComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function createComponent() {
    const fixture = TestBed.createComponent(DailyCapacityComponent);
    const component = fixture.componentInstance;
    // setInput rather than assignment: ngOnChanges is what loads the overrides, and it
    // only runs for inputs Angular knows were set.
    fixture.componentRef.setInput('selectedTeamId', 1);
    fixture.componentRef.setInput('selectedSprint', sprint);
    fixture.componentRef.setInput('members', [member]);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/daily-capacity`).flush([]);
    return component;
  }

  it('shows the sprint standard day for a member with no override', () => {
    const component = createComponent();

    expect(component.hoursFor(member.id, new Date(2026, 3, 1))).toBe(8);
    expect(component.hasOverride(member.id, new Date(2026, 3, 1))).toBeFalse();
  });

  it('stores an override when a day differs from the standard', () => {
    const component = createComponent();

    component.setHours(member, new Date(2026, 3, 2), 4);

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/sprints/5/daily-capacity`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ memberId: 9, date: '2026-04-02', hours: 4 });
    request.flush({ id: 77, sprintId: 5, memberId: 9, date: '2026-04-02', hours: 4 });

    expect(component.hoursFor(member.id, new Date(2026, 3, 2))).toBe(4);
    expect(component.hasOverride(member.id, new Date(2026, 3, 2))).toBeTrue();
  });

  it('deletes the override when the standard day is typed back in', () => {
    const component = createComponent();

    component.setHours(member, new Date(2026, 3, 2), 4);
    httpMock
      .expectOne(`${environment.apiBaseUrl}/sprints/5/daily-capacity`)
      .flush({ id: 77, sprintId: 5, memberId: 9, date: '2026-04-02', hours: 4 });

    component.setHours(member, new Date(2026, 3, 2), 8);

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/daily-capacity/77`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);

    expect(component.hasOverride(member.id, new Date(2026, 3, 2))).toBeFalse();
  });

  it('does not write anything for a value that already matches the standard day', () => {
    const component = createComponent();

    component.setHours(member, new Date(2026, 3, 1), 8);

    httpMock.verify();
  });
});
