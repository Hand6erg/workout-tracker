import { Modal } from './ui';
import { useStore } from '../lib/store';
import { pastStartOnDay } from '../lib/logic';

/** "+ Tilføj tidligere træning" (#638): pick an empty workout or a template, then the editor opens */
export function PastWorkoutSheet({ onClose, onPicked, day }: { onClose: () => void; onPicked: () => void; /** Pre-filled day from the calendar (#639) */ day?: number }) {
  const { state, dispatch } = useStore();
  const templates = state.templates.filter((t) => !t.archived);
  const pick = (templateId?: string) => {
    const now = Date.now();
    dispatch({ type: 'NEW_PAST_WORKOUT', now, ...(templateId ? { templateId } : {}), ...(day !== undefined ? { startedAt: pastStartOnDay(day, now) } : {}) });
    onPicked();
  };
  return (
    <Modal title="Tilføj tidligere træning" onClose={onClose}>
      <p className="muted">Glemte du at logge en træning? Vælg hvad du lavede – dato og tid kan rettes bagefter.</p>
      <div className="past-picks" role="group" aria-label="Vælg træning">
        <button className="btn-secondary wide" onClick={() => pick()}>
          Tom træning
        </button>
        {templates.map((t) => (
          <button key={t.id} className="btn-secondary wide" onClick={() => pick(t.id)}>
            {t.name}
          </button>
        ))}
      </div>
    </Modal>
  );
}
