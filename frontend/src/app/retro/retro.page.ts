import { Component, inject } from '@angular/core';
import { TeamContextService } from '../core/team-context.service';
import { RetroComponent } from './retro.component';

/** Route container for the retrospective actions page. See `risks.page.ts` for why. */
@Component({
  selector: 'app-retro-page',
  standalone: true,
  imports: [RetroComponent],
  template: `<app-retro [selectedSprint]="context.selectedSprint()" />`
})
export class RetroPageComponent {
  readonly context = inject(TeamContextService);
}
