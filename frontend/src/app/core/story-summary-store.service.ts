import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { CapacityApiService } from '../capacity-api.service';
import { StorySummary } from '../models';
import { TeamContextService } from './team-context.service';

/**
 * Committed and delivered points per sprint, as the **server** derives them from the
 * stories.
 *
 * They are not stored on the sprint and not summed in the browser. Both were tried: the
 * sprint carried its own point totals that drifted from the stories underneath it, and the
 * velocity page told users to set points that had already become derived values. Reading
 * one server-computed figure is what stops two pages disagreeing about one sprint.
 */
@Injectable({ providedIn: 'root' })
export class StorySummaryStoreService {
  private readonly api = inject(CapacityApiService);
  private readonly context = inject(TeamContextService);

  private readonly summariesState = signal<Record<number, StorySummary>>({});

  readonly summaries = this.summariesState.asReadonly();

  readonly selectedSummary = computed(() => {
    const sprintId = this.context.selectedSprintId();
    return sprintId === null ? null : (this.summariesState()[sprintId] ?? null);
  });

  constructor() {
    // The velocity trend needs every sprint in the team, not only the selected one, so
    // this follows the sprint *list* rather than the selection.
    effect(
      () => {
        const sprints = this.context.sprints();
        this.summariesState.set({});
        sprints.forEach((sprint) => this.load(sprint.id));
      },
      { allowSignalWrites: true }
    );
  }

  /** Re-reads every sprint after an edit that changes points, such as a Jira sync. */
  refresh(): void {
    this.context.sprints().forEach((sprint) => this.load(sprint.id));
  }

  committedPoints(sprintId: number): number {
    return this.summariesState()[sprintId]?.committedPoints ?? 0;
  }

  deliveredPoints(sprintId: number): number {
    return this.summariesState()[sprintId]?.deliveredPoints ?? 0;
  }

  private load(sprintId: number): void {
    this.api.getStorySummary(sprintId).subscribe({
      next: (summary) => this.summariesState.update((current) => ({ ...current, [sprintId]: summary })),
      // A sprint with no stories is not an error worth surfacing; it simply has no
      // summary, and every reader already treats a missing one as zero.
      error: () =>
        this.summariesState.update((current) => {
          const { [sprintId]: _removed, ...rest } = current;
          return rest;
        })
    });
  }
}
