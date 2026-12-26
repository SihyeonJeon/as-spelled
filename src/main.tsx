import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './style.css';
import example from './example.json';
import { Run } from './run.ts';
import { deleteRecord, loadGlossary, loadRecords, SAMPLE_TERMS, saveGlossary, type SavedRecord, type Source, type Term } from './store.ts';
import { Consent } from './ui/Consent.tsx';
import { Live } from './ui/Live.tsx';
import { RecordPage } from './ui/Record.tsx';
import { Setup } from './ui/Setup.tsx';

type Page = { at: 'setup' } | { at: 'consent'; source: Source; stretch: number } | { at: 'run'; run: Run } | { at: 'record'; record: SavedRecord } | { at: 'example' };

const EXAMPLE = 'It is an unedited record of the sample talk behind “See it work without a camera”. The computer voice was made to replace two terms. For Kubernetes it said “the software”, which is listed as its other word. For Gallaudet it said “university” and then “there”, which are not listed. It did say chemistry.';

function App() {
  const [page, setPage] = useState<Page>({ at: 'setup' });
  const [glossary, setGlossary] = useState<Term[]>(loadGlossary);
  const [records, setRecords] = useState(loadRecords);
  useEffect(() => { scrollTo(0, 0); }, [page]);
  // The browser's Back button returns to the first screen from every other one, and ends a running session.
  const running = useRef<Run | null>(null);
  const home = () => { running.current?.leave(); running.current = null; setRecords(loadRecords()); setPage({ at: 'setup' }); };
  useEffect(() => { history.replaceState(null, ''); addEventListener('popstate', home); return () => removeEventListener('popstate', home); }, []);
  const open = (p: Page) => { if (history.state !== 'inside') history.pushState('inside', ''); setPage(p); };
  const back = () => { if (history.state === 'inside') history.back(); else home(); };
  const remove = (id: string) => { deleteRecord(id); back(); };
  const sample = () => { running.current = null; open({ at: 'consent', source: 'sample', stretch: 90 }); };

  if (page.at === 'consent') {
    const agree = () => {
      const terms = [...new Map(glossary.map((g) => ({ term: g.term.trim(), plainer: g.plainer.trim() })).filter((g) => g.term).map((g) => [g.term.toLowerCase(), g])).values()];
      const run = new Run(page.source, page.source === 'sample' ? SAMPLE_TERMS : terms, page.stretch);
      running.current = run;
      void run.open();
      open({ at: 'run', run });
    };
    return <Consent key={page.source} source={page.source} onAgree={agree} onBack={back} />;
  }
  if (page.at === 'run') return <Session run={page.run} onSample={sample} onBack={back} onDelete={remove} />;
  if (page.at === 'example') return <RecordPage record={example as SavedRecord} example={EXAMPLE} onBack={back} />;
  if (page.at === 'record') return <RecordPage record={page.record} onBack={back} onDelete={() => remove(page.record.id)} />;
  return (
    <Setup glossary={glossary} onGlossary={(g) => { setGlossary(g); saveGlossary(g); }} records={records} onExample={() => open({ at: 'example' })} onSample={sample}
      onStart={(source, stretch) => open({ at: 'consent', source, stretch })} onRecord={(record) => open({ at: 'record', record })} />
  );
}

function Session({ run, onSample, onBack, onDelete }: { run: Run; onSample: () => void; onBack: () => void; onDelete: (id: string) => void }) {
  const v = useSyncExternalStore(run.subscribe, run.snapshot);
  if (v.phase !== 'ended') return <Live run={run} />;
  const record = run.saved();
  return <RecordPage record={record} problem={v.problem} note={v.note} unsaved={v.unsaved} onSample={run.source === 'sample' ? undefined : onSample} onBack={onBack} onDelete={record ? () => onDelete(record.id) : undefined} />;
}

createRoot(document.getElementById('root')!).render(<App />);
