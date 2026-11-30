import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Sprint, SprintCommitment } from '../models';
import { escapeCsv } from '../core/csv.utils';
import { CapacityApiService } from '../capacity-api.service';
import { ConfirmService } from '../core/confirm.service';
import { IconButtonComponent } from '../shared/icon-button.component';
import { NotificationService } from '../core/notification.service';
import { IconComponent } from '../shared/icon.component';

/**
 * One editable row of the commitment report.
 *
 * `id` is null until the row has been saved, which is what tells the component whether to
 * POST a new row or PUT an existing one.
 */
interface CommitmentRow {
  id: number | null;
  teamName: string;
  missionStatement: string;
  capacityHours: number;
  committedSP: number;
  overspill: string;
  remarksJira: string;
  todoSupport: string;
}

@Component({
  selector: 'app-sprint-commitment',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, IconComponent],
  template: `
    <section class="card">
      <div class="section-header">
        <div>
          <h2><app-icon name="link" /> Sprint Commitment</h2>
          <p class="muted">PI Sprint commitment report — presented at BO · RTE · SM · PO call.</p>
        </div>
        <div class="toolbar-actions">
          <button (click)="exportCSV()" class="secondary" [disabled]="!rows.length">
            <app-icon name="upload" /> Export CSV
          </button>
          <button (click)="printReport()" class="secondary"><app-icon name="file-text" /> Print</button>
        </div>
      </div>

      <div class="field-row" class="stacked">
        <label class="grow">
          Sprint
          <select [ngModel]="selectedSprintId" (ngModelChange)="selectSprint($event)">
            <option [ngValue]="null">Select a sprint…</option>
            <option *ngFor="let sprint of sprints" [ngValue]="sprint.id">{{ sprint.name }}</option>
          </select>
        </label>
        <button (click)="addRow()" [disabled]="!selectedSprintId" class="align-end">+ Add Team Row</button>
      </div>

      <div class="legend">
        <span class="legend-key">
          <span class="legend-dot legend-warning"></span>
          overcommitted due to overspill
        </span>
        <span class="legend-key">
          <span class="legend-dot legend-ok"></span>
          capacity commitment ok
        </span>
      </div>

      <div *ngIf="selectedSprintId && rows.length > 0" class="table-scroll">
        <table class="commitment-table">
          <thead>
            <tr>
              <th scope="col" class="head-cell">Team</th>
              <th scope="col" class="head-cell">Mission Statement</th>
              <th scope="col" class="head-cell">Capacity in Hrs</th>
              <th scope="col" class="head-cell">Capacity in SP (Auto, 8h=1SP)</th>
              <th scope="col" class="head-cell">Committed SP (incl. overspill)</th>
              <th scope="col" class="head-cell">Status</th>
              <th scope="col" class="head-cell">Overspill</th>
              <th scope="col" class="head-cell">Remarks status Jira</th>
              <th scope="col" class="head-cell">To do / Support required</th>
              <th scope="col" class="head-cell"></th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let row of rows; let i = index" [class.row-editing]="editingIdx === i">
              <td class="cell">
                <input *ngIf="editingIdx === i" [(ngModel)]="row.teamName" class="cell-field" />
                <strong *ngIf="editingIdx !== i">{{ row.teamName }}</strong>
              </td>
              <td class="cell">
                <textarea
                  *ngIf="editingIdx === i"
                  [(ngModel)]="row.missionStatement"
                  rows="3"
                  class="cell-textarea"
                ></textarea>
                <span *ngIf="editingIdx !== i" class="prewrap">{{ row.missionStatement }}</span>
              </td>
              <td class="cell cell-center">
                <input
                  *ngIf="editingIdx === i"
                  type="number"
                  min="0"
                  step="0.5"
                  [(ngModel)]="row.capacityHours"
                  class="cell-number"
                />
                <span *ngIf="editingIdx !== i">{{ row.capacityHours }}</span>
              </td>
              <td class="cell cell-center">
                <span>{{ capacitySP(row) }}</span>
              </td>
              <td class="cell cell-center">
                <input
                  *ngIf="editingIdx === i"
                  type="number"
                  min="0"
                  [(ngModel)]="row.committedSP"
                  class="cell-number"
                />
                <span *ngIf="editingIdx !== i">{{ row.committedSP }}</span>
              </td>
              <td class="cell cell-center">
                <span
                  [title]="rowStatus(row) === 'ok' ? 'ok' : 'overcommitted'"
                  class="status-dot"
                  [style.background]="rowStatus(row) === 'ok' ? '#22c55e' : '#f59e0b'"
                  [style.border]="rowStatus(row) === 'ok' ? '2px solid #16a34a' : '2px solid #d97706'"
                >
                </span>
              </td>
              <td class="cell">
                <input
                  *ngIf="editingIdx === i"
                  [(ngModel)]="row.overspill"
                  placeholder="e.g. 1 Spillover(4 SP)"
                  class="cell-field"
                />
                <span *ngIf="editingIdx !== i">{{ row.overspill || '0' }}</span>
              </td>
              <td class="cell">
                <select *ngIf="editingIdx === i" [(ngModel)]="row.remarksJira" class="full-width">
                  <option value="READY">READY</option>
                  <option value="NOT READY">NOT READY</option>
                  <option value="IN PROGRESS">IN PROGRESS</option>
                  <option value="">—</option>
                </select>
                <span *ngIf="editingIdx !== i">
                  <span
                    *ngIf="row.remarksJira"
                    [style.background]="
                      row.remarksJira === 'READY'
                        ? '#166534'
                        : row.remarksJira === 'NOT READY'
                          ? '#991b1b'
                          : '#92400e'
                    "
                    class="confidence-tag"
                  >
                    {{ row.remarksJira }}
                  </span>
                  <span *ngIf="!row.remarksJira">—</span>
                </span>
              </td>
              <td class="cell">
                <textarea
                  *ngIf="editingIdx === i"
                  [(ngModel)]="row.todoSupport"
                  rows="2"
                  class="cell-textarea"
                ></textarea>
                <span *ngIf="editingIdx !== i" class="prewrap">{{ row.todoSupport }}</span>
              </td>
              <td class="cell cell-center cell-nowrap">
                <ng-container *ngIf="editingIdx !== i">
                  <app-icon-button
                    icon="edit"
                    [label]="'Edit the row for ' + (row.teamName || 'this team')"
                    tooltip="Edit"
                    (action)="editingIdx = i"
                  />
                  <app-icon-button
                    icon="trash"
                    variant="danger"
                    [label]="'Delete the row for ' + (row.teamName || 'this team')"
                    tooltip="Delete"
                    (action)="deleteRow(i)"
                  />
                </ng-container>
                <ng-container *ngIf="editingIdx === i">
                  <button (click)="saveRow(i)" class="small"><app-icon name="save" /> Save</button>
                </ng-container>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="totals-row">
              <td colspan="2" class="cell">TOTAL</td>
              <td class="cell cell-center">{{ totalHours() }}</td>
              <td class="cell cell-center">{{ totalCapacity() }}</td>
              <td class="cell cell-center">{{ totalSP() }}</td>
              <td colspan="5" class="cell">
                <span *ngIf="totalSP() > totalCapacity()" class="status-warning"
                  >⚠ Over capacity by {{ totalSP() - totalCapacity() }} SP</span
                >
                <span *ngIf="totalSP() <= totalCapacity() && totalCapacity() > 0" class="status-ok"
                  >✓ Within capacity ({{ totalCapacity() - totalSP() }} SP headroom)</span
                >
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div class="kpi-grid" *ngIf="rows.length > 0" class="stacked">
        <div class="kpi">
          <p class="kpi-title">🏷️ Teams</p>
          <p class="kpi-value">{{ rows.length }}</p>
        </div>
        <div class="kpi">
          <p class="kpi-title">⏱️ Total Capacity Hrs</p>
          <p class="kpi-value">{{ totalHours() }}</p>
        </div>
        <div class="kpi">
          <p class="kpi-title">📦 Total Capacity SP</p>
          <p class="kpi-value">{{ totalCapacity() }}</p>
        </div>
        <div class="kpi">
          <p class="kpi-title">🎯 Total Committed SP</p>
          <p class="kpi-value">{{ totalSP() }}</p>
        </div>
        <div class="kpi" [style.background]="readyCount() === rows.length ? '#f0fdf4' : '#fefce8'">
          <p class="kpi-title">✅ READY Teams</p>
          <p class="kpi-value">{{ readyCount() }} / {{ rows.length }}</p>
        </div>
      </div>

      <div class="empty-state" *ngIf="!selectedSprintId">
        <p class="empty-icon" aria-hidden="true">🤝</p>
        <p class="muted">Select a sprint above to start the commitment table.</p>
        <p class="muted small">
          The report belongs to the sprint, so everyone at the call reads the same rows.
        </p>
      </div>
      <div class="empty-state" *ngIf="selectedSprintId && rows.length === 0">
        <p class="muted">
          No team rows yet for <strong>{{ sprintName() }}</strong
          >.
        </p>
        <button (click)="addRow()">+ Add First Team Row</button>
      </div>
    </section>
  `,
  styles: [
    `
      /* Rebuilt from the token layer: 55 inline styles could not follow the theme at all,
         so every one of them was a dark-mode defect in waiting. */
      .section-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--space-3);
      }

      .toolbar-actions {
        display: flex;
        gap: var(--space-2);
        flex-wrap: wrap;
      }

      .grow {
        flex: 2;
      }

      .align-end {
        align-self: flex-end;
      }

      .legend {
        display: flex;
        gap: var(--space-5);
        align-items: center;
        margin: var(--space-3) 0;
        font-size: var(--text-sm);
        flex-wrap: wrap;
      }

      .legend-key {
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }

      .legend-dot {
        display: inline-block;
        width: 14px;
        height: 14px;
        border-radius: var(--radius-full);
      }

      .legend-warning {
        background: var(--warning-accent);
        border: 2px solid var(--warning-fg);
      }

      .legend-ok {
        background: var(--success-accent);
        border: 2px solid var(--success-fg);
      }

      .status-dot {
        display: inline-block;
        width: 16px;
        height: 16px;
        border-radius: var(--radius-full);
      }

      .status-warning {
        color: var(--warning-fg);
        font-size: var(--text-sm);
      }

      .status-ok {
        color: var(--success-fg);
        font-size: var(--text-sm);
      }

      .table-scroll {
        overflow-x: auto;
        margin-top: var(--space-2);
      }

      .commitment-table {
        min-width: 900px;
        border-collapse: collapse;
        width: 100%;
        font-size: var(--text-sm);
      }

      .head-cell {
        padding: var(--space-2);
        border: 1px solid var(--border);
        background: var(--surface-sunken);
        text-align: left;
      }

      .cell {
        padding: var(--space-2);
        border: 1px solid var(--border);
        vertical-align: top;
      }

      .cell-center {
        text-align: center;
      }

      .cell-nowrap {
        white-space: nowrap;
      }

      .cell-field,
      .cell-textarea {
        width: 100%;
        box-sizing: border-box;
      }

      .cell-textarea {
        resize: vertical;
        font-size: inherit;
      }

      .cell-number {
        width: 70px;
        text-align: center;
      }

      .prewrap {
        white-space: pre-wrap;
      }

      .stacked {
        margin-top: var(--space-4);
      }

      .full-width {
        width: 100%;
      }

      .row-editing {
        background: var(--warning-bg);
      }

      .totals-row {
        background: var(--surface-sunken);
        font-weight: var(--weight-bold);
        border-top: 2px solid var(--border-strong);
      }

      .confidence-tag {
        color: #ffffff;
        padding: 2px var(--space-2);
        border-radius: var(--radius-sm);
        font-size: var(--text-xs);
        font-weight: var(--weight-bold);
      }

      .empty-icon {
        font-size: var(--text-2xl);
        margin: 0 0 var(--space-2);
      }
    `
  ]
})
export class SprintCommitmentComponent implements OnChanges {
  private readonly api = inject(CapacityApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  @Input() sprints: Sprint[] = [];
  /** Pre-selects the sprint the rest of the application is already looking at. */
  @Input() selectedSprint: Sprint | null = null;
  @Output() rowSaved = new EventEmitter<string>();

  selectedSprintId: number | null = null;
  rows: CommitmentRow[] = [];
  editingIdx: number | null = null;
  readonly hoursPerSP = 8;

  ngOnChanges(changes: SimpleChanges): void {
    if (
      changes['selectedSprint'] &&
      this.selectedSprint &&
      this.selectedSprintId !== this.selectedSprint.id
    ) {
      this.selectSprint(this.selectedSprint.id);
    }
  }

  selectSprint(sprintId: number | null): void {
    this.selectedSprintId = sprintId;
    this.editingIdx = null;
    this.rows = [];
    if (sprintId === null) {
      return;
    }
    this.api.listCommitments(sprintId).subscribe({
      next: (rows) => (this.rows = rows.map(SprintCommitmentComponent.toRow)),
      error: () => this.notifications.error('Could not load the commitment report')
    });
  }

  sprintName(): string {
    return this.sprints.find((sprint) => sprint.id === this.selectedSprintId)?.name ?? '';
  }

  addRow(): void {
    if (!this.selectedSprintId) {
      return;
    }
    this.rows.push({
      id: null,
      teamName: '',
      missionStatement: '',
      capacityHours: 0,
      committedSP: 0,
      overspill: '',
      remarksJira: 'READY',
      todoSupport: ''
    });
    this.editingIdx = this.rows.length - 1;
  }

  deleteRow(index: number): void {
    const row = this.rows[index];
    if (this.editingIdx === index) {
      this.editingIdx = null;
    }
    // A row that was never saved only exists here, so removing it costs nothing and
    // asking would be noise.
    if (row.id === null) {
      this.rows.splice(index, 1);
      return;
    }
    this.confirm
      .ask({
        title: 'Delete this commitment row?',
        message: `The row for ${row.teamName || 'this team'} will be removed from the report.`,
        confirmLabel: 'Delete row'
      })
      .subscribe(() =>
        this.api.deleteCommitment(row.id!).subscribe({ next: () => this.rows.splice(index, 1) })
      );
  }

  saveRow(index: number): void {
    const row = this.rows[index];
    if (!this.selectedSprintId || !row.teamName.trim()) {
      this.notifications.error('A team name is required');
      return;
    }
    const payload = {
      teamName: row.teamName.trim(),
      scope: row.missionStatement,
      committedPoints: row.committedSP || 0,
      confidence: 'MEDIUM' as const,
      remarksJira: row.remarksJira,
      capacityHours: row.capacityHours || 0,
      overspill: row.overspill,
      todoSupport: row.todoSupport,
      position: index
    };
    const saved$ =
      row.id === null
        ? this.api.addCommitment(this.selectedSprintId, payload)
        : this.api.updateCommitment(row.id, payload);

    saved$.subscribe({
      next: (saved) => {
        this.rows[index] = SprintCommitmentComponent.toRow(saved);
        this.editingIdx = null;
        this.rowSaved.emit(`${this.sprintName()} – ${saved.teamName}`);
      }
    });
  }

  capacitySP(row: CommitmentRow): number {
    return Math.round(((row.capacityHours || 0) / this.hoursPerSP) * 2) / 2;
  }

  rowStatus(row: CommitmentRow): string {
    return row.overspill && row.overspill.trim() !== '' && row.overspill.trim() !== '0'
      ? 'overcommitted'
      : 'ok';
  }

  totalHours(): number {
    return Math.round(this.rows.reduce((sum, r) => sum + (r.capacityHours || 0), 0) * 2) / 2;
  }

  totalCapacity(): number {
    return Math.round(this.rows.reduce((sum, r) => sum + this.capacitySP(r), 0) * 2) / 2;
  }

  totalSP(): number {
    return this.rows.reduce((sum, r) => sum + (r.committedSP || 0), 0);
  }

  readyCount(): number {
    return this.rows.filter((r) => r.remarksJira === 'READY').length;
  }

  exportCSV(): void {
    if (!this.rows.length) {
      return;
    }
    const header = [
      'Team',
      'Mission Statement',
      'Capacity Hours',
      'Capacity SP',
      'Committed SP',
      'Status',
      'Overspill',
      'Remarks Jira',
      'To do / Support required'
    ];
    const rows = [header.join(',')];
    this.rows.forEach((r) => {
      rows.push(
        [
          escapeCsv(r.teamName),
          escapeCsv(r.missionStatement),
          String(r.capacityHours || 0),
          String(this.capacitySP(r)),
          String(r.committedSP),
          this.rowStatus(r) === 'ok' ? 'Capacity OK' : 'Overcommitted',
          escapeCsv(r.overspill),
          escapeCsv(r.remarksJira),
          escapeCsv(r.todoSupport)
        ].join(',')
      );
    });
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sprint-commitment-${this.sprintName().replace(/\s+/g, '-') || 'report'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  printReport(): void {
    window.print();
  }

  private static toRow(commitment: SprintCommitment): CommitmentRow {
    return {
      id: commitment.id,
      teamName: commitment.teamName,
      missionStatement: commitment.scope ?? '',
      capacityHours: commitment.capacityHours,
      committedSP: commitment.committedPoints,
      overspill: commitment.overspill ?? '',
      remarksJira: commitment.remarksJira ?? '',
      todoSupport: commitment.todoSupport ?? ''
    };
  }
}
