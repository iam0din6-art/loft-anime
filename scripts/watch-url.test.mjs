import assert from 'node:assert/strict';
import test from 'node:test';
import { watchUrlForEpisode } from '../src/lib/watch-url.ts';

test('updates the episode while preserving other URL state', () => {
  assert.equal(
    watchUrlForEpisode('https://loft.test/pt/watch/123?ep=11&party=room#player', 12),
    '/pt/watch/123?ep=12&party=room#player'
  );
});

test('removes the episode query when returning to episode one', () => {
  assert.equal(
    watchUrlForEpisode('https://loft.test/pt/watch/123?ep=12&party=room', 1),
    '/pt/watch/123?party=room'
  );
});

test('rejects invalid episode numbers', () => {
  assert.throws(() => watchUrlForEpisode('https://loft.test/pt/watch/123', 0), RangeError);
});
