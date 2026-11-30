import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Member, Sprint, StorySummary, Team } from '../models';
import { countWorkingDays } from '../core/date.utils';
import { IconButtonComponent } from '../shared/icon-button.component';
import { IconComponent } from '../shared/icon.component';

export interface CreateSprintEvent {
  name: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  hoursPerDay: number;
  focusFactor: number;
}

/**
 * Sprint management: create, edit, and set up a sprint's activities and ceremonies.
 *
 * The rewrite fixed defects rather than appearance. The worst of them:
 *
 *   * **Two status controls for one field.** The table offered planning / active /
 *     completed while the panel below offered PLANNING / ACTIVE / CLOSED — two vocabularies
 *     for the same value, on the same screen, either of which could overwrite the other.
 *     There is one control now, in the table, where a sprint is actually scanned.
 *   * **Searching to zero results showed nothing at all.** The empty state was bound to
 *     `sprints.length === 0`, so a filter that matched nothing produced a blank card with
 *     no explanation and no way back.
 *   * **Create accepted anything.** An end date before the start went to the server and
 *     came back as a 400; the reason is on screen before submitting now.
 */
@Component({
  selector: 'app-sprints',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedTeam">
      <div class="empty-state">
        <p class="empty-icon" aria-hidden="true">🏃</p>
        <p class="muted">Select a team first — sprints belong to a team.</p>
        <button (click)="navigate.emit('teams')" class="secondary">Go to teams</button>
      </div>
    </section>

    <ng-container *ngIf="selectedTeam">
      <section class="card">
        <h2 class="section-title"><app-icon name="sprint" /> Sprints of {{ selectedTeam.name }}</h2>

        <!--
          A fieldset rather than a flat row of inputs: the group has a name, so a screen
          reader announces what these six fields are collectively for.
        -->
        <form (ngSubmit)="onCreateSprint()" novalidate>
          <fieldset class="create-form">
            <legend>New sprint</legend>

            <div class="form-grid">
              <div class="form-field form-field-wide">
                <label for="sprint-name">Name <span class="required" aria-hidden="true">*</span></label>
                <input
                  id="sprint-name"
                  name="sprintName"
                  [(ngModel)]="newSprintName"
                  placeholder="Sprint 14"
                  [attr.aria-invalid]="submitted && !newSprintName.trim() ? 'true' : null"
                  [attr.aria-describedby]="submitted && !newSprintName.trim() ? 'sprint-name-error' : null"
                />
                <p class="field-error" id="sprint-name-error" *ngIf="submitted && !newSprintName.trim()">
                  Give the sprint a name.
                </p>
              </div>

              <div class="form-field">
                <label for="sprint-start">Start <span class="required" aria-hidden="true">*</span></label>
                <input
                  id="sprint-start"
                  name="sprintStart"
                  type="date"
                  [(ngModel)]="newSprintStartDate"
                  (change)="autoCalcWorkingDays()"
                />
              </div>

              <div class="form-field">
                <label for="sprint-end">End <span class="required" aria-hidden="true">*</span></label>
                <input
                  id="sprint-end"
                  name="sprintEnd"
                  type="date"
                  [(ngModel)]="newSprintEndDate"
                  (change)="autoCalcWorkingDays()"
                  [attr.aria-invalid]="datesOutOfOrder() ? 'true' : null"
                  [attr.aria-describedby]="datesOutOfOrder() ? 'sprint-date-error' : null"
                />
              </div>

              <div class="form-field">
                <label for="sprint-days">Working days</label>
                <input
                  id="sprint-days"
                  name="sprintDays"
                  type="number"
                  min="1"
                  [(ngModel)]="newSprintWorkingDays"
                />
                <!-- Was a title tooltip, which keyboard and touch users never see. -->
                <p class="field-hint" id="sprint-days-hint">Counted from the dates; override if needed.</p>
              </div>

              <div class="form-field">
                <label for="sprint-hours">Hours / day</label>
                <input
                  id="sprint-hours"
                  name="sprintHours"
                  type="number"
                  min="1"
                  step="0.5"
                  [(ngModel)]="newSprintHoursPerDay"
                />
              </div>

              <div class="form-field">
                <label for="sprint-focus">Focus factor</label>
                <input
                  id="sprint-focus"
                  name="sprintFocus"
                  type="number"
                  min="0.1"
                  max="1"
                  step="0.05"
                  [(ngModel)]="newSprintFocusFactor"
                />
                <p class="field-hint">{{ newSprintFocusFactor * 100 | number: '1.0-0' }}% of net hours</p>
              </div>
            </div>

            <p class="field-error" id="sprint-date-error" role="alert" *ngIf="datesOutOfOrder()">
              The end date is before the start date.
            </p>

            <div class="form-actions">
              <button type="submit" [disabled]="isBusy || datesOutOfOrder()">Create sprint</button>
            </div>
          </fieldset>
        </form>
      </section>

      <section class="card" *ngIf="sprints.length > 0">
        <div class="section-header">
          <h2 class="section-title">All sprints</h2>
          <div class="search-row">
            <label class="visually-hidden" for="sprint-search">Search sprints</label>
            <input
              id="sprint-search"
              type="search"
              [(ngModel)]="sprintSearch"
              placeholder="Search sprints…"
            />
            <span class="pill">{{ filteredSprints().length }} of {{ sprints.length }}</span>
          </div>
        </div>

        <div class="table-scroll" *ngIf="filteredSprints().length > 0">
          <table>
            <thead>
              <tr>
                <th scope="col">Sprint</th>
                <th scope="col">Status</th>
                <th scope="col">Period</th>
                <th scope="col" class="col-numeric">Days</th>
                <th scope="col" class="col-numeric">Hrs/day</th>
                <th scope="col" class="col-numeric">Focus</th>
                <th scope="col" class="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr
                *ngFor="let sprint of filteredSprints()"
                [class.row-selected]="selectedSprintId === sprint.id"
                [class.row-editing]="editingSprintId === sprint.id"
              >
                <td>
                  <ng-container *ngIf="editingSprintId !== sprint.id">
                    <strong>{{ sprint.name }}</strong>
                    <span class="badge" *ngIf="selectedSprintId === sprint.id">Selected</span>
                  </ng-container>
                  <ng-container *ngIf="editingSprintId === sprint.id">
                    <label class="visually-hidden" [attr.for]="'edit-name-' + sprint.id">Sprint name</label>
                    <input [id]="'edit-name-' + sprint.id" [(ngModel)]="editSprintName" />
                  </ng-container>
                </td>

                <!--
                  The one and only status control. The duplicate below used the server's
                  own vocabulary, so the two disagreed about what "completed" was called.
                -->
                <td>
                  <label class="visually-hidden" [attr.for]="'status-' + sprint.id">
                    Status of {{ sprint.name }}
                  </label>
                  <select
                    [id]="'status-' + sprint.id"
                    [ngModel]="getSprintStatus(sprint.id)"
                    (ngModelChange)="setStatus.emit({ id: sprint.id, status: $event })"
                    class="status-select"
                    [ngClass]="'status-' + getSprintStatus(sprint.id)"
                  >
                    <option value="planning">Planning</option>
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                  </select>
                </td>

                <td class="small">
                  <!-- Readable dates; the ISO strings were a database detail on screen. -->
                  <span class="nowrap" *ngIf="editingSprintId !== sprint.id">
                    {{ sprint.startDate | date: 'd MMM' }} – {{ sprint.endDate | date: 'd MMM y' }}
                  </span>
                  <div class="edit-dates" *ngIf="editingSprintId === sprint.id">
                    <label class="visually-hidden" [attr.for]="'edit-start-' + sprint.id">Start date</label>
                    <input [id]="'edit-start-' + sprint.id" type="date" [(ngModel)]="editSprintStartDate" />
                    <label class="visually-hidden" [attr.for]="'edit-end-' + sprint.id">End date</label>
                    <input [id]="'edit-end-' + sprint.id" type="date" [(ngModel)]="editSprintEndDate" />
                  </div>
                </td>

                <td class="col-numeric">
                  <span *ngIf="editingSprintId !== sprint.id">{{ sprint.workingDays }}</span>
                  <ng-container *ngIf="editingSprintId === sprint.id">
                    <label class="visually-hidden" [attr.for]="'edit-days-' + sprint.id">Working days</label>
                    <input
                      [id]="'edit-days-' + sprint.id"
                      class="cell-input"
                      type="number"
                      min="1"
                      [(ngModel)]="editSprintWorkingDays"
                    />
                  </ng-container>
                </td>

                <td class="col-numeric">
                  <span *ngIf="editingSprintId !== sprint.id">{{ sprint.hoursPerDay }}</span>
                  <ng-container *ngIf="editingSprintId === sprint.id">
                    <label class="visually-hidden" [attr.for]="'edit-hours-' + sprint.id"
                      >Hours per day</label
                    >
                    <input
                      [id]="'edit-hours-' + sprint.id"
                      class="cell-input"
                      type="number"
                      min="1"
                      step="0.5"
                      [(ngModel)]="editSprintHoursPerDay"
                    />
                  </ng-container>
                </td>

                <td class="col-numeric">
                  <span *ngIf="editingSprintId !== sprint.id">
                    {{ sprint.focusFactor * 100 | number: '1.0-0' }}%
                  </span>
                  <ng-container *ngIf="editingSprintId === sprint.id">
                    <label class="visually-hidden" [attr.for]="'edit-focus-' + sprint.id">Focus factor</label>
                    <input
                      [id]="'edit-focus-' + sprint.id"
                      class="cell-input"
                      type="number"
                      min="0.1"
                      max="1"
                      step="0.05"
                      [(ngModel)]="editSprintFocusFactor"
                    />
                  </ng-container>
                </td>

                <!--
                  Every label names the sprint. Out of context "Delete" is ambiguous when
                  a table has fifteen identical buttons in a column.
                -->
                <td class="col-actions">
                  <div class="row-actions" *ngIf="editingSprintId !== sprint.id">
                    <app-icon-button
                      icon="arrow-right"
                      variant="primary"
                      [label]="'Select ' + sprint.name"
                      tooltip="Select"
                      [disabled]="selectedSprintId === sprint.id"
                      (action)="selectSprint.emit(sprint.id)"
                    />
                    <app-icon-button
                      icon="copy"
                      [label]="'Clone ' + sprint.name"
                      tooltip="Clone"
                      (action)="cloneSprint.emit(sprint)"
                    />
                    <app-icon-button
                      icon="edit"
                      [label]="'Edit ' + sprint.name"
                      tooltip="Edit"
                      (action)="startEditSprint(sprint)"
                    />
                    <app-icon-button
                      icon="trash"
                      variant="danger"
                      [label]="'Delete ' + sprint.name"
                      tooltip="Delete"
                      (action)="deleteSprint.emit(sprint.id)"
                    />
                  </div>
                  <!--
                    Save and Cancel stay as words. They are a decision, not a repeated row
                    action, and an icon for "cancel" is exactly the kind of guess this
                    pattern should not ask anyone to make.
                  -->
                  <div class="row-actions" *ngIf="editingSprintId === sprint.id">
                    <button class="small" (click)="onSaveEditSprint(sprint.id)">Save</button>
                    <button class="small secondary" (click)="cancelEditSprint()">Cancel</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!--
          A filter that matches nothing used to render a blank card: the table was hidden
          and the empty state was bound to the unfiltered count, so neither appeared.
        -->
        <div class="empty-state" *ngIf="filteredSprints().length === 0">
          <p class="empty-icon" aria-hidden="true">🔍</p>
          <p class="muted">No sprint matches “{{ sprintSearch }}”.</p>
          <button class="secondary" (click)="sprintSearch = ''">Clear search</button>
        </div>
      </section>

      <section class="card" *ngIf="sprints.length === 0">
        <div class="empty-state">
          <p class="empty-icon" aria-hidden="true">🏃</p>
          <p class="muted">No sprints in {{ selectedTeam.name }} yet. Create one above to get started.</p>
        </div>
      </section>

      <section class="card" *ngIf="selectedSprintId">
        <h2 class="section-title">
          <app-icon name="target" /> Goal and velocity — {{ selectedSprint?.name }}
        </h2>

        <div class="form-field">
          <label for="sprint-goal">Sprint goal</label>
          <input
            id="sprint-goal"
            [(ngModel)]="currentSprintGoal"
            placeholder="e.g. Deliver the checkout flow MVP"
            (blur)="onSaveSprintGoal()"
            aria-describedby="sprint-goal-hint"
          />
          <p class="field-hint" id="sprint-goal-hint">Saved when you leave the field.</p>
        </div>

        <!--
          Derived by the server from this sprint's stories, so the headline figure can
          never disagree with the backlog it summarises.
        -->
        <dl class="stat-row">
          <div class="stat">
            <dt>Committed</dt>
            <dd>{{ currentCommittedPoints | number: '1.0-1' }} pts</dd>
          </div>
          <div class="stat">
            <dt>Delivered</dt>
            <dd>{{ currentDeliveredPoints | number: '1.0-1' }} pts</dd>
          </div>
          <div class="stat" *ngIf="currentCommittedPoints > 0">
            <dt>Velocity</dt>
            <dd>{{ velocityRate() | number: '1.0-0' }}%</dd>
          </div>
        </dl>
        <p class="muted small">
          Committed and delivered points come from this sprint's stories. Add or update stories to change
          them.
        </p>
      </section>

      <section class="card" *ngIf="selectedSprintId">
        <h2 class="section-title"><app-icon name="clipboard" /> Activities for {{ selectedSprint?.name }}</h2>

        <div class="grid-2">
          <form (ngSubmit)="onAddActivity()" novalidate>
            <fieldset>
              <legend>Time off and training</legend>

              <div class="form-field">
                <label for="activity-member">Member</label>
                <select id="activity-member" name="activityMember" [(ngModel)]="activityMemberId">
                  <option [ngValue]="null">Select a member</option>
                  <option *ngFor="let member of members" [ngValue]="member.id">{{ member.name }}</option>
                </select>
              </div>

              <div class="form-field">
                <label for="activity-category">Category</label>
                <select id="activity-category" name="activityCategory" [(ngModel)]="activityCategory">
                  <option value="vacation">Vacation</option>
                  <option value="sick">Sick leave</option>
                  <option value="public">Public holiday</option>
                  <option value="personal">Personal day</option>
                  <option value="training">Training</option>
                </select>
              </div>

              <div class="form-row">
                <div class="form-field">
                  <label for="activity-hours">Hours</label>
                  <input
                    id="activity-hours"
                    name="activityHours"
                    type="number"
                    min="0.5"
                    step="0.5"
                    [(ngModel)]="activityHours"
                  />
                </div>
                <div class="form-field">
                  <label for="activity-date">Date <span class="required" aria-hidden="true">*</span></label>
                  <input id="activity-date" name="activityDate" type="date" [(ngModel)]="activityDate" />
                </div>
              </div>

              <button type="submit" class="secondary" [disabled]="!activityDate || !activityMemberId">
                Add activity
              </button>
              <p class="field-hint" *ngIf="!activityMemberId || !activityDate">
                A member and a date are both required.
              </p>
            </fieldset>
          </form>

          <form (ngSubmit)="onAddCeremony()" novalidate>
            <fieldset>
              <legend>Ceremonies</legend>

              <div class="form-field">
                <label for="ceremony-name">Name</label>
                <input
                  id="ceremony-name"
                  name="ceremonyName"
                  [(ngModel)]="newCeremonyName"
                  placeholder="Sprint planning"
                />
              </div>

              <div class="form-field">
                <label for="ceremony-hours">Hours per member</label>
                <input
                  id="ceremony-hours"
                  name="ceremonyHours"
                  type="number"
                  min="0.5"
                  step="0.5"
                  [(ngModel)]="newCeremonyHours"
                />
              </div>

              <div class="form-actions">
                <button type="submit" class="secondary" [disabled]="!newCeremonyName.trim()">Add</button>
                <button
                  type="button"
                  (click)="addStandardCeremonies.emit()"
                  [disabled]="ceremonies.length > 0"
                >
                  Add the five standard ceremonies
                </button>
              </div>
            </fieldset>
          </form>
        </div>

        <h3 class="subsection-title">Scheduled ceremonies</h3>

        <div class="table-scroll" *ngIf="ceremonies.length > 0">
          <table>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" class="col-numeric">Hours / member</th>
                <th scope="col" class="col-numeric">Total impact</th>
                <th scope="col" class="col-actions">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let ceremony of ceremonies">
                <td>{{ ceremony.name }}</td>
                <td class="col-numeric">{{ ceremony.hoursPerMember }}h</td>
                <td class="col-numeric">
                  {{ ceremony.hoursPerMember * members.length | number: '1.0-1' }}h
                  <span class="muted small">({{ members.length }} members)</span>
                </td>
                <td class="col-actions">
                  <app-icon-button
                    icon="trash"
                    variant="danger"
                    [label]="'Delete ' + ceremony.name"
                    tooltip="Delete"
                    (action)="deleteCeremony.emit(ceremony.id)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="empty-state" *ngIf="ceremonies.length === 0">
          <p class="muted">
            No ceremonies yet. Ceremonies are deducted from every member's capacity, so adding them makes the
            sprint's numbers real.
          </p>
        </div>

        <div class="form-actions">
          <button (click)="navigate.emit('team-capacity')">View capacity analysis →</button>
        </div>
      </section>
    </ng-container>
  `,
  styles: [
    `
      .section-title {
        margin: 0 0 var(--space-3);
        font-size: var(--text-lg);
        font-weight: var(--weight-semibold);
      }

      .subsection-title {
        margin: var(--space-6) 0 var(--space-3);
        font-size: var(--text-base);
        font-weight: var(--weight-semibold);
      }

      .section-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--space-3);
        flex-wrap: wrap;
        margin-bottom: var(--space-3);
      }

      .search-row {
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }

      .search-row input {
        min-width: 220px;
      }

      fieldset {
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        padding: var(--space-4);
        margin: 0;
      }

      legend {
        padding: 0 var(--space-2);
        font-weight: var(--weight-semibold);
        font-size: var(--text-sm);
        color: var(--muted);
      }

      /* Auto-fit rather than fixed columns, so the form reflows instead of overflowing. */
      .form-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: var(--space-3);
      }

      .form-field-wide {
        grid-column: span 2;
      }

      .form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--space-3);
      }

      .form-field {
        margin-bottom: var(--space-3);
      }

      .form-field label {
        display: block;
        margin-bottom: var(--space-1);
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
      }

      .required {
        color: var(--danger-accent);
      }

      .field-error {
        margin: var(--space-1) 0 0;
        color: var(--danger-fg);
        font-size: var(--text-xs);
      }

      .field-hint {
        margin: var(--space-1) 0 0;
        color: var(--text-subtle);
        font-size: var(--text-xs);
      }

      .form-actions {
        display: flex;
        gap: var(--space-2);
        flex-wrap: wrap;
        margin-top: var(--space-3);
      }

      .table-scroll {
        overflow-x: auto;
      }

      .col-numeric {
        text-align: right;
      }

      .col-actions {
        width: 1%;
        white-space: nowrap;
      }

      .cell-input {
        width: 80px;
      }

      .edit-dates {
        display: grid;
        gap: var(--space-1);
      }

      .nowrap {
        white-space: nowrap;
      }

      /* A definition list: each figure is genuinely a term and its value. */
      .stat-row {
        display: flex;
        gap: var(--space-6);
        flex-wrap: wrap;
        margin: var(--space-4) 0 var(--space-2);
      }

      .stat dt {
        font-size: var(--text-xs);
        color: var(--muted);
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }

      .stat dd {
        margin: var(--space-1) 0 0;
        font-size: var(--text-xl);
        font-weight: var(--weight-bold);
      }

      .empty-state {
        text-align: center;
        padding: var(--space-6) var(--space-4);
      }

      .empty-icon {
        font-size: var(--text-2xl);
        margin: 0 0 var(--space-2);
      }

      .empty-state button {
        margin-top: var(--space-3);
      }

      @media (max-width: 720px) {
        .form-field-wide {
          grid-column: span 1;
        }

        .search-row input {
          min-width: 0;
          flex: 1;
        }
      }
    `
  ]
})
export class SprintsComponent {
  @Input() sprints: Sprint[] = [];
  @Input() selectedTeam: Team | null = null;
  @Input() selectedSprint: Sprint | null = null;
  @Input() selectedSprintId: number | null = null;
  @Input() members: Member[] = [];
  @Input() ceremonies: { id: number; name: string; hoursPerMember: number }[] = [];
  @Input() isBusy = false;
  @Input() defaultFocusFactor = 0.85;
  @Input() defaultHoursPerDay = 8;
  @Input() defaultWorkingDays = 10;
  /** Server-derived totals for the selected sprint. */
  @Input() storySummary: StorySummary | null = null;

  @Output() createSprint = new EventEmitter<CreateSprintEvent>();
  @Output() updateSprint = new EventEmitter<{ id: number } & CreateSprintEvent>();
  @Output() deleteSprint = new EventEmitter<number>();
  @Output() cloneSprint = new EventEmitter<Sprint>();
  @Output() selectSprint = new EventEmitter<number>();
  @Output() setStatus = new EventEmitter<{ id: number; status: string }>();
  @Output() addActivity = new EventEmitter<{
    memberId: number;
    category: string;
    hours: number;
    date: string;
  }>();
  @Output() addCeremony = new EventEmitter<{ name: string; hours: number }>();
  @Output() deleteCeremony = new EventEmitter<number>();
  @Output() addStandardCeremonies = new EventEmitter<void>();
  @Output() saveGoal = new EventEmitter<{ sprintId: number; goal: string }>();
  @Output() navigate = new EventEmitter<string>();

  newSprintName = '';
  newSprintStartDate = '';
  newSprintEndDate = '';
  sprintSearch = '';
  submitted = false;

  editingSprintId: number | null = null;
  editSprintName = '';
  editSprintStartDate = '';
  editSprintEndDate = '';
  editSprintWorkingDays = 10;
  editSprintHoursPerDay = 8;
  editSprintFocusFactor = 0.85;

  activityMemberId: number | null = null;
  activityCategory = 'vacation';
  activityHours = 4;
  activityDate = '';
  newCeremonyName = '';
  newCeremonyHours = 1;

  get newSprintWorkingDays(): number {
    return this.newWorkingDays ?? this.defaultWorkingDays;
  }
  set newSprintWorkingDays(val: number) {
    this.newWorkingDays = val;
  }
  get newSprintHoursPerDay(): number {
    return this.newHoursPerDay ?? this.defaultHoursPerDay;
  }
  set newSprintHoursPerDay(val: number) {
    this.newHoursPerDay = val;
  }
  get newSprintFocusFactor(): number {
    return this.newFocusFactor ?? this.defaultFocusFactor;
  }
  set newSprintFocusFactor(val: number) {
    this.newFocusFactor = val;
  }

  private newWorkingDays: number | null = null;
  private newHoursPerDay: number | null = null;
  private newFocusFactor: number | null = null;

  /**
   * The sprint's goal, held locally only while it is being typed.
   *
   * It used to be written straight to `localStorage`, so it was invisible to everyone
   * else and lost on a cache clear. The committed value now comes from the sprint the
   * server returned, and `saveGoal` is what persists an edit.
   */
  private goalDraft: string | null = null;

  get currentSprintGoal(): string {
    return this.goalDraft ?? this.selectedSprint?.goal ?? '';
  }
  set currentSprintGoal(val: string) {
    this.goalDraft = val;
  }

  /** Clears the draft once the shell has stored it, so the server's value wins again. */
  goalSaved(): void {
    this.goalDraft = null;
  }

  get currentCommittedPoints(): number {
    return this.storySummary?.committedPoints ?? 0;
  }

  get currentDeliveredPoints(): number {
    return this.storySummary?.deliveredPoints ?? 0;
  }

  /**
   * Caught before submitting rather than after.
   *
   * The server rejects this too, but a 400 arriving a second later is a worse way to
   * learn that two date pickers disagree.
   */
  datesOutOfOrder(): boolean {
    return (
      !!this.newSprintStartDate && !!this.newSprintEndDate && this.newSprintEndDate < this.newSprintStartDate
    );
  }

  filteredSprints(): Sprint[] {
    const query = this.sprintSearch.trim().toLowerCase();
    return query ? this.sprints.filter((sprint) => sprint.name.toLowerCase().includes(query)) : this.sprints;
  }

  /** Lower-cased so the existing status badges and filters keep working. */
  getSprintStatus(sprintId: number): string {
    const sprint = this.sprints.find((candidate) => candidate.id === sprintId);
    const status = sprint?.status ?? 'PLANNING';
    return status === 'CLOSED' ? 'completed' : status.toLowerCase();
  }

  velocityRate(): number {
    const committed = this.currentCommittedPoints;
    return committed === 0 ? 0 : Math.round((this.currentDeliveredPoints / committed) * 100);
  }

  autoCalcWorkingDays(): void {
    if (!this.newSprintStartDate || !this.newSprintEndDate) {
      return;
    }
    const days = countWorkingDays(this.newSprintStartDate, this.newSprintEndDate);
    if (days > 0) {
      this.newSprintWorkingDays = days;
    }
  }

  onCreateSprint(): void {
    this.submitted = true;
    if (!this.newSprintName.trim() || !this.newSprintStartDate || !this.newSprintEndDate) {
      return;
    }
    if (this.datesOutOfOrder()) {
      return;
    }
    this.createSprint.emit({
      name: this.newSprintName.trim(),
      startDate: this.newSprintStartDate,
      endDate: this.newSprintEndDate,
      workingDays: this.newSprintWorkingDays,
      hoursPerDay: this.newSprintHoursPerDay,
      focusFactor: this.newSprintFocusFactor
    });
    this.newSprintName = '';
    this.submitted = false;
  }

  startEditSprint(sprint: Sprint): void {
    this.editingSprintId = sprint.id;
    this.editSprintName = sprint.name;
    this.editSprintStartDate = sprint.startDate;
    this.editSprintEndDate = sprint.endDate;
    this.editSprintWorkingDays = sprint.workingDays;
    this.editSprintHoursPerDay = sprint.hoursPerDay;
    this.editSprintFocusFactor = sprint.focusFactor;
  }

  onSaveEditSprint(id: number): void {
    if (!this.editSprintName.trim() || !this.editSprintStartDate || !this.editSprintEndDate) {
      return;
    }
    this.updateSprint.emit({
      id,
      name: this.editSprintName.trim(),
      startDate: this.editSprintStartDate,
      endDate: this.editSprintEndDate,
      workingDays: this.editSprintWorkingDays,
      hoursPerDay: this.editSprintHoursPerDay,
      focusFactor: this.editSprintFocusFactor
    });
    this.editingSprintId = null;
  }

  cancelEditSprint(): void {
    this.editingSprintId = null;
  }

  onAddActivity(): void {
    // The backend requires a date for every activity type, not just vacation and training.
    if (!this.activityMemberId || !this.activityDate) {
      return;
    }
    this.addActivity.emit({
      memberId: this.activityMemberId,
      category: this.activityCategory,
      hours: this.activityHours,
      date: this.activityDate
    });
    this.activityDate = '';
  }

  onAddCeremony(): void {
    if (!this.newCeremonyName.trim()) {
      return;
    }
    this.addCeremony.emit({ name: this.newCeremonyName.trim(), hours: this.newCeremonyHours });
    this.newCeremonyName = '';
  }

  onSaveSprintGoal(): void {
    if (this.selectedSprintId) {
      this.saveGoal.emit({ sprintId: this.selectedSprintId, goal: this.currentSprintGoal });
    }
  }
}
