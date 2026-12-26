import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { CaptchaStateService } from '../services/captcha-state.service';

export const resultAccessGuard: CanActivateFn = async () => {
  const service = inject(CaptchaStateService);
  const router = inject(Router);
  if (!await service.refresh()) return router.createUrlTree(['/home']);
  return service.isCompleted() || router.createUrlTree(['/captcha']);
};

export const captchaAccessGuard: CanActivateFn = async () => {
  const service = inject(CaptchaStateService);
  const router = inject(Router);
  if (!await service.refresh()) return router.createUrlTree(['/home']);
  return !service.isCompleted() || router.createUrlTree(['/result']);
};
