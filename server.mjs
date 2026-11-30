import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localSpeechAvailable, localSpeechStatus, transcribe } from './local-speech.mjs';

const root = fileURLToPath(new URL('./public/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
};

createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Cache-Control', 'no-cache');
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/api/transcribe' && request.method === 'POST') {
    await transcribe(request, response, url.searchParams.get('language'));
    return;
  }
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const path = url.pathname;
  if (path === '/voice-config.json') {
    response.writeHead(200, { 'Content-Type': types['.json'] });
    response.end(request.method === 'HEAD' ? undefined : JSON.stringify({ localSpeech: localSpeechAvailable(request.headers.host) }));
    return;
  }
  if (path === '/healthz') {
    response.writeHead(200, { 'Content-Type': types['.json'] });
    response.end(request.method === 'HEAD' ? undefined : '{"status":"ok"}');
    return;
  }
  try {
    const name = decodeURIComponent(path === '/' ? '/index.html' : path);
    if (!/^\/[a-zA-Z0-9_./-]+$/.test(name) || name.split('/').some(part => part.startsWith('.'))) throw new Error('Unknown path');
    const file = join(root, name);
    const info = await stat(file);
    if (!info.isFile() || !types[extname(file)]) throw new Error('Unknown file');
    response.writeHead(200, { 'Content-Type': types[extname(file)], 'Content-Length': info.size });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Page not found');
  }
}).listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', function () {
  console.log(`Street Voice is listening on http://${this.address().address}:${this.address().port}`);
  console.log(localSpeechStatus());
});
