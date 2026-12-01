import { defaults, isSaveConfirmation, locationHistory, newConversation, transcriptionTerms } from './conversation.mjs';
import { readMemory } from './memory.mjs';

export const guest = { id: 'guest', name: '' };
export const maxMessages = 160;
const prefix = 'street-voice';
const directoryKey = `${prefix}.profiles.v1`;
const activeKey = `${prefix}.active-profile.v1`;
const validProfileId = /^[a-z0-9-]{1,50}$/i;
const stages = ['issue', 'area', 'landmark', 'review', 'saved'];
const settingValues = {
  language: ['auto', 'kn', 'en'],
  tone: ['auto', 'friendly', 'formal', 'calm', 'firm'],
  style: ['guided', 'brief'],
  pace: ['normal', 'slow'],
  sound: [true, false],
  remember: [true, false],
};

export function cleanName(value) {
  if (typeof value !== 'string') return '';
  const name = value.trim().normalize('NFC').replace(/\s+/gu, ' ');
  return name.length <= 40 && name.split(' ').length <= 5 && /^[\p{L}][\p{L}\p{M}\p{Join_Control} .'’\-]*$/u.test(name) ? name : '';
}

export function parseIntroduction(text) {
  const introduction = text.match(/^(?:(?:(?:hi|h[ae]y|hello)[, ]+)?my name is|(?:hi|h[ae]y|hello)[, ]+i(?:['’]m|\s+(?:m|am))|(?:you can )?call me|ನನ್ನ ಹೆಸರು|nanna hesaru)\s+(.+)$/iu)?.[1];
  if (!introduction) return null;
  const boundary = /[.!।]\s+|,\s+(?=(?:i|we|there|it|a pothole)\b)|\s+and\s+(?=(?:i|we|there|it)\b)|\s+(?=(?:(?:i|we)\s+(?:found|saw|spotted|noticed|have|want|need)|there (?:is|was|are))\b)/iu.exec(introduction);
  const name = cleanName((boundary ? introduction.slice(0, boundary.index) : introduction).replace(/[.!‌,।]+$/u, ''));
  if (!name || /^(?:ಏನು|ಯಾವುದು|what|unknown)$/iu.test(name)) return null;
  if (/^(?:hi|h[ae]y|hello)[, ]+i(?:['’]m|\s+(?:m|am))\s/iu.test(text) && !parseNameAnswer(name)) return null;
  const remainder = boundary ? introduction.slice(boundary.index + boundary[0].length).trim() : '';
  return { name, remainder };
}

export function parseNameAnswer(text) {
  const candidate = text.trim().replace(/[.!।]+$/u, '').replace(/^(?:i['’]m|i am|it['’]s|this is)\s+/iu, '');
  if (isSaveConfirmation(text) || transcriptionTerms.some(term => term.toLowerCase() === candidate.toLowerCase())
    || /^(?:a|an|the|at|by|in|near|my|your|this|that|i|we|it|what|why|whose|who)\b|\b(?:yes|no|okay|sure|thanks|help|skip|fine|great|please|later|continue|anonymous|again|hello|pothole|report|area|road|station|library|confused|worried|frustrated|happy|tired|nervous|cyclist|commuter|resident)\b/iu.test(candidate)) return '';
  const name = cleanName(candidate);
  return name && name.split(' ').length <= 3 ? name : '';
}

function safeText(value, limit) {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}

function draft(value) {
  return {
    issue: value?.issue === 'Pothole' ? value.issue : '',
    area: safeText(value?.area, 90),
    landmark: safeText(value?.landmark, 90),
  };
}

function safeReports(entries) {
  if (!Array.isArray(entries)) return [];
  return entries.filter(item => typeof item?.id === 'string' && item.issue === 'Pothole')
    .slice(0, 50).map(item => ({ ...draft(item), id: safeText(item.id, 30) }));
}

function safeConversation(snapshot) {
  if (!snapshot?.state) return null;
  const state = {
    ...newConversation(),
    draft: draft(snapshot.state.draft),
    stage: stages.includes(snapshot.state.stage) ? snapshot.state.stage : 'issue',
    corrections: Number.isSafeInteger(snapshot.state.corrections) && snapshot.state.corrections >= 0 ? snapshot.state.corrections : 0,
    detectedLanguage: snapshot.state.detectedLanguage === 'kn' ? 'kn' : 'en',
    calmTurns: [1, 2, 3].includes(snapshot.state.calmTurns) ? snapshot.state.calmTurns : 0,
    pendingField: ['area', 'landmark'].includes(snapshot.state.pendingField) ? snapshot.state.pendingField : '',
    previousLocation: snapshot.state.previousLocation ? {
      area: safeText(snapshot.state.previousLocation.area, 90),
      landmark: safeText(snapshot.state.previousLocation.landmark, 90),
    } : null,
    locationChoice: snapshot.state.locationChoice?.area ? draft(snapshot.state.locationChoice) : null,
  };
  state.locations = locationHistory([...(Array.isArray(snapshot.state.locations) ? snapshot.state.locations.slice(-40).map(draft) : []), state.previousLocation, state.draft]);
  const messages = Array.isArray(snapshot.messages) ? snapshot.messages
    .slice(-maxMessages)
    .filter(message => ['assistant', 'user', 'uncertain'].includes(message?.role) && typeof message.text === 'string')
    .map(message => ({ role: message.role, text: safeText(message.text, 400), language: message.language === 'kn' ? 'kn' : '' })) : [];
  return {
    state, messages,
    lastReply: typeof snapshot.lastReply?.text === 'string' ? {
      key: safeText(snapshot.lastReply.key, 40),
      text: safeText(snapshot.lastReply.text, 1000),
      language: snapshot.lastReply.language === 'kn' ? 'kn' : 'en',
      tone: safeText(snapshot.lastReply.tone, 15),
      toneSource: safeText(snapshot.lastReply.toneSource, 20),
    } : null,
    savedReportId: safeText(snapshot.savedReportId, 30),
    memory: readMemory(snapshot.memory),
    reports: Array.isArray(snapshot.reports) ? safeReports(snapshot.reports) : undefined,
  };
}

export function createProfileStore(storage, generateId = () => crypto.randomUUID()) {
  const temporary = new Map();

  function read(key, fallback) {
    if (temporary.has(key)) return temporary.get(key) ?? fallback;
    try { return JSON.parse(storage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }

  function write(key, value) {
    try {
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify(value));
      temporary.delete(key);
      return true;
    } catch {
      temporary.set(key, value);
      return false;
    }
  }

  function profiles() {
    const entries = read(directoryKey, []);
    if (!Array.isArray(entries)) return [];
    return entries.filter(item => validProfileId.test(item?.id || '') && typeof item.name === 'string'
      && (cleanName(item.name) || (item.name === '' && Number.isSafeInteger(item.number) && item.number > 0)));
  }

  function profile(id) {
    return profiles().find(item => item.id === id) || guest;
  }

  function key(kind, id) {
    return id === guest.id ? `${prefix}.${kind}.v1` : `${prefix}.${kind}.v1.${id}`;
  }

  function reports(id) {
    const snapshot = read(key('conversation', id), null);
    return safeReports(snapshot?.reports ?? read(key('reports', id), []));
  }

  function addUnnamed(entries, id = generateId()) {
    const number = entries.reduce((max, item) => Math.max(max, Number.isSafeInteger(item.number) ? item.number : 0), 0) + 1;
    const next = { id, name: '', number };
    write(directoryKey, [...entries, next]);
    return next;
  }

  return {
    profiles,
    profile,
    named(name) {
      const normalized = cleanName(name).toLowerCase();
      return normalized ? profiles().find(item => item.name.toLowerCase() === normalized) : undefined;
    },
    resumeProfile(id) {
      const entries = profiles();
      const existing = entries.find(item => item.id === id);
      if (existing) return existing;
      const legacy = entries.find(item => item.id === guest.id);
      const hasLegacy = ['conversation', 'preferences', 'reports'].some(kind => read(key(kind, guest.id), null) !== null);
      if (!legacy && (id === guest.id || hasLegacy)) {
        const adopted = addUnnamed(entries, guest.id);
        if (id === guest.id || !entries.length) return adopted;
        return addUnnamed([...entries, adopted]);
      }
      return addUnnamed(entries);
    },
    createUnnamed: () => addUnnamed(profiles()),
    nameUnnamed(id, name) {
      const normalized = cleanName(name);
      const entries = profiles();
      const current = entries.find(item => item.id === id);
      if (!normalized || !current || current.name
        || entries.some(item => item.name.toLowerCase() === normalized.toLowerCase())) return null;
      const named = { ...current, name: normalized };
      write(directoryKey, entries.map(item => item.id === id ? named : item));
      return named;
    },
    active: () => profile(read(activeKey, guest.id)),
    select: id => write(activeKey, profile(id).id),
    findOrCreate(name) {
      const normalized = cleanName(name);
      if (!normalized) return null;
      const entries = profiles();
      const existing = entries.find(item => item.name.toLowerCase() === normalized.toLowerCase());
      if (existing) return { profile: existing, created: false };
      const next = { id: generateId(), name: normalized };
      write(directoryKey, [...entries, next]);
      return { profile: next, created: true };
    },
    preferences(id) {
      const saved = read(key('preferences', id), null);
      const preferences = { ...defaults, remember: id !== guest.id || profile(id) !== guest };
      for (const [field, allowed] of Object.entries(settingValues)) {
        if (allowed.includes(saved?.[field])) preferences[field] = saved[field];
      }
      return preferences;
    },
    savePreferences: (id, value) => write(key('preferences', id), value.remember ? value : { remember: false }),
    conversation: id => safeConversation(read(key('conversation', id), null)),
    saveConversation: (id, value) => write(key('conversation', id), value === null ? null : safeConversation(value)),
    newReport: value => ({ ...value, id: `BLR-${generateId().slice(0, 8).toUpperCase()}` }),
    reports,
    addReport(id, value) {
      const report = { ...value, id: `BLR-${generateId().slice(0, 8).toUpperCase()}` };
      const entries = [report, ...reports(id)].slice(0, 50);
      const snapshot = read(key('conversation', id), null);
      const stored = snapshot?.reports ? write(key('conversation', id), { ...snapshot, reports: entries })
        : write(key('reports', id), entries);
      return { report, entries, stored };
    },
  };
}
