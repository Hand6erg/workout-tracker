import { Modal } from './ui';

/** Del-ikonet fra Safari, tegnet enkelt: en kasse med en pil op */
function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" />
      <path d="M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}

/** "Føj til hjemmeskærm": en firkant med et plus */
function AddIcon() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}

/** iPhone-guide i 2 trin (#512) – Safari har ingen installér-knap */
export function InstallGuideSheet({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Installér på iPhone"
      onClose={onClose}
      footer={
        <button className="btn-primary" onClick={onClose}>
          Forstået
        </button>
      }
    >
      <p className="muted">Safari har ingen installér-knap, men det tager kun to tryk:</p>
      <ol className="install-steps">
        <li>
          <span className="install-step-icon">
            <ShareIcon />
          </span>
          <span>
            <strong>1. Tryk på Del-knappen ⬆︎ nederst</strong>
            <small className="muted">Firkanten med pilen op i Safaris værktøjslinje</small>
          </span>
        </li>
        <li>
          <span className="install-step-icon">
            <AddIcon />
          </span>
          <span>
            <strong>2. Vælg 'Føj til hjemmeskærm'</strong>
            <small className="muted">Rul lidt ned i menuen, hvis du ikke kan se den</small>
          </span>
        </li>
      </ol>
      <p className="muted">Herefter åbner Løft fra sit eget ikon, i fuld skærm.</p>
    </Modal>
  );
}
