import { useState } from 'react';
import { templateChanges, templateChangeText } from '../lib/logic';
import { useStore } from '../lib/store';

/**
 * "Opdatér skabelonen?" – gem tilføjede øvelser og ændrede sæt fra en træning i dens skabelon (#489).
 * Hver ændring kan vælges fra (#490). Bruges på opsummeringen og fra en træning i Historik.
 */
export function TemplateUpdateCard({ workoutId }: { workoutId: string }) {
  const { state, dispatch, exerciseById } = useStore();
  const [answer, setAnswer] = useState<'saved' | 'no' | null>(null);
  // Ændringerne huskes fra første visning, så kortet ikke forsvinder i det øjeblik skabelonen opdateres
  const [changes] = useState(() => templateChanges(state, workoutId));
  const [picked, setPicked] = useState(() => new Set(changes.map((c) => c.id)));
  const w = state.history.find((h) => h.id === workoutId);
  const tpl = w?.templateId ? state.templates.find((t) => t.id === w.templateId) : undefined;
  if (answer === 'saved') {
    return (
      <p className="swap-saved" role="status">
        ✓ Skabelonen er opdateret
      </p>
    );
  }
  if (!tpl || changes.length === 0 || answer === 'no') return null;
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <section className="card tpl-update" aria-label="Opdatér skabelonen">
      <h2>Opdatér skabelonen?</h2>
      <p className="muted">Træningen var anderledes end "{tpl.name}":</p>
      <ul className="tpl-update-list">
        {changes.map((c) => (
          <li key={c.id}>
            <label className={`tpl-change ${c.kind}`}>
              <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
              <span>{templateChangeText(c, exerciseById(c.exerciseId)?.name ?? 'Ukendt øvelse')}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="tpl-update-actions">
        <button
          className="btn-ghost small"
          onClick={() => setAnswer('no')}
        >
          Nej tak
        </button>
        <button
          className="btn-primary small"
          disabled={picked.size === 0}
          onClick={() => {
            dispatch({ type: 'APPLY_TEMPLATE_CHANGES', workoutId, changeIds: changes.filter((c) => picked.has(c.id)).map((c) => c.id) });
            setAnswer('saved');
          }}
        >
          Opdatér skabelon ({picked.size})
        </button>
      </div>
    </section>
  );
}
