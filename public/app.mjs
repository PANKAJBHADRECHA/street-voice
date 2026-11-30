import { defaults, handleTurn, microphoneLocale, newConversation, opening } from './conversation.mjs';
import { capture, speak, stopSpeaking, supported } from './voice.mjs';
import { captureLocal } from './local-voice.mjs';

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  'status', 'statusText', 'voiceTools', 'mic', 'micHint', 'voiceHelp', 'voiceLanguage', 'play',
  'messages', 'interim', 'turnForm', 'turnText', 'draftStatus', 'issue', 'area', 'landmark',
  'draftHelp', 'save', 'restart', 'adaptation', 'measure', 'responseTime', 'corrections',
  'settings', 'openSettings', 'style', 'pace', 'sound', 'remember', 'resetSettings',
  'reports', 'openReports', 'reportCount', 'reportList', 'sample',
].map(id => [id, byId(id)]));

const PREFS = 'street-voice.preferences.v1';
const REPORTS = 'street-voice.reports.v1';
let normalHelp = 'Browser speech recognition may use an online service. Wispr Flow works in the text field.';
const settings = { ...defaults, ...readLocal(PREFS, {}) };
let state = newConversation();
let savedReports = readLocal(REPORTS, []);
let savedReport;
let lastReply;
let listeningCancel;
let handsFree = false;
let mode = 'idle';
let playbackId = 0;
let playbackTimeout;
let listenTimeout;
let localSpeech = false;

