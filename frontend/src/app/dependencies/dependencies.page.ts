import { Component } from '@angular/core';
import { DependenciesComponent } from './dependencies.component';

/** Route container for the dependency board. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-dependencies-page',
  standalone: true,
  imports: [DependenciesComponent],
  template: `<app-dependencies />`
})
export class DependenciesPageComponent {}
