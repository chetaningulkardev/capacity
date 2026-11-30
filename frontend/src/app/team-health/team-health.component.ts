import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { CapacityApiService } from '../capacity-api.service';
import { TeamContextService } from '../core/team-context.service';
import { TeamHealth } from '../models';
import { IconComponent } from '../shared/icon.component';

/**
 * Story 7.8 — retrospective input that does not depend on anybody's memory.
 *
 * Every figure here is derived from records the application already keeps. The per-sprint
 * table matters as much as the headline: a single bad sprint should be visible as one bad
 * sprint rather than quietly dragging an average that then gets argued about.
 */
@Component({
  selector: 'app-team-health',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="card">
      <h2 class="section-title"><app-icon name="pulse" /> Team health</h2>
      <p class="muted">
        Planning accuracy, spillover and churn, measured from closed sprints. Retro input backed by what
        happened rather than what people remember.
      </p>

      <p class="muted" *ngIf="!context.selectedTeamId()">Select a team to see its health.</p>

      <ng-container *ngIf="health() as data">
        <p class="muted" *ngIf="data.sprintsAnalysed === 0">
          No closed sprints with stories yet. These figures appear once a sprint has been closed — reporting
          zero before then would read as a catastrophically bad team rather than a new one.
        </p>

        <ng-container *ngIf="data.sprintsAnalysed > 0">
          <div class="kpi-row">
            <div class="kpi">
              <span class="kpi-label">Planning accuracy</span>
              <span class="kpi-value">{{ data.planningAccuracy | number: '1.0-0' }}%</span>
              <span class="kpi-sub">{{ accuracyReading(data.planningAccuracy) }}</span>
            </div>
            <div class="kpi">
              <span class="kpi-label">Spillover</span>
              <span class="kpi-value">{{ data.spilloverRate | number: '1.0-0' }}%</span>
              <span class="kpi-sub">of committed points did not finish</span>
            </div>
            <div class="kpi">
              <span class="kpi-label">Churn</span>
              <span class="kpi-value">{{ data.churnRate | number: '1.0-0' }}%</span>
              <span class="kpi-sub">of stories were added mid-sprint</span>
            </div>
          </div>

          <h3 class="section-title">Sprint by sprint</h3>
          <table>
            <caption class="visually-hidden">
              Committed and delivered points for each closed sprint
            </caption>
            <thead>
              <tr>
                <th scope="col">Sprint</th>
                <th scope="col" class="col-numeric">Committed</th>
                <th scope="col" class="col-numeric">Delivered</th>
                <th scope="col" class="col-numeric">Accuracy</th>
                <th scope="col" class="col-numeric">Added mid-sprint</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let sprint of data.sprints">
                <th scope="row">{{ sprint.sprintName }}</th>
                <td class="col-numeric">{{ sprint.committedPoints | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ sprint.deliveredPoints | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ sprint.planningAccuracy | number: '1.0-0' }}%</td>
                <td class="col-numeric">{{ sprint.addedAfterStart }} of {{ sprint.totalStories }}</td>
              </tr>
            </tbody>
          </table>

          <p class="muted small">
            Churn is the figure that distinguishes a team that plans badly from a team whose plan is
            repeatedly overruled. Without it, the first explanation is the one that sticks.
          </p>
        </ng-container>
      </ng-container>
    </section>
  `
})
export class TeamHealthComponent {
  readonly context = inject(TeamContextService);
  private readonly api = inject(CapacityApiService);

  readonly health = signal<TeamHealth | null>(null);

  constructor() {
    const teamId = this.context.selectedTeamId();
    if (teamId !== null) {
      this.api.getTeamHealth(teamId).subscribe({
        next: (data) => this.health.set(data),
        error: () => this.health.set(null)
      });
    }
  }

  /**
   * Says what the number means.
   *
   * Consistently over 100% is under-commitment, which is the more comfortable failure and
   * therefore the one that survives longest unchallenged.
   */
  accuracyReading(accuracy: number): string {
    if (accuracy >= 95 && accuracy <= 110) {
      return 'commitments match delivery';
    }
    return accuracy > 110 ? 'consistently under-committing' : 'consistently over-committing';
  }
}
