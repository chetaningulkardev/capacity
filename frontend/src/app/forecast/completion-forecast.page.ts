import { Component } from '@angular/core';
import { CompletionForecastComponent } from './completion-forecast.component';

/** Route container for the completion forecast. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-completion-forecast-page',
  standalone: true,
  imports: [CompletionForecastComponent],
  template: `<app-completion-forecast />`
})
export class CompletionForecastPageComponent {}
