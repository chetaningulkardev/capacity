import { Component, inject } from '@angular/core';
import { CapacityStoreService } from '../core/capacity-store.service';
import { ReportDownloadService } from '../core/report-download.service';
import { TeamContextService } from '../core/team-context.service';
import { CapacitySheetComponent } from './capacity-sheet.component';

/** Route container for the capacity sheet. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-capacity-sheet-page',
  standalone: true,
  imports: [CapacitySheetComponent],
  template: `
    <app-capacity-sheet
      [members]="context.members()"
      [capacity]="store.capacity()"
      [selectedTeamId]="context.selectedTeamId()"
      [selectedSprint]="context.selectedSprint()"
      [defaultHoursPerDay]="context.planningDefaults().hoursPerDay"
      [defaultWorkingDays]="context.planningDefaults().workingDays"
      [defaultFocusFactor]="context.planningDefaults().focusFactor"
      [hoursPerStoryPoint]="context.planningDefaults().hoursPerPoint"
      (exportSheet)="reports.downloadCapacityCsv()"
    />
  `
})
export class CapacitySheetPageComponent {
  readonly context = inject(TeamContextService);
  readonly store = inject(CapacityStoreService);
  readonly reports = inject(ReportDownloadService);
}
