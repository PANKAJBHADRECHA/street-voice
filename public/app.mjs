import { defaults, microphoneLocale, newConversation, opening, profileReply, spokenLanguage } from './conversation.mjs';
import { planTurn, reviewedDraft, serializeTurn } from './agent.mjs';
import { appendMemory, decisionSummary, emptyMemory, evidenceFor, readTurnContext } from './memory.mjs';
import { createJournalArchive } from './journal.mjs';
import { capture, speak, stopSpeaking, supported } from './voice.mjs';
import { captureLocal } from './local-voice.mjs';
import { createProfileStore, guest, maxMessages, parseIntroduction } from './profile-store.mjs';

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  'status', 'statusText', 'voiceTools', 'mic', 'micHint', 'voiceHelp', 'voiceLanguage', 'play',
  'messages', 'interim', 'turnForm', 'turnText', 'flowInput', 'draftStatus', 'issue', 'area', 'landmark',
  'draftHelp', 'save', 'restart', 'adaptation', 'measure', 'responseTime', 'corrections',
  'settings', 'openSettings', 'tone', 'style', 'pace', 'sound', 'remember', 'resetSettings',
  'reports', 'openReports', 'reportCount', 'reportList', 'sample',
  'profiles', 'openProfile', 'profileName', 'profileList', 'switchProfile', 'addProfile', 'newProfileName', 'profileError',
  'openMemory', 'memory', 'memoryCurrent', 'memoryJournal', 'memoryOlder',
].map(id => [id, byId(id)]));

let storage;
try { storage = window.localStorage; } catch { /* Keep the session in memory if storage is blocked. */ }
const tabProfileKey = 'street-voice.profile-in-tab.v1';
let tabStorage;
let tabProfileId = guest.id;
let indexedDB;
try {
  tabStorage = window.sessionStorage;
  tabProfileId = tabStorage.getItem(tabProfileKey) || guest.id;
} catch { /* The current profile stays in this page. */ }
try { indexedDB = window.indexedDB; } catch { /* The recent journal remains available. */ }
const store = createProfileStore(storage);
const archive = createJournalArchive(indexedDB);
let profile = store.profile(tabProfileId);
let settings = store.preferences(profile.id);
let state = newConversation();
let messages = [];
let savedReports = [];
let savedReport;
let lastReply;
let memory = emptyMemory;
let listeningCancel;
let finishRecording;
let handsFree = false;
let mode = 'idle';
let playbackId = 0;
let playbackTimeout;
let listenTimeout;
let localSpeech = false;
let composingReply = false;

function microphoneHelp() {
  if (localSpeech) return settings.language === 'auto'
    ? 'Local Whisper: speak in Kannada or English. Your reply is sent when you pause.'
    : `Local Whisper: speak in ${settings.language === 'kn' ? 'Kannada' : 'English'}. Your reply is sent when you pause.`;
  if (microphoneLocale(settings, state.detectedLanguage) === 'kn-IN') {
    return 'The green mic is set to Kannada in your browser. You can also dictate with Wispr Flow below.';
  }
  return settings.language === 'auto'
    ? 'Browser mic: Auto starts in English. Select ಕನ್ನಡ / Kannada for Kannada, or start the local Whisper server for automatic detection.'
    : 'The green mic is set to English in your browser. You can also dictate with Wispr Flow below.';
}

