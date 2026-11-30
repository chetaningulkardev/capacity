import { Component, inject } from '@angular/core';
import { ConfirmService } from '../core/confirm.service';
import { LoadingService } from '../core/loading.service';
import { PlanningWriteService } from '../core/planning-write.service';
import { TeamContextService } from '../core/team-context.service';
import { TeamsComponent } from './teams.component';

/** Route container for team management. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-teams-page',
  standalone: true,
  imports: [TeamsComponent],
  template: `
    <app-teams
      [teams]="context.teams()"
      [selectedTeamId]="context.selectedTeamId()"
      [isBusy]="loading.isLoading()"
      [membersCount]="context.members().length"
      (createTeam)="writes.createTeam($event)"
      (selectTeam)="select($event)"
      (updateTeam)="writes.renameTeam($event.id, $event.name)"
      (deleteTeam)="confirmDelete($event)"
    />
  `
})
export class TeamsPageComponent {
  readonly context = inject(TeamContextService);
  readonly writes = inject(PlanningWriteService);
  readonly loading = inject(LoadingService);
  private readonly confirm = inject(ConfirmService);

  select(teamId: number): void {
    this.context.selectTeam(teamId);
    this.context.loadSelectedTeam();
  }

  deleteConfirmed(teamId: number): void {
    this.writes.deleteTeam(teamId);
  }

  confirmDelete(teamId: number): void {
    this.confirm
      .ask({
        title: 'Delete this team?',
        message: 'Its members, sprints and recorded activity go with it.',
        detail: 'This cannot be undone.',
        confirmLabel: 'Delete team'
      })
      .subscribe(() => this.deleteConfirmed(teamId));
  }
}
