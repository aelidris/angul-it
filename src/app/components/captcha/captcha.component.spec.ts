import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { legacyChallengeSet } from '../../models/challenge-catalog';

const storageKey = 'angul_it_session_v2';

describe('CAPTCHA flow', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem(storageKey, JSON.stringify({
      set: legacyChallengeSet(['c1', 'c2', 'c3']),
      currentIndex: 0,
      mistakes: 0,
    }));
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => localStorage.clear());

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
