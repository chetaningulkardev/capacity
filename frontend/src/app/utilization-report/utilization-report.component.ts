import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { SprintCapacity } from '../models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-utilization-report',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="card">
      <h2><app-icon name="chart-bar" /> Utilization Report</h2>
      <div class="kpi-grid" *ngIf="capacity">
        <div class="kpi">
          <p class="kpi-title">Utilization Rate</p>
          <p class="kpi-value">{{ utilizationRate() | number: '1.0-1' }}%</p>
        </div>
        <div class="kpi">
          <p class="kpi-title">Capacity Lost</p>
          <p class="kpi-value">
            {{ capacity.totalGrossHours - capacity.totalEffectiveHours | number: '1.0-1' }}h
          </p>
        </div>
        <div class="kpi">
          <p class="kpi-title">Members</p>
          <p class="kpi-value">{{ capacity.memberCapacities.length }}</p>
        </div>
      </div>
      <p class="muted" *ngIf="!capacity">Select a sprint.</p>
    </section>
  `
})
export class UtilizationReportComponent {
  @Input() capacity: SprintCapacity | null = null;

  utilizationRate(): number {
    if (!this.capacity || this.capacity.totalGrossHours === 0) return 0;
    return (this.capacity.totalEffectiveHours / this.capacity.totalGrossHours) * 100;
  }
}
