import { Component, inject } from '@angular/core';
import { PreferencesService } from '../core/preferences.service';
import { PreferencesComponent } from './preferences.component';

/** Route container for per-browser preferences. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-preferences-page',
  standalone: true,
  imports: [PreferencesComponent],
  template: `
    <app-preferences
      [defaultFocusFactor]="defaults.focusFactor"
      [defaultHoursPerDay]="defaults.hoursPerDay"
      [defaultWorkingDays]="defaults.workingDays"
      (savePreferences)="save($event)"
    />
  `
})
export class PreferencesPageComponent {
  private readonly preferences = inject(PreferencesService);

  defaults = this.preferences.planningDefaults();

  save(values: { focusFactor: number; hoursPerDay: number; workingDays: number }): void {
    this.preferences.savePlanningDefaults(values);
    this.defaults = this.preferences.planningDefaults();
  }
}
