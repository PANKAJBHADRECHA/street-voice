import assert from 'node:assert/strict';
import test from 'node:test';
import { createLiveInputQueue } from '../public/live-turn.mjs';

test('delivers transcripts in microphone order and keeps the review each turn actually heard', () => {
  const inputs = [];
  const queue = createLiveInputQueue(input => inputs.push(input));
  queue.start('correction', 'library');
  queue.committed('correction');
  queue.start('confirmation', 'library');
  queue.committed('confirmation');
  queue.complete('confirmation', 'Yes.');
  assert.deepEqual(inputs, []);
  queue.complete('correction', 'Actually, near the metro station.');
  queue.complete('correction', 'Repeated result.');
  assert.deepEqual(inputs, [
    { id: 'correction', text: 'Actually, near the metro station.', expectedDraft: 'library', uncertain: false },
    { id: 'confirmation', text: 'Yes.', expectedDraft: 'library', uncertain: false },
  ]);
  queue.close();
});

test('a missing transcript ages out and an uncertain confirmation remains uncertain', async t => {
  const queue = createLiveInputQueue(input => inputs.push(input), 10);
  const inputs = [];
  t.after(() => queue.close());
  queue.start('missing', 'library');
  queue.committed('missing');
  queue.start('uncertain', 'library');
  queue.complete('uncertain', 'Yes.', [{ logprob: -3 }]);
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.deepEqual(inputs.map(({ id, uncertain }) => [id, uncertain]), [['missing', true], ['uncertain', true]]);
});
