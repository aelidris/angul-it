import { computed, Injectable, signal } from '@angular/core';
import type { Answer, StageAnswers } from '../models/captcha.model';
import type { CaptchaAction, CaptchaResponse, CaptchaSession } from '../models/captcha-session.model';

const endpoint = '/api/captcha/session';
const draftKey = 'angul_it_drafts';
const unavailable = 'Verification is unavailable. Please try again.';

@Injectable({ providedIn: 'root' })
export class CaptchaStateService {
  private readonly state = signal<CaptchaSession | null>(null);
  private drafts: StageAnswers = {};
  private load: Promise<boolean> | undefined;

  readonly allChallenges = computed(() => this.state()?.challenges ?? []);
  readonly currentIndex = computed(() => this.state()?.currentIndex ?? 0);
  readonly currentChallenge = computed(() => this.allChallenges()[this.currentIndex()]);
  readonly totalChallenges = computed(() => this.allChallenges().length);
  readonly verifiedCount = computed(() => this.state()?.verifiedCount ?? 0);
  readonly isCompleted = computed(() => this.totalChallenges() > 0 && this.verifiedCount() === this.totalChallenges());
  readonly mistakes = computed(() => this.state()?.mistakes ?? 0);
  readonly canResume = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');

  constructor() {
    try {
      localStorage.removeItem('angul_it_session_v1');
      localStorage.removeItem('angul_it_session_v2');
    } catch {
      // Browser storage is optional for drafts.
    }
  }

  refresh(): Promise<boolean> {
    // Share a session read between the home page and a route guard.
    this.load ??= this.loadSession().finally(() => { this.load = undefined; });
    return this.load;
  }

  currentAnswer(): Answer | undefined {
    const id = this.currentChallenge().id;
    return Object.hasOwn(this.drafts, id) ? this.drafts[id] : this.state()?.currentAnswer;
  }

  saveDraft(answer: Answer): void {
    const session = this.state();
    if (!session || this.isCompleted()) return;
    this.drafts[this.currentChallenge().id] = answer;
    this.persistDrafts(session.runId);
    this.updateCanResume();
  }

  submitCurrentAnswer(answer: Answer): Promise<boolean> {
    return this.apply({ action: 'answer', answer });
  }

  previousStage(): Promise<boolean> {
    return this.apply({ action: 'previous' });
  }

  restart(): Promise<boolean> {
    return this.apply({ action: 'restart' });
  }

  private async loadSession(): Promise<boolean> {
    try {
      const response = await fetch(endpoint, { cache: 'no-store' });
      if (!response.ok) throw new Error(unavailable);
      const { session } = await response.json() as CaptchaResponse;
      this.updateSession(session);
      this.error.set('');
      return true;
    } catch {
      this.error.set(unavailable);
      return false;
    }
  }

  private async apply(action: CaptchaAction): Promise<boolean> {
    const session = this.state();
    if (!session || this.busy()) return false;
    this.busy.set(true);
    this.error.set('');

    try {
      const { runId, revision } = session;
      const id = session.challenges[session.currentIndex].id;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...action, runId, revision }),
      });
      if (response.status === 401) {
        if (await this.refresh()) this.error.set('The verification session changed. Review the current stage and try again.');
        return false;
      }
      if (!response.ok && response.status !== 409 && response.status !== 422) throw new Error(unavailable);

      const result = await response.json() as CaptchaResponse;
      if (response.ok && action.action === 'answer') {
        delete this.drafts[id];
        this.persistDrafts(runId);
      }
      this.updateSession(result.session);
      this.error.set(result.error ?? '');
      return response.ok;
    } catch {
      this.error.set(unavailable);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private updateSession(session: CaptchaSession): void {
    if (session.runId !== this.state()?.runId) this.drafts = this.readDrafts(session);
    this.state.set(session);
    this.updateCanResume();
  }

  private readDrafts(session: CaptchaSession): StageAnswers {
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey) ?? 'null');
      if (saved?.runId !== session.runId) return {};

      const drafts: StageAnswers = {};
      for (const challenge of session.challenges) {
        const draft: unknown = saved.drafts?.[challenge.id];
        if (challenge.type === 'image-select' && Array.isArray(draft)
          && draft.every(id => challenge.images.some(image => image.id === id))) {
          drafts[challenge.id] = [...new Set(draft)];
        } else if (challenge.type === 'math'
          && (draft === null || (typeof draft === 'number' && Number.isFinite(draft)))) {
          drafts[challenge.id] = draft;
        } else if (challenge.type === 'text-input' && typeof draft === 'string') {
          drafts[challenge.id] = draft;
        }
      }
      return drafts;
    } catch {
      return {};
    }
  }

  private persistDrafts(runId: string): void {
    try {
      localStorage.setItem(draftKey, JSON.stringify({ runId, drafts: this.drafts }));
    } catch {
      // Drafts can still be edited during this page visit.
    }
  }

  private updateCanResume(): void {
    this.canResume.set(this.verifiedCount() > 0 || Object.keys(this.drafts).length > 0);
  }
}
