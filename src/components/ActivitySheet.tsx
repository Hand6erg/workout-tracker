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
import type { ActivityKind } from '../lib/types';
import { Modal } from './ui';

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

function ActivitySheet({ onClose, onSaved }: { onClose: () => void; onSaved: (line: string) => void }) {
  const { dispatch } = useStore();
  const [kind, setKind] = useState<ActivityKind>('løb');
  const [minutes, setMinutes] = useState('');
  const [date, setDate] = useState(() => dateInputValue(Date.now()));
  const [note, setNote] = useState('');
  const mins = parseActivityMinutes(minutes);
  const startedAt = activityStartFromDate(date, Date.now());
  const canSave = mins !== null && startedAt !== null;

  const save = () => {
    if (mins === null || startedAt === null) return;
    dispatch({ type: 'ADD_ACTIVITY', id: uid(), kind, startedAt, minutes: mins, note: note.trim() || undefined });
    onSaved(activityLine({ kind, minutes: mins }));
  };

  return (
    <Modal
      title="Anden aktivitet"
      onClose={onClose}
      footer={
        <button className="btn-primary wide" disabled={!canSave} onClick={save}>
          Gem
        </button>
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
