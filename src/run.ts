// One session: connection, sound, camera check and term record, with the state the screen shows.
import { ApiProblem, Connection, type Opened, type ServerEvent } from './connection.ts';
import { SENTENCE_SETTLE, SETTLE, TermRecord, type StretchRecord } from './core/record.ts';
import { replaceTerms } from './core/text.ts';
import { Avatar, loadVoices, MediaProblem, openCamera, openMicrophone, openTab, Sound } from './media.ts';
import { isPractice, SAMPLE_TALK, saveRecord, type SavedRecord, type Source, type Term } from './store.ts';

export type Phase =
  | 'opening' | 'waiting' | 'ready'
  | 'signing' | 'reading' | 'speaking' | 'listening' // one practice sentence
  | 'talking' | 'finishing' // a talk
  | 'ended';
/** What the app knows about a practice sentence besides its rows; `sent` is the frames a second the browser sent during it. */
export type SentenceNotes = { practice?: string; asked?: string; read?: string; sent?: number };
/** `signing` and `voicing` are the sample talk's newest sentence on each side, -1 before the first. */
export type View = { phase: Phase; queue: number | null; problem: string | null; note: string | null; stretches: StretchRecord[]; about: SentenceNotes[]; unsaved: boolean; speech: string; signing: number; voicing: number; left: number | null; now: number; sent: number | null };

const LONGEST_SENTENCE = 25, IDLE = 150;
const sleep = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000));

export class Run {
  view: View = { phase: 'opening', queue: null, problem: null, note: null, stretches: [], about: [], unsaved: false, speech: '', signing: -1, voicing: -1, left: null, now: 0, sent: null };
  camera: MediaStreamTrack | null = null;
  sound: Sound | null = null;
  readonly source: Source;
  readonly terms: Term[];
  readonly stretchSeconds: number;
  /** Terms the practice voice replaces with their plainer word. */
  swaps: Set<string>;
  private avatar: Avatar | null = null;
  private voices: ArrayBuffer[] = [];
  /** The text IRIS 5 returned, by its item; kept only for the sample talk, where the signed sentences are known. */
  private signText = new Map<string, string>();
  private record: TermRecord;
  private connection: Connection | null = null;
  private opened: Opened | null = null;
  private origin = 0;
  private startedAt = new Date();
  private id = crypto.randomUUID();
  private listeners = new Set<() => void>();
  private timer = 0;
  private lastSaved = 0;
  private lastUse = 0;
  private sentenceStart = 0;
  private stopping = false;
  private notes: SentenceNotes[] = [];
  private sentBefore: Promise<number | null> = Promise.resolve(null);
  private finalText: ((text: string) => void) | null = null;
  private stopped = false;

  constructor(source: Source, terms: Term[], stretchSeconds: number) {
    this.source = source; this.terms = terms; this.stretchSeconds = stretchSeconds;
    this.swaps = new Set(terms.filter((t) => t.plainer).slice(0, 1).map((t) => t.term));
    this.record = new TermRecord(terms.map((t) => t.term), isPractice(source) ? { mode: 'sentence' } : { mode: 'timed', length: stretchSeconds, plainer: new Map(terms.filter((t) => t.plainer).map((t) => [t.term, t.plainer])) });
  }

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  snapshot = () => this.view;
  private set(v: Partial<View>) { this.view = { ...this.view, ...v }; this.listeners.forEach((f) => f()); }
  private is = (p: Phase) => this.view.phase === p;
  private clock = () => performance.now() / 1000 - this.origin;

  /** Must be called from a click: the browser asks for the sound source and the camera here. */
  async open(): Promise<void> {
    try {
      const heard = this.source === 'tab' ? await openTab() : this.source === 'microphone' ? await openMicrophone() : null;
      this.sound = new Sound(heard);
      if (this.stopped) return this.release();
      if (this.source === 'sample') {
        this.sound.aloud = true;
        [this.avatar, this.voices] = await Promise.all([Avatar.load(SAMPLE_TALK.map((l) => `/avatar/${l.file}.mp4`)), loadVoices(SAMPLE_TALK.map((l) => `/avatar/${l.file}.mp3`))]);
      }
      this.camera = this.avatar?.track ?? (await openCamera());
      if (this.stopped) return this.release();
      this.camera.onended = () => this.fail('camera_lost');
      if (heard) this.sound.track.onended = () => this.fail('sound_lost');
      this.set({});
      this.connection = new Connection(this.onEvent, () => this.fail('connection_lost'));
      this.opened = await this.connection.open(isPractice(this.source) ? 'sentence' : 'timed', this.sound.track, this.camera);
    } catch (e) {
      if (!this.stopped) this.fail(e instanceof MediaProblem || e instanceof ApiProblem ? e.code : 'service_error');
    }
  }

