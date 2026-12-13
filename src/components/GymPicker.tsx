import { currentGym, showGymPicker } from '../lib/logic';
import { useStore } from '../lib/store';

/** "📍 Hjemme"-vælger på startskærmen og i træningen (#504) – kun med mere end ét træningssted */
export function GymPicker() {
  const { state, dispatch } = useStore();
  if (!showGymPicker(state)) return null;
  const active = currentGym(state);
  return (
    <label className="gym-picker">
      <span aria-hidden>📍</span>
      <select aria-label="Træningssted" value={active.id} onChange={(e) => dispatch({ type: 'SELECT_GYM', gymId: e.target.value })}>
        {state.gyms!.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Lille mærke med stedets navn i Historik (#504) */
export function GymTag({ name }: { name: string | null }) {
  if (!name) return null;
  return <span className="gym-tag">📍 {name}</span>;
}
