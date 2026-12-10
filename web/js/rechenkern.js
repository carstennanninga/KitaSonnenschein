// Calculation core for the Kita Sonnenschein time tracking (AP 8).
// Pure functions, no dependencies, no DOM, no database: runs as an ES module
// in the browser and under Node. All durations are whole TICKS (integers, "...Tick"),
// 1 tick = 1/420 s. 420 is the lcm of 1..7, so weekly target / n is a whole number of
// ticks for every n of 1..7 duty days (27:30 / 7 = 3:55:42.857... s is exact in ticks).
// Nothing is rounded while calculating; sums over days, weeks, months and the carry-over
// are exact and cannot drift. Rounding happens only in formatDauer (whole seconds, half up).
// Minute-based inputs (database fields "...Min") are converted on entry. Mon-Sun are normal days.
// Number is exact up to 2^53 ticks, i.e. about 600 million hours: far beyond any balance.
// Dates are "YYYY-MM-DD" strings, times are "HH:MM" (or "HH:MM:SS") strings.
// Assumption numbers (A4, A6 ...) refer to docs/planung/Kita Sonnenschein Projekt.md.

export const TICKS_PRO_SEKUNDE = 420;
const TICKS_PRO_MINUTE = 60 * TICKS_PRO_SEKUNDE;

export const MINUS = '−'; // typographic minus used in the display, e.g. "−0:36"

// Absence types that credit the daily target on days with duty (A3, A9).
// "freizeitausgleich" is deliberately missing: it keeps the target and so reduces overtime (A1).
const GUTSCHRIFT_ARTEN = new Set(['urlaub', 'krank', 'entlastungstag']);

// ---------------------------------------------------------------------------
// Time and date helpers
// ---------------------------------------------------------------------------

