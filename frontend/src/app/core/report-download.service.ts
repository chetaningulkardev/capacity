import { Injectable, inject } from '@angular/core';
import { CapacityApiService } from '../capacity-api.service';
import { NotificationService } from './notification.service';
import { TeamContextService } from './team-context.service';

/**
 * Downloads the server-generated capacity report.
 *
 * The CSV is built by the server, not assembled here. A browser-side export would be a
 * second implementation of the capacity formula, and the one time this application had two
 * they disagreed.
 */
@Injectable({ providedIn: 'root' })
export class ReportDownloadService {
  private readonly api = inject(CapacityApiService);
  private readonly context = inject(TeamContextService);
  private readonly notifications = inject(NotificationService);

  downloadCapacityCsv(): void {
    const sprintId = this.context.selectedSprintId();
    if (sprintId === null) {
      this.notifications.error('Select a sprint first');
      return;
    }
    this.api.downloadCapacityCsv(sprintId).subscribe({
      next: (blob) => {
        const sprintName = this.context.selectedSprint()?.name ?? `sprint-${sprintId}`;
        this.save(blob, `${slug(sprintName)}-capacity.csv`);
        this.notifications.success('Report downloaded');
      },
      error: () => this.notifications.error('Could not download the report')
    });
  }

  /** Story 7.7 — the same sprint as a one-page PDF. */
  downloadSprintReportPdf(): void {
    const sprintId = this.context.selectedSprintId();
    if (sprintId === null) {
      this.notifications.error('Select a sprint first');
      return;
    }
    this.api.downloadSprintReportPdf(sprintId).subscribe({
      next: (blob) => {
        const sprintName = this.context.selectedSprint()?.name ?? `sprint-${sprintId}`;
        this.save(blob, `${slug(sprintName)}-report.pdf`);
        this.notifications.success('Report downloaded');
      },
      error: () => this.notifications.error('Could not download the report')
    });
  }

  private save(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    // Without this the blob is held for the lifetime of the document, so a user who
    // exports repeatedly leaks a copy of every report they have downloaded.
    window.URL.revokeObjectURL(url);
  }
}

/** A filename the operating system will accept, from a sprint name a user typed. */
function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'sprint'
  );
}
