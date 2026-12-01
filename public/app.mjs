import { defaults, newConversation, opening, profileReply, spokenLanguage } from './conversation.mjs';
import { isNameDeclined, isSpeakerHandoff, planTurn, reviewedDraft, serializeTurn } from './agent.mjs';
import { appendMemory, decisionSummary, emptyMemory, evidenceFor, journalQuestion, profileLabel, readTurnContext } from './memory.mjs';
import { createJournalArchive } from './journal.mjs';
import { createProfileStore, maxMessages, parseIntroduction, parseNameAnswer } from './profile-store.mjs';
import { connectRealtime } from './realtime.mjs';
import { createLiveInputQueue, liveInstructions, replayResponse, voiceResponse } from './live-turn.mjs';
import { getSpeakerConfig, recordSpeakerSample, getSpeakerEmbedding, matchSpeaker } from './speaker-id.mjs';

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  'status', 'statusText', 'voiceTools', 'mic', 'micHint', 'voiceHelp', 'voiceLanguage', 'play',
  'messages', 'turnForm', 'turnText', 'flowInput', 'draftStatus', 'issue', 'area', 'landmark',
  'draftHelp', 'save', 'restart', 'adaptation', 'measure', 'responseTime', 'corrections',
  'settings', 'openSettings', 'tone', 'style', 'pace', 'sound', 'remember', 'resetSettings',
  'reports', 'openReports', 'reportCount', 'reportList', 'sample',
  'profiles', 'openProfile', 'profileName', 'profileList', 'switchProfile', 'addProfile', 'newProfileName', 'profileError', 'newSpeaker',
  'openMemory', 'memory', 'memoryCurrent', 'memoryJournal', 'memoryOlder',
  'speakerControls', 'speakerStatus', 'enrollVoice', 'findVoice', 'forgetVoice', 'confirmVoice',
].map(id => [id, byId(id)]));

let storage;
try { storage = window.localStorage; } catch { /* Keep the session in memory if storage is blocked. */ }
const tabProfileKey = 'street-voice.profile-in-tab.v1';
let tabStorage;
let tabProfileId;
let indexedDB;
try {
  tabStorage = window.sessionStorage;
  tabProfileId = tabStorage.getItem(tabProfileKey);
} catch { /* The current profile stays in this page. */ }
try { indexedDB = window.indexedDB; } catch { /* The recent journal remains available. */ }
const store = createProfileStore(storage);
const archive = createJournalArchive(indexedDB);
let profile = await serializeTurn(window.navigator.locks, () => store.resumeProfile(tabProfileId));
let settings = store.preferences(profile.id);
let state = newConversation();
let messages = [];
let savedReports = [];
let savedReport;
let lastReply;
let memory = emptyMemory;
let mode = 'idle';
let composingReply = false;
let liveSession;
let liveModel = '';
let voiceConfigRequest;
let speakerCapture;
let suggestedProfile;
const enrollmentKey = 'street-voice.speaker-embeddings.v1';
const toneReasons = {
  concern: 'Keeping the tone calm after you expressed uncertainty or concern.',
  acknowledgment: 'Using a warmer tone to acknowledge your feedback.',
  history: 'Using the tone you previously said helped.',
  preference: 'Using the tone you selected.',
  default: 'Using the usual conversational tone.',
};

function setMode(next, help) {
  mode = next;
  const labels = {
    idle: [liveModel ? 'Ready for live voice' : 'Voice setup', 'Start live voice', 'Start live voice'],
    connecting: ['Connecting to OpenAI', 'Tap to stop', 'Stop live voice'],
    listening: ['Listening', 'Tap to stop', 'Stop live voice'],
    transcribing: ['Processing turn', 'Tap to stop', 'Stop live voice'],
    speaking: ['Speaking', 'Tap to stop', 'Stop live voice'],
    error: ['Voice needs your attention', 'Tap to retry', 'Retry live voice'],
  }[next];
  ui.status.dataset.mode = next;
  ui.voiceTools.dataset.mode = next;
  ui.statusText.textContent = labels[0];
  ui.micHint.textContent = labels[1];
  ui.mic.setAttribute('aria-label', labels[2]);
  ui.mic.setAttribute('aria-pressed', String(Boolean(liveSession)));
  ui.play.disabled = !liveModel || !settings.sound || !lastReply || Boolean(liveSession && !liveSession.connection);
  ui.voiceHelp.textContent = help ?? (liveModel
    ? `Audio is sent to OpenAI ${liveModel} during live voice.`
    : 'Add OPENAI_API_KEY to the local .env file to use voice. You can type a reply below.');
}

