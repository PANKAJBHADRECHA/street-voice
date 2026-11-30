export const defaults = { language: 'auto', style: 'guided', pace: 'normal', sound: true, remember: false };

const places = new Map([
  ['Jayanagar', /jaya\s*nag(?:ar|ara)|jai[ao]\s*naga(?:r)?\b|ಜಯನಗರ/i],
  ['Indiranagar', /indira\s*nag(?:ar|ara)|ಇಂದಿರಾನಗರ/i],
  ['Koramangala', /kora\s*mangala|ಕೋರಮಂಗಲ|ಕೊರಮಂಗಲ/i],
  ['Whitefield', /white\s*field|ವೈಟ್‌?ಫೀಲ್ಡ್/i],
  ['Malleshwaram', /mall?e(?:sh|s)waram|ಮಲ್ಲೇಶ್ವರಂ/i],
  ['HSR Layout', /\bhsr(?:\s+layout)?\b|ಎಚ್\s*ಎಸ್\s*ಆರ್/i],
  ['BTM Layout', /\bbtm(?:\s+layout)?\b|ಬಿಟಿಎಂ/i],
  ['Banashankari', /bana\s*shankari|ಬನಶಂಕರಿ/i],
  ['JP Nagar', /\b(?:jp|j p)\s*nagar|ಜೆ\s*ಪಿ\s*ನಗರ/i],
  ['Yelahanka', /yelahanka|ಯಲಹಂಕ/i],
  ['Hebbal', /hebba[lr]|ಹೆಬ್ಬಾಳ/i],
  ['Electronic City', /electronic\s*city|ಎಲೆಕ್ಟ್ರಾನಿಕ್\s*ಸಿಟಿ/i],
]);

