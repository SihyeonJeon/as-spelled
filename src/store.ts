// Glossary and records, kept in this browser only.
import type { Row } from './core/record.ts';
import type { Opened } from './connection.ts';

export type Term = { term: string; plainer: string };
export type Source = 'practice' | 'tab' | 'microphone';
export type SavedStretch = { from: number; to: number; settled: boolean; speech: string; dropped: string[]; rows: Row[]; practice?: string };
export type SavedRecord = { id: string; startedAt: string; source: Source; stretchSeconds: number | null; models: Opened['models']; terms: string[]; stretches: SavedStretch[] };

export const DEFAULT_GLOSSARY: Term[] = [
  { term: 'Gallaudet', plainer: 'the university' },
  { term: '2003', plainer: 'that year' },
  { term: 'ADA', plainer: 'the law' },
  { term: 'subvention', plainer: 'funding' },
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
export const saveRecord = (r: SavedRecord) => write('records', [r, ...loadRecords().filter((x) => x.id !== r.id)].slice(0, 50));
