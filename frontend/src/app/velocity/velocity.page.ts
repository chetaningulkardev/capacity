import { Component, inject } from '@angular/core';
import { StorySummaryStoreService } from '../core/story-summary-store.service';
import { TeamContextService } from '../core/team-context.service';
import { VelocityComponent } from './velocity.component';

/** Route container for the velocity trend. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-velocity-page',
  standalone: true,
  imports: [VelocityComponent],
  template: ` <app-velocity [sprints]="context.sprints()" [summaries]="summaries.summaries()" /> `
})
export class VelocityPageComponent {
  readonly context = inject(TeamContextService);
  readonly summaries = inject(StorySummaryStoreService);
}
