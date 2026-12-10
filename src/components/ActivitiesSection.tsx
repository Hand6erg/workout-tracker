import { recentActivities, recentActivitiesLine } from '../lib/logic';
import { useStore } from '../lib/store';

/** "Andre aktiviteter" i Profil (#807): tæl aktiviteter med i ugemål og stime, og de seneste 4 uger */
export function ActivitiesSection() {
  const { state, dispatch } = useStore();
  const recent = recentActivities(state, Date.now());
  return (
    <section aria-label="Andre aktiviteter">
      <h2 className="section">Andre aktiviteter</h2>
      <p className="muted activities-recent">{recentActivitiesLine(recent)}</p>
      <label className="toggle">
        <input
          type="checkbox"
          checked={state.activitiesCount === true}
          onChange={(e) => dispatch({ type: 'SET_ACTIVITIES_COUNT', on: e.target.checked })}
        />
        Tæl aktiviteter med i ugemål og stime
      </label>
      <p className="muted small-print">
        Løb, gåture, fodbold og andet tæller som en træning i ugemålet og ugeplanen – men aldrig i volumen eller rekorder.
      </p>
    </section>
  );
}
