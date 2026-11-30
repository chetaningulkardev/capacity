import { Injectable, inject, signal } from '@angular/core';
import { CapacityApiService } from '../capacity-api.service';
import { Ceremony, Sprint, SprintStatus } from '../models';
import { isWeekend, parseDateInput } from './date.utils';
import { ApiError } from './error.interceptor';
import { NotificationService } from './notification.service';
import { TeamContextService } from './team-context.service';
import { CapacityStoreService } from './capacity-store.service';

export interface SprintDetails {
  name: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  hoursPerDay: number;
  focusFactor: number;
  goal?: string;
}

export interface ActivityRequest {
  memberId: number;
  category: string;
  hours: number;
  date: string;
}

/** The five Scrum ceremonies, with per-member hours a team can then adjust. */
const STANDARD_CEREMONIES = (workingDays: number) => [
  { name: 'Sprint Planning', hoursPerMember: 4 },
  { name: 'Daily Standup', hoursPerMember: 0.25 * workingDays },
  { name: 'Sprint Review', hoursPerMember: 2 },
  { name: 'Sprint Retrospective', hoursPerMember: 1.5 },
  { name: 'Backlog Refinement', hoursPerMember: 2 }
];

/**
 * Writes against a sprint: the sprint itself, its ceremonies and its recorded activity.
 *
 * These were shell handlers bound into the sprints page template, which is what kept that
 * page from becoming a routed component. Ceremonies live here too because they are only
 * ever edited from that page and are an input to the capacity formula, so every change has
 * to invalidate the cached figures — a rule worth stating in one place.
 */
@Injectable({ providedIn: 'root' })
export class SprintWriteService {
  private readonly api = inject(CapacityApiService);
  private readonly context = inject(TeamContextService);
  private readonly capacity = inject(CapacityStoreService);
  private readonly notifications = inject(NotificationService);

  private readonly ceremoniesState = signal<Ceremony[]>([]);
  readonly ceremonies = this.ceremoniesState.asReadonly();

  create(details: SprintDetails): void {
    const teamId = this.context.selectedTeamId();
    if (teamId === null) {
      this.notifications.error('Select a team first');
      return;
    }
    this.api.createSprint(teamId, details).subscribe({
      next: () => {
        this.notifications.success(`Sprint ${details.name} created`);
        this.reloadSprints();
      },
      error: (error) => this.report('create the sprint', error)
    });
  }

  update(id: number, details: SprintDetails): void {
    this.api.updateSprint(id, details).subscribe({
      next: (updated) => {
        this.notifications.success('Sprint updated');
        this.context.replaceSprint(updated);
        // Working days, hours per day and focus factor all feed the formula.
        this.capacity.refresh();
      },
      error: (error) => this.report('update the sprint', error)
    });
  }

  delete(id: number): void {
    this.api.deleteSprint(id).subscribe({
      next: () => {
        if (this.context.selectedSprintId() === id) {
          this.context.selectSprint(null);
        }
        this.notifications.success('Sprint deleted');
        this.reloadSprints();
      },
      error: (error) => this.report('delete the sprint', error)
    });
  }

  /**
   * Copies a sprint's shape into the slot immediately after it.
   *
   * The new sprint starts the day the old one ends and runs for the same length, which is
   * what a team following a fixed cadence wants. Ceremonies are copied too: they are the
   * part nobody wants to retype, and they are the reason cloning exists.
   */
  clone(sprint: Sprint): void {
    const teamId = this.context.selectedTeamId();
    if (teamId === null) {
      return;
    }
    const start = new Date(sprint.startDate);
    const end = new Date(sprint.endDate);
    const length = end.getTime() - start.getTime();
    const newStart = new Date(end.getTime() + 24 * 60 * 60 * 1000);
    const newEnd = new Date(newStart.getTime() + length);
    const name = sprint.name.replace(/\d+/, (digits) => String(Number(digits) + 1));

    this.api
      .createSprint(teamId, {
        name: name === sprint.name ? `${sprint.name} (copy)` : name,
        startDate: newStart.toISOString().slice(0, 10),
        endDate: newEnd.toISOString().slice(0, 10),
        workingDays: sprint.workingDays,
        hoursPerDay: sprint.hoursPerDay,
        focusFactor: sprint.focusFactor
      })
      .subscribe({
        next: (created) => {
          this.api.listCeremonies(sprint.id).subscribe((ceremonies) => {
            ceremonies.forEach((ceremony) =>
              this.api.addCeremony(created.id, ceremony.name, ceremony.hoursPerMember).subscribe()
            );
          });
          this.notifications.success(`Cloned as "${created.name}"`);
          this.reloadSprints();
        },
        error: (error) => this.report('clone the sprint', error)
      });
  }

  setStatus(sprintId: number, status: string): void {
    const sprint = this.context.sprints().find((candidate) => candidate.id === sprintId);
    if (!sprint) {
      return;
    }
    this.patch(sprint, { status: toServerStatus(status) }, `Sprint marked as ${status}`);
  }

  saveGoal(sprintId: number, goal: string): void {
    const sprint = this.context.sprints().find((candidate) => candidate.id === sprintId);
    if (!sprint) {
      return;
    }
    this.patch(sprint, { goal }, 'Sprint goal saved');
  }

