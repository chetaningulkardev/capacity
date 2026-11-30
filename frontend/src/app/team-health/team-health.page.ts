import { Component } from '@angular/core';
import { TeamHealthComponent } from './team-health.component';

/** Route container for team health. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-team-health-page',
  standalone: true,
  imports: [TeamHealthComponent],
  template: `<app-team-health />`
})
export class TeamHealthPageComponent {}
