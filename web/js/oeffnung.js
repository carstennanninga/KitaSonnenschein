// Opening hours and closures for parents: pure logic + public loading + HTML rendering.
// Used by the public widget (widget.html), the sign-in landing page and the Leitung editor.
// No personal data lives here (tables oeffnungszeiten / ausfaelle contain none).
import { addTage, datumDe, datumKurz, WOCHENTAGE, zeitKurz, esc } from './logik.js';

export const FENSTER_TAGE = 60;
export const AUSFALL_ARTEN = { geschlossen: 'Geschlossen', eingeschraenkt: 'Eingeschränkt', hinweis: 'Hinweis' };
const WOCHENTAGE_LANG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/** ISO weekday 1 (Mon) .. 7 (Sun) of a "YYYY-MM-DD" string. */
export const wochentagVon = (datum) => ((new Date(`${datum}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** "07:30:00" -> "7:30" (times are always shown as h:mm). */
export const zeitText = (z) => {
  const k = zeitKurz(z);
  return k.replace(/^0/, '');
};

/** Always 7 rows Mon..Sun; a missing weekday counts as closed. */
export function normalisiereWoche(zeilen) {
  return [1, 2, 3, 4, 5, 6, 7].map((w) => {
    const z = (zeilen ?? []).find((r) => Number(r.wochentag) === w);
    return z && !z.geschlossen && z.von && z.bis
      ? { wochentag: w, geschlossen: false, von: zeitKurz(z.von), bis: zeitKurz(z.bis) }
      : { wochentag: w, geschlossen: true, von: null, bis: null };
  });
}

/** Closures that are running today or start within the next `tage` days, sorted by start. */
export function ausfaelleImFenster(ausfaelle, heute, tage = FENSTER_TAGE) {
  const ende = addTage(heute, tage);
  return (ausfaelle ?? [])
    .filter((a) => a.bis >= heute && a.von <= ende)
    .sort((a, b) => a.von.localeCompare(b.von) || a.bis.localeCompare(b.bis));
}

/** Validates one opening-hours row of the editor. Returns an error text or null. */
export function pruefeOeffnungszeile({ geschlossen, von, bis }, wochentag) {
  if (geschlossen) return null;
  const tag = WOCHENTAGE[wochentag - 1];
  if (!von || !bis) return `${tag}: bitte „von“ und „bis“ ausfüllen oder „geschlossen“ wählen.`;
  if (bis <= von) return `${tag}: „bis“ muss nach „von“ liegen.`;
  return null;
}

/** Validates one closure of the editor. Returns an error text or null. */
export function pruefeAusfall({ von, bis, art, text }) {
  if (!von || !bis) return 'Bitte „von“ und „bis“ angeben.';
  if (bis < von) return 'Das Ende darf nicht vor dem Beginn liegen.';
  if (!(art in AUSFALL_ARTEN)) return 'Bitte eine Art wählen.';
  const t = String(text ?? '').trim();
  if (!t) return 'Bitte einen kurzen Text eingeben.';
  if (t.length > 200) return 'Der Text ist zu lang (höchstens 200 Zeichen).';
  return null;
}

/** "10.12.2026" or "10.12.2026–12.12.2026"; same-day closures show one date. */
export const zeitraumText = (a) => (a.von === a.bis ? datumDe(a.von) : `${datumDe(a.von)}–${datumDe(a.bis)}`);
const zeitraumKurz = (a) => (a.von === a.bis ? datumKurz(a.von) : `${datumKurz(a.von)}–${datumKurz(a.bis)}`);

/**
 * Public read with the publishable key only (no session). Used before sign-in and in the widget.
 * Throws an Error with a friendly German message when the data cannot be loaded.
 */
export async function ladeOeffnungOeffentlich({ url, anonKey, fetchFn = globalThis.fetch }) {
  const hole = async (pfad) => {
    let res;
    try {
      res = await fetchFn(`${url}/rest/v1/${pfad}`, { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } });
    } catch {
      throw new Error('Keine Verbindung. Bitte später noch einmal versuchen.');
    }
    if (!res.ok) throw new Error('Die Öffnungszeiten sind gerade nicht abrufbar.');
    return res.json();
  };
  const [zeiten, ausfaelle] = await Promise.all([
    hole('oeffnungszeiten?select=wochentag,geschlossen,von,bis&order=wochentag'),
    hole('ausfaelle?select=id,von,bis,art,text&order=von'),
  ]);
  return { zeiten, ausfaelle };
}

/**
 * HTML of the public block: opening hours of the week (today highlighted) and closures of the next 60 days.
 * `kompakt` renders the narrow variant (short weekday names, shorter dates).
 */
export function oeffnungHtml({ zeiten, ausfaelle }, heute, { kompakt = false } = {}) {
  const woche = normalisiereWoche(zeiten);
  const heuteTag = wochentagVon(heute);
  const zeilen = woche.map((z) => `<li${z.wochentag === heuteTag ? ' class="heute" aria-current="date"' : ''}>
      <span class="wt">${kompakt ? WOCHENTAGE[z.wochentag - 1] : WOCHENTAGE_LANG[z.wochentag - 1]}</span>
      <span class="zt${z.geschlossen ? ' zu' : ''}">${z.geschlossen ? 'geschlossen' : `${zeitText(z.von)}–${zeitText(z.bis)} Uhr`}</span></li>`).join('');
  const liste = ausfaelleImFenster(ausfaelle, heute);
  const af = liste.length
    ? liste.map((a) => {
      const laeuft = a.von <= heute && heute <= a.bis;
      return `<li class="af ${esc(a.art)}${laeuft ? ' jetzt' : ''}">
        <span class="af-kopf"><span class="af-art">${AUSFALL_ARTEN[a.art] ?? 'Hinweis'}</span>${laeuft ? '<span class="af-jetzt">heute</span>' : ''}<span class="af-zeit">${kompakt ? zeitraumKurz(a) : zeitraumText(a)}</span></span>
        <span class="af-text">${esc(a.text)}</span></li>`;
    }).join('')
    : '<li class="af-leer">Keine Ausfälle oder Hinweise in den nächsten 60 Tagen.</li>';
  return `<section class="ow" aria-labelledby="owZeiten"><h2 id="owZeiten">Öffnungszeiten</h2><ul class="ow-woche">${zeilen}</ul></section>
    <section class="ow" aria-labelledby="owAusfaelle"><h2 id="owAusfaelle">Ausfälle und Hinweise</h2><ul class="ow-af">${af}</ul></section>`;
}
