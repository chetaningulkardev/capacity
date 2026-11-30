import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

/**
 * Attaches the Authorization header to every request aimed at our own API.
 * Replaces the previous approach of building headers by hand in all 22 service methods.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const header = auth.authorizationHeader();

  const isApiRequest = req.url.startsWith(environment.apiBaseUrl) || req.url.startsWith('/api');
  if (!header || !isApiRequest) {
    return next(req);
  }

  return next(req.clone({ setHeaders: { Authorization: header } }));
};
