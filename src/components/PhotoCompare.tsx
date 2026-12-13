import { useState } from 'react';
import {
  PHOTO_POSES,
  PHOTO_POSE_NAMES,
  bodyWeightOnPhotoDay,
  defaultComparePair,
  photoCompareText,
  photoDays,
  toDisplay,
  type PhotoPose,
} from '../lib/logic';
import type { ProgressPhoto } from '../lib/photos';
import { useStore, useUnit } from '../lib/store';
import { BlobImage } from './BlobImage';
import { Modal } from './ui';

const dayFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
const dec = (n: number) => String(n).replace('.', ',');

/** Kan "Sammenlign" bruges? Mindst én stilling har fotos fra to forskellige dage (#497) */
export function canComparePhotos(photos: ProgressPhoto[]): boolean {
  return PHOTO_POSES.some((p) => defaultComparePair(photos, p));
}

/** "Sammenlign" (#497): to fotos af samme stilling side om side, med dato, vægt og forskel */
export function PhotoCompare({ photos, onClose }: { photos: ProgressPhoto[]; onClose: () => void }) {
  const { state } = useStore();
  const unit = useUnit();
  const [pose, setPose] = useState<PhotoPose>(() => PHOTO_POSES.find((p) => defaultComparePair(photos, p)) ?? 'front');
  const pair = defaultComparePair(photos, pose);
  const [picked, setPicked] = useState<{ pose: PhotoPose; before: number; after: number } | null>(null);
  // Dagene for stillingen, nyeste først; for hver dag bruges dagens sidste foto
  const days = photoDays(photos.filter((p) => p.pose === pose)).map((d) => ({ day: d.day, photo: d.photos[d.photos.length - 1] }));
  const choice = picked?.pose === pose ? picked : pair ? { pose, before: days.length - 1, after: 0 } : null;

  const kg = (date: number) => bodyWeightOnPhotoDay(state, date);
  const weightText = (k: number | undefined) => (k === undefined ? 'Ingen vejning' : `${dec(Math.round(toDisplay(k, unit) * 10) / 10)} ${unit}`);
  const delta = (d: number) => {
    const v = Math.round(toDisplay(Math.abs(d), unit) * 10) / 10;
    return `${v === 0 ? '±' : d > 0 ? '+' : '−'}${dec(v)} ${unit}`;
  };

  const side = (which: 'before' | 'after', label: string) => {
    if (!choice) return null;
    const idx = choice[which];
    const photo = days[idx]?.photo;
    if (!photo) return null;
    return (
      <figure className="compare-side">
        <BlobImage blob={photo.blob} alt={`${label}: ${PHOTO_POSE_NAMES[pose]}, ${dayFmt.format(photo.date)}`} />
        <figcaption>
          <select
            aria-label={`Dato ${label.toLowerCase()}`}
            value={idx}
            onChange={(e) => setPicked({ ...choice, pose, [which]: Number(e.target.value) })}
          >
            {days.map((d, i) => (
              <option key={d.day} value={i}>
                {dayFmt.format(d.day)}
              </option>
            ))}
          </select>
          <small>{weightText(kg(photo.date))}</small>
        </figcaption>
      </figure>
    );
  };

  const before = choice ? days[choice.before]?.photo : undefined;
  const after = choice ? days[choice.after]?.photo : undefined;
  const [a, b] = before && after && before.date > after.date ? [after, before] : [before, after];

  return (
    <Modal title="Sammenlign fotos" onClose={onClose}>
      <div className="seg" role="group" aria-label="Stilling">
        {PHOTO_POSES.map((p) => (
          <button key={p} aria-pressed={pose === p} disabled={!defaultComparePair(photos, p)} onClick={() => setPose(p)}>
            {PHOTO_POSE_NAMES[p]}
          </button>
        ))}
      </div>
      {choice ? (
        <>
          <div className="compare-grid">
            {side('before', 'Før')}
            {side('after', 'Efter')}
          </div>
          {a && b && (
            <p className="compare-diff" aria-label="Forskel">
              {photoCompareText({ date: a.date, kg: kg(a.date) }, { date: b.date, kg: kg(b.date) }, delta)}
            </p>
          )}
        </>
      ) : (
        <p className="muted">Tag fotos af denne stilling på to forskellige dage for at sammenligne.</p>
      )}
    </Modal>
  );
}