/** "08:15" or "08:15:00" -> minutes since midnight. */
export function parseZeit(text) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(text).trim());
  if (!m) throw new Error(`Ungültige Uhrzeit: ${text}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) throw new Error(`Ungültige Uhrzeit: ${text}`);
  return h * 60 + min;
}

/**
 * Ticks -> "h:mm"; whole seconds are appended only if not round ("6:52:30").
 * The only place that rounds: to whole seconds, half up (on the absolute value). Negative with minus.
 */
export function formatDauer(ticks, minus = MINUS) {
  assertGanz(ticks);
  const sek = rundeSekunden(Math.abs(ticks));
  let text = `${Math.floor(sek / 3600)}:${String(Math.floor((sek % 3600) / 60)).padStart(2, '0')}`;
  if (sek % 60) text += `:${String(sek % 60).padStart(2, '0')}`;
  return ticks < 0 && sek > 0 ? minus + text : text;
}

function rundeSekunden(absTicks) {
  return Math.floor((absTicks + TICKS_PRO_SEKUNDE / 2) / TICKS_PRO_SEKUNDE);
}

/** Like formatDauer, but positive values get an explicit "+" (balances). */
export function formatSaldo(ticks, minus = MINUS) {
  return ticks > 0 && rundeSekunden(ticks) > 0 ? `+${formatDauer(ticks, minus)}` : formatDauer(ticks, minus);
}

/** "h:mm" or "h:mm:ss" (also with +/−/- sign) -> ticks. Inverse of formatDauer. */
export function parseDauer(text) {
  const m = /^([+\-\u2212])?(\d+):(\d{2})(?::(\d{2}))?$/.exec(String(text).trim());
  if (!m || Number(m[3]) > 59 || Number(m[4] ?? 0) > 59) throw new Error(`Ungültige Dauer: ${text}`);
  const betrag = (Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4] ?? 0)) * TICKS_PRO_SEKUNDE;
  return m[1] === '-' || m[1] === MINUS ? -betrag : betrag;
}

function assertGanz(n) {
  if (!Number.isInteger(n)) throw new Error(`Ganze Zahl erwartet, bekommen: ${n}`);
}

function tageSeit1970(datum) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(datum);
  if (!m) throw new Error(`Ungültiges Datum: ${datum}`);
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

function datumVonTag(tag) {
  return new Date(tag * 86400000).toISOString().slice(0, 10);
}

/** ISO weekday: 1 = Monday ... 7 = Sunday (same as dienstplan.wochentag). */
export function wochentagIso(datum) {
  const tag = tageSeit1970(datum);
  return ((((tag + 3) % 7) + 7) % 7) + 1; // 1970-01-01 was a Thursday
}

/** Monday of the ISO week containing the date. */
export function wochenstart(datum) {
  return datumVonTag(tageSeit1970(datum) - (wochentagIso(datum) - 1));
}

/** All dates from..to inclusive. */
export function tageZwischen(von, bis) {
  const out = [];
  for (let t = tageSeit1970(von); t <= tageSeit1970(bis); t++) out.push(datumVonTag(t));
  return out;
}

/** First and last day of the month of the given date. */
export function monatsGrenzen(datum) {
  const [j, m] = datum.split('-').map(Number);
  const letzter = new Date(Date.UTC(j, m, 0)).getUTCDate();
  const pre = `${String(j).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
  return { von: `${pre}-01`, bis: `${pre}-${String(letzter).padStart(2, '0')}` };
}

// ---------------------------------------------------------------------------
// Target (Soll)
// ---------------------------------------------------------------------------

/**
 * Daily target in ticks = (base hours per week + VZ) / working days per duty roster (A4, A5).
 * Exact for 1..7 days (420 ticks per second, 420 = lcm(1..7)); no rounding anywhere.
 */
export function tagessoll(grundzeitMin, vzMin, arbeitstage) {
  assertGanz(grundzeitMin);
  assertGanz(vzMin);
  if (!Number.isInteger(arbeitstage) || arbeitstage < 1 || arbeitstage > 7) return 0;
  return ((grundzeitMin + vzMin) * TICKS_PRO_MINUTE) / arbeitstage;
}

/** Contract row valid on the date (latest gueltig_ab <= date), or null. */
export function vertragAm(vertraege, datum) {
  let best = null;
  for (const v of vertraege ?? []) {
    if (v.gueltig_ab <= datum && (!best || v.gueltig_ab > best.gueltig_ab)) best = v;
  }
  return best;
}

/** Duty roster rows valid on the date: all rows sharing the latest gueltig_ab <= date. */
export function dienstplanAm(dienstplan, datum) {
  let ab = null;
  for (const d of dienstplan ?? []) {
    if (d.gueltig_ab <= datum && (ab === null || d.gueltig_ab > ab)) ab = d.gueltig_ab;
  }
  return ab === null ? [] : dienstplan.filter((d) => d.gueltig_ab === ab);
}

/** Weekdays (1..7, Mon-Sun) with duty in the roster valid on the date. */
function diensttage(dienstplan, datum) {
  return new Set(dienstplanAm(dienstplan, datum).map((d) => d.wochentag).filter((w) => w >= 1 && w <= 7));
}

/** Number of distinct weekdays with duty in the roster valid on the date. */
export function anzahlArbeitstage(dienstplan, datum) {
  return diensttage(dienstplan, datum).size;
}

/** Target of one day: daily target on duty days, 0 otherwise (A5, A9). */
export function sollAm(datum, { vertraege, dienstplan }) {
  const tage = diensttage(dienstplan, datum);
  const vertrag = vertragAm(vertraege, datum);
  if (!vertrag || !tage.has(wochentagIso(datum))) return 0;
  return tagessoll(vertrag.grundzeit_min, vertrag.vz_min ?? 0, tage.size);
}

// ---------------------------------------------------------------------------
// Actual time (Ist) with automatic break rule (A6)
// ---------------------------------------------------------------------------

/** Break required (ticks) by the working time (ticks): > 9 h -> 45 min, > 6 h -> 30 min, else 0. */
export function erforderlichePause(arbeitTick) {
  if (arbeitTick > 9 * 60 * TICKS_PRO_MINUTE) return 45 * TICKS_PRO_MINUTE;
  if (arbeitTick > 6 * 60 * TICKS_PRO_MINUTE) return 30 * TICKS_PRO_MINUTE;
  return 0;
}

/**
 * Actual time of one day from several entries {beginn, ende}.
 * Gaps between entries count as break; only the missing difference to the
 * required break is deducted. Overlapping entries are merged (no double counting).
 * Returns { bruttoTick, lueckenTick, erforderlichTick, abzugTick, istTick }.
 */
export function istAusEintraegen(eintraege) {
  const iv = (eintraege ?? [])
    .map((e) => [parseZeit(e.beginn) * TICKS_PRO_MINUTE, parseZeit(e.ende) * TICKS_PRO_MINUTE])
    .filter(([b, e]) => e > b)
    .sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [b, e] of iv) {
    const last = merged[merged.length - 1];
    if (last && b <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([b, e]);
  }
  const bruttoTick = merged.reduce((s, [b, e]) => s + (e - b), 0);
  const lueckenTick = merged.length ? merged[merged.length - 1][1] - merged[0][0] - bruttoTick : 0;
  const erforderlichTick = erforderlichePause(bruttoTick);
  const abzugTick = Math.max(0, erforderlichTick - lueckenTick);
  return { bruttoTick, lueckenTick, erforderlichTick, abzugTick, istTick: bruttoTick - abzugTick };
}

// ---------------------------------------------------------------------------
// Day, week, month, carry-over
// ---------------------------------------------------------------------------

/**
 * F-32: true for every day after the exit date (data.austritt = last working day, "YYYY-MM-DD" or
 * null/undefined = still employed). The exit day itself still counts.
 */
export function nachAustritt(datum, data) {
  return !!data?.austritt && datum > data.austritt;
}

/**
 * Final balance of a person who has left (F-32): the carry-over up to and including the exit date.
 * It is fixed: later days have no target and no actual. Returns null while there is no exit date.
 */
export function endsaldo({ startsaldoMin = 0, startdatum, austritt }, data) {
  if (!austritt) return null;
  return uebertrag(austritt, { startsaldoMin, startdatum }, { ...data, austritt });
}

/**
 * Balance of one day.
 * data = { vertraege, dienstplan, zeiteintraege, abwesenheiten, feiertage, austritt? }
 * (rows shaped like the tables in supabase/migrations; feiertage may be date
 * strings or { datum } rows). Returns { datum, sollTick, istTick, gutschriftTick,
 * arbeitTick, saldoTick, pauseAbzugTick, abwesenheit, feiertag }.
 */
export function tagesBilanz(datum, data) {
  // F-32: after the exit date there is no target, no actual and no credit at all.
  if (nachAustritt(datum, data)) {
    return { datum, sollTick: 0, istTick: 0, gutschriftTick: 0, arbeitTick: 0, pauseAbzugTick: 0, saldoTick: 0, abwesenheit: null, feiertag: false, nachAustritt: true };
  }
  const sollTick = sollAm(datum, data);
  const eintraege = (data.zeiteintraege ?? []).filter((e) => e.datum === datum);
  const arbeit = istAusEintraegen(eintraege);

  const abw = (data.abwesenheiten ?? []).filter((a) => a.von <= datum && datum <= a.bis);
  const gutschreibend = abw.find((a) => GUTSCHRIFT_ARTEN.has(a.art));
  const istFeiertag = (data.feiertage ?? []).some((f) => (typeof f === 'string' ? f : f.datum) === datum);

  // Credit at most once per day, and only if the roster has duty (sollTick > 0): A9.
  const gutschriftTick = sollTick > 0 && (gutschreibend || istFeiertag) ? sollTick : 0;
  const istTick = arbeit.istTick + gutschriftTick;
  return {
    datum,
    sollTick,
    istTick,
    gutschriftTick,
    arbeitTick: arbeit.istTick,
    pauseAbzugTick: arbeit.abzugTick,
    saldoTick: istTick - sollTick,
    abwesenheit: abw.length ? abw[0].art : null,
    feiertag: istFeiertag,
  };
}

/**
 * Sum of day balances from..to (inclusive), clipped to the start date `ab` if given.
 * Returns { sollTick, istTick, saldoTick }.
 */
export function periodenSumme(von, bis, data, ab = null) {
  let soll = 0;
  let ist = 0;
  for (const tag of tageZwischen(von, bis)) {
    if (ab && tag < ab) continue;
    const b = tagesBilanz(tag, data);
    soll += b.sollTick;
    ist += b.istTick;
  }
  return { sollTick: soll, istTick: ist, saldoTick: ist - soll };
}

/**
 * Week (Mon..Sun) containing the date. Options: { ab, bis }.
 * ab  = start date of the person (days before do not count),
 * bis = cut-off date ("Soll bis heute"): target, actual and balance only up to and
 *       including this day. The cut-off is passed in, the core never reads the clock.
 * Returns { von, bis, bisStichtag, sollTick, istTick, saldoTick, sollGanzTick } where
 * sollGanzTick is the target of the whole period.
 */
export function wochenSaldo(datum, data, opts = {}) {
  const von = wochenstart(datum);
  return periode(von, datumVonTag(tageSeit1970(von) + 6), data, opts);
}

/** Calendar month containing the date; same options and result as wochenSaldo. */
export function monatsSaldo(datum, data, opts = {}) {
  const { von, bis } = monatsGrenzen(datum);
  return periode(von, bis, data, opts);
}

function periode(von, bis, data, { ab = null, bis: stichtag = null } = {}) {
  const ende = stichtag && stichtag < bis ? stichtag : bis;
  const bisher = ende < von ? { sollTick: 0, istTick: 0, saldoTick: 0 } : periodenSumme(von, ende, data, ab);
  const ganz = ende === bis ? bisher : periodenSumme(von, bis, data, ab);
  return { von, bis, bisStichtag: ende, ...bisher, sollGanzTick: ganz.sollTick };
}

/**
 * Carry-over (ticks) up to and including `bisDatum`: start balance + all day balances
 * from `startdatum`. Always recomputed from the raw entries, nothing cached (A14, A15).
 * `startsaldoMin` is the database field mitarbeitende.startsaldo_min.
 */
export function uebertrag(bisDatum, { startsaldoMin = 0, startdatum }, data) {
  assertGanz(startsaldoMin);
  if (bisDatum < startdatum) return startsaldoMin * TICKS_PRO_MINUTE;
  return startsaldoMin * TICKS_PRO_MINUTE + periodenSumme(startdatum, bisDatum, data, startdatum).saldoTick;
}

/**
 * Overtime notice (Kann): true as soon as the balance reaches the limit (exactly 40:00 triggers).
 * The limit is a parameter in minutes (set by the Leitung), default 40 h.
 */
export function hinweisPlus(saldoTick, grenzeMin = 40 * 60) {
  assertGanz(grenzeMin);
  return saldoTick >= grenzeMin * TICKS_PRO_MINUTE;
}

/**
 * Remaining vacation (Kann): entitlement minus vacation days taken in the year.
 * Only absence type "urlaub" counts (not krank, entlastungstag, freizeitausgleich), only on
 * duty days (per roster) and not on public holidays.
 * Returns { genommenTage, resturlaubTage }.
 */
export function resturlaub(jahr, urlaubsanspruchTage, data) {
  const feiertage = new Set((data.feiertage ?? []).map((f) => (typeof f === 'string' ? f : f.datum)));
  const gezaehlt = new Set();
  for (const a of data.abwesenheiten ?? []) {
    if (a.art !== 'urlaub') continue;
    for (const tag of tageZwischen(a.von, a.bis)) {
      if (!tag.startsWith(`${jahr}-`) || feiertage.has(tag)) continue;
      if (diensttage(data.dienstplan, tag).has(wochentagIso(tag))) gezaehlt.add(tag);
    }
  }
  return { genommenTage: gezaehlt.size, resturlaubTage: urlaubsanspruchTage - gezaehlt.size };
}

// ---------------------------------------------------------------------------
// F-33: open days
// ---------------------------------------------------------------------------

/**
 * Past duty days without any entry and without any absence (A23: they count as minus).
 * von..bis inclusive, clipped to the start date `ab` and to the exit date (data.austritt).
 * `bis` is passed in (the core never reads the clock): callers hand over "yesterday", because
 * today can still be filled in. Public holidays and days without target are never open; every
 * absence type (also Freizeitausgleich) and every time entry (also Fortbildung) closes a day.
 * Returns the sorted list of dates; the first one is the jump target, .length the count.
 */
export function offeneTage(von, bis, data, ab = null) {
  const out = [];
  if (bis < von) return out;
  for (const tag of tageZwischen(von, bis)) {
    if (ab && tag < ab) continue;
    if (nachAustritt(tag, data)) break;
    if (sollAm(tag, data) <= 0) continue;
    if ((data.feiertage ?? []).some((f) => (typeof f === 'string' ? f : f.datum) === tag)) continue;
    if ((data.zeiteintraege ?? []).some((e) => e.datum === tag)) continue;
    if ((data.abwesenheiten ?? []).some((a) => a.von <= tag && tag <= a.bis)) continue;
    out.push(tag);
  }
  return out;
}

// ---------------------------------------------------------------------------
// F-34: remaining vacation with carry-over across the year change
// ---------------------------------------------------------------------------

export const STANDARD_VERFALL = '03-31'; // "MM-TT", can be changed by the Leitung

/** Counted vacation days of a year (sorted dates): type "urlaub" on duty days, not on holidays. */
export function urlaubstageImJahr(jahr, data) {
  const feiertage = new Set((data.feiertage ?? []).map((f) => (typeof f === 'string' ? f : f.datum)));
  const gezaehlt = new Set();
  for (const a of data.abwesenheiten ?? []) {
    if (a.art !== 'urlaub') continue;
    for (const tag of tageZwischen(a.von, a.bis)) {
      if (!tag.startsWith(`${jahr}-`) || feiertage.has(tag)) continue;
      if (diensttage(data.dienstplan, tag).has(wochentagIso(tag))) gezaehlt.add(tag);
    }
  }
  return [...gezaehlt].sort();
}

/**
 * Remaining vacation of `jahr` including the carry-over from the previous year.
 * - Entitlement of a year = urlaubstage_jahr of the contract valid at the end of that year; for the
 *   year of `bezugsdatum` the contract valid on that date (a change mid-year switches the entitlement,
 *   exactly like resturlaub()). No pro-rata share for an entry during the year (deliberately).
 * - Unused vacation (entitlement + carry - taken) of a year moves to the next year, but never below 0.
 *   The carry starts with the start date: the year of `startdatum` and earlier have no carry-in.
 * - Vacation taken in a year uses the carry first. Carry that is not used up by the cut-off day
 *   (`stichtag` "MM-TT", inclusive: a day taken ON the cut-off day still uses it) expires.
 * Options: { startdatum, stichtag = '03-31', bezugsdatum } (bezugsdatum = "today", passed in).
 * Returns { anspruchTage, genommenTage, uebertragTage (carry-in), uebertragOffenTage (carry still
 * usable), verfallenTage, resturlaubTage, verfallDatum }.
 */
export function resturlaubMitUebertrag(jahr, data, { startdatum, stichtag = STANDARD_VERFALL, bezugsdatum }) {
  const startJahr = Number(String(startdatum).slice(0, 4));
  const anspruchVon = (j) => {
    const ende = `${j}-12-31`;
    const v = vertragAm(data.vertraege, bezugsdatum && bezugsdatum < ende && bezugsdatum.startsWith(`${j}-`) ? bezugsdatum : ende);
    return v ? Number(v.urlaubstage_jahr) : 0;
  };
  let carry = 0;
  for (let j = startJahr; j <= jahr; j++) {
    const anspruch = anspruchVon(j);
    const tage = urlaubstageImJahr(j, data);
    const verfall = `${j}-${stichtag}`;
    const bisStichtag = tage.filter((t) => t <= verfall).length;
    const vomUebertrag = Math.min(carry, bisStichtag);
    const eigen = tage.length - vomUebertrag;
    if (j === jahr) {
      const abgelaufen = !!bezugsdatum && bezugsdatum > verfall;
      const offen = abgelaufen ? 0 : carry - vomUebertrag;
      return {
        anspruchTage: anspruch, genommenTage: tage.length, uebertragTage: carry, uebertragOffenTage: offen,
        verfallenTage: abgelaufen ? carry - vomUebertrag : 0, resturlaubTage: offen + anspruch - eigen, verfallDatum: verfall,
      };
    }
    carry = Math.max(0, anspruch - eigen); // leftover carry of year j expired at its cut-off day
  }
  // jahr before the start year: no carry, plain entitlement (the caller shows what it has)
  const anspruch = anspruchVon(jahr);
  const n = urlaubstageImJahr(jahr, data).length;
  return { anspruchTage: anspruch, genommenTage: n, uebertragTage: 0, uebertragOffenTage: 0, verfallenTage: 0, resturlaubTage: anspruch - n, verfallDatum: `${jahr}-${stichtag}` };
}
