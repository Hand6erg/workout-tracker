import { Modal, ConfirmButton } from './ui';
import { TRASH_DAYS, TRASH_KIND_LABEL, trashItemName, trashItemText, trashNewestFirst } from '../lib/logic';
import { useStore } from '../lib/store';

/** "Papirkurv" (#659): deleted workouts, templates and measurements with "Gendan" and "Slet for altid" */
export function TrashSheet({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useStore();
  const items = trashNewestFirst(state);
  const now = Date.now();
  return (
    <Modal title="Papirkurv" onClose={onClose}>
      {items.length === 0 ? (
        <p className="muted trash-empty">Papirkurven er tom</p>
      ) : (
        <>
          <p className="muted">Slettede ting ligger her i {TRASH_DAYS} dage, før de forsvinder for altid.</p>
          <ul className="trash-list" aria-label="Slettede ting">
            {items.map((t) => {
              const label = `${TRASH_KIND_LABEL[t.kind]}: ${trashItemName(t)}`;
              return (
                <li key={t.id} className="card trash-item" aria-label={label}>
                  <div className="muted trash-kind">{TRASH_KIND_LABEL[t.kind]}</div>
                  <div>{trashItemText(t, now)}</div>
                  <div className="trash-actions">
                    <button className="btn-secondary small" aria-label={`Gendan ${label}`} onClick={() => dispatch({ type: 'RESTORE_FROM_TRASH', id: t.id })}>
                      Gendan
                    </button>
                    <ConfirmButton className="btn-ghost small" confirmText="Tryk igen for at slette" onConfirm={() => dispatch({ type: 'DELETE_FROM_TRASH', id: t.id })}>
                      <span aria-label={`Slet for altid: ${label}`}>Slet for altid</span>
                    </ConfirmButton>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="trash-empty-all">
            <ConfirmButton confirmText="Tryk igen for at tømme" onConfirm={() => dispatch({ type: 'EMPTY_TRASH' })}>
              Tøm papirkurv
            </ConfirmButton>
          </div>
        </>
      )}
    </Modal>
  );
}
