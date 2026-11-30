import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, computed, input } from '@angular/core';
import { Member, Sprint, SprintCapacity } from '../models';
import { IconComponent } from '../shared/icon.component';

interface SheetRow {
  name: string;
  allocationPercent: number;
  grossHours: number;
  effectiveHours: number;
}

/**
 * A per-member table of the capacity for the selected sprint.
 *
 * It used to compute the figures itself — working days x hours per day x allocation x
 * focus factor — which silently ignored leave, public holidays, ceremonies, reserved hours
 * and daily overrides. On the seeded demo data that made it claim 313.6 effective hours
 * where the server computed 247.2, a 27% overstatement, and it exported that as
 * `team-N-capacity.csv` where it would be read as authoritative. A team planning against
 * it would have committed to a quarter more work than it could deliver.
 *
 * The numbers now come from the server's `SprintCapacity`, the same source the team
 * capacity page reads, so the two can no longer disagree. Without a sprint there is
 * nothing to deduct against, so the page shows a planning estimate and says so rather than
 * presenting it as capacity.
 */
@Component({
  selector: 'app-capacity-sheet',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="card">
      <h2><app-icon name="clipboard" /> Capacity Sheet</h2>
      <p class="muted">Per-member capacity for the selected sprint.</p>

      <div class="field-row">
        <button (click)="exportSheet.emit()" [disabled]="!capacity()" class="secondary">
          <app-icon name="upload" /> Export CSV
        </button>
      </div>

      <p class="muted" *ngIf="!selectedTeamId">Select a team to see the capacity sheet.</p>

      <p class="field-hint" *ngIf="selectedTeamId && !capacity() && rows().length > 0">
        These are planning estimates from the team's defaults. Select a sprint to see real capacity, with
        leave, public holidays, ceremonies and reserved hours deducted.
      </p>

      <table *ngIf="selectedTeamId && rows().length > 0">
        <caption class="visually-hidden">
          Gross and effective hours for each member
        </caption>
        <thead>
          <tr>
            <th scope="col">Member</th>
            <th scope="col" class="col-numeric">Allocation</th>
            <th scope="col" class="col-numeric">Gross hours</th>
            <th scope="col" class="col-numeric">Gross SP</th>
            <th scope="col" class="col-numeric">Effective hours</th>
            <th scope="col" class="col-numeric">Effective SP</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let row of rows()">
            <th scope="row">{{ row.name }}</th>
            <td class="col-numeric">{{ row.allocationPercent * 100 | number: '1.0-0' }}%</td>
            <td class="col-numeric">{{ row.grossHours | number: '1.0-1' }}</td>
            <td class="col-numeric">{{ toSP(row.grossHours) }}</td>
            <td class="col-numeric">
              <strong>{{ row.effectiveHours | number: '1.0-1' }}</strong>
            </td>
            <td class="col-numeric">
              <strong>{{ toSP(row.effectiveHours) }}</strong>
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total ({{ rows().length }} members)</th>
            <td class="col-numeric">—</td>
            <td class="col-numeric">{{ totalGross() | number: '1.0-1' }}</td>
            <td class="col-numeric">{{ toSP(totalGross()) }}</td>
            <td class="col-numeric">
              <strong>{{ totalEffective() | number: '1.0-1' }}</strong>
            </td>
            <td class="col-numeric">
              <strong>{{ toSP(totalEffective()) }}</strong>
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  `
})
export class CapacitySheetComponent {
  readonly members = input<Member[]>([]);
  readonly capacity = input<SprintCapacity | null>(null);
  readonly selectedSprint = input<Sprint | null>(null);

  @Input() selectedTeamId: number | null = null;
  @Input() defaultHoursPerDay = 8;
  @Input() defaultWorkingDays = 10;
  @Input() defaultFocusFactor = 0.85;
  @Input() hoursPerStoryPoint = 8;

  @Output() exportSheet = new EventEmitter<void>();

  /**
   * Server figures when a sprint is selected; otherwise a plainly-labelled estimate.
   *
   * The estimate is not a second capacity formula: it is what a member could work before
   * anything is deducted, which is all that can be said without a sprint to deduct against.
   */
  readonly rows = computed<SheetRow[]>(() => {
    const capacity = this.capacity();
    const members = this.members();
    if (capacity) {
      return capacity.memberCapacities.map((entry) => ({
        name: entry.memberName,
        // Allocation is not part of the capacity payload, so it is read from the member
        // it belongs to; a member removed mid-sprint simply shows no percentage.
        allocationPercent: members.find((member) => member.id === entry.memberId)?.allocationPercent ?? 0,
        grossHours: entry.grossHours,
        effectiveHours: entry.effectiveHours
      }));
    }
    const sprint = this.selectedSprint();
    const hoursPerDay = sprint?.hoursPerDay ?? this.defaultHoursPerDay;
    const workingDays = sprint?.workingDays ?? this.defaultWorkingDays;
    const focusFactor = sprint?.focusFactor ?? this.defaultFocusFactor;
    return members.map((member) => {
      const grossHours = workingDays * hoursPerDay * member.allocationPercent;
      return {
        name: member.name,
        allocationPercent: member.allocationPercent,
        grossHours,
        effectiveHours: grossHours * focusFactor
      };
    });
  });

  totalGross(): number {
    return this.rows().reduce((sum, row) => sum + row.grossHours, 0);
  }

  totalEffective(): number {
    return this.rows().reduce((sum, row) => sum + row.effectiveHours, 0);
  }

  toSP(hours: number): number {
    return Math.round((hours / this.hoursPerStoryPoint) * 2) / 2;
  }
}
