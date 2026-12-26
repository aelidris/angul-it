import type { Challenge, ChallengeId, ChallengeImage } from './captcha.model';

const animals: readonly ChallengeImage[] = [
  { id: 'img1', category: 'cats', description: 'A black and white cat with its paws over a ledge' },
  { id: 'img2', category: 'dogs', description: 'A beagle with its tongue out' },
  { id: 'img3', category: 'cats', description: 'A cat wearing sunglasses' },
  { id: 'img4', category: 'cats', description: 'A ginger cat looking toward the camera' },
  { id: 'img5', category: 'cats', description: 'A white cat with wide eyes and an open mouth' },
  { id: 'img6', category: 'cats', description: 'A tabby cat resting on a couch' },
  { id: 'img7', category: 'dogs', description: 'A golden retriever holding a flower' },
  { id: 'img8', category: 'dogs', description: 'Two dogs running outdoors' },
  { id: 'img9', category: 'dogs', description: 'A brown and white dog by the water' },
];

const codeCharacters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const stageIds = ['c1', 'c2', 'c3'] as const;

interface ChallengeSet {
  order: ChallengeId[];
  imageIds: string[];
  target: ChallengeImage['category'];
  operands: [number, number];
  code: string;
}

function shuffle<T>(values: readonly T[]): T[] {
  const shuffled = [...values];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function newChallengeSet(): ChallengeSet {
  const cats = shuffle(animals.filter(image => image.category === 'cats')).slice(0, 3);
  const dogs = shuffle(animals.filter(image => image.category === 'dogs')).slice(0, 3);
  return {
    order: shuffle(stageIds),
    imageIds: shuffle([...cats, ...dogs]).map(image => image.id),
    target: Math.random() < 0.5 ? 'cats' : 'dogs',
    operands: [Math.floor(Math.random() * 30) + 1, Math.floor(Math.random() * 30) + 1],
    code: Array.from({ length: 5 }, () => codeCharacters[Math.floor(Math.random() * codeCharacters.length)]).join(''),
  };
}

export function buildChallenges(set: ChallengeSet): Challenge[] {
  const [left, right] = set.operands;
  const challenges: Record<ChallengeId, Challenge> = {
    c1: {
      id: 'c1',
      type: 'image-select',
      instruction: `Select all images containing ${set.target}`,
      targetCategory: set.target,
      images: set.imageIds.map(id => animals.find(image => image.id === id)!),
    },
    c2: {
      id: 'c2',
      type: 'math',
      instruction: 'Solve the equation',
      question: `${left} + ${right} = ?`,
      correctAnswer: left + right,
    },
    c3: {
      id: 'c3',
      type: 'text-input',
      instruction: 'Type the verification code',
      codeToType: set.code,
    },
  };
  return set.order.map(id => challenges[id]);
}
