import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap, throwError } from 'rxjs';
import { CapacityApiService } from '../capacity-api.service';
import { CurrentUser, TokenResponse } from '../models';

const STORAGE_KEY = 'capacity-management.auth';

/** Remembering the username is a convenience; the password is never stored here. */
const REMEMBERED_USERNAME_KEY = 'capacity-management.username';

/** Mirrors the backend roles. PLANNER can write; VIEWER is read-only. */
export type UserRole = 'PLANNER' | 'VIEWER';

export interface StoredCredentials {
  username: string;
  /** Bearer access token. Named `token` because that is what the interceptor sends. */
  token: string;
  /** Exchanged for a new access token when the short-lived one expires. */
  refreshToken?: string;
  role: UserRole;
}

/**
 * Single owner of the user's credentials.
 *
 * The token is kept here (and mirrored to sessionStorage so a page refresh does not
 * log the user out) rather than being threaded through every API call. The
 * `authInterceptor` is the only consumer of the token itself.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(CapacityApiService);
  private readonly credentials = signal<StoredCredentials | null>(this.restore());

  /** Current username, or empty string when signed out. */
  readonly username = () => this.credentials()?.username ?? '';

  readonly role = (): UserRole | null => this.credentials()?.role ?? null;

  readonly isAuthenticated = () => this.credentials() !== null;

  /** True when the current user is allowed to perform write operations. */
  readonly isPlanner = () => this.credentials()?.role === 'PLANNER';

  setCredentials(username: string, password: string, role: UserRole = 'PLANNER'): void {
    if (!username) {
      this.clear();
      return;
    }
    const token = btoa(`${username}:${password}`);
    const next: StoredCredentials = { username, token, role };
    this.credentials.set(next);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  /**
   * Signs in and stores the tokens the server issued.
   *
   * The password is sent once, to this one endpoint, and never again: every later request
   * carries a short-lived bearer token. Under HTTP Basic the password went out with every
   * single call, so it was replayed hundreds of times a session and each one was another
   * chance to leak it into a log or a proxy.
   *
   * Nothing is stored until the server answers, so a rejected attempt cannot leave a
   * credential behind that makes every later request fail.
   */
  signIn(username: string, password: string): Observable<CurrentUser> {
    return this.api.login(username, password).pipe(
      tap((tokens) => this.storeTokens(tokens)),
      map((tokens) => ({
        username: tokens.username,
        roles: tokens.roles,
        canWrite: tokens.canWrite
      }))
    );
  }

  /**
   * Exchanges the refresh token for a new access token.
   *
   * The role comes back from the server rather than being carried in the refresh token,
   * so a demotion takes effect here instead of lingering until the next sign-in.
   */
  refresh(): Observable<TokenResponse> {
    const refreshToken = this.credentials()?.refreshToken;
    if (!refreshToken) {
      return throwError(() => new Error('No refresh token'));
    }
    return this.api.refreshToken(refreshToken).pipe(tap((tokens) => this.storeTokens(tokens)));
  }

  private storeTokens(tokens: TokenResponse): void {
    const next: StoredCredentials = {
      username: tokens.username,
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      role: tokens.role
    };
    this.credentials.set(next);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  /** The last username that signed in successfully, when the user asked us to keep it. */
  rememberedUsername(): string {
    return localStorage.getItem(REMEMBERED_USERNAME_KEY) ?? '';
  }

  rememberUsername(username: string, remember: boolean): void {
    if (remember && username) {
      localStorage.setItem(REMEMBERED_USERNAME_KEY, username);
    } else {
      localStorage.removeItem(REMEMBERED_USERNAME_KEY);
    }
  }

  /** Applies the role resolved from `/api/me` without rebuilding (and losing) the token. */
  setRole(role: UserRole): void {
    const current = this.credentials();
    if (!current) {
      return;
    }
    const next: StoredCredentials = { ...current, role };
    this.credentials.set(next);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  /** Raw value for the `Authorization` header, or null when signed out. */
  authorizationHeader(): string | null {
    const current = this.credentials();
    return current ? `Bearer ${current.token}` : null;
  }

  hasRefreshToken(): boolean {
    return !!this.credentials()?.refreshToken;
  }

  clear(): void {
    this.credentials.set(null);
    sessionStorage.removeItem(STORAGE_KEY);
  }

  private restore(): StoredCredentials | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as StoredCredentials;
      if (!parsed?.username || !parsed?.token) {
        return null;
      }
      return { ...parsed, role: parsed.role ?? 'PLANNER' };
    } catch {
      return null;
    }
  }
}
