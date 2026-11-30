import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Team } from '../models';
import { IconButtonComponent } from '../shared/icon-button.component';
import { IconComponent } from '../shared/icon.component';

/**
 * Team management.
 *
 * Two things were plainly wrong rather than merely unpolished:
 *
 *   * the search box was rendered **below** the table it filtered, and only appeared once
 *     there were more than three teams — so the control arrived after the thing it acts
 *     on, exactly when a list was long enough to need it;
 *   * the Members column showed a count for the selected team and an em dash for every
 *     other row, because the component is only ever told about one team's membership.
 *     A column that is honest for one row in ten is worse than no column, so the count is
 *     now a badge on the row it actually describes.
 */
@Component({
  selector: 'app-teams',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, IconComponent],
  template: `
    <section class="card">
      <h2 class="section-title"><app-icon name="users" /> Team management</h2>

      <form (ngSubmit)="onCreateTeam()" novalidate>
        <fieldset>
          <legend>New team</legend>
          <div class="create-row">
            <div class="form-field grow">
              <label for="team-name">Team name <span class="required" aria-hidden="true">*</span></label>
              <input
                id="team-name"
                name="teamName"
                [(ngModel)]="newTeamName"
                placeholder="Platform Team"
                [attr.aria-invalid]="submitted && !newTeamName.trim() ? 'true' : null"
                [attr.aria-describedby]="submitted && !newTeamName.trim() ? 'team-name-error' : null"
              />
              <p class="field-error" id="team-name-error" *ngIf="submitted && !newTeamName.trim()">
                Give the team a name.
              </p>
            </div>
            <button type="submit" [disabled]="isBusy">Create team</button>
          </div>
        </fieldset>
      </form>
    </section>

    <section class="card" *ngIf="teams.length > 0">
      <div class="section-header">
        <h3 class="section-title">All teams</h3>
        <!-- Above the table now, and present whenever there is a table to filter. -->
        <div class="search-row">
          <label class="visually-hidden" for="team-search">Search teams</label>
          <input id="team-search" type="search" [(ngModel)]="teamSearch" placeholder="Search teams…" />
          <span class="pill">{{ filteredTeams().length }} of {{ teams.length }}</span>
        </div>
      </div>

      <div class="table-scroll" *ngIf="filteredTeams().length > 0">
        <table>
          <thead>
            <tr>
              <th scope="col">Team</th>
              <th scope="col" class="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr
              *ngFor="let team of filteredTeams()"
              [class.row-selected]="selectedTeamId === team.id"
              [class.row-editing]="editingTeamId === team.id"
            >
              <th scope="row">
                <ng-container *ngIf="editingTeamId !== team.id">
                  {{ team.name }}
                  <!-- Shown only on the row it is true for, rather than as a column of dashes. -->
                  <span class="badge" *ngIf="selectedTeamId === team.id">
                    Selected · {{ membersCount }} member(s)
                  </span>
                </ng-container>
                <ng-container *ngIf="editingTeamId === team.id">
                  <label class="visually-hidden" [attr.for]="'edit-team-' + team.id">Team name</label>
                  <input
                    [id]="'edit-team-' + team.id"
                    [(ngModel)]="editTeamName"
                    (keyup.enter)="onSaveEditTeam(team.id)"
                  />
                </ng-container>
              </th>

              <td class="col-actions">
                <div class="row-actions" *ngIf="editingTeamId !== team.id">
                  <app-icon-button
                    icon="arrow-right"
                    variant="primary"
                    [label]="'Select ' + team.name"
                    tooltip="Select"
                    [disabled]="selectedTeamId === team.id"
                    (action)="selectTeam.emit(team.id)"
                  />
                  <app-icon-button
                    icon="edit"
                    [label]="'Rename ' + team.name"
                    tooltip="Rename"
                    (action)="startEdit(team)"
                  />
                  <app-icon-button
                    icon="trash"
                    variant="danger"
                    [label]="'Delete ' + team.name"
                    tooltip="Delete"
                    (action)="deleteTeam.emit(team.id)"
                  />
                </div>
                <div class="row-actions" *ngIf="editingTeamId === team.id">
                  <button (click)="onSaveEditTeam(team.id)" class="small">Save</button>
                  <button (click)="cancelEdit()" class="small secondary">Cancel</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="empty-state" *ngIf="filteredTeams().length === 0">
        <p class="empty-icon" aria-hidden="true">🔍</p>
        <p class="muted">No team matches “{{ teamSearch }}”.</p>
        <button class="secondary" (click)="teamSearch = ''">Clear search</button>
      </div>
    </section>

    <section class="card" *ngIf="teams.length === 0">
      <div class="empty-state">
        <p class="empty-icon" aria-hidden="true">👥</p>
        <p class="muted">
          No teams yet. A team owns its members, sprints and planning defaults, so it is the first thing to
          create.
        </p>
      </div>
    </section>
  `,
  styles: [
    `
      .section-title {
        margin: 0 0 var(--space-3);
        font-size: var(--text-lg);
        font-weight: var(--weight-semibold);
      }

      .section-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--space-3);
        flex-wrap: wrap;
        margin-bottom: var(--space-3);
      }

      .section-header .section-title {
        margin: 0;
      }

      .search-row {
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }

      .search-row input {
        min-width: 220px;
      }

      fieldset {
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        padding: var(--space-4);
        margin: 0;
      }

      legend {
        padding: 0 var(--space-2);
        font-weight: var(--weight-semibold);
        font-size: var(--text-sm);
        color: var(--muted);
      }

      .create-row {
        display: flex;
        gap: var(--space-3);
        align-items: flex-end;
        flex-wrap: wrap;
      }

      .grow {
        flex: 1;
        min-width: 220px;
      }

      .form-field label {
        display: block;
        margin-bottom: var(--space-1);
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
      }

      .required {
        color: var(--danger-accent);
      }

      .field-error {
        margin: var(--space-1) 0 0;
        color: var(--danger-fg);
        font-size: var(--text-xs);
      }

      .table-scroll {
        overflow-x: auto;
      }

      tbody th[scope='row'] {
        text-align: left;
        font-weight: var(--weight-semibold);
      }

      .col-actions {
        width: 1%;
        white-space: nowrap;
      }

      .empty-state {
        text-align: center;
        padding: var(--space-6) var(--space-4);
      }

      .empty-icon {
        font-size: var(--text-2xl);
        margin: 0 0 var(--space-2);
      }

      .empty-state button {
        margin-top: var(--space-3);
      }

      @media (max-width: 720px) {
        .search-row input {
          min-width: 0;
          flex: 1;
        }
      }
    `
  ]
})
export class TeamsComponent {
  @Input() teams: Team[] = [];
  @Input() selectedTeamId: number | null = null;
  @Input() isBusy = false;
  @Input() membersCount = 0;

  @Output() createTeam = new EventEmitter<string>();
  @Output() selectTeam = new EventEmitter<number>();
  @Output() updateTeam = new EventEmitter<{ id: number; name: string }>();
  @Output() deleteTeam = new EventEmitter<number>();

  newTeamName = '';
  teamSearch = '';
  submitted = false;
  editingTeamId: number | null = null;
  editTeamName = '';

  filteredTeams(): Team[] {
    const query = this.teamSearch.trim().toLowerCase();
    return query ? this.teams.filter((team) => team.name.toLowerCase().includes(query)) : this.teams;
  }

  onCreateTeam(): void {
    this.submitted = true;
    if (!this.newTeamName.trim()) {
      return;
    }
    this.createTeam.emit(this.newTeamName.trim());
    this.newTeamName = '';
    this.submitted = false;
  }

  startEdit(team: Team): void {
    this.editingTeamId = team.id;
    this.editTeamName = team.name;
  }

  onSaveEditTeam(id: number): void {
    if (!this.editTeamName.trim()) {
      return;
    }
    this.updateTeam.emit({ id, name: this.editTeamName.trim() });
    this.editingTeamId = null;
  }

  cancelEdit(): void {
    this.editingTeamId = null;
  }
}
