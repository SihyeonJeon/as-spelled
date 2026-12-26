import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Row, StretchRecord } from '../core/record.ts';
import { sumUpRecord } from '../core/summary.ts';
import { NOTES } from '../copy.ts';
import { CameraCheck, type Framing } from '../media.ts';
import type { Run } from '../run.ts';
import { isPractice, SAMPLE_TALK } from '../store.ts';
import { type About, rowLook, Signed, time, Voice } from './bits.tsx';

export function Live({ run }: { run: Run }) {
  const v = useSyncExternalStore(run.subscribe, run.snapshot);
  const practice = isPractice(run.source), sample = run.source === 'sample';
  const [marks, setMarks] = useState(true);
  const [aloud, setAloud] = useState(sample);
  const [swaps, setSwaps] = useState(run.swaps);
  const main = useRef<HTMLButtonElement>(null);
  const open = v.phase === 'ready' || v.phase === 'signing';
  useEffect(() => { if (v.phase === 'ready') main.current?.focus(); }, [v.phase]);
  const last = v.stretches.at(-1), notes = v.about.at(-1) ?? {};
  const rows = last?.rows ?? run.terms.map((t) => blank(t.term));
  const flip = (t: string) => { const s = new Set(swaps); if (!s.delete(t)) s.add(t); run.swaps = s; setSwaps(s); };

  return (
    <main className={`live ${sample ? 'sample-talk' : ''}`}>
      <section className="stage">
        <Camera run={run} avatar={sample} signing={v.phase === 'signing' || v.phase === 'talking'} />
        {sample && <p className="who">The signer is Sign-Speak’s avatar, a computer figure and not a person. The voice is a computer voice in place of an interpreter.</p>}
        <Level run={run} practice={practice} />
      </section>

      <section className="control">
        <h1>{sample ? 'A sample talk' : practice ? 'Practice, one sentence at a time' : 'Your talk'}</h1>
        <p className="status" role="status">{sample && v.phase === 'ready' ? 'Ready. The talk starts by itself.' : sample && v.phase === 'talking' ? `Sentence ${Math.max(0, v.signing) + 1} of ${SAMPLE_TALK.length}. The talk ends by itself.` : status(v.phase, v.queue, practice, last ? v.now - last.start : 0, run.stretchSeconds)}</p>
        {sample ? null : practice ? (
          <button ref={main} className={`main big ${v.phase === 'signing' ? 'stop' : ''}`} disabled={!open} onClick={() => (v.phase === 'signing' ? run.stopSigning() : run.startSigning())}>
            {v.phase === 'signing' ? 'Done signing' : 'Start signing'}
          </button>
        ) : v.phase === 'talking' ? (
          <button className="second big" onClick={() => run.nextStretch()}>End this stretch now</button>
        ) : (
          <button ref={main} className="main big" disabled={v.phase !== 'ready'} onClick={() => run.startTalk()}>Start the record</button>
        )}
        {v.note && NOTES[v.note] && <p className="note" role="alert">{NOTES[v.note]}</p>}
      </section>

      <section className="board" aria-label="Your terms in this stretch">
        <h2>{practice ? 'This sentence' : last ? `Stretch ${last.index + 1}, from ${time(last.start)}` : 'Your terms'}</h2>
        {marks ? <Terms rows={rows} avatar={sample} about={{ ...notes, sample, read: undefined, settled: !!last?.settled }} />
          : <p>Live results are hidden. The record keeps filling in.</p>}
        {practice && typeof notes.sent === 'number' && notes.sent < 25 && <p className="hint">Your browser sent only {Math.round(notes.sent)} frames a second during this sentence. IRIS 5 lost terms at rates like that in our tests.</p>}
        {practice && last && notes.practice && (
          <dl className="said"><dt>The practice voice said</dt><dd>“{notes.practice}”</dd><dt>Speech recognition wrote</dt><dd>{last.speech ? `“${last.speech}”` : 'Nothing yet'}</dd></dl>
        )}
        {!practice && marks && last && <dl className="said"><dt>Speech recognition is writing</dt><dd>{v.speech ? `“${v.speech}”` : 'No speech recognized yet in this stretch'}</dd></dl>}
        {!practice && marks && v.stretches.length > 1 && <Earlier rows={v.stretches.slice(0, -1)} />}
        <div className="actions">
          {practice || sample
            ? <label className="check"><input type="checkbox" checked={aloud} onChange={(e) => { setAloud(e.target.checked); if (run.sound) run.sound.aloud = e.target.checked; }} /><span>Play the {sample ? 'computer' : 'practice'} voice through my speakers</span></label>
            : <label className="check"><input type="checkbox" checked={!marks} onChange={(e) => setMarks(!e.target.checked)} /><span>Hide live results while I present</span></label>}
        </div>
        <div className="actions">
          <button className="second" disabled={v.phase === 'finishing'} onClick={() => run.end()}>{v.stretches.length ? 'Finish and see the record' : 'Close and go back'}</button>
          {v.left !== null && <span className="hint">{time(v.left)} left in this session</span>}
        </div>
      </section>

      <section className="aside">
      {sample && (
          <dl className="said">
            <dt>The avatar signs</dt><dd>{v.signing < 0 ? 'Not started yet' : `“${SAMPLE_TALK[v.signing].signed}”`}</dd>
            <dt>The computer voice says</dt><dd>{v.voicing < 0 ? 'Not started yet' : `“${SAMPLE_TALK[v.voicing].voiced}”`}</dd>
          </dl>
      )}
      {run.source === 'practice' && <p className="hint">Press the button or the space bar, sign one sentence, then press it again. Use one or two of your terms, for example “Gallaudet started it in 2003.” Spell names and field terms with your fingers. IRIS 5 misses some terms. That is its miss, not yours.</p>}
      {practice && run.terms.some((t) => t.plainer) && (
        <fieldset className="swaps">
          <legend>Words the practice voice should get wrong</legend>
          {run.terms.filter((t) => t.plainer).map((t) => (
            <label key={t.term}><input type="checkbox" checked={swaps.has(t.term)} onChange={() => flip(t.term)} /><span>Say “{t.plainer}” for <strong>{t.term}</strong></span></label>
          ))}
        </fieldset>
      )}
      </section>
    </main>
  );
}

