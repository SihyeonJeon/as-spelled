// The term record: for each stretch of a talk and each glossary term, was it found in the signing and was it heard in the voice.
import { closest, find, tokenize, type Hit } from './text.ts';
import { Stream, type TranscriptEvent, type Word } from './stream.ts';

export type Sighting = { term: string; kind: Hit['kind']; text: string; time: number; lo: number; hi: number; seen: number; seenAt: number; live: boolean; stretch?: number };
export type State = 'waiting' | 'heard' | 'heard-near' | 'not-heard' | 'no-speech' | 'voice-only' | 'neither';
export type Row = {
  term: string;
  state: State;
  signed: boolean;
  /** How IRIS 5 wrote the term, when that was a near spelling. */
  signedAs: string | null;
  /** False when the term appeared while signing was being read and the later text left it out. */
  signedInLatest: boolean;
  /** How speech recognition wrote the term, when that was a near spelling. */
  heardAs: string | null;
  /** True when only the running speech text had the term and the finished text left it out. */
  heardInterimOnly: boolean;
  /** Speech recognized around the time the term was signed; null when the term was heard or not signed. */
  words: string | null;
  /** The recognized words spelled most like the term, when any come near. */
  closest: string | null;
};
export type StretchRecord = { index: number; start: number; end: number | null; settled: boolean; speech: string; dropped: string[]; rows: Row[] };
export type Options = {
  /** 'timed': stretches of `length` seconds. 'sentence': one stretch per open() and close(). */
  mode: 'timed' | 'sentence';
  length?: number;
  /** Seconds before and after a sign in which its spoken word is still looked for across a stretch boundary. */
  margin?: number;
  /** Seconds after a stretch ends before "not heard" may be written. */
  settle?: number;
};

/** Usual delay from signing and from speech to running text, seconds; from the logs of 12 real-time runs. */
const SIGN_DELAY = 0.8, VOICE_DELAY = 0.65;
export const MARGIN = 12, SETTLE = 15, SENTENCE_SETTLE = 4;
const tidy = (s: string) => s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

export class TermRecord {
  readonly terms: string[];
  readonly o: Required<Options>;
  readonly signed: Sighting[] = [];
  readonly heard: Sighting[] = [];
  readonly stretches: { start: number; end: number | null }[] = [];
  private signs = new Map<string, Stream>();
  private voice = new Stream(true, VOICE_DELAY);

  constructor(terms: string[], o: Options) {
    this.terms = terms;
    const timed = o.mode === 'timed';
    this.o = { mode: o.mode, length: o.length ?? 90, margin: timed ? o.margin ?? MARGIN : 0, settle: o.settle ?? (timed ? SETTLE : SENTENCE_SETTLE) };
  }

  open(t: number): void { if (this.stretches.at(-1)?.end === null) this.close(t); this.stretches.push({ start: t, end: null }); }
  close(t: number): void { const s = this.stretches.at(-1); if (s && s.end === null) s.end = Math.max(t, s.start); }
  /** Drops the newest stretch and what was found in it, for a sentence that could not be read or voiced. */
  discard(): void {
    const s = this.stretches.pop();
    if (s) for (const book of [this.signed, this.heard]) for (let i = book.length - 1; i >= 0; i--) if (book[i].seenAt >= s.start) book.splice(i, 1);
  }
  /** Ends the running stretch now and starts the next one. */
  cut(t: number): void { this.close(t); this.open(t); }

  tick(t: number): void {
    if (this.o.mode === 'timed') for (let s = this.stretches.at(-1); s && s.end === null && t - s.start >= this.o.length; s = this.stretches.at(-1)) this.cut(s.start + this.o.length);
    // Once a stretch has settled, what was found in its signing stays in it.
    for (const s of this.signed) if (s.stretch === undefined) { const i = this.at(s); if (i >= 0 && this.settled(i, t)) s.stretch = i; }
  }

  feed(t: number, m: TranscriptEvent): void {
    if (m.type.startsWith('slr.transcript.')) {
      let s = this.signs.get(m.item_id);
      if (!s) this.signs.set(m.item_id, (s = new Stream(false, SIGN_DELAY)));
      s.feed(t, m);
      this.track(t, s, this.signed, m.item_id);
    } else if (m.type.startsWith('asr.transcript.')) {
      this.voice.feed(t, m);
      this.track(t, this.voice, this.heard, '');
    }
    this.tick(t);
  }

