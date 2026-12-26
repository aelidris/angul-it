import { randomBytes, randomUUID } from 'node:crypto';
import { answerError } from '../src/app/models/captcha.model.ts';
import { buildChallenges, newChallengeSet } from '../src/app/models/challenge-catalog.ts';

const lifetime = 2 * 60 * 60;
const maxSessions = 10_000;
const maxBodyBytes = 4096;

function snapshot(session) {
  const { runId, revision, prompts, currentIndex, answers, mistakes } = session;
  return {
    runId, revision, challenges: prompts, currentIndex,
    currentAnswer: answers.get(prompts[currentIndex].id),
    verifiedCount: answers.size, mistakes,
  };
}

function prompt(challenge) {
  const { id, type, instruction } = challenge;
  switch (type) {
    case 'math':
      return { id, type, instruction, question: challenge.question };
    case 'image-select':
      return {
        id, type, instruction, targetCategory: challenge.targetCategory,
        images: challenge.images.map(({ id, description }) => ({ id, description })),
      };
    case 'text-input':
      return { id, type, instruction, codeToType: challenge.codeToType };
  }
}

async function readJson(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      request.resume();
      return null;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

export function createCaptchaHandler({ secure = false } = {}) {
  const sessions = new Map();
  const cookieName = secure ? '__Host-angul_it_session' : 'angul_it_session';

  function startSession(response, now) {
    // All sessions have the same lifetime, so expired entries are at the front.
    for (const [token, session] of sessions) {
      if (session.expires > now) break;
      sessions.delete(token);
    }
    if (sessions.size >= maxSessions) return null;

    const token = randomBytes(32).toString('base64url');
    const challenges = buildChallenges(newChallengeSet());
    const session = {
      runId: randomUUID(),
      revision: 0,
      challenges,
      prompts: challenges.map(prompt),
      currentIndex: 0,
      answers: new Map(),
      mistakes: 0,
      expires: now + lifetime * 1000,
    };
    sessions.set(token, session);
    response.setHeader(
      'Set-Cookie',
      `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${lifetime}${secure ? '; Secure' : ''}`,
    );
    return session;
  }

  return async (request, response) => {
    function send(status, body) {
      response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(JSON.stringify(body));
    }

    const { method, headers } = request;
    if (method !== 'GET' && method !== 'POST') {
      response.setHeader('Allow', 'GET, POST');
      return send(405, { error: 'Method unavailable.' });
    }

    let input;
    if (method === 'POST') {
      if (headers['content-type']?.split(';')[0].trim() !== 'application/json') {
        return send(415, { error: 'Expected a JSON request.' });
      }
      input = await readJson(request);
      if (!input || !['answer', 'previous', 'restart'].includes(input.action)) {
        return send(400, { error: 'Invalid verification action.' });
      }
    }

    const token = headers.cookie?.split(';').map(cookie => cookie.trim())
      .find(cookie => cookie.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
    const now = Date.now();
    let session = sessions.get(token);
    if (!session || session.expires <= now) {
      // A delayed action carrying a retired cookie must not replace a newer cookie.
      if (method === 'POST') return send(401, { error: 'The verification session expired.' });
      session = startSession(response, now);
      if (!session) return send(503, { error: 'Verification is busy. Please try again.' });
    }

    if (method === 'GET') return send(200, { session: snapshot(session) });
    if (input.runId !== session.runId || input.revision !== session.revision) {
      return send(409, {
        session: snapshot(session),
        error: 'The verification session changed. Review the current stage and try again.',
      });
    }

    if (input.action === 'restart') {
      sessions.delete(token);
      const restarted = startSession(response, now);
      return send(200, { session: snapshot(restarted) });
    }

    if (session.answers.size === session.challenges.length) {
      return send(409, { session: snapshot(session), error: 'Verification is already complete.' });
    }

    session.revision++;
    if (input.action === 'previous') {
      session.currentIndex = Math.max(0, session.currentIndex - 1);
      return send(200, { session: snapshot(session) });
    }

    const challenge = session.challenges[session.currentIndex];
    const error = answerError(challenge, input.answer);
    if (error) {
      session.mistakes++;
      return send(422, { session: snapshot(session), error });
    }

    session.answers.set(challenge.id, input.answer);
    session.currentIndex = Math.min(session.currentIndex + 1, session.challenges.length - 1);
    return send(200, { session: snapshot(session) });
  };
}
