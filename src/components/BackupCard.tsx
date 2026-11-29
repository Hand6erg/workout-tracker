import { backupReminder, backupReminderText } from '../lib/logic';
import { downloadBackup } from '../lib/download';
import { useStore } from '../lib/store';

/** Backup-påmindelse på startskærmen (#405): når træningerne kun findes på denne telefon */
export function BackupCard() {
  const { state, dispatch, account } = useStore();
  const reminder = backupReminder(state, Date.now(), !!account);
  if (!reminder) return null;
  return (
    <section className="card backup-card" aria-label="Backup-påmindelse">
      <h2>💾 {backupReminderText(reminder.workouts)}</h2>
      <p className="muted">En backup-fil sikrer dem, hvis telefonen bliver væk eller browseren ryddes.</p>
      <div className="backup-actions">
        <button
          className="btn-primary"
          onClick={() => {
            downloadBackup(state);
            dispatch({ type: 'BACKUP_TAKEN', now: Date.now() });
          }}
        >
          Tag backup
        </button>
        <button className="btn-ghost" onClick={() => dispatch({ type: 'SNOOZE_BACKUP', now: Date.now() })}>
          Ikke nu
        </button>
      </div>
    </section>
  );
}
