import { forgottenNudge } from '../lib/logic';
import { useStore } from '../lib/store';

/** "Du har ikke lavet … i 5 uger" på startskærmen (#452): en tidligere fast øvelse, der er gået i glemmebogen */
export function ForgottenCard({ onOpenWorkout }: { onOpenWorkout: () => void }) {
  const { state, dispatch, exerciseById } = useStore();
  const now = Date.now();
  const nudge = forgottenNudge(state, now);
  if (!nudge) return null;
  const name = exerciseById(nudge.exerciseId)?.name ?? 'en øvelse';
  return (
    <section className="card forgotten-card" aria-label="Ikke trænet længe">
      <p>
        🕰️ Du har ikke lavet <strong>{name}</strong> i {nudge.weeksAgo} uger
      </p>
      <div className="forgotten-actions">
        <button
          className="btn-secondary small"
          onClick={() => {
            dispatch({ type: 'START_WORKOUT', now: Date.now(), exerciseIds: [nudge.exerciseId] });
            onOpenWorkout();
          }}
        >
          Træn den nu
        </button>
        <button
          className="btn-ghost small"
          aria-label={`Skjul ${name} i 2 uger`}
          onClick={() => dispatch({ type: 'SNOOZE_FORGOTTEN', exerciseId: nudge.exerciseId, now: Date.now() })}
        >
          Skjul
        </button>
      </div>
    </section>
  );
}
