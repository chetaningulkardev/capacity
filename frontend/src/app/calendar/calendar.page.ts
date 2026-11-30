import { Component, inject } from '@angular/core';
import { TeamContextService } from '../core/team-context.service';
import { CalendarComponent } from './calendar.component';

/**
 * Route container for the sprint calendar. See `../risks/risks.page.ts` for why.
 *
 * The calendar can change the active team, which is safe only because the shell no longer
 * keeps its own copy of the selection — both read the same service.
 */
@Component({
  selector: 'app-calendar-page',
  standalone: true,
  imports: [CalendarComponent],
  template: `
    <app-calendar
      [teams]="context.teams()"
      [sprints]="context.sprints()"
      [selectedTeamId]="context.selectedTeamId()"
      (teamChanged)="onTeamChanged($event)"
    />
  `
})
export class CalendarPageComponent {
  readonly context = inject(TeamContextService);

  onTeamChanged(teamId: number | null): void {
    this.context.selectTeam(teamId);
    this.context.loadSelectedTeam();
  }
}
