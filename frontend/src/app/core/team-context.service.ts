import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { CapacityApiService } from '../capacity-api.service';
import { Member, Sprint, Team, TeamSettings } from '../models';
import { PreferencesService } from './preferences.service';

/** Hours a team needs per story point when nothing else says otherwise. */
export const DEFAULT_HOURS_PER_STORY_POINT = 8;

/**
 * The selected team and sprint, and the lists that hang off them.
 *
 * This is the state every page in the application reads, and it was previously held as
 * loose fields on a shell component that also owned thirty-seven features' worth of
 * everything else. Pulling it into one service is the first slice of decomposing that
 * shell: a routed page can now read the current team without the shell passing it down.
 *
 * Signals rather than subjects, so a component can read the current value synchronously
 * during change detection without subscribing and unsubscribing by hand.
 */
@Injectable({ providedIn: 'root' })
export class TeamContextService {
  /** Survives a refresh so a deep link does not land on an empty page. */
  private static readonly TEAM_KEY = 'selectedTeamId';
  private static readonly SPRINT_KEY = 'selectedSprintId';

  private readonly api = inject(CapacityApiService);

  /** A remembered sprint id waiting for the sprint list to arrive and confirm it. */
  private pendingSprintId: number | null = null;
  private readonly preferences = inject(PreferencesService);

  private readonly teamsState = signal<Team[]>([]);
  private readonly membersState = signal<Member[]>([]);
  private readonly sprintsState = signal<Sprint[]>([]);
  private readonly teamIdState = signal<number | null>(null);
  private readonly sprintIdState = signal<number | null>(null);
  private readonly settingsState = signal<TeamSettings | null>(null);

  readonly teams = this.teamsState.asReadonly();
  readonly members = this.membersState.asReadonly();
  readonly sprints = this.sprintsState.asReadonly();
  readonly selectedTeamId = this.teamIdState.asReadonly();
  readonly selectedSprintId = this.sprintIdState.asReadonly();
  readonly teamSettings = this.settingsState.asReadonly();

  /** Derived rather than stored, so the selection can never disagree with the list. */
  readonly selectedTeam = computed(
    () => this.teamsState().find((team) => team.id === this.teamIdState()) ?? null
  );

  readonly selectedSprint = computed(
    () => this.sprintsState().find((sprint) => sprint.id === this.sprintIdState()) ?? null
  );

  /**
   * The planning numbers a page should actually use.
   *
   * The team's saved settings win; the per-browser preferences are only a fallback for
   * before a team is chosen. Resolving that precedence once here stops each page choosing
   * differently, which is how two pages came to show different capacities for one sprint.
   */
  readonly planningDefaults = computed(() => {
    const settings = this.settingsState();
    const fallback = this.preferences.planningDefaults();
    return {
      focusFactor: settings?.focusFactor ?? fallback.focusFactor,
      hoursPerDay: settings?.hoursPerDay ?? fallback.hoursPerDay,
      workingDays: settings?.workingDays ?? fallback.workingDays,
      hoursPerPoint: settings?.hoursPerPoint ?? DEFAULT_HOURS_PER_STORY_POINT
    };
  });

  loadTeams(): Observable<Team[]> {
    return this.api.listTeams().pipe(tap((teams) => this.teamsState.set(teams)));
  }

  /**
   * Records the selection and drops everything that belonged to the previous team.
   *
   * Deliberately does **not** fetch. It used to, while the shell independently ran its own
   * loaders and pushed the results back in through `setMembers` and friends — so every
   * team selection issued each of the three requests twice. Whoever owns the loading owns
   * it; this service holds the state.
   */
  selectTeam(teamId: number | null): void {
    this.teamIdState.set(teamId);
    this.remember(TeamContextService.TEAM_KEY, teamId);
    // Selecting a team invalidates the sprint: a sprint belongs to exactly one team, so
    // keeping the old id would leave every page reading another team's numbers.
    this.sprintIdState.set(null);
    this.membersState.set([]);
    this.sprintsState.set([]);
    this.settingsState.set(null);
  }

  /**
   * Loads the lists for the selected team. For callers with no loader of their own — a
   * routed page opened directly, rather than the shell.
   */
  loadSelectedTeam(): void {
    const teamId = this.teamIdState();
    if (teamId === null) {
      return;
    }
    this.api.listMembers(teamId).subscribe((members) => this.membersState.set(members));
    this.api.listSprints(teamId).subscribe((sprints) => {
      this.sprintsState.set(sprints);
      this.confirmPendingSprint(sprints);
    });
    this.api.getTeamSettings(teamId).subscribe((settings) => this.settingsState.set(settings));
  }

  /**
   * Applies a remembered sprint id once the real list has arrived.
   *
   * A sprint that has since been deleted, or that belongs to a team this account can no
   * longer reach, is dropped rather than restored into a page that cannot load it.
   */
  private confirmPendingSprint(sprints: Sprint[]): void {
    const sprintId = this.pendingSprintId;
    this.pendingSprintId = null;
    if (sprintId !== null && sprints.some((sprint) => sprint.id === sprintId)) {
      this.sprintIdState.set(sprintId);
    }
  }

  selectSprint(sprintId: number | null): void {
    this.sprintIdState.set(sprintId);
    this.remember(TeamContextService.SPRINT_KEY, sprintId);
  }

  /**
   * Restores the team and sprint a user last looked at, and loads their lists.
   *
   * Without this the selection lived only in memory, so every full page load dropped it:
   * a bookmark, a refresh or a shared link to `/capacity-sheet` arrived at "Select a team"
   * no matter what the user had been doing a moment earlier. The ids are validated against
   * what the server actually returned, so a deleted team — or one this account may no
   * longer reach — is discarded rather than restored into a page that cannot load it.
   */
  restoreSelection(): void {
    const teamId = this.recall(TeamContextService.TEAM_KEY);
    if (teamId === null || !this.teamsState().some((team) => team.id === teamId)) {
      return;
    }
    this.teamIdState.set(teamId);
    this.loadSelectedTeam();

    // The sprint is confirmed against the list `loadSelectedTeam` is already fetching,
    // rather than fetching it a second time — the sprint list arrives after this method
    // returns, so it cannot simply be checked here.
    this.pendingSprintId = this.recall(TeamContextService.SPRINT_KEY);
  }

  private remember(key: string, value: number | null): void {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String(value));
    }
  }

  private recall(key: string): number | null {
    const raw = Number(localStorage.getItem(key));
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  }

  setTeams(teams: Team[]): void {
    this.teamsState.set(teams);
  }

  setMembers(members: Member[]): void {
    this.membersState.set(members);
  }

  setSprints(sprints: Sprint[]): void {
    this.sprintsState.set(sprints);
  }

  setTeamSettings(settings: TeamSettings | null): void {
    this.settingsState.set(settings);
  }

  /** Replaces one member in place after a write, without refetching the whole team. */
  replaceMember(updated: Member): void {
    this.membersState.update((members) =>
      members.map((member) => (member.id === updated.id ? updated : member))
    );
  }

  replaceSprint(updated: Sprint): void {
    this.sprintsState.update((sprints) =>
      sprints.map((sprint) => (sprint.id === updated.id ? updated : sprint))
    );
  }

  /** A restore replaces everything on the server, so nothing cached here is still valid. */
  clear(): void {
    this.remember(TeamContextService.TEAM_KEY, null);
    this.remember(TeamContextService.SPRINT_KEY, null);
    this.teamsState.set([]);
    this.membersState.set([]);
    this.sprintsState.set([]);
    this.teamIdState.set(null);
    this.sprintIdState.set(null);
    this.settingsState.set(null);
  }
}
