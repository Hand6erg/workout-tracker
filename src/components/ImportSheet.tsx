import { useMemo } from 'react';
import { Modal } from './ui';
import { importPreview, importPreviewText } from '../lib/logic';
import type { ImportParseResult } from '../lib/logic';
import { useStore } from '../lib/store';

/** "Importér fra anden app" (#474): forhåndsvisning af en CSV-fil, før træningerne lægges i Historik */
export function ImportSheet({ parsed, onClose, onImported }: { parsed: ImportParseResult; onClose: () => void; onImported: (n: number) => void }) {
  const { state, dispatch } = useStore();
  const p = useMemo(() => importPreview(state, parsed.workouts), [state.history, state.exercises, parsed]);
  const nothingNew = p.workouts === 0;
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
        </>
      )}
      <div className="backup-actions">
        {!nothingNew && (
          <button
            className="btn-primary"
            onClick={() => {
              dispatch({ type: 'IMPORT_WORKOUTS', workouts: parsed.workouts });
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
