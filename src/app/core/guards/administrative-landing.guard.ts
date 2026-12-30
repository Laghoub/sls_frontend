import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../config/auth/services/auth.service';
import { DIGITIZATION_SECTIONS, EXCELLENCE_SECTIONS, administrativeRouteAccess } from '../admin-module-access';

/** Bare module URLs open the first accessible tab, including for read-only profiles. */
export const administrativeLandingGuard: CanActivateFn = route => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const module = route.routeConfig?.path;
  if (module !== 'numerisation' && module !== 'enquetes-distinctions') return router.createUrlTree(['/access-denied']);
  const sections = module === 'numerisation' ? DIGITIZATION_SECTIONS : EXCELLENCE_SECTIONS;
  const section = Object.keys(sections).find(key => administrativeRouteAccess(auth, '/' + module + '/' + key) === true);
  return section ? router.createUrlTree(['/' + module, section]) : router.createUrlTree(['/access-denied']);
};
