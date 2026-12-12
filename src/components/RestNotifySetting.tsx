import { useState } from 'react';
import { restNotifyHint, sampleRestNotification, type NotifyPermission } from '../lib/logic';
import { notifyPermission, requestNotifyPermission, showNotification } from '../lib/notify';
import { currentInstallPlatform } from '../lib/pwaInstall';
import { useStore } from '../lib/store';

/** "Besked på låseskærmen, når pausen er slut" (#884): switch with permission request, hint and "Test besked" */
export function RestNotifySetting() {
  const { state, dispatch } = useStore();
  const [permission, setPermission] = useState<NotifyPermission>(() => notifyPermission());
  const [asking, setAsking] = useState(false);
  const hint = restNotifyHint(permission, currentInstallPlatform());
  const on = state.restNotify === true && permission === 'granted';

  const toggle = async (checked: boolean) => {
    if (!checked) {
      dispatch({ type: 'SET_REST_NOTIFY', on: false });
      return;
    }
    setAsking(true);
    const p = await requestNotifyPermission();
    setAsking(false);
    setPermission(p);
    dispatch({ type: 'SET_REST_NOTIFY', on: p === 'granted' });
  };

  return (
    <div className="rest-notify-setting">
      <label className="toggle">
        <input
          type="checkbox"
          checked={on}
          disabled={asking || permission === 'unsupported' || permission === 'denied'}
          onChange={(e) => void toggle(e.target.checked)}
        />
        Besked på låseskærmen, når pausen er slut
      </label>
      {!on && !hint && (
        <p className="muted rest-global-note">Så kan du se, at pausen er slut, selv når telefonen er låst. Browseren spørger om lov første gang.</p>
      )}
      {hint && (
        <p className="muted rest-global-note" role="note">
          {hint}
        </p>
      )}
      {on && (
        <p className="muted rest-global-note">Nogle telefoner (især iPhone) kan forsinke beskeden, mens appen ligger i baggrunden.</p>
      )}
      {on && (
        <button type="button" className="btn-ghost small" onClick={() => void showNotification(sampleRestNotification())}>
          🔔 Test besked
        </button>
      )}
    </div>
  );
}
