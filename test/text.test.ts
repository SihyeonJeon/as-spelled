import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closest, find, replaceTerms, tokenize } from '../src/core/text.ts';

const kinds = (term: string, text: string) => find(term, text.split(' ')).map((h) => [h.kind, h.text]);

test('number words read as digits', () => {
  for (const [a, b] of [['twenty seventh', '27th'], ['two hundredth', '200th'], ['nineteen seventy seven', '1977'], ['two thousand three', '2003'], ['twenty-seventh', '27th'], ['the second thing', 'the second thing'], ['two hundred year', '200 year']])
    assert.equal(tokenize(a.split(' ')).map((t) => t.w).join(' '), b);
});
test('exact matches ignore case, hyphens, stops and split numbers', () => {
  assert.deepEqual(kinds('RIT', 'at R I T. today'), [['exact', 'R I T.']]);
  assert.deepEqual(kinds('2.4 GHz', 'on the 2. 4 GHz band'), [['exact', '2. 4 GHz']]);
  assert.deepEqual(kinds('2003', 'in two thousand three'), [['exact', 'two thousand three']]);
  assert.deepEqual(kinds('GPU', 'CPU and GPUs'), []);
});
test('near spellings count from five letters', () => {
  assert.deepEqual(kinds('Siminoff', 'he met Seminov once'), []);
  assert.deepEqual(kinds('Siminoff', 'he met Siminov once'), [['near', 'Siminov']]);
  assert.deepEqual(kinds('van', 'an hour'), []);
  assert.deepEqual(kinds('Kubeflow', 'include cube flow to'), [['near', 'cube flow']]);
});
test('a plainer word is not the term, and nothing is offered as close', () => {
  assert.deepEqual(kinds('subvention', 'the funding for next year'), []);
  assert.equal(closest('subvention', 'the funding for next year'.split(' ')), null);
  assert.equal(closest('Takano', 'Congressman Toccano. The first'.split(' ')), 'Toccano.');
});
test('the practice voice swaps chosen terms and keeps punctuation', () => {
  const swap = new Map([['Gallaudet', 'the university']]);
  assert.equal(replaceTerms('Is it Gallaudet?', ['Gallaudet'], swap), 'Is it the university?');
  assert.equal(replaceTerms('I met Simminoff, then left.', ['Siminoff'], new Map()), 'I met Siminoff, then left.');
});