  private owner = new WeakMap<Sighting, string>();
  private track(t: number, stream: Stream, book: Sighting[], item: string) {
    const W = stream.words(), w = W.map((x) => x.w), tk = tokenize(w), seen = t - stream.delay;
    for (const term of this.terms) {
      const free = new Set(book.filter((x) => x.term === term && this.owner.get(x) === item));
      for (const h of find(term, w, tk)) {
        const time = W[h.to].time, lo = W[h.from].lo, hi = W[h.to].hi;
        let x: Sighting | undefined;
        for (const c of free) {
          const d = Math.abs(c.time - time);
          if ((stream.voice ? d <= 1 : d <= 8 && c.lo <= hi && lo <= c.hi) && (!x || d < Math.abs(x.time - time))) x = c;
        }
        if (x) free.delete(x);
        else { x = { term, seen, seenAt: t, kind: h.kind, text: '', time, lo, hi, live: true }; this.owner.set(x, item); book.push(x); }
        Object.assign(x, { time, lo, hi, kind: h.kind, text: tidy(h.text), live: true });
      }
      for (const x of free) x.live = false;
    }
  }

  /** When a term was signed, on the page's clock. */
  private when(s: Sighting): number { return this.o.mode === 'sentence' ? s.seenAt : Math.min(s.time, s.seen); }
  /** The stretch running at second t; -1 before the first one. */
  private index(t: number): number {
    let i = this.stretches.length - 1;
    while (i >= 0 && t < this.stretches[i].start) i--;
    return i;
  }
  private at(s: Sighting): number { return s.stretch ?? Math.max(this.index(this.when(s)), this.stretches.length ? 0 : -1); }
  /** Speech in a sentence stretch belongs to it by arrival, since the practice voice only starts after the signing ends. */
  private spokenAt(h: Sighting): number { return this.o.mode === 'sentence' ? h.seenAt : h.time; }
  private settled(i: number, now: number): boolean { const s = this.stretches[i]; return s.end !== null && now >= s.end + this.o.settle; }

  private speechIn(i: number, words: Word[]): Word[] {
    const s = this.stretches[i], next = this.stretches[i + 1];
    const from = s.start, to = this.o.mode === 'sentence' ? next?.start ?? Infinity : s.end ?? Infinity;
    return words.filter((w) => w.time >= from && w.time < to);
  }

  record(now: number): StretchRecord[] {
    const words = this.voice.words(), dropped = this.voice.droppedClauses(), M = this.o.margin;
    const reach = (s: Sighting, h: Sighting) => Math.abs(this.spokenAt(h) - this.when(s)) <= M;
    return this.stretches.map((st, i) => {
      const settled = this.settled(i, now), mine = this.speechIn(i, words);
      const lost = dropped.filter((d) => this.index(d.time) === i);
      const rows = this.terms.map((term): Row => {
        const S = this.signed.filter((s) => s.term === term), H = this.heard.filter((h) => h.term === term);
        const here = S.filter((s) => this.at(s) === i);
        const row: Row = { term, state: 'neither', signed: here.length > 0, signedAs: null, signedInLatest: here.some((s) => s.live), heardAs: null, heardInterimOnly: false, words: null, closest: null };
        if (here.length && !here.some((s) => s.kind === 'exact')) row.signedAs = (here.find((s) => s.live) ?? here[0]).text;
        let V = H.filter((h) => this.index(this.spokenAt(h)) === i || (M > 0 && here.some((s) => reach(s, h))));
        // A word spoken just over the boundary answers the sign it belongs to, in the neighbouring stretch.
        if (!here.length && M > 0) V = V.filter((h) => !S.some((s) => reach(s, h)));
        if (V.length) {
          const best = V.find((h) => h.live && h.kind === 'exact') ?? V.find((h) => h.kind === 'exact') ?? V.find((h) => h.live) ?? V[0];
          if (best.kind === 'near') row.heardAs = best.text;
          row.heardInterimOnly = !V.some((h) => h.live);
          row.state = here.length ? (best.kind === 'near' ? 'heard-near' : 'heard') : 'voice-only';
        } else if (here.length) {
          if (!settled) row.state = 'waiting';
          else {
            const near = this.o.mode === 'sentence' ? mine : words.filter((w) => here.some((s) => w.time >= this.when(s) - 4 && w.time <= this.when(s) + 7));
            row.words = near.map((w) => w.w).join(' ') || null;
            row.closest = closest(term, [...mine.map((w) => w.w), ...lost.flatMap((d) => d.text.split(' '))]);
            row.state = mine.length || near.length ? 'not-heard' : 'no-speech';
          }
        }
        return row;
      });
      return { index: i, start: st.start, end: st.end, settled, speech: mine.map((w) => w.w).join(' '), dropped: lost.map((d) => d.text), rows };
    });
  }
}
