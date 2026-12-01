import { isRetainableTone } from './conversation.mjs';

export const journalLimit = 120;
const fields = ['issue', 'area', 'landmark'];
const personaFields = ['language', 'tone', 'style', 'pace', 'sound'];
const limits = { id: 60, at: 40, question: 280, answer: 1000, spokenAnswer: 1000, outcome: 40, source: 30, summary: 180, tone: 15, toneSource: 20 };
const fieldNames = { issue: 'Issue', area: 'Area', landmark: 'Landmark', language: 'Reply language', tone: 'Tone', style: 'Detail', pace: 'Pace', sound: 'Spoken replies' };

export const emptyMemory = { current: [], journal: [] };
export const profileLabel = profile => profile.name || (profile.number ? `User ${profile.number}` : 'Guest');

const text = (value, size) => typeof value === 'string' ? value.slice(0, size) : '';
const normalizeWords = value => value.toLocaleLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

function rows(values, limit, size, map) {
  return Array.isArray(values) ? values.slice(-limit).filter(value => value && typeof value === 'object').map(map).filter(value => value[size]) : [];
}

export function readMemory(value) {
  const current = rows(value?.current, 130, 'key', item => ({
    key: text(item.key, 220), label: text(item.label, 70), value: text(item.value, 220),
    group: ['fact', 'decision', 'persona'].includes(item.group) ? item.group : 'fact',
    status: text(item.status, 35), turn: text(item.turn, 60), at: text(item.at, 40),
  }));
  const journal = rows(value?.journal, journalLimit, 'id', entry => ({
    ...Object.fromEntries(Object.entries(limits).map(([key, size]) => [key, text(entry[key], size)])),
    sequence: Number.isSafeInteger(entry.sequence) ? entry.sequence : 0,
    related: Array.isArray(entry.related) ? entry.related.slice(0, 32).map(id => text(id, 60)).filter(Boolean) : [],
    changes: rows(entry.changes, 130, 'label', change => ({
      label: text(change.label, 70), before: text(change.before, 220), after: text(change.after, 220),
      status: text(change.status, 35),
    })),
  }));
  return { current, journal };
}

function normalizedLocation(place) {
  return [place.area, place.landmark].map(value => (value || '').toLocaleLowerCase().trim()).join('|');
}

const placeLabel = place => [place.landmark, place.area].filter(Boolean).join(', ');

export function readTurnContext(snapshot, profile, settings, state) {
  const memory = readMemory(snapshot?.memory);
  const prior = memory.current;
  return {
    memory,
    name: profile.name,
    label: profileLabel(profile),
    namePrompt: prior.find(item => item.key === 'identity.namePrompt' && ['asked', 'declined'].includes(item.value))?.value,
    settings,
    state: snapshot?.state || state,
    preferences: prior.filter(item => item.group === 'persona' && item.key !== 'persona.name'),
    role: prior.find(item => item.key === 'persona.role' && item.status === 'self-declared')?.value || '',
    helpfulTone: settings.remember ? prior.find(item => item.key === 'feedback.tone'
      && item.status === 'user feedback' && isRetainableTone(item.value)) : undefined,
    locations: (snapshot?.state || state).locations || [],
  };
}

export function isMemoryQuestion(input) {
  if (/^(?:(?:what|which) (?:are|is|do|did) (?:my |you )?(?:remember about )?(?:preferences|persona|preferred (?:tone|pace|language))|what do you (?:remember|know) about me|ನನ್ನ ಆದ್ಯತೆಗಳು ಏನು)[\s.!?]*$/iu.test(input)) return 'persona';
  if (/^(?:why did you (?:say|ask|do) that|what was your (?:last )?decision|what changed(?: recently)?|ಏನು ಬದಲಾಯಿತು)[\s.!?]*$/iu.test(input)) return 'trace';
  return '';
}

export function journalQuestion(input) {
  const question = input.trim();
  if (/^(?:what did i (?:say|tell you) (?:first|at the (?:start|beginning))|ನಾನು ಮೊದಲು ಏನು ಹೇಳಿದೆ)[\s.!?]*$/iu.test(question)) {
    return { first: true };
  }
  const topic = question.match(/^(?:what did i (?:say|tell you) about (?:the )?(.+?)|(.+?) ಬಗ್ಗೆ ನಾನು ಏನು ಹೇಳಿದೆ)[\s.!?]*$/iu);
  const words = topic && normalizeWords(topic[1] || topic[2]);
  return words ? { topic: words } : null;
}

export function recallStatement(journal, request) {
  const eligible = entry => (entry.source === 'Microphone' || entry.source === 'Live microphone' || entry.source === 'Text / Flow')
    && entry.question && entry.outcome !== 'unclear' && !journalQuestion(entry.question);
  if (request.first) return journal.find(eligible);
  return journal.findLast(entry => eligible(entry)
    && ` ${normalizeWords(entry.question)} `.includes(` ${request.topic} `));
}

