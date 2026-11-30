import { TestBed } from '@angular/core/testing';
import { ToastComponent } from './toast.component';
import { NotificationService } from '../core/notification.service';

/**
 * There was no renderer for `NotificationService` at all. Eight components raised 26
 * toasts between them and none of them ever appeared, because the shell rendered its own
 * separate message pair instead. These specs exist so that cannot silently return.
 */
describe('ToastComponent', () => {
  let notifications: NotificationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ToastComponent] }).compileComponents();
    notifications = TestBed.inject(NotificationService);
  });

  function render() {
    const fixture = TestBed.createComponent(ToastComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('shows nothing when there is nothing to say', () => {
    const fixture = render();
    expect(fixture.nativeElement.querySelector('.toast')).toBeNull();
  });

  it('renders a success message raised from anywhere in the application', () => {
    const fixture = render();

    notifications.success('Password changed');
    fixture.detectChanges();

    const toast = fixture.nativeElement.querySelector('.toast');
    expect(toast.textContent).toContain('Password changed');
    expect(toast.classList).toContain('toast-success');
  });

  it('distinguishes an error from a success', () => {
    const fixture = render();

    notifications.error('Could not save');
    fixture.detectChanges();

    const toast = fixture.nativeElement.querySelector('.toast');
    expect(toast.classList).toContain('toast-error');
    expect(toast.classList).not.toContain('toast-success');
  });

  it('announces politely rather than interrupting a screen reader', () => {
    const fixture = render();
    notifications.success('Saved');
    fixture.detectChanges();

    const toast = fixture.nativeElement.querySelector('.toast');
    expect(toast.getAttribute('role')).toBe('status');
    expect(toast.getAttribute('aria-live')).toBe('polite');
  });

  it('can be dismissed', () => {
    const fixture = render();
    notifications.success('Saved');
    fixture.detectChanges();

    fixture.nativeElement.querySelector('.close-btn').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.toast')).toBeNull();
  });
});
