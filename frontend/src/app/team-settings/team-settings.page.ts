import { Component, inject } from '@angular/core';
import { ConfirmService } from '../core/confirm.service';
import { PlanningWriteService } from '../core/planning-write.service';
import { TeamContextService } from '../core/team-context.service';
import { TeamSettings } from '../models';
import { TeamSettingsComponent } from './team-settings.component';

/** Route container for a team's planning defaults. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-team-settings-page',
  standalone: true,
  imports: [TeamSettingsComponent],
  template: `
    <app-team-settings
      [selectedTeam]="context.selectedTeam()"
      [membersCount]="context.members().length"
      [sprintsCount]="context.sprints().length"
      (deleteTeam)="confirmDelete($event)"
      (settingsSaved)="onSaved($event)"
    />
  `
})
export class TeamSettingsPageComponent {
  readonly context = inject(TeamContextService);
  private readonly writes = inject(PlanningWriteService);
  private readonly confirm = inject(ConfirmService);

  /** The saved settings become the defaults every page reads, so publish them. */
  onSaved(settings: TeamSettings): void {
    this.context.setTeamSettings(settings);
  }

  confirmDelete(teamId: number): void {
    this.confirm
      .ask({
        title: 'Delete this team?',
        message: 'Its members, sprints and recorded activity go with it.',
        detail: 'This cannot be undone.',
        confirmLabel: 'Delete team'
      })
      .subscribe(() => this.writes.deleteTeam(teamId));
  }
}
