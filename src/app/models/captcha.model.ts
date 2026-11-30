export interface ChallengeImage {
  id: string;
  description: string;
  category: 'cats' | 'dogs';
}

export interface ImageSelectChallenge {
  id: 'c1';
  type: 'image-select';
  instruction: string;
  targetCategory: ChallengeImage['category'];
  images: readonly ChallengeImage[];
}

export interface MathChallenge {
  id: 'c2';
  type: 'math';
  instruction: string;
  question: string;
  correctAnswer: number;
}

export interface TextInputChallenge {
  id: 'c3';
  type: 'text-input';
  instruction: string;
  codeToType: string;
}

export type Challenge = ImageSelectChallenge | MathChallenge | TextInputChallenge;
export type ChallengeId = Challenge['id'];
export type Answer = string[] | number | string | null;
export type StageAnswers = Partial<Record<ChallengeId, Answer>>;

export function answerError(challenge: Challenge, answer: unknown): string | null {
  switch (challenge.type) {
    case 'image-select': {
      if (!Array.isArray(answer) || !answer.length) return 'Select at least one image.';
      const targets = challenge.images.filter(image => image.category === challenge.targetCategory);
      return answer.length === targets.length && targets.every(image => answer.includes(image.id))
        ? null
        : `Select every image containing ${challenge.targetCategory} and clear any other selections.`;
    }
    case 'math':
      if (typeof answer !== 'number' || !Number.isInteger(answer)) return 'Enter a whole number.';
      return answer === challenge.correctAnswer ? null : 'That answer is incorrect. Try the equation again.';
    case 'text-input':
      if (typeof answer !== 'string' || !answer.trim()) return 'Enter the characters shown.';
      return answer.trim().toUpperCase() === challenge.codeToType.toUpperCase()
        ? null
        : 'The characters do not match. Check the code and try again.';
  }
}