  private onEvent = (e: ServerEvent) => {
    if (e.type === 'session.waiting') this.set({ phase: 'waiting', queue: e.queue_position ?? null });
    else if (e.type === 'session.admitted') this.admitted();
    else if (e.type === 'session.ended') this.fail(e.reason === 'waiting_timeout' ? 'waiting_timeout' : 'session_limit');
    else if (e.type === 'error') { if (e.error?.fatal ?? e.fatal) this.fail(['quota_exceeded', 'insufficient_credits', 'account_suspended'].includes(e.error?.code) ? 'account_limit' : e.error?.code === 'waiting_timeout' ? 'waiting_timeout' : 'service_error'); }
    else if (e.type.includes('.transcript.') && this.origin) {
      this.record.feed(this.clock(), e as any);
      if (this.avatar && e.type.startsWith('slr.')) { this.signText.set(e.item_id, e.segments?.length ? e.segments.map((s: { text: string }) => s.text).join(' ') : e.text ?? ''); this.sampleNotes(); }
      if (e.type === 'slr.transcript.done') { this.finalText?.(e.text ?? ''); this.finalText = null; }
      this.refresh();
    }
  };

  private admitted() {
    this.origin = performance.now() / 1000;
    this.startedAt = new Date();
    this.timer = window.setInterval(this.tick, 500);
    this.set({ phase: 'ready', queue: null });
    if (this.source === 'sample') void this.playSample();
  }

  private rates: number[] = [];
  /** The middle value of the last five seconds, so one slow second raises no warning. */
  private async measure() {
    const r = await this.connection?.sentRate();
    if (r === null || r === undefined) return;
    this.rates = [...this.rates, r].slice(-10);
    if (this.rates.length === 10) this.set({ sent: [...this.rates].sort((a, b) => a - b)[5] });
  }

  private tick = () => {
    const t = this.clock();
    void this.measure();
    this.record.tick(t);
    this.refresh();
    const left = this.opened ? this.opened.sessionSeconds - t : null;
    this.set({ left });
    if (left !== null && left <= 0) return void this.end('session_limit');
    if (isPractice(this.source)) {
      if (this.view.phase === 'signing' && t - this.sentenceStart > LONGEST_SENTENCE) void this.stopSigning();
      if (this.view.phase === 'ready' && t - this.lastUse > IDLE) void this.end('idle');
    } else if (this.view.phase === 'ready' && t > IDLE) void this.end('idle');
  };

  private refresh() {
    const t = this.clock(), stretches = this.record.record(t);
    this.set({ now: t, stretches, speech: (stretches.at(-1)?.speech ?? '').split(' ').slice(-40).join(' '), about: stretches.map((_, i) => this.notes[i] ?? {}) });
    if (t - this.lastSaved > 5) { this.lastSaved = t; this.save(); }
  }

  // ---- practice, one sentence at a time ----
  startSigning() {
    if (this.view.phase !== 'ready') return;
    this.stopping = false;
    this.sentenceStart = this.clock();
    this.record.open(this.sentenceStart);
    this.notes[this.record.stretches.length - 1] = {};
    this.sentBefore = this.connection!.sentFrames();
    this.connection!.send('slr.start');
    this.set({ phase: 'signing', note: null });
    this.refresh();
  }

  async stopSigning() {
    if (this.view.phase !== 'signing' || this.stopping) return;
    this.stopping = true;
    const text = new Promise<string>((r) => { this.finalText = r; });
    // The last hand shape needs to be in the picture before recognition stops.
    await sleep(0.2);
    this.connection?.send('slr.stop');
    const seconds = this.clock() - this.sentenceStart, before = await this.sentBefore, after = await this.connection?.sentFrames();
    if (!this.is('signing')) return;
    const notes = this.notes[this.record.stretches.length - 1];
    if (typeof before === 'number' && typeof after === 'number') notes.sent = (after - before) / seconds;
    this.set({ phase: 'reading' });
    const read = (await Promise.race([text, sleep(9).then(() => '')])).trim();
    this.finalText = null;
    if (!this.is('reading')) return;
    notes.read = read;
    if (!read) return this.backToReady('nothing_read');
    const terms = this.terms.map((t) => t.term), swaps = new Map(this.terms.filter((t) => t.plainer && this.swaps.has(t.term)).map((t) => [t.term, t.plainer]));
    const line = replaceTerms(read, terms, swaps).slice(0, 400);
    try {
      const mp3 = await this.connection!.speech(line);
      if (!this.is('reading')) return;
      notes.practice = line;
      this.set({ phase: 'speaking' });
      this.refresh();
      await this.sound!.play(mp3);
    } catch { return this.backToReady('voice_failed'); }
    if (!this.is('speaking')) return;
    this.record.close(this.clock());
    this.set({ phase: 'listening' });
    await sleep(SENTENCE_SETTLE + 0.1);
    if (!this.is('listening')) return;
    this.backToReady(null);
    this.save();
  }

