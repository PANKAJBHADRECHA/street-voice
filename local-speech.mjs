import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const maxBytes = 2_000_000;
const model = process.env.WHISPER_MODEL;
let busy = false;

export const localSpeechEnabled = Boolean(model);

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
  if (!host || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
    || (request.headers.origin && request.headers.origin !== `http://${host}`)) {
    return respond(403, { error: 'Local recognition is available on localhost.' });
  }
  if (!['auto', 'en', 'kn'].includes(language) || !/^audio\/(?:webm|ogg|mp4|wav)(?:;|$)/.test(request.headers['content-type'] || '')) {
    return respond(400, { error: 'The audio format or language was unavailable.' });
  }
  if (Number(request.headers['content-length']) > maxBytes) return respond(413, { error: 'Try a shorter recording.' });
  if (busy) return respond(429, { error: 'Recognition is busy. Try again in a moment.' });
  busy = true;
  let directory;
  try {
    const audio = await readAudio(request);
    directory = await mkdtemp(join(tmpdir(), 'street-voice-'));
    const clip = join(directory, 'clip');
    const wav = join(directory, 'clip.wav');
    await writeFile(clip, audio);
    await run('ffmpeg', ['-nostdin', '-v', 'error', '-i', clip, '-t', '18', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], { timeout: 10_000 });
    const hint = language === 'kn'
      ? 'ಬೆಂಗಳೂರಿನ ರಸ್ತೆ. ಜಯನಗರ, ಇಂದಿರಾನಗರ, ಕೋರಮಂಗಲ, ವೈಟ್‌ಫೀಲ್ಡ್, ಯಲಹಂಕ.'
      : 'A street in Bengaluru. Jayanagar, Indiranagar, Koramangala, Whitefield, Yelahanka.';
    const { stdout } = await run('whisper-cli', ['-m', model, '-f', wav, '-l', language, '--prompt', hint, '-np', '-nt'], { timeout: 35_000, maxBuffer: 256_000 });
    return respond(200, { text: stdout.trim().replace(/\s+/g, ' ') });
  } catch {
    return respond(422, { error: 'I couldn’t process that audio. Try a shorter recording or use Wispr Flow.' });
  } finally {
    busy = false;
    if (directory) await rm(directory, { recursive: true, force: true }).catch(() => {});
  }
}
