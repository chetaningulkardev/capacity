import { Component, inject } from '@angular/core';
import { TeamContextService } from '../core/team-context.service';
import { ForecastComponent } from './forecast.component';

/** Route container for the forecast page. See `risks.page.ts` for why. */
@Component({
  selector: 'app-forecast-page',
  standalone: true,
  imports: [ForecastComponent],
  template: `
    <app-forecast
      [selectedTeam]="context.selectedTeam()"
      [members]="context.members()"
      [defaultHoursPerDay]="context.planningDefaults().hoursPerDay"
      [hoursPerSP]="context.planningDefaults().hoursPerPoint"
      [focusFactor]="context.planningDefaults().focusFactor"
    />
  `
})
export class ForecastPageComponent {
  readonly context = inject(TeamContextService);
}
