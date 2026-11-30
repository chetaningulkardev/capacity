import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CapacityApiService } from '../capacity-api.service';
import { ConfirmService } from '../core/confirm.service';
import { SkeletonComponent } from '../shared/skeleton.component';
import { IconButtonComponent } from '../shared/icon-button.component';
import { ApiError } from '../core/error.interceptor';
import { Risk, RiskLevel, Sprint } from '../models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-risks',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, SkeletonComponent, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedTeamId">
      <div class="empty-state">
        <p class="muted">Step 1 of 2: Select a team from the dropdown above.</p>
      </div>
    </section>
    <section class="card" *ngIf="selectedTeamId && !selectedSprint">
      <div class="empty-state">
        <p class="muted">Step 2 of 2: Select a sprint from the dropdown above to manage risks.</p>
        <button (click)="navigate.emit('sprints')" class="secondary">Go to Sprints</button>
      </div>
    </section>
    <section class="card" *ngIf="selectedSprint">
      <h2><app-icon name="warning" /> Risk Register — {{ selectedSprint.name }}</h2>
      <p class="muted">Track and mitigate sprint risks. Saved to the server and shared with your team.</p>

      <p class="error-text" *ngIf="errorMessage" role="alert">{{ errorMessage }}</p>

      <div class="field-row">
        <label class="grow"
          >Risk description
          <input [(ngModel)]="newRiskDesc" name="newRiskDesc" placeholder="Key dev on vacation week 2" />
        </label>
        <label
          >Impact
          <select [(ngModel)]="newRiskImpact" name="newRiskImpact">
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </select>
        </label>
        <label
          >Probability
          <select [(ngModel)]="newRiskProb" name="newRiskProb">
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </select>
        </label>
        <button (click)="addRisk()" [disabled]="saving">+ Add Risk</button>
      </div>

      <table *ngIf="!loading && risks.length > 0">
        <thead>
          <tr>
            <th scope="col">Risk</th>
            <th scope="col">Impact</th>
            <th scope="col">Probability</th>
            <th scope="col">Score</th>
            <th scope="col">Mitigation</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let r of risks; trackBy: trackById">
            <td>{{ r.description }}</td>
            <td>
              <span class="status-badge" [ngClass]="'risk-' + r.impact.toLowerCase()">{{
                r.impact | lowercase
              }}</span>
            </td>
            <td>{{ r.probability | lowercase }}</td>
            <td>
              <strong [ngClass]="'risk-score-' + r.level.toLowerCase()">{{ r.score }}</strong>
            </td>
            <td>
              <input
                [(ngModel)]="r.mitigation"
                [name]="'mitigation-' + r.id"
                (blur)="saveMitigation(r)"
                placeholder="Mitigation plan..."
              />
            </td>
            <td>
              <app-icon-button
                icon="trash"
                variant="danger"
                [label]="'Delete risk: ' + r.description"
                tooltip="Delete"
                (action)="deleteRisk(r.id)"
              />
            </td>
          </tr>
        </tbody>
      </table>

      <app-skeleton *ngIf="loading" [rows]="3" message="Loading the risk register." />

      <div class="empty-state" *ngIf="!loading && risks.length === 0">
        <p class="muted">No risks logged. Identify risks early!</p>
      </div>
    </section>
  `
})
export class RisksComponent implements OnChanges {
  @Input() selectedTeamId: number | null = null;
  @Input() selectedSprint: Sprint | null = null;
  @Output() navigate = new EventEmitter<string>();
  @Output() riskAdded = new EventEmitter<string>();

  private readonly api = inject(CapacityApiService);
  private readonly confirm = inject(ConfirmService);

  risks: Risk[] = [];
  loading = false;
  saving = false;
  errorMessage = '';

  newRiskDesc = '';
  newRiskImpact: RiskLevel = 'MEDIUM';
  newRiskProb: RiskLevel = 'MEDIUM';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedSprint']) {
      this.load();
    }
  }

  trackById(_index: number, risk: Risk): number {
    return risk.id;
  }

  private load(): void {
    if (!this.selectedSprint) {
      this.risks = [];
      return;
    }
    this.loading = true;
    this.errorMessage = '';
    this.api.listRisks(this.selectedSprint.id).subscribe({
      next: (risks) => {
        this.risks = risks;
        this.loading = false;
      },
      error: (err: ApiError) => {
        this.risks = [];
        this.loading = false;
        this.errorMessage = err.message;
      }
    });
  }

  addRisk(): void {
    if (!this.selectedSprint || !this.newRiskDesc.trim()) {
      this.errorMessage = 'Risk description is required.';
      return;
    }
    this.saving = true;
    this.errorMessage = '';
    this.api
      .addRisk(this.selectedSprint.id, {
        description: this.newRiskDesc.trim(),
        impact: this.newRiskImpact,
        probability: this.newRiskProb,
        mitigation: ''
      })
      .subscribe({
        next: (risk) => {
          this.risks = [...this.risks, risk];
          this.riskAdded.emit(risk.description);
          this.newRiskDesc = '';
          this.saving = false;
        },
        error: (err: ApiError) => {
          this.saving = false;
          this.errorMessage = err.message;
        }
      });
  }

  saveMitigation(risk: Risk): void {
    this.api
      .updateRisk(risk.id, {
        description: risk.description,
        impact: risk.impact,
        probability: risk.probability,
        mitigation: risk.mitigation
      })
      .subscribe({
        next: (updated) => {
          this.risks = this.risks.map((r) => (r.id === updated.id ? updated : r));
        },
        error: (err: ApiError) => {
          this.errorMessage = err.message;
        }
      });
  }

  deleteRisk(id: number): void {
    const risk = this.risks.find((candidate) => candidate.id === id);
    this.confirm
      .ask({
        title: 'Delete this risk?',
        message: `“${risk?.description ?? 'This risk'}” will be removed from the register.`,
        confirmLabel: 'Delete risk'
      })
      .subscribe(() => this.deleteRiskConfirmed(id));
  }

  private deleteRiskConfirmed(id: number): void {
    this.api.deleteRisk(id).subscribe({
      next: () => {
        this.risks = this.risks.filter((r) => r.id !== id);
      },
      error: (err: ApiError) => {
        this.errorMessage = err.message;
      }
    });
  }
}
