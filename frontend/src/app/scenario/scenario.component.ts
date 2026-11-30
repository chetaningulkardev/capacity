import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CapacityApiService } from '../capacity-api.service';
import { CapacityStoreService } from '../core/capacity-store.service';
import { NotificationService } from '../core/notification.service';
import { TeamContextService } from '../core/team-context.service';
import { ScenarioComparison } from '../models';
import { IconComponent } from '../shared/icon.component';

/**
 * Story 7.2 — the capacity scenario planner.
 *
 * The question this answers — "what happens if Priya takes the second week off?" — has no
 * safe answer in a spreadsheet. You copy the sheet and edit the copy, and the copy quietly
 * becomes the plan. Here the question is asked, answered and discarded: nothing is written,
 * and both figures come back from the server together so the comparison can never be
 * against a baseline that has since moved.
 */
@Component({
  selector: 'app-scenario',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="card">
      <h2 class="section-title"><app-icon name="crystal-ball" /> Scenario planner</h2>
      <p class="muted">
        Ask what a change would do to this sprint. Nothing here is saved — the plan is untouched until you go
        and change it yourself.
      </p>

      <p class="muted" *ngIf="!context.selectedSprintId()">Select a team and sprint to model a scenario.</p>

      <ng-container *ngIf="context.selectedSprintId()">
        <form (ngSubmit)="run()" novalidate>
          <fieldset class="create-form">
            <legend>What if…</legend>

            <div class="form-grid">
              <div class="form-field form-field-wide">
                <label for="scenario-absent">Somebody is unavailable</label>
                <select id="scenario-absent" [(ngModel)]="absentMemberId" name="absent">
                  <option [ngValue]="null">Nobody</option>
                  <option *ngFor="let member of members()" [ngValue]="member.memberId">
                    {{ member.memberName }}
                  </option>
                </select>
                <p class="field-hint">Models losing them entirely — a resignation, or an incident.</p>
              </div>

              <div class="form-field">
                <label for="scenario-leave-member">Somebody takes leave</label>
                <select id="scenario-leave-member" [(ngModel)]="leaveMemberId" name="leaveMember">
                  <option [ngValue]="null">Nobody</option>
                  <option *ngFor="let member of members()" [ngValue]="member.memberId">
                    {{ member.memberName }}
                  </option>
                </select>
              </div>

              <div class="form-field">
                <label for="scenario-leave-hours">Leave hours</label>
                <input
                  id="scenario-leave-hours"
                  type="number"
                  min="0"
                  step="4"
                  [(ngModel)]="leaveHours"
                  name="leaveHours"
                  [disabled]="leaveMemberId === null"
                />
                <p class="field-hint">A five-day week is 40 hours.</p>
              </div>

              <div class="form-field">
                <label for="scenario-hire">Add somebody</label>
                <input
                  id="scenario-hire"
                  [(ngModel)]="hireName"
                  name="hire"
                  placeholder="New hire"
                  maxlength="60"
                />
                <p class="field-hint">Sizes the effect of hiring or borrowing a person.</p>
              </div>

              <div class="form-field">
                <label for="scenario-hire-allocation">Their allocation %</label>
                <input
                  id="scenario-hire-allocation"
                  type="number"
                  min="1"
                  max="100"
                  [(ngModel)]="hireAllocation"
                  name="hireAllocation"
                  [disabled]="!hireName.trim()"
                />
              </div>

              <div class="form-field">
                <label for="scenario-focus">Focus factor</label>
                <input
                  id="scenario-focus"
                  type="number"
                  min="0.1"
                  max="1"
                  step="0.05"
                  [(ngModel)]="focusFactor"
                  name="focus"
                  placeholder="Keep the sprint's own"
                />
                <p class="field-hint">Leave blank to keep the sprint's own.</p>
              </div>
            </div>

            <div class="field-row">
              <button type="submit" [disabled]="!hasQuestion() || running()">Run scenario</button>
              <button type="button" class="secondary" (click)="reset()" [disabled]="running()">Clear</button>
            </div>
          </fieldset>
        </form>

        <div *ngIf="comparison() as result" class="scenario-result">
          <h3 class="section-title">Result</h3>

          <p
            class="scenario-headline"
            [class.scenario-loss]="result.deltaEffectiveHours < 0"
            [class.scenario-gain]="result.deltaEffectiveHours > 0"
            role="status"
          >
            {{ headline(result) }}
          </p>

          <table>
            <caption class="visually-hidden">
              The current plan beside the scenario
            </caption>
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col" class="col-numeric">Current plan</th>
                <th scope="col" class="col-numeric">Scenario</th>
                <th scope="col" class="col-numeric">Change</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Effective hours</th>
                <td class="col-numeric">{{ result.baseline.totalEffectiveHours | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ result.scenario.totalEffectiveHours | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ signed(result.deltaEffectiveHours) }}</td>
              </tr>
              <tr>
                <th scope="row">Story points</th>
                <td class="col-numeric">—</td>
                <td class="col-numeric">—</td>
                <td class="col-numeric">{{ signed(result.deltaStoryPoints) }}</td>
              </tr>
              <tr>
                <th scope="row">People</th>
                <td class="col-numeric">{{ result.baseline.memberCapacities.length }}</td>
                <td class="col-numeric">{{ result.scenario.memberCapacities.length }}</td>
                <td class="col-numeric">—</td>
              </tr>
            </tbody>
          </table>

          <p class="muted small">
            Nothing has been saved. Leave this page and the sprint is exactly as it was.
          </p>
        </div>
      </ng-container>
    </section>
  `,
  styles: [
    `
      .scenario-result {
        margin-top: var(--space-4);
      }

      .scenario-headline {
        font-size: var(--text-lg);
        font-weight: var(--weight-semibold);
        margin: var(--space-2) 0 var(--space-3);
      }

      .scenario-loss {
        color: var(--red-600);
      }

      .scenario-gain {
        color: var(--green-600);
      }
    `
  ]
})
export class ScenarioComponent {
  readonly context = inject(TeamContextService);
  private readonly capacity = inject(CapacityStoreService);
  private readonly api = inject(CapacityApiService);
  private readonly notifications = inject(NotificationService);

  absentMemberId: number | null = null;
  leaveMemberId: number | null = null;
  leaveHours = 8;
  hireName = '';
  hireAllocation = 100;
  focusFactor: number | null = null;

  readonly comparison = signal<ScenarioComparison | null>(null);
  readonly running = signal(false);

  /** Names come from the capacity, which already lists exactly who is in this sprint. */
  readonly members = computed(() => this.capacity.capacity()?.memberCapacities ?? []);

  hasQuestion(): boolean {
    return (
      this.absentMemberId !== null ||
      this.leaveMemberId !== null ||
      this.hireName.trim().length > 0 ||
      this.focusFactor !== null
    );
  }

  run(): void {
    const sprintId = this.context.selectedSprintId();
    if (sprintId === null || !this.hasQuestion()) {
      return;
    }
    this.running.set(true);
    this.api
      .simulateScenario(sprintId, {
        absentMembers: this.absentMemberId === null ? [] : [this.absentMemberId],
        extraLeave:
          this.leaveMemberId === null
            ? []
            : [{ memberId: this.leaveMemberId, hours: Number(this.leaveHours) || 0 }],
        focusFactor: this.focusFactor,
        extraMembers: this.hireName.trim()
          ? [
              {
                name: this.hireName.trim(),
                // The API takes a fraction; the field asks for a percentage because that
                // is how a planner thinks about it.
                allocationPercent: (Number(this.hireAllocation) || 100) / 100
              }
            ]
          : []
      })
      .subscribe({
        next: (result) => {
          this.comparison.set(result);
          this.running.set(false);
        },
        error: () => {
          this.notifications.error('Could not run the scenario');
          this.running.set(false);
        }
      });
  }

  reset(): void {
    this.absentMemberId = null;
    this.leaveMemberId = null;
    this.leaveHours = 8;
    this.hireName = '';
    this.hireAllocation = 100;
    this.focusFactor = null;
    this.comparison.set(null);
  }

  /** States the answer in a sentence, because a table of numbers is not a conclusion. */
  headline(result: ScenarioComparison): string {
    const hours = Math.abs(result.deltaEffectiveHours).toFixed(1);
    const points = Math.abs(result.deltaStoryPoints).toFixed(1);
    if (result.deltaEffectiveHours < 0) {
      return `You would lose ${hours} hours — about ${points} story points.`;
    }
    if (result.deltaEffectiveHours > 0) {
      return `You would gain ${hours} hours — about ${points} story points.`;
    }
    return 'No change to capacity.';
  }

  signed(value: number): string {
    const rounded = value.toFixed(1);
    return value > 0 ? `+${rounded}` : rounded;
  }
}
