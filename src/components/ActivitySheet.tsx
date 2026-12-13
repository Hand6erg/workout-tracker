import { useEffect, useState } from 'react';
import {
  ACTIVITY_INFO,
  ACTIVITY_KINDS,
  ACTIVITY_NOTE_MAX,
  ACTIVITY_QUICK_MINUTES,
  activityLine,
  activityStartFromDate,
  dateInputValue,
  parseActivityMinutes,
  uid,
} from '../lib/logic';
import { useStore } from '../lib/store';
import type { Activity, ActivityKind } from '../lib/types';
import { ConfirmButton, Modal } from './ui';

/** "+ Anden aktivitet" på startskærmen (#805): en løbetur, gåtur, fodbold … på få sekunder */
export function ActivityButton() {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => {
    if (!saved) return;
    const t = window.setTimeout(() => setSaved(null), 4000);
    return () => window.clearTimeout(t);
  }, [saved]);
  return (
    <>
      <button className="btn-secondary wide" onClick={() => setOpen(true)}>
        + Anden aktivitet
      </button>
      {saved && (
        <p className="activity-saved" role="status">
          ✓ Gemt: {saved}
        </p>
      )}
      {open && (
        <ActivitySheet
          onClose={() => setOpen(false)}
          onSaved={(line) => {
            setOpen(false);
            setSaved(line);
          }}
        />
      )}
    </>
  );
}

/** Ny aktivitet (#805), eller ret/slet en gemt aktivitet fra Historik (#806) */
export function ActivitySheet({ activity, onClose, onSaved }: { activity?: Activity; onClose: () => void; onSaved: (line: string) => void }) {
  const { dispatch } = useStore();
  const [kind, setKind] = useState<ActivityKind>(activity?.kind ?? 'løb');
  const [minutes, setMinutes] = useState(activity ? String(activity.minutes) : '');
  const [date, setDate] = useState(() => dateInputValue(activity?.startedAt ?? Date.now()));
  const [note, setNote] = useState(activity?.note ?? '');
  const mins = parseActivityMinutes(minutes);
  // Uændret dato bevarer det gemte tidspunkt
  const startedAt = activity && date === dateInputValue(activity.startedAt) ? activity.startedAt : activityStartFromDate(date, Date.now());
  const canSave = mins !== null && startedAt !== null;

  const save = () => {
    if (mins === null || startedAt === null) return;
    const fields = { kind, startedAt, minutes: mins, note: note.trim() || undefined };
    if (activity) dispatch({ type: 'EDIT_ACTIVITY', activityId: activity.id, ...fields });
    else dispatch({ type: 'ADD_ACTIVITY', id: uid(), ...fields });
    onSaved(activityLine({ kind, minutes: mins }));
  };

  return (
    <Modal
      title={activity ? 'Ret aktivitet' : 'Anden aktivitet'}
      onClose={onClose}
      footer={
        <>
          <button className="btn-primary wide" disabled={!canSave} onClick={save}>
            Gem
          </button>
          {activity && (
            <ConfirmButton
              className="btn-danger wide"
              confirmText="Tryk igen for at slette"
              onConfirm={() => {
                dispatch({ type: 'DELETE_ACTIVITY', activityId: activity.id });
                onClose();
              }}
            >
              Slet aktivitet
            </ConfirmButton>
          )}
        </>
      }
    >
      <div className="activity-kinds" role="group" aria-label="Slags aktivitet">
        {ACTIVITY_KINDS.map((k) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {ACTIVITY_INFO[k].icon} {ACTIVITY_INFO[k].name}
          </button>
        ))}
      </div>
      <label className="field">
        Minutter
        <input inputMode="numeric" value={minutes} placeholder="Fx 30" onChange={(e) => setMinutes(e.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="Hurtigvalg minutter">
        {ACTIVITY_QUICK_MINUTES.map((m) => (
          <button key={m} className={`chip ${mins === m ? 'on' : ''}`} aria-label={`${m} minutter`} onClick={() => setMinutes(String(m))}>
            {m} min
          </button>
        ))}
      </div>
      <label className="field">
        Dato
        <input type="date" value={date} max={dateInputValue(Date.now())} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="field">
        Note (valgfri)
        <input value={note} maxLength={ACTIVITY_NOTE_MAX} placeholder="Fx rolig tur med hunden" onChange={(e) => setNote(e.target.value)} />
      </label>
    </Modal>
  );
}
