// Glossary and records, kept in this browser only.
import type { Row } from './core/record.ts';
import type { Opened } from './connection.ts';

export type Term = { term: string; plainer: string };
/** 'sample' runs the talk mode with Sign-Speak's avatar and a computer voice. 'avatar' is an earlier sentence-by-sentence version, still found in saved records. */
export type Source = 'practice' | 'sample' | 'tab' | 'microphone' | 'avatar';
export const isAvatar = (s: Source) => s === 'sample' || s === 'avatar';
export const isPractice = (s: Source) => s === 'practice' || s === 'avatar';
export type SavedStretch = { from: number; to: number; settled: boolean; speech: string; dropped: string[]; rows: Row[]; practice?: string; asked?: string; read?: string; sent?: number };
export type SavedRecord = { id: string; startedAt: string; source: Source; stretchSeconds: number | null; models: Opened['models']; terms: string[]; stretches: SavedStretch[] };

export const DEFAULT_GLOSSARY: Term[] = [
  { term: 'Gallaudet', plainer: 'the university' },
  { term: '2003', plainer: 'that year' },
  { term: 'ADA', plainer: 'the law' },
  { term: 'subvention', plainer: 'funding' },
];

/** The sample talk: what the avatar signs and what the computer voice says in place of an interpreter. Both were made once with Sign-Speak's API.
 * The voice replaces Kubernetes with the plainer word listed for it, and Gallaudet with words nobody listed. */
export const SAMPLE_TERMS: Term[] = [{ term: 'Kubernetes', plainer: 'the software' }, { term: 'Gallaudet', plainer: '' }, { term: 'chemistry', plainer: '' }];
const same = (file: string, signed: string) => ({ file, signed, voiced: signed });
export const SAMPLE_TALK = [
  same('hello', 'Hello, everyone. Today I will talk about my work.'),
  { file: 'team', signed: 'My team uses Kubernetes every day, and it works well.', voiced: 'My team uses the software every day, and it works well.' },
  { file: 'chemistry', signed: 'I studied history at Gallaudet, and now I teach chemistry there.', voiced: 'I studied history at university, and now I teach chemistry there.' },
  { file: 'data', signed: 'We moved our chemistry data to Kubernetes last year.', voiced: 'We moved our chemistry data to the software last year.' },
  { file: 'students', signed: 'Students at Gallaudet can use it now.', voiced: 'Students there can use it now.' },
];

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export const loadGlossary = () => read<Term[]>('glossary', DEFAULT_GLOSSARY);
export const saveGlossary = (g: Term[]) => write('glossary', g);
export const loadRecords = () => read<SavedRecord[]>('records', []);
export const deleteRecord = (id: string) => write('records', loadRecords().filter((r) => r.id !== id));
/** How many records are kept; saving one more drops the oldest. */
export const KEEP = 50;
/** False when the browser refused to store it. */
export const saveRecord = (r: SavedRecord): boolean => write('records', [r, ...loadRecords().filter((x) => x.id !== r.id)].slice(0, KEEP));
