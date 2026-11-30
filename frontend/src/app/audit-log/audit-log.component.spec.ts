import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuditLogComponent } from './audit-log.component';
import { environment } from '../../environments/environment';

/**
 * The audit log's whole point is that it is the server's trail, not this browser's.
 */
describe('AuditLogComponent', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuditLogComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function emptyPage() {
    return { content: [], number: 0, size: 50, totalElements: 0, totalPages: 0 };
  }

  it('reads the trail from the server rather than localStorage', () => {
    localStorage.setItem('audit_log', JSON.stringify([{ action: 'STALE' }]));

    const fixture = TestBed.createComponent(AuditLogComponent);
    fixture.detectChanges();

    const request = httpMock.expectOne(`${environment.apiBaseUrl}/audit-events?page=0&size=50`);
    expect(request.request.method).toBe('GET');
    request.flush({
      ...emptyPage(),
      content: [
        {
          id: 1,
          occurredAt: '2026-08-25T08:00:00Z',
          username: 'admin',
          action: 'TEAM_CREATED',
          entityType: 'Team',
          entityId: 7,
          details: 'name=Squad A'
        }
      ],
      totalElements: 1,
      totalPages: 1
    });

    expect(fixture.componentInstance.events.length).toBe(1);
    expect(fixture.componentInstance.events[0].action).toBe('TEAM_CREATED');

    localStorage.removeItem('audit_log');
  });

  it('sends the filters as query parameters and returns to the first page', () => {
    const fixture = TestBed.createComponent(AuditLogComponent);
    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiBaseUrl}/audit-events?page=0&size=50`).flush(emptyPage());

    fixture.componentInstance.page = 3;
    fixture.componentInstance.usernameFilter = 'asha';
    fixture.componentInstance.entityFilter = 'Sprint';
    fixture.componentInstance.reload();

    httpMock
      .expectOne(`${environment.apiBaseUrl}/audit-events?page=0&size=50&username=asha&entityType=Sprint`)
      .flush(emptyPage());
  });
});
