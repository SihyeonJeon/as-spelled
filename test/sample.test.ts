import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { find } from '../src/core/text.ts';
import example from '../src/example.json' with { type: 'json' };
import { SAMPLE_TALK, SAMPLE_TERMS } from '../src/store.ts';

const count = (term: string, text: string) => find(term, text.split(' ')).length;

test('the voice of the sample talk replaces a term with its listed word, leaves one out, and says one', () => {
  const total = (term: string, side: 'signed' | 'voiced') => SAMPLE_TALK.reduce((n, l) => n + count(term, l[side]), 0);
  const [listed, unlisted, said] = SAMPLE_TERMS;
  assert.equal(total(listed.term, 'signed'), 2);
  assert.equal(total(listed.term, 'voiced'), 0);
  for (const l of SAMPLE_TALK) assert.equal(count(listed.plainer, l.voiced), count(listed.term, l.signed));
  assert.equal(unlisted.plainer, '');
  assert.equal(total(unlisted.term, 'signed'), 2);
  assert.equal(total(unlisted.term, 'voiced'), 0);
  for (const l of SAMPLE_TALK) assert.equal(count(said.term, l.voiced), count(said.term, l.signed));
});

test('each sentence of the sample talk has its clip and its voice', () => {
  for (const l of SAMPLE_TALK) for (const x of ['mp4', 'mp3']) assert.ok(existsSync(new URL(`../public/avatar/${l.file}.${x}`, import.meta.url)), l.file + x);
});

test('the example is a record of the current sample talk', () => {
  assert.equal(example.source, 'sample');
  assert.deepEqual(example.terms, SAMPLE_TERMS.map((t) => t.term));
  assert.equal(example.stretches[0].asked, SAMPLE_TALK.map((l) => l.signed).join(' '));
  assert.equal(example.stretches[0].practice, SAMPLE_TALK.map((l) => l.voiced).join(' '));
  assert.deepEqual(example.stretches[0].rows.map((r) => [r.term, r.signed, r.state]), [['Kubernetes', true, 'plainer'], ['Gallaudet', true, 'not-heard'], ['chemistry', true, 'heard']]);
});
