import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { DEFAULT_ROUTE } from '../app.routes';

/**
 * Blocks navigation when the user is signed out.
 *
 * It returns false rather than a redirect: every page is guarded, so redirecting to
 * the landing page would only re-enter this guard. The shell renders its sign-in panel
 * whenever there are no credentials, which is what the user sees instead.
 */
export const authGuard: CanActivateFn = () => inject(AuthService).isAuthenticated();

/**
 * Blocks pages that only make sense for a user who can write.
 * A VIEWER reaching one of these would see a page full of disabled controls, so we send
 * them somewhere useful instead.
 */
export const plannerGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isPlanner()) {
    return true;
  }
  return router.createUrlTree([`/${DEFAULT_ROUTE}`]);
};
