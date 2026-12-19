import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeAudioLanguage, sourceHasAudioLanguage } from '../src/lib/dubs.ts';

test('does not treat a different dub language as the requested one', () => {
  const source = { audioLang: 'pt', audioLangs: ['pt', 'it'] };

  assert.equal(sourceHasAudioLanguage(source, 'en'), false);
  assert.equal(sourceHasAudioLanguage(source, 'pt-BR'), true);
});

test('matches aliases and multi-audio sources by normalized language', () => {
  assert.equal(normalizeAudioLanguage('eng-US'), 'en');
  assert.equal(sourceHasAudioLanguage({ audioLangs: ['eng', 'ita'] }, 'en'), true);
  assert.equal(sourceHasAudioLanguage({ audioLang: 'pt' }, 'ja'), false);
});

test('does not infer a dub language when a source has no language metadata', () => {
  assert.equal(sourceHasAudioLanguage({}, 'en'), false);
  assert.equal(sourceHasAudioLanguage({}, 'pt'), false);
});
