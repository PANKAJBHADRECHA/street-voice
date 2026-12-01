import { execFile } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const maximumAudioBytes = 1_500_000;
const model = process.env.SPEAKER_MODEL || fileURLToPath(new URL('./.models/speaker.onnx', import.meta.url));
const python = process.env.SPEAKER_PYTHON || fileURLToPath(new URL('./.models/speaker-env/bin/python', import.meta.url));
const helper = fileURLToPath(new URL('./speaker-embedding.py', import.meta.url));
const formats = new Map([['audio/webm', 'matroska'], ['audio/ogg', 'ogg'], ['audio/mp4', 'mov'], ['audio/wav', 'wav']]);
const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;
const loopbackAddress = /^(?:::ffff:)?127\.0\.0\.1$|^::1$/;
let busy = false;

function accessibleFile(path, mode) {
  try {
    accessSync(path, mode);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

const ffmpeg = (process.env.PATH || '').split(delimiter).filter(Boolean)
  .map(directory => resolve(directory, 'ffmpeg'))
  .find(path => accessibleFile(path, constants.X_OK));

function runWithAudio(command, args, audio, signal) {
  return new Promise((resolve, reject) => {
    const child = execFile(command, args, { encoding: 'buffer', maxBuffer: 256_000, timeout: 12_000, signal },
      (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin.on('error', reject);
    child.stdin.end(audio);
  });
}

async function readAudio(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maximumAudioBytes) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

export async function handleSpeakerRoute(request, response, url) {
  if (url.pathname !== '/api/speaker/config' && url.pathname !== '/api/speaker/embed') return false;

  const isConfig = url.pathname === '/api/speaker/config';
  const method = isConfig ? 'GET' : 'POST';
  const respond = (status, json) => {
    if (!response.destroyed) {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(json));
    }
    return true;
  };
  const { host, origin } = request.headers;
  const local = loopbackHost.test(host || '') && loopbackAddress.test(request.socket.remoteAddress || '')
    && (!origin || origin === `http://${host}`);
  const available = local && Boolean(ffmpeg) && accessibleFile(python, constants.X_OK)
    && accessibleFile(model, constants.R_OK) && accessibleFile(helper, constants.R_OK);

  if (request.method !== method) {
    response.setHeader('Allow', method);
    return respond(405, { error: 'Method unavailable.' });
  }
  if (isConfig) return respond(200, { available });
  if (!local) return respond(403, { error: 'Speaker matching is available on localhost.' });
  if (!available) return respond(503, { error: 'The local speaker model is unavailable.' });

  const format = formats.get((request.headers['content-type'] || '').split(';')[0].trim());
  if (!format) return respond(415, { error: 'Record a supported audio sample and try again.' });
  if (Number(request.headers['content-length']) > maximumAudioBytes) {
    return respond(413, { error: 'Try a shorter voice sample.' });
  }
  if (busy) return respond(429, { error: 'Speaker matching is busy. Try again in a moment.' });

  busy = true;
  const abort = new AbortController();
  const onClose = () => { if (!response.writableFinished) abort.abort(); };
  response.once('close', onClose);
  try {
    const audio = await readAudio(request);
    if (!audio) return respond(413, { error: 'Try a shorter voice sample.' });
    if (!audio.length) return respond(400, { error: 'The voice sample was empty.' });
    const pcm = await runWithAudio(ffmpeg, ['-v', 'error', '-protocol_whitelist', 'pipe', '-f', format, '-i', 'pipe:0', '-t', '6', '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'], audio, abort.signal);
    const result = await runWithAudio(python, [helper, model], pcm, abort.signal);
    const embedding = JSON.parse(result.toString('utf8'));
    if (!Array.isArray(embedding) || embedding.length < 32 || embedding.length > 1024 || !embedding.every(Number.isFinite)) {
      return respond(422, { error: 'No clear voice was detected. Speak for a few seconds and try again.' });
    }
    return respond(200, { embedding });
  } catch {
    return respond(422, { error: 'The sample could not be processed. Speak for a few seconds and try again.' });
  } finally {
    response.off('close', onClose);
    busy = false;
  }
}
