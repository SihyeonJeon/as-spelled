import { useState } from 'react';
import { PROBLEMS, NOTES } from '../copy.ts';
import { NAME } from '../name.ts';
import { isPractice, type SavedRecord, type SavedStretch } from '../store.ts';
import type { Row } from '../core/record.ts';
import { Misread, Problem, Signed, signText, time, Voice, voiceText } from './bits.tsx';

const SOURCES = { practice: 'the practice voice', avatar: 'the practice voice', tab: 'the sound of a shared tab', microphone: 'a microphone' };
const missing = (r: Row) => r.state === 'not-heard' || r.state === 'no-speech';
const ORDER = ['not-heard', 'no-speech', 'waiting', 'heard-near', 'heard', 'voice-only'];

export function RecordPage({ record, problem, note, example, onBack, onDelete }: { record: SavedRecord | null; problem?: string | null; note?: string | null; example?: string; onBack: () => void; onDelete?: () => void }) {
  const [sure, setSure] = useState(false);
  const p = problem ? PROBLEMS[problem] ?? PROBLEMS.service_error : null;
  if (!record) return <main className="record">{p && <Problem {...p} />}{note && NOTES[note] && <p className="note">{NOTES[note]}</p>}{!p && !note && <h1>Nothing was recorded</h1>}<div className="actions"><button className="main" autoFocus onClick={onBack}>Back to the start</button></div></main>;

  const marked = record.stretches.flatMap((s) => s.rows.filter((r) => r.state === 'not-heard').map((r) => r.term));
  const found = record.stretches.flatMap((s) => s.rows.filter((r) => r.signed)).length;
  const practice = isPractice(record.source), avatar = record.source === 'avatar';
  const date = new Date(record.startedAt).toLocaleString('en', { dateStyle: 'long', timeStyle: 'short' });
  return (
    <main className="record">
      {p && <Problem {...p} />}
      {note && NOTES[note] && <p className="note">{NOTES[note]}</p>}
      <h1>{example ? 'Example record' : `Record of ${date}`}</h1>
      {avatar && <p>The signer in this record is Sign-Speak’s avatar, a computer figure and not a person. The voice is the practice voice.</p>}
      {example && <p>{example}</p>}
      <p className="lead">{!found ? 'None of your terms were found in the signing.' : marked.length ? `Signed and not heard: ${[...new Set(marked)].join(', ')}.` : 'Every term found in the signing was heard in the voice.'}</p>

      {record.stretches.map((s, i) => <Stretch key={i} s={s} n={i + 1} practice={practice} avatar={avatar} />)}

      <section className="how">
        <h2>How to read this record</h2>
        <ul>
          <li>“In {avatar ? 'the' : 'your'} signing” is what {record.models.signing} returned. “In the voice” is what {record.models.speech} wrote from {SOURCES[record.source]}. Both make mistakes, so read the words heard before you decide what was said.</li>
          <li>“Not heard” means speech recognition did not write the term in that stretch. On clear recordings of people reading aloud it wrote 59 to 61 of 68 terms correctly, so a term the interpreter did say can show up here.</li>
          <li>“Not found” means IRIS 5 did not return the term. It may still have been signed. In recorded talks it returned 67 of 92 terms, and 14 of 22 names of people.</li>
          {!practice && <li>A stretch gives one answer for each term. If a term was voiced once and replaced later in the same stretch, the record says “Heard”.</li>}
          <li>Terms of five letters or more also match close spellings, and the spelling found is shown. Shorter terms and numbers must match exactly.</li>
        </ul>
      </section>

      <div className="actions">
        <button className="main" onClick={onBack}>{example ? 'Try it yourself' : 'Back to the start'}</button>
        <button className="second" onClick={() => save(record, 'csv')}>Save as a spreadsheet</button>
        <button className="second" onClick={() => save(record, 'json')}>Save all details</button>
        {onDelete && (sure ? <button className="second danger" onClick={onDelete}>Yes, delete this record</button> : <button className="quiet" onClick={() => setSure(true)}>Delete</button>)}
      </div>
      {!example && <p className="hint">This record is kept in this browser only. Clearing the browser’s data for this site removes it.</p>}
    </main>
  );
}

function Stretch({ s, n, practice, avatar }: { s: SavedStretch; n: number; practice: boolean; avatar: boolean }) {
  const rows = s.rows.filter((r) => r.state !== 'neither').sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const none = s.rows.filter((r) => r.state === 'neither').map((r) => r.term);
  return (
    <section className="stretch">
      <h2>{practice ? `Sentence ${n}` : `Stretch ${n}, ${time(s.from)} to ${time(s.to)}`}</h2>
      {rows.length > 0 && (
        <table className="terms">
          <thead><tr><th scope="col">Term</th><th scope="col">{avatar ? 'In the signing' : 'In your signing'}</th><th scope="col">In the voice</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.term} className={r.state}>
              <th scope="row">{r.term}</th>
              <td><Signed row={r} /></td>
              <td><Voice row={r} />
                <Misread row={r} said={s.practice} />
                {r.heardInterimOnly && <span className="words">Seen while speech was being written, and missing from the finished text.</span>}
                {r.closest && <span className="words">Closest spelling heard: “{r.closest}”</span>}
                {missing(r) && r.words && <span className="words">Words heard around then: “{r.words}”</span>}
                {r.state === 'not-heard' && !r.words && <span className="words">No words were heard around then.</span>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {none.length > 0 && <p className="hint">Not found in the signing or the voice: {none.join(', ')}.</p>}
      <details open={practice}>
        <summary>All words heard in this {practice ? 'sentence' : 'stretch'}</summary>
        {s.practice && <p>The practice voice said: “{s.practice}”</p>}
        <p>{s.speech ? `Speech recognition wrote: “${s.speech}”` : 'Speech recognition wrote nothing.'}</p>
        {s.dropped.map((d, i) => <p key={i}>Seen while speech was being written, and missing from the finished text: “{d}”</p>)}
      </details>
    </section>
  );
}

/** Quotes every field, and stops spreadsheet programs from running text that begins like a formula. */
const cell = (v: unknown) => `"${String(v ?? '').replace(/^([=+\-@\t])/, "'$1").replaceAll('"', '""')}"`;
function save(r: SavedRecord, kind: 'csv' | 'json') {
  const head = ['Date', 'Stretch', 'From', 'To', 'Term', 'In the signing', 'In the voice', 'Words heard around then', 'Closest spelling heard', 'All words heard in the stretch', 'Signing read by', 'Speech read by'];
  const lines = r.stretches.flatMap((s, i) => s.rows.map((w) => [r.startedAt, i + 1, time(s.from), time(s.to), w.term, signText(w), voiceText(w) + (w.heardInterimOnly ? ' (missing from the finished text)' : ''), w.words, w.closest, s.speech, r.models.signing, r.models.speech]));
  const text = kind === 'json' ? JSON.stringify({ app: NAME, ...r }, null, 2) : '\ufeff' + [head, ...lines].map((l) => l.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: kind === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }));
  a.download = `term-record-${r.startedAt.slice(0, 16).replaceAll(':', '-')}.${kind}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
