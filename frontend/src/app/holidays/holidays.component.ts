import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CapacityApiService } from '../capacity-api.service';
import { ConfirmService } from '../core/confirm.service';
import { IconButtonComponent } from '../shared/icon-button.component';
import { ApiError } from '../core/error.interceptor';
import { PublicHoliday, Team } from '../models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-holidays',
  standalone: true,
  imports: [CommonModule, FormsModule, IconButtonComponent, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedTeam">
      <p class="muted">Select a team first to manage holidays.</p>
    </section>
    <section class="card" *ngIf="selectedTeam">
      <h2><app-icon name="party" /> Public Holidays — {{ selectedTeam.name }}</h2>
      <p class="muted">
        Holidays apply to all team members and are deducted from sprint capacity automatically. Weekend
        holidays are ignored because they never consume a working day.
      </p>

      <p class="error-text" *ngIf="errorMessage" role="alert">{{ errorMessage }}</p>

      <div class="field-row">
        <label class="grow"
          >Holiday name
          <input [(ngModel)]="newHolidayName" name="newHolidayName" placeholder="Labour Day" />
        </label>
        <label
          >Date
          <input type="date" [(ngModel)]="newHolidayDate" name="newHolidayDate" />
        </label>
        <button (click)="onAddHoliday()" [disabled]="saving">+ Add Holiday</button>
      </div>

      <table *ngIf="holidays.length > 0">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Holiday</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let h of holidays; trackBy: trackById">
            <td>{{ h.date }}</td>
            <td>{{ h.name }}</td>
            <td>
              <app-icon-button
                icon="trash"
                variant="danger"
                [label]="'Delete holiday: ' + h.name"
                tooltip="Delete"
                (action)="onDeleteHoliday(h.id)"
              />
            </td>
          </tr>
        </tbody>
      </table>

      <div class="empty-state" *ngIf="!loading && holidays.length === 0">
        <p class="muted">No holidays defined yet.</p>
      </div>
    </section>
  `
})
export class HolidaysComponent implements OnChanges {
  @Input() selectedTeam: Team | null = null;
  @Output() holidayChanged = new EventEmitter<void>();

  private readonly api = inject(CapacityApiService);
  private readonly confirm = inject(ConfirmService);

  holidays: PublicHoliday[] = [];
  loading = false;
  saving = false;
  errorMessage = '';

  newHolidayName = '';
  newHolidayDate = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedTeam']) {
      this.load();
    }
  }

  trackById(_index: number, holiday: PublicHoliday): number {
    return holiday.id;
  }

  private load(): void {
    if (!this.selectedTeam) {
      this.holidays = [];
      return;
    }
    this.loading = true;
    this.errorMessage = '';
    this.api.listHolidays(this.selectedTeam.id).subscribe({
      next: (holidays) => {
        this.holidays = holidays;
        this.loading = false;
      },
      error: (err: ApiError) => {
        this.holidays = [];
        this.loading = false;
        this.errorMessage = err.message;
      }
    });
  }

  onAddHoliday(): void {
    if (!this.selectedTeam || !this.newHolidayName.trim() || !this.newHolidayDate) {
      this.errorMessage = 'Both a holiday name and a date are required.';
      return;
    }
    this.saving = true;
    this.errorMessage = '';
    this.api
      .addHoliday(this.selectedTeam.id, {
        date: this.newHolidayDate,
        name: this.newHolidayName.trim()
      })
      .subscribe({
        next: (holiday) => {
          this.holidays = [...this.holidays, holiday].sort((a, b) => a.date.localeCompare(b.date));
          this.newHolidayName = '';
          this.newHolidayDate = '';
          this.saving = false;
          // Capacity depends on holidays, so tell the shell to refresh.
          this.holidayChanged.emit();
        },
        error: (err: ApiError) => {
          this.saving = false;
          this.errorMessage = err.message;
        }
      });
  }

  onDeleteHoliday(holidayId: number): void {
    const holiday = this.holidays.find((candidate) => candidate.id === holidayId);
    this.confirm
      .ask({
        title: 'Delete this holiday?',
        message: `“${holiday?.name ?? 'This holiday'}” will no longer be a non-working day.`,
        detail: 'A public holiday removes a working day from every member, so team capacity will rise.',
        confirmLabel: 'Delete holiday'
      })
      .subscribe(() => this.deleteHolidayConfirmed(holidayId));
  }

  private deleteHolidayConfirmed(holidayId: number): void {
    this.api.deleteHoliday(holidayId).subscribe({
      next: () => {
        this.holidays = this.holidays.filter((h) => h.id !== holidayId);
        this.holidayChanged.emit();
      },
      error: (err: ApiError) => {
        this.errorMessage = err.message;
      }
    });
  }
}
