import { onThisDay, onThisDayText } from '../lib/logic';
import { useStore } from '../lib/store';

/** "📅 På denne dag" på startskærmen (#673): træningen fra for et år eller en måned siden, sammenlignet med nu */
export function OnThisDayCard({ onOpen }: { onOpen: (workoutId: string) => void }) {
  const { state, dispatch, exerciseById } = useStore();
  const match = onThisDay(state, Date.now());
  if (!match) return null;
  const name = exerciseById(match.exerciseId)?.name ?? 'Ukendt øvelse';
  const date = new Date(match.date).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <section className="card on-this-day" aria-label="På denne dag">
      <button className="on-this-day-open" aria-label={`Åbn ${match.name} fra ${date}`} onClick={() => onOpen(match.workoutId)}>
        <span className="on-this-day-head">
          📅 På denne dag · <strong>{match.name}</strong> · {date}
        </span>
        <span className="on-this-day-line">{onThisDayText(match, name, state.unit ?? 'kg')}</span>
      </button>
      <button
        className="btn-ghost small"
        aria-label="Skjul På denne dag"
        onClick={() => dispatch({ type: 'HIDE_ON_THIS_DAY', workoutId: match.workoutId })}
      >
        Skjul
      </button>
    </section>
  );
}
