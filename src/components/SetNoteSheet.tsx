import { useState } from 'react';
import { QUICK_SET_NOTES, SET_NOTE_MAX, cleanSetNote, toggleQuickSetNote } from '../lib/logic';
import { Modal } from './ui';

/**
 * Note on a single set (#645): a text field, quick-note chips and "Fjern note".
 * Every change is saved right away; the draft keeps what is typed (spaces and all).
 */
export function SetNoteSheet({
  title,
  note,
  onChange,
  onClose,
}: {
  /** e.g. "sæt 2" */
  title: string;
  note: string | undefined;
  onChange: (note: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(note ?? '');
  const update = (text: string) => {
    setDraft(text);
    onChange(text);
  };
  const parts = (cleanSetNote(draft) ?? '').split(',').map((p) => p.trim().toLowerCase());
  const label = `Note til ${title}`;

  return (
    <Modal title={label} onClose={onClose}>
      <div className="variation-chips set-note-chips" role="group" aria-label="Hurtige noter">
        {QUICK_SET_NOTES.map((q) => {
          const on = parts.includes(q.toLowerCase());
          return (
            <button key={q} className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => update(toggleQuickSetNote(draft, q))}>
              {q}
            </button>
          );
        })}
      </div>
      <textarea
        className="note-input"
        aria-label={label}
        placeholder="Fx spotter hjalp på sidste rep"
        maxLength={SET_NOTE_MAX}
        rows={2}
        value={draft}
        onChange={(e) => update(e.target.value)}
      />
      <div className="set-menu-actions">
        <button className="btn-secondary" disabled={!cleanSetNote(draft)} onClick={() => { onChange(''); onClose(); }}>
          Fjern note
        </button>
        <button className="btn-primary" onClick={onClose}>
          Færdig
        </button>
      </div>
    </Modal>
  );
}
