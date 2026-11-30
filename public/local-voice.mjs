export function captureLocal(language, callbacks) {
  const abort = new AbortController();
  let stream;
  let context;
  let recorder;
  let sampleTimer;
  let deadline;
  let speechEnd;
  const chunks = [];

  function closeInput() {
    clearInterval(sampleTimer);
    clearTimeout(deadline);
    stream?.getTracks().forEach(track => track.stop());
    context?.close().catch(() => {});
    context = undefined;
  }

  async function sendAudio() {
    closeInput();
    if (abort.signal.aborted) return;
    callbacks.processing();
    try {
      const body = new Blob(chunks, { type: recorder.mimeType });
      const response = await fetch(`/api/transcribe?language=${language}`, { method: 'POST', body, signal: abort.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      const text = data.text || '';
      if (!abort.signal.aborted) {
        const unsupportedScript = /[\p{Script=Tamil}\p{Script=Telugu}\p{Script=Malayalam}]/u.test(text)
          && !/\p{Script=Kannada}/u.test(text);
        callbacks.result(text, !text || /^\[.*\]$/.test(text) || unsupportedScript, speechEnd || performance.now());
      }
    } catch (error) {
      if (!abort.signal.aborted) callbacks.error(error.message || 'Local recognition stopped. Try again.');
    }
  }

  function finish(end = performance.now()) {
    if (recorder?.state !== 'recording') return;
    speechEnd = end;
    clearInterval(sampleTimer);
    clearTimeout(deadline);
    recorder.stop();
  }

  async function start() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (abort.signal.aborted) return closeInput();
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      await context.resume();
      if (abort.signal.aborted) return closeInput();
      const format = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      recorder = new MediaRecorder(stream, format ? { mimeType: format } : undefined);
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => callbacks.error('Local recording stopped. Check your microphone and try again.');
      recorder.onstop = sendAudio;
      recorder.start();
      callbacks.start();
      const sample = new Float32Array(analyser.fftSize);
      let activeSince;
      let lastSpeech;
      sampleTimer = setInterval(() => {
        analyser.getFloatTimeDomainData(sample);
        const rms = Math.sqrt(sample.reduce((sum, level) => sum + level * level, 0) / sample.length);
        const now = performance.now();
        if (rms > 0.01) {
          activeSince ??= now;
          if (now - activeSince >= 65) lastSpeech = now;
        } else {
          activeSince = undefined;
        }
        if (lastSpeech && now - lastSpeech > 1_000) finish(lastSpeech);
      }, 40);
      deadline = setTimeout(() => {
        if (recorder.state !== 'recording') return;
        if (!lastSpeech) {
          callbacks.error('I didn’t hear speech. Try the mic again or dictate with Wispr Flow.');
          return;
        }
        finish(lastSpeech);
      }, 15_000);
    } catch {
      closeInput();
      if (!abort.signal.aborted) callbacks.error('Couldn’t open the local microphone. Check permissions or dictate with Wispr Flow.');
    }
  }

  start();
  return {
    finish,
    cancel() {
      abort.abort();
      if (recorder?.state === 'recording') recorder.stop();
      closeInput();
    },
  };
}
