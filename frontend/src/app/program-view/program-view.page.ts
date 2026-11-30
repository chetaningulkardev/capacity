import { Component, inject, signal } from '@angular/core';
import { forkJoin, map } from 'rxjs';
import { CapacityApiService } from '../capacity-api.service';
import { NotificationService } from '../core/notification.service';
import { TeamContextService } from '../core/team-context.service';
import { ProgramViewComponent, ProgramData } from './program-view.component';

/** Route container for the cross-team rollup. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-program-view-page',
  standalone: true,
  imports: [ProgramViewComponent],
  template: `
    <app-program-view
      [teams]="context.teams()"
      [programData]="data()"
      (loadData)="load()"
      (selectTeam)="select($event)"
    />
  `
})
export class ProgramViewPageComponent {
  readonly context = inject(TeamContextService);
  private readonly api = inject(CapacityApiService);
  private readonly notifications = inject(NotificationService);

  readonly data = signal<ProgramData>({ totalMembers: 0, totalEffective: 0, teams: [] });

  select(teamId: number): void {
    this.context.selectTeam(teamId);
    this.context.loadSelectedTeam();
  }

  /**
   * A rollup across every team, which needs a request per team.
   *
   * It is loaded on demand rather than on arrival because the cost grows with the number
   * of teams, and most visits to this page are to read one figure.
   */
  load(): void {
    const teams = this.context.teams();
    if (teams.length === 0) {
      this.data.set({ totalMembers: 0, totalEffective: 0, teams: [] });
      return;
    }
    const defaults = this.context.planningDefaults();
    forkJoin(
      teams.map((team) =>
        forkJoin({
          members: this.api.listMembers(team.id),
          sprints: this.api.listSprints(team.id)
        }).pipe(
          map(({ members, sprints }) => ({
            id: team.id,
            name: team.name,
            memberCount: members.length,
            sprintCount: sprints.length,
            effective: members.reduce(
              (sum, member) =>
                sum +
                defaults.workingDays * defaults.hoursPerDay * member.allocationPercent * defaults.focusFactor,
              0
            )
          }))
        )
      )
    ).subscribe({
      next: (rows) =>
        this.data.set({
          teams: rows,
          totalMembers: rows.reduce((sum, row) => sum + row.memberCount, 0),
          totalEffective: rows.reduce((sum, row) => sum + row.effective, 0)
        }),
      error: () => this.notifications.error('Could not load the program rollup')
    });
  }
}
