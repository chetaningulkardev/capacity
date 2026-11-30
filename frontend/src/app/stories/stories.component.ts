import { CommonModule } from '@angular/common';
import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  inject
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CommitmentHealth,
  JiraImportResult,
  JiraIssueResponse,
  Member,
  Sprint,
  Story,
  StoryPayload,
  StoryStatus,
  StorySummary,
  StoryType
} from '../models';
import { CapacityApiService } from '../capacity-api.service';
import { ConfirmService } from '../core/confirm.service';
import { NotificationService } from '../core/notification.service';
import { ApiError } from '../core/error.interceptor';
import { escapeCsv } from '../core/csv.utils';
import { IconButtonComponent } from '../shared/icon-button.component';
import { StarRatingComponent } from '../shared/star-rating.component';
import { IconComponent } from '../shared/icon.component';

/** One member's slice of the sprint backlog, as the grouped view renders it. */
interface MemberStoryGroup {
  memberId: number | null;
  memberName: string;
  stories: Story[];
  totalSP: number;
  avgComplexity: number;
}

@Component({
  selector: 'app-stories',
  standalone: true,
  imports: [CommonModule, FormsModule, StarRatingComponent, IconButtonComponent, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedTeamId">
      <div class="empty-state"><p class="muted">Step 1 of 2: Select a team above.</p></div>
    </section>
    <section class="card" *ngIf="selectedTeamId && !selectedSprint">
      <div class="empty-state">
        <p class="muted">Step 2 of 2: Select a sprint to manage stories.</p>
        <button (click)="navigate.emit('sprints')" class="secondary">Go to Sprints</button>
      </div>
    </section>

    <div *ngIf="selectedSprint">
      <!--
        Importing from Jira is what removes the double data entry this tool exists to
        avoid: the connector could previously only prove it was reachable, so the backlog
        was still retyped by hand.
      -->
      <!--
        The two figures behind this both already existed and were both already derived;
        nothing put them side by side, so a team could commit to twice its capacity and
        only find out at review.
      -->
      <section
        class="card"
        *ngIf="health && health.level !== 'UNKNOWN'"
        [style.borderLeft]="'4px solid ' + healthColour()"
      >
        <h2>{{ healthIcon() }} Commitment check</h2>
        <p>{{ health.message }}</p>
        <p class="muted small">
          {{ health.committedPoints | number: '1.0-1' }} of
          {{ health.capacityPoints | number: '1.0-1' }} points of capacity ·
          {{ health.utilisationPercent | number: '1.0-0' }}% utilised
        </p>
      </section>

      <section class="card">
        <h2><app-icon name="link" /> Import from Jira</h2>
        <p class="muted">
          Pull issues into this sprint as stories. Issues already imported are skipped, so running an import
          twice is safe.
        </p>
        <div class="field-row">
          <label class="grow"
            >JQL (optional)<input
              [(ngModel)]="jiraJql"
              placeholder="Leave blank for the configured project's open issues"
              (keyup.enter)="browseJira()"
          /></label>
          <button (click)="browseJira()" class="secondary" [disabled]="jiraLoading">
            <app-icon name="search" /> Browse issues
          </button>
        </div>

        <div *ngIf="jiraIssues.length > 0">
          <div class="field-row">
            <label>Points each<input type="number" min="0.5" step="0.5" [(ngModel)]="jiraPoints" /></label>
            <label>Complexity<input type="number" min="1" max="5" [(ngModel)]="jiraComplexity" /></label>
            <button
              (click)="importSelectedJiraIssues()"
              [disabled]="selectedJiraKeys.size === 0 || jiraLoading"
            >
              <app-icon name="download" /> Import {{ selectedJiraKeys.size }} selected
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <input type="checkbox" [checked]="allJiraSelected()" (change)="toggleAllJira()" />
                </th>
                <th scope="col">Key</th>
                <th scope="col">Summary</th>
                <th scope="col">Status</th>
                <th scope="col">Assignee</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let issue of jiraIssues">
                <td>
                  <input
                    type="checkbox"
                    [checked]="selectedJiraKeys.has(issue.key)"
                    (change)="toggleJiraIssue(issue.key)"
                  />
                </td>
                <td>
                  <strong>{{ issue.key }}</strong>
                </td>
                <td>{{ issue.summary }}</td>
                <td>
                  <span class="role-badge">{{ issue.status }}</span>
                </td>
                <td class="small">{{ issue.assignee || 'Unassigned' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="muted small" *ngIf="jiraMessage">{{ jiraMessage }}</p>

        <!-- Hidden unless the deployment named the custom field holding story points. -->
        <ng-container *ngIf="jiraWriteEnabled">
          <hr />
          <h3>Push estimates back</h3>
          <p class="muted small">
            Writes each imported story's points onto the Jira issue it came from. Stories typed in by hand are
            left alone: they have no issue to update.
          </p>
          <button (click)="exportPointsToJira()" class="secondary" [disabled]="jiraLoading">
            Push points to Jira
          </button>
        </ng-container>
      </section>

      <section class="card">
        <h2><app-icon name="file-text" /> Sprint Stories — {{ selectedSprint.name }}</h2>
        <p class="muted">Break down sprint work, assign owners, estimate points & complexity.</p>
        <div class="story-form">
          <div class="field-row">
            <label class="grow"
              >Story title<input
                [(ngModel)]="newStoryTitle"
                placeholder="As a user, I want to..."
                (keyup.enter)="addStory()"
            /></label>
            <label
              >Type
              <select [(ngModel)]="newStoryType">
                <option value="STORY">Story</option>
                <option value="BUG">Bug</option>
                <option value="SPIKE">Spike</option>
                <option value="TECH_DEBT">Tech Debt</option>
              </select>
            </label>
            <label
              >Assignee
              <select [(ngModel)]="newStoryMemberId">
                <option [ngValue]="null">— Unassigned —</option>
                <option *ngFor="let m of members" [ngValue]="m.id">{{ m.name }}</option>
              </select>
            </label>
          </div>
          <div class="field-row">
            <label
              >Story Points
              <input
                type="number"
                min="0.5"
                step="0.5"
                [(ngModel)]="newStoryPoints"
                list="story-points-suggestions"
              />
            </label>
            <div class="field-block">
              <span class="field-label" id="new-complexity-label">Complexity</span>
              <app-star-rating
                label="Complexity of the new story"
                name="new-story-complexity"
                [value]="newStoryComplexity"
                (valueChange)="newStoryComplexity = $event"
              />
            </div>
            <label
              >Status
              <select [(ngModel)]="newStoryStatus">
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="DONE">Done</option>
              </select>
            </label>
            <button (click)="addStory()" [disabled]="loading">+ Add Story</button>
          </div>
          <div class="field-row">
            <label class="grow"
              >Acceptance Criteria (optional)<input
                [(ngModel)]="newStoryAcceptance"
                placeholder="Given..., when..., then..."
            /></label>
          </div>
          <datalist id="story-points-suggestions">
            <option *ngFor="let sp of [1, 2, 3, 5, 8, 13, 21]" [value]="sp"></option>
          </datalist>
        </div>
      </section>

      <section class="card">
        <div class="story-summary-header">
          <h3><app-icon name="chart-bar" /> Sprint Summary</h3>
          <div>
            <button
              (click)="storyView = 'by-member'"
              [class.secondary]="storyView !== 'by-member'"
              class="small"
            >
              <app-icon name="user" /> By Member
            </button>
            <button (click)="storyView = 'all'" [class.secondary]="storyView !== 'all'" class="small">
              <app-icon name="clipboard" /> All Stories
            </button>
            <button (click)="syncPoints()" class="small">
              <app-icon name="refresh" /> Sync to Committed Points ({{ totalSP() }})
            </button>
            <button (click)="exportStories()" class="small secondary">
              <app-icon name="upload" /> Export
            </button>
          </div>
        </div>
        <p class="muted small">
          Totals are calculated by the server from the stories below, so they cannot drift apart.
        </p>
        <div class="kpi-grid">
          <div class="kpi">
            <p class="kpi-title">Total Stories</p>
            <p class="kpi-value">{{ stories.length }}</p>
          </div>
          <div class="kpi">
            <p class="kpi-title">Committed Points</p>
            <p class="kpi-value">{{ totalSP() }}</p>
          </div>
          <div class="kpi">
            <p class="kpi-title">Delivered Points</p>
            <p class="kpi-value">{{ deliveredSP() }}</p>
          </div>
          <div class="kpi">
            <p class="kpi-title">Avg Complexity</p>
            <p class="kpi-value">{{ avgComplexity() | number: '1.1-1' }}/5</p>
          </div>
          <div class="kpi">
            <p class="kpi-title">Done</p>
            <p class="kpi-value">{{ doneCount() }} / {{ stories.length }}</p>
          </div>
        </div>
        <div class="capacity-bar-item" style="margin-top: 14px;">
          <div class="bar-label">
            <span>Sprint Progress</span>
            <strong>{{ doneProgress() | number: '1.0-0' }}%</strong>
          </div>
          <div class="bar-track"><div class="bar-fill effective" [style.width.%]="doneProgress()"></div></div>
        </div>
      </section>

      <section class="card" *ngIf="storyView === 'by-member'">
        <h3><app-icon name="user" /> Stories Grouped by Member</h3>
        <p class="muted small" *ngIf="stories.length === 0">No stories yet. Add your first story above.</p>
        <div *ngFor="let group of storiesByMember()" class="member-group">
          <div class="member-group-header">
            <h4>{{ group.memberName }}</h4>
            <div class="member-group-stats">
              <span class="pill">{{ group.stories.length }} stories</span>
              <span class="pill">{{ group.totalSP }} pts</span>
              <span class="pill">~{{ group.avgComplexity | number: '1.1-1' }}★</span>
              <span class="pill" [ngClass]="loadClass(group)">{{ loadLabel(group) }}</span>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">Type</th>
                <th scope="col">Assignee</th>
                <th scope="col">SP</th>
                <th scope="col">Complexity</th>
                <th scope="col">Status</th>
                <th style="width:160px;">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let s of group.stories">
                <td>
                  <input *ngIf="editingStoryId === s.id" [(ngModel)]="editTitle" />
                  <input
                    *ngIf="editingStoryId === s.id"
                    [(ngModel)]="editAcceptance"
                    placeholder="Acceptance criteria"
                    style="margin-top: 6px;"
                  />
                  <span *ngIf="editingStoryId !== s.id">{{ s.title }}</span>
                  <p class="muted small" *ngIf="editingStoryId !== s.id && s.acceptance">
                    {{ s.acceptance }}
                  </p>
                </td>
                <td>
                  <select *ngIf="editingStoryId === s.id" [(ngModel)]="editType">
                    <option value="STORY">Story</option>
                    <option value="BUG">Bug</option>
                    <option value="SPIKE">Spike</option>
                    <option value="TECH_DEBT">Tech Debt</option>
                  </select>
                  <span
                    *ngIf="editingStoryId !== s.id"
                    class="story-type-badge"
                    [ngClass]="'type-' + cssToken(s.type)"
                    >{{ typeIcon(s.type) }} {{ typeLabel(s.type) }}</span
                  >
                </td>
                <td>
                  <select *ngIf="editingStoryId === s.id" [(ngModel)]="editMemberId">
                    <option [ngValue]="null">— Unassigned —</option>
                    <option *ngFor="let m of members" [ngValue]="m.id">{{ m.name }}</option>
                  </select>
                  <span *ngIf="editingStoryId !== s.id">{{ memberName(s.memberId) }}</span>
                </td>
                <td>
                  <input
                    *ngIf="editingStoryId === s.id"
                    type="number"
                    min="0.5"
                    step="0.5"
                    [(ngModel)]="editPoints"
                    list="story-points-suggestions"
                    style="width:80px;"
                  />
                  <strong *ngIf="editingStoryId !== s.id">{{ s.storyPoints }}</strong>
                </td>
                <td>
                  <app-star-rating
                    *ngIf="editingStoryId === s.id"
                    [label]="'Complexity of ' + s.title"
                    [name]="'complexity-grouped-' + s.id"
                    [value]="editComplexity"
                    (valueChange)="editComplexity = $event"
                  />
                  <app-star-rating
                    *ngIf="editingStoryId !== s.id"
                    [label]="'Complexity of ' + s.title"
                    [name]="'complexity-grouped-view-' + s.id"
                    [value]="s.complexity"
                    [readOnly]="true"
                  />
                </td>
                <td>
                  <select *ngIf="editingStoryId === s.id" [(ngModel)]="editStatus">
                    <option value="TODO">To Do</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="DONE">Done</option>
                  </select>
                  <span
                    *ngIf="editingStoryId !== s.id"
                    class="status-badge"
                    [ngClass]="'story-status-' + cssToken(s.status)"
                    >{{ statusLabel(s.status) }}</span
                  >
                </td>
                <td>
                  <ng-container *ngIf="editingStoryId !== s.id">
                    <button
                      (click)="advanceStory(s)"
                      class="small secondary"
                      [attr.aria-label]="advanceLabel(s) + ' — ' + s.title"
                    >
                      {{ advanceLabel(s) }}
                    </button>
                    <app-icon-button
                      icon="edit"
                      [label]="'Edit ' + s.title"
                      tooltip="Edit"
                      (action)="startEdit(s)"
                    />
                    <app-icon-button
                      icon="trash"
                      variant="danger"
                      [label]="'Delete ' + s.title"
                      tooltip="Delete"
                      (action)="deleteStory(s.id)"
                    />
                  </ng-container>
                  <ng-container *ngIf="editingStoryId === s.id">
                    <button (click)="saveEdit(s.id)" class="small" [attr.aria-label]="'Save ' + s.title">
                      <app-icon name="save" />
                    </button>
                    <button (click)="cancelEdit()" class="small secondary" aria-label="Cancel editing">
                      <app-icon name="close" />
                    </button>
                  </ng-container>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card" *ngIf="storyView === 'all'">
        <h3><app-icon name="clipboard" /> All Stories</h3>
        <div class="field-row">
          <label class="grow"
            >🔍 Search<input [(ngModel)]="storySearch" placeholder="Search title or assignee..."
          /></label>
          <label
            >Filter status
            <select [(ngModel)]="storyStatusFilter">
              <option value="">All</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="DONE">Done</option>
            </select>
          </label>
        </div>
        <table *ngIf="filteredStories().length > 0">
          <thead>
            <tr>
              <th scope="col">Title</th>
              <th scope="col">Type</th>
              <th scope="col">Assignee</th>
              <th scope="col">SP</th>
              <th scope="col">Complexity</th>
              <th scope="col">Status</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let s of filteredStories()">
              <td>
                <input *ngIf="editingStoryId === s.id" [(ngModel)]="editTitle" />
                <input
                  *ngIf="editingStoryId === s.id"
                  [(ngModel)]="editAcceptance"
                  placeholder="Acceptance criteria"
                  style="margin-top: 6px;"
                />
                <span *ngIf="editingStoryId !== s.id">{{ s.title }}</span>
                <p class="muted small" *ngIf="editingStoryId !== s.id && s.acceptance">{{ s.acceptance }}</p>
              </td>
              <td>
                <select *ngIf="editingStoryId === s.id" [(ngModel)]="editType">
                  <option value="STORY">Story</option>
                  <option value="BUG">Bug</option>
                  <option value="SPIKE">Spike</option>
                  <option value="TECH_DEBT">Tech Debt</option>
                </select>
                <span
                  *ngIf="editingStoryId !== s.id"
                  class="story-type-badge"
                  [ngClass]="'type-' + cssToken(s.type)"
                  >{{ typeIcon(s.type) }} {{ typeLabel(s.type) }}</span
                >
              </td>
              <td>
                <select *ngIf="editingStoryId === s.id" [(ngModel)]="editMemberId">
                  <option [ngValue]="null">— Unassigned —</option>
                  <option *ngFor="let m of members" [ngValue]="m.id">{{ m.name }}</option>
                </select>
                <span *ngIf="editingStoryId !== s.id">{{ memberName(s.memberId) }}</span>
              </td>
              <td>
                <input
                  *ngIf="editingStoryId === s.id"
                  type="number"
                  min="0.5"
                  step="0.5"
                  [(ngModel)]="editPoints"
                  list="story-points-suggestions"
                  style="width:80px;"
                />
                <strong *ngIf="editingStoryId !== s.id">{{ s.storyPoints }}</strong>
              </td>
              <td>
                <app-star-rating
                  *ngIf="editingStoryId === s.id"
                  [label]="'Complexity of ' + s.title"
                  [name]="'complexity-all-' + s.id"
                  [value]="editComplexity"
                  (valueChange)="editComplexity = $event"
                />
                <app-star-rating
                  *ngIf="editingStoryId !== s.id"
                  [label]="'Complexity of ' + s.title"
                  [name]="'complexity-all-view-' + s.id"
                  [value]="s.complexity"
                  [readOnly]="true"
                />
              </td>
              <td>
                <select *ngIf="editingStoryId === s.id" [(ngModel)]="editStatus">
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="DONE">Done</option>
                </select>
                <span
                  *ngIf="editingStoryId !== s.id"
                  class="status-badge"
                  [ngClass]="'story-status-' + cssToken(s.status)"
                  >{{ statusLabel(s.status) }}</span
                >
              </td>
              <td>
                <ng-container *ngIf="editingStoryId !== s.id">
                  <app-icon-button
                    icon="edit"
                    [label]="'Edit ' + s.title"
                    tooltip="Edit"
                    (action)="startEdit(s)"
                  />
                  <app-icon-button
                    icon="trash"
                    variant="danger"
                    [label]="'Delete ' + s.title"
                    tooltip="Delete"
                    (action)="deleteStory(s.id)"
                  />
                </ng-container>
                <ng-container *ngIf="editingStoryId === s.id">
                  <button (click)="saveEdit(s.id)" class="small" [attr.aria-label]="'Save ' + s.title">
                    <app-icon name="save" />
                  </button>
                  <button (click)="cancelEdit()" class="small secondary" aria-label="Cancel editing">
                    <app-icon name="close" />
                  </button>
                </ng-container>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="empty-state" *ngIf="filteredStories().length === 0">
          <p class="empty-icon" aria-hidden="true">🔍</p>
          <p class="muted">No story matches the current filters.</p>
          <button class="secondary" (click)="clearStoryFilters()">Clear filters</button>
        </div>
      </section>
    </div>
  `
})
export class StoriesComponent implements OnInit, OnChanges {
  @Input() selectedTeamId: number | null = null;
  @Input() selectedSprint: Sprint | null = null;
  @Input() members: Member[] = [];
  @Output() navigate = new EventEmitter<string>();
  @Output() pointsSynced = new EventEmitter<number>();

  // ----- Jira import -----
  jiraJql = '';
  jiraIssues: JiraIssueResponse[] = [];
  selectedJiraKeys = new Set<string>();
  jiraPoints = 3;
  jiraComplexity = 3;
  jiraLoading = false;
  jiraMessage = '';
  jiraWriteEnabled = false;

  /** Server-derived commitment check for the selected sprint. */
  health: CommitmentHealth | null = null;

  /** The version of the story being edited, sent back to detect a lost update. */
  private editVersion = 0;

  private readonly api = inject(CapacityApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  stories: Story[] = [];
  /** Server-derived totals; the UI never computes committed points independently. */
  summary: StorySummary | null = null;
  loading = false;

  storyView: 'by-member' | 'all' = 'by-member';
  storySearch = '';
  storyStatusFilter = '';

  /** Gives a filtered-to-nothing list a way back, rather than a dead end. */
  clearStoryFilters(): void {
    this.storySearch = '';
    this.storyStatusFilter = '';
  }

  newStoryTitle = '';
  newStoryType: StoryType = 'STORY';
  newStoryMemberId: number | null = null;
  newStoryPoints = 3;
  newStoryComplexity = 3;
  newStoryStatus: StoryStatus = 'TODO';
  newStoryAcceptance = '';
  editingStoryId: number | null = null;
  editTitle = '';
  editType: StoryType = 'STORY';
  editMemberId: number | null = null;
  editPoints = 3;
  editComplexity = 3;
  editStatus: StoryStatus = 'TODO';
  editAcceptance = '';

  ngOnInit(): void {
    // Asked once: whether this deployment may write to Jira is configuration, not state.
    this.api.getJiraCapabilities().subscribe({
      next: (capabilities) => (this.jiraWriteEnabled = capabilities.writeEnabled),
      error: () => (this.jiraWriteEnabled = false)
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedSprint']) {
      this.loadStories();
      this.loadHealth();
    }
  }

  healthColour(): string {
    switch (this.health?.level) {
      case 'OVERCOMMITTED':
        return '#dc2626';
      case 'AT_RISK':
        return '#f59e0b';
      default:
        return '#22c55e';
    }
  }

  healthIcon(): string {
    switch (this.health?.level) {
      case 'OVERCOMMITTED':
        return '🔴';
      case 'AT_RISK':
        return '⚠️';
      default:
        return '✅';
    }
  }

  private loadHealth(): void {
    this.health = null;
    if (!this.selectedSprint) {
      return;
    }
    this.api.getCommitmentHealth(this.selectedSprint.id).subscribe({
      next: (health) => (this.health = health)
    });
  }

  exportPointsToJira(): void {
    if (!this.selectedSprint) {
      return;
    }
    this.jiraLoading = true;
    this.api.exportJiraPoints(this.selectedSprint.id).subscribe({
      next: (result) => {
        this.jiraLoading = false;
        this.notifications.success(`Pushed ${result.imported.length} estimates to Jira`);
        this.jiraMessage = this.summarisePush(result);
      },
      error: (err: ApiError) => {
        this.jiraLoading = false;
        this.notifications.error(err.message);
      }
    });
  }

  /** Reports what was left alone and what failed, so a partial push is never silent. */
  private summarisePush(result: JiraImportResult): string {
    const parts = [`${result.imported.length} pushed`];
    if (result.skipped.length) {
      parts.push(`${result.skipped.length} not imported from Jira, so skipped`);
    }
    if (result.failed.length) {
      parts.push(`${result.failed.length} failed: ${result.failed.join('; ')}`);
    }
    return parts.join(' · ');
  }

  browseJira(): void {
    this.jiraLoading = true;
    this.jiraMessage = '';
    this.selectedJiraKeys.clear();
    this.api.searchJiraIssues(this.jiraJql).subscribe({
      next: (issues) => {
        this.jiraLoading = false;
        this.jiraIssues = issues;
        this.jiraMessage = issues.length === 0 ? 'No issues matched.' : '';
      },
      error: (err: ApiError) => {
        this.jiraLoading = false;
        this.jiraIssues = [];
        // A misconfigured or unreachable Jira is a normal state for this page, so it is
        // reported inline rather than as a failure of the stories list itself.
        this.jiraMessage = err.message || 'Could not reach Jira.';
      }
    });
  }

  toggleJiraIssue(key: string): void {
    if (this.selectedJiraKeys.has(key)) {
      this.selectedJiraKeys.delete(key);
    } else {
      this.selectedJiraKeys.add(key);
    }
  }

  allJiraSelected(): boolean {
    return this.jiraIssues.length > 0 && this.selectedJiraKeys.size === this.jiraIssues.length;
  }

  toggleAllJira(): void {
    if (this.allJiraSelected()) {
      this.selectedJiraKeys.clear();
      return;
    }
    this.jiraIssues.forEach((issue) => this.selectedJiraKeys.add(issue.key));
  }

  importSelectedJiraIssues(): void {
    if (!this.selectedSprint || this.selectedJiraKeys.size === 0) {
      return;
    }
    this.jiraLoading = true;
    this.api
      .importJiraIssues(this.selectedSprint.id, {
        issueKeys: [...this.selectedJiraKeys],
        storyPoints: this.jiraPoints,
        complexity: this.jiraComplexity
      })
      .subscribe({
        next: (result) => {
          this.jiraLoading = false;
          this.selectedJiraKeys.clear();
          this.notifications.success(`Imported ${result.imported.length} issues`);
          this.jiraMessage = this.summarise(result);
          this.loadStories();
          this.loadHealth();
        },
        error: (err: ApiError) => {
          this.jiraLoading = false;
          this.notifications.error(err.message);
        }
      });
  }

  /** Reports skipped and failed issues so a partial import is never silent. */
  private summarise(result: JiraImportResult): string {
    const parts = [`${result.imported.length} imported`];
    if (result.skipped.length) {
      parts.push(`${result.skipped.length} already in this sprint (${result.skipped.join(', ')})`);
    }
    if (result.failed.length) {
      parts.push(`${result.failed.length} failed: ${result.failed.join('; ')}`);
    }
    return parts.join(' · ');
  }

  loadStories(): void {
    if (!this.selectedSprint) {
      this.stories = [];
      this.summary = null;
      return;
    }
    const sprintId = this.selectedSprint.id;
    this.loading = true;
    this.api.listStories(sprintId).subscribe({
      next: (list) => {
        this.stories = list;
        this.loading = false;
      },
      error: () => {
        this.stories = [];
        this.loading = false;
      }
    });
    this.api.getStorySummary(sprintId).subscribe({
      next: (summary) => (this.summary = summary),
      error: () => (this.summary = null)
    });
  }

  // ---------- write operations ----------

  addStory(): void {
    if (!this.selectedSprint || !this.newStoryTitle.trim() || this.newStoryPoints <= 0) return;

    this.loading = true;
    this.api
      .addStory(this.selectedSprint.id, {
        title: this.newStoryTitle.trim(),
        type: this.newStoryType,
        memberId: this.newStoryMemberId,
        storyPoints: this.newStoryPoints,
        complexity: this.newStoryComplexity,
        status: this.newStoryStatus,
        acceptance: this.newStoryAcceptance.trim()
      })
      .subscribe({
        next: () => {
          this.newStoryTitle = '';
          this.newStoryAcceptance = '';
          this.loadStories();
          this.loadHealth();
        },
        error: (err: ApiError) => {
          this.loading = false;
          this.notifications.error(err.message);
        }
      });
  }

  startEdit(s: Story): void {
    this.editingStoryId = s.id;
    this.editVersion = s.version;
    this.editTitle = s.title;
    this.editType = s.type;
    this.editMemberId = s.memberId;
    this.editPoints = s.storyPoints;
    this.editComplexity = s.complexity;
    this.editStatus = s.status;
    this.editAcceptance = s.acceptance || '';
  }

  saveEdit(id: number): void {
    if (!this.editTitle.trim() || this.editPoints <= 0) return;

    this.api
      .updateStory(id, {
        title: this.editTitle.trim(),
        type: this.editType,
        memberId: this.editMemberId,
        storyPoints: this.editPoints,
        complexity: this.editComplexity,
        status: this.editStatus,
        acceptance: this.editAcceptance.trim(),
        version: this.editVersion
      })
      .subscribe({
        next: () => {
          this.editingStoryId = null;
          this.loadStories();
          this.loadHealth();
        },
        error: (err: ApiError) => this.notifications.error(err.message)
      });
  }

  cancelEdit(): void {
    this.editingStoryId = null;
  }

  deleteStory(id: number): void {
    const story = this.stories.find((candidate) => candidate.id === id);
    this.confirm
      .ask({
        title: 'Delete this story?',
        message: `“${story?.title ?? 'This story'}” will be removed from the sprint.`,
        detail:
          'The sprint\u2019s committed and delivered points are derived from its stories, so both will change.',
        confirmLabel: 'Delete story'
      })
      .subscribe(() => this.deleteStoryConfirmed(id));
  }

  private deleteStoryConfirmed(id: number): void {
    this.api.deleteStory(id).subscribe({
      next: () => this.loadStories(),
      error: (err: ApiError) => this.notifications.error(err.message)
    });
  }

  /** Cycles To Do → In Progress → Done → To Do, persisting each transition. */
  advanceStory(s: Story): void {
    const flow: Record<StoryStatus, StoryStatus> = {
      TODO: 'IN_PROGRESS',
      IN_PROGRESS: 'DONE',
      DONE: 'TODO'
    };
    this.api.updateStory(s.id, { ...this.toPayload(s), status: flow[s.status] }).subscribe({
      next: () => this.loadStories(),
      error: (err: ApiError) => this.notifications.error(err.message)
    });
  }

  // ---------- display helpers ----------

  memberName(id: number | null): string {
    if (id === null) return '— Unassigned —';
    return this.members.find((m) => m.id === id)?.name || 'Unknown';
  }

  typeIcon(type: StoryType): string {
    return type === 'BUG' ? '🐛' : type === 'SPIKE' ? '🔬' : type === 'TECH_DEBT' ? '🔧' : '📘';
  }

  typeLabel(type: StoryType): string {
    return type === 'TECH_DEBT' ? 'tech debt' : type.toLowerCase();
  }

  statusLabel(status: StoryStatus): string {
    return status === 'IN_PROGRESS' ? 'in progress' : status.toLowerCase();
  }

  /** Wire values are SCREAMING_SNAKE; the stylesheet uses kebab-case. */
  cssToken(value: string): string {
    return value.toLowerCase().replace(/_/g, '-');
  }

  advanceLabel(s: Story): string {
    return s.status === 'TODO' ? '▶ Start' : s.status === 'IN_PROGRESS' ? '✓ Done' : '↺ Reopen';
  }

  // ---------- totals (server-derived, with a local fallback) ----------

  totalSP(): number {
    return this.summary
      ? this.summary.committedPoints
      : this.stories.reduce((sum, s) => sum + s.storyPoints, 0);
  }

  deliveredSP(): number {
    return this.summary
      ? this.summary.deliveredPoints
      : this.stories.filter((s) => s.status === 'DONE').reduce((sum, s) => sum + s.storyPoints, 0);
  }

  avgComplexity(): number {
    if (this.summary) return this.summary.averageComplexity;
    return this.stories.length ? this.stories.reduce((s, x) => s + x.complexity, 0) / this.stories.length : 0;
  }

  doneCount(): number {
    return this.summary ? this.summary.doneStories : this.stories.filter((s) => s.status === 'DONE').length;
  }

  doneProgress(): number {
    return this.summary ? this.summary.progressPercent : 0;
  }

  // ---------- views ----------

  filteredStories(): Story[] {
    let list = this.stories;
    const q = this.storySearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (s) => s.title.toLowerCase().includes(q) || this.memberName(s.memberId).toLowerCase().includes(q)
      );
    }
    if (this.storyStatusFilter) list = list.filter((s) => s.status === this.storyStatusFilter);
    return list;
  }

  storiesByMember(): MemberStoryGroup[] {
    const groups = new Map<number | null, MemberStoryGroup>();
    this.members.forEach((m) =>
      groups.set(m.id, { memberId: m.id, memberName: m.name, stories: [], totalSP: 0, avgComplexity: 0 })
    );
    groups.set(null, {
      memberId: null,
      memberName: '— Unassigned —',
      stories: [],
      totalSP: 0,
      avgComplexity: 0
    });
    this.stories.forEach((s) => {
      if (!groups.has(s.memberId)) {
        groups.set(s.memberId, {
          memberId: s.memberId,
          memberName: this.memberName(s.memberId),
          stories: [],
          totalSP: 0,
          avgComplexity: 0
        });
      }
      const g = groups.get(s.memberId)!;
      g.stories.push(s);
      g.totalSP += s.storyPoints;
    });
    const result: MemberStoryGroup[] = [];
    groups.forEach((g) => {
      if (g.stories.length === 0 && g.memberId === null) return;
      g.avgComplexity = g.stories.length
        ? g.stories.reduce((a: number, s: Story) => a + s.complexity, 0) / g.stories.length
        : 0;
      result.push(g);
    });
    return result.sort((a, b) => b.totalSP - a.totalSP);
  }

  loadClass(group: { totalSP: number; stories: Story[] }): string {
    if (!this.selectedSprint) return 'load-ok';
    const member = this.members.find((m) => m.id === group.stories[0]?.memberId);
    if (!member) return 'load-ok';
    const capacity =
      this.selectedSprint.workingDays * this.selectedSprint.hoursPerDay * member.allocationPercent * 0.85;
    const estHours = group.totalSP * 4;
    if (estHours > capacity * 1.2) return 'load-overload';
    if (estHours > capacity) return 'load-warning';
    return 'load-ok';
  }

  loadLabel(group: { totalSP: number; stories: Story[] }): string {
    const c = this.loadClass(group);
    if (c === 'load-overload') return '⚠️ Overloaded';
    if (c === 'load-warning') return '⚠ At Capacity';
    return '✓ Healthy';
  }

  /**
   * Committed points are derived server-side now, so this broadcasts the authoritative
   * figure rather than writing a second, divergent copy of it.
   */
  syncPoints(): void {
    const total = this.totalSP();
    this.pointsSynced.emit(total);
    this.notifications.success(`Committed points synced to ${total}.`);
  }

  exportStories(): void {
    if (!this.stories.length) return;
    const rows = ['Title,Type,Assignee,Story Points,Complexity,Status,Acceptance Criteria'];
    this.stories.forEach((s) => {
      rows.push(
        [
          escapeCsv(s.title),
          this.typeLabel(s.type),
          escapeCsv(this.memberName(s.memberId)),
          String(s.storyPoints),
          String(s.complexity),
          this.statusLabel(s.status),
          escapeCsv(s.acceptance)
        ].join(',')
      );
    });
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sprint-${this.selectedSprint?.id}-stories.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  /** Carries the version read, so a stale save is refused rather than overwriting. */
  private toPayload(s: Story): StoryPayload {
    return {
      title: s.title,
      type: s.type,
      memberId: s.memberId,
      storyPoints: s.storyPoints,
      complexity: s.complexity,
      status: s.status,
      acceptance: s.acceptance || '',
      version: s.version
    };
  }
}
