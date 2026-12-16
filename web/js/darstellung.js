// Appearance: light / dark / follow the device. Stored in localStorage and applied as an attribute on <html>
// (data-theme); "device" means no attribute, so the prefers-color-scheme rules of the CSS apply.
// js/theme-init.js does the same before the first paint (a classic script in <head>, no flash).
export const DARSTELLUNG_KEY = 'kita.darstellung';
export const DARSTELLUNGEN = { geraet: 'Wie Gerät', hell: 'Hell', dunkel: 'Dunkel' };

export const normalisiereDarstellung = (w) => (w === 'hell' || w === 'dunkel' ? w : 'geraet');

export function ladeDarstellung(speicher = globalThis.localStorage) {
  try { return normalisiereDarstellung(speicher?.getItem(DARSTELLUNG_KEY)); } catch { return 'geraet'; }
}

/** Saves (nothing is stored for "device") and applies the choice. Returns the normalised value. */
export function setzeDarstellung(wert, { speicher = globalThis.localStorage, wurzel = globalThis.document?.documentElement } = {}) {
  const w = normalisiereDarstellung(wert);
  try { if (w === 'geraet') speicher?.removeItem(DARSTELLUNG_KEY); else speicher?.setItem(DARSTELLUNG_KEY, w); } catch { /* private mode: applies for this visit only */ }
  if (wurzel) { if (w === 'geraet') delete wurzel.dataset.theme; else wurzel.dataset.theme = w === 'hell' ? 'light' : 'dark'; }
  return w;
}
