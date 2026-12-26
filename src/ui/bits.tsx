import type { ReactNode } from 'react';
import type { Row, State } from '../core/record.ts';
import { find } from '../core/text.ts';

const PATHS: Record<string, string> = {
  check: 'm4 10.5 4 4 8-9',
  near: 'M3.5 12c2-4 4.500-4 6.500-2s4.500 2 6.500-2',
  cross: 'm5 5 10 10M15 5 5 15',
  clock: 'M10 5.500V10l3 2M10 2.500a7.500 7.500 0 1 1 0 15 7.500 7.500 0 0 1 0-15',
  dash: 'M4.500 10h11',
};
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

const ICONS: Record<State, string> = { waiting: 'clock', heard: 'check', 'heard-near': 'near', 'not-heard': 'cross', 'no-speech': 'cross', 'voice-only': 'dash', neither: 'dash' };
export function voiceText(r: Row): string {
  switch (r.state) {
    case 'waiting': return 'Waiting for the voice';
    case 'heard': return 'Heard';
    case 'heard-near': return `Heard as “${r.heardAs}”`;
    case 'not-heard': return 'Not heard';
    case 'no-speech': return 'No speech recognized';
    case 'voice-only': return r.heardAs ? `Heard as “${r.heardAs}”` : 'Heard';
    default: return 'Not heard';
  }
}
export const signText = (r: Row) => (!r.signed ? 'Not found' : r.signedAs ? `Found as “${r.signedAs}”` : 'Found');
export const Voice = ({ row }: { row: Row }) => <span className={`state ${row.state}`}><Icon name={ICONS[row.state]} />{voiceText(row)}</span>;
export const Signed = ({ row }: { row: Row }) => <span className={`state ${row.signed ? 'found' : 'neither'}`}><Icon name={row.signed ? 'check' : 'dash'} />{signText(row)}</span>;

/** In practice the app knows what its own voice said, so it can tell a swapped term from one speech recognition got wrong. */
export const Misread = ({ row, said }: { row: Row; said?: string }) =>
  (row.state === 'not-heard' || row.state === 'no-speech') && said && find(row.term, said.split(' ')).some((h) => h.kind === 'exact')
    ? <span className="words">The practice voice did say it. Speech recognition got it wrong.</span> : null;

export const time = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const Problem = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <section className="problem" role="alert"><h2>{title}</h2><p>{text}</p>{children}</section>
);
