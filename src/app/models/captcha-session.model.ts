import type {
  Answer, ChallengeImage, ImageSelectChallenge, MathChallenge, TextInputChallenge,
} from './captcha.model';

export type ChallengePrompt =
  | Omit<MathChallenge, 'correctAnswer'>
  | Omit<ImageSelectChallenge, 'images'> & { images: readonly Omit<ChallengeImage, 'category'>[] }
  | TextInputChallenge;

export interface CaptchaSession {
  runId: string;
  revision: number;
  challenges: ChallengePrompt[];
  currentIndex: number;
  currentAnswer?: Answer;
  verifiedCount: number;
  mistakes: number;
}

export type CaptchaAction =
  | { action: 'answer'; answer: Answer }
  | { action: 'previous' | 'restart' };

export interface CaptchaResponse {
  session: CaptchaSession;
  error?: string;
}
