import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MemberCapacity, SkillCoverage, SkillRisk, SprintCapacity, Story } from '../models';
import { IconComponent } from '../shared/icon.component';

/**
 * The per-member capacity breakdown — the screen the product exists for.
 *
 * The important change here was not visual. This component carried its own copy of the
 * capacity formula:
 *
 *     available = gross − leave − training − ceremony − holiday − reserved
 *
 * with a comment reading "mirrors the backend's net formula". Two implementations of one
 * calculation is precisely the defect the server-side work removed everywhere else: the
 * moment the formula changes on one side, this page disagrees with the CSV export, the
 * dashboard and the commitment check — silently, and only for the people reading it.
 *
 * The server already returns `netHours`, `effectiveHours` and `reservedHours` per member,
 * so the arithmetic is gone and the numbers are simply displayed. What is left is one
 * genuine presentation concern: converting hours to story points, which is a display unit
 * rather than part of the capacity model.
 */
@Component({
  selector: 'app-team-capacity',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedSprintId">
      <div class="empty-state">
        <p class="empty-icon" aria-hidden="true">📊</p>
        <p class="muted">Select a team and a sprint to see the capacity breakdown.</p>
      </div>
    </section>

    <div *ngIf="selectedSprintId && capacity" class="capacity-page">
      <section class="card">
        <div class="section-header">
          <h2 class="section-title"><app-icon name="chart-bar" /> {{ capacity.sprintName }}</h2>
          <div class="header-actions">
            <button (click)="refresh.emit()" class="secondary">Refresh</button>
            <button (click)="export.emit()" class="secondary">Export CSV</button>
          </div>
        </div>

        <dl class="kpi-grid">
          <div class="kpi">
            <dt class="kpi-title">Gross hours</dt>
            <dd class="kpi-value">{{ capacity.totalGrossHours | number: '1.0-1' }}h</dd>
            <dd class="kpi-sub">Before any deduction</dd>
          </div>
          <div class="kpi">
            <dt class="kpi-title">Net hours</dt>
            <dd class="kpi-value">{{ capacity.totalNetHours | number: '1.0-1' }}h</dd>
            <dd class="kpi-sub">After leave, ceremonies, holidays and reserved time</dd>
          </div>
          <div class="kpi">
            <dt class="kpi-title">Effective hours</dt>
            <dd class="kpi-value">{{ capacity.totalEffectiveHours | number: '1.0-1' }}h</dd>
            <dd class="kpi-sub">Net × focus factor</dd>
          </div>
          <div class="kpi">
            <dt class="kpi-title">Focus factor</dt>
            <dd class="kpi-value">{{ capacity.focusFactor * 100 | number: '1.0-0' }}%</dd>
            <dd class="kpi-sub">Share of net hours spent on sprint work</dd>
          </div>
          <div class="kpi">
            <dt class="kpi-title">Total capacity</dt>
            <dd class="kpi-value">{{ toStoryPoints(capacity.totalGrossHours) | number: '1.0-1' }} SP</dd>
            <dd class="kpi-sub">Gross ÷ {{ hoursPerSP }}h</dd>
          </div>
          <div class="kpi">
            <dt class="kpi-title">Available capacity</dt>
            <dd class="kpi-value">{{ toStoryPoints(capacity.totalEffectiveHours) | number: '1.0-1' }} SP</dd>
            <dd class="kpi-sub">Effective ÷ {{ hoursPerSP }}h</dd>
          </div>
        </dl>
      </section>

      <section class="card">
        <h3 class="section-title">Member breakdown</h3>

        <!--
          The formula was previously only in "title" tooltips on the headers — invisible to
          keyboard and touch users, on the most information-dense table in the product.
        -->
        <p class="formula muted small">
          <strong>Net</strong> = gross − leave − training − ceremonies − holidays − reserved.
          <strong>Effective</strong> = net × focus factor. <strong>SP</strong> = effective ÷
          {{ hoursPerSP }}h. Every figure below is calculated by the server, so this table always agrees with
          the exported CSV.
        </p>

        <div class="table-scroll" *ngIf="members.length > 0">
          <table class="breakdown">
            <caption class="visually-hidden">
              Capacity per member for
              {{
                capacity.sprintName
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">Member</th>
                <th scope="col" class="col-numeric">Leave</th>
                <th scope="col" class="col-numeric">Training</th>
                <th scope="col" class="col-numeric">Ceremonies</th>
                <th scope="col" class="col-numeric">Holidays</th>
                <th scope="col" class="col-numeric">Reserved</th>
                <th scope="col" class="col-numeric">Net</th>
                <th scope="col" class="col-numeric">Effective</th>
                <th scope="col" class="col-numeric">SP available</th>
                <th scope="col" class="col-numeric">SP assigned</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let member of members">
                <!-- A row header, so each figure is announced with the name it belongs to. -->
                <th scope="row">{{ member.memberName }}</th>
                <td class="col-numeric">{{ member.leaveHours | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ member.trainingHours | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ member.ceremonyHours | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ member.holidayHours | number: '1.0-1' }}</td>
                <td class="col-numeric">
                  <label class="visually-hidden" [attr.for]="'reserved-' + member.memberId">
                    Reserved hours for {{ member.memberName }}
                  </label>
                  <input
                    [id]="'reserved-' + member.memberId"
                    class="reserved-input"
                    type="number"
                    min="0"
                    step="0.5"
                    [ngModel]="member.reservedHours"
                    (ngModelChange)="setReserved(member.memberId, $event)"
                  />
                </td>
                <td class="col-numeric">{{ member.netHours | number: '1.0-1' }}</td>
                <td class="col-numeric">
                  <strong>{{ member.effectiveHours | number: '1.0-1' }}</strong>
                </td>
                <td class="col-numeric">
                  <strong>{{ toStoryPoints(member.effectiveHours) | number: '1.0-1' }}</strong>
                </td>
                <td class="col-numeric">{{ assignedStoryPoints(member.memberId) | number: '1.0-1' }}</td>
              </tr>
            </tbody>

            <!-- A totals row belongs in tfoot, not disguised as data with an inline style. -->
            <tfoot>
              <tr>
                <th scope="row">Total ({{ members.length }} members)</th>
                <td class="col-numeric">{{ total('leaveHours') | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ total('trainingHours') | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ total('ceremonyHours') | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ total('holidayHours') | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ total('reservedHours') | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ capacity.totalNetHours | number: '1.0-1' }}</td>
                <td class="col-numeric">{{ capacity.totalEffectiveHours | number: '1.0-1' }}</td>
                <td class="col-numeric">
                  {{ toStoryPoints(capacity.totalEffectiveHours) | number: '1.0-1' }}
                </td>
                <!--
                  Was an emoji plus a colour and a tooltip. The word is what carries the
                  meaning now; the colour and the icon only reinforce it.
                -->
                <td class="col-numeric" [ngClass]="isOverCapacity() ? 'over-capacity' : 'within-capacity'">
                  {{ totalAssignedStoryPoints() | number: '1.0-1' }}
                  <span class="capacity-verdict">
                    <span aria-hidden="true">{{ isOverCapacity() ? '⚠️' : '✅' }}</span>
                    {{ isOverCapacity() ? 'Over capacity' : 'Within capacity' }}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="empty-state" *ngIf="members.length === 0">
          <p class="muted">This sprint's team has no members, so there is no capacity to break down.</p>
        </div>
      </section>

      <!--
        Story 7.4. Shown here rather than on a page of its own, because this is where a
        planner already is when they are deciding what the sprint can take on — and a
        bus-factor warning on a screen nobody opens during planning is not a warning.
        Only the exposed skills are listed: a full inventory buries them.
      -->
      <section class="card" *ngIf="exposedSkills().length > 0">
        <h3 class="section-title"><app-icon name="grid" /> Skills at risk</h3>
        <p class="muted">Skills held by one person, or by nobody available this sprint.</p>
        <table>
          <caption class="visually-hidden">
            Skills with limited coverage in this sprint
          </caption>
          <thead>
            <tr>
              <th scope="col">Skill</th>
              <th scope="col">Who has it</th>
              <th scope="col" class="col-numeric">Hours available</th>
              <th scope="col">Risk</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let entry of exposedSkills()">
              <th scope="row">{{ entry.skill }}</th>
              <td>{{ entry.holders.join(', ') }}</td>
              <td class="col-numeric">{{ entry.availableHours | number: '1.0-1' }}</td>
              <td>
                <span class="role-badge">{{ riskLabel(entry.risk) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  `,
  styles: [
    `
      .capacity-page {
        display: grid;
        gap: var(--space-4);
      }

      .section-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--space-3);
        flex-wrap: wrap;
        margin-bottom: var(--space-4);
      }

      .section-title {
        margin: 0 0 var(--space-3);
        font-size: var(--text-lg);
        font-weight: var(--weight-semibold);
      }

      .section-header .section-title {
        margin: 0;
      }

      .header-actions {
        display: flex;
        gap: var(--space-2);
        flex-wrap: wrap;
      }

      .kpi-title {
        font-size: var(--text-sm);
        color: var(--muted);
        font-weight: var(--weight-medium);
      }

      .kpi-value {
        margin: var(--space-1) 0 0;
        font-size: var(--text-xl);
        font-weight: var(--weight-bold);
      }

      .kpi-sub {
        margin: var(--space-1) 0 0;
        font-size: var(--text-xs);
        color: var(--text-subtle);
      }

      .formula {
        background: var(--surface-sunken);
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        padding: var(--space-3);
        margin: 0 0 var(--space-4);
      }

      /* Eleven columns will never fit a phone; scrolling beats breaking the page. */
      .table-scroll {
        overflow-x: auto;
      }

      .breakdown {
        min-width: 880px;
      }

      .breakdown th[scope='row'] {
        text-align: left;
        font-weight: var(--weight-semibold);
        white-space: nowrap;
      }

      .col-numeric {
        text-align: right;
      }

      .reserved-input {
        width: 76px;
        text-align: right;
      }

      .breakdown tfoot tr {
        background: var(--surface-sunken);
        font-weight: var(--weight-bold);
        border-top: 2px solid var(--primary);
      }

      .capacity-verdict {
        display: block;
        font-size: var(--text-xs);
        font-weight: var(--weight-medium);
        white-space: nowrap;
      }

      .empty-state {
        text-align: center;
        padding: var(--space-6) var(--space-4);
      }

      .empty-icon {
        font-size: var(--text-2xl);
        margin: 0 0 var(--space-2);
      }
    `
  ]
})
export class TeamCapacityComponent {
  @Input() selectedSprintId: number | null = null;
  @Input() capacity: SprintCapacity | null = null;
  @Input() hoursPerSP = 8;

  /** Stories loaded from the API for the selected sprint. */
  @Input() stories: Story[] = [];

  @Output() refresh = new EventEmitter<void>();
  @Output() export = new EventEmitter<void>();
  @Output() reservedChanged = new EventEmitter<{ memberId: number; hours: number }>();

  /** Only the skills worth acting on; a full inventory buries them. */
  @Input() skillCoverage: SkillCoverage[] = [];

  exposedSkills(): SkillCoverage[] {
    return this.skillCoverage.filter((entry) => entry.risk !== 'COVERED');
  }

  riskLabel(risk: SkillRisk): string {
    return risk === 'UNCOVERED' ? 'Nobody available' : 'One person only';
  }

  get members(): MemberCapacity[] {
    return this.capacity?.memberCapacities ?? [];
  }

  /**
   * Reserved hours are edited here but owned by the server.
   *
   * The shell saves the change and refetches the capacity, so the figure that comes back
   * is the one the formula actually used — rather than a local number this page believed.
   */
  setReserved(memberId: number, value: number): void {
    if (!this.selectedSprintId) {
      return;
    }
    this.reservedChanged.emit({ memberId, hours: Number(value) || 0 });
  }

  assignedStoryPoints(memberId: number): number {
    const total = this.stories
      .filter((story) => story.memberId === memberId)
      .reduce((sum, story) => sum + (story.storyPoints || 0), 0);
    return Math.round(total * 2) / 2;
  }

  totalAssignedStoryPoints(): number {
    const total = this.members.reduce((sum, member) => sum + this.assignedStoryPoints(member.memberId), 0);
    return Math.round(total * 2) / 2;
  }

  /** Over-commitment is assigned work exceeding what the team can actually deliver. */
  isOverCapacity(): boolean {
    return this.totalAssignedStoryPoints() > this.toStoryPoints(this.capacity?.totalEffectiveHours ?? 0);
  }

  /**
   * Column totals.
   *
   * Net and effective come straight off the sprint total rather than being re-added here,
   * because the server rounds per member and its total is the authoritative one.
   */
  total(
    field: keyof Pick<
      MemberCapacity,
      'leaveHours' | 'trainingHours' | 'ceremonyHours' | 'holidayHours' | 'reservedHours' | 'grossHours'
    >
  ): number {
    return this.members.reduce((sum, member) => sum + (member[field] || 0), 0);
  }

  /**
   * Hours to story points.
   *
   * The only arithmetic left in this component, and it is presentation: story points are a
   * display unit, not part of the capacity model the server owns.
   */
  toStoryPoints(hours: number): number {
    return Math.round((hours / this.hoursPerSP) * 2) / 2;
  }
}