function setMode(next, help = microphoneHelp()) {
  mode = next;
  const labels = {
    idle: ['Ready to listen', 'Tap to speak', 'Start listening'],
    connecting: ['Opening microphone', 'Connecting…', 'Stop listening'],
    listening: finishRecording ? ['Listening', 'Tap to finish', 'Finish recording'] : ['Listening', 'Tap to stop', 'Stop listening'],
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

function messageElement({ role, text, language }) {
  const message = document.createElement('div');
  message.className = `message message--${role === 'assistant' ? 'assistant' : 'user'}`;
  const title = document.createElement('strong');
  title.textContent = { assistant: 'Street Voice', uncertain: 'Check transcript', user: profile.name || 'You' }[role];
  const content = document.createElement('p');
  content.textContent = text;
  if (language) content.lang = language;
  message.append(title, content);
  return message;
}

function bubble(role, text, language) {
  const message = { role, text, language };
  messages.push(message);
  ui.messages.append(messageElement(message));
  if (messages.length > maxMessages) {
    messages.shift();
    ui.messages.firstElementChild.remove();
  }
  ui.messages.scrollTop = ui.messages.scrollHeight;
}

function saveConversation() {
  return store.saveConversation(profile.id, { state, messages, lastReply, memory, reports: savedReports, savedReportId: savedReport?.id });
}

function activeContext() {
  return readTurnContext({ state, memory }, profile, settings, state);
}

function synchronizeConversation() {
  const snapshot = store.conversation(profile.id);
  if (settings.remember) settings = store.preferences(profile.id);
  if (!snapshot || snapshot.memory.journal.at(-1)?.id === memory.journal.at(-1)?.id) {
    savedReports = store.reports(profile.id);
    return;
  }
  restoreConversation(snapshot);
  updateReports();
  updateSettings();
  updateDraft();
}

function commitTurn(context, input, source, turn) {
  const outcome = turn.reply.key;
  const summary = decisionSummary(outcome, turn);
  memory = appendMemory(context, {
    id: crypto.randomUUID(), at: new Date().toISOString(), question: input,
    sequence: (context.memory.journal.at(-1)?.sequence || context.memory.journal.length) + 1,
    answer: turn.reply.text, source, outcome, summary, related: evidenceFor(context, outcome),
  }, { state, profile, settings, reports: savedReports, decision: summary, role: turn.role || context.role });
  const stored = saveConversation();
  const selected = profile.id;
  if (stored) archive.append(selected, memory.journal).catch(() => {
    if (profile.id === selected) ui.adaptation.textContent = 'Recent memory is available. This browser could not keep the full journal.';
  });
  else ui.adaptation.textContent = 'Your browser blocked storage. This turn is available in this tab.';
  return stored;
}

function updateConversation(action) {
  const selectedProfile = profile.id;
  return serializeTurn(window.navigator.locks, () => {
    if (profile.id !== selectedProfile) return;
    synchronizeConversation();
    action();
  }).catch(() => voiceError('This change could not be saved. Try again.'));
}

function updateDraft() {
  const placeholders = { issue: 'Awaiting description', area: 'Awaiting area', landmark: 'Awaiting location' };
  for (const [key, placeholder] of Object.entries(placeholders)) {
    ui[key].textContent = state.draft[key] || placeholder;
    ui[key].classList.toggle('filled', Boolean(state.draft[key]));
  }
  const review = state.stage === 'review';
  const saved = state.stage === 'saved';
  ui.draftStatus.textContent = saved ? 'Saved locally' : state.pendingField ? 'Editing location' : review ? 'Ready to review' : 'In progress';
  ui.draftHelp.textContent = saved ? (savedReport ? `Demo reference ${savedReport.id}.` : 'This report was saved.') : state.locationChoice
    ? `Say “correction” or “another pothole” for ${state.locationChoice.area}.` : state.pendingField
    ? `Say the new ${state.pendingField === 'area' ? 'area' : 'road or landmark'} to continue reviewing.`
    : review ? 'Say “yes” to save, or say what needs correcting.' : 'Location details appear here as you speak.';
  ui.save.hidden = !review || Boolean(state.pendingField || state.locationChoice);
  ui.restart.hidden = !saved;
  ui.sample.hidden = state.stage !== 'issue';
  ui.corrections.textContent = `${state.corrections} location ${state.corrections === 1 ? 'correction' : 'corrections'}`;
}

function updateSettings() {
  ui.voiceLanguage.value = settings.language;
  ui.tone.value = settings.tone;
  ui.style.value = settings.style;
  ui.pace.value = settings.pace;
  ui.sound.checked = settings.sound;
  ui.remember.checked = settings.remember;
}

function applySettings(changes, source) {
  Object.assign(settings, changes);
  updateSettings();
  const stored = store.savePreferences(profile.id, settings);
  if (!Object.keys(changes).length) return;
  const adjusted = [];
  if (changes.language) adjusted.push({ auto: 'automatic reply language', kn: 'Kannada replies', en: 'English replies' }[settings.language]);
  if (changes.tone) adjusted.push(`${changes.tone === 'auto' ? 'adaptive' : changes.tone} tone`);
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
  savedReport = store.newReport(draft);
  savedReports = [savedReport, ...savedReports].slice(0, 50);
  updateReports();
}

function stopCapture() {
  clearTimeout(listenTimeout);
  listeningCancel?.();
  listeningCancel = undefined;
  finishRecording = undefined;
  ui.interim.hidden = true;
}

function cancelPlayback() {
  playbackId += 1;
  clearTimeout(playbackTimeout);
  stopSpeaking();
}

function pauseVoice() {
  handsFree = false;
  stopCapture();
  cancelPlayback();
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
    if (localSpeech) {
      const recording = captureLocal(settings.language, callbacks);
      listeningCancel = recording.cancel;
      finishRecording = recording.finish;
    } else {
      listeningCancel = capture(microphoneLocale(settings, state.detectedLanguage), callbacks);
    }
    listenTimeout = setTimeout(() => voiceError('The microphone timed out. Try again or use the text field.'), localSpeech ? 120_000 : 20_000);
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

function processTurn(input, options = {}) {
  const expectedDraft = reviewedDraft(state);
  stopCapture();
  return updateConversation(() => processCurrentTurn(input, options, expectedDraft));
}

function processCurrentTurn(input, { uncertain = false, speechEnd, source = 'Text / Flow' }, expectedDraft) {
  const text = input.trim().slice(0, 280);
  if (!text && !uncertain) return;
  if (source !== 'Microphone' || uncertain) handsFree = false;
  let context = activeContext();
  const introduction = uncertain ? null : parseIntroduction(text);
  if (introduction) {
    const existing = store.named(introduction.name);
    if (existing && existing.id !== profile.id) {
      handsFree = false;
      const language = spokenLanguage(settings, /\p{Script=Kannada}/u.test(text) ? 'kn' : 'en');
      lastReply = { key: 'selectProfile', language, text: language === 'kn'
        ? 'ಮುಂದುವರಿಸಲು ಪ್ರೊಫೈಲ್ ಪಟ್ಟಿಯಿಂದ ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಆಯ್ಕೆ ಮಾಡಿ.'
        : 'Choose your existing profile from the Profile menu to continue with its memory.' };
      bubble('user', text);
      bubble('assistant', lastReply.text, lastReply.language);
      commitTurn(context, text, source, { reply: lastReply });
      playReply(lastReply, speechEnd);
      return;
    }
    const keepListening = handsFree;
    identify(introduction.name);
    handsFree = keepListening;
    context = activeContext();
    if (/[\u0c80-\u0cff]/u.test(text)) state.detectedLanguage = 'kn';
    if (!introduction.remainder) {
      bubble('user', text);
      lastReply = profileReply(state, settings, profile.name);
      bubble('assistant', lastReply.text, lastReply.language);
      commitTurn(context, text, source, { reply: lastReply });
      playReply(lastReply, speechEnd);
      return;
    }
  }
  if (text) bubble(uncertain ? 'uncertain' : 'user', text);
  const previousLanguage = state.detectedLanguage;
  const previousStage = state.stage;
  const previousTone = lastReply?.tone;
  const turn = planTurn(context, introduction?.remainder || text, {
    uncertain, lastReply, reports: savedReports, expectedDraft,
  });
  state = turn.state;
  if (turn.reply.key === 'wait') handsFree = false;
  if (previousStage === 'saved' && state.stage !== 'saved') savedReport = undefined;
  if (introduction) {
    const thanks = turn.reply.language === 'kn' ? `ಧನ್ಯವಾದಗಳು, ${profile.name}.` : `Thanks, ${profile.name}.`;
    turn.reply = { ...turn.reply, text: `${thanks} ${turn.reply.text}` };
  }
  if (turn.preference && Object.keys(turn.preference).length) {
    applySettings(turn.preference, 'You asked for');
  } else if (settings.language === 'auto' && state.detectedLanguage !== previousLanguage) {
    ui.adaptation.textContent = `Switched replies to ${state.detectedLanguage === 'kn' ? 'Kannada' : 'English'} to match your message.`;
  } else if (settings.tone === 'auto' && turn.reply.tone !== previousTone) {
    ui.adaptation.textContent = turn.reply.tone === 'calm'
      ? 'Using a calmer tone and asking for one detail at a time.'
      : 'Using the usual conversational tone.';
  }
  if (turn.confirmed) {
    handsFree = false;
    record(turn.confirmed);
  }
  updateDraft();
  ui.measure.hidden = false;
  ui.responseTime.hidden = true;
  lastReply = turn.reply;
  bubble('assistant', lastReply.text, lastReply.language);
  if (!commitTurn(context, text, source, turn) && turn.confirmed) {
    ui.draftHelp.textContent = 'Your browser blocked storage. This report is available in this tab.';
  }
  if (uncertain && text) {
    ui.turnText.value = text;
    ui.turnText.focus();
  }
  playReply(lastReply, speechEnd);
}

function restoreConversation(snapshot) {
  savedReports = store.reports(profile.id);
  state = snapshot?.state || newConversation();
  memory = snapshot?.memory || emptyMemory;
  messages = snapshot?.messages || [];
  savedReport = savedReports.find(report => report.id === snapshot?.savedReportId);
  lastReply = snapshot?.lastReply || opening(activeContext().settings);
  ui.messages.replaceChildren(...messages.map(messageElement));
  if (!messages.length) bubble('assistant', lastReply.text, lastReply.language);
  ui.messages.scrollTop = ui.messages.scrollHeight;
}

function loadProfile(next, snapshot = store.conversation(next.id)) {
  pauseVoice();
  profile = next;
  try { tabStorage?.setItem(tabProfileKey, profile.id); } catch { /* The current profile stays in this page. */ }
  settings = store.preferences(profile.id);
  restoreConversation(snapshot);
  ui.turnText.value = '';
  composingReply = false;
  ui.measure.hidden = true;
  ui.profileName.textContent = profile.name || 'Guest';
  ui.openProfile.setAttribute('aria-label', `Profile, ${profile.name || 'Guest'}`);
  ui.adaptation.textContent = snapshot
    ? 'Conversation resumed. Your draft and recent turns are here.'
    : 'Replies will follow your language, tone, and speaking preferences.';
  updateSettings();
  updateReports();
  updateDraft();
  setMode('idle');
}

function identify(name) {
  const selection = store.findOrCreate(name);
  if (!selection) return false;
  if (selection.profile.id === profile.id) return true;
  loadProfile(selection.profile);
  return true;
}

function startNextReport() {
  pauseVoice();
  const context = activeContext();
  state = { ...newConversation(), detectedLanguage: state.detectedLanguage, locations: state.locations };
  savedReport = undefined;
  const language = settings.language === 'auto' ? state.detectedLanguage : settings.language;
  lastReply = { ...opening({ ...settings, language }), key: 'restart' };
  bubble('assistant', lastReply.text, lastReply.language);
  commitTurn(context, 'Start another report', 'Report button', { reply: lastReply });
  updateDraft();
  setMode('idle');
}

function renderMemory(history = activeContext().memory.journal, limit = 30) {
  const context = activeContext();
  const entries = new Map();
  ui.memoryCurrent.replaceChildren();
  ui.memoryJournal.replaceChildren();
  const paragraph = (parent, value) => {
    const element = document.createElement('p');
    element.textContent = value;
    parent.append(element);
  };
  const visibleEvents = history.slice(-limit).reverse();
  for (const event of visibleEvents) {
    const detail = document.createElement('details');
    const summary = document.createElement('summary');
    const date = new Date(event.at);
    const when = Number.isNaN(date.getTime()) ? event.at : date.toLocaleString();
    summary.textContent = `${when} · ${event.question || event.source}`;
    detail.append(summary);
    paragraph(detail, event.summary);
    if (event.answer) paragraph(detail, `Reply: ${event.answer}`);
    for (const change of event.changes) {
      paragraph(detail, `${change.label}: ${change.before || '—'} → ${change.after || '—'} (${change.status})`);
    }
    entries.set(event.id, detail);
    ui.memoryJournal.append(detail);
  }
  function linkTo(parent, eventId, label) {
    if (!history.some(event => event.id === eventId)) return;
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'text-button';
    link.textContent = label;
    link.addEventListener('click', () => {
      const entry = entries.get(eventId);
      if (entry) {
        entry.open = true;
        entry.querySelector('summary').focus();
        entry.scrollIntoView({ block: 'nearest' });
      } else {
        renderMemory(history, history.length).get(eventId)?.querySelector('summary').click();
      }
    });
    parent.append(link);
  }
  for (const event of visibleEvents) {
    const detail = entries.get(event.id);
    for (const id of event.related) linkTo(detail, id, 'Related turn');
  }
  for (const item of context.memory.current) {
    const row = document.createElement('li');
    row.textContent = `${item.label}: ${item.value} (${item.status}) `;
    linkTo(row, item.turn, 'Source turn');
    ui.memoryCurrent.append(row);
  }
  if (!history.length) paragraph(ui.memoryJournal, 'The journal starts with your next turn.');
  ui.memoryOlder.hidden = history.length <= limit;
  ui.memoryOlder.onclick = () => renderMemory(history, limit + 30);
  return entries;
}

ui.mic.addEventListener('click', () => {
  if (mode === 'listening' && finishRecording) {
    finishRecording();
    setMode('transcribing');
    return;
  }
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
  if (composingReply) return;
  const text = ui.turnText.value;
  ui.turnText.value = '';
  processTurn(text);
});
ui.turnText.addEventListener('compositionstart', () => { composingReply = true; });
ui.turnText.addEventListener('compositionend', () => { composingReply = false; });
ui.turnText.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.isComposing || composingReply || event.keyCode === 229)) event.preventDefault();
});
ui.flowInput.addEventListener('click', () => {
  pauseVoice();
  setMode('idle', 'Hold your Wispr Flow shortcut (usually Fn), speak, release it, then review the text and press Send.');
  ui.turnText.focus();
});
ui.sample.addEventListener('click', () => processTurn('Jayanagar alli pothole ide, near the 4th Block bus stop.', { source: 'Sample' }));
ui.save.addEventListener('click', () => processTurn(settings.language === 'kn' || (settings.language === 'auto' && state.detectedLanguage === 'kn') ? 'ಹೌದು' : 'Yes'));
ui.restart.addEventListener('click', () => updateConversation(startNextReport));
function openDialog(dialog) {
  pauseVoice();
  setMode('idle');
  dialog.showModal();
}

