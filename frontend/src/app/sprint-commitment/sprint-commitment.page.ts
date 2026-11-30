import { Component, inject } from '@angular/core';
import { TeamContextService } from '../core/team-context.service';
import { SprintCommitmentComponent } from './sprint-commitment.component';

/** Route container for the sprint commitment page. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-sprint-commitment-page',
  standalone: true,
  imports: [SprintCommitmentComponent],
  template: `
    <app-sprint-commitment [sprints]="context.sprints()" [selectedSprint]="context.selectedSprint()" />
  `
})
export class SprintCommitmentPageComponent {
  readonly context = inject(TeamContextService);
}