function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function writeLocal(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

function setMode(next, help = normalHelp) {
  mode = next;
  const labels = {
    idle: ['Ready to listen', 'Tap to speak', 'Start listening'],
    connecting: ['Opening microphone', 'Connecting…', 'Stop listening'],
    listening: ['Listening', 'Tap to stop', 'Stop listening'],
    transcribing: ['Transcribing locally', 'Tap to cancel', 'Cancel transcription'],
    speaking: ['Speaking', 'Tap to interrupt', 'Interrupt and speak'],
    error: ['Voice needs your attention', 'Tap to retry', 'Retry microphone'],
  }[next];
  ui.status.dataset.mode = next;
  ui.voiceTools.dataset.mode = next;
  ui.statusText.textContent = labels[0];
  ui.micHint.textContent = labels[1];
  ui.mic.setAttribute('aria-label', labels[2]);
  ui.voiceHelp.textContent = help;
}

function bubble(actor, text, language) {
  const message = document.createElement('div');
  message.className = `message message--${actor === 'Street Voice' ? 'assistant' : 'user'}`;
  const title = document.createElement('strong');
  title.textContent = actor;
  const content = document.createElement('p');
  content.textContent = text;
  if (language) content.lang = language;
  message.append(title, content);
  ui.messages.append(message);
  if (ui.messages.childElementCount > 30) ui.messages.firstElementChild.remove();
  ui.messages.scrollTop = ui.messages.scrollHeight;
}

function updateDraft() {
  const placeholders = { issue: 'Awaiting description', area: 'Awaiting area', landmark: 'Awaiting location' };
  for (const [key, placeholder] of Object.entries(placeholders)) {
    ui[key].textContent = state.draft[key] || placeholder;
    ui[key].classList.toggle('filled', Boolean(state.draft[key]));
  }
  const review = state.stage === 'review';
  const saved = state.stage === 'saved';
  ui.draftStatus.textContent = saved ? 'Saved locally' : review ? 'Ready to review' : 'In progress';
  ui.draftHelp.textContent = saved ? `Demo reference ${savedReport.id}.` : review
    ? 'Say “yes” to save, or say what needs correcting.' : 'Location details appear here as you speak.';
  ui.save.hidden = !review;
  ui.restart.hidden = !saved;
  ui.sample.hidden = state.stage !== 'issue';
  ui.corrections.textContent = `${state.corrections} location ${state.corrections === 1 ? 'correction' : 'corrections'}`;
}

function updateSettings() {
  ui.voiceLanguage.value = settings.language;
  ui.style.value = settings.style;
  ui.pace.value = settings.pace;
  ui.sound.checked = settings.sound;
  ui.remember.checked = settings.remember;
}

function applySettings(changes, source) {
  Object.assign(settings, changes);
  updateSettings();
  const stored = writeLocal(PREFS, settings.remember ? settings : null);
  if (!Object.keys(changes).length) return;
  const adjusted = [];
  if (changes.language) adjusted.push({ auto: 'automatic reply language', kn: 'Kannada replies', en: 'English replies' }[settings.language]);
  if (changes.style) adjusted.push(settings.style === 'brief' ? 'shorter replies' : 'step-by-step replies');
  if (changes.pace) adjusted.push(settings.pace === 'slow' ? 'slower speech' : 'normal speaking pace');
  if ('sound' in changes) adjusted.push(settings.sound ? 'spoken playback' : 'text-only playback');
  const memory = settings.remember && stored ? 'Preferences remembered on this device.' : 'Preferences apply to this session.';
  ui.adaptation.textContent = adjusted.length ? `${source} ${adjusted.join(', ')}. ${memory}` : memory;
}

function updateReports() {
  ui.reportCount.hidden = !savedReports.length;
  ui.reportCount.textContent = savedReports.length;
  ui.reportList.replaceChildren();
  if (!savedReports.length) ui.reportList.textContent = 'You haven’t saved a demo report yet.';
  for (const report of savedReports) {
    const item = document.createElement('div');
    item.className = 'report-item';
    const id = document.createElement('strong');
    id.textContent = report.id;
    const description = document.createElement('p');
    description.textContent = `${report.issue} near ${report.landmark}, ${report.area}`;
    item.append(id, description);
    ui.reportList.append(item);
  }
}

function record(draft) {
  savedReport = { ...draft, id: `BLR-${crypto.randomUUID().slice(0, 8).toUpperCase()}` };
  savedReports = [savedReport, ...savedReports].slice(0, 50);
  const stored = writeLocal(REPORTS, savedReports);
  updateReports();
  return stored;
}

function stopCapture() {
  clearTimeout(listenTimeout);
  listeningCancel?.();
  listeningCancel = undefined;
  ui.interim.hidden = true;
}

function cancelPlayback() {
  playbackId += 1;
  clearTimeout(playbackTimeout);
  stopSpeaking();
}

function voiceError(message) {
  handsFree = false;
  stopCapture();
  setMode('error', message);
}

function beginListening() {
  stopCapture();
  cancelPlayback();
  if (!localSpeech && !supported) {
    voiceError('This browser doesn’t offer speech recognition. Open Chrome or dictate into the text field with Wispr Flow.');
    return;
  }
  setMode('connecting');
  try {
    const callbacks = {
      start: () => setMode('listening'),
      processing: () => setMode('transcribing'),
      interim: (text) => { ui.interim.textContent = text; ui.interim.hidden = false; },
      result: (text, uncertain, speechEnd) => processTurn(text, { uncertain, speechEnd, source: 'Microphone' }),
      error: voiceError,
    };
    listeningCancel = localSpeech
      ? captureLocal(settings.language, callbacks)
      : capture(microphoneLocale(settings, state.detectedLanguage), callbacks);
    listenTimeout = setTimeout(() => voiceError('The microphone timed out. Try again or use the text field.'), localSpeech ? 49_000 : 20_000);
  } catch {
    voiceError('Couldn’t start the microphone. Try again or use the text field.');
  }
}

function playReply(reply, speechEnd, force = false) {
  cancelPlayback();
  if (!reply || (!settings.sound && !force)) {
    if (handsFree) beginListening();
    else setMode('idle');
    return;
  }
  const id = playbackId;
  setMode('speaking');
  const finish = (message) => {
    if (id !== playbackId) return;
    clearTimeout(playbackTimeout);
    if (handsFree) {
      beginListening();
      if (message && mode === 'connecting') ui.voiceHelp.textContent = message;
    } else setMode('idle', message);
  };
  playbackTimeout = setTimeout(() => {
    if (id !== playbackId) return;
    cancelPlayback();
    if (handsFree) beginListening();
    else setMode('idle', 'Spoken playback timed out. You can still read the reply.');
  }, 15_000);
  speak(reply, settings.pace, {
    start: () => {
      if (id !== playbackId) return;
      if (speechEnd !== undefined) {
        ui.responseTime.hidden = false;
        ui.responseTime.textContent = `${Math.round(performance.now() - speechEnd)} ms to spoken reply`;
      }
    },
    end: () => finish(),
    unavailable: finish,
  });
}

function processTurn(input, { uncertain = false, speechEnd, source = 'Text / Flow' } = {}) {
  const text = input.trim().slice(0, 280);
  if (!text && !uncertain) return;
  stopCapture();
  if (source !== 'Microphone' || uncertain) handsFree = false;
  if (text) bubble(uncertain ? 'Check transcript' : 'You', text);
  const previousLanguage = state.detectedLanguage;
  const turn = handleTurn(state, text, settings, { uncertain });
  state = turn.state;
  if (turn.preference && Object.keys(turn.preference).length) {
    applySettings(turn.preference, 'You asked for');
  } else if (settings.language === 'auto' && state.detectedLanguage !== previousLanguage) {
    ui.adaptation.textContent = 'Switched this conversation to Kannada after hearing Kannada words.';
  }
  if (turn.confirmed) {
    handsFree = false;
    if (!record(turn.confirmed)) {
      turn.reply = { ...turn.reply, text: 'This browser blocked storage. Your report is available until you close this page.' };
    }
  }
  updateDraft();
  ui.measure.hidden = false;
  ui.responseTime.hidden = true;
  lastReply = turn.reply;
  bubble('Street Voice', lastReply.text, lastReply.language);
  if (uncertain && text) {
    ui.turnText.value = text;
    ui.turnText.focus();
  }
  playReply(lastReply, speechEnd);
}

function resetConversation() {
  handsFree = false;
  stopCapture();
  cancelPlayback();
  state = newConversation();
  savedReport = undefined;
  ui.messages.replaceChildren();
  ui.turnText.value = '';
  ui.measure.hidden = true;
  updateDraft();
  lastReply = opening(settings);
  bubble('Street Voice', lastReply.text, lastReply.language);
  setMode('idle');
}

ui.mic.addEventListener('click', () => {
  if (['listening', 'connecting', 'transcribing'].includes(mode)) {
    handsFree = false;
    stopCapture();
    setMode('idle');
    return;
  }
  handsFree = true;
  beginListening();
});
ui.play.addEventListener('click', () => {
  if (mode === 'speaking') {
    handsFree = false;
    cancelPlayback();
    setMode('idle');
    return;
  }
  stopCapture();
  handsFree = false;
  playReply(lastReply, undefined, true);
});
ui.turnForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = ui.turnText.value;
  ui.turnText.value = '';
  processTurn(text);
});
ui.sample.addEventListener('click', () => processTurn('Jayanagar alli pothole ide, near the 4th Block bus stop.', { source: 'Sample' }));
ui.save.addEventListener('click', () => processTurn(settings.language === 'kn' || (settings.language === 'auto' && state.detectedLanguage === 'kn') ? 'ಹೌದು' : 'Yes'));
ui.restart.addEventListener('click', resetConversation);
ui.openSettings.addEventListener('click', () => ui.settings.showModal());
ui.openReports.addEventListener('click', () => ui.reports.showModal());
ui.voiceLanguage.addEventListener('change', () => {
  applySettings({ language: ui.voiceLanguage.value }, 'You selected');
  if (handsFree && ['connecting', 'listening'].includes(mode)) beginListening();
  if (state.stage === 'issue' && ui.messages.childElementCount === 1) {
    lastReply = opening(settings);
    ui.messages.replaceChildren();
    bubble('Street Voice', lastReply.text, lastReply.language);
  }
});
for (const key of ['style', 'pace', 'sound', 'remember']) {
  ui[key].addEventListener('change', () => {
    const value = ui[key].type === 'checkbox' ? ui[key].checked : ui[key].value;
    applySettings({ [key]: value }, 'You selected');
    if (key === 'sound' && !value && mode === 'speaking') {
      cancelPlayback();
      if (handsFree) beginListening();
      else setMode('idle');
    }
  });
}
ui.resetSettings.addEventListener('click', () => {
  applySettings(defaults, 'Reset to');
  ui.adaptation.textContent = 'Preferences reset to their defaults.';
});
window.addEventListener('pagehide', () => {
  handsFree = false;
  stopCapture();
  cancelPlayback();
});

updateSettings();
updateReports();
resetConversation();

fetch('/voice-config.json')
  .then(response => response.ok ? response.json() : null)
  .then(config => {
    if (!config?.localSpeech) return;
    localSpeech = true;
    normalHelp = 'Recognition runs locally with Whisper. Wispr Flow also works in the text field.';
    if (mode === 'idle') setMode('idle');
  })
  .catch(() => {});
