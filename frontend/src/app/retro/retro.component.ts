import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CapacityApiService } from '../capacity-api.service';
import { ConfirmService } from '../core/confirm.service';
import { IconButtonComponent } from '../shared/icon-button.component';
import { ApiError } from '../core/error.interceptor';
import { RetroAction, Sprint } from '../models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-retro',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedSprint">
      <p class="muted">Select a team & sprint to manage retro actions.</p>
    </section>
    <section class="card" *ngIf="selectedSprint">
      <h2><app-icon name="refresh" /> Retrospective Action Items — {{ selectedSprint.name }}</h2>
      <p class="muted">
        Track follow-through on retro outcomes. Stored on the server, so actions carry across sprints and
        devices.
      </p>

      <p class="error-text" *ngIf="errorMessage" role="alert">{{ errorMessage }}</p>

      <div class="field-row">
        <label class="grow"
          >Action item
          <input
            [(ngModel)]="newRetroAction"
            name="newRetroAction"
            placeholder="Improve PR review SLA to 4 hours"
          />
        </label>
        <label
          >Owner
          <input [(ngModel)]="newRetroOwner" name="newRetroOwner" placeholder="@alice" />
        </label>
        <label
          >Category
          <select [(ngModel)]="newRetroCategory" name="newRetroCategory">
            <option value="went-well">Went Well (continue)</option>
            <option value="improve">Improve</option>
            <option value="stop">Stop</option>
          </select>
        </label>
        <button (click)="addAction()" [disabled]="saving">+ Add</button>
      </div>

      <h3>Action Items</h3>
      <table *ngIf="actions.length > 0">
        <thead>
          <tr>
            <th scope="col"></th>
            <th scope="col">Item</th>
            <th scope="col">Category</th>
            <th scope="col">Owner</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let a of actions; trackBy: trackById" [class.done]="a.done">
            <td>
              <input
                type="checkbox"
                [checked]="a.done"
                (change)="toggleDone(a, $event)"
                [attr.aria-label]="'Mark done: ' + a.item"
              />
            </td>
            <td>
              <span [class.strike]="a.done">{{ a.item }}</span>
            </td>
            <td>
              <span class="status-badge" [ngClass]="'retro-' + a.category">{{ a.category }}</span>
            </td>
            <td>{{ a.owner }}</td>
            <td>
              <app-icon-button
                icon="trash"
                variant="danger"
                [label]="'Delete action: ' + a.item"
                tooltip="Delete"
                (action)="deleteAction(a.id)"
              />
            </td>
          </tr>
        </tbody>
      </table>

      <div class="empty-state" *ngIf="!loading && actions.length === 0">
        <p class="muted">No retro actions logged yet.</p>
      </div>
    </section>
  `
})
export class RetroComponent implements OnChanges {
  @Input() selectedSprint: Sprint | null = null;
  @Output() actionAdded = new EventEmitter<string>();

  private readonly api = inject(CapacityApiService);
  private readonly confirm = inject(ConfirmService);

  actions: RetroAction[] = [];
  loading = false;
  saving = false;
  errorMessage = '';

  newRetroAction = '';
  newRetroOwner = '';
  newRetroCategory: 'went-well' | 'improve' | 'stop' = 'improve';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedSprint']) {
      this.load();
    }
  }

  trackById(_index: number, action: RetroAction): number {
    return action.id;
  }

  private load(): void {
    if (!this.selectedSprint) {
      this.actions = [];
      return;
    }
    this.loading = true;
    this.errorMessage = '';
    this.api.listRetroActions(this.selectedSprint.id).subscribe({
      next: (actions) => {
        this.actions = actions;
        this.loading = false;
      },
      error: (err: ApiError) => {
        this.actions = [];
        this.loading = false;
        this.errorMessage = err.message;
      }
    });
  }

  addAction(): void {
    if (!this.selectedSprint || !this.newRetroAction.trim()) {
      this.errorMessage = 'Action item is required.';
      return;
    }
    this.saving = true;
    this.errorMessage = '';
    this.api
      .addRetroAction(this.selectedSprint.id, {
        item: this.newRetroAction.trim(),
        category: this.newRetroCategory,
        owner: this.newRetroOwner.trim() || 'Unassigned',
        done: false
      })
      .subscribe({
        next: (action) => {
          this.actions = [...this.actions, action];
          this.actionAdded.emit(action.item);
          this.newRetroAction = '';
          this.newRetroOwner = '';
          this.saving = false;
        },
        error: (err: ApiError) => {
          this.saving = false;
          this.errorMessage = err.message;
        }
      });
  }

  toggleDone(action: RetroAction, event: Event): void {
    const checkbox = event.target as HTMLInputElement;
    this.api
      .updateRetroAction(action.id, {
        item: action.item,
        category: action.category,
        owner: action.owner,
        done: !action.done
      })
      .subscribe({
        next: (updated) => {
          this.actions = this.actions.map((a) => (a.id === updated.id ? updated : a));
        },
        error: (err: ApiError) => {
          this.errorMessage = err.message;
          // [checked] is bound to an unchanged value, so Angular will not undo the flip
          // the browser just made: put the checkbox back to what the server still holds.
          checkbox.checked = action.done;
        }
      });
  }

  deleteAction(id: number): void {
    const action = this.actions.find((candidate) => candidate.id === id);
    this.confirm
      .ask({
        title: 'Delete this retro action?',
        message: `“${action?.item ?? 'This action'}” will be removed.`,
        confirmLabel: 'Delete action'
      })
      .subscribe(() => this.deleteActionConfirmed(id));
  }

  private deleteActionConfirmed(id: number): void {
    this.api.deleteRetroAction(id).subscribe({
      next: () => {
        this.actions = this.actions.filter((a) => a.id !== id);
      },
      error: (err: ApiError) => {
        this.errorMessage = err.message;
      }
    });
  }
}
