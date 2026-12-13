import { useState } from 'react';
import { BAR_OPTIONS_KG, DEFAULT_PLATES, currentGym } from '../lib/logic';
import type { Equipment, Gym } from '../lib/types';
import { useStore } from '../lib/store';
import { ConfirmButton } from './ui';

/** Udstyr, et træningssted kan mangle (kropsvægt har man altid) */
const MISSING_OPTIONS: Equipment[] = ['Stang', 'Håndvægt', 'Kabel', 'Maskine'];

const kg = (n: number) => `${String(n).replace('.', ',')} kg`;

/** "Træningssteder" i Profil (#503): hvert sted har sin egen stang, skiver og manglende udstyr */
export function GymsSection({ showLoad = true }: { showLoad?: boolean }) {
  const { state, dispatch } = useStore();
  const gyms = state.gyms?.length ? state.gyms : [currentGym(state)];
  const activeId = currentGym(state).id;
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  const add = () => {
    if (!name.trim()) return;
    dispatch({ type: 'ADD_GYM', name });
    setName('');
    setAdding(false);
  };

  return (
    <section className="gyms" aria-label="Træningssteder">
      <h2 className="section">Træningssteder</h2>
      <p className="muted">Hvert sted har sin egen stang og skiver til opvarmning og skiveberegner.</p>
      {gyms.map((g) => (
        <GymCard key={g.id} gym={g} active={g.id === activeId} canDelete={gyms.length > 1} showLoad={showLoad} />
      ))}
      {adding ? (
        <div className="gym-add">
          <label className="field">
            Navn på træningssted
            <input
              type="text"
              value={name}
              placeholder="fx Hjemme"
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
            />
          </label>
          <div className="row">
            <button className="btn-primary" disabled={!name.trim()} onClick={add}>
              Tilføj
            </button>
            <button className="btn-secondary" onClick={() => setAdding(false)}>
              Annullér
            </button>
          </div>
        </div>
      ) : (
        <button className="btn-secondary wide" onClick={() => setAdding(true)}>
          + Tilføj træningssted
        </button>
      )}
    </section>
  );
}

function GymCard({ gym, active, canDelete, showLoad }: { gym: Gym; active: boolean; canDelete: boolean; showLoad: boolean }) {
  const { dispatch } = useStore();
  const [name, setName] = useState(gym.name);
  const [seen, setSeen] = useState(gym.name);
  if (seen !== gym.name) {
    setSeen(gym.name);
    setName(gym.name);
  }
  const update = (patch: Partial<Omit<Gym, 'id'>>) => dispatch({ type: 'UPDATE_GYM', gymId: gym.id, patch });

  const togglePlate = (p: number) => {
    const on = gym.plates.includes(p);
    if (on && gym.plates.length === 1) return;
    update({ plates: on ? gym.plates.filter((x) => x !== p) : [...gym.plates, p] });
  };
  const toggleMissing = (e: Equipment) => {
    const on = gym.missingEquipment.includes(e);
    update({ missingEquipment: on ? gym.missingEquipment.filter((x) => x !== e) : [...gym.missingEquipment, e] });
  };

  return (
    <section className={`card gym-card${active ? ' active' : ''}`} aria-label={`Træningssted ${gym.name}`}>
      <div className="gym-head">
        <label className="field gym-name">
          Navn
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (e.target.value.trim()) update({ name: e.target.value });
            }}
            onBlur={() => setName(gym.name)}
          />
        </label>
        {active ? (
          <span className="gym-badge">✓ Valgt</span>
        ) : (
          <button className="btn-secondary gym-select" onClick={() => dispatch({ type: 'SELECT_GYM', gymId: gym.id })}>
            Vælg
          </button>
        )}
      </div>
      {showLoad && (
        <>
          <label className="field">
            Stangvægt
            <select value={gym.barWeight} onChange={(e) => update({ barWeight: Number(e.target.value) })}>
              {(BAR_OPTIONS_KG.includes(gym.barWeight) ? BAR_OPTIONS_KG : [...BAR_OPTIONS_KG, gym.barWeight]).map((w) => (
                <option key={w} value={w}>
                  {w} kg
                </option>
              ))}
            </select>
          </label>
          <p className="gym-label">Skiver</p>
          <div className="chips gym-chips" role="group" aria-label="Skiver">
            {DEFAULT_PLATES.map((p) => {
              const on = gym.plates.includes(p);
              return (
                <button key={p} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} aria-label={kg(p)} onClick={() => togglePlate(p)}>
                  {String(p).replace('.', ',')}
                </button>
              );
            })}
          </div>
        </>
      )}
      <p className="gym-label">Udstyr der mangler</p>
      <div className="chips gym-chips" role="group" aria-label="Udstyr der mangler">
        {MISSING_OPTIONS.map((e) => {
          const on = gym.missingEquipment.includes(e);
          return (
            <button key={e} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggleMissing(e)}>
              {e}
            </button>
          );
        })}
      </div>
      {canDelete && (
        <ConfirmButton className="btn-danger gym-delete wide" confirmText="Tryk igen for at slette" onConfirm={() => dispatch({ type: 'REMOVE_GYM', gymId: gym.id })}>
          Slet {gym.name}
        </ConfirmButton>
      )}
    </section>
  );
}
