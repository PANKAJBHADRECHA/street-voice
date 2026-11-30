import { handleTurn, isSaveConfirmation, spokenLanguage } from './conversation.mjs';
import { isMemoryQuestion } from './memory.mjs';

const declaredRole = /^(?:i am|i['’]m|my role is|i use this as) (?:an? )?(resident|commuter|cyclist|delivery rider|pedestrian|volunteer|shopkeeper)[\s.!?]*$/iu;

export function reviewedDraft(state) {
  const { issue, area, landmark } = state.draft;
  return state.stage === 'review' && !state.pendingField && !state.locationChoice && issue && area && landmark
    ? JSON.stringify([issue, area, landmark]) : '';
}

export function planTurn(context, input, { uncertain, lastReply, reports, expectedDraft }) {
  const { settings, state } = context;
  const alternate = (key, en, kn) => {
    const language = spokenLanguage(settings, /\p{Script=Kannada}/u.test(input) ? 'kn'
      : /\b(?:what|why|which)\b/i.test(input) ? 'en' : state.detectedLanguage);
    return { state, reply: { key, language, tone: settings.tone === 'auto' ? 'neutral' : settings.tone, text: language === 'kn' ? kn : en } };
  };
  if (!uncertain) {
    const role = input.match(declaredRole)?.[1]?.toLowerCase();
    if (role) return {
      ...alternate('personaRole', `I’ll remember that you described yourself as a ${role}.`, `ನಿಮ್ಮ ಪಾತ್ರವನ್ನು ದಾಖಲಿಸಿದ್ದೇನೆ: ${role}.`),
      role,
    };
    if (isSaveConfirmation(input) && expectedDraft && reviewedDraft(state) && expectedDraft !== reviewedDraft(state)) {
      return alternate('staleConfirmation', 'The draft changed since you reviewed it. Check the current location and confirm again.',
        'ಪರಿಶೀಲನೆಯ ನಂತರ ಕರಡು ಬದಲಾಗಿದೆ. ಈಗಿನ ಸ್ಥಳವನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ದೃಢಪಡಿಸಿ.');
    }
    const request = isMemoryQuestion(input);
    if (request === 'persona') {
      const list = context.preferences.map(item => `${item.label}: ${item.value}`).join(', ');
      return alternate('memoryPersona',
        `${context.name ? `You’re using the ${context.name} profile. ` : ''}${list ? `Remembered preferences: ${list}.` : 'This profile has no remembered preferences.'}`,
        `${context.name ? `${context.name} ಪ್ರೊಫೈಲ್. ` : ''}${list ? `ನೆನಪಿನ ಆದ್ಯತೆಗಳು: ${list}.` : 'ಈ ಪ್ರೊಫೈಲ್‌ನಲ್ಲಿ ನೆನಪಿನ ಆದ್ಯತೆಗಳಿಲ್ಲ.'}`);
    }
    if (request === 'trace') {
      const entry = [...context.memory.journal].reverse().find(event => event.outcome !== 'memoryTrace');
      const details = entry ? `${entry.summary}${entry.question ? ` It followed: “${entry.question}”` : ''}` : '';
      return alternate('memoryTrace', details || 'There is no earlier decision in this profile’s journal.',
        details ? `ಹಿಂದಿನ ನಿರ್ಧಾರ: ${details}` : 'ಈ ಪ್ರೊಫೈಲ್‌ನ ದಾಖಲೆಯಲ್ಲಿ ಹಿಂದಿನ ನಿರ್ಧಾರ ಇಲ್ಲ.');
    }
  }
  const turn = handleTurn({ ...state, locations: context.locations }, input, settings, { uncertain, profileName: context.name, lastReply, reports });
  if (turn.confirmed && (uncertain || !expectedDraft || expectedDraft !== reviewedDraft(state) || !isSaveConfirmation(input))) {
    return alternate('staleConfirmation', 'Review the current location before confirming the draft.',
      'ಕರಡನ್ನು ದೃಢಪಡಿಸುವ ಮೊದಲು ಈಗಿನ ಸ್ಥಳವನ್ನು ಪರಿಶೀಲಿಸಿ.');
  }
  return turn;
}

export async function serializeTurn(locks, action) {
  if (locks) return locks.request('street-voice-memory-v1', action);
  return action();
}
