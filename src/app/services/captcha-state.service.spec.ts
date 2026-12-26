import type { CaptchaSession } from '../models/captcha-session.model';
import { CaptchaStateService } from './captcha-state.service';

const session: CaptchaSession = {
  runId: 'test-run',
  revision: 1,
  currentIndex: 1,
  verifiedCount: 1,
  mistakes: 1,
  challenges: [
    { id: 'c2', type: 'math', instruction: 'Solve the equation', question: '14 + 28 = ?' },
    { id: 'c3', type: 'text-input', instruction: 'Type the code', codeToType: 'X7k9P' },
  ],
};

describe('CaptchaStateService', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ session })));
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('restores drafts and reads verified progress from the server on reload', async () => {
    const service = new CaptchaStateService();
    expect(await service.refresh()).toBe(true);
    service.saveDraft('X7k');

    const reloaded = new CaptchaStateService();
    await reloaded.refresh();

    expect(reloaded.allChallenges()).toEqual(session.challenges);
    expect(reloaded.currentIndex()).toBe(1);
    expect(reloaded.currentAnswer()).toBe('X7k');
    expect(reloaded.verifiedCount()).toBe(1);
    expect(reloaded.mistakes()).toBe(1);
    expect(reloaded.isCompleted()).toBe(false);
  });

  it('ignores drafts from a different run', async () => {
    localStorage.setItem('angul_it_drafts', JSON.stringify({ runId: 'old-run', drafts: { c3: 'X7k9P' } }));
    const service = new CaptchaStateService();
    await service.refresh();

    expect(service.currentAnswer()).toBeUndefined();
    expect(service.isCompleted()).toBe(false);
  });
});
