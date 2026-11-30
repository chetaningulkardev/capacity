import { Injectable, computed, signal } from '@angular/core';

/**
 * Tracks in-flight HTTP requests so the shell can show a global progress bar
 * without every caller toggling a boolean by hand.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly pending = signal(0);

  readonly isLoading = computed(() => this.pending() > 0);

  start(): void {
    this.pending.update((count) => count + 1);
  }

  stop(): void {
    this.pending.update((count) => Math.max(0, count - 1));
  }
}
