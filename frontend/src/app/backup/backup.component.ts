import { Component } from '@angular/core';

@Component({
  selector: 'app-backup',
  standalone: true,
  template: `
    <section class="card">
      <h2>Backup and restore</h2>
      <p class="muted">
        Backup and restore are disabled in this portfolio build because the legacy restore
        operation could replace data across workspaces.
      </p>
    </section>
  `
})
export class BackupComponent {}
