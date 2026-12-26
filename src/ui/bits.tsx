import type { ReactNode } from 'react';
import type { Row } from '../core/record.ts';
import { isIn, writtenInstead } from '../core/summary.ts';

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

/** What is known about a sentence or stretch besides its rows. */
export type About = {
  /** False while the signing or the voice may still add to it. */
  settled: boolean;
  /** The practice voice's line. */
  practice?: string;
  /** What the avatar was asked to sign, and what IRIS 5 wrote for it. */
  asked?: string;
  read?: string;
};
type Mark = { icon: string; look: string; text: string; more?: string[] };
const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;

export function signMark(r: Row, s: About): Mark {
  if (r.signed) return r.signedAs ? { icon: 'near', look: 'close', text: `Found as “${r.signedAs}”` } : { icon: 'check', look: 'good', text: 'Found' };
  if (s.asked && s.read !== undefined && isIn(r.term, s.asked)) {
    const got = writtenInstead(r.term, s.asked, s.read);
    return { icon: 'cross', look: 'close', text: 'Missed by IRIS 5', more: [`The avatar signed “${r.term}”. IRIS 5 wrote ${got ? `“${got}”.` : s.read ? `“${s.read}”` : 'nothing.'}`] };
  }
  return s.settled ? { icon: 'dash', look: 'plain', text: 'Not returned by IRIS 5' } : { icon: 'clock', look: 'plain', text: 'Nothing read yet' };
}

export function voiceMark(r: Row, s: About): Mark {
  const more: string[] = [];
  if (r.plainer) more.push(`Speech recognition wrote “${r.plainer.word}” ${times(r.plainer.count)} and “${r.term}” ${times(r.plainer.term)}.`);
  if (r.from) more.push(`Heard just ${r.from.when === 'after' ? 'after this stretch ended' : 'before this stretch began'}: “${r.from.words}”`);
  if (r.heardInterimOnly) more.push('Seen while speech was being written, and missing from the finished text.');
  // In practice the app knows what its own voice said, so it can tell a swapped term from one speech recognition got wrong.
  if ((r.state === 'not-heard' || r.state === 'no-speech') && s.practice && isIn(r.term, s.practice)) more.push('The practice voice did say it. Speech recognition got it wrong.');
  if (r.closest) more.push(`Closest spelling heard: “${r.closest}”`);
  switch (r.state) {
    case 'waiting': return { icon: 'clock', look: 'plain', text: 'Waiting for the voice', more };
    case 'heard': return { icon: 'check', look: 'good', text: 'Heard', more };
    case 'heard-near': return { icon: 'near', look: 'close', text: `Heard as “${r.heardAs}”`, more };
    case 'plainer': return { icon: 'cross', look: r.signed ? 'bad' : 'close', text: `“${r.plainer!.word}” written, “${r.term}” not`, more };
    case 'not-heard': return { icon: 'cross', look: 'bad', text: 'Not heard', more };
    case 'no-speech': return { icon: 'dash', look: 'close', text: 'No speech recognized', more };
    case 'voice-only': return r.heardAs ? { icon: 'near', look: 'close', text: `Heard as “${r.heardAs}”`, more } : { icon: 'check', look: 'good', text: 'Heard', more };
    default: return { icon: s.settled ? 'dash' : 'clock', look: 'plain', text: !s.settled ? 'Nothing heard yet' : s.practice ? 'Not in the practice sentence' : 'Not in the speech text', more };
  }
}
/** The colour of a whole row: strongest when a term was found in the signing and lost in the voice. */
export const rowLook = (r: Row) => (r.state === 'not-heard' || (r.state === 'plainer' && r.signed) ? 'lost' : r.state === 'plainer' ? 'maybe' : '');

const Shown = ({ m }: { m: Mark }) => <><span className={`state ${m.look}`}><Icon name={m.icon} />{m.text}</span>{m.more?.map((x) => <span className="words" key={x}>{x}</span>)}</>;
export const Signed = ({ row, about }: { row: Row; about: About }) => <Shown m={signMark(row, about)} />;
export const Voice = ({ row, about }: { row: Row; about: About }) => <Shown m={voiceMark(row, about)} />;
/** The avatar signs one sentence at a time, so terms of its other sentences are left out. */
export const rowsOf = <T extends Row>(rows: T[], asked?: string): T[] => (asked ? rows.filter((r) => r.signed || r.state !== 'neither' || isIn(r.term, asked)) : rows);

export const time = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const Problem = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <section className="problem" role="alert"><h2>{title}</h2><p>{text}</p>{children}</section>
);

/** Clips made once with Sign-Speak's avatar; `text` is the English each was made from. */
const ASL = {
  about: { title: 'What this app is for, in ASL', text: 'You sign. An interpreter speaks for you. Did people hear your exact words? This app checks the names and special words you spell, and shows you which words the voice missed.' },
  consent: { title: 'Before you start, in ASL', text: 'Your video goes to a company named Sign-Speak. The company can keep your video and use it to train its AI. Your results stay in your browser, and you can delete them. Do not use this app for health, emergencies, loans, or police. Do you agree? Press the blue button.' },
  record: { title: 'How to read a record, in ASL', text: 'Here are your words. The app looked for each word in the signing, and in the interpreter’s voice. The app can make mistakes. Read the English sentence next to the word before you decide.' },
};
export const Asl = ({ clip }: { clip: keyof typeof ASL }) => (
  <figure className="asl">
    <video src={`/asl/${clip}.mp4`} poster={`/asl/${clip}.jpg`} controls muted playsInline preload="metadata" aria-label={ASL[clip].title} aria-describedby={`asl-${clip}`} />
    <figcaption>
      ASL generated by Sign-Speak’s avatar, a computer figure and not a person.
      <details><summary>English this clip was made from</summary><p id={`asl-${clip}`}>{ASL[clip].text}</p></details>
    </figcaption>
  </figure>
);
