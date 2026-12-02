import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Api } from './api';

@Injectable({ providedIn: 'root' })
export class Auth {
  private api = inject(Api);
  readonly authenticated = signal<boolean | null>(null);

  async check(): Promise<boolean> {
    if (this.authenticated() === null) {
      try {
        this.authenticated.set((await this.api.me()).authenticated);
      } catch {
        this.authenticated.set(false);
      }
    }
    return this.authenticated()!;
  }

  async login(password: string) {
    await this.api.login(password);
    this.authenticated.set(true);
  }

  async logout() {
    await this.api.logout().catch(() => {});
    this.authenticated.set(false);
  }
}

export const authGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router); // inject before any await (injection context)
  return (await auth.check()) || router.parseUrl('/login');
};

/** Any 401 from the API (other than login itself) bounces to /login. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const auth = inject(Auth);
  return next(req).pipe(
    catchError((e) => {
      if (e instanceof HttpErrorResponse && e.status === 401 && !req.url.includes('/auth/')) {
        auth.authenticated.set(false);
        router.navigateByUrl('/login');
      }
      return throwError(() => e);
    }),
  );
};
