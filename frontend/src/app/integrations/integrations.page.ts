import { Component } from '@angular/core';
import { IntegrationsComponent } from './integrations.component';

/** Route container for notification settings. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-integrations-page',
  standalone: true,
  imports: [IntegrationsComponent],
  template: `<app-integrations />`
})
export class IntegrationsPageComponent {}
