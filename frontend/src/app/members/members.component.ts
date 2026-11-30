import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Member, Team } from '../models';
import { IconButtonComponent } from '../shared/icon-button.component';
import { IconComponent } from '../shared/icon.component';

export interface CreateMemberEvent {
  name: string;
  allocationPct: number;
  role: string;
  skills: string;
}

export interface UpdateMemberEvent {
  id: number;
  name: string;
  allocationPct: number;
  role: string;
  skills: string;
}

export interface BulkImportMemberLine {
  name: string;
  role: string;
  allocationPct: number;
  skills: string;
}

/** What the bulk parser made of the pasted text, including what it could not use. */
interface BulkImportPreview {
  valid: BulkImportMemberLine[];
  rejected: string[];
}

/**
 * Team membership.
 *
 * Two things were worth fixing beyond appearance:
 *
 *   * the table called `getMemberRole(member.id)` and `getMemberSkills(member.id)` from
 *     inside its own `ngFor` — each one searching the whole array for the row it was
 *     already standing on, on every change-detection pass. The member is in scope; it
 *     reads from that now;
 *   * bulk import silently discarded any line it could not parse. Paste ten members with
 *     one typo and nine appeared, with nothing to say what happened to the tenth. The
 *     rejected lines are shown before anything is sent.
 */
