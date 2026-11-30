import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { SprintCapacity } from '../models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-member-capacity',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="card" *ngIf="!selectedSprintId">
      <p class="muted">Select a team and sprint to view member capacity.</p>
    </section>
    <section class="card" *ngIf="selectedSprintId && capacity">
      <h2><app-icon name="user" /> Individual Member Capacity</h2>
      <div class="member-card-grid">
        <div class="member-card" *ngFor="let m of capacity.memberCapacities">
          <h3>{{ m.memberName }}</h3>
          <div class="member-stat">
            <span>Gross:</span> <strong>{{ m.grossHours }}h</strong>
          </div>
          <div class="member-stat">
            <span>Gross SP:</span> <strong>{{ toSP(m.grossHours) }} SP</strong>
          </div>
          <div class="member-stat">
            <span>🏖️ Leave:</span> <strong>{{ m.leaveHours }}h</strong>
          </div>
          <div class="member-stat">
            <span>🎓 Training:</span> <strong>{{ m.trainingHours }}h</strong>
          </div>
          <div class="member-stat">
            <span>🎤 Ceremony:</span> <strong>{{ m.ceremonyHours }}h</strong>
          </div>
          <hr />
          <div class="member-stat highlight">
            <span>Effective:</span> <strong>{{ m.effectiveHours }}h</strong>
          </div>
          <div class="member-stat highlight">
            <span>Available SP:</span> <strong>{{ toSP(m.effectiveHours) }} SP</strong>
          </div>
        </div>
      </div>
    </section>
  `
})
export class MemberCapacityComponent {
  @Input() selectedSprintId: number | null = null;
  @Input() capacity: SprintCapacity | null = null;
  @Input() hoursPerSP = 8;

  toSP(hours: number): number {
    return Math.round((hours / this.hoursPerSP) * 2) / 2;
  }
}