function messageElement({ role, text, language }) {
  const message = document.createElement('div');
  message.className = `message message--${role === 'assistant' ? 'assistant' : 'user'}`;
  const title = document.createElement('strong');
  title.textContent = { assistant: 'Street Voice', uncertain: 'Check transcript', user: profileLabel(profile) }[role];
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
  const latest = store.profile(profile.id);
  if (latest.name !== profile.name) {
    profile = latest;
    showProfile();
  }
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
  const { tone, toneSource } = turn.reply;
  const feedbackTurn = toneSource === 'history' ? context.helpfulTone?.turn : undefined;
  const related = [...new Set([
    ...(turn.related || []), feedbackTurn, ...(!turn.related ? evidenceFor(context, outcome) : []),
  ].filter(Boolean))].slice(0, 32);
  memory = appendMemory(context, {
    id: crypto.randomUUID(), at: new Date().toISOString(), question: input,
    sequence: (context.memory.journal.at(-1)?.sequence || context.memory.journal.length) + 1,
    answer: turn.reply.text, source, outcome, summary, tone, toneSource, related,
  }, { state, profile, settings, reports: savedReports, decision: summary, role: turn.role || context.role,
    helpfulTone: turn.helpfulTone, namePrompt: turn.namePrompt });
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
    return action();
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

function stopLiveVoice() {
  if (!liveSession) return;
  const session = liveSession;
  liveSession = undefined;
  session.inputQueue.close();
  session.abort.abort();
  session.connection?.close();
}

function voiceError(message) {
  stopLiveVoice();
  setMode('error', message);
}

function processTurn(input, options = {}) {
  if (!input.trim() && !options.uncertain) return;
  if (!options.live && liveSession?.connection && !liveSession.receiveOnly) {
    const liveInputId = crypto.randomUUID();
    liveSession.latestInput = liveInputId;
    options = { ...options, live: liveSession, liveInputId };
    setMode('transcribing', 'Reading your message and retrieving profile memory.');
  } else if (!options.live && liveSession) {
    stopLiveVoice();
    setMode('idle');
  }
  const expectedDraft = options.expectedDraft ?? reviewedDraft(state);
  if (options.uncertain || !journalQuestion(input)) {
    return updateConversation(() => processCurrentTurn(input, options, expectedDraft));
  }
  const selected = profile.id;
  return updateConversation(async () => {
    const history = await archive.history(selected, memory.journal).catch(() => memory.journal);
    if (profile.id === selected) processCurrentTurn(input, options, expectedDraft, history);
  });
}

function sendNextLiveReply(session) {
  const next = session.nextReply;
  if (!next || session.responding) return true;
  session.nextReply = undefined;
  if (next.inputId !== session.latestInput) return true;
  session.responding = next.turnId;
  session.turns.set(next.turnId, next);
  return Boolean(session.connection?.send(next.event));
}

function queueLiveReply(session, { turnId, review = '', event, speechEnd, closeAfter = false }) {
  session.nextReply = { inputId: session.latestInput, turnId, review, event, speechEnd, closeAfter, transcript: '' };
  if (!sendNextLiveReply(session)) voiceError('Live audio dropped. Tap the mic to reconnect.');
}

function deliverTurn(context, text, source, turn, live, speechEnd, liveInputId) {
  lastReply = turn.reply;
  bubble('assistant', lastReply.text, lastReply.language);
  if (!commitTurn(context, text, source, turn) && turn.confirmed) {
    ui.draftHelp.textContent = 'Your browser blocked storage. This report is available in this tab.';
  }
  if (!live || liveInputId !== live.latestInput) return;
  const turnId = memory.journal.at(-1).id;
  const review = ['confirm', 'recap'].includes(turn.reply.key) ? reviewedDraft(state) : '';
  const reply = { turnId, review, speechEnd, closeAfter: turn.reply.key === 'wait', event: voiceResponse(activeContext(), turn, turnId) };
  if (live === liveSession) {
    queueLiveReply(live, reply);
  } else if (!liveSession && profile.id !== live.profileId) {
    // Each switched profile gets its own provider session and history.
    startLiveVoice({ firstReply: reply });
  }
}

function processCurrentTurn(input, { uncertain = false, speechEnd, source = 'Text / Flow', live, liveInputId }, expectedDraft, history) {
  if (live && live !== liveSession) return;
  const text = input.trim().slice(0, 280);
  if (!text && !uncertain) return;
  let context = activeContext();
  if (!uncertain && isSpeakerHandoff(text)) {
    handOffSpeaker(context, text, source, live, speechEnd, liveInputId);
    return;
  }
  let introduction = uncertain ? null : parseIntroduction(text);
  const lastJournal = context.memory.journal.at(-1);
  const awaitingName = context.namePrompt === 'asked' && context.memory.current.some(item =>
    item.key === 'identity.namePrompt' && item.turn === lastJournal?.id);
  if (!introduction && !uncertain && !profile.name && awaitingName && !isNameDeclined(text)) {
    const name = parseNameAnswer(text);
    if (name) introduction = { name, remainder: '' };
  }
  if (introduction) {
    const existing = store.named(introduction.name);
    if (existing && existing.id !== profile.id) {
      const language = spokenLanguage(settings, /\p{Script=Kannada}/u.test(text) ? 'kn' : 'en');
      const reply = { key: 'selectProfile', language, text: language === 'kn'
        ? 'ಮುಂದುವರಿಸಲು ಪ್ರೊಫೈಲ್ ಪಟ್ಟಿಯಿಂದ ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಆಯ್ಕೆ ಮಾಡಿ.'
        : 'Choose your existing profile from the Profile menu to continue with its memory.' };
      bubble('user', text);
      deliverTurn(context, text, source, { reply }, live, speechEnd, liveInputId);
      return;
    }
    identify(introduction.name);
    context = activeContext();
    if (/[\u0c80-\u0cff]/u.test(text)) state.detectedLanguage = 'kn';
    if (!introduction.remainder) {
      bubble('user', text);
      const reply = profileReply(state, { ...settings, helpfulTone: context.helpfulTone?.value }, profile.name);
      deliverTurn(context, text, source, { reply }, live, speechEnd, liveInputId);
      return;
    }
  }
  if (text) bubble(uncertain ? 'uncertain' : 'user', text);
  const previousLanguage = state.detectedLanguage;
  const previousStage = state.stage;
  const previousTone = lastReply?.tone;
  const previousToneSource = lastReply?.toneSource;
  const turn = planTurn(context, introduction?.remainder || text, {
    uncertain, lastReply, reports: savedReports, expectedDraft, history,
  });
  state = turn.state;
  if (previousStage === 'saved' && state.stage !== 'saved') savedReport = undefined;
  if (introduction) {
    const thanks = turn.reply.language === 'kn' ? `ಧನ್ಯವಾದಗಳು, ${profile.name}.` : `Thanks, ${profile.name}.`;
    turn.reply = { ...turn.reply, text: `${thanks} ${turn.reply.text}` };
  }
  if (turn.preference && Object.keys(turn.preference).length) {
    applySettings(turn.preference, 'You asked for');
  } else if (settings.language === 'auto' && state.detectedLanguage !== previousLanguage) {
    ui.adaptation.textContent = `Switched replies to ${state.detectedLanguage === 'kn' ? 'Kannada' : 'English'} to match your message.`;
  } else if (settings.tone === 'auto' && (turn.reply.tone !== previousTone || turn.reply.toneSource !== previousToneSource)) {
    const explanation = toneReasons[turn.reply.toneSource];
    if (explanation) ui.adaptation.textContent = explanation;
  }
  if (turn.confirmed) record(turn.confirmed);
  updateDraft();
  ui.measure.hidden = false;
  ui.responseTime.hidden = true;
  deliverTurn(context, text, source, turn, live, speechEnd, liveInputId);
  if (uncertain && text) {
    ui.turnText.value = text;
    ui.turnText.focus();
  }
}

function keepSpokenAnswer(session, turnId, transcript) {
  return updateConversation(() => {
    if (profile.id !== session.profileId) return;
    const entry = memory.journal.find(event => event.id === turnId);
    if (!entry) return;
    entry.spokenAnswer = transcript.slice(0, 1000);
    const message = messages.at(-1);
    if (memory.journal.at(-1) === entry && message?.role === 'assistant' && message.text === entry.answer) {
      message.text = entry.spokenAnswer;
      lastReply = { ...lastReply, text: entry.spokenAnswer };
      const text = ui.messages.lastElementChild?.querySelector('p');
      if (text) text.textContent = entry.spokenAnswer;
    }
    if (saveConversation()) archive.append(profile.id, [entry]).catch(() => {});
  });
}

function handleLiveEvent(session, event) {
  if (session !== liveSession) return;
  switch (event.type) {
    case 'input_audio_buffer.speech_started':
      session.latestInput = event.item_id;
      session.inputQueue.start(event.item_id, session.reviewed);
      setMode('listening', 'Live AI voice is listening. You can interrupt by speaking.');
      break;
    case 'input_audio_buffer.speech_stopped':
      session.speechEnds.set(event.item_id, performance.now());
      session.inputQueue.committed(event.item_id);
      setMode('transcribing', 'Reading this turn and retrieving profile memory.');
      break;
    case 'input_audio_buffer.committed':
      session.inputQueue.committed(event.item_id);
      break;
    case 'conversation.item.input_audio_transcription.completed':
      session.inputQueue.complete(event.item_id, event.transcript, event.logprobs);
      break;
    case 'conversation.item.input_audio_transcription.failed':
      session.inputQueue.complete(event.item_id);
      break;
    case 'response.created': {
      const turnId = event.response?.metadata?.street_voice_turn;
      if (session.turns.has(turnId)) session.responses.set(event.response.id, turnId);
      break;
    }
    case 'output_audio_buffer.started': {
      const turn = session.turns.get(session.responses.get(event.response_id));
      if (turn?.speechEnd !== undefined) {
        ui.responseTime.hidden = false;
        ui.responseTime.textContent = `${Math.round(performance.now() - turn.speechEnd)} ms from detected pause to reply`;
      }
      setMode('speaking', session.receiveOnly ? 'Playing the last reply.' : 'Speak to interrupt the live reply.');
      break;
    }
    case 'response.output_audio_transcript.done': {
      const turn = session.turns.get(session.responses.get(event.response_id));
      if (turn && typeof event.transcript === 'string') turn.transcript = event.transcript;
      break;
    }
    case 'response.done': {
      const result = event.response;
      const turnId = result?.metadata?.street_voice_turn || session.responses.get(result?.id);
      const turn = session.turns.get(turnId);
      if (!turn) break;
      session.turns.delete(turnId);
      session.responses.delete(result.id);
      if (result.status === 'completed' && !turn.interrupted) {
        const transcript = turn.transcript || result.output?.flatMap(item => item.content || [])
          .map(part => part.transcript || '').join(' ').trim();
        session.reviews.set(result.id, { turnId, transcript, review: turn.review, closeAfter: turn.closeAfter });
      } else if (result.status === 'failed') {
        if (session.receiveOnly) {
          voiceError('OpenAI could not play the last reply. Try again.');
          break;
        }
        setMode('listening', 'The live model could not reply. Try speaking again.');
      }
      if (session.responding === turnId) session.responding = undefined;
      if (!sendNextLiveReply(session)) voiceError('Live audio dropped. Tap the mic to reconnect.');
      break;
    }
    case 'output_audio_buffer.stopped': {
      const spoken = session.reviews.get(event.response_id);
      if (spoken?.review) session.reviewed = spoken.review;
      if (spoken?.transcript && !session.receiveOnly) keepSpokenAnswer(session, spoken.turnId, spoken.transcript);
      session.reviews.delete(event.response_id);
      if (session.receiveOnly || spoken?.closeAfter) {
        stopLiveVoice();
        setMode('idle');
      } else if (mode === 'speaking') setMode('listening', 'Live AI voice is listening.');
      break;
    }
    case 'output_audio_buffer.cleared': {
      const turn = session.turns.get(session.responses.get(event.response_id));
      if (turn) turn.interrupted = true;
      session.reviews.delete(event.response_id);
      break;
    }
    case 'error':
      voiceError('OpenAI returned a live voice error. Tap the mic to reconnect.');
      break;
  }
}

async function startLiveVoice({ firstReply, receiveOnly = false } = {}) {
  if (!settings.sound) {
    setMode('error', 'Turn on spoken replies in Preferences to use live voice.');
    return;
  }
  stopLiveVoice();
  synchronizeConversation();
  const session = { profileId: profile.id, abort: new AbortController(), receiveOnly, turns: new Map(),
    speechEnds: new Map(), responses: new Map(), reviews: new Map(), reviewed: firstReply ? '' : reviewedDraft(state) };
  session.inputQueue = createLiveInputQueue(({ id, text, expectedDraft, uncertain }) => {
    const speechEnd = session.speechEnds.get(id);
    session.speechEnds.delete(id);
    if (session === liveSession) processTurn(text, { source: 'Live microphone', live: session, liveInputId: id, expectedDraft, uncertain, speechEnd });
  });
  liveSession = session;
  setMode('connecting', 'Connecting to your OpenAI Realtime session…');
  try {
    await checkLiveVoiceConfig();
    if (session !== liveSession) return;
    if (!liveModel) {
      voiceError('Add OPENAI_API_KEY to the local .env file, then tap the mic again. You can type a reply below.');
      return;
    }
    session.connection = await connectRealtime({
      instructions: liveInstructions(activeContext()), tools: [], receiveOnly, signal: session.abort.signal,
      onEvent: event => handleLiveEvent(session, event),
      onState: (phase, detail) => {
        if (session !== liveSession) return;
        if (phase === 'connected') {
          setMode(receiveOnly ? 'transcribing' : 'listening', receiveOnly
            ? 'Getting the last reply ready to play.' : `Connected to ${liveModel}. Speak normally and pause for a reply.`);
        } else if (phase === 'error' || phase === 'closed') {
          voiceError(detail || 'Live voice disconnected. Tap the mic to reconnect.');
        } else if (phase === 'disconnected') {
          setMode('connecting', detail || 'Reconnecting live voice…');
        }
      },
    });
    if (session !== liveSession) return;
    ui.play.disabled = receiveOnly;
    if (firstReply) queueLiveReply(session, firstReply);
  } catch (error) {
    if (session === liveSession) voiceError(error.message || 'Live voice could not connect. Tap to retry.');
  }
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
  stopLiveVoice();
  profile = next;
  try { tabStorage?.setItem(tabProfileKey, profile.id); } catch { /* The current profile stays in this page. */ }
  settings = store.preferences(profile.id);
  restoreConversation(snapshot);
  ui.turnText.value = '';
  composingReply = false;
  ui.measure.hidden = true;
  showProfile();
  ui.adaptation.textContent = snapshot
    ? 'Conversation resumed. Your draft and recent turns are here.'
    : 'Replies will follow your language, tone, and speaking preferences.';
  updateSettings();
  updateReports();
  updateDraft();
  setMode('idle');
}

function showProfile() {
  const label = profileLabel(profile);
  ui.profileName.textContent = label;
  ui.openProfile.setAttribute('aria-label', `Profile, ${label}`);
}

function identify(name) {
  const renamed = !profile.name && store.nameUnnamed(profile.id, name);
  if (renamed) {
    profile = renamed;
    showProfile();
    return true;
  }
  const selection = store.findOrCreate(name);
  if (!selection) return false;
  if (selection.profile.id === profile.id) return true;
  loadProfile(selection.profile);
  return true;
}

function handOffSpeaker(context, text, source, live, speechEnd, liveInputId) {
  const language = spokenLanguage(settings, /\p{Script=Kannada}/u.test(text) ? 'kn' : state.detectedLanguage);
  commitTurn(context, text, source, { reply: { key: 'speakerHandoff', text: '' } });
  loadProfile(store.createUnnamed());
  state.detectedLanguage = language;
  messages = [];
  ui.messages.replaceChildren();
  const label = profileLabel(profile);
  const openingReply = opening({ ...settings, language });
  const reply = { ...openingReply, key: 'askName', text: language === 'kn'
    ? `ಈಗ ಯಾರು ಮಾತನಾಡುತ್ತಿದ್ದಾರೆ? ನಿಮ್ಮ ಹೆಸರನ್ನು ಹೇಳಬಹುದು ಅಥವಾ ${label} ಆಗಿ ಮುಂದುವರಿಯಬಹುದು.`
    : `Who’s speaking now? You can share your name or continue as ${label}.` };
  deliverTurn(activeContext(), '', 'Profile', { reply, namePrompt: 'asked' }, live, speechEnd, liveInputId);
}

function startNextReport() {
  stopLiveVoice();
  const context = activeContext();
  state = { ...newConversation(), detectedLanguage: state.detectedLanguage, locations: state.locations };
  savedReport = undefined;
  const language = settings.language === 'auto' ? state.detectedLanguage : settings.language;
  lastReply = { ...opening({ ...settings, language, helpfulTone: context.helpfulTone?.value }), key: 'restart' };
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
    if (event.spokenAnswer) paragraph(detail, `Spoken reply: ${event.spokenAnswer}`);
    else if (event.answer) paragraph(detail, `${event.source === 'Live microphone' ? 'Prepared reply' : 'Reply'}: ${event.answer}`);
    if (event.tone && Object.hasOwn(toneReasons, event.toneSource)) {
      paragraph(detail, `Requested delivery was ${event.tone}. ${toneReasons[event.toneSource]}`);
    }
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

function voiceEnrollments() {
  try {
    const entries = JSON.parse(storage?.getItem(enrollmentKey) || '{}');
    return Object.fromEntries(store.profiles().filter(item => Array.isArray(entries?.[item.id]))
      .map(item => [item.id, entries[item.id]]));
  } catch { return {}; }
}

function updateSpeakerControls() {
  const enrollments = voiceEnrollments();
  ui.enrollVoice.disabled = Boolean(speakerCapture);
  ui.findVoice.disabled = Boolean(speakerCapture) || Object.keys(enrollments).length === 0;
  ui.forgetVoice.disabled = Boolean(speakerCapture);
  ui.forgetVoice.hidden = !enrollments[profile.id];
  ui.confirmVoice.hidden = !suggestedProfile;
  if (suggestedProfile) ui.confirmVoice.textContent = `Use ${profileLabel(suggestedProfile)}’s profile`;
}

async function captureSpeaker(enroll) {
  if (speakerCapture) return;
  const id = profile.id;
  const capture = new AbortController();
  speakerCapture = capture;
  suggestedProfile = undefined;
  updateSpeakerControls();
  ui.speakerStatus.textContent = 'Speak naturally for about five seconds.';
  try {
    const blob = await recordSpeakerSample({ signal: capture.signal });
    ui.speakerStatus.textContent = 'Comparing the voice sample on this Mac…';
    const embedding = await getSpeakerEmbedding(blob, { signal: capture.signal });
    if (capture.signal.aborted || !ui.profiles.open || profile.id !== id) return;
    const enrollments = voiceEnrollments();
    if (enroll) {
      if (!storage) throw new Error('This browser could not store the voice profile.');
      storage.setItem(enrollmentKey, JSON.stringify({ ...enrollments, [id]: embedding }));
      ui.speakerStatus.textContent = `Voice enrolled for ${profileLabel(profile)} in this browser.`;
    } else {
      const match = matchSpeaker(embedding, enrollments);
      if (match) suggestedProfile = store.profile(match.profileId);
      ui.speakerStatus.textContent = suggestedProfile
        ? `This sounds like ${profileLabel(suggestedProfile)}. Confirm before opening the profile.`
        : 'No clear match. Choose your profile from the list or try another sample.';
    }
  } catch (error) {
    if (!capture.signal.aborted) ui.speakerStatus.textContent = error.message || 'Voice matching could not finish.';
  } finally {
    if (speakerCapture === capture) {
      speakerCapture = undefined;
      updateSpeakerControls();
    }
  }
}

ui.mic.addEventListener('click', () => {
  if (liveSession) {
    stopLiveVoice();
    setMode('idle');
  } else startLiveVoice();
});
ui.play.addEventListener('click', () => {
  if (!lastReply || !settings.sound) return;
  const turnId = crypto.randomUUID();
  const firstReply = { turnId, event: replayResponse(lastReply, settings, turnId) };
  if (liveSession?.connection && !liveSession.receiveOnly) {
    queueLiveReply(liveSession, firstReply);
  } else startLiveVoice({ firstReply, receiveOnly: true });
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
  stopLiveVoice();
  setMode('idle', 'Hold your Wispr Flow shortcut (usually Fn), speak, release it, then review the text and press Send.');
  ui.turnText.focus();
});
ui.sample.addEventListener('click', () => processTurn('Jayanagar alli pothole ide, near the 4th Block bus stop.', { source: 'Sample' }));
ui.save.addEventListener('click', () => processTurn(settings.language === 'kn' || (settings.language === 'auto' && state.detectedLanguage === 'kn') ? 'ಹೌದು' : 'Yes'));
ui.restart.addEventListener('click', () => updateConversation(startNextReport));
function openDialog(dialog) {
  stopLiveVoice();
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
  const options = store.profiles().map(entry => new Option(profileLabel(entry), entry.id));
  ui.profileList.replaceChildren(...options);
  ui.profileList.value = profile.id;
  ui.newProfileName.value = '';
  ui.profileError.hidden = true;
  suggestedProfile = undefined;
  ui.speakerStatus.textContent = 'Record a short sample to enroll or find a profile on this Mac.';
  updateSpeakerControls();
  openDialog(ui.profiles);
});
ui.newSpeaker.addEventListener('click', () => {
  ui.profiles.close();
  processTurn('New speaker', { source: 'Profile' });
});
ui.profiles.addEventListener('close', () => {
  speakerCapture?.abort();
  suggestedProfile = undefined;
});
ui.enrollVoice.addEventListener('click', () => captureSpeaker(true));
ui.findVoice.addEventListener('click', () => captureSpeaker(false));
ui.forgetVoice.addEventListener('click', () => {
  const enrollments = voiceEnrollments();
  delete enrollments[profile.id];
  try {
    storage?.setItem(enrollmentKey, JSON.stringify(enrollments));
    ui.speakerStatus.textContent = 'This profile’s voice sample was removed.';
    suggestedProfile = undefined;
    updateSpeakerControls();
  } catch { ui.speakerStatus.textContent = 'This browser could not remove the voice sample.'; }
});
ui.confirmVoice.addEventListener('click', () => {
  if (!suggestedProfile) return;
  if (suggestedProfile.id !== profile.id) loadProfile(suggestedProfile);
  ui.profiles.close();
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
    const existing = store.named(name);
    if (identify(name)) {
      if (!existing) {
        const context = activeContext();
        deliverTurn(context, '', 'Profile', { reply: profileReply(state, { ...settings, helpfulTone: context.helpfulTone?.value }, profile.name) });
      }
      ui.profiles.close();
    } else {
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
    if (!liveSession) setMode('idle');
  });
});
for (const key of ['tone', 'style', 'pace', 'sound', 'remember']) {
  ui[key].addEventListener('change', () => {
    const value = ui[key].type === 'checkbox' ? ui[key].checked : ui[key].value;
    updateConversation(() => {
      chooseSettings({ [key]: value });
      if (key === 'sound') setMode('idle');
    });
  });
}
ui.resetSettings.addEventListener('click', () => {
  updateConversation(() => {
    chooseSettings(defaults);
    setMode('idle');
    ui.adaptation.textContent = 'Preferences reset to their defaults.';
  });
});
window.addEventListener('pagehide', () => {
  stopLiveVoice();
  speakerCapture?.abort();
});

loadProfile(profile);
if (profile.number) updateConversation(() => {
  if (!memory.current.some(item => item.key === 'persona.name')) {
    commitTurn(activeContext(), '', 'Profile', { reply: { key: 'assignProfile', text: '' } });
  }
});

function checkLiveVoiceConfig() {
  voiceConfigRequest ||= (async () => {
    const response = await fetch('/api/realtime/config', { signal: AbortSignal.timeout(3000) });
    const config = await response.json();
    if (!response.ok) throw new Error(config?.error || 'Could not check OpenAI Realtime.');
    liveModel = config.available && typeof config.model === 'string' ? config.model : '';
  })().finally(() => { voiceConfigRequest = undefined; });
  return voiceConfigRequest;
}

function refreshVoiceStatus() {
  if (liveSession) return;
  checkLiveVoiceConfig().then(() => {
    if (!liveSession && (mode === 'idle' || liveModel)) setMode('idle');
  }).catch(error => {
    if (!liveSession) setMode('error', error.message || 'Could not check OpenAI Realtime.');
  });
}

refreshVoiceStatus();
window.addEventListener('focus', refreshVoiceStatus);
getSpeakerConfig().then(config => { ui.speakerControls.hidden = !config.available; }).catch(() => {});
