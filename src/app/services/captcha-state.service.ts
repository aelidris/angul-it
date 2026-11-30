import { computed, Injectable, signal } from '@angular/core';
import { Answer, answerError, Challenge, StageAnswers } from '../models/captcha.model';
import {
  buildChallenges, ChallengeSet, isChallengeSet, isStageOrder, legacyChallengeSet, newChallengeSet,
} from '../models/challenge-catalog';

const storageKey = 'angul_it_session_v2';
const legacyStorageKey = 'angul_it_session_v1';

interface Session {
  set: ChallengeSet;
  currentIndex: number;
  answers: StageAnswers;
  drafts: StageAnswers;
  mistakes: number | null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function readStorage(key: string): Record<string, unknown> {
  try {
    return asRecord(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch {
    return {};
  }
}

function isDraft(challenge: Challenge, value: unknown): value is Answer {
  switch (challenge.type) {
    case 'image-select':
      return Array.isArray(value) && new Set(value).size === value.length
        && value.every(id => challenge.images.some(image => image.id === id));
    case 'math':
      return value === null || (typeof value === 'number' && Number.isFinite(value));
    case 'text-input':
      return typeof value === 'string';
  }
}

function restoreSession(set: ChallengeSet, saved: Record<string, unknown>, legacy = false): Session {
  const challenges = buildChallenges(set);
  const savedAnswers = asRecord(saved[legacy ? 'userAnswers' : 'answers']);
  const savedDrafts = asRecord(saved['drafts']);
  const answers: StageAnswers = {};
  const drafts: StageAnswers = {};
  let verifiedCount = 0;
  for (const challenge of challenges) {
    let answer = savedAnswers[challenge.id];
    if (legacy && challenge.type === 'math' && typeof answer === 'string' && /^\d+$/.test(answer.trim())) {
      answer = Number(answer);
    }
    if (!isDraft(challenge, answer) || answerError(challenge, answer)) break;
    answers[challenge.id] = answer;
    verifiedCount++;
  }

  const furthest = Math.min(verifiedCount, challenges.length - 1);
  const requested = saved['currentIndex'];
  const currentIndex = verifiedCount === challenges.length || typeof requested !== 'number' || !Number.isInteger(requested)
    ? furthest
    : Math.min(Math.max(requested, 0), furthest);

  for (const challenge of challenges.slice(0, furthest + 1)) {
    const draft = savedDrafts[challenge.id];
    if (isDraft(challenge, draft)) drafts[challenge.id] = draft;
  }

  const mistakes = saved['mistakes'];
  return {
    set, currentIndex, answers, drafts,
    mistakes: legacy || mistakes === null
      ? null
      : typeof mistakes === 'number' && Number.isSafeInteger(mistakes) && mistakes >= 0 ? mistakes : 0,
  };
}

function freshSession(): Session {
  return { set: newChallengeSet(), currentIndex: 0, answers: {}, drafts: {}, mistakes: 0 };
}

@Injectable({ providedIn: 'root' })
export class CaptchaStateService {
  private readonly state = signal(this.loadSession());
  private readonly set = computed(() => this.state().set);

  readonly allChallenges = computed(() => buildChallenges(this.set()));
  readonly currentIndex = computed(() => this.state().currentIndex);
  readonly currentChallenge = computed(() => this.allChallenges()[this.currentIndex()]);
  readonly totalChallenges = computed(() => this.allChallenges().length);
  readonly verifiedCount = computed(() => Object.keys(this.state().answers).length);
  readonly isCompleted = computed(() => this.verifiedCount() === this.totalChallenges());
  readonly mistakes = computed(() => this.state().mistakes);
  readonly canResume = computed(() => this.verifiedCount() > 0 || Object.keys(this.state().drafts).length > 0);

  constructor() {
    this.save(this.state());
  }

  currentAnswer(): Answer | undefined {
    const id = this.currentChallenge().id;
    const { drafts, answers } = this.state();
    return Object.hasOwn(drafts, id) ? drafts[id] : answers[id];
  }

  saveDraft(answer: Answer): void {
    if (this.isCompleted()) return;
    const state = this.state();
    this.save({ ...state, drafts: { ...state.drafts, [this.currentChallenge().id]: answer } });
  }

  recordMistake(): void {
    const state = this.state();
    if (!this.isCompleted() && state.mistakes !== null) {
      this.save({ ...state, mistakes: state.mistakes + 1 });
    }
  }

  submitCurrentAnswer(answer: Answer): boolean {
    if (this.isCompleted()) return false;
    const state = this.state();
    const challenge = this.currentChallenge();
    if (answerError(challenge, answer)) {
      this.recordMistake();
      return false;
    }

    const drafts = { ...state.drafts };
    delete drafts[challenge.id];
    this.save({
      ...state,
      answers: { ...state.answers, [challenge.id]: answer },
      currentIndex: Math.min(state.currentIndex + 1, this.totalChallenges() - 1),
      drafts,
    });
    return true;
  }

  previousStage(): void {
    const state = this.state();
    if (!this.isCompleted() && state.currentIndex > 0) {
      this.save({ ...state, currentIndex: state.currentIndex - 1 });
    }
  }

  restart(): void {
    this.save(freshSession());
  }

  private loadSession(): Session {
    const saved = readStorage(storageKey);
    const set = saved['set'];
    if (isChallengeSet(set)) return restoreSession(set, saved);

    const legacy = readStorage(legacyStorageKey);
    const order: unknown = Array.isArray(legacy['challenges'])
      ? legacy['challenges'].map(challenge => asRecord(challenge)['id'])
      : undefined;
    return isStageOrder(order) ? restoreSession(legacyChallengeSet(order), legacy, true) : freshSession();
  }

  private save(state: Session): void {
    this.state.set(state);
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // The active session still works in memory if browser storage is unavailable.
    }
  }
}
