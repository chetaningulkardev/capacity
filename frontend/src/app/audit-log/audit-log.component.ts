import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CapacityApiService } from '../capacity-api.service';
import { AuditEvent } from '../models';
import { NotificationService } from '../core/notification.service';
import { SkeletonComponent } from '../shared/skeleton.component';
import { IconComponent } from '../shared/icon.component';

/**
 * The server-side audit trail.
 *
 * It used to read a `localStorage` array, so it could only show what this browser had
 * done, held at most 200 rows, and came with a "Clear All" button that let the audited
 * person erase their own history. The trail is append-only on the server now, which is
 * why there is deliberately no way to clear it from here.
 */
@Component({
  selector: 'app-audit-log',
  standalone: true,
  imports: [CommonModule, FormsModule, SkeletonComponent, IconComponent],
  template: `
    <section class="card">
      <h2><app-icon name="file-text" /> Audit Log</h2>
      <p class="muted">
        Every change made on the server, by anyone. Append-only: entries cannot be edited or deleted.
      </p>

      <div class="field-row">
        <label class="grow"
          >🔍 User<input
            [(ngModel)]="usernameFilter"
            placeholder="Filter by user..."
            (keyup.enter)="reload()"
        /></label>
        <label class="grow"
          >📦 Entity<input
            [(ngModel)]="entityFilter"
            placeholder="Team, Sprint, Story..."
            (keyup.enter)="reload()"
        /></label>
        <button (click)="reload()" class="secondary">Apply</button>
      </div>

      <table *ngIf="!loading && events.length > 0">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">User</th>
            <th scope="col">Action</th>
            <th scope="col">Entity</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let entry of events">
            <td class="small">{{ entry.occurredAt | date: 'medium' }}</td>
            <td>{{ entry.username }}</td>
            <td>
              <span class="role-badge">{{ entry.action }}</span>
            </td>
            <td class="small">{{ entry.entityType }}{{ entry.entityId ? ' #' + entry.entityId : '' }}</td>
            <td>{{ entry.details }}</td>
          </tr>
        </tbody>
      </table>

      <app-skeleton *ngIf="loading" [rows]="6" message="Loading the audit trail." />

      <p class="muted" *ngIf="!loading && events.length === 0">No audit entries yet.</p>

      <div class="action-row" *ngIf="totalPages > 1">
        <button (click)="goTo(page - 1)" [disabled]="page === 0" class="secondary">← Previous</button>
        <span class="muted small">Page {{ page + 1 }} of {{ totalPages }} · {{ totalElements }} entries</span>
        <button (click)="goTo(page + 1)" [disabled]="page + 1 >= totalPages" class="secondary">Next →</button>
      </div>
    </section>
  `
})
export class AuditLogComponent implements OnInit {
  private readonly api = inject(CapacityApiService);
  private readonly notifications = inject(NotificationService);

  events: AuditEvent[] = [];
  usernameFilter = '';
  entityFilter = '';
  page = 0;
  totalPages = 0;
  totalElements = 0;
  loading = false;

  private readonly pageSize = 50;

  ngOnInit(): void {
    this.reload();
  }

  /** Applying a filter returns to the first page: page 4 of the previous result is meaningless. */
  reload(): void {
    this.goTo(0);
  }

  goTo(page: number): void {
    this.loading = true;
    this.api
      .listAuditEvents(Math.max(0, page), this.pageSize, {
        username: this.usernameFilter.trim() || undefined,
        entityType: this.entityFilter.trim() || undefined
      })
      .subscribe({
        next: (result) => {
          this.loading = false;
          this.events = result.content;
          this.page = result.number;
          this.totalPages = result.totalPages;
          this.totalElements = result.totalElements;
        },
        error: () => {
          this.loading = false;
          this.notifications.error('Could not load the audit log');
        }
      });
  }
}
