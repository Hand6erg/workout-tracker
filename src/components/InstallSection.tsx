import { useState } from 'react';
import { installHelp } from '../lib/logic';
import { openInstallPrompt, useInstallPlatform } from '../lib/pwaInstall';
import { InstallGuideSheet } from './InstallGuideSheet';

/** "Installér som app" i Profil (#512): åbner den rigtige hjælp når som helst */
export function InstallSection() {
  const help = installHelp(useInstallPlatform());
  const [guide, setGuide] = useState(false);
  const [menuHint, setMenuHint] = useState(false);

  if (help === 'installed') {
    return (
      <>
        <p className="theme-setting install-done" role="status">
          ✓ Løft kører som app
        </p>
        <p className="muted install-tip">Tip: Hold Løft-ikonet nede på hjemmeskærmen for at starte en træning direkte</p>
      </>
    );
  }
  return (
    <div className="theme-setting">
      <button
        className="btn-secondary"
        onClick={async () => {
          if (help === 'guide') setGuide(true);
          else if (!(await openInstallPrompt())) setMenuHint(true);
        }}
      >
        📲 Installér som app
      </button>
      {menuHint && <p className="install-hint">Åbn browserens menu (⋮) og vælg Installér app.</p>}
      {guide && <InstallGuideSheet onClose={() => setGuide(false)} />}
    </div>
  );
}
