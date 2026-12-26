import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Challenge } from '../../models/captcha.model';
import { CaptchaStateService } from '../../services/captcha-state.service';

@Component({
  selector: 'app-result',
  template: `
    <main class="result-card">
      <div class="success-icon" aria-hidden="true">✓</div>
      <h1>Verification Complete</h1>
      <p>{{ stateService.verifiedCount() }} of {{ stateService.totalChallenges() }} stages verified.</p>
      @if (stateService.mistakes(); as mistakes) {
        <p>{{ mistakes }} incorrect {{ mistakes === 1 ? 'submission' : 'submissions' }}.</p>
      } @else if (stateService.mistakes() === 0) {
        <p>All stages passed without an incorrect submission.</p>
      }

      <div class="summary-list">
        <h2>Stage results</h2>
        <ol>
          @for (challenge of stateService.allChallenges(); track challenge.id) {
            <li><strong>{{ stageNames[challenge.type] }}</strong> · Verified</li>
          }
        </ol>
      </div>

      @if (stateService.error(); as error) {
        <p role="alert">{{ error }}</p>
      }
      <button type="button" class="btn-restart" [disabled]="stateService.busy()" (click)="onRestart()">Restart Challenge</button>
    </main>
  `,
  styles: [`
    .result-card {
      max-width: 500px;
      margin: clamp(1rem, 8vw, 4rem) auto;
      width: calc(100% - 2rem);
      padding: clamp(1rem, 6vw, 2.5rem);
      background: white;
      border-radius: 12px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.08);
      text-align: center;
    }
    .success-icon {
      width: 60px; height: 60px; background: #dcfce7; color: #16a34a;
      border-radius: 50%; font-size: 2rem; display: flex; align-items: center;
      justify-content: center; margin: 0 auto 1rem auto;
    }
    h1 { color: #0f172a; margin-bottom: 0.5rem; }
    p { color: #475569; }
    .summary-list { text-align: left; background: #f8fafc; padding: 1rem 1.5rem; border-radius: 8px; margin: 2rem 0; }
    .summary-list h2 { margin-top: 0; font-size: 1rem; color: #334155; }
    .summary-list ol { padding-left: 1.2rem; margin-bottom: 0; color: #475569; }
    .btn-restart {
      background: #2563eb; color: white; border: none; padding: 0.8rem 2rem;
      border-radius: 6px; font-weight: 600; cursor: pointer; width: 100%;
    }
    .btn-restart:hover { background: #1d4ed8; }
  `]
})
export class ResultComponent {
  protected readonly stageNames: Record<Challenge['type'], string> = {
    'image-select': 'Image selection',
    math: 'Arithmetic',
    'text-input': 'Verification code',
  };

  constructor(protected readonly stateService: CaptchaStateService, private readonly router: Router) {}

  async onRestart(): Promise<void> {
    if (this.stateService.busy()) return;
    const restarted = await this.stateService.restart();
    if (!restarted && this.stateService.isCompleted()) return;
    await this.router.navigate(['/captcha'], { replaceUrl: true });
  }
}
