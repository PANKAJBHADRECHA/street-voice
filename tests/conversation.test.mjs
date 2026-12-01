import assert from 'node:assert/strict';

test('preserves the corrected landmark when the speaker declines further details', () => {
  const [drafted, corrected, declined, saved, repeated] = conversation([
    'There is a pothole in Jayanagar near the bus stop.',
    'Actually, near the metro station.',
    'I don’t want to share any more location details.',
    'Yes.',
    'Yes.',
  ]);
  assert.notEqual(drafted.state.draft.landmark, corrected.state.draft.landmark);
  assert.equal(declined.state.draft.landmark, corrected.state.draft.landmark);
  assert.equal(declined.reply.key, 'confirm');
  assert.equal(declined.confirmed, undefined);
  assert.equal(saved.confirmed.landmark, corrected.state.draft.landmark);
  assert.equal(repeated.confirmed, undefined);
});
import test from 'node:test';
import { defaults, handleTurn, newConversation } from '../public/conversation.mjs';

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
});

test('a request to make the reply shorter preserves the corrected landmark and its history', () => {
  const [, corrected, adapted, saved] = conversation([
    first, 'Actually, near the metro station.', 'Please make it shorter and speak slowly in English.', 'Yes.',
  ]);
  assert.deepEqual(adapted.preference, { style: 'brief', pace: 'slow', language: 'en' });
  assert.deepEqual(adapted.state.draft, corrected.state.draft);
  assert.deepEqual(adapted.state.previousLocation, corrected.state.previousLocation);
  assert.equal(adapted.state.corrections, corrected.state.corrections);
  assert.equal(saved.confirmed.landmark, 'the metro station');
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

test('retains the area on a location-first turn and asks for a usable landmark before saving', () => {
  const [location, issue, vague, landmark, report] = conversation([
    'near my house in HSR', 'Yes', 'near my house', 'near 27th Main Road', 'Yes',
  ]);
  assert.equal(location.reply.key, 'askIssue');
  assert.deepEqual(location.state.draft, { issue: '', area: 'HSR Layout', landmark: '' });
  assert.equal(issue.reply.key, 'askLandmark');
  assert.equal(issue.confirmed, undefined);
  assert.equal(vague.reply.key, 'specificLandmark');
  assert.equal(landmark.reply.key, 'confirm');
  assert.deepEqual(report.confirmed, { issue: 'Pothole', area: 'HSR Layout', landmark: '27th Main Road' });
});

test('answers report questions without treating them as updates to the draft', () => {
  const [greeting, help, definition, area, destination, question, next] = conversation([
    'Hello', 'How do I make a report?', 'What is a pothole?', 'A pothole in HSR.',
    'Where is my report saved?', 'Who is the Prime Minister?', 'What’s next?',
  ]);
  assert.deepEqual(
    [greeting, help, definition, destination, question, next].map(turn => turn.reply.key),
    ['greeting', 'help', 'definition', 'destination', 'question', 'askLandmark'],
  );
  assert.deepEqual(destination.state.draft, area.state.draft);
  assert.deepEqual(question.state.draft, area.state.draft);
});

test('takes a complete Kannada dictation with a landmark and an area suffix', () => {
  const [intake, report] = conversation([
    'ಎಚ್‌ಎಸ್‌ಆರ್ ಲೇಔಟ್‌ನಲ್ಲಿ 27ನೇ ಮುಖ್ಯ ರಸ್ತೆಯ ಹತ್ತಿರ ಗುಂಡಿ ಇದೆ.', 'ಹೌದು, ಉಳಿಸಿ.',
  ]);
  assert.equal(intake.reply.language, 'kn');
  assert.equal(intake.reply.key, 'confirm');
  assert.deepEqual(report.confirmed, { issue: 'Pothole', area: 'HSR Layout', landmark: '27ನೇ ಮುಖ್ಯ ರಸ್ತೆಯ' });
});

test('adapts tone to a request and keeps it across later turns', () => {
  const [intake, formal, location, saved] = conversation([
    'A pothole in HSR.', 'Please use a formal tone.', 'Near 27th Main Road.', 'Yes.',
  ]);
  assert.equal(intake.reply.tone, 'neutral');
  assert.equal(formal.preference.tone, 'formal');
  assert.match(formal.reply.text, /^Please provide/);
  assert.equal(location.reply.tone, 'formal');
  assert.equal(saved.reply.tone, 'formal');
  assert.match(saved.reply.text, /has been saved/);
});

test('adapts to explicit concern without guessing a location or overwriting the tone setting', () => {
  const [intake, calm, question, landmark, routine] = conversation([
    'A pothole in HSR.', 'I’m confused.', 'Is my report saved?',
    'Which landmark is in my draft?', 'What should I do next?',
  ]);
  assert.equal(calm.reply.tone, 'calm');
  assert.equal(calm.preference.tone, undefined);
  assert.deepEqual(calm.state.draft, intake.state.draft);
  assert.equal(question.reply.key, 'draftStatus');
  assert.equal(landmark.reply.key, 'landmarkRecorded');
  assert.equal(routine.reply.tone, 'neutral');
});

test('keeps a pending correction while answering side questions and blocks early confirmation', () => {
  const [draft, edit, question, yes, updated, questioned, reverted, saved] = conversation([
    'There is a pothole near the library in Jayanagar.',
    'Change the area.', 'What have you recorded?', 'Yes.',
    'Shanti Nagar', 'Is it near the bus stop?', 'Undo that.', 'Yes.',
  ]);
  assert.equal(edit.state.pendingField, 'area');
  assert.equal(edit.reply.key, 'changeArea');
  assert.equal(question.reply.key, 'recap');
  assert.match(question.reply.text, /Jayanagar.*library/);
  assert.equal(yes.confirmed, undefined);
  assert.equal(yes.state.pendingField, 'area');
  assert.equal(updated.state.draft.area, 'Shanti Nagar');
  assert.equal(questioned.state.draft.landmark, 'the library');
  assert.deepEqual(reverted.state.draft, draft.state.draft);
  assert.deepEqual(saved.confirmed, draft.state.draft);
});

test('answers identity from the selected profile and follows clear language switches', () => {
  const state = newConversation();
  const kannadaQuestion = handleTurn(state, 'ನನ್ನ ಹೆಸರು ಏನು?', defaults, { profileName: 'ಆಶಾ' });
  assert.equal(kannadaQuestion.reply.key, 'identity');
  assert.equal(kannadaQuestion.reply.language, 'kn');
  assert.match(kannadaQuestion.reply.text, /ಆಶಾ/);
  const englishQuestion = handleTurn(kannadaQuestion.state, 'What is my name?', defaults, { profileName: 'Asha' });
  assert.equal(englishQuestion.reply.language, 'en');
  assert.match(englishQuestion.reply.text, /Asha/);
  const englishCount = handleTurn(kannadaQuestion.state, 'How many reports have I saved?', defaults);
  assert.equal(englishCount.reply.language, 'en');
});

test('changes an unfamiliar area named in the same turn without overwriting the landmark', () => {
  const [draft, revised] = conversation([
    'A pothole near the library in HSR.', 'Can you change the area to Shanti Nagar?',
  ]);
  assert.equal(revised.state.stage, 'review');
  assert.equal(revised.state.pendingField, '');
  assert.equal(revised.state.draft.area, 'Shanti Nagar');
  assert.equal(revised.state.draft.landmark, draft.state.draft.landmark);
});

test('repeats the last answer without advancing or changing the draft', () => {
  const draft = handleTurn(newConversation(), 'A pothole in HSR.', defaults);
  const repeated = handleTurn(draft.state, 'Please say that again.', defaults, { lastReply: draft.reply });
  assert.equal(repeated.reply.key, 'repeat');
  assert.equal(repeated.reply.text, draft.reply.text);
  assert.deepEqual(repeated.state.draft, draft.state.draft);
  assert.equal(repeated.confirmed, undefined);
});

test('answers what is missing and recalls the selected profile’s last saved report', () => {
  const { state } = handleTurn(newConversation(), 'A pothole in HSR.', defaults);
  assert.equal(handleTurn(state, 'What else do you need?', defaults).reply.key, 'askLandmark');
  assert.equal(handleTurn(state, 'Why do you need a landmark?', defaults).reply.key, 'whyLocation');
  const reports = [{ id: 'BLR-12345678', area: 'Hebbal', landmark: 'the library' }];
  const recalled = handleTurn(state, 'What was my last report?', defaults, { reports });
  assert.match(recalled.reply.text, /BLR-12345678.*library.*Hebbal/);
  assert.deepEqual(recalled.state.draft, state.draft);
  assert.match(handleTurn(state, 'How many reports have I saved?', defaults, { reports }).reply.text, /1 saved demo report\./);
  assert.match(handleTurn(state, 'What was my last report?', defaults).reply.text, /no saved demo reports/);
});

test('pauses without replacing the location or consuming an unfinished correction', () => {
  const [, change, waiting, resumed] = conversation([
    'A pothole near the library in HSR.', 'Change the landmark.', 'Let me think.', 'The bus stop',
  ]);
  assert.equal(waiting.reply.key, 'wait');
  assert.equal(waiting.state.pendingField, 'landmark');
  assert.deepEqual(waiting.state.draft, change.state.draft);
  assert.equal(resumed.state.draft.landmark, 'The bus stop');
  assert.equal(resumed.state.stage, 'review');
});

test('replays the reported mishearings, keeps Jayanagar, and remembers the separate HSR mention', () => {
  const turns = conversation([
    'I found a pathol near library in Jayanagar', 'please use a formal tone', 'use aggressive tone',
    'what have you recorded', 'what ise my name', 'tell me earlier location I saved you',
    'yes it is about it but whole there', 'Jamnagar', 'which channel HSR', 'which Sonali HSR brah',
    'ವಿಚ್ ಇಸ್ ಸರ್ ನಲ್ಲಿ ಎಚ್ಎಸ್ಆರ್ ಇಂಗ್ಲೆಂಡ್ ಕೊಲೆಯಾದ ಬಳಿ', 'tell me all the locations',
    'and I told you another location', 'do you have the Jayanagar library',
  ]);
  assert.equal(turns[0].state.stage, 'review');
  assert.equal(turns[0].state.draft.issue, 'Pothole');
  assert.match(turns[1].reply.text, /^The draft records/);
  assert.equal(turns[2].preference.tone, 'firm');
  assert.equal(turns[2].preference.pace, undefined);
  assert.match(turns[2].reply.text, /^Pothole at/);
  assert.equal(turns[4].reply.key, 'identity');
  assert.match(turns[5].reply.text, /library, Jayanagar/);
  assert.equal(turns[6].reply.key, 'savePrompt');
  assert.equal(turns[6].confirmed, undefined);
  assert.equal(turns[7].reply.key, 'similarArea');
  assert.equal(turns[10].state.locationChoice.area, 'HSR Layout');
  assert.equal(turns[10].state.draft.area, 'Jayanagar');
  assert.match(turns[11].reply.text, /library, Jayanagar.*HSR Layout/);
  assert.equal(turns[12].reply.key, 'locationHistory');
  assert.equal(turns[13].reply.key, 'locationFound');
});

test('starts a separate report for a new area and keeps earlier locations without copying its landmark', () => {
  const [initial, choice, refusedSave, separate, landmark, earlier, saved] = conversation([
    'Pothole near the library in Jayanagar.', 'HSR', 'Yes', 'Another pothole',
    'Near the bus stop', 'Do you have the Jayanagar library?', 'Yes',
  ]);
  assert.equal(choice.state.draft.area, initial.state.draft.area);
  assert.equal(refusedSave.confirmed, undefined);
  assert.deepEqual(separate.state.draft, { issue: 'Pothole', area: 'HSR Layout', landmark: '' });
  assert.equal(landmark.state.draft.landmark, 'the bus stop');
  assert.equal(earlier.reply.key, 'locationFound');
  assert.equal(saved.confirmed.area, 'HSR Layout');
});

test('takes a location-first turn after saving and retains the earlier location', () => {
  const [, , nextLocation, recalled] = conversation([
    'Pothole near the library in Jayanagar.', 'Yes', 'HSR', 'Do you have the Jayanagar library?',
  ]);
  assert.equal(nextLocation.reply.key, 'askIssue');
  assert.deepEqual(nextLocation.state.draft, { issue: '', area: 'HSR Layout', landmark: '' });
  assert.equal(recalled.reply.key, 'locationFound');
});
