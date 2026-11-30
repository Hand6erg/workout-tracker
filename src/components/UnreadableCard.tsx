import { download } from '../lib/download';
import { unreadableText } from '../lib/logic';
import { useStore } from '../lib/store';
import { ConfirmButton } from './ui';

/** Gemte data, der ikke kunne læses, er gemt som kopi – her kan de hentes som fil (#616) */
export function UnreadableCard() {
  const { unreadable, forgetUnreadable } = useStore();
  if (!unreadable.length) return null;
  return (
    <div className="unreadable-wrap">
      {unreadable.map((u, i) => (
        <section key={u.key ?? 'unsaved'} className="card unreadable-card" aria-label="Ulæselige data">
          <h2>⚠️ {unreadableText(u.raw)}</h2>
          <p className="muted">
            {u.key
              ? 'Vi har gemt en kopi, så intet er tabt. Hent kopien som fil og gem den – den kan senere indlæses under Profil → Gendan backup.'
              : 'Der var ikke plads til en kopi, så appen gemmer ikke noget, før du har hentet dine data som fil.'}
          </p>
          <div className="backup-actions">
            <button
              className="btn-primary"
              onClick={() => {
                const stamp = new Date().toISOString().slice(0, 10);
                download(`loeft-gemte-data-${stamp}${unreadable.length > 1 ? `-${i + 1}` : ''}.json`, u.raw, 'application/json');
              }}
            >
              Hent kopien
            </button>
            <ConfirmButton className="btn-ghost" confirmText="Tryk igen for at slette" onConfirm={() => forgetUnreadable(u)}>
              Slet kopien
            </ConfirmButton>
          </div>
        </section>
      ))}
    </div>
  );
}
