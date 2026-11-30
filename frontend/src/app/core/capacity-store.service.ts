import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { CapacityApiService } from '../capacity-api.service';
import { SprintCapacity } from '../models';
import { TeamContextService } from './team-context.service';

/**
 * The computed capacity of the selected sprint.
 *
 * The figure comes from the server and is never recomputed here. An earlier version of the
 * client re-implemented the formula so a page could show a number without waiting for a
 * round trip, and the two drifted — the comment on it admitted it "mirrors the backend's
 * net formula", which is a promise no comment can keep. There is one formula and it lives
 * in `CapacityPlanningService`.
 *
 * Holding it here rather than on the shell lets a routed page read the current capacity
 * without the shell passing it down, which is what keeps those pages out of the initial
 * bundle.
 */
@Injectable({ providedIn: 'root' })
export class CapacityStoreService {
  private readonly api = inject(CapacityApiService);
  private readonly context = inject(TeamContextService);

  private readonly capacityState = signal<SprintCapacity | null>(null);
  private readonly loadingState = signal(false);

  readonly capacity = this.capacityState.asReadonly();
  readonly loading = this.loadingState.asReadonly();

  readonly memberCapacities = computed(() => this.capacityState()?.memberCapacities ?? []);

  constructor() {
    // A capacity belongs to exactly one sprint, so a change of sprint invalidates it
    // immediately. Clearing on the change rather than after the next response is what
    // stops a page briefly showing the previous sprint's numbers under the new name.
    effect(
      () => {
        const sprintId = this.context.selectedSprintId();
        this.capacityState.set(null);
        if (sprintId !== null) {
          this.load(sprintId);
        }
      },
      // Clearing the previous sprint's figures *is* a signal write, and the whole purpose
      // of this effect is to mirror an async source into local state. Without the opt-in
      // Angular throws NG0600 at runtime and no capacity ever loads — a failure the
      // compiler cannot see, which is why there are specs for it.
      { allowSignalWrites: true }
    );
  }

  /** Re-reads the capacity for the sprint currently selected. */
  refresh(): void {
    const sprintId = this.context.selectedSprintId();
    if (sprintId !== null) {
      this.load(sprintId);
    }
  }

  private load(sprintId: number): void {
    this.loadingState.set(true);
    this.api.getCapacity(sprintId).subscribe({
      next: (capacity) => {
        // Ignore a reply that arrived after the user moved on, which would otherwise
        // overwrite the new sprint's figures with the old sprint's.
        if (this.context.selectedSprintId() === sprintId) {
          this.capacityState.set(capacity);
        }
        this.loadingState.set(false);
      },
      error: () => this.loadingState.set(false)
    });
  }

  clear(): void {
    this.capacityState.set(null);
  }
}