ui.openSettings.addEventListener('click', () => openDialog(ui.settings));
ui.openMemory.addEventListener('click', () => {
  synchronizeConversation();
  renderMemory();
  openDialog(ui.memory);
  const selected = profile.id;
  archive.history(selected, memory.journal).then(history => {
    if (ui.memory.open && profile.id === selected && history.length > memory.journal.length) renderMemory(history);
  }).catch(() => {});
});
ui.openReports.addEventListener('click', () => {
  savedReports = store.reports(profile.id);
  updateReports();
  openDialog(ui.reports);
});
ui.openProfile.addEventListener('click', () => {
  const options = [guest, ...store.profiles()].map(entry => new Option(entry.name || 'Guest', entry.id));
  ui.profileList.replaceChildren(...options);
  ui.profileList.value = profile.id;
  ui.newProfileName.value = '';
  ui.profileError.hidden = true;
  openDialog(ui.profiles);
});
ui.switchProfile.addEventListener('submit', event => {
  event.preventDefault();
  const selected = store.profile(ui.profileList.value);
  if (selected.id !== profile.id) loadProfile(selected);
  ui.profiles.close();
});
ui.addProfile.addEventListener('submit', event => {
  event.preventDefault();
  const name = ui.newProfileName.value;
  updateConversation(() => {
    if (identify(name)) ui.profiles.close();
    else {
      ui.profileError.textContent = 'Enter a name using letters, spaces, or common name punctuation.';
      ui.profileError.hidden = false;
    }
  });
});