@Component({
  selector: 'app-members',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedTeam">
      <div class="empty-state">
        <p class="empty-icon" aria-hidden="true">👤</p>
        <p class="muted">Select a team first — members belong to a team.</p>
        <button (click)="navigate.emit('teams')" class="secondary">Go to teams</button>
      </div>
    </section>

    <ng-container *ngIf="selectedTeam">
      <section class="card">
        <h2 class="section-title"><app-icon name="user" /> Members of {{ selectedTeam.name }}</h2>

        <form (ngSubmit)="onCreateMember()" novalidate>
          <fieldset>
            <legend>Add a member</legend>

            <div class="form-grid">
              <div class="form-field form-field-wide">
                <label for="member-name">Name <span class="required" aria-hidden="true">*</span></label>
                <input
                  id="member-name"
                  name="memberName"
                  [(ngModel)]="newMemberName"
                  placeholder="Asha Patel"
                  [attr.aria-invalid]="submitted && !newMemberName.trim() ? 'true' : null"
                  [attr.aria-describedby]="submitted && !newMemberName.trim() ? 'member-name-error' : null"
                />
                <p class="field-error" id="member-name-error" *ngIf="submitted && !newMemberName.trim()">
                  Enter the member's name.
                </p>
              </div>

              <div class="form-field">
                <label for="member-role">Role</label>
                <select id="member-role" name="memberRole" [(ngModel)]="newMemberRole">
                  <option *ngFor="let role of roles" [value]="role">{{ role }}</option>
                </select>
              </div>

              <div class="form-field form-field-wide">
                <label for="member-skills">Skills</label>
                <input
                  id="member-skills"
                  name="memberSkills"
                  [(ngModel)]="newMemberSkills"
                  placeholder="React, Node, AWS"
                  aria-describedby="member-skills-hint"
                />
                <p class="field-hint" id="member-skills-hint">Separate skills with commas.</p>
              </div>

              <div class="form-field">
                <label for="member-allocation">Allocation %</label>
                <input
                  id="member-allocation"
                  name="memberAllocation"
                  type="number"
                  step="10"
                  min="0"
                  max="100"
                  [(ngModel)]="newMemberAllocationPct"
                />
              </div>
            </div>

            <div class="form-actions">
              <button type="submit" [disabled]="isBusy">Add member</button>
              <button
                type="button"
                (click)="showBulkImport = !showBulkImport"
                class="secondary"
                [attr.aria-expanded]="showBulkImport"
                aria-controls="bulk-import-panel"
              >
                {{ showBulkImport ? 'Hide bulk import' : 'Bulk import' }}
              </button>
            </div>
          </fieldset>
        </form>

        <div class="bulk-import" id="bulk-import-panel" *ngIf="showBulkImport">
          <h3 class="subsection-title">Bulk import</h3>
          <p class="muted small">
            One member per line: <code>Name, Role, Allocation%, Skills</code>. Anything after the third comma
            is treated as skills.
          </p>

          <label class="visually-hidden" for="bulk-text">Members to import</label>
          <textarea
            id="bulk-text"
            [(ngModel)]="bulkImportText"
            rows="6"
            placeholder="Asha Patel, Developer, 100, React, Node&#10;Ben Cole, QA, 80, Cypress"
          ></textarea>

          <!--
            Previewed before anything is sent. Lines used to be dropped in silence, so a
            single typo cost a member with no indication which one or why.
          -->
          <div class="import-preview" *ngIf="bulkImportText.trim()">
            <p class="muted small">{{ bulkPreview().valid.length }} member(s) ready to import.</p>
            <div class="import-rejected" *ngIf="bulkPreview().rejected.length > 0" role="alert">
              <p class="alert-title">
                {{ bulkPreview().rejected.length }} line(s) cannot be imported — every line needs a name:
              </p>
              <ul>
                <li *ngFor="let line of bulkPreview().rejected">
                  <code>{{ line }}</code>
                </li>
              </ul>
            </div>
          </div>

          <div class="form-actions">
            <button (click)="onBulkImport()" [disabled]="bulkPreview().valid.length === 0">
              Import {{ bulkPreview().valid.length }} member(s)
            </button>
            <button (click)="showBulkImport = false" class="secondary">Cancel</button>
          </div>
        </div>
      </section>

      <section class="card" *ngIf="members.length > 0">
        <div class="section-header">
          <h3 class="section-title">Team members</h3>
          <div class="search-row">
            <label class="visually-hidden" for="member-search">Search members by name or role</label>
            <input
              id="member-search"
              type="search"
              [(ngModel)]="memberSearch"
              placeholder="Search by name or role…"
            />
            <span class="pill">{{ filteredMembers().length }} of {{ members.length }}</span>
          </div>
        </div>

        <div class="table-scroll" *ngIf="filteredMembers().length > 0">
          <table>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Role</th>
                <th scope="col">Skills</th>
                <th scope="col">Allocation</th>
                <th scope="col" class="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr
                *ngFor="let member of filteredMembers()"
                [class.row-editing]="editingMemberId === member.id"
              >
                <th scope="row">
                  <ng-container *ngIf="editingMemberId !== member.id">{{ member.name }}</ng-container>
                  <ng-container *ngIf="editingMemberId === member.id">
                    <label class="visually-hidden" [attr.for]="'edit-name-' + member.id">Name</label>
                    <input [id]="'edit-name-' + member.id" [(ngModel)]="editMemberName" />
                  </ng-container>
                </th>

                <td>
                  <!-- Reads the row's own member rather than searching the list for it. -->
                  <span *ngIf="editingMemberId !== member.id" class="role-badge">
                    {{ member.role || 'Developer' }}
                  </span>
                  <ng-container *ngIf="editingMemberId === member.id">
                    <label class="visually-hidden" [attr.for]="'edit-role-' + member.id">Role</label>
                    <select [id]="'edit-role-' + member.id" [(ngModel)]="editMemberRole">
                      <option *ngFor="let role of roles" [value]="role">{{ role }}</option>
                    </select>
                  </ng-container>
                </td>

                <td>
                  <ng-container *ngIf="editingMemberId !== member.id">
                    <span class="skill-tag" *ngFor="let skill of skillsOf(member)">{{ skill }}</span>
                    <span class="muted small" *ngIf="skillsOf(member).length === 0">None recorded</span>
                  </ng-container>
                  <ng-container *ngIf="editingMemberId === member.id">
                    <label class="visually-hidden" [attr.for]="'edit-skills-' + member.id">Skills</label>
                    <input
                      [id]="'edit-skills-' + member.id"
                      [(ngModel)]="editMemberSkills"
                      placeholder="React, Node"
                    />
                  </ng-container>
                </td>

                <td>
                  <ng-container *ngIf="editingMemberId !== member.id">
                    <!-- The bar was decoration with no value attached to it. -->
                    <span
                      class="alloc-bar"
                      role="progressbar"
                      [attr.aria-valuenow]="member.allocationPercent * 100"
                      [attr.aria-valuemin]="0"
                      [attr.aria-valuemax]="100"
                      [attr.aria-label]="member.name + ' allocation'"
                    >
                      <span [style.width.%]="member.allocationPercent * 100"></span>
                    </span>
                    {{ member.allocationPercent * 100 | number: '1.0-0' }}%
                  </ng-container>
                  <ng-container *ngIf="editingMemberId === member.id">
                    <label class="visually-hidden" [attr.for]="'edit-alloc-' + member.id">Allocation %</label>
                    <input
                      [id]="'edit-alloc-' + member.id"
                      class="cell-input"
                      type="number"
                      step="10"
                      min="0"
                      max="100"
                      [(ngModel)]="editMemberAllocationPct"
                    />
                  </ng-container>
                </td>

                <td class="col-actions">
                  <div class="row-actions" *ngIf="editingMemberId !== member.id">
                    <app-icon-button
                      icon="edit"
                      [label]="'Edit ' + member.name"
                      tooltip="Edit"
                      (action)="startEditMember(member)"
                    />
                    <app-icon-button
                      icon="trash"
                      variant="danger"
                      [label]="'Remove ' + member.name"
                      tooltip="Remove"
                      (action)="deleteMember.emit(member.id)"
                    />
                  </div>
                  <div class="row-actions" *ngIf="editingMemberId === member.id">
                    <button (click)="onSaveEditMember(member.id)" class="small">Save</button>
                    <button (click)="cancelEditMember()" class="small secondary">Cancel</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="empty-state" *ngIf="filteredMembers().length === 0">
          <p class="empty-icon" aria-hidden="true">🔍</p>
          <p class="muted">No member matches “{{ memberSearch }}”.</p>
          <button class="secondary" (click)="memberSearch = ''">Clear search</button>
        </div>
      </section>

      <section class="card" *ngIf="members.length === 0">
        <div class="empty-state">
          <p class="empty-icon" aria-hidden="true">👤</p>
          <p class="muted">
            No members in {{ selectedTeam.name }} yet. Capacity is calculated per member, so a team with none
            has nothing to plan.
          </p>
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
        margin: 0 0 var(--space-2);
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

      .form-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: var(--space-3);
      }

      .form-field-wide {
        grid-column: span 2;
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

      .bulk-import {
        margin-top: var(--space-4);
        padding: var(--space-4);
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        background: var(--surface-sunken);
      }

      .bulk-import textarea {
        width: 100%;
        box-sizing: border-box;
        font-family: inherit;
      }

      .import-preview {
        margin-top: var(--space-3);
      }

      .import-rejected {
        background: var(--danger-bg);
        color: var(--danger-fg);
        border-radius: var(--radius-md);
        padding: var(--space-3);
        font-size: var(--text-sm);
      }

      .import-rejected .alert-title {
        margin: 0 0 var(--space-2);
        font-weight: var(--weight-semibold);
      }

      .import-rejected ul {
        margin: 0;
        padding-left: var(--space-5);
      }

      .table-scroll {
        overflow-x: auto;
      }

      tbody th[scope='row'] {
        text-align: left;
        font-weight: var(--weight-semibold);
      }

      .col-actions {
        width: 1%;
        white-space: nowrap;
      }

      .cell-input {
        width: 90px;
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
export class MembersComponent implements OnChanges {
  @Input() members: Member[] = [];
  @Input() selectedTeam: Team | null = null;
  @Input() isBusy = false;

  @Output() createMember = new EventEmitter<CreateMemberEvent>();
  @Output() updateMember = new EventEmitter<UpdateMemberEvent>();
  @Output() deleteMember = new EventEmitter<number>();
  @Output() bulkImport = new EventEmitter<BulkImportMemberLine[]>();
  @Output() navigate = new EventEmitter<string>();

  readonly roles = ['Developer', 'QA', 'Tech Lead', 'Scrum Master', 'Product Owner', 'Designer'];

  newMemberName = '';
  newMemberRole = 'Developer';
  newMemberSkills = '';
  newMemberAllocationPct = 100;
  submitted = false;

  memberSearch = '';
  showBulkImport = false;
  bulkImportText = '';

  editingMemberId: number | null = null;
  editMemberName = '';
  editMemberRole = 'Developer';
  editMemberSkills = '';
  editMemberAllocationPct = 100;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedTeam']) {
      this.editingMemberId = null;
    }
  }

  filteredMembers(): Member[] {
    const query = this.memberSearch.trim().toLowerCase();
    if (!query) {
      return this.members;
    }
    return this.members.filter(
      (member) =>
        member.name.toLowerCase().includes(query) || (member.role ?? '').toLowerCase().includes(query)
    );
  }

  /** Takes the member it is given rather than searching the list for one it already has. */
  skillsOf(member: Member): string[] {
    return (member.skills ?? '')
      .split(',')
      .map((skill) => skill.trim())
      .filter((skill) => skill.length > 0);
  }

  onCreateMember(): void {
    this.submitted = true;
    if (!this.newMemberName.trim()) {
      return;
    }
    this.createMember.emit({
      name: this.newMemberName.trim(),
      allocationPct: this.newMemberAllocationPct,
      role: this.newMemberRole,
      skills: this.newMemberSkills
    });
    this.newMemberName = '';
    this.newMemberSkills = '';
    this.submitted = false;
  }

  startEditMember(member: Member): void {
    this.editingMemberId = member.id;
    this.editMemberName = member.name;
    this.editMemberAllocationPct = Math.round(member.allocationPercent * 100);
    this.editMemberRole = member.role || 'Developer';
    this.editMemberSkills = member.skills ?? '';
  }

  onSaveEditMember(id: number): void {
    if (!this.editMemberName.trim()) {
      return;
    }
    this.updateMember.emit({
      id,
      name: this.editMemberName.trim(),
      allocationPct: this.editMemberAllocationPct,
      role: this.editMemberRole,
      skills: this.editMemberSkills
    });
    this.editingMemberId = null;
  }

  cancelEditMember(): void {
    this.editingMemberId = null;
  }

  /**
   * Parses the pasted text without sending anything.
   *
   * Showing what will and will not import is the point: the previous version filtered
   * unusable lines away in silence, so a single typo quietly cost a member.
   */
  bulkPreview(): BulkImportPreview {
    const valid: BulkImportMemberLine[] = [];
    const rejected: string[] = [];

    this.bulkImportText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .forEach((line) => {
        const parts = line.split(',').map((part) => part.trim());
        const name = parts[0];
        if (!name) {
          rejected.push(line);
          return;
        }
        valid.push({
          name,
          role: parts[1] || 'Developer',
          allocationPct: parts[2] ? Math.max(0, Math.min(100, Number(parts[2]) || 100)) : 100,
          skills: parts.slice(3).join(', ')
        });
      });

    return { valid, rejected };
  }

  onBulkImport(): void {
    const { valid } = this.bulkPreview();
    if (valid.length === 0) {
      return;
    }
    this.bulkImport.emit(valid);
    this.bulkImportText = '';
    this.showBulkImport = false;
  }
}
