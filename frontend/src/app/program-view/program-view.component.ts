import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Team } from '../models';
import { IconComponent } from '../shared/icon.component';

export interface ProgramTeamRow {
  id: number;
  name: string;
  memberCount: number;
  sprintCount: number;
  effective: number;
}

/** The cross-team rollup this page renders. */
export interface ProgramData {
  totalMembers: number;
  totalEffective: number;
  teams: ProgramTeamRow[];
}

@Component({
  selector: 'app-program-view',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="card">
      <h2><app-icon name="globe" /> Program / PI View</h2>
      <p class="muted">Cross-team capacity rollup for Program Increment planning.</p>
      <div class="kpi-grid">
        <div class="kpi">
          <p class="kpi-title">Total Teams</p>
          <p class="kpi-value">{{ teams.length }}</p>
        </div>
        <div class="kpi">
          <p class="kpi-title">Active Sprints</p>
          <p class="kpi-value">{{ programActiveSprintCount() }}</p>
        </div>
        <div class="kpi">
          <p class="kpi-title">Total Members</p>
          <p class="kpi-value">{{ programData.totalMembers }}</p>
        </div>
        <div class="kpi">
          <p class="kpi-title">Program Capacity</p>
          <p class="kpi-value">{{ programData.totalEffective | number: '1.0-0' }}h</p>
        </div>
      </div>
      <button (click)="loadData.emit()" class="secondary">
        <app-icon name="refresh" /> Refresh Program Data
      </button>
      <h3 style="margin-top: 20px;">Team Breakdown</h3>
      <table *ngIf="programData.teams.length > 0">
        <thead>
          <tr>
            <th scope="col">Team</th>
            <th scope="col">Members</th>
            <th scope="col">Sprints</th>
            <th scope="col">Total Effective</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let row of programData.teams">
            <td>
              <strong>{{ row.name }}</strong>
            </td>
            <td>{{ row.memberCount }}</td>
            <td>{{ row.sprintCount }}</td>
            <td>{{ row.effective | number: '1.0-0' }}h</td>
            <td><button (click)="selectTeam.emit(row.id)" class="small">Open</button></td>
          </tr>
        </tbody>
      </table>
      <p class="muted" *ngIf="programData.teams.length === 0">Click "Refresh Program Data" to load.</p>
    </section>
  `
})
export class ProgramViewComponent {
  @Input() teams: Team[] = [];
  @Input() programData: ProgramData = { totalMembers: 0, totalEffective: 0, teams: [] };

  @Output() loadData = new EventEmitter<void>();
  @Output() selectTeam = new EventEmitter<number>();

  programActiveSprintCount(): number {
    return this.programData.teams.reduce((sum, t) => sum + (t.sprintCount > 0 ? 1 : 0), 0);
  }
}
