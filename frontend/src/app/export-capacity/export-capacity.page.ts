import { Component, inject } from '@angular/core';
import { LoadingService } from '../core/loading.service';
import { ReportDownloadService } from '../core/report-download.service';
import { TeamContextService } from '../core/team-context.service';
import { ExportCapacityComponent } from './export-capacity.component';

/** Route container for the capacity export. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-export-capacity-page',
  standalone: true,
  imports: [ExportCapacityComponent],
  template: `
    <app-export-capacity
      [selectedSprint]="context.selectedSprint()"
      [isBusy]="loading.isLoading()"
      (download)="reports.downloadCapacityCsv()"
      (downloadPdf)="reports.downloadSprintReportPdf()"
    />
  `
})
export class ExportCapacityPageComponent {
  readonly context = inject(TeamContextService);
  readonly reports = inject(ReportDownloadService);
  readonly loading = inject(LoadingService);
}
