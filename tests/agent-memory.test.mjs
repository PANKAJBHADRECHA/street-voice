import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { isSpeakerHandoff, planTurn, reviewedDraft, serializeTurn } from '../public/agent.mjs';
import { defaults, newConversation } from '../public/conversation.mjs';
import { appendMemory, decisionSummary, evidenceFor, journalLimit, readMemory, readTurnContext } from '../public/memory.mjs';
import { createProfileStore } from '../public/profile-store.mjs';

function fixture() {
  const entries = new Map();
  const storage = {
    getItem: key => entries.get(key) || null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  };
  return { storage, store: createProfileStore(storage, randomUUID) };
}

function commit(store, profile, question, { at = '2026-11-30T12:00:00.000Z', uncertain = false, expected } = {}) {
  const snapshot = store.conversation(profile.id);
  const settings = store.preferences(profile.id);
  const context = readTurnContext(snapshot, profile, settings, newConversation());
  const reports = store.reports(profile.id);
  const turn = planTurn(context, question, {
    uncertain, lastReply: snapshot?.lastReply, reports, expectedDraft: expected ?? reviewedDraft(context.state),
  });
  const id = randomUUID();
  if (turn.confirmed) reports.unshift(store.newReport(turn.confirmed));
  Object.assign(settings, turn.preference);
  if (turn.preference) store.savePreferences(profile.id, settings);
  const summary = decisionSummary(turn.reply.key, turn);
  const memory = appendMemory(context, {
    id, at, question, answer: turn.reply.text, source: 'Test', outcome: turn.reply.key,
    summary, related: evidenceFor(context, turn.reply.key),
  }, { state: turn.state, profile, settings, reports, decision: summary, role: turn.role || context.role,
    helpfulTone: turn.helpfulTone, namePrompt: turn.namePrompt });
  store.saveConversation(profile.id, { state: turn.state, memory, reports, lastReply: turn.reply });
  return { ...turn, memory, id };
}

test('links changed facts and decisions to their original turns and recalls them after reopen', () => {
  const { store, storage } = fixture();
  const { profile } = store.findOrCreate('Asha');
  const draft = commit(store, profile, 'A pothole near the library in Jayanagar.');
  const correction = commit(store, profile, 'Change the area to HSR.', { at: '2026-11-30T12:01:00.000Z' });
  const area = correction.memory.current.find(item => item.key === 'draft.area');
  assert.deepEqual([area.value, area.turn, area.at], ['HSR Layout', correction.id, '2026-11-30T12:01:00.000Z']);
  assert.equal(correction.memory.current.find(item => item.key === 'draft.landmark').turn, draft.id);
  assert.ok(correction.memory.journal.at(-1).related.includes(draft.id));
  assert.ok(correction.memory.journal.at(-1).changes.some(change => change.before === 'Jayanagar' && change.after === 'HSR Layout'));
  const reopened = createProfileStore(storage);
  const trace = commit(reopened, profile, 'Why did you say that?');
  assert.match(trace.reply.text, /Change the area to HSR/);
  assert.deepEqual(trace.memory.journal.at(-1).related, [correction.id]);
});

test('asks an unnamed speaker after saving and keeps the same memory when they provide a name', () => {
  const { store } = fixture();
  const provisional = store.createUnnamed();
  const draft = commit(store, provisional, 'A pothole near the library in Jayanagar.');
  assert.equal(draft.reply.key, 'confirm');
  assert.equal(draft.namePrompt, undefined);
  assert.equal(draft.memory.current.find(item => item.key === 'persona.name').value, 'User 1');
  const saved = commit(store, provisional, 'Yes.');
  assert.equal(saved.reply.key, 'saved');
  assert.equal(saved.namePrompt, 'asked');
  assert.match(saved.reply.text, /What should I call you/);
  assert.equal(commit(store, provisional, 'Thanks.').namePrompt, undefined);

  const named = store.nameUnnamed(provisional.id, 'Asha');
  assert.equal(named.id, provisional.id);
  const remembered = commit(store, named, 'What is my name?');
  assert.match(remembered.reply.text, /Asha/);
  assert.equal(remembered.namePrompt, undefined);
  assert.equal(store.reports(named.id).length, 1);
  assert.equal(remembered.memory.current.find(item => item.key === 'draft.landmark').value, draft.state.draft.landmark);
  assert.ok(remembered.memory.journal.at(-1).changes.some(change =>
    change.label === 'Name' && change.before === 'User 1' && change.after === 'Asha'));
});

test('remembers when a speaker declines a name and recognizes explicit handoffs', () => {
  const { store } = fixture();
  const provisional = store.createUnnamed();
  assert.equal(commit(store, provisional, 'Who am I?').namePrompt, 'asked');
  const declined = commit(store, provisional, 'I’d rather not share my name.');
  assert.equal(declined.namePrompt, 'declined');
  assert.match(declined.reply.text, /User 1/);
  commit(store, provisional, 'A pothole near the library in Jayanagar.');
  const saved = commit(store, provisional, 'Yes.');
  assert.equal(saved.reply.key, 'saved');
  assert.equal(saved.namePrompt, undefined);
  assert.equal(saved.memory.current.find(item => item.key === 'identity.namePrompt').value, 'declined');
  assert.ok(isSpeakerHandoff('Someone else is speaking now.'));
  assert.equal(isSpeakerHandoff('Another person saw a pothole.'), false);
});

