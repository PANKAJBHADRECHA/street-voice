import assert from 'node:assert/strict';
import test from 'node:test';
import { matchSpeaker } from '../public/speaker-id.mjs';

const vector = (...components) => [...components, ...Array(32 - components.length).fill(0)];

test('speaker matching suggests an enrolled profile and declines weak or ambiguous matches', () => {
  const asha = vector(1, 0);
  const ravi = vector(0, 1);
  const enrollment = { asha, ravi, damaged: [NaN] };

  assert.equal(matchSpeaker(vector(2, 0.1), enrollment)?.profileId, 'asha');
  assert.equal(matchSpeaker(vector(0.2, 2), enrollment)?.profileId, 'ravi');
  assert.equal(matchSpeaker(vector(0, 0, 1), enrollment), null);
  assert.equal(matchSpeaker(vector(1, 1), enrollment), null);
  assert.equal(matchSpeaker(vector(0, 0), enrollment), null);
});
