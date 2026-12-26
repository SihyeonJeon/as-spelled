// Glossary and records, kept in this browser only.
import type { Row } from './core/record.ts';
import type { Opened } from './connection.ts';

export type Term = { term: string; plainer: string };
/** 'practice' and 'avatar' use the practice voice; 'avatar' also replaces the camera with Sign-Speak's signing avatar. */
export type Source = 'practice' | 'avatar' | 'tab' | 'microphone';
export const isPractice = (s: Source) => s === 'practice' || s === 'avatar';
export type SavedStretch = { from: number; to: number; settled: boolean; speech: string; dropped: string[]; rows: Row[]; practice?: string; asked?: string; read?: string; sent?: number };
export type SavedRecord = { id: string; startedAt: string; source: Source; stretchSeconds: number | null; models: Opened['models']; terms: string[]; stretches: SavedStretch[] };

export const DEFAULT_GLOSSARY: Term[] = [
  { term: 'Gallaudet', plainer: 'the university' },
  { term: '2003', plainer: 'that year' },
  { term: 'ADA', plainer: 'the law' },
  { term: 'subvention', plainer: 'funding' },
];

/** What the avatar signs, and the terms to look for in it. */
export const AVATAR_TERMS: Term[] = [
  { term: 'Kubernetes', plainer: 'the software' },
  { term: 'Gallaudet', plainer: 'the university' },
  { term: 'chemistry', plainer: 'science' },
];
export const AVATAR_LINES = [
  { file: '/avatar/team.mp4', text: 'My team uses Kubernetes every day, and it works well.' },
  { file: '/avatar/chemistry.mp4', text: 'I studied history at Gallaudet, and now I teach chemistry there.' },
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
