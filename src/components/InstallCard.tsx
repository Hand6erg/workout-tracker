import { useEffect, useState } from 'react';
import { installHelp, showInstallCard } from '../lib/logic';
import { openInstallPrompt, useInstallPlatform } from '../lib/pwaInstall';
import { useStore } from '../lib/store';
import { InstallGuideSheet } from './InstallGuideSheet';

/** "Installér Løft" på startskærmen (#511): kun i en browserfane på telefonen */
export function InstallCard() {
  const { state, dispatch } = useStore();
  const platform = useInstallPlatform();
  const [menuHint, setMenuHint] = useState(false);
  const [guide, setGuide] = useState(false);

  // Husk hvilke dage appen er åbnet – en ny bruger ser kortet fra anden dag (#510)
  useEffect(() => {
    dispatch({ type: 'APP_OPENED', now: Date.now() });
  }, [dispatch]);

  if (state.active || !showInstallCard(state, platform, Date.now())) return null;
  return (
    <section className="card backup-card install-card" aria-label="Installér Løft">
      <h2>📲 Installér Løft</h2>
      <p className="muted">Åbner som en rigtig app, i fuld skærm og med dine data mere sikre.</p>
      {menuHint && <p className="install-hint">Åbn browserens menu (⋮) og vælg Installér app.</p>}
      <div className="backup-actions">
        <button
          className="btn-primary"
          onClick={async () => {
            if (installHelp(platform) === 'guide') setGuide(true);
            else if (!(await openInstallPrompt())) setMenuHint(true);
          }}
        >
          Installér
        </button>
        <button className="btn-ghost" onClick={() => dispatch({ type: 'DISMISS_INSTALL', now: Date.now() })}>
          Ikke nu
        </button>
      </div>
      {guide && <InstallGuideSheet onClose={() => setGuide(false)} />}
    </section>
  );
}
