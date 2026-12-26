import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARGIN, SETTLE, TermRecord, type State, quote } from '../src/core/record.ts';

// Page second = signing second = speech second; text arrives after each recognizer's usual delay.
const slr = (r: TermRecord, end: number, text: string, o: { item?: string; start?: number; done?: boolean } = {}) =>
  r.feed(end + 0.8, { type: `slr.transcript.${o.done ? 'done' : 'delta'}`, item_id: o.item ?? 's', segments: [{ start: o.start ?? end - 2, end, text, status: o.done ? 'final' : 'tentative' }] });
const asr = (r: TermRecord, item: string, start: number, end: number, text: string, done = false) =>
  r.feed(end + 0.65, { type: `asr.transcript.${done ? 'done' : 'delta'}`, item_id: item, segments: [{ start, end, text }] });
const states = (r: TermRecord, now: number) => r.record(now).map((s) => s.rows.map((x) => x.state));
const talk = (terms: string[], length = 60) => { const r = new TermRecord(terms, { mode: 'timed', length }); r.open(0); return r; };
const one = (want: State, got: State[][]) => assert.deepEqual(got, [[want]]);

import { sumUp } from '../src/core/summary.ts';
test('a summary never counts a term without speech, or without an answer, as heard', () => {
  const r = talk(['GPU', '2014']);
  slr(r, 10, 'the GPU'); asr(r, 'a', 9, 12, 'the GPU', true);
  assert.equal(sumUp(r.record(60)[0].rows), 'Every term found in the signing was also found in the voice.');
  const q = talk(['GPU']); slr(q, 10, 'the GPU'); q.close(30);
  assert.match(sumUp(q.record(31)[0].rows), /no answer yet/); assert.equal(q.record(100)[0].rows[0].state, 'no-speech'); assert.match(sumUp(q.record(100)[0].rows), /no speech was recognized: GPU/);
});
test('waits for the stretch to settle before writing "not heard"', () => {
  const r = talk(['GPU']);
  slr(r, 10, 'use the GPU'); asr(r, 'a', 9, 12, 'use the new thing', true);
  one('waiting', states(r, 59));
  r.tick(61);
  assert.equal(r.record(60 + SETTLE - 1)[0].rows[0].state, 'waiting');
  const row = r.record(60 + SETTLE)[0].rows[0];
  assert.equal(row.state, 'not-heard'); assert.equal(row.words, 'use the new thing');
});
test('heard, near spelling, voice only and neither', () => {
  const r = talk(['GPU', 'Siminoff', 'Texas', 'Ohio']);
  slr(r, 10, 'Siminoff used a GPU'); asr(r, 'a', 9, 13, 'Siminov used a GPU in Texas', true);
  r.close(30);
  const rows = r.record(100)[0].rows;
  assert.deepEqual(rows.map((x) => x.state), ['heard', 'heard-near', 'voice-only', 'neither']);
  assert.equal(rows[1].heardAs, 'Siminov');
});
test('a term stays found after the signing text withdraws it', () => {
  const r = talk(['GPU']);
  slr(r, 10, 'use the GPU'); slr(r, 11, 'use the card', { start: 8, done: true }); asr(r, 'a', 9, 12, 'use the GPU', true);
  one('heard', states(r, 50));
  assert.equal(r.record(50)[0].rows[0].signedInLatest, false);
});
test('a term in running speech text counts when the finished text drops it', () => {
  const r = talk(['1977']);
  slr(r, 10, 'coined in 1977'); asr(r, 'a', 9, 12, 'it was coined in 1977 by him'); asr(r, 'a', 9, 13, 'it was', true);
  const s = r.record(50)[0];
  assert.equal(s.rows[0].state, 'heard'); assert.equal(s.rows[0].heardInterimOnly, true);
  assert.deepEqual(s.dropped, ['coined in 1977 by him']);
});
test('a clause that only changed its punctuation is not reported as dropped', () => {
  const r = talk(['2014']);
  asr(r, 'a', 9, 13, 'the software; we started in 2014, and it'); asr(r, 'a', 9, 13, 'the software.'); asr(r, 'b', 13, 16, 'We started in 2014, and it works.', true);
  assert.deepEqual(r.record(50)[0].dropped, []);
});
test('a word voiced just over the boundary answers the sign before it, once', () => {
  const r = talk(['GPU']);
  slr(r, 58, 'use the GPU'); asr(r, 'a', 60, 62, 'use the GPU', true); r.tick(121);
  assert.deepEqual(states(r, 200), [['heard'], ['neither'], ['neither']]);
});
test('a word voiced far into the next stretch does not', () => {
  const r = talk(['GPU']);
  slr(r, 30, 'use the GPU'); asr(r, 'a', 28, 32, 'use the thing', true); asr(r, 'b', 60 + MARGIN, 62 + MARGIN, 'use the GPU', true); r.tick(121);
  assert.deepEqual(states(r, 200), [['not-heard'], ['voice-only'], ['neither']]);
});
test('says so when no speech was recognized at all', () => {
  const r = talk(['GPU']);
  slr(r, 10, 'use the GPU'); r.close(30);
  one('no-speech', states(r, 100));
});
test('practice sentences keep to themselves', () => {
  const r = new TermRecord(['2003', 'Gallaudet'], { mode: 'sentence' });
  r.open(0); slr(r, 3, 'Gallaudet in 2003', { item: 'x', start: 0, done: true }); asr(r, 'a', 6, 8, 'the university in 2003', true); r.close(8);
  r.open(20); slr(r, 23, 'in 2003', { item: 'y', start: 0, done: true }); asr(r, 'b', 26, 28, 'that year', true); r.close(28);
  assert.deepEqual(states(r, 40), [['heard', 'not-heard'], ['not-heard', 'neither']]);
  r.open(41); slr(r, 43, 'in 2003', { item: 'z', start: 0, done: true }); r.discard();
  assert.equal(r.record(50).length, 2);
});

test('words from separate moments are not quoted as one sentence', () => {
  const words = 'now I teach chemistry there. We moved our data'.split(' ').map((w, time) => ({ w, time }));
  assert.equal(quote(words, (w) => w.time < 4 || w.time > 7), 'now I teach chemistry … data');
  assert.equal(quote(words, (w) => w.time > 1 && w.time < 4), 'teach chemistry');
});
