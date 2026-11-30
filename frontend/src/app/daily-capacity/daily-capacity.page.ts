import { Component, inject } from '@angular/core';
import { AuthService } from '../core/auth.service';
import { CapacityStoreService } from '../core/capacity-store.service';
import { TeamContextService } from '../core/team-context.service';
import { DailyCapacityComponent } from './daily-capacity.component';

/** Route container for the daily capacity grid. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-daily-capacity-page',
  standalone: true,
  imports: [DailyCapacityComponent],
  template: `
    <app-daily-capacity
      [selectedTeamId]="context.selectedTeamId()"
      [selectedSprint]="context.selectedSprint()"
      [members]="context.members()"
      [readOnly]="!auth.isPlanner()"
      (overridesChanged)="capacity.refresh()"
    />
  `
})
export class DailyCapacityPageComponent {
  readonly context = inject(TeamContextService);
  readonly capacity = inject(CapacityStoreService);
  readonly auth = inject(AuthService);
}
