import { Fragment, useMemo, useState } from 'react';
import { parseProgramDays, programDayName, programTemplateExercises, type ProgramLine } from '../lib/logic';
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

  const days = useMemo(() => parseProgramDays(state, text), [state, text]);
  // Hver dag med sine linjer; nøglen = dag + tekst, så samme linje på to dage holdes adskilt
  const grouped = useMemo(() => {
    const seen = new Map<string, number>();
    return days.map((d, di) => ({
      title: d.title,
      lines: d.lines.map((l) => {
        const base = `${di}:${l.text}`;
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        const key = `${base}#${n}`;
        return { key, line: { ...l, exerciseId: chosen[key] ?? l.exerciseId } };
      }),
    }));
  }, [days, chosen]);
  const keptDays = grouped
    .map((d) => ({ ...d, lines: d.lines.filter((l) => !removed.includes(l.key)) }))
    .filter((d) => d.lines.length > 0);
  const templates = keptDays
    .map((d) => ({ name: programDayName(name, d.title), exercises: programTemplateExercises(d.lines.map((l) => l.line)) }))
    .filter((t) => t.exercises.length > 0);
  const multi = keptDays.some((d) => d.title !== null) && templates.length > 1;

  const create = () => {
    if (!templates.length) return;
    if (templates.length === 1) dispatch({ type: 'CREATE_TEMPLATE', name: templates[0].name, exercises: templates[0].exercises, now: Date.now() });
    else dispatch({ type: 'CREATE_TEMPLATES', templates, now: Date.now() });
    onClose();
  };

  return (
    <Modal
      title="Indsæt program"
      onClose={onClose}
      footer={
        <button className="btn-primary wide" disabled={!templates.length} onClick={create}>
          {multi ? `Opret ${templates.length} skabeloner` : 'Opret skabelon'}
        </button>
      }
    >
      <p className="muted">Indsæt et program fra en note, en hjemmeside eller en træner – én øvelse pr. linje, fx “Squat 3×5”. Overskrifter som “Dag 1” giver en skabelon pr. dag.</p>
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
          placeholder={'Dag 1\nSquat 3×5\nBænkpres 4x8-12\nDag 2\nPull-ups 3 x AMRAP'}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {keptDays.length > 0 && (
        <ul className="list paste-preview" aria-label="Forhåndsvisning">
          {keptDays.map((d, di) => (
            <Fragment key={`day-${di}`}>
              {multi && (
                <li className="paste-day">
                  <strong>{programDayName(name, d.title)}</strong>
                </li>
              )}
              {d.lines.map(({ key, line }) => {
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
            </Fragment>
          ))}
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
