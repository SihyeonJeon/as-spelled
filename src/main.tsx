import { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './style.css';
import { Run } from './run.ts';
import { AVATAR_TERMS, deleteRecord, loadGlossary, loadRecords, saveGlossary, type SavedRecord, type Source, type Term } from './store.ts';
import { Consent } from './ui/Consent.tsx';
import { Live } from './ui/Live.tsx';
import { RecordPage } from './ui/Record.tsx';
import { Setup } from './ui/Setup.tsx';

type Page = { at: 'setup' } | { at: 'consent'; source: Source; stretch: number } | { at: 'run'; run: Run } | { at: 'record'; record: SavedRecord };

function App() {
  const [page, setPage] = useState<Page>({ at: 'setup' });
  const [glossary, setGlossary] = useState<Term[]>(loadGlossary);
  const [records, setRecords] = useState(loadRecords);
  useEffect(() => { scrollTo(0, 0); }, [page]);
  const home = () => { setRecords(loadRecords()); setPage({ at: 'setup' }); };
  const remove = (id: string) => { deleteRecord(id); home(); };

  if (page.at === 'consent') {
    const agree = () => {
      const terms = [...new Map(glossary.map((g) => ({ term: g.term.trim(), plainer: g.plainer.trim() })).filter((g) => g.term).map((g) => [g.term.toLowerCase(), g])).values()];
      const run = new Run(page.source, page.source === 'avatar' ? AVATAR_TERMS : terms, page.stretch);
      void run.open();
      setPage({ at: 'run', run });
    };
    return <Consent source={page.source} onAgree={agree} onBack={home} />;
  }
  if (page.at === 'run') return <Session run={page.run} onBack={home} onDelete={remove} />;
  if (page.at === 'record') return <RecordPage record={page.record} onBack={home} onDelete={() => remove(page.record.id)} />;
  return (
    <Setup glossary={glossary} onGlossary={(g) => { setGlossary(g); saveGlossary(g); }} records={records} onExample={null}
      onStart={(source, stretch) => setPage({ at: 'consent', source, stretch })} onRecord={(record) => setPage({ at: 'record', record })} />
  );
}

function Session({ run, onBack, onDelete }: { run: Run; onBack: () => void; onDelete: (id: string) => void }) {
  const v = useSyncExternalStore(run.subscribe, run.snapshot);
  if (v.phase !== 'ended') return <Live run={run} />;
  const record = run.saved();
  return <RecordPage record={record} problem={v.problem} note={v.note} onBack={onBack} onDelete={record ? () => onDelete(record.id) : undefined} />;
}

createRoot(document.getElementById('root')!).render(<App />);
