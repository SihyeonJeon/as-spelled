import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Row } from '../core/record.ts';
import { NOTES } from '../copy.ts';
import { CameraCheck, type Framing } from '../media.ts';
import type { Run } from '../run.ts';
import { AVATAR_LINES, isPractice } from '../store.ts';
import { Misread, Signed, time, Voice } from './bits.tsx';

export function Live({ run }: { run: Run }) {
  const v = useSyncExternalStore(run.subscribe, run.snapshot);
  const practice = isPractice(run.source), avatar = run.source === 'avatar';
  const [marks, setMarks] = useState(true);
  const [aloud, setAloud] = useState(false);
  const [swaps, setSwaps] = useState(run.swaps);
  const main = useRef<HTMLButtonElement>(null);
  const open = v.phase === 'ready' || v.phase === 'signing';
  useEffect(() => { if (v.phase === 'ready') main.current?.focus(); }, [v.phase]);
  const last = v.stretches.at(-1);
  const flip = (t: string) => { const s = new Set(swaps); if (!s.delete(t)) s.add(t); run.swaps = s; setSwaps(s); };

  return (
    <main className="live">
      <section className="stage">
        <Camera run={run} avatar={avatar} signing={v.phase === 'signing' || v.phase === 'talking'} />
        <Level run={run} practice={practice} />
      </section>

      <section className="control">
        <h1>{avatar ? 'The avatar signs, one sentence at a time' : practice ? 'Practice, one sentence at a time' : 'Your talk'}</h1>
        <p className="status" role="status">{status(v.phase, v.queue, practice, last ? v.now - last.start : 0, run.stretchSeconds)}</p>
        {practice ? (
          <button ref={main} className={`main big ${v.phase === 'signing' ? 'stop' : ''}`} disabled={!open || (avatar && v.phase === 'signing')} onClick={() => (v.phase === 'signing' ? run.stopSigning() : run.startSigning())}>
            {avatar ? 'Let the avatar sign' : v.phase === 'signing' ? 'Done signing' : 'Start signing'}
          </button>
        ) : v.phase === 'talking' ? (
          <button className="second big" onClick={() => run.nextStretch()}>End this stretch now</button>
        ) : (
          <button ref={main} className="main big" disabled={v.phase !== 'ready'} onClick={() => run.startTalk()}>Start the record</button>
        )}
        {avatar && <p className="hint">The avatar was asked to sign: “{AVATAR_LINES[run.line].text}” It is a computer figure made by Sign-Speak, not a person, and IRIS 5 may read it differently each time.</p>}
        {run.source === 'practice' && <p className="hint">Press the button or the space bar, sign one sentence, then press it again. Use one or two of your terms, for example “Gallaudet started it in 2003.” Spell names and field terms with your fingers. IRIS 5 misses some terms, and the results show which ones it found.</p>}
        {v.note && NOTES[v.note] && <p className="note" role="alert">{NOTES[v.note]}</p>}
      </section>

      <section className="board" aria-label="Your terms in this stretch">
        <h2>{practice ? 'This sentence' : last ? `Stretch ${last.index + 1}, from ${time(last.start)}` : 'Your terms'}</h2>
        {marks ? <Terms rows={last?.rows ?? run.terms.map((t) => blank(t.term))} started={!!last} avatar={avatar} said={last && v.practice[last.index]} />
          : <p>Live results are hidden. The record keeps filling in.</p>}
        {practice && last && v.practice[last.index] && (
          <dl className="said"><dt>The practice voice said</dt><dd>“{v.practice[last.index]}”</dd><dt>Speech recognition wrote</dt><dd>{last.speech ? `“${last.speech}”` : 'Nothing yet'}</dd></dl>
        )}
        {!practice && marks && last && <dl className="said"><dt>Speech recognition is writing</dt><dd>{v.speech ? `“${v.speech}”` : 'No speech recognized yet in this stretch'}</dd></dl>}
        {!practice && marks && v.stretches.length > 1 && <Earlier rows={v.stretches.slice(0, -1)} />}
        <div className="actions">
          {practice
            ? <label className="check"><input type="checkbox" checked={aloud} onChange={(e) => { setAloud(e.target.checked); if (run.sound) run.sound.aloud = e.target.checked; }} /><span>Play the practice voice through my speakers</span></label>
            : <label className="check"><input type="checkbox" checked={!marks} onChange={(e) => setMarks(!e.target.checked)} /><span>Hide live results while I present</span></label>}
        </div>
        <div className="actions">
          <button className="second" disabled={v.phase === 'finishing'} onClick={() => run.end()}>{v.stretches.length ? 'Finish and see the record' : 'Close and go back'}</button>
          {v.left !== null && <span className="hint">{time(v.left)} left in this session</span>}
        </div>
      </section>

      {practice && run.terms.some((t) => t.plainer) && (
        <fieldset className="swaps">
          <legend>Words the practice voice should get wrong</legend>
          {run.terms.filter((t) => t.plainer).map((t) => (
            <label key={t.term}><input type="checkbox" checked={swaps.has(t.term)} onChange={() => flip(t.term)} /><span>Say “{t.plainer}” for <strong>{t.term}</strong></span></label>
          ))}
        </fieldset>
      )}
    </main>
  );
}