const kannada = /[\u0c80-\u0cff]|\b(?:alli|hattira|ide|illa|beda|beku|raste|gundi|maadi|maḍi|kodi|haudu|sari|hel[ui]|kannu|kannadadalli)\b/i;
const pothole = /\bp[ao]t\s*h{1,2}oles?\b|\b(?:road|raste)(?:[ -]?alli)?\s+(?:hole|gundi)|\bgundi\b|ಗುಂಡಿ|ಕುಳಿ|ಪ[ಾೋ]ಟ್‌?ಹೋಲ್|ಪಾಥೋಲ್/i;
const confirmation = /^(?:(?:yes|yeah|yep|correct|confirm|that's right|that's correct|go ahead|submit|send|okay|ok|sure|haudu|sari|submit maadi|sari submit maadi|ಹೌದು|ಸರಿ|ಸಲ್ಲಿಸಿ|ಸರಿ ಸಲ್ಲಿಸಿ|ಸಲ್ಲಿಕೆ ಮಾಡಿ)[\s.!?,]*)+$/iu;
const correction = /\b(?:actually|instead|i meant|make (?:it|that)|change (?:it |that )?to|correction|no[, ]|illa|alla)\b|ಅಲ್ಲ|ಬದಲಿಸಿ/i;
const negative = /^(?:no|nope|cancel|don['’]t send|illa|beda|ಬೇಡ|ಇಲ್ಲ|ರದ್ದು)\s*[.!?]*$/iu;
const cancel = /^(?:cancel(?: (?:the |my |this )?(?:report|draft))?|discard(?: (?:the |my |this )?(?:report|draft))?|start over|ರದ್ದು|ರದ್ದು ಮಾಡಿ|ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ|cancel maadi)\s*[.!?]*$/iu;
const noise = /^(?:\[noise\]|\[inaudible\]|\[unclear\]|\.{2,}|um+|uh+|hmm+)$/i;
const wait = /^(?:wait|hold on|one second|ondu nimisha|ಒಂದು ನಿಮಿಷ)\s*[.!?]*$/i;
const vagueLocation = /^(?:there|here|my street|the road|on (?:the|my) road|somewhere|nearby|bengaluru|bangalore|bangaluru|i (?:don['’]t|do not) know|not sure|what|pardon|yes|no|okay|ok|haudu|sari|illa|beku|ide|ಗೊತ್ತಿಲ್ಲ|ಅಲ್ಲಿ|ಇಲ್ಲಿ|ರಸ್ತೆ|ಬೆಂಗಳೂರು|ಹೌದು|ಸರಿ|ಇಲ್ಲ|ಬೇಡ)$/iu;

const messages = {
  start: {
    en: 'Tell me where you saw a pothole in Bengaluru.',
    kn: 'ಬೆಂಗಳೂರಿನಲ್ಲಿ ರಸ್ತೆಯ ಗುಂಡಿ ಎಲ್ಲಿ ಕಂಡಿತು ಎಂದು ಹೇಳಿ.',
  },
  askArea: {
    en: 'Which area of Bengaluru is the pothole in?',
    kn: 'ಗುಂಡಿ ಬೆಂಗಳೂರಿನ ಯಾವ ಪ್ರದೇಶದಲ್ಲಿದೆ?',
  },
  askLandmark: {
    en: 'What road or landmark is the pothole near?',
    kn: 'ಗುಂಡಿ ಯಾವ ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳದ ಹತ್ತಿರ ಇದೆ?',
  },
  confirm: {
    en: ({ area, landmark }, style) => style === 'brief'
      ? `Pothole near ${landmark}, ${area}. Save it?`
      : `I have a pothole near ${landmark} in ${area}. Say “yes” to save the demo report, or tell me what to change.`,
    kn: ({ area, landmark }, style) => style === 'brief'
      ? `${area}, ${landmark} ಹತ್ತಿರ ಗುಂಡಿ. ಉಳಿಸಲೇ?`
      : `${area} ಪ್ರದೇಶದಲ್ಲಿ ${landmark} ಹತ್ತಿರ ಗುಂಡಿ ಇದೆ. ಮಾದರಿ ವರದಿಯನ್ನು ಉಳಿಸಲು “ಹೌದು” ಎಂದು ಹೇಳಿ ಅಥವಾ ಏನನ್ನು ಬದಲಿಸಬೇಕೆಂದು ತಿಳಿಸಿ.`,
  },
  saved: {
    en: 'Your demo report is saved. You can find the reference in My reports.',
    kn: 'ನಿಮ್ಮ ಮಾದರಿ ವರದಿ ಉಳಿಸಲಾಗಿದೆ. ವರದಿ ಸಂಖ್ಯೆಯನ್ನು ನನ್ನ ವರದಿಗಳಲ್ಲಿ ನೋಡಿ.',
  },
  unclear: {
    en: 'I missed part of that. Say it again or correct the transcript below.',
    kn: 'ನೀವು ಹೇಳಿದ ಸ್ವಲ್ಪ ಭಾಗ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ ಅಥವಾ ಕೆಳಗಿನ ಪಠ್ಯವನ್ನು ತಿದ್ದಿ.',
  },
  otherIssue: {
    en: 'I can help report a pothole. If you saw one, tell me the area or a nearby landmark.',
    kn: 'ರಸ್ತೆಯ ಗುಂಡಿಯ ಬಗ್ಗೆ ವರದಿ ಮಾಡಲು ನಾನು ಸಹಾಯ ಮಾಡಬಹುದು. ಪ್ರದೇಶ ಅಥವಾ ಹತ್ತಿರದ ಗುರುತಿನ ಸ್ಥಳವನ್ನು ಹೇಳಿ.',
  },
  clarifyChange: {
    en: 'Which area, road or landmark should I change?',
    kn: 'ಯಾವ ಪ್ರದೇಶ, ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳವನ್ನು ಬದಲಿಸಬೇಕು?',
  },
  cancelled: {
    en: 'I cleared the draft. Tell me about another pothole whenever you’re ready.',
    kn: 'ಕರಡನ್ನು ತೆರವುಗೊಳಿಸಲಾಗಿದೆ. ಇನ್ನೊಂದು ಗುಂಡಿಯ ಬಗ್ಗೆ ಸಿದ್ಧವಾದಾಗ ಹೇಳಿ.',
  },
  wait: {
    en: 'Take your time.',
    kn: 'ಆರಾಮವಾಗಿ ಹೇಳಿ.',
  },
  preference: {
    en: 'I’ll use that speaking preference.',
    kn: 'ನೀವು ಹೇಳಿದ ರೀತಿಯಲ್ಲಿ ಮಾತನಾಡುತ್ತೇನೆ.',
  },
};

export function newConversation() {
  return { draft: { issue: '', area: '', landmark: '' }, stage: 'issue', corrections: 0, detectedLanguage: 'en' };
}

export function spokenLanguage(settings, detected = 'en') {
  return settings.language === 'auto' ? detected : settings.language;
}

function reply(key, state, settings) {
  const language = spokenLanguage(settings, state.detectedLanguage);
  const message = messages[key][language];
  return { key, language, text: typeof message === 'function' ? message(state.draft, settings.style) : message };
}

export function opening(settings) {
  return reply('start', newConversation(), settings);
}

export function microphoneLocale(settings, detected = 'en') {
  return spokenLanguage(settings, detected) === 'kn' ? 'kn-IN' : 'en-IN';
}

function preferenceUpdate(text) {
  const preference = {};
  if (/\b(?:short(?:er)?|brief|concise)\b|ಚಿಕ್ಕದಾಗಿ|ಸಂಕ್ಷಿಪ್ತ/i.test(text)) preference.style = 'brief';
  if (/\b(?:explain|give me (?:more )?detail|more detail|step by step|guide me)\b|ವಿವರವಾಗಿ/i.test(text)) preference.style = 'guided';
  if (/\b(?:slower|slowly|slow down)\b|ನಿಧಾನ/i.test(text)) preference.pace = 'slow';
  if (/\b(?:faster|normal speed)\b|ವೇಗವಾಗಿ/i.test(text)) preference.pace = 'normal';
  if (/\b(?:(?:in|use|speak|reply in|switch to) kannada|kannadadalli)\b|ಕನ್ನಡದಲ್ಲಿ|ಕನ್ನಡಕ್ಕೆ/i.test(text)) preference.language = 'kn';
  if (/\b(?:in|use|speak|reply in|switch to) english\b|ಇಂಗ್ಲಿಷಿನಲ್ಲಿ|ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ/i.test(text)) preference.language = 'en';
  return preference;
}

function cleanLocation(text) {
  return text
    .replace(/^[\s,.!?;:-]+|[\s,.!?;:-]+$/gu, '')
    .replace(/^(?:(?:it'?s|it is|area is|the area is|landmark is|the landmark is|in the area of|in|at|near|by)\s+|(?:ಪ್ರದೇಶ|ಹತ್ತಿರ)\s+)/iu, '')
    .replace(/\s+(?:please|thanks|ide|alli|hattira|ಅಲ್ಲಿ|ಹತ್ತಿರ|ಇದೆ|ಪ್ಲೀಸ್)[.!?]*$/iu, '')
    .trim()
    .slice(0, 90);
}

function getLocation(text, state) {
  const eligible = text.split(/[,;.!?]\s*/u)
    .map(part => part.split(/\b(?:not|instead of|rather than|but not)\b|ಅಲ್ಲ/iu)[0].trim())
    .filter(Boolean);
  const area = [...places].find(([, pattern]) => eligible.some(part => pattern.test(part)))?.[0] || '';
  const sourceText = eligible.join(', ');
  const landmarkTokens = [
    /(?:^|[\s,])(?:near|opposite|next to|outside|in front of|by|behind|beside|at)\s+([^,.!?;]+)/iu,
    /(?:^|[\s,])([^,.!?;]+?)\s+(?:hattira|hatra|munde|ಹತ್ತಿರ|ಎದುರು|ಮುಂದೆ)(?=$|[\s,.!?;])/iu,
    /(?:^|[\s,])(?:landmark|road|street)\s+(?:is\s+)?([^,.!?;]+)/iu,
  ];
  let landmark = '';
  for (const pattern of landmarkTokens) {
    const extracted = sourceText.match(pattern)?.[1];
    if (!extracted) continue;
    landmark = cleanLocation(extracted
      .replace(/^(?:there(?:'s| is)\s+)?(?:a\s+)?(?:pothole|ಗುಂಡಿ)\s+(?:at|by|near|in)\s+/iu, '')
      .replace(/\s+in\s+.+$/iu, ''));
    for (const [, placePattern] of places) {
      const match = landmark.match(placePattern);
      if (match && match[0].length === landmark.length) landmark = '';
    }
    if (landmark && !vagueLocation.test(landmark)) break;
    landmark = '';
  }
  const standalone = cleanLocation(eligible.join(', ')
    .replace(/^(?:(?:no|actually|correction|i meant|make it|make that|change (?:it |that )?to|illa|alla|ಅಲ್ಲ)\s*[, ]\s*)+/iu, ''));
  const hasPlace = standalone && !vagueLocation.test(standalone) && !pothole.test(standalone) && !confirmation.test(standalone) && !negative.test(standalone);
  let resolvedArea = area;
  if (!area && hasPlace && state.stage === 'area') resolvedArea = standalone;
  if (!landmark && !area && hasPlace && ['landmark', 'review'].includes(state.stage)) landmark = standalone;
  return { area: resolvedArea, landmark };
}

function advance(state, settings, preference) {
  const stage = !state.draft.issue ? 'issue' : !state.draft.area ? 'area' : !state.draft.landmark ? 'landmark' : 'review';
  const key = { issue: 'start', area: 'askArea', landmark: 'askLandmark', review: 'confirm' }[stage];
  state.stage = stage;
  return { state, reply: reply(key, state, settings), preference };
}

export function handleTurn(previous, input, settings, { uncertain = false } = {}) {
  const text = input.trim();
  const state = { ...previous, draft: { ...previous.draft } };
  if (uncertain || !text || noise.test(text)) return { state, reply: reply('unclear', state, settings) };
  if (kannada.test(text)) state.detectedLanguage = 'kn';
  if (cancel.test(text)) {
    const cleared = { ...newConversation(), detectedLanguage: state.detectedLanguage };
    return { state: cleared, reply: reply('cancelled', cleared, settings) };
  }
  if (wait.test(text)) return { state, reply: reply('wait', state, settings) };
  const preference = preferenceUpdate(text);
  const requested = Object.keys(preference).length > 0;
  const adapted = { ...settings, ...preference };
  if (state.stage === 'saved') {
    if (pothole.test(text)) return handleTurn(newConversation(), text, adapted);
    return { state, reply: reply(requested ? 'preference' : 'saved', state, adapted), preference };
  }
  if (state.stage === 'review' && confirmation.test(text)) {
    state.stage = 'saved';
    return { state, reply: reply('saved', state, adapted), confirmed: { ...state.draft }, preference };
  }
  if (state.stage === 'review' && negative.test(text)) return { state, reply: reply('clarifyChange', state, adapted), preference };
  const includesLocation = /\b(?:near|opposite|beside|hattira|hatra)\s+/i.test(text) || /ಹತ್ತಿರ/.test(text);
  if (requested && !pothole.test(text) && !correction.test(text) && !includesLocation) {
    return { ...advance(state, adapted, preference), adaptation: true };
  }
  if (state.stage === 'issue' && !pothole.test(text)) {
    return { state, reply: reply('otherIssue', state, adapted), preference };
  }
  const before = state.draft;
  const location = getLocation(text, state);
  if (state.stage === 'review' && !location.area && !location.landmark) return { state, reply: reply('clarifyChange', state, adapted), preference };
  state.draft = { issue: 'Pothole', area: location.area || before.area, landmark: location.landmark || before.landmark };
  if ((before.area && before.area !== state.draft.area) || (before.landmark && before.landmark !== state.draft.landmark)) state.corrections += 1;
  return advance(state, adapted, preference);
}
