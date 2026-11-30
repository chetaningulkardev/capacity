import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CapacityApiService } from '../capacity-api.service';
import { AppUser, Team, UserRole } from '../models';
import { NotificationService } from '../core/notification.service';
import { AuthService } from '../core/auth.service';
import { ConfirmService } from '../core/confirm.service';
import { IconButtonComponent } from '../shared/icon-button.component';
import { IconComponent } from '../shared/icon.component';

/**
 * Account administration.
 *
 * This page used to do one thing: change which password this browser sent. The
 * application had exactly two accounts, hardcoded in configuration, so onboarding a third
 * person meant a redeploy and every action in the audit trail was attributed to a shared
 * login. Accounts are real rows now, and the server refuses to remove the last planner.
 */
@Component({
  selector: 'app-access-control',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, IconComponent],
  template: `
    <section class="card">
      <h2><app-icon name="shield" /> Access Control</h2>

      <h3>Your account</h3>
      <p class="muted small">
        Signed in as <strong>{{ currentUsername }}</strong>
      </p>
      <div class="field-row">
        <label
          >Current password<input
            type="password"
            [(ngModel)]="currentPassword"
            autocomplete="current-password"
        /></label>
        <label
          >New password<input type="password" [(ngModel)]="newPassword" autocomplete="new-password"
        /></label>
        <button (click)="changeOwnPassword()" [disabled]="!currentPassword || !newPassword">
          <app-icon name="key" /> Change password
        </button>
      </div>
      <p class="muted small">Passwords must be at least 10 characters.</p>

      <ng-container *ngIf="canWrite">
        <hr style="margin: 16px 0;" />
        <h3>Users</h3>
        <table *ngIf="users.length > 0">
          <thead>
            <tr>
              <th scope="col">Username</th>
              <th scope="col">Role</th>
              <th scope="col">Teams</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            <ng-container *ngFor="let user of users">
              <tr>
                <td>{{ user.username }}</td>
                <td>
                  <!--
                    The label is visually hidden but names the account, because the column
                    heading alone reads as "Role" on every row: a screen-reader user
                    arriving at the control heard "combo box" with no way to tell whose
                    role they were about to change.
                  -->
                  <label class="visually-hidden" [attr.for]="'role-' + user.id"
                    >Role for {{ user.username }}</label
                  >
                  <select
                    [id]="'role-' + user.id"
                    [ngModel]="user.role"
                    (ngModelChange)="changeRole(user, $event)"
                  >
                    <option value="PLANNER">PLANNER</option>
                    <option value="VIEWER">VIEWER</option>
                  </select>
                </td>
                <td>
                  <span class="role-badge">{{ scopeSummary(user) }}</span>
                </td>
                <td>
                  <span class="role-badge">{{ user.enabled ? 'Enabled' : 'Disabled' }}</span>
                </td>
                <td>
                  <div class="row-actions">
                    <app-icon-button
                      icon="grid"
                      [label]="'Edit which teams ' + user.username + ' can reach'"
                      tooltip="Edit team access"
                      (action)="editScope(user)"
                    />
                    <app-icon-button
                      [icon]="user.enabled ? 'pause' : 'play'"
                      [label]="(user.enabled ? 'Disable ' : 'Enable ') + user.username"
                      [tooltip]="user.enabled ? 'Disable' : 'Enable'"
                      (action)="toggleEnabled(user)"
                    />
                    <app-icon-button
                      icon="refresh"
                      [label]="'Reset the password for ' + user.username"
                      tooltip="Reset password"
                      (action)="resetPassword(user)"
                    />
                    <app-icon-button
                      icon="trash"
                      variant="danger"
                      [label]="'Delete ' + user.username"
                      tooltip="Delete"
                      (action)="remove(user)"
                    />
                  </div>
                </td>
              </tr>
              <tr *ngIf="editingScopeFor === user.id">
                <td colspan="5">
                  <fieldset class="scope-editor">
                    <legend class="small">Team access for {{ user.username }}</legend>
                    <label class="inline"
                      ><input type="checkbox" [(ngModel)]="scopeAllTeams" /> All teams, including ones created
                      later</label
                    >
                    <div *ngIf="!scopeAllTeams" class="scope-list">
                      <label class="inline" *ngFor="let team of teams"
                        ><input
                          type="checkbox"
                          [checked]="scopeTeamIds.includes(team.id)"
                          (change)="toggleScopeTeam(team.id)"
                        />
                        {{ team.name }}</label
                      >
                      <p *ngIf="teams.length === 0" class="muted small">
                        There are no teams yet, so this account would reach nothing.
                      </p>
                    </div>
                    <p *ngIf="!scopeAllTeams && scopeTeamIds.length === 0" class="muted small">
                      Pick at least one team — an account with none is refused at sign-in.
                    </p>
                    <div class="field-row">
                      <button (click)="saveScope(user)" [disabled]="!scopeIsValid">Save access</button>
                      <button class="secondary" (click)="cancelScope()">Cancel</button>
                    </div>
                  </fieldset>
                </td>
              </tr>
            </ng-container>
          </tbody>
        </table>

        <h3>Add a user</h3>
        <div class="field-row">
          <label>Username<input [(ngModel)]="newUsername" /></label>
          <label
            >Password<input type="password" [(ngModel)]="newUserPassword" autocomplete="new-password"
          /></label>
          <label
            >Role
            <select [(ngModel)]="newUserRole">
              <option value="VIEWER">VIEWER</option>
              <option value="PLANNER">PLANNER</option>
            </select>
          </label>
          <label
            >Team access
            <select [(ngModel)]="newUserAllTeams">
              <option [ngValue]="true">All teams</option>
              <option [ngValue]="false">Only selected teams</option>
            </select>
          </label>
          <button (click)="create()" [disabled]="!canCreate"><app-icon name="plus" /> Add user</button>
        </div>
        <fieldset class="scope-editor" *ngIf="!newUserAllTeams">
          <legend class="small">Teams this account may reach</legend>
          <div class="scope-list">
            <label class="inline" *ngFor="let team of teams"
              ><input
                type="checkbox"
                [checked]="newUserTeamIds.includes(team.id)"
                (change)="toggleNewUserTeam(team.id)"
              />
              {{ team.name }}</label
            >
          </div>
        </fieldset>
      </ng-container>

      <hr style="margin: 16px 0;" />
      <button (click)="signOut()" class="danger"><app-icon name="logout" /> Logout</button>
    </section>
  `
})
export class AccessControlComponent implements OnInit {
  private readonly api = inject(CapacityApiService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);

