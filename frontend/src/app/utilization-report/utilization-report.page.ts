import { Component, inject } from '@angular/core';
import { CapacityStoreService } from '../core/capacity-store.service';
import { UtilizationReportComponent } from './utilization-report.component';

/** Route container for the utilisation report. See `risks.page.ts` for why. */
@Component({
  selector: 'app-utilization-report-page',
  standalone: true,
  imports: [UtilizationReportComponent],
  template: `<app-utilization-report [capacity]="store.capacity()" />`
})
export class UtilizationReportPageComponent {
  readonly store = inject(CapacityStoreService);
}
