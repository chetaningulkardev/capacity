import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CapacityApiService } from '../capacity-api.service';
import { ConfirmService } from '../core/confirm.service';
import { NotificationService } from '../core/notification.service';
import { TeamContextService } from '../core/team-context.service';
import { IconButtonComponent } from '../shared/icon-button.component';
import { Webhook, WebhookEvent } from '../models';
import { IconComponent } from '../shared/icon.component';

/**
 * Story 7.9 — where this team's notifications go.
 *
 * The URL is write-only. It is a bearer credential — anyone holding a Slack or Teams
 * incoming-webhook URL can post into that channel — so the server returns only a hint, and
 * this page shows the hint. Changing a destination means entering the new URL, not editing
 * the old one, because the old one was never sent here to edit.
 */
@Component({
  selector: 'app-integrations',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, IconComponent],
  template: `
    <section class="card">
      <h2 class="section-title"><app-icon name="bell" /> Notifications</h2>
      <p class="muted">
        Post to Slack or Microsoft Teams when something happens that is worth interrupting somebody for. Both
        accept the same incoming-webhook URL.
      </p>

      <p class="muted" *ngIf="!context.selectedTeamId()">Select a team to configure notifications.</p>

      <ng-container *ngIf="context.selectedTeamId()">
        <table *ngIf="webhooks().length > 0">
          <caption class="visually-hidden">
            Configured notification destinations
          </caption>
          <thead>
            <tr>
              <th scope="col">Label</th>
              <th scope="col">Event</th>
              <th scope="col">Destination</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let webhook of webhooks()">
              <th scope="row">{{ webhook.label }}</th>
              <td>{{ describe(webhook.event) }}</td>
              <td>
                <code class="small">{{ webhook.urlHint }}</code>
              </td>
              <td>
                <span class="role-badge">{{ webhook.enabled ? 'Enabled' : 'Disabled' }}</span>
              </td>
              <td>
                <div class="row-actions">
                  <app-icon-button
                    [icon]="webhook.enabled ? 'pause' : 'play'"
                    [label]="(webhook.enabled ? 'Disable ' : 'Enable ') + webhook.label"
                    [tooltip]="webhook.enabled ? 'Disable' : 'Enable'"
                    (action)="toggle(webhook)"
                  />
                  <app-icon-button
                    icon="trash"
                    variant="danger"
                    [label]="'Delete ' + webhook.label"
                    tooltip="Delete"
                    (action)="confirmDelete(webhook)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        <p class="muted" *ngIf="webhooks().length === 0">No notifications configured for this team.</p>

        <form (ngSubmit)="create()" novalidate>
          <fieldset class="create-form">
            <legend>Add a destination</legend>
            <div class="form-grid">
              <div class="form-field">
                <label for="hook-label">Label</label>
                <input
                  id="hook-label"
                  [(ngModel)]="label"
                  name="label"
                  maxlength="80"
                  placeholder="#team-alpha"
                />
              </div>
              <div class="form-field">
                <label for="hook-event">Notify on</label>
                <select id="hook-event" [(ngModel)]="event" name="event">
                  <option value="OVER_COMMITMENT">Sprint becomes over-committed</option>
                  <option value="SPRINT_CLOSED">Sprint closed</option>
                  <option value="DEPENDENCY_RAISED">Another team is blocked on us</option>
                </select>
              </div>
              <div class="form-field form-field-wide">
                <label for="hook-url">Incoming webhook URL</label>
                <input
                  id="hook-url"
                  type="url"
                  [(ngModel)]="url"
                  name="url"
                  maxlength="500"
                  placeholder="https://hooks.slack.com/services/…"
                  autocomplete="off"
                />
                <p class="field-hint">
                  Stored but never shown again — this URL is a credential, and anyone with it can post to the
                  channel. Must be https.
                </p>
              </div>
            </div>
            <div class="field-row">
              <button type="submit" [disabled]="!canCreate()">Add destination</button>
            </div>
          </fieldset>
        </form>
      </ng-container>
    </section>
  `
})
export class IntegrationsComponent {
  readonly context = inject(TeamContextService);
  private readonly api = inject(CapacityApiService);
  private readonly notifications = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);

  label = '';
  url = '';
  event: WebhookEvent = 'OVER_COMMITMENT';

  readonly webhooks = signal<Webhook[]>([]);

  constructor() {
    this.reload();
  }

  canCreate(): boolean {
    return this.label.trim().length > 0 && this.url.trim().startsWith('https://');
  }

  describe(event: WebhookEvent): string {
    switch (event) {
      case 'OVER_COMMITMENT':
        return 'Sprint over-committed';
      case 'SPRINT_CLOSED':
        return 'Sprint closed';
      default:
        return 'Blocked by us';
    }
  }

  create(): void {
    const teamId = this.context.selectedTeamId();
    if (teamId === null || !this.canCreate()) {
      return;
    }
    this.api
      .createWebhook(teamId, { label: this.label.trim(), url: this.url.trim(), event: this.event })
      .subscribe({
        next: () => {
          this.notifications.success(`${this.label.trim()} added`);
          this.label = '';
          // Cleared immediately: it is a credential and there is no reason for it to sit
          // in a form field once it has been saved.
          this.url = '';
          this.reload();
        }
      });
  }

  toggle(webhook: Webhook): void {
    this.api.setWebhookEnabled(webhook.id, !webhook.enabled).subscribe({
      next: () => this.reload()
    });
  }

  confirmDelete(webhook: Webhook): void {
    this.confirm
      .ask({
        title: 'Delete this destination?',
        message: `${webhook.label} will stop receiving notifications.`,
        detail: 'The URL is not recoverable — you would have to fetch a new one from Slack or Teams.',
        confirmLabel: 'Delete'
      })
      .subscribe(() => this.api.deleteWebhook(webhook.id).subscribe({ next: () => this.reload() }));
  }

  private reload(): void {
    const teamId = this.context.selectedTeamId();
    if (teamId === null) {
      this.webhooks.set([]);
      return;
    }
    this.api.listWebhooks(teamId).subscribe({
      next: (list) => this.webhooks.set(list),
      error: () => this.webhooks.set([])
    });
  }
}
