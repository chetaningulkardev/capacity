import { Component } from '@angular/core';
import { ScenarioComponent } from './scenario.component';

/** Route container for the scenario planner. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-scenario-page',
  standalone: true,
  imports: [ScenarioComponent],
  template: `<app-scenario />`
})
export class ScenarioPageComponent {}