const blank = (term: string): Row => ({ term, state: 'neither', signed: false, signedAs: null, signedInLatest: false, heardAs: null, heardInterimOnly: false, words: null, closest: null });

function status(phase: string, queue: number | null, practice: boolean, into: number, length: number): string {
  switch (phase) {
    case 'opening': return 'Connecting to Sign-Speak. This takes about five seconds.';
    case 'waiting': return `Two sessions can run at the same time and both are in use. ${queue ? `You are number ${queue} in line.` : 'You are in line.'} This page starts by itself when a place is free.`;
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

function Terms({ rows, started, avatar, said }: { rows: Row[]; started: boolean; avatar: boolean; said?: string }) {
  return (
    <table className="terms">
      <thead><tr><th scope="col">Term</th><th scope="col">{avatar ? 'In the signing' : 'In your signing'}</th><th scope="col">In the voice</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.term} className={r.state}>
            <th scope="row">{r.term}</th>
            {started ? <><td><Signed row={r} /></td><td><Voice row={r} /><Misread row={r} said={said} />{r.closest && <span className="words">Closest spelling heard: “{r.closest}”</span>}</td></> : <><td /><td /></>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Earlier({ rows }: { rows: { index: number; settled: boolean; rows: Row[] }[] }) {
  return (
    <ul className="earlier">
      {[...rows].reverse().slice(0, 4).map((s) => {
        const missing = s.rows.filter((r) => r.state === 'not-heard').map((r) => r.term);
        return <li key={s.index}><strong>Stretch {s.index + 1}:</strong> {!s.settled ? 'waiting for the last words' : missing.length ? `signed and not heard: ${missing.join(', ')}` : s.rows.some((r) => r.signed) ? 'every term found in your signing was heard' : 'no term was found in your signing'}</li>;
      })}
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
    : framing.faces > 1 ? `${framing.faces} people are in the picture. Only one signer can be read; ask others to move out of view.`
    : framing.height < SMALL ? 'You are small in the picture. Move closer until your head and waist fill it.'
    : framing.height > LARGE ? 'You are very close. Move back until both hands stay in the picture.' : 'Good size in the picture.';
  const badFrame = !!frame && !!framing?.faces && !frame.startsWith('Good');
  return (
    <>
      <div className={`camera ${signing ? 'on' : ''} ${avatar ? 'avatar' : ''}`}><video ref={video} muted playsInline aria-label={avatar ? 'Sign-Speak’s signing avatar' : 'Your camera'} />{!track && <p>{avatar ? 'Loading the avatar.' : 'Waiting for the camera. Your browser may ask you to allow it.'}</p>}</div>
      {track && (
        <ul className="checks">
          {lagging && <li className="bad">Only {Math.round(sent)} frames a second reach Sign-Speak, and IRIS 5 misses more signs that way. Close other apps and tabs, or move closer to your Wi-Fi.</li>}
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
      <span>{practice ? 'Practice voice, sound level' : run.source === 'tab' ? 'Sound of the shared tab' : 'Sound at the microphone'}</span>
      <meter min={0} max={1} value={level} aria-label="Sound level" />
      {!practice && quiet.current > 8 && <span className="bad">No sound for {Math.floor(quiet.current)} seconds</span>}
    </div>
  );
}
