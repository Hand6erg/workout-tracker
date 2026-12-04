import { useState } from 'react';
import { templateChanges, templateChangeText } from '../lib/logic';
import { useStore } from '../lib/store';

/** "Opdatér skabelonen?" – gem tilføjede øvelser og ændrede sæt fra en træning i dens skabelon (#489) */
export function TemplateUpdateCard({ workoutId }: { workoutId: string }) {
  const { state, dispatch, exerciseById } = useStore();
  const [answer, setAnswer] = useState<'saved' | 'no' | null>(null);
  // Ændringerne huskes fra første visning, så kortet ikke forsvinder i det øjeblik skabelonen opdateres
  const [changes] = useState(() => templateChanges(state, workoutId));
  const w = state.history.find((h) => h.id === workoutId);
  const tpl = w?.templateId ? state.templates.find((t) => t.id === w.templateId) : undefined;
  if (!tpl || changes.length === 0 || answer === 'no') return null;
  if (answer === 'saved') {
    return (
      <p className="swap-saved" role="status">
        ✓ Skabelonen er opdateret
      </p>
    );
  }
  return (
    <section className="card tpl-update" aria-label="Opdatér skabelonen">
      <h2>Opdatér skabelonen?</h2>
      <p className="muted">Træningen var anderledes end "{tpl.name}":</p>
      <ul className="tpl-update-list">
        {changes.map((c) => (
          <li key={c.id} className={`tpl-change ${c.kind}`}>
            {templateChangeText(c, exerciseById(c.exerciseId)?.name ?? 'Ukendt øvelse')}
          </li>
        ))}
      </ul>
      <div className="tpl-update-actions">
        <button className="btn-ghost small" onClick={() => setAnswer('no')}>
          Nej tak
        </button>
        <button
          className="btn-primary small"
          onClick={() => {
            dispatch({ type: 'APPLY_TEMPLATE_CHANGES', workoutId, changeIds: changes.map((c) => c.id) });
            setAnswer('saved');
          }}
        >
          Opdatér skabelon
        </button>
      </div>
    </section>
  );
}
