import { useMemo, useState } from 'react';
import { availableFirst, currentGym, gymLacks, hideUnlessSearched, pickerGroups, searchExercises, searchHint, type ExerciseSearchHit } from '../lib/logic';
import { useStore } from '../lib/store';
import { MUSCLES, type Equipment, type Exercise, type Muscle } from '../lib/types';
import { NewExercise } from '../views/ExercisesView';
import { EquipmentFilter } from './EquipmentFilter';
import { Chips, Empty, Modal } from './ui';

export function ExercisePicker({ onClose, onPick }: { onClose: () => void; onPick: (ids: string[]) => void }) {
  const { state } = useStore();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const list = useMemo(() => {
    // Tilgivende søgning (#611): bedste match først; uden søgning alfabetisk
    const found = hideUnlessSearched(searchExercises(state, query), query).filter(
      (h) => (!muscle || h.exercise.muscle === muscle) && (!equipment || h.exercise.equipment === equipment),
    );
    if (!query.trim()) found.sort((a, b) => a.exercise.name.localeCompare(b.exercise.name, 'da'));
    // Øvelser stedet mangler udstyr til kommer sidst (#505)
    return availableFirst(state, found.map((h) => ({ ...h, equipment: h.exercise.equipment })));
  }, [state, query, muscle, equipment]);
  const hits = new Map<string, ExerciseSearchHit>(list.map((h) => [h.exercise.id, h]));
  const gymName = currentGym(state).name;

  // Favoritter og senest brugte øverst (#192) – skjules under søgning
  const groups = useMemo(() => {
    if (query.trim()) return [];
    const byId = new Map(state.exercises.map((e) => [e.id, e]));
    const pick = (ids: string[]) =>
      ids.map((id) => byId.get(id)).filter((e): e is Exercise => !!e && (!muscle || e.muscle === muscle) && (!equipment || e.equipment === equipment));
    const g = pickerGroups(state);
    return [
      { title: 'Favoritter', items: pick(g.favorites) },
      { title: 'Senest brugt', items: pick(g.recent) },
    ].filter((x) => x.items.length);
  }, [state, query, muscle, equipment]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const row = (e: Exercise) => {
    const lacks = gymLacks(state, e);
    const hit = hits.get(e.id);
    const hint = hit ? searchHint(hit) : null;
    return (
      <li key={e.id}>
        <button
          className={`list-row ${picked.includes(e.id) ? 'picked' : ''} ${lacks ? 'gym-lacks' : ''}`}
          onClick={() => toggle(e.id)}
        >
          <span>
            <strong>{e.name}</strong>
            {hint && <small className="search-hint">{hint}</small>}
            <small>
              {e.muscle} · {e.equipment}
              {lacks && <em className="gym-lacks-tag"> · Ikke i {gymName}</em>}
              {e.hidden ? <b className="kind-tag hidden-tag">skjult</b> : null}
            </small>
          </span>
          <span className="check">{picked.includes(e.id) ? '✓' : ''}</span>
        </button>
      </li>
    );
  };

  return (
    <Modal
      title="Tilføj øvelser"
      onClose={onClose}
      footer={
        <button className="btn-primary wide" disabled={!picked.length} onClick={() => onPick(picked)}>
          Tilføj {picked.length ? `(${picked.length})` : ''}
        </button>
      }
    >
      <input
        className="search"
        type="search"
        placeholder="Søg efter øvelse"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />
      <Chips options={MUSCLES} value={muscle} onChange={setMuscle} />
      <EquipmentFilter value={equipment} onChange={setEquipment} count={list.length} />
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title} className="picker-group">
          <h3 className="section">{g.title}</h3>
          <ul className="list">{g.items.map(row)}</ul>
        </section>
      ))}
      {groups.length > 0 && <h3 className="section">Alle øvelser</h3>}
      <ul className="list" aria-label="Alle øvelser">
        {list.map((h) => row(h.exercise))}
      </ul>
      {!list.length && !query.trim() && <Empty>Ingen øvelser fundet. Opret egne øvelser under fanen Øvelser.</Empty>}
      {!list.length && query.trim() && (
        <div className="search-create">
          <p className="muted">Ingen øvelser fundet</p>
          <button className="btn-secondary wide" onClick={() => setCreating(true)}>
            Opret “{query.trim()}” som ny øvelse
          </button>
        </div>
      )}
      {creating && (
        <NewExercise
          initialName={query.trim()}
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setPicked((p) => [...p, id]);
            setQuery('');
          }}
        />
      )}
    </Modal>
  );
}