function currentEntries({ state, profile, settings, reports, decision, role, helpfulTone, namePrompt }) {
  const entry = (key, label, value, group, status) => ({ key, label, value, group, status });
  const entries = [];
  if (profile.name || profile.number) {
    entries.push(entry('persona.name', 'Name', profileLabel(profile), 'persona', profile.name ? 'self-declared' : 'assigned'));
  }
  if (!profile.name && ['asked', 'declined'].includes(namePrompt)) {
    entries.push(entry('identity.namePrompt', 'Name prompt', namePrompt, 'fact', namePrompt === 'asked' ? 'awaiting response' : 'user declined'));
  }
  if (role) entries.push(entry('persona.role', 'Role', role, 'persona', 'self-declared'));
  if (settings.remember) {
    if (isRetainableTone(helpfulTone)) entries.push(entry('feedback.tone', 'Tone that helped', helpfulTone, 'fact', 'user feedback'));
    for (const field of personaFields) {
      entries.push(entry(`persona.${field}`, fieldNames[field], String(settings[field]), 'persona', 'profile preference'));
    }
  }
  for (const field of fields) {
    if (state.draft[field]) entries.push(entry(`draft.${field}`, fieldNames[field], state.draft[field], 'fact',
      state.stage === 'saved' ? 'user-confirmed' : 'draft'));
  }
  for (const place of state.locations || []) {
    entries.push(entry(`location.${normalizedLocation(place)}`, 'Mentioned location', placeLabel(place), 'fact', 'mentioned'));
  }
  for (const report of reports) {
    entries.push(entry(`report.${report.id}`, 'Saved report', `${report.id} · ${placeLabel(report)}`, 'fact', 'user-confirmed'));
  }
  if (decision) entries.push(entry('decision.latest', 'Latest decision', decision, 'decision', 'recorded'));
  return entries;
}

export function appendMemory(context, event, observed) {
  const previous = new Map(context.memory.current.map(item => [item.key, item]));
  const changes = [];
  const current = currentEntries({ ...observed, helpfulTone: observed.helpfulTone || context.helpfulTone?.value,
    namePrompt: observed.namePrompt || context.namePrompt }).map(item => {
    const before = previous.get(item.key);
    previous.delete(item.key);
    if (item.group !== 'decision' && before?.value === item.value && before?.status === item.status) return before;
    changes.push({ label: item.label, before: before?.value || '', after: item.value, status: item.status });
    return { ...item, turn: event.id, at: event.at };
  });
  for (const prior of previous.values()) changes.push({ label: prior.label, before: prior.value, after: '', status: 'removed' });
  return readMemory({
    current,
    journal: [...context.memory.journal, { ...event, changes }],
  });
}

export function evidenceFor(context, outcome) {
  if (outcome === 'memoryTrace') {
    const previous = [...context.memory.journal].reverse().find(event => event.outcome !== 'memoryTrace');
    return previous ? [previous.id] : [];
  }
  if (outcome === 'repeat') {
    const previous = [...context.memory.journal].reverse().find(event => event.answer);
    return previous ? [previous.id] : [];
  }
  const relevant = context.memory.current.filter(item => (
    outcome === 'identity' || outcome === 'memoryPersona' ? item.group === 'persona'
      : outcome === 'memoryTrace' || outcome === 'repeat' ? item.group === 'decision'
        : item.group !== 'decision'
  ));
  return [...new Set(relevant.map(item => item.turn).filter(Boolean))].slice(-32);
}

export function decisionSummary(outcome, turn) {
  if (outcome === 'saved' && turn.confirmed) return turn.namePrompt === 'asked'
    ? 'Saved after explicit confirmation and asked the speaker’s name after finishing the report.'
    : 'Saved a complete draft after explicit confirmation.';
  if (turn.namePrompt === 'asked') return 'Asked what to call the speaker and kept the provisional profile active.';
  if (turn.preference && Object.keys(turn.preference).length) return 'Applied the requested speaking preferences and continued the conversation.';
  const decisions = {
    assignProfile: 'Assigned a provisional profile for this speaker.',
    introduce: 'Recorded the name the speaker gave for their profile.',
    nameDeclined: 'Kept the provisional profile after the speaker chose to continue without sharing a name.',
    speakerHandoff: 'Opened a separate provisional profile for a different speaker.',
    selectProfile: 'Kept the active profile and requested an explicit profile selection.',
    unclear: 'Requested a clearer transcript and preserved the draft.',
    confirm: 'Read back the complete draft for confirmation.',
    locationChoice: 'Asked whether the new area belongs to a new report or a correction.',
    locationFound: 'Recalled a location from the current profile.',
    locationHistory: 'Listed locations previously mentioned in this profile.',
    earlierLocation: 'Recalled the earlier location from the current profile.',
    settings: 'Applied preferences chosen in the settings.',
    restart: 'Opened a new draft and retained existing location history.',
    memoryPersona: 'Answered from this profile’s explicit preferences.',
    memoryTrace: 'Recalled the previous recorded decision.',
    memoryRecall: 'Recalled an earlier statement from this profile’s journal.',
    memoryRecallMissing: 'Found no matching statement in this profile’s available journal.',
    feedback: 'Acknowledged that the previous reply helped.',
    personaRole: 'Recorded the role the user explicitly described.',
    staleConfirmation: 'Kept the draft unsaved because the reviewed draft changed.',
    cancelled: 'Closed the active draft at the user’s request.',
    identity: 'Reported the selected local profile name.',
  };
  return decisions[outcome] || 'Answered or requested the next detail using the current draft and profile.';
}
