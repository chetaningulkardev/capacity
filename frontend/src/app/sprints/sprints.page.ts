import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmService } from '../core/confirm.service';
import { LoadingService } from '../core/loading.service';
import { SprintWriteService } from '../core/sprint-write.service';
import { StorySummaryStoreService } from '../core/story-summary-store.service';
import { TeamContextService } from '../core/team-context.service';
import { Sprint } from '../models';
import { CreateSprintEvent, SprintsComponent } from './sprints.component';

/** Route container for sprint management. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-sprints-page',
  standalone: true,
  imports: [SprintsComponent],
  template: `
    <app-sprints
      [sprints]="context.sprints()"
      [selectedTeam]="context.selectedTeam()"
      [selectedSprint]="context.selectedSprint()"
      [selectedSprintId]="context.selectedSprintId()"
      [members]="context.members()"
      [ceremonies]="writes.ceremonies()"
      [isBusy]="loading.isLoading()"
      [defaultFocusFactor]="context.planningDefaults().focusFactor"
      [defaultHoursPerDay]="context.planningDefaults().hoursPerDay"
      [defaultWorkingDays]="context.planningDefaults().workingDays"
      [storySummary]="summaries.selectedSummary()"
      (createSprint)="writes.create($event)"
      (updateSprint)="update($event)"
      (deleteSprint)="confirmDelete($event)"
      (cloneSprint)="writes.clone($event)"
      (selectSprint)="select($event)"
      (setStatus)="writes.setStatus($event.id, $event.status)"
      (addActivity)="writes.addActivity($event)"
      (addCeremony)="writes.addCeremony($event.name, $event.hours)"
      (deleteCeremony)="confirmDeleteCeremony($event)"
      (addStandardCeremonies)="writes.addStandardCeremonies()"
      (saveGoal)="writes.saveGoal($event.sprintId, $event.goal)"
      (navigate)="goTo($event)"
    />
  `
})
export class SprintsPageComponent {
  readonly context = inject(TeamContextService);
  readonly writes = inject(SprintWriteService);
  readonly summaries = inject(StorySummaryStoreService);
  readonly loading = inject(LoadingService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);

  constructor() {
    this.writes.loadCeremonies();
  }

  select(sprintId: number): void {
    this.context.selectSprint(sprintId);
    this.writes.loadCeremonies();
  }

  update(event: { id: number } & CreateSprintEvent): void {
    const { id, ...details } = event;
    this.writes.update(id, details);
  }

  confirmDelete(sprintId: number): void {
    const sprint = this.context.sprints().find((candidate: Sprint) => candidate.id === sprintId);
    this.confirm
      .ask({
        title: 'Delete this sprint?',
        message: `${sprint?.name ?? 'This sprint'} will be removed.`,
        detail: 'Its ceremonies, recorded activity and metrics go with it.',
        confirmLabel: 'Delete sprint'
      })
      .subscribe(() => this.writes.delete(sprintId));
  }

  confirmDeleteCeremony(id: number): void {
    this.confirm
      .ask({
        title: 'Remove this ceremony?',
        message: 'The hours it reserves will be returned to the team’s capacity.',
        confirmLabel: 'Remove ceremony'
      })
      .subscribe(() => this.writes.deleteCeremony(id));
  }

  goTo(page: string): void {
    void this.router.navigate([`/${page}`]);
  }
}
