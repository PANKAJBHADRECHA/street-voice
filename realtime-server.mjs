import { readRealtimeConfig } from './local-env.mjs';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { transcriptionTerms } from './public/conversation.mjs';

const callsEndpoint = 'https://api.openai.com/v1/realtime/calls';
const defaultModel = 'gpt-realtime-2.1';
const bodyLimit = 96 * 1024;
const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const localAddress = /^(?:127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/i;
const isSdp = value => typeof value === 'string' && /^v=0\r?\n/.test(value);

function readDockerGateway() {
  if (process.env.STREET_VOICE_DOCKER_LOOPBACK !== '1') return '';
  try {
    const routes = readFileSync('/proc/net/route', 'utf8').split('\n');
    const route = routes.map(line => line.trim().split(/\s+/)).find(([, destination, gateway]) =>
      destination === '00000000' && /^[0-9a-f]{8}$/i.test(gateway) && gateway !== '00000000');
    return route ? Buffer.from(route[2], 'hex').reverse().join('.') : '';
  } catch { return ''; }
}

const dockerGateway = readDockerGateway();

function sameLocalOrigin(request) {
  const { host, origin } = request.headers;
  const address = request.socket.remoteAddress || '';
  // Compose publishes only on host loopback, with forwarded requests coming from its bridge gateway.
  const local = localAddress.test(address) || (dockerGateway && address.replace(/^::ffff:/i, '') === dockerGateway);
  return localHost.test(host || '') && local
    && (!origin || origin === `http://${host}`)
    && !['cross-site', 'same-site'].includes(request.headers['sec-fetch-site']);
}

function sameProductionOrigin(request, env) {
  if (env.VERCEL_ENV !== 'production' || env.STREET_VOICE_PUBLIC_REALTIME !== '1') return false;
  const productionHost = env.VERCEL_PROJECT_PRODUCTION_URL;
  const { host, origin, 'sec-fetch-site': fetchSite } = request.headers;
  if (!productionHost || host !== productionHost || (fetchSite && fetchSite !== 'same-origin')) return false;
  const productionOrigin = `https://${productionHost}`;
  return origin === productionOrigin || (request.method === 'GET' && !origin);
}

function samePreviewOrigin(request, env) {
  if (env.VERCEL_ENV !== 'preview' || env.VERCEL_GIT_COMMIT_REF !== 'voice-preview') return false;
  const allowed = [env.VERCEL_BRANCH_URL, env.VERCEL_URL].filter(Boolean);
  const { host, origin, 'sec-fetch-site': fetchSite } = request.headers;
  if (!allowed.includes(host) || (fetchSite && fetchSite !== 'same-origin')) return false;
  return origin === `https://${host}` || (request.method === 'GET' && !origin);
}

async function boundedText(stream) {
  let received = 0;
  const chunks = [];
  for await (const chunk of stream) {
    received += chunk.byteLength;
    if (received > bodyLimit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, received).toString('utf8');
}

function validOffer(value) {
  return isSdp(value?.sdp) && value.sdp.length <= 32_768
    && typeof value.instructions === 'string' && value.instructions.length <= 48_000
    && Array.isArray(value.tools) && value.tools.length <= 12
    && value.tools.every(tool => tool?.type === 'function' && typeof tool.name === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(tool.name)
      && typeof tool.description === 'string' && tool.parameters?.type === 'object');
}

export function createRealtimeHandler({
  apiKey: fixedKey, model: fixedModel, readConfig = readRealtimeConfig, fetcher = fetch, env = process.env,
  allowRequest = request => sameLocalOrigin(request) || sameProductionOrigin(request, env),
} = {}) {
  return async function handleRealtimeRoute(request, response, url) {
    const config = url.pathname === '/api/realtime/config';
    if (!config && url.pathname !== '/api/realtime/session') return false;

    response.setHeader('Cache-Control', 'no-store');
    const json = (status, payload) => {
      if (!response.destroyed) {
        response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(payload));
      }
      return true;
    };
    if (!allowRequest(request)) {
      return json(403, { error: 'Realtime voice is available on the configured Street Voice site or on localhost.' });
    }
    const method = config ? 'GET' : 'POST';
    if (request.method !== method) {
      response.setHeader('Allow', method);
      return json(405, { error: 'Method not allowed.' });
    }
    let settings;
    try {
      settings = await readConfig();
    } catch {
      return json(503, { error: 'Could not read the local .env file for Live AI voice.' });
    }
    const apiKey = fixedKey ?? settings.apiKey;
    const model = (fixedModel ?? settings.model) || defaultModel;
    if (config) return json(200, { available: Boolean(apiKey), model });
    if (!apiKey) return json(503, { error: 'Set OPENAI_API_KEY in the local .env file, then try again.' });
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
      return json(415, { error: 'Expected a JSON WebRTC session request.' });
    }
    if (Number(request.headers['content-length']) > bodyLimit) {
      return json(413, { error: 'The Realtime session request is too large.' });
    }

    let offer;
    try {
      const body = await boundedText(request.iterator({ destroyOnReturn: false }));
      if (body === null) {
        request.resume();
        return json(413, { error: 'The Realtime session request is too large.' });
      }
      offer = JSON.parse(body);
    } catch {
      return json(400, { error: 'Invalid JSON in the Realtime session request.' });
    }
    if (!validOffer(offer)) return json(400, { error: 'Invalid WebRTC offer or Realtime session context.' });

    const form = new FormData();
    form.set('sdp', offer.sdp);
    form.set('session', JSON.stringify({
      type: 'realtime',
      model,
      instructions: offer.instructions,
      tools: offer.tools,
      output_modalities: ['audio'],
      include: ['item.input_audio_transcription.logprobs'],
      audio: {
        input: {
          noise_reduction: { type: 'near_field' },
          transcription: { model: 'gpt-transcribe', keywords: transcriptionTerms },
          turn_detection: { type: 'semantic_vad', eagerness: 'auto', create_response: false, interrupt_response: true },
        },
        output: { voice: 'marin' },
      },
    }));

    const client = new AbortController();
    const onClose = () => { if (!response.writableFinished) client.abort(); };
    response.once('close', onClose);
    try {
      const upstream = await fetcher(callsEndpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/sdp' },
        body: form,
        redirect: 'error',
        signal: AbortSignal.any([client.signal, AbortSignal.timeout(25_000)]),
      });
      if (!upstream.ok) {
        await upstream.body?.cancel();
        const errors = {
          401: 'OpenAI rejected the configured API key.',
          403: 'This API key cannot access the selected Realtime model.',
          404: 'The configured OpenAI Realtime model was not found.',
          429: 'OpenAI Realtime reached a rate or usage limit.',
        };
        return json(upstream.status === 429 ? 429 : 502, {
          error: errors[upstream.status] || 'OpenAI could not start the Realtime voice session.',
        });
      }
      const answer = upstream.body && await boundedText(upstream.body);
      if (!isSdp(answer)) return json(502, { error: 'OpenAI returned an invalid WebRTC answer.' });
      if (!response.destroyed) response.writeHead(200, { 'Content-Type': 'application/sdp' }).end(answer);
      return true;
    } catch {
      return json(502, { error: 'Could not connect to OpenAI Realtime. Try again.' });
    } finally {
      response.off('close', onClose);
    }
  };
}

