import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRealtimeHandler } from '../realtime-server.mjs';

async function startBridge(t, options) {
  const handle = createRealtimeHandler(options);
  const server = createServer(async (request, response) => {
    if (await handle(request, response, new URL(request.url, 'http://localhost'))) return;
    response.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

const payload = { sdp: 'v=0\r\ns=Test offer\r\n', instructions: 'Read the verified report location aloud.', tools: [] };
const sdpAnswer = 'v=0\r\ns=Test answer\r\n';

function startSession(origin, body = payload, requestOrigin = origin) {
  return fetch(`${origin}/api/realtime/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: requestOrigin },
    body: JSON.stringify(body),
  });
}

test('Realtime session sends an audio SDP handshake and waits for the browser to request a reply', async t => {
  const apiKey = 'test-key-kept-on-server';
  const origin = await startBridge(t, {
    apiKey,
    model: 'test-realtime-model',
    fetcher: async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/realtime/calls');
      assert.equal(options.headers.Authorization, `Bearer ${apiKey}`);
      assert.equal(options.body.get('sdp'), payload.sdp);
      const session = JSON.parse(options.body.get('session'));
      assert.equal(session.model, 'test-realtime-model');
      assert.equal(session.instructions, payload.instructions);
      assert.deepEqual(session.output_modalities, ['audio']);
      assert(session.audio.input.transcription.keywords.includes('Jayanagar'));
      assert.equal(session.audio.input.turn_detection.create_response, false);
      assert.equal(session.audio.input.turn_detection.interrupt_response, true);
      assert.deepEqual(session.include, ['item.input_audio_transcription.logprobs']);
      return new Response(sdpAnswer, { status: 201 });
    },
  });
  assert.deepEqual(await (await fetch(`${origin}/api/realtime/config`)).json(), {
    available: true, model: 'test-realtime-model',
  });
  const response = await startSession(origin);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/sdp');
  assert.equal(await response.text(), sdpAnswer);
});

test('Realtime routes reject cross-origin requests, invalid offers and oversized inputs', async t => {
  let calls = 0;
  const origin = await startBridge(t, { apiKey: 'test', fetcher: async () => { calls++; } });
  assert.equal((await startSession(origin, payload, 'https://other.example')).status, 403);
  assert.equal((await startSession(origin, { ...payload, sdp: 'invalid' })).status, 400);
  assert.equal((await startSession(origin, { ...payload, instructions: 'x'.repeat(100_000) })).status, 413);
  assert.equal(calls, 0);
});

test('Realtime reports missing credentials separately and hides sensitive upstream errors', async t => {
  const unavailable = await startBridge(t, { apiKey: '' });
  assert.equal((await (await fetch(`${unavailable}/api/realtime/config`)).json()).available, false);
  assert.equal((await startSession(unavailable)).status, 503);

  const rejected = await startBridge(t, {
    apiKey: 'test-key-kept-on-server',
    fetcher: async () => new Response('sensitive debug information', { status: 401 }),
  });
  const response = await startSession(rejected);
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'OpenAI rejected the configured API key.' });
});

test('Realtime uses credentials added to the local configuration after the server starts', async t => {
  let config = {};
  let sentKey;
  const origin = await startBridge(t, {
    readConfig: async () => config,
    fetcher: async (_url, options) => {
      sentKey = options.headers.Authorization;
      return new Response(sdpAnswer, { status: 201 });
    },
  });
  const status = async () => (await fetch(`${origin}/api/realtime/config`)).json();
  assert.equal((await status()).available, false);
  config = { apiKey: 'fixture', model: 'test-realtime-model' };
  assert.deepEqual(await status(), { available: true, model: 'test-realtime-model' });
  assert.equal((await startSession(origin)).status, 200);
  assert.equal(sentKey, 'Bearer fixture');
  config = {};
  assert.equal((await startSession(origin)).status, 503);
});
