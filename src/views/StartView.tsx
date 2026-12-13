import { UnfinishedCard } from '../components/UnfinishedCard';
import { GymPicker } from '../components/GymPicker';
import { BackupCard } from '../components/BackupCard';
import { InstallCard } from '../components/InstallCard';
import { ForgottenCard } from '../components/ForgottenCard';
import { OnThisDayCard } from '../components/OnThisDayCard';
import { KeyLiftCards } from '../components/KeyLiftCards';
import { IntervalButton } from '../components/IntervalTimer';
import { QuickWorkoutButton } from '../components/QuickWorkoutSheet';
import { ActivityButton } from '../components/ActivitySheet';
import { RecoveryCard } from '../components/RecoveryCard';
import { SetTargetRings } from '../components/SetTargets';
import { StallCard } from '../components/StallCard';
import { StarterCard } from '../components/StarterCard';
import { WeekPlanCard } from '../components/TrainingDays';
import { ChallengeCard } from '../components/ChallengeCard';
import { ConfirmButton, Empty, Modal } from '../components/ui';
import {
  ARCHIVE_FOLDER,
  formatTemplateLine,
  groupTemplates,
  isFolderCollapsed,
  isBodyweight,
  nextInProgram,
  recordChanceText,
  supersetGroups,
  templateDurationEstimate,
  templateReady,
  templateRecordChanceList,
} from '../lib/logic';
import type { AppState } from '../lib/types';
import { RepRangeSheet } from '../components/RepRangeSheet';
import { MoveToFolderSheet, RenameFolderSheet } from '../components/TemplateFolderSheets';
import { ShareTemplateSheet } from '../components/ShareTemplateSheet';
import { PasteProgramButton } from '../components/PasteProgramSheet';
import { useMemo, useState } from 'react';
import { WorkoutDetail } from './HistoryView';
import type { Template } from '../lib/types';
import { useStore } from '../lib/store';