const blank = (term: string): Row => ({ term, state: 'neither', signed: false, signedAs: null, signedInLatest: false, heardAs: null, heardInterimOnly: false, words: null, closest: null });

function status(phase: string, queue: number | null, practice: boolean, into: number, length: number): string {
  switch (phase) {
    case 'opening': return 'Connecting to Sign-Speak. This takes a few seconds.';
    case 'waiting': return `Sign-Speak is holding this session in its waiting room. ${queue ? `You are number ${queue} in line. ` : ''}It starts by itself when a place is free.`;
    case 'ready': return practice ? 'Ready. Nothing is being read yet.' : 'Ready. Check the picture and the sound level, then start when your talk does.';
    case 'signing': return 'Reading the signing.';
    case 'reading': return 'IRIS 5 is finishing the sentence.';
    case 'speaking': return 'The practice voice is speaking.';
    case 'listening': return 'Speech recognition is finishing the last words.';
    case 'talking': return `Recording. This stretch closes in ${time(length - into)}, and the next one starts by itself.`;
    case 'finishing': return 'Finishing. Waiting six seconds for the last words.';
    default: return '';
  }
}

function Terms({ rows, avatar, about }: { rows: Row[]; avatar: boolean; about: About }) {
  return (
    <table className="terms">
      <thead><tr><th scope="col">Term</th><th scope="col">{avatar ? 'In the signing' : 'In your signing'}</th><th scope="col">In the voice</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.term} className={rowLook(r)}><th scope="row">{r.term}</th><td><Signed row={r} about={about} /></td><td><Voice row={r} about={about} /></td></tr>)}</tbody>
    </table>
  );
}

function Earlier({ rows }: { rows: StretchRecord[] }) {
  return (
    <ul className="earlier">
      {[...rows].reverse().slice(0, 4).map((s) => <li key={s.index}><strong>Stretch {s.index + 1}.</strong> {s.settled ? sumUpRecord([s], 'stretch') : 'Waiting for the last words.'}</li>)}
    </ul>
  );
}

