import { useMemo, useState } from 'react';
import { parseProgramText, programTemplateExercises, type ProgramLine } from '../lib/logic';
import { useStore } from '../lib/store';
import { ExercisePicker } from './ExercisePicker';
import { Modal } from './ui';

/** "3 × 5", "4 × 8–12", "3 × AMRAP" eller "3 sæt" */
function setsText(l: ProgramLine): string {
  if (l.amrap) return `${l.sets} × AMRAP`;
  if (l.repMin == null || l.repMax == null) return `${l.sets} sæt`;
  return `${l.sets} × ${l.repMin === l.repMax ? l.repMin : `${l.repMin}–${l.repMax}`}`;
}

/** "Indsæt program" under Skabeloner på startskærmen (#692) */
export function PasteProgramButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn-ghost small" onClick={() => setOpen(true)}>
        📋 Indsæt program
      </button>
      {open && <PasteProgramSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function PasteProgramSheet({ onClose }: { onClose: () => void }) {
  const { state, dispatch, exerciseById } = useStore();
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  // Valg og fjernede linjer gælder linjens tekst, så de følger med, når man retter i teksten
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [picking, setPicking] = useState<string | null>(null);

  const parsed = useMemo(() => parseProgramText(state, text), [state, text]);
  const lines = useMemo(() => {
    const seen = new Map<string, number>();
    return parsed.map((l) => {
      // Samme tekst to gange får hver sin nøgle
      const n = (seen.get(l.text) ?? 0) + 1;
      seen.set(l.text, n);
      const key = `${l.text}#${n}`;
      return { key, line: { ...l, exerciseId: chosen[key] ?? l.exerciseId } };
    });
  }, [parsed, chosen]);
  const kept = lines.filter((l) => !removed.includes(l.key));
  const exercises = programTemplateExercises(kept.map((l) => l.line));

  const create = () => {
    if (!exercises.length) return;
    dispatch({ type: 'CREATE_TEMPLATE', name: name.trim() || 'Mit program', exercises, now: Date.now() });
    onClose();
  };

  return (
    <Modal
      title="Indsæt program"
      onClose={onClose}
      footer={
        <button className="btn-primary wide" disabled={!exercises.length} onClick={create}>
          Opret skabelon
        </button>
      }
    >
      <p className="muted">Indsæt et program fra en note, en hjemmeside eller en træner – én øvelse pr. linje, fx “Squat 3×5”.</p>
      <label className="field">
        <span>Navn</span>
        <input value={name} placeholder="Mit program" onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>Programtekst</span>
        <textarea
          className="paste-program-text"
          rows={6}
          value={text}
          placeholder={'Squat 3×5\nBænkpres 4x8-12\nPull-ups 3 x AMRAP'}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {kept.length > 0 && (
        <ul className="list paste-preview" aria-label="Forhåndsvisning">
          {kept.map(({ key, line }) => {
            const ex = line.exerciseId ? exerciseById(line.exerciseId) : undefined;
            return (
              <li key={key} className={ex ? 'paste-line matched' : 'paste-line unmatched'}>
                <span className="paste-mark" aria-hidden="true">
                  {ex ? '✓' : '?'}
                </span>
                <span className="paste-main">
                  <strong>{ex ? ex.name : line.name}</strong> <span className="muted">{setsText(line)}</span>
                  {ex && ex.name !== line.name && <small className="muted">“{line.name}”</small>}
                </span>
                {!ex && (
                  <button className="btn-secondary small" aria-label={`Vælg øvelse for ${line.name}`} onClick={() => setPicking(key)}>
                    Vælg øvelse
                  </button>
                )}
                <button className="btn-ghost small" aria-label={`Fjern ${ex ? ex.name : line.name}`} onClick={() => setRemoved((r) => [...r, key])}>
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {picking && (
        <ExercisePicker
          onClose={() => setPicking(null)}
          onPick={(ids) => {
            if (ids[0]) setChosen((c) => ({ ...c, [picking]: ids[0] }));
            setPicking(null);
          }}
        />
      )}
    </Modal>
  );
}
