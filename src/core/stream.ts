// The latest text of one recognizer as timed words on the page's clock.
import { matchingBlocks } from './text.ts';

export type Segment = { start: number; end: number; text: string; status?: string };
export type TranscriptEvent = { type: string; item_id: string; text?: string; segments?: Segment[] };
export type Word = { w: string; time: number; lo: number; hi: number; final: boolean };
type Raw = { w: string; at: number; a: number; b: number; final: boolean };
export type Dropped = { text: string; time: number };

const bare = (w: string) => w.replace(/^[.,?!]+|[.,?!]+$/g, '');

/**
 * Neither recognizer announces when its clock starts, and the signing clock can fall behind for good. So each stream is placed on the
 * page's clock from its own arrivals: page time = segment second + (arrival - newest segment second) - usual delay. Speech uses the
 * smallest difference so far; signing uses the smallest at or after that second.
 */
export class Stream {
  voice: boolean;
  delay: number;
  private items = new Map<string, Raw[]>();
  private lag: [number, number][] = [];
  private dropped: { words: Raw[]; text: string }[] = [];

  constructor(voice: boolean, delay: number) { this.voice = voice; this.delay = delay; }

  private pager(): (x: number) => number {
    const byEnd = [...this.lag].sort((p, q) => p[0] - q[0]);
    const min = byEnd.map((x) => x[1]);
    for (let i = min.length - 2; i >= 0; i--) min[i] = Math.min(min[i], min[i + 1]);
    const last = this.lag.at(-1)?.[1] ?? 0;
    const memo = new Map<number, number>();
    return (x) => {
      let v = memo.get(x);
      if (v === undefined) {
        let lo = 0, hi = byEnd.length;
        if (!this.voice) while (lo < hi) { const m = (lo + hi) >> 1; if (byEnd[m][0] >= x - 1e-6) hi = m; else lo = m + 1; }
        memo.set(x, (v = x + (lo < min.length ? min[lo] : last) - this.delay));
      }
      return v;
    };
  }

  feed(t: number, m: TranscriptEvent): void {
    const id = m.item_id, old = this.items.get(id) ?? [], S = m.segments ?? [], done = m.type.endsWith('done');
    const tail = S.at(-1);
    // A finished phrase arrives late by design, so only running text says how far behind the stream is.
    if (tail && ((!done && (tail.status ?? 'tentative') === 'tentative') || !this.lag.length)) this.lag.push([tail.end, t - tail.end]);
    const now: Raw[] = [];
    for (const s of S) {
      const w = s.text.split(/\s+/).filter(Boolean);
      w.forEach((x, k) => now.push({ w: x, at: s.start + ((k + 1) / w.length) * (s.end - s.start), a: s.start, b: s.end, final: s.status === 'final' || done }));
    }
    if (this.voice) {
      const blocks = matchingBlocks(old.map((x) => bare(x.w)), now.map((x) => bare(x.w)));
      if (now.length) this.keepTimes(old, now, blocks);
      if (done) this.keepDropped(old, blocks);
      // A corrected sentence comes as a new item with the same start; it replaces the old one.
      if (now.length) for (const [k, v] of this.items) if (k !== id && v.length && Math.abs(v[0].a - now[0].a) < 0.1) { this.keepDropped(v, matchingBlocks(v.map((x) => bare(x.w)), now.map((x) => bare(x.w)))); this.items.delete(k); }
    }
    this.items.set(id, now);
  }

  /** Each speech update ends at its newest word, so a word keeps the end time it first came with. */
  private keepTimes(old: Raw[], now: Raw[], blocks: [number, number, number][]) {
    const known = new Map<number, number>();
    for (const [a, b, n] of blocks) for (let k = 0; k < n; k++) known.set(b + k, old[a + k].at);
    let last = now[0].a, k = 0;
    while (k < now.length) {
      if (known.has(k)) { now[k].at = last = known.get(k)!; k++; continue; }
      let e = k;
      while (e < now.length && !known.has(e)) e++;
      const stop = e < now.length ? known.get(e)! : Math.max(now.at(-1)!.b, last);
      for (let q = k; q < e; q++) now[q].at = last + ((q - k + 1) / (e - k)) * (stop - last);
      last = stop; k = e;
    }
  }

  /** Finished speech text sometimes leaves out a clause the running text had; runs of three words or more are kept aside. */
  private keepDropped(old: Raw[], blocks: [number, number, number][]) {
    let a = 0, b = 0;
    for (const [x, y, n] of [...blocks, [old.length, Infinity, 0]]) {
      const lost = x - a, gained = y === Infinity ? 0 : y - b;
      if (lost - gained >= 3) { const words = old.slice(a, x); this.dropped.push({ words, text: words.map((w) => w.w).join(' ') }); }
      a = x + n; b = y + n;
    }
  }

  words(): Word[] {
    const P = this.pager();
    return [...this.items.values()].filter((x) => x.length).sort((x, y) => x[0].a - y[0].a)
      .flatMap((v) => v.map((x) => ({ w: x.w, time: P(x.at), lo: P(x.a), hi: P(x.b), final: x.final })));
  }

  /** Clauses seen while speech was being written that no finished text contains. */
  droppedClauses(): Dropped[] {
    const P = this.pager(), norm = (w: string[]) => ' ' + w.map((x) => x.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase()).join(' ') + ' ';
    const kept = norm([...this.items.values()].flatMap((v) => v.map((x) => x.w)));
    return this.dropped.filter((d) => !kept.includes(norm(d.words.map((x) => x.w)))).map((d) => ({ text: d.text, time: P(d.words.at(-1)!.at) }));
  }
}
