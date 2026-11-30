import { Component, inject } from '@angular/core';
import { CapacityStoreService } from '../core/capacity-store.service';
import { TeamContextService } from '../core/team-context.service';
import { MemberCapacityComponent } from './member-capacity.component';

/** Route container for the per-member capacity page. See `risks.page.ts` for why. */
@Component({
  selector: 'app-member-capacity-page',
  standalone: true,
  imports: [MemberCapacityComponent],
  template: `
    <app-member-capacity
      [selectedSprintId]="context.selectedSprintId()"
      [capacity]="store.capacity()"
      [hoursPerSP]="context.planningDefaults().hoursPerPoint"
    />
  `
})
export class MemberCapacityPageComponent {
  readonly context = inject(TeamContextService);
  readonly store = inject(CapacityStoreService);
}