function chooseSettings(changes) {
  const context = activeContext();
  applySettings(changes, 'You selected');
  const labels = Object.entries(changes).map(([key, value]) => `${key}: ${value}`).join(', ');
  commitTurn(context, labels, 'Preferences', { reply: { key: 'settings', text: '' } });
}

ui.voiceLanguage.addEventListener('change', () => {
  const language = ui.voiceLanguage.value;
  updateConversation(() => {
    chooseSettings({ language });
    if (handsFree && ['connecting', 'listening'].includes(mode)) beginListening();
    else if (mode === 'idle' || mode === 'error') setMode('idle');
  });
});
for (const key of ['tone', 'style', 'pace', 'sound', 'remember']) {
  ui[key].addEventListener('change', () => {
    const value = ui[key].type === 'checkbox' ? ui[key].checked : ui[key].value;
    updateConversation(() => {
      chooseSettings({ [key]: value });
      if (key === 'sound' && !value && mode === 'speaking') {
        cancelPlayback();
        if (handsFree) beginListening();
        else setMode('idle');
      }
    });
  });
}
ui.resetSettings.addEventListener('click', () => {
  updateConversation(() => {
    chooseSettings(defaults);
    ui.adaptation.textContent = 'Preferences reset to their defaults.';
  });
});
window.addEventListener('pagehide', pauseVoice);

loadProfile(profile);

ui.mic.disabled = true;
fetch('/voice-config.json', { signal: AbortSignal.timeout(3_000) })
  .then(response => response.ok ? response.json() : null)
  .then(config => {
    if (!config?.localSpeech) return;
    localSpeech = true;
    if (mode === 'idle') setMode('idle');
  })
  .catch(() => {})
  .finally(() => { ui.mic.disabled = false; });
