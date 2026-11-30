import { Injectable, inject } from '@angular/core';
import { CapacityApiService } from '../capacity-api.service';
import { ApiError } from './error.interceptor';
import { NotificationService } from './notification.service';
import { TeamContextService } from './team-context.service';

export interface MemberDetails {
  name: string;
  /** Percentage as typed by the user; the API takes a fraction. */
  allocationPct: number;
  role?: string;
  skills?: string;
}

/**
 * Creating, renaming and deleting teams and members.
 *
 * These lived on the shell as handlers bound straight into page templates, which is what
 * kept those pages from becoming routed components. The logic itself is unchanged; what
 * moves is the ownership, so a page can perform a write without the shell mediating it.
 *
 * Every method reloads through {@link TeamContextService} rather than patching the list in
 * place. A rename is cheap to patch locally and a delete is not — deleting a team cascades
 * to its members and sprints on the server — and having one rule for both is worth more
 * than saving a request.
 */
@Injectable({ providedIn: 'root' })
export class PlanningWriteService {
  private readonly api = inject(CapacityApiService);
  private readonly context = inject(TeamContextService);
  private readonly notifications = inject(NotificationService);

  createTeam(name: string): void {
    const trimmed = name.trim();
    if (!trimmed) {
      this.notifications.error('Team name required');
      return;
    }
    this.api.createTeam(trimmed).subscribe({
      next: () => {
        this.notifications.success(`Team ${trimmed} created`);
        this.reloadTeams();
      },
      error: (error) => this.report('create the team', error)
    });
  }

  renameTeam(id: number, name: string): void {
    const trimmed = name.trim();
    if (!trimmed) {
      this.notifications.error('Team name required');
      return;
    }
    this.api.updateTeam(id, trimmed).subscribe({
      next: () => {
        this.notifications.success('Team updated');
        this.reloadTeams();
      },
      error: (error) => this.report('update the team', error)
    });
  }

  deleteTeam(id: number): void {
    this.api.deleteTeam(id).subscribe({
      next: () => {
        // Clearing the selection first: the id is about to stop resolving, and every page
        // reading `selectedTeam` would otherwise render against a team that is gone.
        if (this.context.selectedTeamId() === id) {
          this.context.selectTeam(null);
        }
        this.notifications.success('Team deleted');
        this.reloadTeams();
      },
      error: (error) => this.report('delete the team', error)
    });
  }

  createMember(details: MemberDetails): void {
    const teamId = this.context.selectedTeamId();
    const trimmed = details.name.trim();
    if (teamId === null) {
      this.notifications.error('Select a team first');
      return;
    }
    if (!trimmed) {
      this.notifications.error('Member name required');
      return;
    }
    this.api
      .createMember(teamId, trimmed, details.allocationPct / 100, details.role, details.skills)
      .subscribe({
        next: () => {
          this.notifications.success(`${trimmed} added`);
          this.reloadMembers();
        },
        error: (error) => this.report('add the member', error)
      });
  }

  updateMember(id: number, details: MemberDetails): void {
    this.api
      .updateMember(id, details.name.trim(), details.allocationPct / 100, details.role, details.skills)
      .subscribe({
        next: (updated) => {
          this.notifications.success('Member updated');
          this.context.replaceMember(updated);
        },
        error: (error) => this.report('update the member', error)
      });
  }

  deleteMember(id: number): void {
    this.api.deleteMember(id).subscribe({
      next: () => {
        this.notifications.success('Member removed');
        this.reloadMembers();
      },
      error: (error) => this.report('remove the member', error)
    });
  }

  /**
   * Imports several members at once, reporting how many of them actually landed.
   *
   * The count matters: an earlier version reported success whenever a single row was
   * accepted, so a paste of thirty names that produced two members looked like it had
   * worked. Rows are sent individually because the API takes one member per request.
   */
  bulkImportMembers(rows: MemberDetails[]): void {
    const teamId = this.context.selectedTeamId();
    if (teamId === null || rows.length === 0) {
      return;
    }

    let outstanding = rows.length;
    let created = 0;
    const finish = () => {
      if (created === rows.length) {
        this.notifications.success(`Imported ${created} members`);
      } else if (created > 0) {
        this.notifications.error(`Imported ${created} of ${rows.length} members — the rest were refused`);
      } else {
        this.notifications.error('No members could be imported');
      }
      this.reloadMembers();
    };

    rows.forEach((row) => {
      this.api
        .createMember(teamId, row.name, (row.allocationPct || 100) / 100, row.role, row.skills)
        .subscribe({
          next: () => {
            created++;
            if (--outstanding === 0) finish();
          },
          error: () => {
            if (--outstanding === 0) finish();
          }
        });
    });
  }

  private reloadTeams(): void {
    this.context.loadTeams().subscribe();
  }

  private reloadMembers(): void {
    const teamId = this.context.selectedTeamId();
    if (teamId !== null) {
      this.api.listMembers(teamId).subscribe((members) => this.context.setMembers(members));
    }
  }

  /** Surfaces the server's own explanation when it gave one, rather than a generic phrase. */
  private report(action: string, error: unknown): void {
    const apiError = error as ApiError | undefined;
    const detail = apiError?.message;
    this.notifications.error(detail ? `Could not ${action} — ${detail}` : `Could not ${action}`);
  }
}
