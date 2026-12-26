import { useEffect, useState } from 'react';
import { PROBLEMS } from '../copy.ts';
import { canShareTab } from '../media.ts';
import { NAME } from '../name.ts';
import { DEFAULT_GLOSSARY, isPractice, type SavedRecord, type Source, type Term } from '../store.ts';
import { Problem, Voice } from './bits.tsx';
import type { Row } from '../core/record.ts';

const row = (x: Partial<Row>): Row => ({ term: '', state: 'heard', signed: true, signedAs: null, signedInLatest: true, heardAs: null, heardInterimOnly: false, words: null, closest: null, ...x });
const SAMPLE = [row({ term: 'Kubernetes', state: 'not-heard', words: 'My team uses the software. We started in 2014, and it works well.' }), row({ term: '2014' })];

export function Setup({ glossary, onGlossary, records, onStart, onRecord, onExample }: {
  glossary: Term[]; onGlossary: (g: Term[]) => void; records: SavedRecord[];
  onStart: (s: Source, stretch: number) => void; onRecord: (r: SavedRecord) => void; onExample: () => void;
}) {
  const [source, setSource] = useState<Source>('practice');
  const [stretch, setStretch] = useState(90);
  const [status, setStatus] = useState<{ blocked: string | null; sessionSeconds: number } | null>(null);
  useEffect(() => { fetch('/api/limits').then((r) => (r.ok ? r.json() : null)).then(setStatus, () => {}); }, []);
  const named = glossary.filter((g) => g.term.trim());
  const edit = (i: number, v: Partial<Term>) => onGlossary(glossary.map((g, k) => (k === i ? { ...g, ...v } : g)));

  return (
    <main className="setup">
      <header>
        <h1>{NAME}</h1>
        <p className="lead">You sign. An interpreter speaks for you. See which of your exact words were heard.</p>
        <p>List your names, field terms and numbers. While you present in ASL, IRIS 5 looks for them in your signing and speech recognition looks for them in the interpreter’s voice. You get a record of the terms that were signed and not heard.</p>
        <table className="sample">
          <caption>What a record looks like</caption>
          <thead><tr><th scope="col">You signed</th><th scope="col">In the voice</th></tr></thead>
          <tbody>{SAMPLE.map((r) => <tr key={r.term} className={r.state}><th scope="row">{r.term}</th><td><Voice row={r} />{r.words && <span className="words">Words heard: “{r.words}”</span>}</td></tr>)}</tbody>
        </table>
        <div className="actions"><button type="button" className="second" onClick={onExample}>Open an example record</button></div>
      </header>

      <form onSubmit={(e) => { e.preventDefault(); if (named.length || source === 'avatar') onStart(source, stretch); }}>
        <fieldset>
          <legend>1. Your terms</legend>
          <div className="glossary">
            <div className="names" aria-hidden="true"><span>Term, as you spell it</span><span>Plainer word, for practice</span></div>
            {glossary.map((g, i) => (
              <div className="term" key={i}>
                <input aria-label={`Term ${i + 1}`} value={g.term} maxLength={60} autoComplete="off" spellCheck={false} onChange={(e) => edit(i, { term: e.target.value })} />
                <input aria-label={`Plainer word for ${g.term || `term ${i + 1}`}`} value={g.plainer} maxLength={60} autoComplete="off" onChange={(e) => edit(i, { plainer: e.target.value })} />
                <button type="button" className="quiet" aria-label={`Remove ${g.term || `term ${i + 1}`}`} onClick={() => onGlossary(glossary.filter((_, k) => k !== i))}>Remove</button>
              </div>
            ))}
          </div>
          <p className="hint">IRIS 5 doesn’t read every term, and the sample terms may be missed too. In recorded talks it returned 67 of 92.</p>
          <div className="actions">
            <button type="button" className="second" disabled={glossary.length >= 30} onClick={() => onGlossary([...glossary, { term: '', plainer: '' }])}>Add a term</button>
            {JSON.stringify(glossary) !== JSON.stringify(DEFAULT_GLOSSARY) && <button type="button" className="quiet" onClick={() => onGlossary(DEFAULT_GLOSSARY)}>Use the sample terms</button>}
          </div>
        </fieldset>

        <fieldset>
          <legend>2. How you want to use it</legend>
          <Choice value="practice" now={source} set={setSource} title="Practice alone, with my camera" hint="No speaking or hearing needed. A computer voice made by this app says what IRIS 5 read from your signing, and swaps the terms you pick for plainer words." />
          <Choice value="avatar" now={source} set={setSource} title="See it work without a camera" hint="Sign-Speak’s avatar, a computer figure, signs two sentences in place of you. Everything else is the same as in practice. It uses its own four terms." />
          <Choice value="tab" now={source} set={setSource} disabled={!canShareTab()} title="Present with an interpreter in a video call" hint={canShareTab() ? 'Uses the sound of the browser tab your call is in. This is the cleanest source. Works in Chrome and Edge on a computer.' : 'Needs Chrome or Edge on a computer; this browser can’t share a tab’s sound.'} />
          <Choice value="microphone" now={source} set={setSource} title="Present with a voice in the room" hint="An interpreter, or you. Put the microphone close to the person speaking: with echo and other people talking, speech recognition found 36 of 68 terms in our test, against 61 of 68 in clean sound." />
          {!isPractice(source) && (
            <label className="length">Length of each stretch in the record
              <select value={stretch} onChange={(e) => setStretch(Number(e.target.value))}><option value={60}>1 minute</option><option value={90}>1.5 minutes</option><option value={120}>2 minutes</option></select>
            </label>
          )}
          {!isPractice(source) && <p className="hint">Speech recognition doesn’t tell speakers apart. Anyone else heard in this source counts as the voice, and when two people talk at once only one of them is written down.</p>}
        </fieldset>

        {status?.blocked && PROBLEMS[status.blocked] && <Problem {...PROBLEMS[status.blocked]} />}
        <div className="actions">
          <button type="submit" className="main" disabled={(!named.length && source !== 'avatar') || !!status?.blocked}>Continue</button>
        </div>
        {!named.length && source !== 'avatar' && <p className="hint">Add at least one term to continue.</p>}
        {status && <p className="hint">Free to use. One session lasts up to {Math.round(status.sessionSeconds / 60)} minutes.</p>}
      </form>

      {records.length > 0 && (
        <section className="saved">
          <h2>Your records, kept in this browser</h2>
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
