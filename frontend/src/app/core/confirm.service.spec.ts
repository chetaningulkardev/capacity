import { TestBed } from '@angular/core/testing';
import { ConfirmService } from './confirm.service';

/**
 * The service exists to make "are you sure?" mean one thing everywhere. The behaviour
 * worth protecting is that declining does nothing at all — silence has to be the safe
 * outcome, or a future refactor turns a cancelled delete into a real one.
 */
describe('ConfirmService', () => {
  let service: ConfirmService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ConfirmService);
  });

  it('holds nothing open until something is asked', () => {
    expect(service.current()).toBeNull();
  });

  it('emits once when the action is confirmed', () => {
    let confirmed = 0;
    service.ask({ title: 'Delete?', message: 'Gone forever.', confirmLabel: 'Delete' }).subscribe({
      next: () => confirmed++
    });

    service.accept();

    expect(confirmed).toBe(1);
    expect(service.current()).toBeNull();
  });

  it('never emits when the action is declined', () => {
    let confirmed = false;
    let completed = false;
    service.ask({ title: 'Delete?', message: 'Gone forever.', confirmLabel: 'Delete' }).subscribe({
      next: () => (confirmed = true),
      complete: () => (completed = true)
    });

    service.cancel();

    // Completing without emitting is what keeps the destructive path opt-in.
    expect(confirmed).toBeFalse();
    expect(completed).toBeTrue();
    expect(service.current()).toBeNull();
  });

  it('defaults to the danger tone, because it is nearly always a delete', () => {
    service.ask({ title: 'Delete?', message: 'Gone.', confirmLabel: 'Delete' });

    expect(service.current()?.tone).toBe('danger');
    expect(service.current()?.cancelLabel).toBe('Cancel');
  });

  it('keeps an explicit tone and cancel label', () => {
    service.ask({
      title: 'Replace?',
      message: 'Overwrites everything.',
      confirmLabel: 'Replace',
      cancelLabel: 'Keep what I have',
      tone: 'primary'
    });

    expect(service.current()?.tone).toBe('primary');
    expect(service.current()?.cancelLabel).toBe('Keep what I have');
  });

  it('does not strand the first subscriber when a second question arrives', () => {
    let firstConfirmed = false;
    let firstCompleted = false;
    service.ask({ title: 'First', message: '...', confirmLabel: 'Go' }).subscribe({
      next: () => (firstConfirmed = true),
      complete: () => (firstCompleted = true)
    });

    let secondConfirmed = false;
    service.ask({ title: 'Second', message: '...', confirmLabel: 'Go' }).subscribe({
      next: () => (secondConfirmed = true)
    });
    service.accept();

    // The first question is closed unanswered; only the visible one can be confirmed.
    expect(firstConfirmed).toBeFalse();
    expect(firstCompleted).toBeTrue();
    expect(secondConfirmed).toBeTrue();
  });
});