export function StartView({ onOpenWorkout, onOpenChallenges }: { onOpenWorkout: () => void; onOpenChallenges?: () => void }) {
  const { state, dispatch, exerciseById } = useStore();

  const start = (templateId?: string) => {
    dispatch({ type: 'START_WORKOUT', templateId, now: Date.now() });
    onOpenWorkout();
  };

  const next = state.active ? null : nextInProgram(state);
  const [openId, setOpenId] = useState<string | null>(null);
  const [repsFor, setRepsFor] = useState<string | null>(null);
  const repsTemplate = state.templates.find((t) => t.id === repsFor);
  const [folderFor, setFolderFor] = useState<string | null>(null);
  const folderTemplate = state.templates.find((t) => t.id === folderFor);
  const [renaming, setRenaming] = useState<string | null>(null);
  // "🔗 Del" (#799)
  const [shareFor, setShareFor] = useState<string | null>(null);
  const shareTemplate = state.templates.find((t) => t.id === shareFor);
  // "Sortér"-tilstand med Flyt op / Flyt ned (#520)
  const [sorting, setSorting] = useState(false);
  const openWorkout = state.history.find((w) => w.id === openId);
  // "Klar"-mærket vises kun når der er historik at regne på (#288)
  const hasHistory = state.history.some((w) => w.finishedAt);
  const now = Date.now();
  const summary = (t: Template) =>
    supersetGroups(t.exercises)
      .map((g) => {
        const names = g.map((e) => formatTemplateLine(exerciseById(e.exerciseId), e));
        return g.length > 1 ? `Supersæt: ${names.join(' + ')}` : names[0];
      })
      .join(', ');

  // Skabeloner uden mappe først, så mapperne og "Arkiv" sidst (#518)
  const groups = groupTemplates(state);
  const movableFolders = groups.flatMap((g) => (g.folder !== null && g.folder !== ARCHIVE_FOLDER ? [g.folder] : []));
  const canSort = state.templates.length > 1 || movableFolders.length > 1;
  const sortRow = (t: Template, i: number, list: Template[]) => (
    <article key={t.id} className="card sort-row" aria-label={`Skabelon ${t.name}`}>
      <span className="sort-name">{t.name}</span>
      <SortButtons
        name={t.name}
        first={i === 0}
        last={i === list.length - 1}
        onMove={(dir) => dispatch({ type: 'MOVE_TEMPLATE', templateId: t.id, dir })}
      />
    </article>
  );
  const templateCard = (t: Template) => (
    <article key={t.id} className="card" aria-label={`Skabelon ${t.name}`} data-template-id={t.id}>
      <header>
        <h3>
          {t.name}
          {hasHistory && templateReady(state, t.id, now) && (
            <span className="ready-badge" role="img" aria-label="Klar – trænes mest muskler, der er hvilede">
              Klar
            </span>
          )}
        </h3>
        <ConfirmButton className="btn-ghost small" confirmText="Slet?" onConfirm={() => dispatch({ type: 'DELETE_TEMPLATE', templateId: t.id })}>
          ✕
        </ConfirmButton>
      </header>
      <p className="muted">{summary(t)}</p>
      <TimeEstimate state={state} templateId={t.id} />
      <RecordChances state={state} template={t} />
      <div className="tpl-actions">
        <button className="btn-secondary small" disabled={!!state.active} onClick={() => start(t.id)}>
          Start {t.name}
        </button>
        <button className="btn-ghost small" aria-label={`Rediger reps i ${t.name}`} onClick={() => setRepsFor(t.id)}>
          Rediger reps
        </button>
      </div>
      {/* Mapper og arkiv (#519) */}
      <div className="tpl-folder-actions">
        <button className="btn-ghost small" aria-label={`Flyt ${t.name} til mappe`} onClick={() => setFolderFor(t.id)}>
          📁 Flyt til mappe
        </button>
        <button
          className="btn-ghost small"
          aria-label={t.archived ? `Hent ${t.name} fra arkiv` : `Arkivér ${t.name}`}
          onClick={() => dispatch({ type: 'ARCHIVE_TEMPLATE', templateId: t.id, archived: !t.archived })}
        >
          {t.archived ? 'Hent fra arkiv' : '🗄 Arkivér'}
        </button>
        <button className="btn-ghost small" aria-label={`Del ${t.name}`} onClick={() => setShareFor(t.id)}>
          🔗 Del
        </button>
      </div>
    </article>
  );

  return (
    <div className="page">
      <h1>Træning</h1>

      <UnfinishedCard />

      <GymPicker />

      <StarterCard />

      {next && (
        <section className="card next-up" aria-label="Næste i programmet">
          <header>
            <h2>Næste: {next.name}</h2>
            <button className="btn-ghost small" onClick={() => dispatch({ type: 'SKIP_PROGRAM' })}>
              Spring over
            </button>
          </header>
          <p className="muted">{summary(next)}</p>
          <TimeEstimate state={state} templateId={next.id} />
          <button className="btn-primary wide" onClick={() => start(next.id)}>
            Start {next.name}
          </button>
        </section>
      )}

      {state.active ? (
        <button className="btn-primary wide" onClick={onOpenWorkout}>
          Fortsæt: {state.active.name}
        </button>
      ) : (
        <button className={next ? 'btn-secondary wide' : 'btn-primary wide'} onClick={() => start()}>
          Start tom træning
        </button>
      )}

      {!state.active && <QuickWorkoutButton onStarted={onOpenWorkout} />}
      {!state.active && <IntervalButton />}
      <ActivityButton />

      {!state.active && <KeyLiftCards />}
      <WeekPlanCard />
      {onOpenChallenges && <ChallengeCard onOpen={onOpenChallenges} />}
      <SetTargetRings />
      {!state.active && <StallCard />}
      {!state.active && <BackupCard />}
      <InstallCard />
      {!state.active && <ForgottenCard onOpenWorkout={onOpenWorkout} />}
      {!state.active && <OnThisDayCard onOpen={setOpenId} />}

      <div className="section-head">
        <h2 className="section">Skabeloner</h2>
        <span className="section-tools">
        {!sorting && <PasteProgramButton />}
        {(sorting || canSort) && (
          <button
            className={sorting ? 'btn-secondary small' : 'btn-ghost small'}
            aria-label={sorting ? 'Færdig med at sortere' : 'Sortér skabeloner'}
            onClick={() => setSorting(!sorting)}
          >
            {sorting ? 'Færdig' : '↕ Sortér'}
          </button>
        )}
        </span>
      </div>
      {!state.templates.length && <Empty>Ingen skabeloner endnu. Gem en træning som skabelon fra Historik.</Empty>}
      {sorting &&
        groups.map((g) =>
          g.folder === null ? (
            g.templates.length > 0 && (
              <div className="cards sort-list" key="__none">
                {g.templates.map(sortRow)}
              </div>
            )
          ) : (
            <section className="tpl-folder" key={g.folder} aria-label={`Mappe ${g.folder}`}>
              <div className="sort-folder-head">
                <span className="tpl-folder-name">
                  {g.folder === ARCHIVE_FOLDER ? '🗄' : '📁'} {g.folder}
                </span>
                {g.folder !== ARCHIVE_FOLDER && (
                  <SortButtons
                    name={`mappen ${g.folder}`}
                    first={movableFolders.indexOf(g.folder) === 0}
                    last={movableFolders.indexOf(g.folder) === movableFolders.length - 1}
                    onMove={(dir) => dispatch({ type: 'MOVE_TEMPLATE_FOLDER', name: g.folder!, dir })}
                  />
                )}
              </div>
              {g.templates.length ? (
                <div className="cards sort-list">{g.templates.map(sortRow)}</div>
              ) : (
                <p className="muted tpl-folder-empty">Mappen er tom.</p>
              )}
            </section>
          ),
        )}
      {!sorting && groups.map((g) =>
        g.folder === null ? (
          g.templates.length > 0 && (
            <div className="cards" key="__none">
              {g.templates.map(templateCard)}
            </div>
          )
        ) : (
          <section className="tpl-folder" key={g.folder} aria-label={`Mappe ${g.folder}`}>
            <button
              className="tpl-folder-head"
              aria-expanded={!isFolderCollapsed(state, g.folder)}
              onClick={() => dispatch({ type: 'TOGGLE_TEMPLATE_FOLDER', name: g.folder! })}
            >
              <span aria-hidden="true">{isFolderCollapsed(state, g.folder) ? '▸' : '▾'}</span>
              <span className="tpl-folder-name">
                {g.folder === ARCHIVE_FOLDER ? '🗄' : '📁'} {g.folder} · {g.templates.length}
              </span>
            </button>
            {g.folder !== ARCHIVE_FOLDER && !isFolderCollapsed(state, g.folder) && (
              <div className="tpl-folder-tools">
                <button className="btn-ghost small" aria-label={`Omdøb mappen ${g.folder}`} onClick={() => setRenaming(g.folder)}>
                  Omdøb
                </button>
                <ConfirmButton
                  className="btn-ghost small"
                  confirmText="Slet mappen? Skabelonerne beholdes"
                  onConfirm={() => dispatch({ type: 'DELETE_TEMPLATE_FOLDER', name: g.folder! })}
                >
                  Slet mappe
                </ConfirmButton>
              </div>
            )}
            {!isFolderCollapsed(state, g.folder) &&
              (g.templates.length ? (
                <div className="cards">{g.templates.map(templateCard)}</div>
              ) : (
                <p className="muted tpl-folder-empty">Mappen er tom.</p>
              ))}
          </section>
        ),
      )}

      {!state.active && hasHistory && <RecoveryCard state={state} onOpenWorkout={setOpenId} />}
      {folderTemplate && <MoveToFolderSheet template={folderTemplate} onClose={() => setFolderFor(null)} />}
      {shareTemplate && <ShareTemplateSheet template={shareTemplate} onClose={() => setShareFor(null)} />}
      {renaming && <RenameFolderSheet folder={renaming} onClose={() => setRenaming(null)} />}
      {repsTemplate && <RepRangeSheet template={repsTemplate} onClose={() => setRepsFor(null)} />}
      {openWorkout && <WorkoutDetail w={openWorkout} onClose={() => setOpenId(null)} onOpenWorkout={onOpenWorkout} />}
    </div>
  );
}

