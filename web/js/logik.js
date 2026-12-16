// Pure helpers of the user interface: dates, input parsing, validation, change planning,
// history texts. No DOM, no database and NO time arithmetic of the business logic: all
// target/actual/balance values come from rechenkern.js (see modelle.js).
import { parseDauer, formatDauer, formatSaldo, TICKS_PRO_SEKUNDE, wochentagIso, wochenstart, dienstplanAm, tageZwischen } from './rechenkern.js';

export const TICKS_PRO_MIN = 60 * TICKS_PRO_SEKUNDE;
export const WOCHENTAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export const ARTEN = {
  arbeit: 'Gearbeitet',
  urlaub: 'Urlaub',
  krank: 'Krank',
  entlastungstag: 'Entlastungstag',
  freizeitausgleich: 'Freizeitausgleich',
  fortbildung: 'Fortbildung',
  feiertag: 'Feiertag',
};
/** Day types that are saved as a whole-day absence (table abwesenheiten). */
export const ABWESENHEIT_ARTEN = new Set(['urlaub', 'krank', 'entlastungstag', 'freizeitausgleich']);

/** F-01: type of a single time block. "Fortbildung" is chosen as the day type, not per block. */
export const ZEIT_ARTEN = { kernzeit: 'Kernzeit', verfuegungszeit: 'Verfügungszeit', vertretung: 'Vertretung', sonstiges: 'Sonstiges' };
export const ZEIT_ART_NAMEN = { ...ZEIT_ARTEN, fortbildung: 'Fortbildung' };
export const NOTIZ_MAX = 200;

// ---------------------------------------------------------------------------
// Dates (strings "YYYY-MM-DD", calendar arithmetic in UTC so daylight saving never matters)
// ---------------------------------------------------------------------------

const tag = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return Date.UTC(j, m - 1, d) / 86400000;
};
const iso = (t) => new Date(t * 86400000).toISOString().slice(0, 10);

