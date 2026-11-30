import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CapacityApiService } from '../capacity-api.service';
import { ConfirmService } from '../core/confirm.service';
import { NotificationService } from '../core/notification.service';
import { TeamContextService } from '../core/team-context.service';
import { IconButtonComponent } from '../shared/icon-button.component';
import { SprintDependency } from '../models';
import { IconComponent } from '../shared/icon.component';

/**
 * Story 7.6 — what this team is waiting on, and what it is holding up.
 *
 * Split in two on purpose. "Waiting on" is what a team already knows; "holding up" is the
 * half that prompts action and the half nobody records for themselves, which is why
 * dependencies are raised from the blocked side and appear here for the other team.
 */
@Component({
  selector: 'app-dependencies',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, IconComponent],
  template: `
    <section class="card">
      <h2 class="section-title"><app-icon name="link" /> Cross-team dependencies</h2>
      <p class="muted" *ngIf="!context.selectedTeamId()">Select a team to see its dependencies.</p>

      <ng-container *ngIf="context.selectedTeamId() as teamId">
        <form (ngSubmit)="raise()" novalidate>
          <fieldset class="create-form">
            <legend>Raise a dependency</legend>
            <div class="form-grid">
              <div class="form-field">
                <label for="dep-team">We are blocked by</label>
                <select id="dep-team" [(ngModel)]="blockingTeamId" name="blockingTeam">
                  <option [ngValue]="null">— Select a team —</option>
                  <option *ngFor="let team of otherTeams()" [ngValue]="team.id">{{ team.name }}</option>
                </select>
              </div>
              <div class="form-field form-field-wide">
                <label for="dep-description">What are you waiting for?</label>
                <input
                  id="dep-description"
                  [(ngModel)]="description"
                  name="description"
                  maxlength="500"
                  placeholder="The auth service endpoint"
                />
              </div>
              <div class="form-field">
                <label for="dep-needed">Needed by</label>
                <input id="dep-needed" type="date" [(ngModel)]="neededBy" name="neededBy" />
              </div>
            </div>
            <div class="field-row">
              <button type="submit" [disabled]="!canRaise()">Raise dependency</button>
            </div>
            <p class="field-hint">
              The other team is notified, if they have a channel configured. A dependency nobody outside this
              team hears about is one that surfaces at the review.
            </p>
          </fieldset>
        </form>

        <h3 class="section-title">We are waiting on ({{ blockedBy().length }})</h3>
        <p class="muted" *ngIf="blockedBy().length === 0">Nothing is blocking this team.</p>
        <table *ngIf="blockedBy().length > 0">
          <caption class="visually-hidden">
            Dependencies this team is waiting on
          </caption>
          <thead>
            <tr>
              <th scope="col">Blocked by</th>
              <th scope="col">What</th>
              <th scope="col">Needed by</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let dependency of blockedBy()">
              <th scope="row">{{ dependency.blockingTeamName }}</th>
              <td>{{ dependency.description }}</td>
              <td>{{ dependency.neededBy ?? '—' }}</td>
              <td>
                <span class="role-badge">{{ dependency.status }}</span>
              </td>
              <td>
                <div class="row-actions">
                  <app-icon-button
                    *ngIf="dependency.status === 'OPEN'"
                    icon="check"
                    [label]="'Mark ' + dependency.description + ' as resolved'"
                    tooltip="Resolved"
                    (action)="setStatus(dependency, 'RESOLVED')"
                  />
                  <app-icon-button
                    *ngIf="dependency.status === 'OPEN'"
                    icon="close"
                    [label]="'Cancel ' + dependency.description"
                    tooltip="No longer needed"
                    (action)="setStatus(dependency, 'CANCELLED')"
                  />
                  <app-icon-button
                    icon="trash"
                    variant="danger"
                    [label]="'Delete ' + dependency.description"
                    tooltip="Delete"
                    (action)="confirmDelete(dependency)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        <h3 class="section-title">We are holding up ({{ blocking().length }})</h3>
        <p class="muted" *ngIf="blocking().length === 0">This team is not blocking anybody.</p>
        <table *ngIf="blocking().length > 0">
          <caption class="visually-hidden">
            Other teams waiting on this one
          </caption>
          <thead>
            <tr>
              <th scope="col">Waiting team</th>
              <th scope="col">What they need</th>
              <th scope="col">Needed by</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let dependency of blocking()">
              <th scope="row">{{ dependency.blockedTeamName }}</th>
              <td>{{ dependency.description }}</td>
              <td>{{ dependency.neededBy ?? '—' }}</td>
              <td>
                <span class="role-badge">{{ dependency.status }}</span>
              </td>
              <td>
                <div class="row-actions">
                  <app-icon-button
                    *ngIf="dependency.status === 'OPEN'"
                    icon="check"
                    [label]="'Mark ' + dependency.description + ' as delivered'"
                    tooltip="Delivered"
                    (action)="setStatus(dependency, 'RESOLVED')"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </ng-container>
    </section>
  `
})
export class DependenciesComponent {
  readonly context = inject(TeamContextService);
  private readonly api = inject(CapacityApiService);
  private readonly notifications = inject(NotificationService);
  private readonly confirm = inject(ConfirmService);

  blockingTeamId: number | null = null;
  description = '';
  neededBy = '';

  readonly dependencies = signal<SprintDependency[]>([]);

  /** A team cannot depend on itself, so it is not offered. */
  readonly otherTeams = computed(() =>
    this.context.teams().filter((team) => team.id !== this.context.selectedTeamId())
  );

  readonly blockedBy = computed(() =>
    this.dependencies().filter((entry) => entry.blockedTeamId === this.context.selectedTeamId())
  );

  readonly blocking = computed(() =>
    this.dependencies().filter((entry) => entry.blockingTeamId === this.context.selectedTeamId())
  );

  constructor() {
    this.reload();
  }

  canRaise(): boolean {
    return this.blockingTeamId !== null && this.description.trim().length > 0;
  }

  raise(): void {
    const teamId = this.context.selectedTeamId();
    if (teamId === null || !this.canRaise()) {
      return;
    }
    this.api
      .raiseDependency(teamId, {
        blockingTeamId: this.blockingTeamId!,
        description: this.description.trim(),
        neededBy: this.neededBy || null
      })
      .subscribe({
        next: () => {
          this.notifications.success('Dependency raised');
          this.blockingTeamId = null;
          this.description = '';
          this.neededBy = '';
          this.reload();
        }
      });
  }

  setStatus(dependency: SprintDependency, status: 'RESOLVED' | 'CANCELLED'): void {
    this.api.setDependencyStatus(dependency.id, status).subscribe({
      next: () => this.reload()
    });
  }

  confirmDelete(dependency: SprintDependency): void {
    this.confirm
      .ask({
        title: 'Delete this dependency?',
        message: dependency.description,
        detail: 'Resolving it instead keeps the record of who unblocked whom.',
        confirmLabel: 'Delete'
      })
      .subscribe(() => this.api.deleteDependency(dependency.id).subscribe({ next: () => this.reload() }));
  }

  private reload(): void {
    const teamId = this.context.selectedTeamId();
    if (teamId === null) {
      this.dependencies.set([]);
      return;
    }
    this.api.listDependencies(teamId).subscribe({
      next: (list) => this.dependencies.set(list),
      error: () => this.dependencies.set([])
    });
  }
}
