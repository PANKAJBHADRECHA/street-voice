import assert from 'node:assert/strict';
import test from 'node:test';
import { defaults, handleTurn, newConversation } from '../public/conversation.mjs';
import { createProfileStore, guest, maxMessages, parseIntroduction } from '../public/profile-store.mjs';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
}

test('identifies explicit English and Kannada introductions', () => {
  assert.deepEqual(parseIntroduction('My name is Pankaj Kumar.'), { name: 'Pankaj Kumar', remainder: '' });
  assert.deepEqual(parseIntroduction('ನನ್ನ ಹೆಸರು ಆಶಾ.'), { name: 'ಆಶಾ', remainder: '' });
  assert.deepEqual(parseIntroduction('My name is Asha and I saw a pothole near the library.'), {
    name: 'Asha', remainder: 'I saw a pothole near the library.',
  });
  assert.equal(parseIntroduction('What is my name?'), null);
  assert.equal(parseIntroduction('ನನ್ನ ಹೆಸರು ಏನು?'), null);
  assert.equal(parseIntroduction('ನನ್ನ ಹೆಸರು ಏನು'), null);
  assert.equal(parseIntroduction('My name is <script>.'), null);
  assert.deepEqual(parseIntroduction('hay I M Pankaj'), { name: 'Pankaj', remainder: '' });
  assert.deepEqual(parseIntroduction('hi my name is Pankaj I found a pathol near library in Jayanagar'), {
    name: 'Pankaj', remainder: 'I found a pathol near library in Jayanagar',
  });
});

test('recovers earlier locations from a saved draft made before location history existed', () => {
  const storage = memoryStorage();
  storage.setItem('street-voice.conversation.v1', JSON.stringify({ state: {
    stage: 'issue',
    draft: { issue: '', area: 'HSR Layout', landmark: 'library' },
    previousLocation: { area: 'Jayanagar', landmark: 'library' },
  } }));
  const restored = createProfileStore(storage).conversation(guest.id);
  assert.deepEqual(restored.state.locations, [
    { area: 'Jayanagar', landmark: 'library' },
    { area: 'HSR Layout', landmark: 'library' },
  ]);
  assert.match(handleTurn(restored.state, 'do you have the Jayanagar library', defaults).reply.text, /library, Jayanagar/);
});

test('resumes a long conversation with the right profile, pending correction and preferences', () => {
  const storage = memoryStorage();
  let id = 0;
  const store = createProfileStore(storage, () => `profile-${++id}`);
  const { profile: asha } = store.findOrCreate('Asha');
  const { profile: kunal } = store.findOrCreate('Kunal');
  assert.equal(store.findOrCreate('  asha  ').profile.id, asha.id);
  store.select(asha.id);
  store.savePreferences(asha.id, { ...defaults, tone: 'calm', style: 'brief', remember: true });
  const initial = handleTurn(newConversation(), 'A pothole near the library in Jayanagar.', defaults);
  const change = handleTurn(initial.state, 'Change the area.', defaults);
  const messages = Array.from({ length: maxMessages + 30 }, (_, index) => ({ role: 'user', text: `Turn ${index + 1}` }));
  store.saveConversation(asha.id, { state: change.state, messages, lastReply: change.reply });
  store.addReport(kunal.id, initial.state.draft);
  const reopened = createProfileStore(storage);
  const restored = reopened.conversation(asha.id);
  assert.equal(reopened.active().id, asha.id);
  assert.equal(reopened.preferences(asha.id).tone, 'calm');
  assert.equal(reopened.preferences(kunal.id).tone, 'auto');
  assert.equal(restored.messages.length, maxMessages);
  assert.equal(restored.messages[0].text, 'Turn 31');
  assert.equal(restored.state.pendingField, 'area');
  assert.equal(reopened.conversation(kunal.id), null);
  assert.equal(reopened.reports(asha.id).length, 0);
  assert.equal(reopened.reports(kunal.id).length, 1);
  assert.equal(handleTurn(restored.state, 'HSR', reopened.preferences(asha.id)).state.draft.area, 'HSR Layout');
});

test('keeps legacy guest reports and honors a per-profile remember opt-out', () => {
  const storage = memoryStorage();
  storage.setItem('street-voice.preferences.v1', JSON.stringify({ tone: 'formal', remember: true }));
  storage.setItem('street-voice.reports.v1', JSON.stringify([{ id: 'BLR-OLD', issue: 'Pothole', area: 'HSR', landmark: 'library' }]));
  const store = createProfileStore(storage, () => 'profile-1');
  const { profile } = store.findOrCreate('Asha');
  store.savePreferences(profile.id, { ...defaults, tone: 'calm', remember: false });
  assert.equal(store.preferences(guest.id).tone, 'formal');
  assert.equal(store.reports(guest.id)[0].id, 'BLR-OLD');
  assert.equal(store.preferences(profile.id).tone, 'auto');
  assert.equal(store.preferences(profile.id).remember, false);
  assert.deepEqual(store.reports(profile.id), []);
});
