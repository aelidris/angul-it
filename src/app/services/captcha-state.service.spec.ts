import { legacyChallengeSet } from '../models/challenge-catalog';
import { CaptchaStateService } from './captcha-state.service';

const storageKey = 'angul_it_session_v2';
const legacyKey = 'angul_it_session_v1';
const set = legacyChallengeSet(['c2', 'c1', 'c3']);

describe('CaptchaStateService', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('restores the same challenge set, verified progress, and current draft on reload', () => {
    localStorage.setItem(storageKey, JSON.stringify({ set }));
    const session = new CaptchaStateService();
    expect(session.submitCurrentAnswer(41)).toBe(false);
    expect(session.currentIndex()).toBe(0);
    expect(session.submitCurrentAnswer(42)).toBe(true);
    session.saveDraft(['img1', 'img2']);

    const reloaded = new CaptchaStateService();
    expect(reloaded.allChallenges()).toEqual(session.allChallenges());
    expect(reloaded.currentIndex()).toBe(1);
    expect(reloaded.verifiedCount()).toBe(1);
    expect(reloaded.mistakes()).toBe(1);
    expect(reloaded.currentAnswer()).toEqual(['img1', 'img2']);
    reloaded.previousStage();
    expect(new CaptchaStateService().currentAnswer()).toBe(42);
  });

  it('restores completion only when each stage has a valid submitted answer', () => {
    localStorage.setItem(storageKey, JSON.stringify({
      set, completed: true, currentIndex: 2,
      answers: { c2: 42, c1: ['img1'], c3: 'X7k9P' },
    }));
    const incomplete = new CaptchaStateService();
    expect(incomplete.isCompleted()).toBe(false);
    expect(incomplete.currentIndex()).toBe(1);
    expect(incomplete.verifiedCount()).toBe(1);
    expect(incomplete.submitCurrentAnswer(['img1', 'img3', 'img4', 'img5', 'img6'])).toBe(true);
    expect(incomplete.submitCurrentAnswer('X7k9P')).toBe(true);
    expect(new CaptchaStateService().isCompleted()).toBe(true);

    incomplete.restart();
    const restarted = new CaptchaStateService();
    expect(restarted.currentIndex()).toBe(0);
    expect(restarted.isCompleted()).toBe(false);
    expect(restarted.verifiedCount()).toBe(0);
    expect(restarted.mistakes()).toBe(0);
  });

  it('migrates progress from the previous app without trusting stored challenge definitions', () => {
    localStorage.setItem(legacyKey, JSON.stringify({
      challenges: [{ id: 'c2', correctAnswer: 999 }, { id: 'c1' }, { id: 'c3' }],
      currentIndex: 1,
      userAnswers: { c2: '42' },
    }));
    const session = new CaptchaStateService();
    expect(session.currentChallenge().type).toBe('image-select');
    expect(session.currentIndex()).toBe(1);
    expect(session.verifiedCount()).toBe(1);
    expect(session.mistakes()).toBeNull();
    session.previousStage();
    expect(session.currentAnswer()).toBe(42);
  });

  it('opens a fresh session when stored data is malformed', () => {
    localStorage.setItem(storageKey, '{');
    const session = new CaptchaStateService();
    expect(session.currentIndex()).toBe(0);
    expect(session.totalChallenges()).toBe(3);
    expect(session.verifiedCount()).toBe(0);
  });

  it('varies stage order, image target, equation, and code between generated sessions', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.1);
    try {
      const session = new CaptchaStateService();
      const first = session.allChallenges();
      random.mockReturnValue(0.9);
      session.restart();
      const second = session.allChallenges();

      expect(first.map(challenge => challenge.id)).not.toEqual(second.map(challenge => challenge.id));
      const imageStage = second.find(challenge => challenge.type === 'image-select')!;
      expect(imageStage.images.filter(image => image.category === imageStage.targetCategory)).toHaveLength(3);
      expect(first.find(challenge => challenge.type === 'image-select')?.targetCategory).not.toBe(imageStage.targetCategory);
      expect(first.find(challenge => challenge.type === 'math')?.question)
        .not.toBe(second.find(challenge => challenge.type === 'math')?.question);
      expect(first.find(challenge => challenge.type === 'text-input')?.codeToType)
        .not.toBe(second.find(challenge => challenge.type === 'text-input')?.codeToType);
    } finally {
      random.mockRestore();
    }
  });
});
