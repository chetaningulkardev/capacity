import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Sprint } from '../models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-export-capacity',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="card">
      <h2><app-icon name="download" /> Export Capacity Reports</h2>
      <p class="muted" *ngIf="!selectedSprint">Select a sprint first.</p>
      <div *ngIf="selectedSprint">
        <p>
          Selected: <strong>{{ selectedSprint.name }}</strong>
        </p>
        <!--
          Two formats because they answer different questions. The CSV is for somebody who
          wants to do their own arithmetic; the PDF is for the person it gets forwarded to,
          who wants the conclusion on one page without opening a spreadsheet.
        -->
        <div class="field-row">
          <button (click)="download.emit()" [disabled]="isBusy">
            <app-icon name="download" /> Download CSV
          </button>
          <button class="secondary" (click)="downloadPdf.emit()" [disabled]="isBusy">
            <app-icon name="file-text" /> Download PDF report
          </button>
        </div>
        <p class="field-hint">
          The PDF covers capacity, commitment health and skill coverage for this sprint.
        </p>
      </div>
    </section>
  `
})
export class ExportCapacityComponent {
  @Input() selectedSprint: Sprint | null = null;
  @Input() isBusy = false;
  @Output() download = new EventEmitter<void>();
  @Output() downloadPdf = new EventEmitter<void>();
}
