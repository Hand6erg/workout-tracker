import { useState } from 'react';
import { ARCHIVE_FOLDER, cleanTemplateFolders, folderName } from '../lib/logic';
import { useStore } from '../lib/store';
import type { Template } from '../lib/types';
import { Modal } from './ui';

/** "Flyt til mappe" (#519): eksisterende mapper, "Ingen mappe" og "+ Ny mappe" */
export function MoveToFolderSheet({ template, onClose }: { template: Template; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const folders = cleanTemplateFolders(state.templateFolders, state.templates);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const current = template.archived ? ARCHIVE_FOLDER : (template.folder ?? null);

  const move = (folder: string | null) => {
    dispatch({ type: 'MOVE_TEMPLATE_TO_FOLDER', templateId: template.id, folder });
    onClose();
  };
  const create = () => {
    const f = folderName(name);
    if (!f) {
      setError(`Skriv et navn (ikke "${ARCHIVE_FOLDER}").`);
      return;
    }
    move(f);
  };

  return (
    <Modal title={`Flyt ${template.name} til mappe`} onClose={onClose}>
      <div className="folder-choices">
        {folders.map((f) => (
          <button key={f} className="btn-secondary wide" aria-pressed={current === f} onClick={() => move(f)}>
            📁 {f}
          </button>
        ))}
        <button className="btn-secondary wide" aria-pressed={current === null} onClick={() => move(null)}>
          Ingen mappe
        </button>
        {adding ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              create();
            }}
          >
            <label className="field">
              Navn på ny mappe
              <input
                autoFocus
                value={name}
                maxLength={40}
                placeholder="Fx Upper/Lower"
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
              />
            </label>
            {error && (
              <p className="muted small-print" role="status">
                {error}
              </p>
            )}
            <button type="submit" className="btn-primary wide">
              Opret og flyt
            </button>
          </form>
        ) : (
          <button className="btn-ghost wide" onClick={() => setAdding(true)}>
            + Ny mappe
          </button>
        )}
      </div>
    </Modal>
  );
}

/** "Omdøb" på en mappe (#519) */
export function RenameFolderSheet({ folder, onClose }: { folder: string; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const [name, setName] = useState(folder);
  const [error, setError] = useState('');
  const save = () => {
    const f = folderName(name);
    if (!f) return setError(`Skriv et navn (ikke "${ARCHIVE_FOLDER}").`);
    if (f !== folder && cleanTemplateFolders(state.templateFolders, state.templates).includes(f))
      return setError('Der findes allerede en mappe med det navn.');
    if (f !== folder) dispatch({ type: 'RENAME_TEMPLATE_FOLDER', from: folder, to: f });
    onClose();
  };
  return (
    <Modal
      title={`Omdøb ${folder}`}
      onClose={onClose}
      footer={
        <button className="btn-primary wide" onClick={save}>
          Gem
        </button>
      }
    >
      <label className="field">
        Mappenavn
        <input
          autoFocus
          value={name}
          maxLength={40}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
      </label>
      {error && (
        <p className="muted small-print" role="status">
          {error}
        </p>
      )}
    </Modal>
  );
}
