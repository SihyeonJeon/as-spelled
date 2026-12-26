import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TermRecord } from '../src/core/record.ts';
import { sumUp, sumUpRecord, writtenInstead } from '../src/core/summary.ts';

const slr = (r: TermRecord, end: number, text: string) => r.feed(end + 0.8, { type: 'slr.transcript.done', item_id: 's' + end, segments: [{ start: end - 2, end, text, status: 'final' }] });
const asr = (r: TermRecord, end: number, text: string) => r.feed(end + 0.65, { type: 'asr.transcript.done', item_id: 'a' + end, segments: [{ start: end - 3, end, text }] });
const talk = (terms: string[], plainer: Record<string, string> = {}) => { const r = new TermRecord(terms, { mode: 'timed', length: 60, plainer: new Map(Object.entries(plainer)) }); r.open(0); return r; };
const end = (r: TermRecord) => { r.close(59); return r.record(80)[0].rows; };

test('the expected plainer word is reported when the signing was not read', () => {
  const r = talk(['cabbage'], { cabbage: 'vegetable' });
  slr(r, 10, 'this one is acidic'); asr(r, 12, 'this vegetable is acidic');
  const [w] = end(r);
  assert.equal(w.state, 'plainer'); assert.equal(w.signed, false);
  assert.deepEqual(w.plainer, { word: 'vegetable', count: 1, term: 0 });
  assert.match(w.words!, /this vegetable is acidic/);
  assert.equal(sumUp([w]), 'Speech recognition wrote “vegetable” and not “cabbage”.');
});
test('and when it was read', () => {
  const r = talk(['cabbage'], { cabbage: 'vegetable' });
  slr(r, 10, 'the cabbage is acidic'); asr(r, 12, 'the vegetable is acidic, a vegetable'); 
  const [w] = end(r);
  assert.equal(w.state, 'plainer'); assert.equal(w.signed, true); assert.equal(w.plainer!.count, 2);
});
test('a term that was heard stays heard, with both counts', () => {
  const r = talk(['cabbage'], { cabbage: 'vegetable' });
  slr(r, 10, 'the cabbage'); asr(r, 12, 'the cabbage'); asr(r, 30, 'that vegetable');
  const [w] = end(r);
  assert.equal(w.state, 'heard'); assert.deepEqual(w.plainer, { word: 'vegetable', count: 1, term: 1 });
});
test('it waits for the stretch to settle', () => {
  const r = talk(['cabbage'], { cabbage: 'vegetable' });
  asr(r, 12, 'the vegetable');
  assert.equal(r.record(20)[0].rows[0].state, 'waiting');
});
test('words that are the term itself never count as its plainer word', () => {
  const r = talk(['American School for the Deaf'], { 'American School for the Deaf': 'school' });
  asr(r, 12, 'the American School for the Deaf');
  const [w] = end(r);
  assert.equal(w.state, 'voice-only'); assert.equal(w.plainer, undefined);
});
test('without a second column nothing changes', () => {
  const rows = [talk(['cabbage']), talk(['cabbage'], { cabbage: 'zebra' })].map((r) => { slr(r, 10, 'the cabbage'); asr(r, 12, 'the vegetable'); return end(r); });
  assert.deepEqual(rows[0], rows[1]); assert.equal(rows[0][0].state, 'not-heard');
});
test('a word spoken after the stretch ended is shown with its words and its place', () => {
  const r = talk(['GPU']);
  slr(r, 58, 'use the GPU'); asr(r, 63, 'use the GPU'); r.tick(121);
  const [first] = r.record(200);
  assert.equal(first.rows[0].state, 'heard'); assert.equal(first.rows[0].from?.when, 'after'); assert.match(first.rows[0].from!.words, /GPU/);
});
test('a record without speech leads with that', () => {
  const r = talk(['GPU']); slr(r, 10, 'the GPU'); r.close(59);
  assert.match(sumUpRecord(r.record(80), 'stretch'), /^No speech was recognized, so this record says nothing about the voice\. Found in the signing/);
});
test('a miss by IRIS 5 is named, with what it wrote instead', () => {
  const asked = 'My team uses Kubernetes. We started in 2014, and it works well.';
  assert.equal(writtenInstead('2014', asked, "My team uses Bernettes. We started in 2016 and we're still going strong."), '2016');
  assert.equal(writtenInstead('Kubernetes', asked, 'My team uses the software. We started in 2014.'), 'the software');
  assert.equal(writtenInstead('2014', asked, 'Something else entirely was written here today by it'), null);
});
