// Progress photos 1/4 (#495): an on-device photo store in IndexedDB.
// Photos are never put in localStorage, the backup or sync – they stay on this phone.

import { isPhotoPose, photoSize, type PhotoMeta, type PhotoPose } from './logic';

export interface ProgressPhoto extends PhotoMeta {
  blob: Blob;
  width: number;
  height: number;
}

const DB_NAME = 'loeft-photos';
const STORE = 'photos';

/** Fejlbesked, når telefonen/browseren ikke kan gemme fotos */
export const PHOTOS_UNAVAILABLE = 'Fotos kan ikke gemmes i denne browser';

/** Navnet på databasen – testversionen (staging) bruger sin egen, så den aldrig rører de rigtige fotos */
function dbName(): string {
  try {
    return typeof location !== 'undefined' && location.pathname.includes('/staging/') ? `${DB_NAME}-staging` : DB_NAME;
  } catch {
    return DB_NAME;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      if (typeof indexedDB === 'undefined') throw new Error(PHOTOS_UNAVAILABLE);
      req = indexedDB.open(dbName(), 1);
    } catch {
      reject(new Error(PHOTOS_UNAVAILABLE));
      return;
    }
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error(PHOTOS_UNAVAILABLE));
    req.onblocked = () => reject(new Error(PHOTOS_UNAVAILABLE));
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(new Error(PHOTOS_UNAVAILABLE));
      tx.onabort = () => reject(new Error(PHOTOS_UNAVAILABLE));
    });
  } finally {
    db.close();
  }
}

/** Er et gemt objekt et gyldigt foto? Ødelagte poster springes over. */
function isPhoto(p: unknown): p is ProgressPhoto {
  const x = p as ProgressPhoto;
  return !!x && typeof x.id === 'string' && Number.isFinite(x.date) && isPhotoPose(x.pose) && typeof Blob !== 'undefined' && x.blob instanceof Blob;
}

/** Alle fotos, nyeste først. Uden IndexedDB (eller ved fejl) en tom liste. */
export async function listPhotos(): Promise<ProgressPhoto[]> {
  try {
    const all = await run('readonly', (s) => s.getAll() as IDBRequest<unknown[]>);
    return all.filter(isPhoto).sort((a, b) => b.date - a.date);
  } catch {
    return [];
  }
}

/** Gem et foto. Kaster en fejl med en dansk besked, hvis det ikke kan lade sig gøre. */
export async function addPhoto(input: { date: number; pose: PhotoPose; blob: Blob; width: number; height: number }): Promise<ProgressPhoto> {
  const photo: ProgressPhoto = { id: `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, ...input };
  await run('readwrite', (s) => s.put(photo));
  return photo;
}

/** Slet et foto. Kaster en fejl med en dansk besked, hvis det ikke kan lade sig gøre. */
export async function deletePhoto(id: string): Promise<void> {
  await run('readwrite', (s) => s.delete(id));
}

/** Slet alle fotos (bruges af "Slet alle data", #498) */
export async function clearPhotos(): Promise<void> {
  await run('readwrite', (s) => s.clear());
}

/**
 * Skalér et valgt billede ned (længste side højst 1600 px) og lav det om til JPEG.
 * Kan billedet ikke læses, kastes en fejl med en dansk besked.
 */
export async function downscalePhoto(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Billedet kunne ikke læses');
  }
  const size = photoSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Billedet kunne ikke læses');
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close?.();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Billedet kunne ikke læses');
  return { blob, ...size };
}