  /**
   * Identity comes from {@link AuthService} rather than from an `@Input`.
   *
   * A routed page has no parent to hand it down, and the service is the single owner of
   * the credentials anyway — reading it here removes a binding rather than adding state.
   */
  readonly currentUsername = this.auth.username();
  readonly canWrite = this.auth.isPlanner();

  users: AppUser[] = [];
  teams: Team[] = [];

  currentPassword = '';
  newPassword = '';

  newUsername = '';
  newUserPassword = '';
  newUserRole: UserRole = 'VIEWER';
  newUserAllTeams = true;
  newUserTeamIds: number[] = [];

  /** The id of the row whose team access is open for editing, or null when none is. */
  editingScopeFor: number | null = null;
  scopeAllTeams = true;
  scopeTeamIds: number[] = [];

  ngOnInit(): void {
    if (this.canWrite) {
      this.reload();
    }
  }

  get canCreate(): boolean {
    return Boolean(this.newUsername.trim()) && Boolean(this.newUserPassword) && this.newUserScopeIsValid;
  }

  /**
   * A restricted account with no teams can reach nothing at all, so the server refuses it.
   * Blocking it here turns a 400 into a disabled button and an explanation.
   */
  private get newUserScopeIsValid(): boolean {
    return this.newUserAllTeams || this.newUserTeamIds.length > 0;
  }

  get scopeIsValid(): boolean {
    return this.scopeAllTeams || this.scopeTeamIds.length > 0;
  }

  scopeSummary(user: AppUser): string {
    if (user.allTeams) {
      return 'All teams';
    }
    const count = user.teamIds.length;
    return count === 1 ? '1 team' : `${count} teams`;
  }

