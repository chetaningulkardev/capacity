import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

/**
 * Retries once with a fresh access token when the old one has expired.
 *
 * Access tokens are deliberately short-lived — thirty minutes — because a token cannot be
 * revoked once issued, so its lifetime is the window an attacker has if one leaks. Without
 * this the trade-off would land on the user: they would be signed out mid-sentence every
 * half hour and told nothing useful about why.
 *
 * Three conditions before retrying, and each one prevents a specific failure:
 *
 *   * only on 401 — a 403 means the token is valid and the user simply may not do this,
 *     and refreshing would not change that;
 *   * never for `/auth/` itself — a failed refresh must not trigger another refresh;
 *   * only when a refresh token exists — otherwise there is nothing to exchange and the
 *     user genuinely does need to sign in again.
 */
export const refreshInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);

  const isApiRequest = req.url.startsWith(environment.apiBaseUrl) || req.url.startsWith('/api');
  const isAuthCall = req.url.includes('/auth/');

  if (!isApiRequest || isAuthCall) {
    return next(req);
  }

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401 || !auth.hasRefreshToken()) {
        return throwError(() => error);
      }

      return auth.refresh().pipe(
        switchMap(() => retryWithFreshToken(req, next, auth)),
        catchError(() => {
          // The refresh token is gone or rejected too: this is a real sign-out, and
          // leaving stale credentials behind would make every later call fail silently.
          auth.clear();
          return throwError(() => error);
        })
      );
    })
  );
};

function retryWithFreshToken(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
  auth: AuthService
): Observable<HttpEvent<unknown>> {
  const header = auth.authorizationHeader();
  // The original request still carries the expired header, so it has to be replaced
  // rather than reused.
  return next(header ? req.clone({ setHeaders: { Authorization: header } }) : req);
}
