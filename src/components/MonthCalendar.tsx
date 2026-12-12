import { useMemo, useState } from 'react';
import { ACTIVITY_INFO, BREAK_INFO, activityDays, breakDayLine, breakOnDay, canAddPastOnDay, monthRecap, recordDayCount, recordDays, trainingDays } from '../lib/logic';
import type { TrainingBreak } from '../lib/types';
import { useStore } from '../lib/store';
import { MonthRecapStats } from './MonthRecap';
import { Empty, Modal } from './ui';

const WEEKDAYS = ['M', 'T', 'O', 'T', 'F', 'L', 'S'];
const monthFmt = new Intl.DateTimeFormat('da-DK', { month: 'long', year: 'numeric' });
const dayFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long' });

/** Månedskalender: dage med træning er markeret og kan åbnes */
export function MonthCalendar({
  onOpen,
  onOpenActivity,
  onAddPast,
}: {
  onOpen: (workoutId: string) => void;
  onOpenActivity?: (activityId: string) => void;
  /** Add a past workout on an empty day before today (#639); gets the start of that day */
  onAddPast?: (dayStart: number) => void;
}) {
  const { state } = useStore();
  const now = new Date();
  const [offset, setOffset] = useState(0);
  const [recapOpen, setRecapOpen] = useState(false);
  const [shownBreak, setShownBreak] = useState<{ day: number; brk: TrainingBreak } | null>(null);
  // Empty day picked in the calendar (#639): shows "+ Tilføj træning denne dag" under the grid
  const [pickedDay, setPickedDay] = useState<number | null>(null);
  // "Kun rekorddage" (#667): dims the other training days; only remembered while the screen is open
  const [onlyRecords, setOnlyRecords] = useState(false);
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const year = first.getFullYear();
  const month = first.getMonth();
  const days = trainingDays(state, year, month);
  // Andre aktiviteter (#806) med deres eget lille ikon
  const acts = activityDays(state, year, month);
  // Dage med nye rekorder (#667)
  const recs = useMemo(() => recordDays(state, year, month), [state, year, month]);
  const recDays = recordDayCount(recs);
  const count = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // mandag først
  const name = (id: string) => state.history.find((w) => w.id === id)?.name ?? 'Træning';
  const isToday = (d: number) => offset === 0 && d === now.getDate();
  const title = monthFmt.format(first);
  const total = Object.values(days).reduce((n, ids) => n + ids.length, 0);

  return (
    <section className="card calendar" aria-label={`Kalender ${title}`}>
      <header>
        <button className="btn-ghost small" aria-label="Forrige måned" onClick={() => {
            setOffset(offset - 1);
            setShownBreak(null);
            setPickedDay(null);
          }}>
          ‹
        </button>
        <h3 className="cap">{title}</h3>
        <button className="btn-ghost small" aria-label="Næste måned" disabled={offset >= 0} onClick={() => {
            setOffset(offset + 1);
            setShownBreak(null);
            setPickedDay(null);
          }}>
          ›
        </button>
      </header>
      <div className="cal-grid">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="cal-wd" aria-hidden>
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const d = i + 1;
          const ids = days[d];
          const date = new Date(year, month, d);
          const brk = breakOnDay(state, date.getTime());
          const brkName = brk ? BREAK_INFO[brk.kind].name : '';
          const cls = `cal-day ${isToday(d) ? 'today' : ''}${brk ? ` brk brk-${brk.kind}` : ''}`;
          const dayActs = acts[d];
          const actText = dayActs ? dayActs.map((a) => `${ACTIVITY_INFO[a.kind].name} ${a.minutes} min`).join(', ') : '';
          const rec = recs[d] ?? 0;
          const icon = (
            <>
              {rec > 0 && (
                <span className="cal-rec-icon" aria-hidden>
                  🏆
                </span>
              )}
              {brk && (
                <span className="cal-brk-icon" aria-hidden>
                  {BREAK_INFO[brk.kind].icon}
                </span>
              )}
              {dayActs && (
                <span className="cal-act-icon" aria-hidden>
                  {ACTIVITY_INFO[dayActs[0].kind].icon}
                </span>
              )}
            </>
          );
          if (ids)
            return (
              <button
                key={d}
                className={`${cls} on${rec ? ' rec' : ''}${onlyRecords && !rec ? ' dim' : ''}`}
                aria-label={`${dayFmt.format(date)}: ${ids.map(name).join(', ')}${actText ? `, ${actText}` : ''}${brk ? ` (${brkName})` : ''}${rec ? ` – ${rec === 1 ? '1 rekord' : `${rec} rekorder`}` : ''}`}
                onClick={() => onOpen(ids[0])}
              >
                {d}
                {icon}
              </button>
            );
          if (dayActs)
            return (
              <button
                key={d}
                className={`${cls} act`}
                aria-label={`${dayFmt.format(date)}: ${actText}${brk ? ` (${brkName})` : ''}`}
                onClick={() => onOpenActivity?.(dayActs[0].id)}
              >
                {d}
                {icon}
              </button>
            );
          const canAdd = !!onAddPast && canAddPastOnDay(date.getTime(), now.getTime());
          if (brk)
            return (
              <button
                key={d}
                className={cls}
                aria-label={`${dayFmt.format(date)}: ${brkName}`}
                aria-pressed={shownBreak?.day === d}
                onClick={() => {
                  const on = shownBreak?.day !== d;
                  setShownBreak(on ? { day: d, brk } : null);
                  setPickedDay(on && canAdd ? d : null);
                }}
              >
                {d}
                {icon}
              </button>
            );
          if (canAdd)
            return (
              <button
                key={d}
                className={`${cls} empty`}
                aria-label={`${dayFmt.format(date)}: ingen træning`}
                aria-pressed={pickedDay === d}
                onClick={() => {
                  setShownBreak(null);
                  setPickedDay(pickedDay === d ? null : d);
                }}
              >
                {d}
              </button>
            );
          return (
            <span key={d} className={cls}>
              {d}
            </span>
          );
        })}
      </div>
      {shownBreak && (
        <p className="cal-brk-line" role="status">
          {breakDayLine(shownBreak.brk)}
        </p>
      )}
      {pickedDay !== null && onAddPast && (
        <button className="btn-secondary wide cal-add-past" onClick={() => onAddPast(new Date(year, month, pickedDay).getTime())}>
          + Tilføj træning denne dag
        </button>
      )}
      <p className="muted cal-count">
        {total === 1 ? '1 træning' : `${total} træninger`} i {title.split(' ')[0]}
      </p>
      {recDays > 0 && (
        <div className="cal-rec-row">
          <span className="cal-rec-line">
            <span aria-hidden>🏆</span> {recDays === 1 ? '1 rekorddag' : `${recDays} rekorddage`} i {title.split(' ')[0]}
          </span>
          <button className={`chip small${onlyRecords ? ' on' : ''}`} aria-pressed={onlyRecords} onClick={() => setOnlyRecords(!onlyRecords)}>
            Kun rekorddage
          </button>
        </div>
      )}
      <button className="btn-secondary wide recap-open" onClick={() => setRecapOpen(true)}>
        <span aria-hidden>📅</span> Se månedens opsummering
      </button>
      {recapOpen && <RecapDialog year={year} month={month} title={title} onClose={() => setRecapOpen(false)} />}
    </section>
  );
}

/** Opsummeringen for den måned, kalenderen viser (#170) */
function RecapDialog({ year, month, title, onClose }: { year: number; month: number; title: string; onClose: () => void }) {
  const { state } = useStore();
  const r = monthRecap(state, year, month);
  const name = title.charAt(0).toUpperCase() + title.slice(1);
  return (
    <Modal title={`Opsummering ${name}`} onClose={onClose}>
      {r.workouts ? <MonthRecapStats r={r} /> : <Empty>Ingen træninger i denne måned</Empty>}
    </Modal>
  );
}
