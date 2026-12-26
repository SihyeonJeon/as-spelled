import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { find } from '../src/core/text.ts';
import example from '../src/example.json' with { type: 'json' };
import { SAMPLE_TALK, SAMPLE_TERMS } from '../src/store.ts';

const count = (term: string, text: string) => find(term, text.split(' ')).length;

test('the sample talk signs the replaced term twice or more, and its voice never says it', () => {
  const [swapped, ...others] = SAMPLE_TERMS;
  assert.ok(SAMPLE_TALK.filter((l) => count(swapped.term, l.signed)).length >= 2);
  for (const l of SAMPLE_TALK) {
    assert.equal(count(swapped.term, l.voiced), 0);
    assert.equal(count(swapped.plainer, l.voiced), count(swapped.term, l.signed));
    for (const o of others) assert.equal(count(o.term, l.voiced), count(o.term, l.signed));
  }
  for (const o of others) assert.ok(SAMPLE_TALK.some((l) => count(o.term, l.signed)));
});

test('each sentence of the sample talk has its clip and its voice', () => {
  for (const l of SAMPLE_TALK) for (const x of ['mp4', 'mp3']) assert.ok(existsSync(new URL(`../public/avatar/${l.file}.${x}`, import.meta.url)), l.file + x);
});

test('the example is a record of the current sample talk', () => {
  assert.equal(example.source, 'sample');
  assert.deepEqual(example.terms, SAMPLE_TERMS.map((t) => t.term));
  assert.equal(example.stretches[0].asked, SAMPLE_TALK.map((l) => l.signed).join(' '));
  assert.equal(example.stretches[0].practice, SAMPLE_TALK.map((l) => l.voiced).join(' '));
});
