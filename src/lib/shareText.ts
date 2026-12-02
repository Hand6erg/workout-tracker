/**
 * Deler tekst via telefonens del-menu, ellers kopierer den til udklipsholderen (#410).
 * 'shared' = del-menuen blev brugt, 'cancelled' = brugeren lukkede den,
 * 'copied' = kopieret, 'failed' = hverken del eller kopiér virker.
 */
export async function shareOrCopyText(text: string, title?: string): Promise<'shared' | 'cancelled' | 'copied' | 'failed'> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ title, text });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Del-menuen fejlede – prøv udklipsholderen
    }
  }
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // falder igennem til 'failed'
  }
  return 'failed';
}
