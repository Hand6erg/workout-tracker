import type { AppState } from './types';

/** Henter en fil i browseren (bruges af eksport og backup). */
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Samme JSON-backup fra både Profil og backup-kortet på startskærmen (#405). */
export function downloadBackup(state: AppState) {
  const stamp = new Date().toISOString().slice(0, 10);
  download(`loeft-backup-${stamp}.json`, JSON.stringify(state), 'application/json');
}
