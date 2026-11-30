import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { Member, Team } from '../models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-forecast',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="card">
      <h2><app-icon name="crystal-ball" /> Capacity Forecast</h2>
      <div *ngIf="selectedTeam && members.length > 0">
        <p>
          Team: <strong>{{ selectedTeam.name }}</strong> ({{ members.length }} members)
        </p>
        <table>
          <thead>
            <tr>
              <th scope="col">Sprint Length</th>
              <th scope="col">Gross Hours</th>
              <th scope="col">Gross SP</th>
              <th scope="col">Effective ({{ focusFactor * 100 | number: '1.0-0' }}%)</th>
              <th scope="col">Effective SP</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1 week (5 days)</td>
              <td>{{ forecast(5) | number: '1.0-0' }}h</td>
              <td>{{ toSP(forecast(5)) }} SP</td>
              <td>{{ effective(5) | number: '1.0-0' }}h</td>
              <td>{{ toSP(effective(5)) }} SP</td>
            </tr>
            <tr>
              <td>2 weeks (10 days)</td>
              <td>{{ forecast(10) | number: '1.0-0' }}h</td>
              <td>{{ toSP(forecast(10)) }} SP</td>
              <td>{{ effective(10) | number: '1.0-0' }}h</td>
              <td>{{ toSP(effective(10)) }} SP</td>
            </tr>
            <tr>
              <td>3 weeks (15 days)</td>
              <td>{{ forecast(15) | number: '1.0-0' }}h</td>
              <td>{{ toSP(forecast(15)) }} SP</td>
              <td>{{ effective(15) | number: '1.0-0' }}h</td>
              <td>{{ toSP(effective(15)) }} SP</td>
            </tr>
            <tr>
              <td>4 weeks (20 days)</td>
              <td>{{ forecast(20) | number: '1.0-0' }}h</td>
              <td>{{ toSP(forecast(20)) }} SP</td>
              <td>{{ effective(20) | number: '1.0-0' }}h</td>
              <td>{{ toSP(effective(20)) }} SP</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="muted" *ngIf="!selectedTeam">Select a team.</p>
    </section>
  `
})
export class ForecastComponent {
  @Input() selectedTeam: Team | null = null;
  @Input() members: Member[] = [];
  @Input() defaultHoursPerDay = 8;
  @Input() hoursPerSP = 8;
  @Input() focusFactor = 0.85;

  forecast(days: number): number {
    return this.members.reduce((s, m) => s + days * this.defaultHoursPerDay * m.allocationPercent, 0);
  }

  effective(days: number): number {
    return this.forecast(days) * this.focusFactor;
  }

  toSP(hours: number): number {
    return Math.round((hours / this.hoursPerSP) * 2) / 2;
  }
}
