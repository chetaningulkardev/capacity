import { Component, inject } from '@angular/core';
import { TeamContextService } from '../core/team-context.service';
import { BurndownComponent } from './burndown.component';

/**
 * Route container for the burndown chart. See `../risks/risks.page.ts` for why.
 *
 * The chart owns its own history, so `pointLogged` needs no handler here — the shell's
 * was already empty.
 */
@Component({
  selector: 'app-burndown-page',
  standalone: true,
  imports: [BurndownComponent],
  template: `<app-burndown [selectedSprint]="context.selectedSprint()" />`
})
export class BurndownPageComponent {
  readonly context = inject(TeamContextService);
}
