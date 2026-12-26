import { matchingBlocks, find } from './text.ts';
import type { Row } from './record.ts';

const terms = (rows: Row[], f: (r: Row) => boolean) => [...new Set(rows.filter(f).map((r) => r.term))];
const list = (x: string[]) => x.join(', ');
const quoted = (x: string) => `“${x}”`;

/** One or more sentences over a set of rows. It says "every term" only when each signed term was heard. */
export function sumUp(rows: Row[]): string {
  const missed = terms(rows, (r) => r.state === 'not-heard'), silent = terms(rows, (r) => r.state === 'no-speech'), open = terms(rows, (r) => r.state === 'waiting' && r.signed);
  const swapped = new Map(rows.filter((r) => r.state === 'plainer').map((r) => [r.term, r.plainer!.word]));
  const parts = [];
  if (silent.length) parts.push(`Found in the signing where no speech was recognized: ${list(silent)}.`);
  if (swapped.size) parts.push(`Speech recognition wrote ${[...swapped].map(([t, w]) => `${quoted(w)} and not ${quoted(t)}`).join('; ')}.`);
  if (missed.length) parts.push(`Found in the signing and not in the voice: ${list(missed)}.`);
  if (open.length) parts.push(`Found in the signing, with no answer yet from the voice: ${list(open)}.`);
  if (!parts.length) return rows.some((r) => r.signed) ? 'Every term found in the signing was also found in the voice.' : 'None of the terms were found in the signing.';
  return parts.join(' ');
}

export type Part = { speech: string; dropped?: string[]; rows: Row[]; settled?: boolean; asked?: string };
const wordless = (s: Part) => s.settled !== false && !s.speech && !s.dropped?.length;
/** The opening of a record. Parts without any recognized speech come first, because nothing can be said about the voice there. */
export function sumUpRecord(parts: Part[], unit: 'sentence' | 'stretch'): string {
  const n = parts.map((s, i) => (wordless(s) ? i + 1 : 0)).filter(Boolean), out = [];
  if (n.length === parts.length) out.push('No speech was recognized, so this record says nothing about the voice.');
  else if (n.length) out.push(`No speech was recognized in ${unit} ${n.join(' and ')}, so nothing can be said about the voice there.`);
  out.push(sumUp(parts.flatMap((s) => s.rows)));
  const lost = [...new Set(parts.flatMap((s) => (s.asked && s.settled !== false ? s.rows.filter((r) => !r.signed && isIn(r.term, s.asked!)).map((r) => r.term) : [])))];
  if (lost.length) out.push(`The avatar signed ${list(lost)}, and IRIS 5 missed it.`);
  return out.join(' ');
}

const words = (s: string) => s.split(/\s+/).filter(Boolean);
export const isIn = (term: string, text: string) => find(term, words(text)).some((h) => h.kind === 'exact');

/** What was written in the place of `term`, when the words around it line up; null when they don't. */
export function writtenInstead(term: string, asked: string, read: string): string | null {
  const a = words(asked), b = words(read), low = (x: string[]) => x.map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
  const hit = find(term, a).find((h) => h.kind === 'exact');
  if (!hit) return null;
  let from = 0, to = b.length;
  for (const [x, y, n] of matchingBlocks(low(a), low(b))) {
    if (!n) continue;
    if (x + n <= hit.from) from = y + n;
    else if (x > hit.to) { to = y; break; }
  }
  const got = b.slice(from, to).join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  return got && to - from <= 4 && to - from > 0 ? got : null;
}
