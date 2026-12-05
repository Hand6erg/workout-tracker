import { challengePace, challengeProgress, challengeProgressLabel, runningChallenges } from '../lib/logic';
import { useStore } from '../lib/store';
import { challengeCount, challengeName } from './ChallengesSection';

/** Kørende udfordringer på startskærmen (#542): fremskridt, dage tilbage og tempoet der skal til */
export function ChallengeCard({ onOpen }: { onOpen: () => void }) {
  const { state } = useStore();
  const now = Date.now();
  const running = runningChallenges(state, now);
  if (!running.length) return null;
  return (
    <section className="challenge-cards" aria-label="Udfordring">
      {running.map((c) => {
        const name = challengeName(state, c);
        const p = challengeProgress(state, c, now);
        return (
          // Hele kortet kan trykkes på; knappen nederst gør det samme for tastatur og skærmlæser
          <div key={c.id} className="card challenge-card" role="group" aria-label={`Udfordring: ${name}`} onClick={onOpen}>
            <span className="row-between">
              <strong>🏁 {name}</strong>
              <span className="muted">{challengeCount(c, p.done)}</span>
            </span>
            <span
              className="goal-bar"
              role="progressbar"
              aria-label={challengeProgressLabel(c, p.done)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={p.percent}
            >
              <span style={{ width: `${p.percent}%` }} />
            </span>
            <small className="muted">
              {p.daysLeft} {p.daysLeft === 1 ? 'dag' : 'dage'} tilbage · {challengePace(state, c, now)}
            </small>
            <button className="btn-ghost small challenge-open" onClick={(e) => (e.stopPropagation(), onOpen())}>
              Se udfordringer ›
            </button>
          </div>
        );
      })}
    </section>
  );
}
