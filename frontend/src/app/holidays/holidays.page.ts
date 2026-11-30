import { Component, inject } from '@angular/core';
import { CapacityStoreService } from '../core/capacity-store.service';
import { TeamContextService } from '../core/team-context.service';
import { HolidaysComponent } from './holidays.component';

/** Route container for public holidays. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-holidays-page',
  standalone: true,
  imports: [HolidaysComponent],
  template: ` <app-holidays [selectedTeam]="context.selectedTeam()" (holidayChanged)="onChanged()" /> `
})
export class HolidaysPageComponent {
  readonly context = inject(TeamContextService);
  private readonly capacity = inject(CapacityStoreService);

  /** A holiday is an input to the capacity formula, so cached figures are now stale. */
  onChanged(): void {
    this.capacity.refresh();
  }
}
