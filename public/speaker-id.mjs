export async function getSpeakerConfig() {
  const response = await fetch('/api/speaker/config', { signal: AbortSignal.timeout(3_000) });
  return response.ok ? response.json() : { available: false };
}

export async function recordSpeakerSample({ signal } = {}) {
  signal?.throwIfAborted();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    throw new Error('Microphone recording is unavailable in this browser.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  try {
    signal?.throwIfAborted();
    const format = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
      .find(type => MediaRecorder.isTypeSupported(type));
    if (!format) throw new Error('This browser cannot record a compatible voice sample.');
    const recorder = new MediaRecorder(stream, { mimeType: format });
    const chunks = [];
    let timer;
    const onAbort = () => { if (recorder.state === 'recording') recorder.stop(); };
    try {
      return await new Promise((resolve, reject) => {
        recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
        recorder.onerror = () => reject(new Error('Voice recording stopped. Try again.'));
        recorder.onstop = () => {
          if (signal?.aborted) reject(signal.reason);
          else resolve(new Blob(chunks, { type: recorder.mimeType }));
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        recorder.start();
        timer = setTimeout(onAbort, 4_500);
      });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}

function validEmbedding(embedding) {
  return Array.isArray(embedding) && embedding.length >= 32 && embedding.length <= 1024 && embedding.every(Number.isFinite);
}

export async function getSpeakerEmbedding(blob, { signal } = {}) {
  const response = await fetch('/api/speaker/embed', {
    method: 'POST', headers: { 'Content-Type': blob.type }, body: blob, signal,
  });
  const data = await response.json();
  if (!response.ok || !validEmbedding(data.embedding)) {
    throw new Error(data.error || 'The local speaker model could not read the sample.');
  }
  return data.embedding;
}

export function matchSpeaker(embedding, enrollment) {
  if (!validEmbedding(embedding)) return null;
  const norm = Math.hypot(...embedding);
  if (!norm) return null;
  const scores = [];
  for (const [profileId, known] of Object.entries(enrollment || {})) {
    if (!validEmbedding(known) || known.length !== embedding.length) continue;
    const knownNorm = Math.hypot(...known);
    if (!knownNorm) continue;
    const dot = embedding.reduce((sum, value, index) => sum + value * known[index], 0);
    const score = dot / (norm * knownNorm);
    if (Number.isFinite(score)) scores.push({ profileId, score });
  }
  const [first, second] = scores.sort((left, right) => right.score - left.score);
  return first?.score >= 0.58 && (!second || first.score - second.score >= 0.08) ? first : null;
}
