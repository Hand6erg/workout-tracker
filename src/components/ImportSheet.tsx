import { useMemo, useState } from 'react';
import { Empty, Modal } from './ui';
import { IMPORT_CREATE, importNameRows, importPreview, importPreviewText } from '../lib/logic';
import type { ImportChoice, ImportParseResult } from '../lib/logic';
import { useStore } from '../lib/store';
import type { Exercise } from '../lib/types';

/** Vælg Løft-øvelse til ét importeret navn (#475) – vises i stedet for forhåndsvisningen */
function NamePicker({ name, current, onPick, onBack }: { name: string; current: string | null; onPick: (choice: ImportChoice) => void; onBack: () => void }) {
  const { state } = useStore();
  const [query, setQuery] = useState('');
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.exercises.filter((e) => !q || e.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'da'));
  }, [state.exercises, query]);
  const row = (e: Exercise) => (
    <li key={e.id}>
      <button className={`list-row ${current === e.id ? 'picked' : ''}`} onClick={() => onPick(e.id)}>
        <span>
          <strong>{e.name}</strong>
          <small>
            {e.muscle} · {e.equipment}
          </small>
        </span>
        <span className="check">{current === e.id ? '✓' : ''}</span>
      </button>
    </li>
  );
  return (
    <section aria-label={`Vælg øvelse til ${name}`} className="import-pick">
      <p className="muted">
        Hvad er <strong>{name}</strong> i Løft?
      </p>
      <div className="backup-actions">
        <button className="btn-secondary" onClick={() => onPick(IMPORT_CREATE)}>
          Opret som egen øvelse
        </button>
        <button className="btn-ghost" onClick={onBack}>
          Tilbage
        </button>
      </div>
      <input className="search" type="search" placeholder="Søg efter øvelse" aria-label="Søg efter øvelse" value={query} onChange={(e) => setQuery(e.target.value)} />
      <ul className="list" aria-label="Løft-øvelser">
        {list.map(row)}
      </ul>
      {!list.length && <Empty>Ingen øvelser fundet.</Empty>}
    </section>
  );
}

/** "Importér fra anden app" (#474): forhåndsvisning af en CSV-fil, før træningerne lægges i Historik */
export function ImportSheet({ parsed, onClose, onImported }: { parsed: ImportParseResult; onClose: () => void; onImported: (n: number) => void }) {
  const { state, dispatch, exerciseById } = useStore();
  const [choices, setChoices] = useState<Record<string, ImportChoice>>({});
  const [picking, setPicking] = useState<string | null>(null);
  const p = useMemo(() => importPreview(state, parsed.workouts, choices), [state.history, state.exercises, state.importMatches, parsed, choices]);
  const rows = useMemo(() => importNameRows(state, parsed.workouts, choices), [state.history, state.exercises, state.importMatches, parsed, choices]);
  const nothingNew = p.workouts === 0;
  const pickingRow = picking !== null ? rows.find((r) => r.name === picking) : undefined;

  if (pickingRow) {
    return (
      <Modal title="Importér træninger" onClose={onClose}>
        <NamePicker
          name={pickingRow.name}
          current={pickingRow.exerciseId}
          onBack={() => setPicking(null)}
          onPick={(choice) => {
            setChoices((c) => ({ ...c, [pickingRow.name]: choice }));
            setPicking(null);
          }}
        />
      </Modal>
    );
  }

  return (
    <Modal title="Importér træninger" onClose={onClose}>
      {nothingNew ? (
        <p className="import-empty" data-testid="import-preview">
          Intet nyt at importere – {p.already === 1 ? 'træningen' : `alle ${p.already} træninger`} i filen ligger allerede i Løft.
        </p>
      ) : (
        <>
          <p className="import-summary" data-testid="import-preview">
            <strong>{importPreviewText(p)}</strong>
          </p>
          <ul className="import-facts">
            {p.already > 0 && <li>{p.already === 1 ? '1 træning' : `${p.already} træninger`} ligger allerede i Løft og springes over</li>}
            <li>
              {p.matched === 1 ? '1 øvelse' : `${p.matched} øvelser`} genkendt
            </li>
            {p.created > 0 && <li>{p.created === 1 ? '1 ny øvelse' : `${p.created} nye øvelser`} oprettes som egne øvelser</li>}
            {parsed.problems.length > 0 && (
              <li>
                {parsed.problems.length === 1 ? '1 række' : `${parsed.problems.length} rækker`} kunne ikke læses og springes over
              </li>
            )}
          </ul>
          <h3 className="section">Øvelser</h3>
          <p className="muted import-hint">Tryk på et navn for at vælge en anden øvelse.</p>
          <ul className="list import-names" aria-label="Øvelser i filen">
            {rows.map((r) => {
              const ex = r.exerciseId ? exerciseById(r.exerciseId) : undefined;
              const target = ex ? ex.name : 'Ny egen øvelse';
              return (
                <li key={r.name}>
                  <button className="list-row" aria-label={`${r.name} → ${target}`} onClick={() => setPicking(r.name)}>
                    <span>
                      <strong>{r.name}</strong>
                      <small>
                        {ex ? `✓ ${ex.name}` : 'Ny egen øvelse'} · {r.sets === 1 ? '1 sæt' : `${r.sets} sæt`}
                      </small>
                    </span>
                    <span className="check">›</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="backup-actions">
        {!nothingNew && (
          <button
            className="btn-primary"
            onClick={() => {
              dispatch({ type: 'IMPORT_WORKOUTS', workouts: parsed.workouts, choices });
              onImported(p.workouts);
            }}
          >
            Importér
          </button>
        )}
        <button className="btn-secondary" onClick={onClose}>
          {nothingNew ? 'Luk' : 'Annullér'}
        </button>
      </div>
    </Modal>
  );
}
