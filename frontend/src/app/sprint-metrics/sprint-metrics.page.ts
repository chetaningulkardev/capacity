import { Component, inject } from '@angular/core';
import { StorySummaryStoreService } from '../core/story-summary-store.service';
import { TeamContextService } from '../core/team-context.service';
import { SprintMetricsComponent } from './sprint-metrics.component';

/** Route container for the sprint metrics page. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-sprint-metrics-page',
  standalone: true,
  imports: [SprintMetricsComponent],
  template: `
    <app-sprint-metrics
      [sprints]="context.sprints()"
      [members]="context.members()"
      [hoursPerSP]="context.planningDefaults().hoursPerPoint"
      [summaries]="summaries.summaries()"
    />
  `
})
export class SprintMetricsPageComponent {
  readonly context = inject(TeamContextService);
  readonly summaries = inject(StorySummaryStoreService);
}
