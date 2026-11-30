const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const synthesis = window.speechSynthesis;

export const supported = Boolean(Recognition);

const recognitionMessages = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser, or dictate into the text field with Wispr Flow.',
  'service-not-allowed': 'This browser has disabled speech recognition. Use Chrome or dictate into the text field.',
  'audio-capture': 'No microphone is available. Check your input device and try again.',
  'network': 'Speech recognition could not connect. Try again or use the text field.',
  'language-not-supported': 'This browser could not recognise that language. Switch languages or dictate with Wispr Flow.',
  'no-speech': 'I didn’t hear speech. Try the mic again or use the text field.',
};

export function capture(language, callbacks) {
  const recognizer = new Recognition();
  recognizer.lang = language;
  recognizer.interimResults = true;
  recognizer.continuous = false;
  recognizer.maxAlternatives = 1;
  let received = false;
  let muted = false;
  let speechEnd;
  recognizer.onstart = () => { if (!muted) callbacks.start(); };
  recognizer.onspeechend = () => { speechEnd = performance.now(); };
  recognizer.onresult = (event) => {
    if (muted || received) return;
    const result = event.results[event.resultIndex];
    const alternative = result[0];
    if (!result.isFinal) {
      callbacks.interim(alternative.transcript);
      return;
    }
    received = true;
    callbacks.result(alternative.transcript, alternative.confidence > 0 && alternative.confidence < 0.54, speechEnd);
  };
  recognizer.onnomatch = () => {
    if (muted || received) return;
    received = true;
    callbacks.result('', true, speechEnd);
  };
  recognizer.onerror = ({ error }) => {
    if (muted || received || error === 'aborted') return;
    received = true;
    callbacks.error(recognitionMessages[error] || 'Speech recognition stopped. Try the mic again or use the text field.');
  };
  recognizer.onend = () => { if (!muted && !received) callbacks.error(recognitionMessages['no-speech']); };
  recognizer.start();
  return () => {
    muted = true;
    recognizer.abort();
  };
}

export function speak(reply, pace, callbacks) {
  if (!synthesis || !window.SpeechSynthesisUtterance) {
    callbacks.unavailable('Spoken playback is unavailable in this browser. You can read each reply below.');
    return;
  }
  const utterance = new SpeechSynthesisUtterance(reply.text);
  const voices = synthesis.getVoices();
  utterance.lang = reply.language === 'kn' ? 'kn-IN' : 'en-IN';
  utterance.voice = voices.find(voice => voice.lang.replace('_', '-').toLowerCase() === utterance.lang.toLowerCase())
    || voices.find(voice => voice.lang.toLowerCase().startsWith(`${reply.language}-`))
    || null;
  if (reply.language === 'kn' && !utterance.voice && voices.length) {
    callbacks.unavailable('A Kannada voice is unavailable on this device. You can read the reply or switch playback to English.');
    return;
  }
  utterance.rate = pace === 'slow' ? 0.77 : 1;
  utterance.pitch = { friendly: 1.06, calm: 0.95, formal: 0.98, firm: 0.92 }[reply.tone] || 1;
  utterance.onstart = callbacks.start;
  utterance.onend = callbacks.end;
  utterance.onerror = () => callbacks.unavailable('Couldn’t play that reply. You can read it or try Play last reply.');
  synthesis.speak(utterance);
}

export function stopSpeaking() {
  synthesis?.cancel();
}

// Start loading system voices before the first reply, particularly on Chromium.
synthesis?.getVoices();
