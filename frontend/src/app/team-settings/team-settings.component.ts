import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Team, TeamSettings } from '../models';
import { CapacityApiService } from '../capacity-api.service';
import { NotificationService } from '../core/notification.service';
import { IconComponent } from '../shared/icon.component';

/**
 * A team's planning defaults.
 *
 * These were global browser preferences, so two planners could derive different numbers
 * from identical server data. They belong to the team and are stored with it now.
 */
@Component({
  selector: 'app-team-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="card">
      <p class="muted" *ngIf="!selectedTeam">Select a team first.</p>
      <div *ngIf="selectedTeam">
        <h2><app-icon name="users" /> Team Settings: {{ selectedTeam.name }}</h2>
        <p>
          Members: <strong>{{ membersCount }}</strong>
        </p>
        <p>
          Sprints: <strong>{{ sprintsCount }}</strong>
        </p>

        <h3>Planning defaults</h3>
        <p class="muted small">
          Used when creating a sprint for this team. Shared by everyone, not stored in your browser.
        </p>
        <div class="field-row" *ngIf="settings">
          <label
            >Focus factor<input
              type="number"
              min="0.05"
              max="1"
              step="0.05"
              [(ngModel)]="settings.focusFactor"
          /></label>
          <label
            >Hours / day<input type="number" min="0.5" step="0.5" [(ngModel)]="settings.hoursPerDay"
          /></label>
          <label>Working days<input type="number" min="1" [(ngModel)]="settings.workingDays" /></label>
          <label
            >Hours / story point<input
              type="number"
              min="0.5"
              step="0.5"
              [(ngModel)]="settings.hoursPerPoint"
          /></label>
        </div>
        <button (click)="save()" [disabled]="!settings || saving">
          <app-icon name="save" /> Save defaults
        </button>

        <hr style="margin: 16px 0;" />
        <button (click)="deleteTeam.emit(selectedTeam.id)" class="danger">🗑️ Delete Team</button>
      </div>
    </section>
  `
})
export class TeamSettingsComponent implements OnChanges {
  private readonly api = inject(CapacityApiService);
  private readonly notifications = inject(NotificationService);

  @Input() selectedTeam: Team | null = null;
  @Input() membersCount = 0;
  @Input() sprintsCount = 0;

  @Output() deleteTeam = new EventEmitter<number>();
  /** Raised after a save so the shell can use the new defaults for the next sprint. */
  @Output() settingsSaved = new EventEmitter<TeamSettings>();

  settings: TeamSettings | null = null;
  saving = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedTeam']) {
      this.load();
    }
  }

  private load(): void {
    this.settings = null;
    if (!this.selectedTeam) {
      return;
    }
    // Never 404s: a team that has never saved settings gets the documented defaults.
    this.api.getTeamSettings(this.selectedTeam.id).subscribe({
      next: (settings) => (this.settings = settings),
      error: () => this.notifications.error('Could not load the team settings')
    });
  }

  save(): void {
    if (!this.selectedTeam || !this.settings) {
      return;
    }
    this.saving = true;
    const { focusFactor, hoursPerDay, workingDays, hoursPerPoint } = this.settings;
    this.api
      .saveTeamSettings(this.selectedTeam.id, { focusFactor, hoursPerDay, workingDays, hoursPerPoint })
      .subscribe({
        next: (saved) => {
          this.saving = false;
          this.settings = saved;
          this.notifications.success('Team defaults saved');
          this.settingsSaved.emit(saved);
        },
        error: () => (this.saving = false)
      });
  }
}
