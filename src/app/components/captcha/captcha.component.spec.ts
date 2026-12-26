import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { answerError, Challenge, StageAnswers } from '../../models/captcha.model';
import type { CaptchaSession } from '../../models/captcha-session.model';

const storageKey = 'angul_it_session_v2';

describe('CAPTCHA flow', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    const challenges: Challenge[] = [
      {
        id: 'c1', type: 'image-select', instruction: 'Select all images containing cats', targetCategory: 'cats',
        images: Array.from({ length: 6 }, (_, index) => ({
          id: `img${index + 1}`, category: index === 1 ? 'dogs' : 'cats', description: `Animal ${index + 1}`,
        })),
      },
      { id: 'c2', type: 'math', instruction: 'Solve the equation', question: '14 + 28 = ?', correctAnswer: 42 },
      { id: 'c3', type: 'text-input', instruction: 'Type the verification code', codeToType: 'X7k9P' },
    ];
    const freshSession = (): CaptchaSession => ({
      runId: crypto.randomUUID(), revision: 0, currentIndex: 0, verifiedCount: 0, mistakes: 0,
      challenges,
    });
    let session = freshSession();
    let answers: StageAnswers = {};

    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
      if (options.method !== 'POST') return Response.json({ session });
      const { action, answer } = JSON.parse(options.body as string);
      if (action === 'restart') {
        session = freshSession();
        answers = {};
      } else if (action === 'previous') {
        session.currentIndex--;
      } else {
        const challenge = challenges[session.currentIndex];
        const error = answerError(challenge, answer);
        if (error) {
          session.mistakes++;
          return Response.json({ session, error }, { status: 422 });
        }
        answers[challenge.id] = answer;
        session.verifiedCount = Object.keys(answers).length;
        session.currentIndex = Math.min(session.currentIndex + 1, challenges.length - 1);
      }
      session.currentAnswer = answers[challenges[session.currentIndex].id];
      return Response.json({ session });
    }));
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  const page = () => harness.routeNativeElement!;
  const path = () => TestBed.inject(Router).url;

  async function click(label: string): Promise<void> {
    const button = [...page().querySelectorAll('button')].find(item => item.textContent?.trim() === label);
    expect(button).toBeDefined();
    button!.click();
    await harness.fixture.whenStable();
  }

  async function enter(id: string, value: string): Promise<void> {
    const input = page().querySelector<HTMLInputElement>(id)!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.fixture.whenStable();
  }

  it('introduces the challenge and routes from home to the first stage', async () => {
    await harness.navigateByUrl('/');
    expect(page().querySelector('h1')?.textContent).toBe('Angul-It');
    await click('Begin Verification');
    expect(path()).toBe('/captcha');
    expect(page().textContent).toContain('Stage 1 of 3');
  });

  it('redirects direct result access when a completed run is pasted into local storage', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      set: {
        order: ['c2', 'c3', 'c1'], imageIds: ['img6', 'img9', 'img2', 'img3', 'img4', 'img7'],
        target: 'cats', operands: [19, 13], code: 'Q6EP8',
      },
      currentIndex: 2, answers: { c2: 32, c3: 'q6ep8', c1: ['img6', 'img3', 'img4'] },
      drafts: {}, mistakes: 0,
    }));

    await harness.navigateByUrl('/result');

    expect(path()).toBe('/captcha');
    expect(page().textContent).toContain('Stage 1 of 3');
    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  it('guards results, validates all stages, restores prior answers, and restarts', async () => {
    await harness.navigateByUrl('/result');
    expect(path()).toBe('/captcha');
    expect(page().querySelector<HTMLButtonElement>('.btn-secondary')?.disabled).toBe(true);

    await click('Next');
    expect(page().querySelector('[role="alert"]')?.textContent).toContain('Select at least one image');

    const imageButtons = [...page().querySelectorAll<HTMLButtonElement>('.image-tile')];
    expect(imageButtons).toHaveLength(6);
    imageButtons[1].click();
    await click('Next');
    expect(page().querySelector('[role="alert"]')?.textContent).toContain('clear any other selections');
    for (const tile of imageButtons) tile.click();
    await click('Next');
    expect(page().textContent).toContain('Stage 2 of 3');

    await enter('#math-answer', '41');
    await click('Next');
    expect(page().querySelector('[role="alert"]')?.textContent).toContain('incorrect');
    await click('Previous');
    expect(page().querySelectorAll('[aria-pressed="true"]')).toHaveLength(5);
    await click('Next');
    expect(page().querySelector<HTMLInputElement>('#math-answer')?.value).toBe('41');
    await enter('#math-answer', '42');
    await click('Next');
    expect(page().textContent).toContain('Stage 3 of 3');

    await enter('#text-answer', 'wrong');
    await click('Finish');
    expect(path()).toBe('/captcha');
    expect(page().querySelector('[role="alert"]')?.textContent).toContain('do not match');
    await enter('#text-answer', ' x7K9p ');
    await click('Finish');
    expect(path()).toBe('/result');
    expect(page().textContent).toContain('3 of 3 stages verified');
    expect(page().textContent).toContain('4 incorrect submissions');
    expect(page().querySelectorAll('li')).toHaveLength(3);

    await harness.navigateByUrl('/captcha');
    expect(path()).toBe('/result');
    await click('Restart Challenge');
    expect(path()).toBe('/captcha');
    expect(page().textContent).toContain('Stage 1 of 3');
    await harness.navigateByUrl('/result');
    expect(path()).toBe('/captcha');
  });
});
