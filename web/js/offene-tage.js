// F-33: notice "N Tage noch offen" with a jump to the first open day. Own file so the Tag and Woche
// screens (and the Leitung list) share one wording; the count itself comes from the core (offeneTage).
import { datumDe } from './logik.js';
import { tip } from './ui.js';

export const offenText = (n) => `${n} ${n === 1 ? 'Tag' : 'Tage'} noch offen`;
export const offenKurz = (n) => `${n} ${n === 1 ? 'offener Tag' : 'offene Tage'}`;

/** HTML of the notice; empty string when nothing is open. `info` = offeneTageInfo(...). */
export function offenHinweis(info) {
  if (!info.anzahl) return '';
  return `<div class="offenhinweis" role="status"><span><strong>${info.anzahl} ${info.anzahl === 1 ? 'Tag' : 'Tage'} offen</strong>${tip('Ohne Eintrag zählt ein Diensttag als Minus.', 'Offene Tage')}</span><span aria-hidden="true">·</span>`
    + `<button class="link" data-offen="${info.erster}" aria-label="Zum ersten offenen Tag, ${datumDe(info.erster)}">Zum ersten offenen Tag</button></div>`;
}
