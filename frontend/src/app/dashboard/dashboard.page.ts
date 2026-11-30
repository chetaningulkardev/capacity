import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { CapacityApiService } from '../capacity-api.service';
import { CapacityStoreService } from '../core/capacity-store.service';
import { TeamContextService } from '../core/team-context.service';
import { LeaveTodayRow } from '../models';
import { todayKey } from '../core/date.utils';
import { DashboardComponent } from './dashboard.component';

/** Route container for the dashboard. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [DashboardComponent],
  template: `
    <app-dashboard
      [teams]="context.teams()"
      [sprints]="context.sprints()"
      [selectedTeam]="context.selectedTeam()"
      [selectedSprint]="context.selectedSprint()"
      [capacity]="store.capacity()"
      [membersCount]="context.members().length"
      [todayDateKey]="todayDateKey"
      [todayLeaveLoading]="leaveLoading"
      [todayLeaveRows]="leaveRows"
      (navigate)="goTo($event)"
      (quickSelectTeam)="select($event)"
    />
  `
})
export class DashboardPageComponent {
  readonly context = inject(TeamContextService);
  readonly store = inject(CapacityStoreService);
  private readonly api = inject(CapacityApiService);
  private readonly router = inject(Router);

  readonly todayDateKey = todayKey();
  leaveRows: LeaveTodayRow[] = [];
  leaveLoading = false;

  constructor() {
    this.loadTodayLeave();
  }

  /** Who is away today, across every team this account can reach. */
  private loadTodayLeave(): void {
    this.leaveLoading = true;
    this.api.listLeavesByDate(this.todayDateKey).subscribe({
      next: (rows) => {
        this.leaveRows = rows;
        this.leaveLoading = false;
      },
      error: () => {
        this.leaveRows = [];
        this.leaveLoading = false;
      }
    });
  }

  select(teamId: number): void {
    this.context.selectTeam(teamId);
    this.context.loadSelectedTeam();
  }

  goTo(page: string): void {
    void this.router.navigate([`/${page}`]);
  }
}
