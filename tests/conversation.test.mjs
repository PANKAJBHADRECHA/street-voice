import assert from 'node:assert/strict';
import test from 'node:test';
import { defaults, handleTurn, microphoneLocale, newConversation } from '../public/conversation.mjs';

const first = 'Jayanagar alli pothole ide, near the 4th Block bus stop.';

function conversation(inputs, settings = defaults) {
  let state = newConversation();
  return inputs.map(input => {
    const result = handleTurn(state, input, settings);
    state = result.state;
    settings = { ...settings, ...result.preference };
    return result;
  });
}

test('mixed utterance completes a draft, then correction and confirmation save the right location', () => {
  const [drafted, corrected, saved, duplicate] = conversation([first, 'Illa, near the metro station.', 'ಹೌದು', 'ಹೌದು']);
  assert.equal(drafted.state.stage, 'review');
  assert.equal(drafted.reply.language, 'kn');
  assert.equal(corrected.state.corrections, 1);
  assert.deepEqual(saved.confirmed, { issue: 'Pothole', area: 'Jayanagar', landmark: 'the metro station' });
  assert.equal(saved.state.stage, 'saved');
  assert.equal(duplicate.confirmed, undefined);
});

test('asks for missing fields and does not save a partial report', () => {
  const [intake, premature, area, landmark, saved] = conversation(['I saw a pothole.', 'yes', 'Shanti Nagar', 'Richmond Circle', 'Yes']);
  assert.equal(intake.reply.key, 'askArea');
  assert.equal(premature.reply.key, 'askArea');
  assert.equal(area.reply.key, 'askLandmark');
  assert.equal(landmark.reply.key, 'confirm');
  assert.equal(saved.confirmed.landmark, 'Richmond Circle');
});

test('recognises Kannada script and native confirmation', () => {
  const [area, landmark, saved] = conversation(['ಜಯನಗರದಲ್ಲಿ ರಸ್ತೆಯಲ್ಲಿ ಗುಂಡಿ ಇದೆ.', 'ನಾಲ್ಕನೇ ಬ್ಲಾಕ್ ಬಸ್ ನಿಲ್ದಾಣದ ಹತ್ತಿರ.', 'ಹೌದು']);
  assert.equal(area.state.draft.area, 'Jayanagar');
  assert.equal(landmark.reply.language, 'kn');
  assert.equal(saved.state.stage, 'saved');
});

test('recognises the issue in mixed speech transcripts with a phonetic error', () => {
  const [intake] = conversation(['Jayanagar, Delhi, Pathhole, Eday, Near the fourth block bus stop.']);
  assert.equal(intake.state.stage, 'review');
  assert.equal(intake.state.draft.area, 'Jayanagar');
  assert.equal(intake.state.draft.landmark, 'the fourth block bus stop');
  assert.equal(intake.confirmed, undefined);
});

test('unreliable recognition preserves the current draft and never confirms it', () => {
  const { state } = handleTurn(newConversation(), first, defaults);
  const poorInput = handleTurn(state, 'yes', defaults, { uncertain: true });
  assert.deepEqual(poorInput.state, state);
  assert.equal(poorInput.confirmed, undefined);
  assert.equal(poorInput.reply.key, 'unclear');
});

test('applies explicit reply length, language and pace in context', () => {
  const [draft, short, next] = conversation([first, 'Please keep it shorter, speak slowly and reply in English.', 'Actually, near the metro station.']);
  assert.deepEqual(short.preference, { style: 'brief', pace: 'slow', language: 'en' });
  assert.equal(short.reply.language, 'en');
  assert.ok(short.reply.text.length < draft.reply.text.length);
  assert.match(next.reply.text, /Save it\?/);
  assert.equal(microphoneLocale({ ...defaults, language: 'kn' }), 'kn-IN');
});

test('cancels a draft and preserves the chance to start another', () => {
  const [draft, cancelled, resumed] = conversation([first, 'cancel report', 'A pothole in Hebbal.']);
  assert.equal(draft.state.stage, 'review');
  assert.deepEqual(cancelled.state.draft, newConversation().draft);
  assert.equal(resumed.state.draft.area, 'Hebbal');
  assert.equal(resumed.state.stage, 'landmark');
});

test('changes only the area when the user corrects an area', () => {
  const [, correction] = conversation(['There is a pothole near the library in Jayanagar.', 'Actually, Indiranagar, not Jayanagar.']);
  assert.equal(correction.state.draft.area, 'Indiranagar');
  assert.equal(correction.state.draft.landmark, 'the library');
});
