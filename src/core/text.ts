// Finds glossary terms in recognizer text: exact first, then near spellings for terms of five letters or more.

export type Hit = { from: number; to: number; kind: 'exact' | 'near'; ratio: number; text: string };
type Token = { w: string; from: number; to: number };

/** Lower case, no accents, only letters, digits and spaces. */
export function plain(s: string): string {
  return s.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
}

const UNIT = new Map('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((w, i) => [w, i]));
const TENS = new Map('twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((w, i) => [w, 10 * (i + 2)]));
const ORD = new Map<string, number>([['first', 1], ['second', 2], ['third', 3], ['fifth', 5], ['eighth', 8], ['ninth', 9], ['twelfth', 12]]);
for (const [w, n] of UNIT) if (!['zero', 'one', 'two', 'three', 'five', 'eight', 'nine', 'twelve'].includes(w)) ORD.set(w + 'th', n);
for (const [w, n] of TENS) ORD.set(w.slice(0, -1) + 'ieth', n);

function suffix(n: number): string {
  if (n % 100 >= 10 && n % 100 <= 20) return 'th';
  return ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
}

/** Number words become digits: "twenty seventh" -> "27th", "nineteen seventy seven" -> "1977". */
function numbers(tokens: Token[]): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < tokens.length) {
    let j = i, total = 0, cur: number | null = null, prev: string | null = null, ordinal = false;
    while (j < tokens.length && !ordinal) {
      const w = tokens[j].w;
      let v: number;
      if (ORD.has(w)) {
        // "second" alone is mostly not a number, so short ordinals count only after a tens word.
        if (['first', 'second', 'third'].includes(w) && prev !== 'tens') break;
        v = ORD.get(w)!; ordinal = true;
      } else if (UNIT.has(w)) v = UNIT.get(w)!;
      else if (TENS.has(w)) v = TENS.get(w)!;
      else if ((w === 'hundred' || w === 'hundredth') && cur) { cur *= 100; prev = 'hundred'; ordinal = w === 'hundredth'; j++; continue; }
      else if ((w === 'thousand' || w === 'thousandth') && cur) { total += cur * 1000; cur = 0; prev = 'thousand'; ordinal = w === 'thousandth'; j++; continue; }
      else break;
      const kind = v >= 20 && v % 10 === 0 ? 'tens' : v >= 10 ? 'teen' : 'unit';
      if (cur === null || prev === 'hundred' || prev === 'thousand') cur = (cur ?? 0) + v;
      else if (prev === 'tens' && kind === 'unit' && v) cur += v;
      else if (kind !== 'unit' && cur >= 10 && cur <= 99 && !total) cur = cur * 100 + v; // years
      else { ordinal = false; break; }
      prev = kind; j++;
    }
    if (cur === null) { out.push(tokens[i]); i++; }
    else { const n = total + cur; out.push({ w: n + (ordinal ? suffix(n) : ''), from: tokens[i].from, to: tokens[j - 1].to }); i = j; }
  }
  return out;
}

export function tokenize(words: string[]): Token[] {
  const out: Token[] = [];
  words.forEach((w, i) => { for (const p of w.split(/[-\u2010-\u2015/]/)) { const q = plain(p); if (q) out.push({ w: q, from: i, to: i }); } });
  return numbers(out);
}

