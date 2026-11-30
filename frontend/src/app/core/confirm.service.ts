import { Injectable, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';

/** What a confirmation asks, and how seriously it asks it. */
export interface ConfirmRequest {
  title: string;
  message: string;
  /** The verb on the confirming button — "Delete", never "OK". */
  confirmLabel: string;
  cancelLabel?: string;
  /** `danger` colours the confirm button and is the default for anything destructive. */
  tone?: 'danger' | 'primary';
  /** Extra consequence the user might not have thought of. */
  detail?: string;
}

/**
 * One way to ask "are you sure?".
 *
 * The application had three. Teams, members and sprints used a styled dialog in the shell;
 * clearing a burndown, deleting a user, restoring a backup and resetting the daily grid
 * used the browser's own `confirm()`; and deleting a story, risk, retro action, holiday,
 * ceremony or commitment row asked nothing at all — one click and the row was gone.
 *
 * The inconsistency was the real problem. A user cannot learn that some deletes are
 * reversible-by-hesitation and others are immediate, so they either grow cautious about
 * everything or lose work to the one that did not ask.
 *
 * Returns an observable that emits once and completes, so a caller reads as:
 *
 *     this.confirm.ask({...}).subscribe(() => this.actuallyDelete());
 *
 * Declining simply completes without emitting, so the destructive path is never the
 * default one.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly request = signal<ConfirmRequest | null>(null);
  private pending: Subject<void> | null = null;

  /** The dialog component renders whatever is here; null means nothing is open. */
  readonly current = this.request.asReadonly();

  ask(request: ConfirmRequest): Observable<void> {
    // A second question while one is open would strand the first subscriber.
    this.dismissPending();

    const answered = new Subject<void>();
    this.pending = answered;
    this.request.set({ tone: 'danger', cancelLabel: 'Cancel', ...request });
    return answered.asObservable();
  }

  accept(): void {
    const answered = this.pending;
    this.request.set(null);
    this.pending = null;
    answered?.next();
    answered?.complete();
  }

  /** Completing without emitting is what keeps "do nothing" the default outcome. */
  cancel(): void {
    this.dismissPending();
    this.request.set(null);
  }

  private dismissPending(): void {
    this.pending?.complete();
    this.pending = null;
  }
}
