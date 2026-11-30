import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SprintDataStoreService } from '../core/sprint-data-store.service';
import { StorySummaryStoreService } from '../core/story-summary-store.service';
import { TeamContextService } from '../core/team-context.service';
import { StoriesComponent } from './stories.component';

/** Route container for the sprint story list. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-stories-page',
  standalone: true,
  imports: [StoriesComponent],
  template: `
    <app-stories
      [selectedTeamId]="context.selectedTeamId()"
      [selectedSprint]="context.selectedSprint()"
      [members]="context.members()"
      (navigate)="goTo($event)"
      (pointsSynced)="onPointsSynced()"
    />
  `
})
export class StoriesPageComponent {
  readonly context = inject(TeamContextService);
  private readonly sprintData = inject(SprintDataStoreService);
  private readonly summaries = inject(StorySummaryStoreService);
  private readonly router = inject(Router);

  /**
   * Committed and delivered points are derived by the server from the stories, so a sync
   * leaves both the cached list and every sprint's totals stale.
   */
  onPointsSynced(): void {
    this.sprintData.refresh();
    this.summaries.refresh();
  }

  goTo(page: string): void {
    void this.router.navigate([`/${page}`]);
  }
}
