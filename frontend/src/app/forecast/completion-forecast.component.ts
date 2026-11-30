import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CapacityApiService } from '../capacity-api.service';
import { ApiError } from '../core/error.interceptor';
import { TeamContextService } from '../core/team-context.service';
import { CompletionForecast } from '../models';
import { IconComponent } from '../shared/icon.component';

/**
 * Story 7.3 — how long the backlog will take, with the uncertainty left in.
 *
 * The usual answer is backlog ÷ average velocity, which is roughly a coin flip presented
 * as a plan: half the time the team is late and nobody agreed to those odds. This shows the
 * spread instead, and shows the sprints it was derived from, so a reader can judge the
 * sample rather than take the number on faith.
 */
@Component({
  selector: 'app-completion-forecast',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="card">
      <h2 class="section-title"><app-icon name="dice" /> Completion forecast</h2>
      <p class="muted">
        How many sprints the remaining work is likely to take, simulated from this team's own delivered
        velocity.
      </p>

      <p class="muted" *ngIf="!context.selectedTeamId()">Select a team to forecast.</p>

      <ng-container *ngIf="context.selectedTeamId()">
        <form (ngSubmit)="run()" novalidate>
          <div class="field-row">
            <div class="form-field grow">
              <label for="forecast-backlog">Backlog size (story points)</label>
              <input
                id="forecast-backlog"
                type="number"
                min="1"
                step="1"
                [(ngModel)]="backlogPoints"
                name="backlog"
              />
              <p class="field-hint">Works for an epic being scoped as well as for work already entered.</p>
            </div>
            <button type="submit" [disabled]="backlogPoints < 1 || running()">Forecast</button>
          </div>
        </form>

        <p class="field-error" *ngIf="problem()" role="alert">{{ problem() }}</p>

        <ng-container *ngIf="forecast() as result">
          <h3 class="section-title">{{ result.backlogPoints }} points</h3>

          <table>
            <caption class="visually-hidden">
              Sprints needed at each confidence level
            </caption>
            <thead>
              <tr>
                <th scope="col">Confidence</th>
                <th scope="col" class="col-numeric">Sprints</th>
                <th scope="col">Read as</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of result.percentiles">
                <th scope="row">{{ row.confidence }}%</th>
                <td class="col-numeric">
                  <strong>{{ row.sprints }}</strong>
                </td>
                <td class="muted">
                  {{ row.confidence }} times out of 100 it finishes within {{ row.sprints }}
                  {{ row.sprints === 1 ? 'sprint' : 'sprints' }}
                </td>
              </tr>
            </tbody>
          </table>

          <p class="muted small">
            <!--
              Shown, not hidden. A forecast that conceals its inputs invites more trust than
              it has earned: three sprints of history and thirty are very different answers,
              and only the reader can judge which they are looking at.
            -->
            From {{ result.sampleSprints }} completed
            {{ result.sampleSprints === 1 ? 'sprint' : 'sprints' }} delivering
            {{ result.observedVelocities.join(', ') }} points, over {{ result.trials | number }} simulations.
          </p>
        </ng-container>
      </ng-container>
    </section>
  `
})
export class CompletionForecastComponent {
  readonly context = inject(TeamContextService);
  private readonly api = inject(CapacityApiService);

  backlogPoints = 50;

  readonly forecast = signal<CompletionForecast | null>(null);
  readonly running = signal(false);
  readonly problem = signal<string | null>(null);

  run(): void {
    const teamId = this.context.selectedTeamId();
    if (teamId === null || this.backlogPoints < 1) {
      return;
    }
    this.running.set(true);
    this.problem.set(null);
    this.api.forecastCompletion(teamId, this.backlogPoints).subscribe({
      next: (result) => {
        this.forecast.set(result);
        this.running.set(false);
      },
      error: (error: ApiError) => {
        // The server's own explanation, which says how many sprints of history the team
        // actually has. "Could not forecast" would leave a user with nothing to act on.
        this.problem.set(error?.message ?? 'Could not produce a forecast');
        this.forecast.set(null);
        this.running.set(false);
      }
    });
  }
}