export const heuteIso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addTage = (datum, n) => iso(tag(datum) + n);
export const addMonate = (datum, n) => {
  const [j, m] = datum.split('-').map(Number);
  const t = j * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-01`;
};
export const datumDe = (d) => d.split('-').reverse().join('.'); // 2026-12-03 -> 03.12.2026
export const datumKurz = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
export const wochentagKurz = (d) => WOCHENTAGE[wochentagIso(d) - 1];
export const monatsName = (d) => `${MONATE[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const monatNurName = (d) => MONATE[Number(d.slice(5, 7)) - 1];

/** ISO calendar week number (week of the Thursday). */
export function isoKw(datum) {
  const donnerstag = tag(wochenstart(datum)) + 3;
  const jahr = new Date(donnerstag * 86400000).getUTCFullYear();
  return Math.floor((donnerstag - tag(`${jahr}-01-01`)) / 7) + 1;
}

export const zeitKurz = (z) => String(z).slice(0, 5); // "08:00:00" -> "08:00"

// ---------------------------------------------------------------------------
// Input parsing (h:mm text -> whole minutes; never decimals, A16)
// ---------------------------------------------------------------------------

/** "25", "25:30", "+1:30", "−0:45" -> minutes (integer) or NaN. Seconds are not allowed. */
export function parseMinuten(text, { vorzeichen = false } = {}) {
  let t = String(text ?? '').trim().replace(/^±/, '+'); // "±0:00" is how a zero balance is shown
  if (/^[+\-−]?\d+$/.test(t)) t += ':00';
  if (!vorzeichen && /^[+\-−]/.test(t)) return NaN;
  try {
    const ticks = parseDauer(t);
    return ticks % TICKS_PRO_MIN === 0 ? ticks / TICKS_PRO_MIN : NaN;
  } catch {
    return NaN;
  }
}

export const minutenText = (min) => formatDauer(min * TICKS_PRO_MIN);
export const minutenSaldoText = (min) => (min === 0 ? '±0:00' : formatSaldo(min * TICKS_PRO_MIN));

/** "30", "27,5", "27.5" -> number with at most one decimal, or NaN. */
export function parseTage(text) {
  const t = String(text ?? '').trim().replace(',', '.');
  return /^\d{1,3}(\.\d)?$/.test(t) ? Number(t) : NaN;
}

/** "31.03.", "31.3" -> "03-31" (cut-off day for expiring vacation, F-34) or '' if not a real day (29.02. is not allowed). */
export function parseStichtag(text) {
  const m = /^\s*(\d{1,2})\.(\d{1,2})\.?\s*$/.exec(String(text ?? ''));
  if (!m) return '';
  const tagNr = Number(m[1]), monat = Number(m[2]);
  const letzter = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monat - 1];
  if (!letzter || tagNr < 1 || tagNr > letzter) return '';
  return `${String(monat).padStart(2, '0')}-${String(tagNr).padStart(2, '0')}`;
}
/** "03-31" -> "31.03." */
export const stichtagText = (md) => `${md.slice(3, 5)}.${md.slice(0, 2)}.`;
export const tageText = (n) => String(n).replace('.', ',');
/** "Tag" for exactly one day, otherwise "Tage" (also 0 and halves: "0,5 Tage"). */
export const tageWort = (n) => (Number(n) === 1 ? 'Tag' : 'Tage');

// ---------------------------------------------------------------------------
// Day entry: blocks, validation, change plan
// ---------------------------------------------------------------------------

/** Roster blocks of the weekday of `datum` as form blocks, sorted by start. */
export function planBloecke(dienstplanZeilen, datum) {
  const wt = wochentagIso(datum);
  return dienstplanAm(dienstplanZeilen, datum)
    .filter((d) => d.wochentag === wt && d.beginn && d.ende) // a duty day without times has no prefill
    .map((d) => ({ beginn: zeitKurz(d.beginn), ende: zeitKurz(d.ende), art: 'kernzeit', notiz: '' })) // planned blocks are always Kernzeit (F-27)
    .sort((a, b) => a.beginn.localeCompare(b.beginn));
}

/**
 * Check form blocks. Completely empty blocks are ignored; a block with only one time or with
 * end <= start is an error (F-03). Returns { bloecke: [valid blocks], fehler: text | '' }.
 */
export function pruefeBloecke(bloecke) {
  const gueltig = [];
  for (const [i, b] of bloecke.entries()) {
    if (!b.beginn && !b.ende) continue;
    if (!b.beginn || !b.ende) return { bloecke: [], fehler: `Zeitblock ${i + 1}: Bitte Von und Bis angeben oder den Block entfernen.` };
    if (b.ende <= b.beginn) return { bloecke: [], fehler: `Zeitblock ${i + 1}: Bis muss nach Von liegen. Einträge über Mitternacht gibt es nicht.` };
    if ((b.notiz ?? '').trim().length > NOTIZ_MAX) return { bloecke: [], fehler: `Zeitblock ${i + 1}: Die Begründung darf höchstens ${NOTIZ_MAX} Zeichen haben.` };
    gueltig.push({ ...b, art: b.art ?? 'kernzeit', notiz: (b.notiz ?? '').trim() });
  }
  return { bloecke: gueltig, fehler: '' };
}

/**
 * Plan for the time entries of one day. `alt` = stored rows {id, beginn, ende, art, notiz},
 * `neu` = wanted blocks {beginn, ende, art, notiz (null without reason)}. Unchanged rows stay untouched (so the history
 * records only real changes); changed rows are updated, extra ones inserted/deleted.
 * Returns { einfuegen: [blocks], aendern: [{id, werte}], loeschen: [id] }.
 */
export function planeEintraege(alt, neu) {
  const a = [...alt].sort((x, y) => zeitKurz(x.beginn).localeCompare(zeitKurz(y.beginn)));
  const n = [...neu].sort((x, y) => x.beginn.localeCompare(y.beginn));
  const plan = { einfuegen: [], aendern: [], loeschen: [] };
  const gleich = (r, b) => zeitKurz(r.beginn) === b.beginn && zeitKurz(r.ende) === b.ende && r.art === b.art && (r.notiz ?? null) === (b.notiz ?? null);
  const rest = a.filter((r) => {
    const i = n.findIndex((b) => gleich(r, b));
    if (i < 0) return true;
    n.splice(i, 1);
    return false;
  });
  rest.forEach((r, i) => {
    if (i < n.length) plan.aendern.push({ id: r.id, werte: { beginn: n[i].beginn, ende: n[i].ende, art: n[i].art, notiz: n[i].notiz ?? null } });
    else plan.loeschen.push(r.id);
  });
  plan.einfuegen = n.slice(rest.length);
  return plan;
}

/**
 * Plan to set the whole-day absence of `datum` (art = null removes it). Existing absences
 * that cover the day are shortened or split so that only this one day changes.
 * Returns { einfuegen: [row], aendern: [{id, werte}], loeschen: [id] }.
 */
export function planeAbwesenheit(zeilen, datum, art) {
  const plan = { einfuegen: [], aendern: [], loeschen: [] };
  let schonRichtig = false;
  for (const z of zeilen.filter((r) => r.von <= datum && datum <= r.bis)) {
    if (art && z.art === art) {
      schonRichtig = true; // already booked with the wanted type, leave it alone
      continue;
    }
    const davor = z.von < datum;
    const danach = z.bis > datum;
    if (!davor && !danach) plan.loeschen.push(z.id);
    else if (davor) {
      plan.aendern.push({ id: z.id, werte: { bis: addTage(datum, -1) } });
      if (danach) plan.einfuegen.push({ von: addTage(datum, 1), bis: z.bis, art: z.art, notiz: z.notiz ?? null });
    } else plan.aendern.push({ id: z.id, werte: { von: addTage(datum, 1) } });
  }
  if (art && !schonRichtig) plan.einfuegen.push({ von: datum, bis: datum, art });
  return plan;
}

/**
 * Plan to book the closing period von..bis (inclusive) as absence `art` for one person (F-21).
 * Existing absences inside the period are replaced, ones that reach beyond it are shortened or
 * split, so only the closing days change. A row of the same type that already covers the whole
 * period is left alone. Returns { einfuegen: [row], aendern: [{id, werte}], loeschen: [id] }.
 */
export function planeSchliesszeit(zeilen, von, bis, art, notiz = SCHLIESSZEIT) {
  const plan = { einfuegen: [], aendern: [], loeschen: [] };
  if (zeilen.some((z) => z.art === art && z.von <= von && z.bis >= bis)) return plan;
  for (const z of zeilen.filter((r) => r.von <= bis && r.bis >= von)) {
    const davor = z.von < von;
    const danach = z.bis > bis;
    if (!davor && !danach) plan.loeschen.push(z.id);
    else if (davor) {
      plan.aendern.push({ id: z.id, werte: { bis: addTage(von, -1) } });
      if (danach) plan.einfuegen.push({ von: addTage(bis, 1), bis: z.bis, art: z.art, notiz: z.notiz ?? null });
    } else plan.aendern.push({ id: z.id, werte: { von: addTage(bis, 1) } });
  }
  plan.einfuegen.push({ von, bis, art, notiz });
  return plan;
}

/**
 * F-38: what a booked period means for one person. Counts the calendar days, the duty days
 * (roster valid on each day, so a changed roster is respected) and the days that are really
 * credited: public holidays are credited by themselves and never twice, days off duty give
 * nothing (same rules as the core: A9, F-07). Returns { kalender, diensttage, feiertageAnDienst,
 * gutschriftTage, ohneDienst, text }. A period longer than 366 days is refused ({ fehler }).
 */
export function zeitraumVorschau(von, bis, dienstplan, feiertage, art) {
  if (!von || !bis || bis < von) return { fehler: 'Bitte einen Zeitraum angeben (Bis nicht vor Von).' };
  const tage = tageZwischen(von, bis);
  if (tage.length > 366) return { fehler: 'Der Zeitraum darf höchstens 366 Tage lang sein.' };
  const frei = new Set((feiertage ?? []).map((f) => (typeof f === 'string' ? f : f.datum)));
  let diensttage = 0, feiertageAnDienst = 0;
  for (const t of tage) {
    if (!dienstplanAm(dienstplan, t).some((d) => d.wochentag === wochentagIso(t))) continue;
    diensttage += 1;
    if (frei.has(t)) feiertageAnDienst += 1;
  }
  const gutschriftTage = art === 'freizeitausgleich' ? 0 : diensttage - feiertageAnDienst;
  const w = (n, ein, mehr) => `${n} ${n === 1 ? ein : mehr}`;
  const NAMEN = { urlaub: ['Urlaubstag', 'Urlaubstage'], krank: ['Krankheitstag', 'Krankheitstage'], entlastungstag: ['Entlastungstag', 'Entlastungstage'], fortbildung: ['Fortbildungstag', 'Fortbildungstage'] };
  const dienst = w(diensttage, 'Diensttag', 'Diensttage');
  const text = art === 'freizeitausgleich'
    ? `${dienst}, ohne Gutschrift (baut Plusstunden ab)`
    : `${dienst}, ${w(gutschriftTage, ...(NAMEN[art] ?? ['Tag', 'Tage']))}${feiertageAnDienst ? ` (${feiertageAnDienst} ${feiertageAnDienst === 1 ? 'Feiertag zählt' : 'Feiertage zählen'} nicht doppelt)` : ''}`;
  return { kalender: tage.length, diensttage, feiertageAnDienst, gutschriftTage, ohneDienst: tage.length - diensttage, text };
}

/** How many existing absence rows a booking of von..bis (type art) would replace or shorten; an identical booking is not counted. */
export function ueberschneidungen(zeilen, von, bis, art) {
  return zeilen.filter((z) => z.von <= bis && z.bis >= von && !(z.art === art && z.von <= von && z.bis >= bis)).length;
}

/** Marker in abwesenheiten.notiz: tells the rows of a closing period apart from personal absences (no extra column needed). */
export const SCHLIESSZEIT = 'Schließzeit';

/**
 * Closing periods = marked absences grouped by von/bis/art, over all persons.
 * Returns [{ von, bis, art, ids: [row ids], personen: count }] newest first.
 */
export function gruppiereSchliesszeiten(zeilen) {
  const m = new Map();
  for (const z of zeilen.filter((r) => r.notiz === SCHLIESSZEIT)) {
    const k = `${z.von}|${z.bis}|${z.art}`;
    if (!m.has(k)) m.set(k, { von: z.von, bis: z.bis, art: z.art, ids: [], personenIds: new Set() });
    const g = m.get(k);
    g.ids.push(z.id);
    g.personenIds.add(z.mitarbeiter_id);
  }
  return [...m.values()].map(({ personenIds, ...g }) => ({ ...g, personen: personenIds.size })).sort((a, b) => b.von.localeCompare(a.von));
}

// ---------------------------------------------------------------------------
// Change history texts (F-17, F-20)
// ---------------------------------------------------------------------------

const AKTION = { INSERT: 'angelegt', UPDATE: 'geändert', DELETE: 'gelöscht' };
const dauerMin = (m) => minutenText(Number(m));

/** One history row -> { gruppe: 'stamm' | 'eintraege', text } in German. */
/**
 * Roster rows wanted by the Stammdaten form.
 * `bisher`: roster rows valid on the date, `tageAn`: bool[7] (Mon..Sun), `zeiten`: [{beginn, ende}] x7 ('' = none).
 * One time range per active weekday comes from the form; further rows of the same weekday that
 * exist already (split duty) are kept. Returns { zeilen: [{wochentag, beginn, ende}], gleich, fehler }.
 */
export function planeDienstplan(bisher, tageAn, zeiten) {
  const hm = (t) => (t ? zeitKurz(t) : null);
  const zeilen = [];
  for (let i = 0; i < 7; i++) {
    if (!tageAn[i]) continue;
    const b = zeiten[i]?.beginn || '', e = zeiten[i]?.ende || '';
    if (!!b !== !!e) return { zeilen: [], gleich: false, fehler: `${WOCHENTAGE[i]}: bitte „von“ und „bis“ ausfüllen oder beides leer lassen.` };
    if (b && e <= b) return { zeilen: [], gleich: false, fehler: `${WOCHENTAGE[i]}: Dienstende muss nach dem Beginn liegen.` };
    zeilen.push({ wochentag: i + 1, beginn: b || null, ende: e || null });
    const eigene = bisher.filter((d) => d.wochentag === i + 1);
    for (const extra of eigene.slice(1)) zeilen.push({ wochentag: i + 1, beginn: hm(extra.beginn), ende: hm(extra.ende) });
  }
  const key = (d) => `${d.wochentag}|${hm(d.beginn) ?? ''}|${hm(d.ende) ?? ''}`;
  const alt = bisher.map(key).sort().join(';');
  const neu = zeilen.map(key).sort().join(';');
  return { zeilen, gleich: alt === neu, fehler: '' };
}

export function beschreibeAenderung(h) {
  const d = h.neu ?? h.alt ?? {};
  const alt = h.alt ?? {};
  const neu = h.neu ?? {};
  const aktion = AKTION[h.aktion] ?? h.aktion;
  switch (h.tabelle) {
    case 'arbeitsvertrag': {
      const felder = [];
      const f = (name, key, fmt) => {
        if (h.aktion === 'UPDATE' && alt[key] === neu[key]) return;
        felder.push(h.aktion === 'UPDATE' ? `${name} ${fmt(alt[key])} → ${fmt(neu[key])}` : `${name} ${fmt(d[key])}`);
      };
      f('Grundzeit', 'grundzeit_min', dauerMin);
      f('VZ', 'vz_min', dauerMin);
      f('Urlaub', 'urlaubstage_jahr', (v) => `${tageText(Number(v))} ${tageWort(v)}`);
      if (h.aktion === 'UPDATE' && alt.gueltig_ab !== neu.gueltig_ab) felder.push(`gültig ab ${datumDe(alt.gueltig_ab)} → ${datumDe(neu.gueltig_ab)}`);
      return { gruppe: 'stamm', text: `Vertrag ${aktion}, gültig ab ${datumDe(d.gueltig_ab)}${felder.length ? `: ${felder.join(', ')}` : ''}` };
    }
    case 'dienstplan':
      return { gruppe: 'stamm', text: `Dienstplan ${WOCHENTAGE[d.wochentag - 1]} ${d.beginn && d.ende ? `${zeitKurz(d.beginn)}–${zeitKurz(d.ende)}` : 'ohne Dienstzeit'} ${aktion}, gültig ab ${datumDe(d.gueltig_ab)}` };
    case 'mitarbeitende': {
      if (h.aktion !== 'UPDATE') return { gruppe: 'stamm', text: `Profil ${aktion}` };
      const felder = [];
      if (alt.startsaldo_min !== neu.startsaldo_min) felder.push(`Startsaldo ${minutenSaldoText(alt.startsaldo_min)} → ${minutenSaldoText(neu.startsaldo_min)}`);
      if (alt.startdatum !== neu.startdatum) felder.push(`Startdatum ${datumDe(alt.startdatum)} → ${datumDe(neu.startdatum)}`);
      if (alt.aktiv !== neu.aktiv) felder.push(neu.aktiv ? 'aktiviert' : 'deaktiviert');
      if ((alt.austritt ?? null) !== (neu.austritt ?? null)) felder.push(neu.austritt ? `Austritt ${alt.austritt ? `${datumDe(alt.austritt)} → ` : ''}${datumDe(neu.austritt)}` : `Austritt ${datumDe(alt.austritt)} entfernt`);
      if (alt.rolle !== neu.rolle) felder.push(`Rolle ${alt.rolle} → ${neu.rolle}`);
      return { gruppe: 'stamm', text: `Profil geändert${felder.length ? `: ${felder.join(', ')}` : ''}` };
    }
    case 'zeiteintraege': {
      const artText = (a) => (a && a !== 'kernzeit' ? ` (${ZEIT_ART_NAMEN[a] ?? a})` : '');
      let was;
      if (h.aktion === 'UPDATE') {
        const zeit = zeitKurz(alt.beginn) === zeitKurz(neu.beginn) && zeitKurz(alt.ende) === zeitKurz(neu.ende) ? zeitKurz(neu.beginn) + '–' + zeitKurz(neu.ende) : `${zeitKurz(alt.beginn)}–${zeitKurz(alt.ende)} → ${zeitKurz(neu.beginn)}–${zeitKurz(neu.ende)}`;
        const art = (alt.art ?? 'kernzeit') !== (neu.art ?? 'kernzeit') ? `, Art ${ZEIT_ART_NAMEN[alt.art] ?? alt.art} → ${ZEIT_ART_NAMEN[neu.art] ?? neu.art}` : '';
        const grund = (alt.notiz ?? '') !== (neu.notiz ?? '') ? (neu.notiz ? `, Begründung „${neu.notiz}“` : ', Begründung entfernt') : '';
        was = `${zeit}${art}${grund}`;
      } else {
        was = `${zeitKurz(d.beginn)}–${zeitKurz(d.ende)}${artText(d.art)}${d.notiz ? `, Begründung „${d.notiz}“` : ''}`;
      }
      return { gruppe: 'eintraege', text: `Zeiteintrag ${datumDe(d.datum)} ${was} ${aktion}` };
    }
    case 'abwesenheiten': {
      const zeitraum = d.von === d.bis ? datumDe(d.von) : `${datumDe(d.von)}–${datumDe(d.bis)}`;
      return { gruppe: 'eintraege', text: `${ARTEN[d.art] ?? d.art} ${zeitraum} ${aktion}` };
    }
    default:
      return { gruppe: 'eintraege', text: `${h.tabelle} ${aktion}` };
  }
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * State of the day form: "vorschlag" = pre-filled from the Dienstplan and not saved yet, "ungespeichert" = changed or
 * new but not saved, "" = saved (or nothing to save). Used to show an unconfirmed day differently from a saved one.
 */
export function tagZustand({ gespeichert, art, bloecke, plan }) {
  if (gespeichert) return '';
  const gefuellt = bloecke.filter((b) => b.beginn || b.ende);
  if (art === 'arbeit' && !gefuellt.length) return '';
  const wiePlan = art === 'arbeit' && plan.length === gefuellt.length && plan.every((b, i) => b.beginn === gefuellt[i].beginn && b.ende === gefuellt[i].ende);
  return wiePlan ? 'vorschlag' : 'ungespeichert';
}

/** Success text after saving a day: "Gelöscht" when a day with entries was saved without any. */
export function speicherMeldung({ hatteEintraege, bloecke, art }) {
  const loescht = hatteEintraege && !bloecke.length && art === 'arbeit';
  return loescht ? 'Gelöscht. Der Tag ist wieder offen, die Historie bleibt.' : 'Gespeichert. Woche und Monat zeigen den neuen Stand.';
}