  /**
   * Records leave or training against a member.
   *
   * The date is validated here rather than only on the server: a date outside the sprint
   * or on a weekend deducts nothing, so the request would succeed and the user would see
   * no change and no explanation.
   */
  addActivity(request: ActivityRequest): void {
    const sprintId = this.context.selectedSprintId();
    const sprint = this.context.selectedSprint();
    if (sprintId === null || !request.memberId) {
      this.notifications.error('Select a member first');
      return;
    }
    if (!request.date) {
      this.notifications.error('Select a date for the activity');
      return;
    }
    if (sprint && (request.date < sprint.startDate || request.date > sprint.endDate)) {
      this.notifications.error('That date is outside the selected sprint');
      return;
    }
    if (isWeekend(parseDateInput(request.date))) {
      this.notifications.error('That date is a weekend, so no hours would be deducted');
      return;
    }

    const record =
      request.category === 'training'
        ? this.api.addTraining.bind(this.api)
        : this.api.addLeave.bind(this.api);

    record(sprintId, request.memberId, request.hours, request.date).subscribe({
      next: () => {
        this.notifications.success(`${request.category} recorded`);
        this.capacity.refresh();
      },
      error: (error) => this.report('record the activity', error)
    });
  }

  loadCeremonies(): void {
    const sprintId = this.context.selectedSprintId();
    if (sprintId === null) {
      this.ceremoniesState.set([]);
      return;
    }
    this.api.listCeremonies(sprintId).subscribe({
      next: (ceremonies) => this.ceremoniesState.set(ceremonies),
      error: () => this.ceremoniesState.set([])
    });
  }

  addCeremony(name: string, hoursPerMember: number): void {
    const sprintId = this.context.selectedSprintId();
    const trimmed = name.trim();
    if (sprintId === null || !trimmed) {
      this.notifications.error('Ceremony name required');
      return;
    }
    this.api.addCeremony(sprintId, trimmed, hoursPerMember).subscribe({
      next: () => {
        this.notifications.success(`${trimmed} added`);
        this.afterCeremonyChange();
      },
      error: (error) => this.report('add the ceremony', error)
    });
  }

  deleteCeremony(id: number): void {
    this.api.deleteCeremony(id).subscribe({
      next: () => {
        this.notifications.success('Ceremony removed');
        this.afterCeremonyChange();
      },
      error: (error) => this.report('remove the ceremony', error)
    });
  }

  addStandardCeremonies(): void {
    const sprintId = this.context.selectedSprintId();
    if (sprintId === null) {
      return;
    }
    const ceremonies = STANDARD_CEREMONIES(this.context.selectedSprint()?.workingDays || 10);
    let outstanding = ceremonies.length;
    let added = 0;

    ceremonies.forEach((ceremony) => {
      this.api.addCeremony(sprintId, ceremony.name, ceremony.hoursPerMember).subscribe({
        next: () => {
          added++;
          if (--outstanding === 0) this.finishStandardCeremonies(added, ceremonies.length);
        },
        error: () => {
          if (--outstanding === 0) this.finishStandardCeremonies(added, ceremonies.length);
        }
      });
    });
  }

  /** Reports the real count: silence on partial failure hid ceremonies that never landed. */
  private finishStandardCeremonies(added: number, total: number): void {
    if (added === total) {
      this.notifications.success(`Added ${total} standard ceremonies`);
    } else if (added > 0) {
      this.notifications.error(`Added ${added} of ${total} ceremonies — the rest were refused`);
    } else {
      this.notifications.error('No ceremonies could be added');
    }
    this.afterCeremonyChange();
  }

  /** Ceremony hours are deducted by the formula, so cached capacity is now stale. */
  private afterCeremonyChange(): void {
    this.loadCeremonies();
    this.capacity.refresh();
  }

  /**
   * Sends a whole sprint back with one field changed.
   *
   * The endpoint replaces the row, so every field has to be present — and `version` with
   * them, or the optimistic-locking check rejects the write.
   */
  private patch(sprint: Sprint, changes: Partial<Sprint>, message: string): void {
    this.api
      .updateSprint(sprint.id, {
        name: sprint.name,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
        workingDays: sprint.workingDays,
        hoursPerDay: sprint.hoursPerDay,
        focusFactor: sprint.focusFactor,
        goal: sprint.goal,
        status: sprint.status,
        version: sprint.version,
        ...changes
      })
      .subscribe({
        next: (updated) => {
          this.context.replaceSprint(updated);
          this.notifications.success(message);
        },
        error: (error) => this.report('save the sprint', error)
      });
  }

  private reloadSprints(): void {
    const teamId = this.context.selectedTeamId();
    if (teamId !== null) {
      this.api.listSprints(teamId).subscribe((sprints) => this.context.setSprints(sprints));
    }
  }

  private report(action: string, error: unknown): void {
    const detail = (error as ApiError | undefined)?.message;
    this.notifications.error(detail ? `Could not ${action} — ${detail}` : `Could not ${action}`);
  }
}

/** The page speaks in lowercase labels; the server has its own vocabulary. */
function toServerStatus(status: string): SprintStatus {
  if (status === 'completed' || status === 'CLOSED') {
    return 'CLOSED';
  }
  return status === 'active' || status === 'ACTIVE' ? 'ACTIVE' : 'PLANNING';
}