/** "🏆 3 rekordchancer" på en skabelon (#418) – tryk for at se chancerne pr. øvelse */
function RecordChances({ state, template }: { state: AppState; template: Template }) {
  const { exerciseById } = useStore();
  const [open, setOpen] = useState(false);
  const unit = state.unit ?? 'kg';
  const show = !!state.showHints;
  const list = useMemo(
    () => (show ? templateRecordChanceList(state, template.id, unit) : []),
    // Genberegn kun når historikken eller skabelonen ændres
    [show, state.history, state.exercises, template, unit],
  );
  if (!list.length) return null;
  const label = list.length === 1 ? '1 rekordchance' : `${list.length} rekordchancer`;
  return (
    <>
      <button className="btn-ghost small tpl-chances" aria-label={`${label} i ${template.name}`} onClick={() => setOpen(true)}>
        🏆 {label}
      </button>
      {open && (
        <Modal title={`Rekordchancer: ${template.name}`} onClose={() => setOpen(false)}>
          <ul className="chance-list">
            {list.map(({ exerciseId, chance }) => (
              <li key={exerciseId}>
                <strong>{exerciseById(exerciseId)?.name ?? 'Ukendt øvelse'}:</strong>{' '}
                {recordChanceText(chance, isBodyweight(state, exerciseId), unit)}
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}

/** "⏱ ca. 55 min" på en skabelon (#280) – dæmpet når det kun er et skøn ud fra sæt og pauser */
function TimeEstimate({ state, templateId }: { state: AppState; templateId: string }) {
  const est = templateDurationEstimate(state, templateId);
  if (!est) return null;
  const guess = est.basis === 'estimate';
  return (
    <p
      className={guess ? 'tpl-time guess' : 'tpl-time'}
      aria-label={`Anslået tid ca. ${est.minutes} min${guess ? ' (skøn ud fra sæt og pause)' : ''}`}
      title={guess ? 'Skøn ud fra sæt og pause' : 'Gennemsnit af dine seneste træninger'}
    >
      ⏱ ca. {est.minutes} min
    </p>
  );
}

/** "Flyt op" / "Flyt ned" for a template or a folder in sort mode (#520) */
function SortButtons({ name, first, last, onMove }: { name: string; first: boolean; last: boolean; onMove: (dir: -1 | 1) => void }) {
  return (
    <span className="sort-buttons">
      <button className="btn-ghost small" aria-label={`Flyt ${name} op`} disabled={first} onClick={() => onMove(-1)}>
        ↑
      </button>
      <button className="btn-ghost small" aria-label={`Flyt ${name} ned`} disabled={last} onClick={() => onMove(1)}>
        ↓
      </button>
    </span>
  );
}
