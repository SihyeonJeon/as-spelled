import { useState } from 'react';
import { foundIn, PROBLEMS, NOTES } from '../copy.ts';
import { NAME } from '../name.ts';
import { isAvatar, isPractice, type SavedRecord, type SavedStretch, type Source } from '../store.ts';
import { sumUpRecord } from '../core/summary.ts';
import { type About, Asl, Problem, rowLook, rowsOf, Signed, signMark, time, Voice, voiceMark } from './bits.tsx';

const SOURCES = { practice: 'the practice voice', avatar: 'the practice voice', sample: 'the computer voice', tab: 'the sound of a shared tab', microphone: 'a microphone' };
const ORDER = ['not-heard', 'plainer', 'no-speech', 'waiting', 'heard-near', 'heard', 'voice-only', 'neither'];
const NO_CAMERA = ['no_media', 'camera_denied', 'camera_busy', 'camera_missing', 'camera_lost'];
const aboutOf = (s: SavedStretch, source: Source): About => ({ settled: true, sample: source === 'sample', practice: s.practice, asked: s.asked, read: s.read });

export function RecordPage({ record, problem, note, example, unsaved, onSample, onBack, onDelete }: { record: SavedRecord | null; problem?: string | null; note?: string | null; example?: string; unsaved?: boolean; onSample?: () => void; onBack: () => void; onDelete?: () => void }) {
  const [sure, setSure] = useState(false);
  const p = problem ? PROBLEMS[problem] ?? PROBLEMS.service_error : null;
  const trouble = p && <Problem {...p}>{onSample && NO_CAMERA.includes(problem!) && <div className="actions"><button className="second" onClick={onSample}>See it work without a camera</button></div>}</Problem>;
  if (!record) return <main className="record">{trouble}{note && NOTES[note] && <p className="note">{NOTES[note]}</p>}{!p && !note && <h1>Nothing was recorded</h1>}<div className="actions"><button className="main" autoFocus onClick={onBack}>Back to the start</button></div></main>;

  const practice = isPractice(record.source), avatar = isAvatar(record.source);
  const date = new Date(record.startedAt).toLocaleString('en', { dateStyle: 'long', timeStyle: 'short' });
  const copies = <><button className="second" onClick={() => save(record, 'csv')}>Save as a spreadsheet</button><button className="second" onClick={() => save(record, 'json')}>Save all details</button></>;
  return (
    <main className="record">
      {trouble}
      {unsaved && <Problem title="This record was not saved" text="This browser refused to store it. Save a copy now; the record is gone once you leave this page."><div className="actions">{copies}</div></Problem>}
      {note && NOTES[note] && <p className="note">{NOTES[note]}</p>}
      <h1>{example ? 'Example record' : `Record of ${date}`}</h1>
      {avatar && <p>The signer in this record is Sign-Speak’s avatar, a computer figure and not a person. {record.source === 'sample' ? 'The voice is a computer voice in place of an interpreter.' : 'The voice is the practice voice.'}</p>}
      {example && <p>{example}</p>}
      <p className="lead">{sumUpRecord(record.stretches, practice ? 'sentence' : 'stretch')}</p>
      {record.stretchSeconds && <p className="hint">A stretch is one part of the talk, up to {record.stretchSeconds} seconds long, so you can see where a term was lost.</p>}

      {record.stretches.map((s, i) => <Stretch key={i} s={s} n={i + 1} source={record.source} />)}

      <section className="how">
        <h2>How to read this record</h2>
        <Asl clip="record" />
        <ul>
          <li>“In {avatar ? 'the' : 'your'} signing” is what {record.models.signing} returned. “In the voice” is what {record.models.speech} wrote from {SOURCES[record.source]}. Both make mistakes, so read the words heard before you decide what was said.</li>
          <li>“Not heard” means speech recognition did not write the term in that {practice ? 'sentence' : 'stretch'}. On clear recordings of people reading aloud it wrote 59 to 61 of 68 terms correctly, so a term the interpreter did say can show up here.</li>
          <li>“Not returned by IRIS 5” is a gap in the reading. The term may still have been signed. {foundIn(record.models.signing)}</li>
          {!practice && <li>A row that names two words means speech recognition wrote the plainer word you listed and did not write the term. The app counts words. It can’t tell why they were chosen.</li>}
          {!practice && <li>A stretch gives one answer for each term. If a term was voiced once and replaced later in the same stretch, the record says “Heard” and gives both counts when you listed the other word.</li>}
          <li>Terms of five letters or more also match close spellings, and the spelling found is shown. Shorter terms and numbers must match exactly.</li>
        </ul>
      </section>

      <div className="actions">
        <button className="main" onClick={onBack}>{example ? 'Try it yourself' : 'Back to the start'}</button>
        {copies}
        {onDelete && (sure ? <button className="second danger" onClick={onDelete}>Yes, delete this record</button> : <button className="quiet" onClick={() => setSure(true)}>Delete</button>)}
      </div>
      {!example && <p className="hint">This record is kept in this browser until you delete it or clear the browser’s data for this site. The latest 50 are kept. Saving a copy does not remove it.</p>}
    </main>
  );
}

function Stretch({ s, n, source }: { s: SavedStretch; n: number; source: Source }) {
  const practice = isPractice(source), avatar = isAvatar(source);
  const about = aboutOf(s, source), rows = [...rowsOf(s.rows, practice ? s.asked : undefined)].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  return (
    <section className="stretch">
      <h2>{practice ? `Sentence ${n}` : `Stretch ${n}, ${time(s.from)} to ${time(s.to)}`}</h2>
      {rows.length > 0 && (
        <table className="terms">
          <thead><tr><th scope="col">Term</th><th scope="col">{avatar ? 'In the signing' : 'In your signing'}</th><th scope="col">In the voice</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.term} className={rowLook(r)}>
              <th scope="row">{r.term}</th>
              <td><Signed row={r} about={about} /></td>
              <td><Voice row={r} about={about} />
                {(r.state === 'not-heard' || r.state === 'plainer') && <span className="words">{r.words ? `Words heard around then: “${r.words}”` : 'No words were heard around then.'}</span>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {typeof s.sent === 'number' && s.sent < 25 && <p className="hint">The browser sent only {Math.round(s.sent)} frames a second during this {practice ? 'sentence' : 'stretch'}. IRIS 5 lost terms at rates like that in our tests.</p>}
      <details open={practice}>
        <summary>All words heard in this {practice ? 'sentence' : 'stretch'}</summary>
        {s.asked && <p>The avatar was asked to sign: “{s.asked}”</p>}
        {s.asked && <p>{s.read ? `IRIS 5 wrote: “${s.read}”` : 'IRIS 5 wrote nothing.'}</p>}
        {s.practice && <p>The {practice ? 'practice' : 'computer'} voice said: “{s.practice}”</p>}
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
  const lines = r.stretches.flatMap((s, i) => s.rows.map((w) => [r.startedAt, i + 1, time(s.from), time(s.to), w.term, ...[signMark(w, aboutOf(s, r.source)), voiceMark(w, aboutOf(s, r.source))].map((m) => [m.text, ...(m.more ?? [])].join('. ')), w.words, w.closest, s.speech, r.models.signing, r.models.speech]));
  const text = kind === 'json' ? JSON.stringify({ app: NAME, ...r }, null, 2) : '\ufeff' + [head, ...lines].map((l) => l.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: kind === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }));
  a.download = `term-record-${r.startedAt.slice(0, 16).replaceAll(':', '-')}.${kind}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
