import { useEffect, useRef, useState } from 'react';
import { foundIn, PROBLEMS } from '../copy.ts';
import { canShareTab } from '../media.ts';
import { NAME } from '../name.ts';
import { DEFAULT_GLOSSARY, isPractice, KEEP, type SavedRecord, type Source, type Term } from '../store.ts';
import { Asl, Problem, rowLook, Signed, Voice } from './bits.tsx';
import type { Row } from '../core/record.ts';

const row = (x: Partial<Row>): Row => ({ term: '', state: 'heard', signed: true, signedAs: null, signedInLatest: true, heardAs: null, heardInterimOnly: false, words: null, closest: null, ...x });
const SAMPLE = [row({ term: 'Kubernetes', state: 'not-heard', words: 'My team uses the software every day, and it works well.' }), row({ term: 'chemistry' })];
const MOST = 30;

export function Setup({ glossary, onGlossary, records, onStart, onRecord, onExample, onSample }: {
  glossary: Term[]; onGlossary: (g: Term[]) => void; records: SavedRecord[];
  onStart: (s: Source, stretch: number) => void; onRecord: (r: SavedRecord) => void; onExample: () => void; onSample: () => void;
}) {
  const [source, setSource] = useState<Source>('practice');
  const [stretch, setStretch] = useState(90);
  const [status, setStatus] = useState<{ blocked: string | null; sessionSeconds: number } | null>(null);
  useEffect(() => { fetch('/api/limits').then((r) => (r.ok ? r.json() : null)).then(setStatus, () => {}); }, []);
  const named = glossary.filter((g) => g.term.trim()), practice = isPractice(source);
  // A plainer word that came with a sample term goes when that term is changed, so it never ends up beside someone else's word.
  const edit = (i: number, v: Partial<Term>) => onGlossary(glossary.map((g, k) => {
    if (k !== i) return g;
    const sample = v.term !== undefined && DEFAULT_GLOSSARY.some((d) => d.term === g.term && d.plainer === g.plainer);
    return { ...g, ...(sample ? { plainer: '' } : {}), ...v };
  }));

  // After adding or removing a row, the keyboard goes on from the row next to it.
  const table = useRef<HTMLDivElement>(null), adder = useRef<HTMLButtonElement>(null), go = useRef<number | null>(null);
  useEffect(() => {
    if (go.current === null) return;
    const inputs = table.current?.querySelectorAll<HTMLInputElement>('input.name');
    (inputs?.[Math.min(go.current, inputs.length - 1)] ?? adder.current)?.focus();
    go.current = null;
  }, [glossary.length]);
  const add = () => { go.current = glossary.length; onGlossary([...glossary, { term: '', plainer: '' }]); };
  const remove = (i: number) => { go.current = i; onGlossary(glossary.filter((_, k) => k !== i)); };

  const start = (
    <div className="actions">
      <button type="submit" className="main" disabled={!named.length || !!status?.blocked}>Continue</button>
    </div>
  );

  return (
    <main className="setup">
      <header>
        <h1>{NAME}</h1>
        <p className="lead">You sign. An interpreter speaks for you. See which of your exact words were heard.</p>
        <div className="actions">
          <button type="button" className="main" disabled={!!status?.blocked} onClick={onSample}>See it work without a camera</button>
          <button type="button" className="second" onClick={onExample}>Open the example record</button>
        </div>
        <p className="hint">{status?.blocked ? 'New sessions can’t start right now. The example record still opens.' : 'Sign-Speak’s avatar, a computer figure, signs a sample talk of under a minute. A computer voice stands in for the interpreter and says “the software” for Kubernetes.'}</p>
        <p>List your names, field terms and numbers. While you present in ASL, IRIS 5 looks for them in your signing and speech recognition looks for them in the interpreter’s voice. The record lists the terms found in your signing that speech recognition did not find in the voice.</p>
        <p>Deaf professionals have described learning from automatic captions that interpreters had replaced terms they spelled, such as “funding” said for “subvention”.</p>
        <Asl clip="about" />
        <table className="sample">
          <caption>An example, signed by Sign-Speak’s avatar</caption>
          <thead><tr><th scope="col">Term</th><th scope="col">In the signing</th><th scope="col">In the voice</th></tr></thead>
          <tbody>{SAMPLE.map((r) => <tr key={r.term} className={rowLook(r)}><th scope="row">{r.term}</th><td><Signed row={r} about={{ settled: true }} /></td><td><Voice row={r} about={{ settled: true }} />{r.words && <span className="words">Words heard: “{r.words}”</span>}</td></tr>)}</tbody>
        </table>
      </header>

      <form onSubmit={(e) => { e.preventDefault(); if (named.length) onStart(source, stretch); }}>
        <fieldset className="choices">
          <legend>1. How you want to use it</legend>
          <Choice value="practice" now={source} set={setSource} title="Practice alone, with my camera" hint="No speaking or hearing needed. A computer voice says what IRIS 5 read from your signing, and swaps the terms you pick for plainer words." />
          <Choice value="tab" now={source} set={setSource} disabled={!canShareTab()} title="Present with an interpreter in a video call" hint={canShareTab() ? 'Uses the sound of the browser tab your call is in. Tested in Chrome 159 on Linux.' : 'This browser doesn’t let the page ask for a tab’s sound.'} />
          <Choice value="microphone" now={source} set={setSource} title="Present with a voice in the room" hint="An interpreter, or you, near the microphone." />
        </fieldset>
        {status?.blocked && PROBLEMS[status.blocked] && <Problem {...PROBLEMS[status.blocked]} />}
        {start}
        <p className="hint">{named.length ? `Looks for: ${named.map((g) => g.term.trim()).join(', ')}. Change them below.` : 'Add at least one term below to continue.'}{status && ` Free to use. One session lasts up to ${Math.round(status.sessionSeconds / 60)} minutes.`}</p>
        {!practice && (
          <div className="talk">
            <label className="length">Length of each stretch
              <select value={stretch} onChange={(e) => setStretch(Number(e.target.value))}><option value={60}>1 minute</option><option value={90}>1.5 minutes</option><option value={120}>2 minutes</option></select>
            </label>
            <p className="hint">The record is cut into parts of the talk, called stretches, so you can see where a term was lost.</p>
            <p className="hint">Speech recognition doesn’t tell speakers apart. Anyone else heard in this source counts as the voice, and when two people talk at once only one of them is written down.</p>
            {source === 'microphone' && <p className="hint">Put the microphone close to the person speaking. With echo and other people talking, speech recognition found 36 of 68 terms in our test, against 61 of 68 in clean sound.</p>}
          </div>
        )}

          <fieldset>
            <legend>2. Your terms</legend>
            <p className="hint">{practice ? 'The practice voice can say the plainer word in place of your term, so you can see what a lost term looks like.' : 'The other word is optional: a plainer word an interpreter might say. The record counts both in the voice.'}</p>
            <div className="glossary" ref={table}>
              <div className="names" aria-hidden="true"><span>Term, as you spell it</span><span>{practice ? 'Plainer word' : 'Other word (optional)'}</span></div>
              {glossary.map((g, i) => (
                <div className="term" key={i}>
                  <input className="name" aria-label={`Term ${i + 1}`} value={g.term} maxLength={60} autoComplete="off" spellCheck={false} onChange={(e) => edit(i, { term: e.target.value })} />
                  <input aria-label={`Plainer word for ${g.term || `term ${i + 1}`}`} value={g.plainer} maxLength={60} autoComplete="off" onChange={(e) => edit(i, { plainer: e.target.value })} />
                  <button type="button" className="quiet" aria-label={`Remove ${g.term || `term ${i + 1}`}`} onClick={() => remove(i)}>Remove</button>
                </div>
              ))}
            </div>
            <div className="actions">
              <button type="button" className="second" ref={adder} disabled={glossary.length >= MOST} onClick={add}>Add a term</button>
              {JSON.stringify(glossary) !== JSON.stringify(DEFAULT_GLOSSARY) && <button type="button" className="quiet" onClick={() => onGlossary(DEFAULT_GLOSSARY)}>Use the sample terms</button>}
            </div>
            {glossary.length >= MOST && <p className="hint" role="status">{MOST} terms is the most one session takes. Remove one to add another.</p>}
            <p className="hint">IRIS 5 doesn’t return every term, and the sample terms may be missed too. {foundIn(practice ? 'iris.5.gaze' : 'iris.5.glance')}</p>
          </fieldset>
      </form>

      {records.length > 0 && (
        <section className="saved">
          <h2>Your records, kept in this browser</h2>
          <p className="hint">The latest {KEEP} are kept. Saving one more removes the oldest, so save a copy of any you need.</p>
          <ul>{records.map((r) => <li key={r.id}><button type="button" className="second" onClick={() => onRecord(r)}>{new Date(r.startedAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}, {r.stretches.length} {isPractice(r.source) ? (r.stretches.length === 1 ? 'practice sentence' : 'practice sentences') : r.stretches.length === 1 ? 'stretch' : 'stretches'}</button></li>)}</ul>
        </section>
      )}
    </main>
  );
}

function Choice({ value, now, set, title, hint, disabled }: { value: Source; now: Source; set: (s: Source) => void; title: string; hint: string; disabled?: boolean }) {
  return (
    <label className={`choice ${now === value ? 'on' : ''}`}>
      <input type="radio" name="source" value={value} checked={now === value} disabled={disabled} onChange={() => set(value)} />
      <span><strong>{title}</strong><span className="hint">{hint}</span></span>
    </label>
  );
}
