import { EQUIPMENT, type Equipment } from '../lib/types';

/** Udstyrsfilteret i øvelseslisten og "Tilføj øvelser" (#1102). null = alt udstyr */
export function EquipmentFilter({
  value,
  onChange,
  count,
}: {
  value: Equipment | null;
  onChange: (v: Equipment | null) => void;
  /** Antal øvelser i listen lige nu */
  count: number;
}) {
  return (
    <div className="equipment-filter">
      <select aria-label="Udstyr" value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as Equipment | null)}>
        <option value="">Alt udstyr</option>
        {EQUIPMENT.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
      <span className="muted">
        {count} {count === 1 ? 'øvelse' : 'øvelser'}
      </span>
    </div>
  );
}
