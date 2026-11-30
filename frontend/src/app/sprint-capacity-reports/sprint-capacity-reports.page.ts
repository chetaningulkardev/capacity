import { Component, inject } from '@angular/core';
import { CapacityStoreService } from '../core/capacity-store.service';
import { SprintDataStoreService } from '../core/sprint-data-store.service';
import { TeamContextService } from '../core/team-context.service';
import { SprintCapacityReportsComponent } from './sprint-capacity-reports.component';

/** Route container for the sprint capacity reports. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-sprint-capacity-reports-page',
  standalone: true,
  imports: [SprintCapacityReportsComponent],
  template: `
    <app-sprint-capacity-reports
      [selectedTeamId]="context.selectedTeamId()"
      [selectedSprint]="context.selectedSprint()"
      [capacity]="store.capacity()"
      [vacationEntries]="sprintData.leave()"
      [stories]="sprintData.stories()"
    />
  `
})
export class SprintCapacityReportsPageComponent {
  readonly context = inject(TeamContextService);
  readonly store = inject(CapacityStoreService);
  readonly sprintData = inject(SprintDataStoreService);
}
