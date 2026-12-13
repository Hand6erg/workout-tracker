import { useCallback, useEffect, useRef, useState } from 'react';
import { PHOTO_POSES, PHOTO_POSE_NAMES, bodyWeightOnPhotoDay, photoDays, toDisplay, type PhotoPose } from '../lib/logic';
import { PHOTOS_CHANGED, addPhoto, deletePhoto, downscalePhoto, exportPhotos, listPhotos, type ProgressPhoto } from '../lib/photos';
import { useStore, useUnit } from '../lib/store';
import { BlobImage } from './BlobImage';
import { PhotoCompare, canComparePhotos } from './PhotoCompare';
import { ConfirmButton, Modal } from './ui';

const dayFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
const dec = (n: number) => String(n).replace('.', ',');

function todayInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Et valgt billede, der venter på stilling og dato, før det gemmes */
interface Pending {
  blob: Blob;
  width: number;
  height: number;
}

/** Fremskridtsfotos under Kropsmål (#496): tilføj, se pr. dag og slet. Fotos bliver på telefonen. */
export function PhotosSection() {
  const { state } = useStore();
  const unit = useUnit();
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [pose, setPose] = useState<PhotoPose>('front');
  const [date, setDate] = useState(todayInput);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<ProgressPhoto | null>(null);
  const [comparing, setComparing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    setPhotos(await listPhotos());
    setLoaded(true);
  }, []);
  useEffect(() => {
    void reload();
    const onChange = () => void reload();
    window.addEventListener(PHOTOS_CHANGED, onChange);
    return () => window.removeEventListener(PHOTOS_CHANGED, onChange);
  }, [reload]);

  async function exportAll() {
    setError('');
    setBusy(true);
    try {
      await exportPhotos(photos);
    } catch {
      setError('Fotoene kunne ikke eksporteres');
    } finally {
      setBusy(false);
    }
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      setPending(await downscalePhoto(file));
      setPose('front');
      setDate(todayInput());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Billedet kunne ikke læses');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function save() {
    if (!pending || !date) return;
    // Kl. 12 lokal tid, så datoen ikke skifter med tidszoner
    const [y, m, d] = date.split('-').map(Number);
    setBusy(true);
    try {
      await addPhoto({ ...pending, pose, date: new Date(y, m - 1, d, 12).getTime() });
      setPending(null);
      setError('');
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fotoet kunne ikke gemmes');
    } finally {
      setBusy(false);
    }
  }

  async function remove(photo: ProgressPhoto) {
    try {
      await deletePhoto(photo.id);
      setOpen(null);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fotoet kunne ikke slettes');
    }
  }

  const days = photoDays(photos);
  const weight = (date: number) => {
    const kg = bodyWeightOnPhotoDay(state, date);
    return kg === undefined ? null : `${dec(Math.round(toDisplay(kg, unit) * 10) / 10)} ${unit}`;
  };

  return (
    <section className="card photos" aria-label="Fremskridtsfotos">
      <h3>Fremskridtsfotos</h3>
      <p className="muted photos-note">📱 Fotos bliver kun på denne telefon</p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Vælg foto"
        tabIndex={-1}
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {!pending && (
        <div className="photo-actions">
          <button className="btn-secondary" disabled={busy} onClick={() => fileRef.current?.click()}>
            📷 Tilføj foto
          </button>
          {canComparePhotos(photos) && (
            <button className="btn-secondary" onClick={() => setComparing(true)}>
              Sammenlign
            </button>
          )}
          {photos.length > 0 && (
            <button className="btn-secondary" disabled={busy} onClick={() => void exportAll()}>
              Eksportér fotos
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="photos-error" role="alert">
          {error}
        </p>
      )}

      {pending && (
        <div className="photo-new">
          <BlobImage blob={pending.blob} alt="Valgt foto" className="photo-preview" />
          <div className="seg" role="group" aria-label="Stilling">
            {PHOTO_POSES.map((p) => (
              <button key={p} aria-pressed={pose === p} onClick={() => setPose(p)}>
                {PHOTO_POSE_NAMES[p]}
              </button>
            ))}
          </div>
          <label className="field">
            Dato
            <input type="date" value={date} max={todayInput()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="photo-new-actions">
            <button className="btn-ghost" onClick={() => setPending(null)}>
              Annullér
            </button>
            <button className="btn-primary" disabled={busy || !date} onClick={() => void save()}>
              Gem foto
            </button>
          </div>
        </div>
      )}

      {loaded && !days.length && !pending && <p className="muted photos-empty">Ingen fotos endnu.</p>}
      {days.length > 0 && (
        <div className="photo-days" aria-label="Fotogalleri">
          {days.map((d) => (
            <div key={d.day} className="photo-day">
              <h4>{dayFmt.format(d.day)}</h4>
              <ul className="photo-thumbs">
                {d.photos.map((p) => (
                  <li key={p.id}>
                    <button
                      className="photo-thumb"
                      aria-label={`${PHOTO_POSE_NAMES[p.pose]}, ${dayFmt.format(p.date)}`}
                      onClick={() => setOpen(p)}
                    >
                      <BlobImage blob={p.blob} alt="" />
                      <span>{PHOTO_POSE_NAMES[p.pose]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {comparing && <PhotoCompare photos={photos} onClose={() => setComparing(false)} />}
      {open && (
        <Modal title={`${PHOTO_POSE_NAMES[open.pose]} · ${dayFmt.format(open.date)}`} onClose={() => setOpen(null)}>
          <BlobImage blob={open.blob} alt={`${PHOTO_POSE_NAMES[open.pose]}, ${dayFmt.format(open.date)}`} className="photo-large" />
          <p className="photo-meta">
            <strong>{dayFmt.format(open.date)}</strong> · {PHOTO_POSE_NAMES[open.pose]}
            {weight(open.date) && <> · {weight(open.date)}</>}
          </p>
          <ConfirmButton className="btn-danger wide" confirmText="Tryk igen for at slette" onConfirm={() => void remove(open)}>
            Slet foto
          </ConfirmButton>
        </Modal>
      )}
    </section>
  );
}