export const handleRealtimeRoute = createRealtimeHandler();

export function createPreviewRealtimeHandler(path, options = {}) {
  const env = options.env ?? process.env;
  const handle = createRealtimeHandler({ ...options, allowRequest: request => samePreviewOrigin(request, env) });
  return async function previewRealtime(request) {
    const url = new URL(request.url);
    if (url.pathname !== path) return new Response(null, { status: 404 });
    const source = request.body ? Readable.fromWeb(request.body) : Readable.from([]);
    source.method = request.method;
    source.headers = { ...Object.fromEntries(request.headers), host: url.host };
    const destination = new EventEmitter();
    const headers = new Headers();
    let status = 500;
    let body;
    destination.setHeader = (key, value) => headers.set(key, value);
    destination.writeHead = (code, values = {}) => {
      status = code;
      for (const [key, value] of Object.entries(values)) headers.set(key, value);
      return destination;
    };
    destination.end = value => {
      body = value;
      destination.writableFinished = true;
    };
    const abort = () => {
      destination.destroyed = true;
      destination.emit('close');
    };
    request.signal.addEventListener('abort', abort, { once: true });
    try {
      request.signal.throwIfAborted();
      await handle(source, destination, url);
      return new Response(body, { status, headers });
    } finally {
      request.signal.removeEventListener('abort', abort);
      if (!source.destroyed) source.destroy();
    }
  };
}
