import { afterNextRender, Component, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Answer } from '../../models/captcha.model';
import { CaptchaStateService } from '../../services/captcha-state.service';

@Component({
  selector: 'app-captcha',
  imports: [ReactiveFormsModule],
  template: `
    <main class="captcha-wrapper">
      <div class="captcha-card">
        <div class="stage-header">
          <span class="stage-label" aria-live="polite">
            Stage {{ captchaService.currentIndex() + 1 }} of {{ captchaService.totalChallenges() }}
          </span>
          <progress
            aria-label="Stages verified"
            [value]="captchaService.verifiedCount()"
            [max]="captchaService.totalChallenges()"
          ></progress>
        </div>
        <form [formGroup]="form" (ngSubmit)="onSubmit()">
          @for (challenge of [captchaService.currentChallenge()]; track challenge.id) {
            <div class="stage-content">
              <h1 #stageHeading id="stage-heading" class="instruction" tabindex="-1">{{ challenge.instruction }}</h1>
              @switch (challenge.type) {
                @case ('image-select') {
                  <div class="image-grid" role="group" aria-labelledby="stage-heading"
                    [attr.aria-describedby]="errorMessage() ? 'answer-error' : null">
                    @for (img of challenge.images; track img.id) {
                      <button type="button" class="image-tile"
                        [class.selected]="isImageSelected(img.id)"
                        [attr.aria-pressed]="isImageSelected(img.id)" [disabled]="captchaService.busy()"
                        (click)="toggleImage(img.id)">
                        <img [src]="'challenges/' + img.id + '.jpg'" [alt]="img.description" />
                        <span class="selection-dot" aria-hidden="true"></span>
                      </button>
                    }
                  </div>
                }
                @case ('math') {
                  <div class="input-group">
                    <label class="math-question" for="math-answer">{{ challenge.question }}</label>
                    <input id="math-answer" type="number" inputmode="numeric" class="text-field"
                      formControlName="math" aria-required="true" [readOnly]="captchaService.busy()"
                      [attr.aria-invalid]="errorMessage() ? 'true' : null"
                      [attr.aria-describedby]="errorMessage() ? 'answer-error' : null" />
                  </div>
                }
                @case ('text-input') {
                  <div class="input-group">
                    <div id="verification-code" class="code-box">{{ challenge.codeToType }}</div>
                    <label for="text-answer">Verification code</label>
                    <input id="text-answer" type="text" class="text-field" formControlName="text"
                      aria-required="true" [readOnly]="captchaService.busy()" autocomplete="off" spellcheck="false" autocapitalize="none"
                      [attr.aria-invalid]="errorMessage() ? 'true' : null"
                      [attr.aria-describedby]="errorMessage() ? 'verification-code answer-error' : 'verification-code'" />
                  </div>
                }
              }
            </div>
          }

          @if (errorMessage(); as error) {
            <div id="answer-error" class="error-banner" role="alert">{{ error }}</div>
          }

          <div class="actions">
            <button type="button" class="btn btn-secondary"
              [disabled]="captchaService.busy() || captchaService.currentIndex() === 0" (click)="onPrevious()">Previous</button>
            <button type="submit" class="btn btn-primary" [disabled]="captchaService.busy()">
              {{ captchaService.currentIndex() === captchaService.totalChallenges() - 1 ? 'Finish' : 'Next' }}
            </button>
          </div>
        </form>
      </div>
    </main>
  `,
  styles: [`
    .captcha-wrapper {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      background: #f5f7fb;
      font-family: system-ui, -apple-system, sans-serif;
    }

    .captcha-card {
      width: 100%;
      max-width: 540px;
      background: #ffffff;
      border-radius: 12px;
      padding: clamp(1rem, 5vw, 2rem);
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
    }

    .stage-header {
      margin-bottom: 1.25rem;
    }

    .stage-label {
      display: block;
      font-size: 0.875rem;
      color: #64748b;
      margin-bottom: 0.5rem;
    }

    progress {
      display: block;
      width: 100%;
      height: 0.5rem;
      appearance: none;
      border: none;
      border-radius: 999px;
      background: #e2e8f0;
      accent-color: #2563eb;
    }

    progress::-webkit-progress-bar { background: #e2e8f0; border-radius: 999px; }
    progress::-webkit-progress-value { background: #2563eb; border-radius: 999px; }
    progress::-moz-progress-bar { background: #2563eb; border-radius: 999px; }

    .stage-content {
      animation: stage-enter 180ms ease-out;
    }

    @keyframes stage-enter {
      from { opacity: 0; transform: translateY(4px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @media (prefers-reduced-motion: reduce) {
      .stage-content { animation: none; }
    }

    .instruction {
      margin: 0 0 1.5rem;
      font-size: 1.35rem;
      color: #0f172a;
    }

    .image-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.75rem;
      margin-bottom: 1.25rem;
    }

    .image-tile {
      position: relative;
      padding: 0;
      border: 3px solid transparent;
      border-radius: 8px;
      overflow: hidden;
      cursor: pointer;
      background: #f1f5f9;
      aspect-ratio: 4 / 3;
      min-width: 0;
    }

    .image-tile.selected {
      border-color: #2563eb;
    }

    .image-tile img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .selection-dot {
      position: absolute;
      top: 8px;
      right: 8px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.75);
      border: 2px solid #2563eb;
    }

    .image-tile.selected .selection-dot {
      background: #2563eb;
      border-color: #fff;
    }

    .image-tile.selected .selection-dot::after {
      content: '';
      display: block;
      width: 4px;
      height: 8px;
      margin: 1px auto;
      border: solid #fff;
      border-width: 0 2px 2px 0;
      transform: rotate(45deg);
    }

    .input-group {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin-bottom: 1.25rem;
    }

    .math-question {
      font-size: 1.1rem;
      font-weight: 600;
      color: #1e293b;
    }

    .code-box {
      padding: 0.75rem 1rem;
      background: #f1f5f9;
      border: 1px dashed #94a3b8;
      border-radius: 8px;
      font-family: monospace;
      font-size: 1.25rem;
      letter-spacing: 0.2em;
      text-align: center;
      color: #0f172a;
    }

    .text-field {
      width: 100%;
      box-sizing: border-box;
      padding: 0.7rem 0.9rem;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 1rem;
    }

    .text-field:focus {
      border-color: #2563eb;
    }

    .error-banner {
      margin-bottom: 1.25rem;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
      font-size: 0.925rem;
    }

    .actions {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      margin-top: 1rem;
    }

    .btn {
      padding: 0.65rem 1.25rem;
      border-radius: 8px;
      font-size: 0.95rem;
      font-weight: 600;
      cursor: pointer;
      border: none;
    }

    .btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .btn-primary {
      background: #2563eb;
      color: #ffffff;
      margin-left: auto;
    }

    .btn-secondary {
      background: #e2e8f0;
      color: #1e293b;
    }
  `],
})
export class CaptchaComponent {
  protected readonly captchaService = inject(CaptchaStateService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly stageHeading = viewChild<ElementRef<HTMLHeadingElement>>('stageHeading');

  protected readonly errorMessage = signal('');
  private readonly controls = {
    'image-select': new FormControl<string[]>([], { nonNullable: true }),
    math: new FormControl<number | null>(null),
    text: new FormControl('', { nonNullable: true }),
  };
  protected readonly form = new FormGroup(this.controls);

  constructor() {
    this.restoreAnswer();
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.errorMessage.set('');
      this.captchaService.saveDraft(this.currentAnswer());
    });
  }

  protected isImageSelected(id: string): boolean {
    return this.form.controls['image-select'].value.includes(id);
  }

  protected toggleImage(id: string): void {
    const control = this.form.controls['image-select'];
    const selected = control.value;
    control.setValue(selected.includes(id) ? selected.filter(image => image !== id) : [...selected, id]);
  }

  protected async onPrevious(): Promise<void> {
    if (this.captchaService.busy()) return;
    await this.updateStage(this.captchaService.previousStage());
  }

  protected async onSubmit(): Promise<void> {
    if (this.captchaService.busy() || this.captchaService.isCompleted()) return;
    await this.updateStage(this.captchaService.submitCurrentAnswer(this.currentAnswer()));
  }

  private async updateStage(action: Promise<boolean>): Promise<void> {
    const success = await action;
    if (this.captchaService.isCompleted()) {
      await this.router.navigate(['/result'], { replaceUrl: true });
    } else if (success) {
      this.showStage();
    } else {
      this.restoreAnswer();
      this.errorMessage.set(this.captchaService.error());
    }
  }

  private currentAnswer(): Answer {
    const controls = this.controls;
    switch (this.captchaService.currentChallenge().type) {
      case 'image-select': return controls['image-select'].value;
      case 'math': return controls.math.value;
      case 'text-input': return controls.text.value;
    }
  }

  private restoreAnswer(): void {
    const saved = this.captchaService.currentAnswer();
    this.form.reset({
      'image-select': Array.isArray(saved) ? saved : [],
      math: typeof saved === 'number' ? saved : null,
      text: typeof saved === 'string' ? saved : '',
    }, { emitEvent: false });
  }

  private showStage(): void {
    this.errorMessage.set('');
    this.restoreAnswer();
    afterNextRender(() => this.stageHeading()?.nativeElement.focus(), { injector: this.injector });
  }
}
