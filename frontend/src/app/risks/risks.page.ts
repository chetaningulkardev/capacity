import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TeamContextService } from '../core/team-context.service';
import { RisksComponent } from './risks.component';

/**
 * Route container for the risks page.
 *
 * The page itself stays a presentational component driven by inputs — easy to test, and
 * reusable anywhere. This container is the only piece that knows where the values come
 * from, which is what lets the route be lazy-loaded: neither file is in the initial
 * bundle, because nothing in the shell references them any more.
 */
@Component({
  selector: 'app-risks-page',
  standalone: true,
  imports: [RisksComponent],
  template: `
    <app-risks
      [selectedTeamId]="context.selectedTeamId()"
      [selectedSprint]="context.selectedSprint()"
      (navigate)="goTo($event)"
    />
  `
})
export class RisksPageComponent {
  readonly context = inject(TeamContextService);
  private readonly router = inject(Router);

  goTo(page: string): void {
    void this.router.navigate([`/${page}`]);
  }
}
