import { Injectable, effect, inject, signal } from '@angular/core';
import { CapacityApiService } from '../capacity-api.service';
import { ActivityEntry, Story } from '../models';
import { TeamContextService } from './team-context.service';

/** A leave or training entry, flattened to what the reporting pages actually render. */
export interface SprintLeaveEntry {
  id: number;
  memberId: number;
  date: string;
  hours: number;
  type: 'LEAVE' | 'TRAINING';
}

/**
 * The per-sprint lists several pages read: its stories and its recorded leave.
 *
 * Both used to be shell fields reloaded by hand from four different places, which is how
 * they drifted: the story list on the capacity page could show one thing while the stories
 * page showed another. Following the selected sprint from one place means a page cannot
 * render a list belonging to a sprint the user has already left.
 */
@Injectable({ providedIn: 'root' })
export class SprintDataStoreService {
  private readonly api = inject(CapacityApiService);
  private readonly context = inject(TeamContextService);

  private readonly storiesState = signal<Story[]>([]);
  private readonly leaveState = signal<SprintLeaveEntry[]>([]);

  readonly stories = this.storiesState.asReadonly();
  readonly leave = this.leaveState.asReadonly();

  constructor() {
    effect(
      () => {
        const sprintId = this.context.selectedSprintId();
        this.storiesState.set([]);
        this.leaveState.set([]);
        if (sprintId !== null) {
          this.loadStories(sprintId);
          this.loadLeave(sprintId);
        }
      },
      { allowSignalWrites: true }
    );
  }

  /** Re-reads both lists, for an edit made elsewhere such as a Jira sync. */
  refresh(): void {
    const sprintId = this.context.selectedSprintId();
    if (sprintId !== null) {
      this.loadStories(sprintId);
      this.loadLeave(sprintId);
    }
  }

  private loadStories(sprintId: number): void {
    this.api.listStories(sprintId).subscribe({
      next: (stories) => {
        if (this.context.selectedSprintId() === sprintId) {
          this.storiesState.set(stories);
        }
      },
      error: () => this.storiesState.set([])
    });
  }

  private loadLeave(sprintId: number): void {
    this.api.listActivities(sprintId).subscribe({
      next: (activities: ActivityEntry[]) => {
        if (this.context.selectedSprintId() !== sprintId) {
          return;
        }
        this.leaveState.set(
          activities
            .filter((entry) => (entry.type === 'LEAVE' || entry.type === 'TRAINING') && !!entry.activityDate)
            .map((entry) => ({
              id: entry.id,
              memberId: entry.memberId,
              date: entry.activityDate as string,
              hours: entry.hours,
              type: entry.type
            }))
        );
      },
      error: () => this.leaveState.set([])
    });
  }
}
