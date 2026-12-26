import type { Row } from './record.ts';

export const isMiss = (r: Pick<Row, 'state'>) => r.state === 'not-heard' || r.state === 'no-speech';
const terms = (rows: Row[], f: (r: Row) => boolean) => [...new Set(rows.filter(f).map((r) => r.term))];

/** One sentence over a set of rows. It says "every term" only when each signed term was heard. */
export function sumUp(rows: Row[]): string {
  const missed = terms(rows, isMiss), open = terms(rows, (r) => r.state === 'waiting');
  if (!rows.some((r) => r.signed)) return 'None of the terms were found in the signing.';
  const parts = [];
  if (missed.length) parts.push(`Signed and not heard: ${missed.join(', ')}.`);
  if (open.length) parts.push(`Signed, with no answer yet from the voice: ${open.join(', ')}.`);
  return parts.join(' ') || 'Every term found in the signing was heard in the voice.';
}