function Camera({ run, signing, avatar }: { run: Run; signing: boolean; avatar: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [check, setCheck] = useState<{ fps: number | null; framing: Framing | null; noFace: number }>({ fps: null, framing: null, noFace: 0 });
  const track = run.camera;
  useEffect(() => {
    if (!track || !video.current) return;
    video.current.srcObject = new MediaStream([track]);
    void video.current.play().catch(() => {});
    if (avatar) return;
    const c = new CameraCheck(video.current);
    const id = setInterval(() => { try { const framing = c.framing(); setCheck((k) => ({ fps: c.fps(), framing, noFace: framing?.faces === 0 ? k.noFace + 1 : 0 })); } catch { /* a frame was not ready */ } }, 1000);
    return () => { clearInterval(id); c.stop(); };
  }, [track, avatar]);
  const { fps, framing, noFace } = check;
  const { sent } = useSyncExternalStore(run.subscribe, run.snapshot);
  const slow = fps !== null && fps < 25, lagging = !slow && sent !== null && sent < 25;
  const frame = !framing ? null : framing.faces === 0 ? (noFace >= 5 ? 'The size check finds no face. If you face the camera with your head and both hands in the picture, you can go on.' : null)
    : framing.faces > 1 ? `${framing.faces} people are in the picture. With two people in the picture, IRIS 5 returned no usable text in our test. Ask others to move out of view.`
    : framing.height < SMALL ? 'You are small in the picture. Move closer until your head and waist fill it.'
    : framing.height > LARGE ? 'You are very close. Move back until both hands stay in the picture.' : 'Good size in the picture.';
  const badFrame = !!frame && !!framing?.faces && !frame.startsWith('Good');
  return (
    <>
      <div className={`camera ${signing ? 'on' : ''} ${avatar ? 'avatar' : ''}`}><video ref={video} muted playsInline aria-label={avatar ? 'Sign-Speak’s signing avatar' : 'Your camera'} />{!track && <p>{avatar ? 'Loading the avatar.' : 'Waiting for the camera. Your browser may ask you to allow it.'}</p>}</div>
      {track && (
        <ul className="checks">
          {lagging && <li className="bad">Your browser is sending only {Math.round(sent)} frames a second. IRIS 5 lost terms at rates like that in our tests. Close other apps and tabs, or move closer to your Wi-Fi.</li>}
          {!avatar && <li className={slow ? 'bad' : ''}>{fps === null ? 'Measuring the camera’s speed' : slow ? `The camera gives ${Math.round(fps)} frames a second. At 15 the text broke in our test; at 30 it held. Add light and close other apps that use video.` : `The camera gives ${Math.round(fps)} frames a second.`}</li>}
          {frame && <li className={badFrame ? 'bad' : ''}>{frame}</li>}
        </ul>
      )}
    </>
  );
}
/** Face height as a share of picture height. In the talk recordings IRIS 5 could read it was 0.22 to 0.38. */
const SMALL = 0.18, LARGE = 0.5;

function Level({ run, practice }: { run: Run; practice: boolean }) {
  const [level, setLevel] = useState(0);
  const quiet = useRef(0);
  useEffect(() => { const id = setInterval(() => { const l = run.sound?.level() ?? 0; quiet.current = l > 0.02 ? 0 : quiet.current + 0.1; setLevel(l); }, 100); return () => clearInterval(id); }, [run]);
  if (!run.sound) return null;
  return (
    <div className="level">
      <span>{practice ? 'Practice voice, sound level' : run.source === 'sample' ? 'Computer voice, sound level' : run.source === 'tab' ? 'Sound of the shared tab' : 'Sound at the microphone'}</span>
      <meter min={0} max={1} value={level} aria-label="Sound level" />
      {!practice && run.source !== 'sample' && quiet.current > 8 && <span className="bad">No sound for {Math.floor(quiet.current)} seconds</span>}
    </div>
  );
}