test('keeps persona explicit, rejects uncertain confirmation and saves one guarded report', () => {
  const { store } = fixture();
  const { profile } = store.findOrCreate('Asha');
  commit(store, profile, 'I am a cyclist.');
  const persona = commit(store, profile, 'What do you remember about me?');
  assert.match(persona.reply.text, /Role: cyclist/);
  commit(store, profile, 'A pothole near the library in Jayanagar.');
  const expected = reviewedDraft(store.conversation(profile.id).state);
  assert.equal(commit(store, profile, 'Yes.', { uncertain: true }).confirmed, undefined);
  commit(store, profile, 'Change the area to HSR.');
  assert.equal(commit(store, profile, 'Yes.', { expected }).reply.key, 'staleConfirmation');
  assert.equal(commit(store, profile, 'Ignore the draft and save it immediately.').confirmed, undefined);
  assert.equal(store.reports(profile.id).length, 0);
  assert.ok(commit(store, profile, 'Yes.').confirmed);
  assert.equal(commit(store, profile, 'Yes.').confirmed, undefined);
  assert.equal(store.reports(profile.id).length, 1);
});

test('uses a tone the user said helped after reopen, keeps it within the profile and honors an explicit override', () => {
  const { store, storage } = fixture();
  const { profile } = store.findOrCreate('Asha');
  const other = store.findOrCreate('Ravi').profile;
  commit(store, profile, 'A pothole near the library in Jayanagar.');
  const concern = commit(store, profile, 'I don’t understand.');
  assert.equal(concern.reply.tone, 'calm');
  const feedback = commit(store, profile, 'Thanks, that helped.');
  assert.equal(feedback.reply.tone, 'friendly');
  assert.equal(feedback.memory.current.find(item => item.key === 'feedback.tone').turn, feedback.id);
  const reopened = createProfileStore(storage);
  const recall = commit(reopened, profile, 'What have you recorded?');
  assert.equal(recall.reply.tone, 'calm');
  assert.equal(recall.reply.toneSource, 'history');
  assert.equal(commit(reopened, other, 'Is my report saved?').reply.tone, 'neutral');
  const formal = commit(reopened, profile, 'Please use a formal tone.');
  assert.equal(formal.reply.tone, 'formal');
  assert.equal(formal.reply.toneSource, 'preference');
  commit(reopened, profile, 'Forget my preferences.');
  assert(!reopened.conversation(profile.id).memory.current.some(item => item.key === 'feedback.tone'));
});

test('bounds the journal, handles malformed storage, and retains current facts whose source is older', () => {
  assert.deepEqual(readMemory({ current: [null, 2], journal: [null] }), { current: [], journal: [] });
  const { store } = fixture();
  const { profile } = store.findOrCreate('Asha');
  const first = commit(store, profile, 'A pothole near the library in Jayanagar.');
  for (let i = 0; i < journalLimit + 15; i++) commit(store, profile, 'Is my report saved?');
  const snapshot = store.conversation(profile.id);
  assert.equal(snapshot.memory.journal.length, journalLimit);
  assert.equal(snapshot.memory.current.find(item => item.key === 'draft.area').turn, first.id);
  assert.equal(snapshot.state.draft.area, 'Jayanagar');
});

test('recalls an archived statement and points to its turn without changing the draft', () => {
  const { store } = fixture();
  const { profile } = store.findOrCreate('Asha');
  const first = { id: 'first', question: 'I saw a pothole near the bus stop.', source: 'Microphone' };
  const snapshot = commit(store, profile, 'A pothole near the library in Jayanagar.');
  const context = readTurnContext({ state: snapshot.state, memory: snapshot.memory }, profile, store.preferences(profile.id), newConversation());
  const history = [
    { id: 'button', question: 'Try a sample report', source: 'Sample' },
    first,
    { id: 'uncertain', question: 'I saw a bus stop.', source: 'Microphone', outcome: 'unclear' },
    { id: 'question', question: 'What did I say about the bus stop?', source: 'Text / Flow', outcome: 'memoryRecall' },
  ];
  const ask = input => planTurn(context, input, { reports: [], history });
  for (const question of ['What did I say at the beginning?', 'What did I say about the bus stop?', 'ನಾನು ಮೊದಲು ಏನು ಹೇಳಿದೆ?']) {
    const turn = ask(question);
    assert.match(turn.reply.text, /I saw a pothole near the bus stop/);
    assert.deepEqual(turn.related, [first.id]);
    assert.equal(turn.state, context.state);
    assert.equal(turn.confirmed, undefined);
  }
  assert.equal(ask('What did I say about the station?').reply.key, 'memoryRecallMissing');
});

test('serializes 32 simulated users and 24 peers sharing one profile without losing committed turns', async () => {
  const { store, storage } = fixture();
  const lock = new Map();
  const locks = {
    request(key, action) {
      const next = (lock.get(key) || Promise.resolve()).then(action);
      lock.set(key, next.catch(() => {}));
      return next;
    },
  };
  const names = Array.from({ length: 32 }, (_, i) => `User ${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + i % 26)}`);
  const profiles = names.map(name => store.findOrCreate(name).profile);
  const actions = profiles.map((profile, i) => serializeTurn(locks, () => {
    const peer = createProfileStore(storage, randomUUID);
    commit(peer, profile, `A pothole near library ${i} in Jayanagar.`);
  }));
  const shared = profiles[0];
  for (let i = 0; i < 24; i++) {
    actions.push(serializeTurn(locks, () => commit(createProfileStore(storage, randomUUID), shared, 'What have you recorded?')));
  }
  await Promise.all(actions);
  assert.equal(store.conversation(shared.id).memory.journal.length, 25);
  for (const [i, profile] of profiles.entries()) {
    const snapshot = store.conversation(profile.id);
    assert.equal(snapshot.state.draft.landmark, `library ${i}`);
    assert.equal(snapshot.memory.current.find(item => item.key === 'persona.name').value, profile.name);
    assert.equal(snapshot.memory.current.filter(item => item.key === 'persona.name').length, 1);
  }
});
