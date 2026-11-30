import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { finalize } from 'rxjs';
import { CapacityApiService } from '../capacity-api.service';
import { JiraConnectionResponse, JiraIssueResponse } from '../models';
import { ApiError } from '../core/error.interceptor';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-help',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `<section class="card">
    <h2><app-icon name="search" /> Help & Documentation</h2>
    <div class="grid-2">
      <div>
        <h3>🚀 Quick Start</h3>
        <ol>
          <li>Create a Team from <strong>Planning → Teams</strong></li>
          <li>Add Members with allocation %</li>
          <li>Define a Sprint</li>
          <li>Add ceremonies and log activities</li>
          <li>View capacity in <strong>Capacity Analysis</strong></li>
        </ol>
      </div>
      <div>
        <h3>📐 Capacity Formula</h3>
        <p><strong>Gross</strong> = Working Days × Hours/Day × Allocation %</p>
        <p><strong>Net</strong> = Gross - Leave - Training - Ceremonies</p>
        <p><strong>Effective</strong> = Net × Focus Factor (85%)</p>
      </div>
    </div>

    <hr />
    <h3>Jira Integration</h3>
    <p class="muted">Use these buttons to validate Jira connectivity from inside the app.</p>

    <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 12px;">
      <button class="btn" (click)="testJira()" [disabled]="loading">Test Jira Connection</button>
      <button class="btn btn-secondary" (click)="loadIssue()" [disabled]="loading">Load Issue AGT-4</button>
    </div>

    <p *ngIf="loading" class="muted">Checking Jira...</p>
    <p *ngIf="error" style="color: #d93025;">{{ error }}</p>

    <div *ngIf="jiraConnection" class="card" style="padding: 10px; margin-top: 8px;">
      <div><strong>Status:</strong> {{ jiraConnection.message }}</div>
      <div><strong>User:</strong> {{ jiraConnection.displayName || '-' }}</div>
      <div><strong>Account:</strong> {{ jiraConnection.account || '-' }}</div>
    </div>

    <div *ngIf="jiraIssue" class="card" style="padding: 10px; margin-top: 8px;">
      <div><strong>Key:</strong> {{ jiraIssue.key }}</div>
      <div><strong>Summary:</strong> {{ jiraIssue.summary }}</div>
      <div><strong>Status:</strong> {{ jiraIssue.status }}</div>
      <div><strong>Assignee:</strong> {{ jiraIssue.assignee || 'Unassigned' }}</div>
    </div>
  </section>`
})
export class HelpComponent {
  loading = false;
  error = '';
  jiraConnection: JiraConnectionResponse | null = null;
  jiraIssue: JiraIssueResponse | null = null;

  constructor(private api: CapacityApiService) {}

  testJira(): void {
    this.loading = true;
    this.error = '';
    this.api
      .testJiraConnection()
      .pipe(
        finalize(() => {
          this.loading = false;
        })
      )
      .subscribe({
        next: (result) => {
          this.jiraConnection = result;
        },
        error: (err: ApiError) => {
          this.error = err?.message || 'Unable to connect to Jira. Check backend Jira credentials.';
        }
      });
  }

  loadIssue(): void {
    this.loading = true;
    this.error = '';
    this.api
      .getJiraIssue('AGT-4')
      .pipe(
        finalize(() => {
          this.loading = false;
        })
      )
      .subscribe({
        next: (issue) => {
          this.jiraIssue = issue;
        },
        error: (err: ApiError) => {
          this.error = err?.message || 'Unable to load Jira issue AGT-4.';
        }
      });
  }
}
