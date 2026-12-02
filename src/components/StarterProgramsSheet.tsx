import { STARTER_PROGRAMS, starterProgramInfo } from '../lib/logic';
import { useStore } from '../lib/store';
import type { StarterProgram } from '../lib/types';
import { ConfirmButton, Modal } from './ui';

/** "Færdige programmer" (#424): vælg en indbygget plan – skabelonerne og programmet laves for dig */
export function StarterProgramsSheet({ onClose }: { onClose: () => void }) {
  const { state, dispatch, exerciseById } = useStore();
  const hasProgram = state.program.length > 0;
  const use = (p: StarterProgram) => {
    dispatch({ type: 'USE_STARTER_PROGRAM', programId: p.id, now: Date.now() });
    onClose();
  };
  return (
    <Modal title="Færdige programmer" onClose={onClose}>
      <p className="muted rep-intro">Vælg en plan – vi laver skabelonerne og programmet for dig. Dine egne skabeloner bliver.</p>
      <ul className="starter-list">
        {STARTER_PROGRAMS.map((p) => {
          const info = starterProgramInfo(p, state);
          return (
            <li key={p.id} className="card starter-program" aria-label={p.name}>
              <h3>{p.name}</h3>
              <p className="muted">
                {info.days} dage om ugen · ca. {info.minutes} min · {p.description}
              </p>
              <ul className="starter-workouts">
                {p.workouts.map((w) => (
                  <li key={w.name}>
                    <strong>{w.name}:</strong> {w.exercises.map((e) => exerciseById(e.exerciseId)?.name ?? e.exerciseId).join(', ')}
                  </li>
                ))}
              </ul>
              {hasProgram ? (
                <ConfirmButton className="btn-primary" confirmText="Erstat dit program?" onConfirm={() => use(p)}>
                  Brug programmet
                </ConfirmButton>
              ) : (
                <button className="btn-primary" onClick={() => use(p)}>
                  Brug programmet
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
