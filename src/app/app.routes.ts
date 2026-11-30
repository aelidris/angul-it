import { Routes } from '@angular/router';
import { HomeComponent } from './components/home/home.component';
import { CaptchaComponent } from './components/captcha/captcha.component';
import { ResultComponent } from './components/result/result.component';
import { captchaAccessGuard, resultAccessGuard } from './guards/captcha-flow.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: 'home', title: 'Angul-It', component: HomeComponent },
  { path: 'captcha', title: 'Challenge | Angul-It', component: CaptchaComponent, canActivate: [captchaAccessGuard] },
  { path: 'result', title: 'Results | Angul-It', component: ResultComponent, canActivate: [resultAccessGuard] },
  { path: '**', redirectTo: 'home' },
];
