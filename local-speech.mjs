import { execFile } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const maxBytes = 2_000_000;
const bundledModel = fileURLToPath(new URL('./.models/ggml-large-v3-turbo-q5_0.bin', import.meta.url));
const bundledCli = fileURLToPath(new URL('./.models/whisper-cli', import.meta.url));
const model = process.env.WHISPER_MODEL ? resolve(process.env.WHISPER_MODEL) : bundledModel;
const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;
const pathDirectories = (process.env.PATH || '').split(delimiter).filter(Boolean);
let busy = false;

function availableFile(path, mode) {
  try {
    accessSync(path, mode);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function findExecutable(name, extras = []) {
  return [...extras, ...pathDirectories.map(directory => resolve(directory, name))]
    .find(path => availableFile(path, constants.X_OK));
}

const ffmpeg = findExecutable('ffmpeg');
const whisper = findExecutable('whisper-cli', [bundledCli]);
const modelAvailable = availableFile(model, constants.R_OK);
const localSpeechEnabled = modelAvailable && Boolean(ffmpeg && whisper);
const kannadaScript = /\p{Script=Kannada}/u;
const relatedScript = /[\p{Script=Tamil}\p{Script=Telugu}\p{Script=Malayalam}]/u;

export function localSpeechAvailable(host) {
  return localSpeechEnabled && loopbackHost.test(host || '');
}

export function localSpeechStatus() {
  if (localSpeechEnabled) return 'Local Whisper is ready. The green mic can detect the speech language in Auto mode.';
  if (process.env.WHISPER_MODEL && !modelAvailable) return 'Local Whisper model could not be read. Check WHISPER_MODEL.';
  if (modelAvailable) return `Local Whisper requires ${[!whisper && 'whisper-cli', !ffmpeg && 'ffmpeg'].filter(Boolean).join(' and ')}.`;
  return 'Using browser speech recognition. A local Whisper model is optional.';
}

async function readAudio(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Audio is too large');
    chunks.push(chunk);
  }
  if (size === 0) throw new Error('Audio is empty');
  return Buffer.concat(chunks);
}

export async function transcribe(request, response, language) {
  const respond = (code, body) => response.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  if (!localSpeechEnabled) return respond(404, { error: 'Local recognition is disabled.' });
  const host = request.headers.host;
  if (!host || !loopbackHost.test(host)
    || (request.headers.origin && request.headers.origin !== `http://${host}`)) {
    return respond(403, { error: 'Local recognition is available on localhost.' });
  }
  if (!['auto', 'en', 'kn'].includes(language) || !/^audio\/(?:webm|ogg|mp4|wav)(?:;|$)/.test(request.headers['content-type'] || '')) {
    return respond(400, { error: 'The audio format or language was unavailable.' });
  }
  if (Number(request.headers['content-length']) > maxBytes) return respond(413, { error: 'Try a shorter recording.' });
  if (busy) return respond(429, { error: 'Recognition is busy. Try again in a moment.' });
  busy = true;
  const abort = new AbortController();
  const onClose = () => { if (!response.writableFinished) abort.abort(); };
  response.once('close', onClose);
  let directory;
  try {
    const audio = await readAudio(request);
    directory = await mkdtemp(join(tmpdir(), 'street-voice-'));
    const clip = join(directory, 'clip');
    const wav = join(directory, 'clip.wav');
    await writeFile(clip, audio);
    await run(ffmpeg, ['-nostdin', '-v', 'error', '-i', clip, '-t', '18', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], { timeout: 10_000, signal: abort.signal });
    async function recognize(locale) {
      const { stdout } = await run(whisper, ['-m', model, '-f', wav, '-l', locale, '-ng', '-np', '-nt'], {
        timeout: 45_000, maxBuffer: 256_000, signal: abort.signal,
      });
      return stdout.trim().replace(/\s+/g, ' ');
    }
    const initial = await recognize(language);
    let text = initial;
    if (language === 'auto' && relatedScript.test(initial) && !kannadaScript.test(initial)) {
      // Short Kannada phrases can be decoded as a neighbouring language by the model.
      const retry = await recognize('kn').catch(() => '');
      if (kannadaScript.test(retry)) text = retry;
    }
    if (!response.destroyed) return respond(200, { text });
  } catch (error) {
    if (!response.destroyed) {
      console.warn('Local transcription failed:', error.code || error.signal || error.name);
      return respond(422, { error: 'I couldn’t transcribe that recording. Try speaking again or use the reply field.' });
    }
  } finally {
    response.off('close', onClose);
    busy = false;
    if (directory) await rm(directory, { recursive: true, force: true }).catch(() => {});
  }
}
