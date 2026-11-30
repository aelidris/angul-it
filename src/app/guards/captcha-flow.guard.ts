import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { CaptchaStateService } from '../services/captcha-state.service';

export const resultAccessGuard: CanActivateFn = () =>
  inject(CaptchaStateService).isCompleted() || inject(Router).createUrlTree(['/captcha']);

export const captchaAccessGuard: CanActivateFn = () =>
  !inject(CaptchaStateService).isCompleted() || inject(Router).createUrlTree(['/result']);