/** Longest matching blocks, the algorithm of Python's difflib without its junk rules. */
export function matchingBlocks<T>(a: ArrayLike<T>, b: ArrayLike<T>): [number, number, number][] {
  const where = new Map<T, number[]>();
  for (let j = 0; j < b.length; j++) { const l = where.get(b[j]); if (l) l.push(j); else where.set(b[j], [j]); }
  const out: [number, number, number][] = [];
  const todo: [number, number, number, number][] = [[0, a.length, 0, b.length]];
  while (todo.length) {
    const [alo, ahi, blo, bhi] = todo.pop()!;
    let bi = alo, bj = blo, size = 0;
    let runs = new Map<number, number>();
    for (let i = alo; i < ahi; i++) {
      const next = new Map<number, number>();
      for (const j of where.get(a[i]) ?? []) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const k = (runs.get(j - 1) ?? 0) + 1;
        next.set(j, k);
        if (k > size) { bi = i - k + 1; bj = j - k + 1; size = k; }
      }
      runs = next;
    }
    if (!size) continue;
    out.push([bi, bj, size]);
    if (alo < bi && blo < bj) todo.push([alo, bi, blo, bj]);
    if (bi + size < ahi && bj + size < bhi) todo.push([bi + size, ahi, bj + size, bhi]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}

const memo = new Map<string, number>();
/** Spelling similarity from 0 to 1. Values under 0.6 are returned as 0. */
export function similarity(a: string, b: string): number {
  const sum = a.length + b.length;
  if (!sum) return 1;
  if ((2 * Math.min(a.length, b.length)) / sum < 0.6) return 0;
  const key = a + '\n' + b;
  let r = memo.get(key);
  if (r === undefined) {
    r = (2 * matchingBlocks(a, b).reduce((s, x) => s + x[2], 0)) / sum;
    if (r < 0.6) r = 0;
    if (memo.size > 300_000) memo.clear();
    memo.set(key, r);
  }
  return r;
}

export const NEAR = 0.8;
const MIN_LETTERS = 5;

const termTokens = new Map<string, string[]>();
function tokensOfTerm(term: string): string[] {
  let t = termTokens.get(term);
  if (!t) termTokens.set(term, (t = tokenize(term.split(/\s+/)).map((x) => x.w)));
  return t;
}

function windows(tt: string[], tk: Token[], visit: (i: number, k: number, r: number) => void) {
  const joined = tt.join(' '), glued = tt.join(''), n = tt.length;
  for (const k of new Set([Math.max(1, n - 1), n, n + 1]))
    for (let i = 0; i + k <= tk.length; i++) {
      const g = tk.slice(i, i + k).map((x) => x.w);
      visit(i, k, Math.max(similarity(joined, g.join(' ')), similarity(glued, g.join(''))));
    }
}

/** Every place of `term` in a list of written words. */
export function find(term: string, words: string[], tk = tokenize(words)): Hit[] {
  const tt = tokensOfTerm(term);
  if (!tt.length) return [];
  const glued = tt.join(''), hits: Hit[] = [], taken = new Set<number>();
  const add = (i: number, k: number, kind: Hit['kind'], ratio: number) => {
    for (let q = i; q < i + k; q++) if (taken.has(q)) return;
    for (let q = i; q < i + k; q++) taken.add(q);
    hits.push({ from: tk[i].from, to: tk[i + k - 1].to, kind, ratio, text: words.slice(tk[i].from, tk[i + k - 1].to + 1).join(' ') });
  };
  for (let i = 0; i < tk.length; i++) {
    let s = '';
    for (let k = 1; i + k <= tk.length && k <= glued.length; k++) {
      s += tk[i + k - 1].w;
      if (s === glued) add(i, k, 'exact', 1);
      if (!glued.startsWith(s)) break;
    }
  }
  if (glued.replace(/[^a-z]/g, '').length >= MIN_LETTERS) {
    const c: [number, number, number, number][] = [];
    windows(tt, tk, (i, k, r) => { if (r >= NEAR) c.push([-r, Math.abs(k - tt.length), i, k]); });
    c.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3]);
    for (const [r, , i, k] of c) add(i, k, 'near', -r);
  }
  return hits.sort((x, y) => x.from - y.from || x.to - y.to);
}

/** The written words spelled most like `term`, when any reach a similarity of 0.6. */
export function closest(term: string, words: string[]): string | null {
  const tt = tokensOfTerm(term), tk = tokenize(words);
  let best = 0, text: string | null = null;
  windows(tt, tk, (i, k, r) => { if (r > best) { best = r; text = words.slice(tk[i].from, tk[i + k - 1].to + 1).join(' '); } });
  return best >= 0.6 ? text : null;
}

/** `text` with each term in `swaps` replaced; near spellings of other terms take the glossary's spelling. */
export function replaceTerms(text: string, terms: string[], swaps: Map<string, string>): string {
  let words = text.split(/\s+/).filter(Boolean);
  for (const term of [...terms].sort((a, b) => b.length - a.length))
    for (const h of find(term, words).reverse()) {
      const to = swaps.get(term) ?? (h.kind === 'near' ? term : null);
      if (to === null) continue;
      const lead = /^[^\p{L}\p{N}]*/u.exec(words[h.from])![0], tail = /[^\p{L}\p{N}]*$/u.exec(words[h.to])![0];
      words = [...words.slice(0, h.from), ...(lead + to + tail).split(' '), ...words.slice(h.to + 1)];
    }
  return words.join(' ');
}
