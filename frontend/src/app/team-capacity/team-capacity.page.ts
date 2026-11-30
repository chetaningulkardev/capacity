import { Component, effect, inject, signal } from '@angular/core';
import { CapacityApiService } from '../capacity-api.service';
import { CapacityStoreService } from '../core/capacity-store.service';
import { ReportDownloadService } from '../core/report-download.service';
import { SprintDataStoreService } from '../core/sprint-data-store.service';
import { TeamContextService } from '../core/team-context.service';
import { SkillCoverage } from '../models';
import { TeamCapacityComponent } from './team-capacity.component';

/** Route container for the team capacity sheet. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-team-capacity-page',
  standalone: true,
  imports: [TeamCapacityComponent],
  template: `
    <app-team-capacity
      [selectedSprintId]="context.selectedSprintId()"
      [capacity]="store.capacity()"
      [hoursPerSP]="context.planningDefaults().hoursPerPoint"
      [stories]="sprintData.stories()"
      [skillCoverage]="skills()"
      (refresh)="store.refresh()"
      (export)="reports.downloadCapacityCsv()"
      (reservedChanged)="setReserved($event.memberId, $event.hours)"
    />
  `
})
export class TeamCapacityPageComponent {
  /** Story 7.4 — loaded here so the presentational component stays input-driven. */
  readonly skills = signal<SkillCoverage[]>([]);

  readonly context = inject(TeamContextService);
  readonly store = inject(CapacityStoreService);
  readonly sprintData = inject(SprintDataStoreService);
  readonly reports = inject(ReportDownloadService);
  private readonly api = inject(CapacityApiService);

  constructor() {
    // Follows the sprint: coverage depends on who is actually available, so it is
    // meaningless against a sprint the user has already left.
    effect(
      () => {
        const sprintId = this.context.selectedSprintId();
        this.skills.set([]);
        if (sprintId !== null) {
          this.api.getSkillCoverage(sprintId).subscribe({
            next: (coverage) => this.skills.set(coverage),
            error: () => this.skills.set([])
          });
        }
      },
      { allowSignalWrites: true }
    );
  }

  setReserved(memberId: number, hours: number): void {
    const sprintId = this.context.selectedSprintId();
    if (sprintId === null) {
      return;
    }
    this.api.setReservedHours(sprintId, memberId, Number(hours) || 0).subscribe({
      // Capacity is derived on read, so the sheet only shows the change after a refetch.
      next: () => this.store.refresh()
    });
  }
}
