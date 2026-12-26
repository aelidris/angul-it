import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { createCaptchaHandler } from './captcha.mjs';

test('keeps verified progress on the server and revokes the completed run on restart', async t => {
  const server = createServer(createCaptchaHandler());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const endpoint = `http://127.0.0.1:${server.address().port}/api/captcha/session`;

  async function request(cookie, action) {
    const response = await fetch(endpoint, {
      method: action ? 'POST' : 'GET',
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(action ? { 'Content-Type': 'application/json' } : {}),
      },
      body: action ? JSON.stringify(action) : undefined,
    });
    return {
      status: response.status,
      setCookie: response.headers.get('set-cookie'),
      ...await response.json(),
    };
  }

  const first = await request();
  assert.match(first.setCookie, /HttpOnly; SameSite=Strict/);
  let session = first.session;
  const cookie = first.setCookie.split(';')[0];
  assert.equal(session.verifiedCount, 0);
  const math = session.challenges.find(stage => stage.type === 'math');
  const images = session.challenges.find(stage => stage.type === 'image-select');
  assert.equal(Object.hasOwn(math, 'correctAnswer'), false);
  assert.ok(images.images.every(image => !Object.hasOwn(image, 'category')));

  const act = (action, answer) => request(cookie, {
    action, answer, runId: session.runId, revision: session.revision,
  });

  const incorrect = await act('answer', null);
  assert.equal(incorrect.status, 422);
  assert.equal(incorrect.session.verifiedCount, 0);
  assert.equal(incorrect.session.mistakes, 1);
  session = incorrect.session;

  while (session.verifiedCount < session.challenges.length) {
    const stage = session.challenges[session.currentIndex];
    let answer;
    switch (stage.type) {
      case 'math':
        answer = stage.question.match(/\d+/g).map(Number).reduce((left, right) => left + right);
        break;
      case 'text-input':
        answer = stage.codeToType.toLowerCase();
        break;
      case 'image-select':
        answer = stage.images.filter(image => {
          const isCat = /\bcat\b/i.test(image.description);
          return isCat === (stage.targetCategory === 'cats');
        }).map(image => image.id);
        break;
    }
    const result = await act('answer', answer);
    assert.equal(result.status, 200);
    session = result.session;
  }

  assert.deepEqual((await request(cookie)).session, session);
  const restarted = await act('restart');
  assert.equal(restarted.status, 200);
  assert.equal(restarted.session.verifiedCount, 0);
  assert.notEqual(restarted.session.runId, session.runId);
  const newCookie = restarted.setCookie.split(';')[0];
  assert.notEqual(newCookie, cookie);

  const stale = await act('answer', 'Q6EP8');
  assert.equal(stale.status, 401);
  assert.equal(stale.setCookie, null);
  assert.equal((await request(cookie)).session.verifiedCount, 0);

  const replay = await request(newCookie, {
    action: 'answer',
    runId: session.runId,
    revision: session.revision,
    answer: 'Q6EP8',
    verifiedCount: 3,
  });
  assert.equal(replay.status, 409);
  assert.equal(replay.session.verifiedCount, 0);
});
