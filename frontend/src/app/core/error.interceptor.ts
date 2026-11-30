import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

/**
 * Shape returned by the backend's GlobalExceptionHandler (RFC 7807).
 */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  timestamp?: string;
  errors?: Record<string, string>;
}

/** A normalised error every component can rely on. */
export interface ApiError {
  status: number;
  message: string;
  fieldErrors: Record<string, string>;
  /**
   * Seconds until the caller may retry, from the server's `Retry-After` header.
   *
   * Only the rate limiter sets it. Surfacing it means the sign-in screen can count down
   * the real remaining time instead of inventing a number that is probably wrong.
   */
  retryAfter?: number;
  original: HttpErrorResponse;
}

export function toApiError(error: HttpErrorResponse): ApiError {
  const problem = (error.error ?? {}) as ProblemDetail;

  let message: string;
  if (error.status === 0) {
    message = 'Cannot reach the server. Check that the backend is running.';
  } else if (error.status === 429) {
    message = 'Too many attempts. Please wait before trying again.';
  } else if (error.status === 401) {
    message = 'Your session is not authorised. Please sign in again.';
  } else if (error.status === 403) {
    message = 'You do not have permission to perform this action.';
  } else if (problem.detail) {
    message = problem.detail;
  } else if (problem.title) {
    message = problem.title;
  } else {
    message = error.message || 'An unexpected error occurred.';
  }

  const retryAfter = Number(error.headers?.get('Retry-After'));

  return {
    status: error.status,
    message,
    fieldErrors: problem.errors ?? {},
    retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
    original: error
  };
}

/**
 * Converts every HTTP failure into a consistent {@link ApiError} so components no
 * longer parse raw error payloads.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(catchError((error: HttpErrorResponse) => throwError(() => toApiError(error))));
