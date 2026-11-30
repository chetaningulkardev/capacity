import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-preferences',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="card">
      <h2><app-icon name="settings" /> System Preferences</h2>
      <div class="field-row">
        <label
          >Default Focus<input type="number" min="0.1" max="1" step="0.05" [(ngModel)]="focusFactor"
        /></label>
        <label>Default Hrs/Day<input type="number" min="1" step="0.5" [(ngModel)]="hoursPerDay" /></label>
        <label>Default Working Days<input type="number" min="1" [(ngModel)]="workingDays" /></label>
      </div>
      <button (click)="onSave()"><app-icon name="save" /> Save</button>
    </section>
  `
})
export class PreferencesComponent {
  @Input() set defaultFocusFactor(v: number) {
    this.focusFactor = v;
  }
  @Input() set defaultHoursPerDay(v: number) {
    this.hoursPerDay = v;
  }
  @Input() set defaultWorkingDays(v: number) {
    this.workingDays = v;
  }

  focusFactor = 0.85;
  hoursPerDay = 8;
  workingDays = 10;

  @Output() savePreferences = new EventEmitter<{
    focusFactor: number;
    hoursPerDay: number;
    workingDays: number;
  }>();

  onSave(): void {
    this.savePreferences.emit({
      focusFactor: this.focusFactor,
      hoursPerDay: this.hoursPerDay,
      workingDays: this.workingDays
    });
  }
}
