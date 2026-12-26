import { Component, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CaptchaStateService } from '../../services/captcha-state.service';

@Component({
  selector: 'app-home',
  template: `
    <main class="home-container">
      <h1>Angul-It</h1>
      <p>Complete three CAPTCHA stages by selecting images, solving an equation, and typing a verification code.</p>
      @if (stateService.error(); as error) {
        <p role="alert">{{ error }}</p>
      }
      <button type="button" class="btn-primary" (click)="startChallenge()" [disabled]="starting()">
        {{ stateService.canResume() && !stateService.isCompleted() ? 'Resume Verification' : 'Begin Verification' }}
      </button>
    </main>
  `,
  styles: [`
    .home-container {
      max-width: 600px;
      margin: clamp(1rem, 8vw, 4rem) auto;
      width: calc(100% - 2rem);
      text-align: center;
      padding: 2rem;
      border-radius: 12px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.08);
      background: #ffffff;
    }
    h1 { color: #1e293b; margin-bottom: 1rem; }
    p { color: #64748b; margin-bottom: 2rem; font-size: 1.1rem; }
    .btn-primary {
      background: #2563eb;
      color: white;
      border: none;
      padding: 0.8rem 2rem;
      font-size: 1rem;
      font-weight: 600;
      border-radius: 6px;
      cursor: pointer;
      transition: background 0.2s;
    }
    .btn-primary:hover { background: #1d4ed8; }
  `]
})
export class HomeComponent {
  protected readonly starting = signal(false);

  constructor(protected readonly stateService: CaptchaStateService, private readonly router: Router) {
    void stateService.refresh();
  }

  async startChallenge(): Promise<void> {
    if (this.starting()) return;
    this.starting.set(true);
    try {
      if (!await this.stateService.refresh()) return;
      if (this.stateService.isCompleted() && !await this.stateService.restart()) return;
      await this.router.navigate(['/captcha']);
    } finally {
      this.starting.set(false);
    }
  }
}