  private backToReady(note: string | null) {
    if (note) { this.record.discard(); this.notes.length = this.record.stretches.length; }
    this.lastUse = this.clock();
    this.refresh();
    this.set({ phase: 'ready', note });
  }

  // ---- a talk ----
  startTalk() {
    if (this.view.phase !== 'ready') return;
    this.record.open(this.clock());
    this.connection!.send('slr.start');
    this.set({ phase: 'talking' });
  }
  nextStretch() { if (this.view.phase === 'talking') { this.record.cut(this.clock()); this.refresh(); } }

  /** The sample talk: each sentence is signed, then voiced 0.8 s later, the median delay in this project's test on six public talks. */
  private async playSample() {
    await sleep(1.5);
    this.startTalk();
    this.sentBefore = this.connection!.sentFrames();
    const began = this.clock();
    await sleep(0.5);
    for (const i of SAMPLE_TALK.keys()) {
      if (!this.is('talking')) return;
      this.avatar!.ready(i);
      this.set({ signing: i });
      await this.avatar!.sign();
      await sleep(0.8 - Sound.LEAD);
      if (!this.is('talking')) return;
      this.set({ voicing: i });
      this.sampleNotes();
      try { await this.sound!.play(this.voices[i]); } catch { return this.fail('avatar_missing'); }
      await sleep(0.8);
    }
    const before = await this.sentBefore, after = await this.connection?.sentFrames();
    if (!this.is('talking')) return;
    if (typeof before === 'number' && typeof after === 'number') this.notes[0].sent = (after - before) / (this.clock() - began);
    await sleep(1);
    if (this.is('talking')) void this.end();
  }
  private sampleNotes() {
    const upTo = (n: number, k: 'signed' | 'voiced') => SAMPLE_TALK.slice(0, n + 1).map((l) => l[k]).join(' ');
    this.notes[0] = { ...this.notes[0], asked: upTo(this.view.signing, 'signed'), practice: upTo(this.view.voicing, 'voiced'), read: [...this.signText.values()].filter(Boolean).join(' ') };
  }

  /** Ends the session. A talk keeps listening briefly so the last words reach the record. */
  async end(note: string | null = null) {
    if (this.stopped || this.view.phase === 'finishing') return;
    if (this.view.phase === 'talking') {
      this.set({ phase: 'finishing', note });
      this.connection?.send('slr.stop');
      this.record.close(this.clock());
      await sleep(6);
    }
    this.finish(note, null);
  }

  /** Leaves at once and keeps what was found. */
  leave() { this.finish(null, null); }
  private fail(problem: string) { this.finish(null, problem); }
  private finish(note: string | null, problem: string | null) {
    if (this.stopped) return;
    this.release();
    if (this.origin) { const t = this.clock(); this.record.close(t); this.record.tick(t + SETTLE); this.set({ stretches: this.record.record(t + SETTLE) }); this.save(); }
    this.set({ phase: 'ended', note: note ?? this.view.note, problem });
  }
  release() {
    this.stopped = true;
    clearInterval(this.timer);
    this.connection?.close();
    if (this.camera) { this.camera.onended = null; this.camera.stop(); }
    this.avatar?.stop();
    this.sound?.stop();
  }

  saved(): SavedRecord | null {
    const S = this.view.stretches;
    if (!this.opened || !S.length) return null;
    return {
      id: this.id, startedAt: this.startedAt.toISOString(), source: this.source, stretchSeconds: isPractice(this.source) ? null : this.stretchSeconds, models: this.opened.models, terms: this.terms.map((t) => t.term),
      stretches: S.map((s) => ({ from: s.start, to: s.end ?? this.view.now, settled: s.settled, speech: s.speech, dropped: s.dropped, rows: s.rows, ...this.notes[s.index] })),
    };
  }
  private save() { const r = this.saved(); if (r) this.set({ unsaved: !saveRecord(r) }); }
}