  toggleNewUserTeam(teamId: number): void {
    this.newUserTeamIds = toggle(this.newUserTeamIds, teamId);
  }

  toggleScopeTeam(teamId: number): void {
    this.scopeTeamIds = toggle(this.scopeTeamIds, teamId);
  }

  editScope(user: AppUser): void {
    if (this.editingScopeFor === user.id) {
      this.cancelScope();
      return;
    }
    this.editingScopeFor = user.id;
    this.scopeAllTeams = user.allTeams;
    this.scopeTeamIds = [...user.teamIds];
  }

  cancelScope(): void {
    this.editingScopeFor = null;
  }

  saveScope(user: AppUser): void {
    const allTeams = this.scopeAllTeams;
    this.api.updateUser(user.id, { allTeams, teamIds: allTeams ? [] : this.scopeTeamIds }).subscribe({
      next: () => {
        this.notifications.success(
          allTeams
            ? `${user.username} can now reach every team`
            : `${user.username} is limited to ${this.scopeTeamIds.length} team(s)`
        );
        this.cancelScope();
        this.reload();
      },
      error: () => this.reload()
    });
  }

  signOut(): void {
    this.auth.clear();
    void this.router.navigate(['/dashboard']);
  }

  reload(): void {
    this.api.listUsers().subscribe({
      next: (users) => (this.users = users),
      error: () => this.notifications.error('Could not load users')
    });
    // The picker needs names, and a planner administering accounts can see every team.
    this.api.listTeams().subscribe({
      next: (teams) => (this.teams = teams),
      error: () => (this.teams = [])
    });
  }

  changeOwnPassword(): void {
    const updated = this.newPassword;
    this.api.changeOwnPassword(this.currentPassword, updated).subscribe({
      next: () => {
        this.currentPassword = '';
        this.newPassword = '';
        this.notifications.success('Password changed');
        // Tokens are signed, not derived from the password, so the one in hand keeps
        // working until it expires. Nothing to rebuild.
        void updated;
      }
    });
  }

  create(): void {
    const scope = { allTeams: this.newUserAllTeams, teamIds: this.newUserTeamIds };
    this.api.createUser(this.newUsername.trim(), this.newUserPassword, this.newUserRole, scope).subscribe({
      next: () => {
        this.notifications.success(`User ${this.newUsername.trim()} created`);
        this.newUsername = '';
        this.newUserPassword = '';
        this.newUserAllTeams = true;
        this.newUserTeamIds = [];
        this.reload();
      }
    });
  }

  changeRole(user: AppUser, role: UserRole): void {
    this.api.updateUser(user.id, { role }).subscribe({
      next: () => {
        this.notifications.success(`${user.username} is now ${role}`);
        this.reload();
      },
      // The server refuses to demote the last planner; reload so the table stops
      // showing a change that was not accepted.
      error: () => this.reload()
    });
  }

  toggleEnabled(user: AppUser): void {
    this.api.updateUser(user.id, { enabled: !user.enabled }).subscribe({
      next: () => this.reload(),
      error: () => this.reload()
    });
  }

  resetPassword(user: AppUser): void {
    const password = prompt(`New password for ${user.username} (at least 10 characters):`);
    if (!password) {
      return;
    }
    this.api.resetUserPassword(user.id, password).subscribe({
      next: () => this.notifications.success(`Password reset for ${user.username}`)
    });
  }

  remove(user: AppUser): void {
    this.confirm
      .ask({
        title: 'Delete this account?',
        message: `${user.username} will lose access immediately.`,
        detail: 'Their entries in the audit trail are kept — the trail is append-only.',
        confirmLabel: 'Delete account'
      })
      .subscribe(() => this.deleteConfirmed(user));
  }

  private deleteConfirmed(user: AppUser): void {
    this.api.deleteUser(user.id).subscribe({
      next: () => {
        this.notifications.success(`${user.username} deleted`);
        this.reload();
      }
    });
  }
}

/** Add the id if it is absent, remove it if present. Returns a new array. */
function toggle(ids: number[], id: number): number[] {
  return ids.includes(id) ? ids.filter((existing) => existing !== id) : [...ids, id];
}
