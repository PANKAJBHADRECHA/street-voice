import { handleTurn, isSaveConfirmation, replyTone, spokenLanguage } from './conversation.mjs';
import { isMemoryQuestion, journalQuestion, recallStatement } from './memory.mjs';

const declaredRole = /^(?:i am|i['’]m|my role is|i use this as) (?:an? )?(resident|commuter|cyclist|delivery rider|pedestrian|volunteer|shopkeeper)[\s.!?]*$/iu;
const speakerHandoff = /^(?:new speaker|switch (?:the )?speakers?|(?:someone else|another person|a different person) (?:is speaking|is talking|will speak)(?: now)?|(?:let me )?hand (?:you|this) over|ಇನ್ನೊಬ್ಬರು ಮಾತನಾಡುತ್ತಾರೆ)[\s.!?,]*$/iu;
const nameDeclined = /^(?:skip(?: (?:my|the) name)?|(?:i['’]d|i would) rather not(?: (?:say|share)(?: my name)?)?|i (?:prefer not to|don['’]t want to) (?:say|share)(?: my name)?|i prefer to stay anonymous|no[,]? thanks|not now|ಬೇಡ)[\s.!?,]*$/iu;

export const isSpeakerHandoff = text => speakerHandoff.test(text);
export const isNameDeclined = text => nameDeclined.test(text);

export function profileNameQuestion(language) {
  return language === 'kn' ? 'ನಿಮ್ಮನ್ನು ಯಾವ ಹೆಸರಿನಿಂದ ಕರೆಯಲಿ?' : 'What should I call you? You can also say “skip my name.”';
}

export function reviewedDraft(state) {
  const { issue, area, landmark } = state.draft;
  return state.stage === 'review' && !state.pendingField && !state.locationChoice && issue && area && landmark
    ? JSON.stringify([issue, area, landmark]) : '';
}

export function planTurn(context, input, { uncertain, lastReply, reports, expectedDraft, history = context.memory.journal }) {
  const { state } = context;
  const settings = { ...context.settings, helpfulTone: context.helpfulTone?.value };
  const alternate = (key, en, kn) => {
    const language = spokenLanguage(settings, /\p{Script=Kannada}/u.test(input) ? 'kn'
      : /\b(?:what|why|which)\b/i.test(input) ? 'en' : state.detectedLanguage);
    const next = state.calmTurns > 0 ? { ...state, calmTurns: state.calmTurns - 1 } : state;
    return { state: next, reply: { key, language, ...replyTone(next, settings), text: language === 'kn' ? kn : en } };
  };
  if (!uncertain) {
    if (!context.name && context.namePrompt === 'asked' && isNameDeclined(input)) {
      return { ...alternate('nameDeclined', `Of course. We can continue as ${context.label}.`, `${context.label} ಆಗಿಯೇ ಮುಂದುವರಿಯೋಣ.`),
        namePrompt: 'declined' };
    }
    const role = input.match(declaredRole)?.[1]?.toLowerCase();
    if (role) return {
      ...alternate('personaRole', `I’ll remember that you described yourself as a ${role}.`, `ನಿಮ್ಮ ಪಾತ್ರವನ್ನು ದಾಖಲಿಸಿದ್ದೇನೆ: ${role}.`),
      role,
    };
    if (isSaveConfirmation(input) && expectedDraft && reviewedDraft(state) && expectedDraft !== reviewedDraft(state)) {
      return alternate('staleConfirmation', 'The draft changed since you reviewed it. Check the current location and confirm again.',
        'ಪರಿಶೀಲನೆಯ ನಂತರ ಕರಡು ಬದಲಾಗಿದೆ. ಈಗಿನ ಸ್ಥಳವನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ದೃಢಪಡಿಸಿ.');
    }
    const journalRequest = journalQuestion(input);
    if (journalRequest) {
      const entry = recallStatement(history, journalRequest);
      if (!entry) return alternate('memoryRecallMissing', 'I couldn’t find that in this profile’s conversation history.',
        'ಈ ಪ್ರೊಫೈಲ್‌ನ ಮಾತುಕತೆಯ ದಾಖಲೆಯಲ್ಲಿ ಅದು ಸಿಗಲಿಲ್ಲ.');
      return {
        ...alternate('memoryRecall', `You said, “${entry.question}”`, `ನೀವು ಹೇಳಿದ್ದು, “${entry.question}”`),
        related: [entry.id],
      };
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
  if (!context.name && context.label && context.label !== 'Guest') {
    const identity = turn.reply.key === 'identity';
    const resolvedWork = turn.confirmed || (turn.reply.key === 'thanks' && turn.state.stage === 'saved');
    const askName = !context.namePrompt && (identity || resolvedWork);
    if (identity || askName) {
      const { language } = turn.reply;
      const text = identity ? (language === 'kn' ? `ನೀವು ಈಗ ${context.label} ಪ್ರೊಫೈಲ್ ಬಳಸುತ್ತಿದ್ದೀರಿ.` : `I have you as ${context.label}.`) : turn.reply.text;
      return { ...turn, namePrompt: askName ? 'asked' : undefined,
        reply: { ...turn.reply, text: askName ? `${text} ${profileNameQuestion(language)}` : text } };
    }
  }
  return turn;
}

export async function serializeTurn(locks, action) {
  if (locks) return locks.request('street-voice-memory-v1', action);
  return action();
}
