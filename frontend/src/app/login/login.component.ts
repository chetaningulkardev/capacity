import { CommonModule } from '@angular/common';
import { Component, EventEmitter, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { ApiError } from '../core/error.interceptor';

/**
 * The sign-in screen.
 *
 * It replaces a three-field row wedged into the shell that had no labels bound to their
 * inputs, no way to reveal a typed password, and no distinction between "wrong password",
 * "you are rate limited" and "the server is down". That last gap mattered most: a `429`
 * looked identical to a bad password, so the natural response was to keep trying — which
 * is exactly what keeps the block alive.
 *
 * Everything here serves one goal: when sign-in fails, the person should know why and
 * what to do next.
 */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-page">
      <div class="login-card">
        <!-- Decoration. Hidden on narrow screens, where it would push the form off-screen. -->
        <aside class="login-brand" aria-hidden="true">
          <div class="brand-mark">📊</div>
          <h1>Capacity Management</h1>
          <p>Sprint capacity planning that agrees with itself.</p>
          <ul>
            <li>Capacity derived from real leave, ceremonies and holidays</li>
            <li>Commitment checked against the capacity behind it</li>
            <li>Every change attributed, in a trail nobody can edit</li>
          </ul>
        </aside>

        <main class="login-form-panel">
          <header>
            <h2 id="login-heading">Sign in</h2>
            <p class="muted">Sign in to Capacity Management.</p>
          </header>

          <!--
            A real form: Enter submits, and password managers recognise it well enough to
            offer saved credentials.
          -->
          <form (ngSubmit)="submit()" novalidate aria-labelledby="login-heading">
            <!-- One place for whatever went wrong, announced rather than only shown. -->
            <div class="login-alert" *ngIf="errorMessage" role="alert">
              <span class="alert-icon" aria-hidden="true">{{ blockedSeconds > 0 ? '⏳' : '⚠️' }}</span>
              <div>
                <p class="alert-title">{{ errorMessage }}</p>
                <p class="alert-detail" *ngIf="errorDetail">{{ errorDetail }}</p>
              </div>
            </div>

            <div class="login-field">
              <label for="login-username">Username</label>
              <input
                id="login-username"
                name="username"
                type="text"
                autocomplete="username"
                spellcheck="false"
                autocapitalize="none"
                [(ngModel)]="username"
                [disabled]="busy || blockedSeconds > 0"
                [attr.aria-invalid]="showUsernameError() ? 'true' : null"
                [attr.aria-describedby]="showUsernameError() ? 'login-username-error' : null"
                (blur)="usernameTouched = true"
              />
              <p class="field-error" id="login-username-error" *ngIf="showUsernameError()">
                Enter your username.
              </p>
            </div>

            <div class="login-field">
              <label for="login-password">Password</label>
              <div class="password-wrap">
                <input
                  id="login-password"
                  name="password"
                  [type]="passwordVisible ? 'text' : 'password'"
                  autocomplete="current-password"
                  [(ngModel)]="password"
                  [disabled]="busy || blockedSeconds > 0"
                  [attr.aria-invalid]="showPasswordError() ? 'true' : null"
                  [attr.aria-describedby]="describedByForPassword()"
                  (blur)="passwordTouched = true"
                  (keyup)="detectCapsLock($event)"
                  (keydown)="detectCapsLock($event)"
                />
                <!--
                  A real button rather than an icon with a click handler: reachable by
                  keyboard, and its state is announced instead of implied by the glyph.
                -->
                <button
                  type="button"
                  class="password-toggle"
                  (click)="togglePasswordVisibility()"
                  [attr.aria-pressed]="passwordVisible"
                  [attr.aria-label]="passwordVisible ? 'Hide password' : 'Show password'"
                  [disabled]="busy || blockedSeconds > 0"
                >
                  {{ passwordVisible ? '🙈' : '👁️' }}
                </button>
              </div>
              <p class="field-error" id="login-password-error" *ngIf="showPasswordError()">
                Enter your password.
              </p>
              <!-- The single most common cause of a password that "should work". -->
              <p class="field-hint" id="login-capslock" *ngIf="capsLockOn" role="status">
                ⇪ Caps Lock is on.
              </p>
            </div>

            <div class="login-options">
              <label class="checkbox" for="login-remember">
                <input id="login-remember" name="remember" type="checkbox" [(ngModel)]="rememberMe" />
                <span>Remember my username</span>
              </label>
            </div>

            <button type="submit" class="login-submit" [disabled]="busy || blockedSeconds > 0">
              <span class="spinner" *ngIf="busy" aria-hidden="true"></span>
              {{ submitLabel() }}
            </button>

            <p class="login-help muted small">
              Forgotten your password? A planner can reset it from the Access Control page.
            </p>
          </form>
        </main>
      </div>
    </div>
  `,
  styles: [
    `
      .login-page {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: radial-gradient(circle at top, #e0e7ff 0%, var(--bg) 40%, #f8fafc 100%);
        box-sizing: border-box;
      }

      .login-card {
        display: grid;
        grid-template-columns: 1.1fr 1fr;
        width: min(920px, 100%);
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: 16px;
        overflow: hidden;
        box-shadow: 0 18px 48px rgba(15, 23, 42, 0.12);
      }

      .login-brand {
        padding: 40px 36px;
        background: linear-gradient(150deg, var(--primary) 0%, var(--primary-strong) 100%);
        color: #ffffff;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 12px;
      }

      .brand-mark {
        font-size: 2.4rem;
      }

      .login-brand h1 {
        margin: 0;
        font-size: 1.7rem;
        letter-spacing: -0.02em;
      }

      .login-brand p {
        margin: 0;
        opacity: 0.9;
      }

      .login-brand ul {
        margin: 12px 0 0;
        padding-left: 18px;
        line-height: 1.7;
        opacity: 0.92;
        font-size: 0.92rem;
      }

      .login-form-panel {
        padding: 40px 36px;
      }

      .login-form-panel header {
        margin-bottom: 22px;
      }

      .login-form-panel h2 {
        margin: 0 0 4px;
        font-size: 1.5rem;
      }

      .login-field {
        margin-bottom: 18px;
      }

      .login-field label {
        display: block;
        margin-bottom: 6px;
        font-weight: 600;
        font-size: 0.92rem;
      }

      .login-field input[type='text'],
      .login-field input[type='password'] {
        width: 100%;
        box-sizing: border-box;
        padding: 11px 12px;
        font-size: 1rem;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--card);
        color: var(--text);
      }

      .login-field input:focus-visible,
      .password-toggle:focus-visible,
      .login-submit:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 1px;
      }

      /* Colour is a second signal; the message underneath is the one that explains. */
      .login-field input[aria-invalid='true'] {
        border-color: var(--error-text);
      }

      .password-wrap {
        position: relative;
        display: flex;
      }

      .password-wrap input {
        padding-right: 44px;
      }

      .password-toggle {
        position: absolute;
        right: 4px;
        top: 50%;
        transform: translateY(-50%);
        background: transparent;
        border: none;
        font-size: 1.05rem;
        cursor: pointer;
        padding: 6px 8px;
        border-radius: 6px;
        color: inherit;
      }

      .field-error {
        margin: 6px 0 0;
        color: var(--error-text);
        font-size: 0.85rem;
      }

      .field-hint {
        margin: 6px 0 0;
        color: var(--muted);
        font-size: 0.85rem;
      }

      .login-options {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 20px;
      }

      .checkbox {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.9rem;
        font-weight: 500;
        cursor: pointer;
      }

      .checkbox input {
        width: 16px;
        height: 16px;
      }

      .login-submit {
        width: 100%;
        padding: 12px;
        font-size: 1rem;
        font-weight: 600;
        border: none;
        border-radius: 8px;
        background: var(--primary);
        color: #ffffff;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
      }

      .login-submit:hover:not(:disabled) {
        background: var(--primary-strong);
      }

      .login-submit:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }

      .login-alert {
        display: flex;
        gap: 10px;
        padding: 12px 14px;
        margin-bottom: 18px;
        border-radius: 8px;
        background: var(--error-bg);
        color: var(--error-text);
      }

      .alert-title {
        margin: 0;
        font-weight: 600;
        font-size: 0.92rem;
      }

      .alert-detail {
        margin: 4px 0 0;
        font-size: 0.85rem;
        opacity: 0.9;
      }

      .login-help {
        margin: 16px 0 0;
        text-align: center;
      }

      .spinner {
        width: 15px;
        height: 15px;
        border: 2px solid rgba(255, 255, 255, 0.4);
        border-top-color: #ffffff;
        border-radius: 50%;
        animation: spin 0.7s linear infinite;
      }

      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }

      /* The brand panel is decoration; on a phone the form has to come first. */
      @media (max-width: 760px) {
        .login-card {
          grid-template-columns: 1fr;
        }

        .login-brand {
          display: none;
        }

        .login-form-panel {
          padding: 28px 22px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .spinner {
          animation: none;
        }
      }
    `
  ]
})
export class LoginComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);

  /** Raised once the server has accepted the credentials, never before. */
  @Output() signedIn = new EventEmitter<string>();

  username = '';
  password = '';
  rememberMe = false;
  passwordVisible = false;
  capsLockOn = false;
  busy = false;

  usernameTouched = false;
  passwordTouched = false;
  submitted = false;

  errorMessage = '';
  errorDetail = '';

  /** Seconds left on a rate-limit block; 0 when not blocked. */
  blockedSeconds = 0;

  private countdown?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    this.username = this.auth.rememberedUsername();
    this.rememberMe = this.username.length > 0;
    // A returning user lands on the password; a new one on the username.
    queueMicrotask(() => this.focusField(this.username ? 'login-password' : 'login-username'));
  }

  ngOnDestroy(): void {
    clearInterval(this.countdown);
  }

  submitLabel(): string {
    if (this.blockedSeconds > 0) {
      return `Try again in ${this.blockedSeconds}s`;
    }
    return this.busy ? 'Signing in…' : 'Sign in';
  }

  showUsernameError(): boolean {
    return (this.usernameTouched || this.submitted) && !this.username.trim();
  }

  showPasswordError(): boolean {
    return (this.passwordTouched || this.submitted) && !this.password;
  }

  /** Only points at text that is actually on screen, so a screen reader is not sent hunting. */
  describedByForPassword(): string | null {
    const ids = [
      this.showPasswordError() ? 'login-password-error' : null,
      this.capsLockOn ? 'login-capslock' : null
    ].filter((id): id is string => id !== null);
    return ids.length > 0 ? ids.join(' ') : null;
  }

  togglePasswordVisibility(): void {
    this.passwordVisible = !this.passwordVisible;
  }

  detectCapsLock(event: KeyboardEvent): void {
    // Undefined on some synthetic events, so guard rather than assume.
    if (typeof event.getModifierState === 'function') {
      this.capsLockOn = event.getModifierState('CapsLock');
    }
  }

  submit(): void {
    this.submitted = true;
    this.errorMessage = '';
    this.errorDetail = '';

    if (!this.username.trim() || !this.password) {
      // The field messages already say what is missing; moving focus is what stops a
      // keyboard user having to hunt for it.
      this.focusField(!this.username.trim() ? 'login-username' : 'login-password');
      return;
    }

    const username = this.username.trim();
    const password = this.password;
    this.busy = true;

    this.auth.signIn(username, password).subscribe({
      next: () => {
        this.busy = false;
        this.clearPassword();
        this.auth.rememberUsername(username, this.rememberMe);
        this.signedIn.emit(username);
      },
      error: (err: ApiError) => {
        this.busy = false;
        this.clearPassword();
        this.applyError(err);
      }
    });
  }

  /**
   * Turns a failure into something the person can act on.
   *
   * The three cases need different answers: a wrong password means try again, a block
   * means stop trying, and an unreachable server means it is not their fault at all.
   * Telling them apart is the entire reason this method exists.
   */
  private applyError(err: ApiError): void {
    const status = err?.status;

    if (status === 429) {
      this.errorMessage = 'Too many failed attempts.';
      this.errorDetail =
        'Sign-in is paused for a few minutes. Waiting is the only fix — further attempts will not work.';
      this.startCountdown(err?.retryAfter ?? 300);
      return;
    }

    if (status === 401 || status === 403) {
      this.errorMessage = 'That username or password is not correct.';
      this.errorDetail = 'Check for typos, and whether Caps Lock is on.';
      this.focusField('login-password');
      return;
    }

    if (!status) {
      this.errorMessage = 'Cannot reach the server.';
      this.errorDetail = 'Check your connection, then try again.';
      return;
    }

    this.errorMessage = 'Sign-in failed.';
    this.errorDetail = err?.message || 'Please try again in a moment.';
  }

  private startCountdown(seconds: number): void {
    this.blockedSeconds = Math.ceil(seconds);
    clearInterval(this.countdown);
    this.countdown = setInterval(() => {
      this.blockedSeconds -= 1;
      if (this.blockedSeconds <= 0) {
        clearInterval(this.countdown);
        this.blockedSeconds = 0;
        this.errorMessage = '';
        this.errorDetail = '';
      }
    }, 1000);
  }

  /** A failed attempt must not leave the password on screen, revealed or otherwise. */
  private clearPassword(): void {
    this.password = '';
    this.passwordVisible = false;
    this.passwordTouched = false;
  }

  private focusField(id: string): void {
    document.getElementById(id)?.focus();
  }
}
