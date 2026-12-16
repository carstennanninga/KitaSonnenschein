// View models: they turn stored rows into the numbers the screens show. Every number comes
// from rechenkern.js; this file only picks the right period, passes the cut-off date and
// formats. There is deliberately no second calculation here.
import {
  tagesBilanz, istAusEintraegen, wochenSaldo, monatsSaldo, uebertrag, hinweisPlus, vertragAm, dienstplanAm,
  monatsGrenzen, tageZwischen, formatDauer, TICKS_PRO_SEKUNDE, tagessoll, anzahlArbeitstage,
  offeneTage, endsaldo, nachAustritt, resturlaubMitUebertrag, STANDARD_VERFALL,
} from './rechenkern.js';
import { ABWESENHEIT_ARTEN, ARTEN, ZEIT_ART_NAMEN, WOCHENTAGE, minutenText, addTage, wochentagKurz, datumKurz, zeitKurz, isoKw, datumDe } from './logik.js';
import { wochenstart } from './rechenkern.js';

/** Core input of one person: rows of the tables, shaped like the migration. */
export const leereDaten = () => ({ vertraege: [], dienstplan: [], zeiteintraege: [], abwesenheiten: [], feiertage: [] });

const startOpt = (profil) => ({ startsaldoMin: profil.startsaldo_min ?? 0, startdatum: profil.startdatum });

/** F-32: the exit date lives on the profile; the core reads it from the data it is handed. */
export const mitAustritt = (daten, profil) => (profil.austritt ? { ...daten, austritt: profil.austritt } : daten);

/** True from the day after the exit date on (no target any more): the person moves to "Ausgeschieden". */
export const istAusgeschieden = (profil, heute) => !!profil.austritt && profil.austritt < heute;

/** F-32: final balance of a person with an exit date (null without one). */
export const endsaldoPerson = (profil, daten) => endsaldo({ ...startOpt(profil), austritt: profil.austritt ?? null }, daten);

/** Balance (ticks) of a person "as of today": start balance + all days up to and including today. */
export const saldoHeute = (profil, daten, heute) => uebertrag(heute, startOpt(profil), mitAustritt(daten, profil));

/**
 * F-33: past duty days without entry and absence (A23: they count as minus). Today is not included,
 * it can still be filled in. Returns { anzahl, erster, tage }.
 */
export function offeneTageInfo(daten, profil, heute) {
  const tage = offeneTage(profil.startdatum, addTage(heute, -1), mitAustritt(daten, profil), profil.startdatum);
  return { anzahl: tage.length, erster: tage[0] ?? null, tage };
}

export const hatHinweis = (saldoTick, grenzeMin) => hinweisPlus(saldoTick, grenzeMin);

// ---------------------------------------------------------------------------
// Day: live preview of the form (without saving)
// ---------------------------------------------------------------------------

/**
 * Preview of one day for the form state { art, bloecke: [{beginn, ende}] }.
 * The form replaces what is stored for that day: entries and absences of the day are
 * swapped for the form content and then handed to the core.
 */
export function tagVorschau(daten, datum, form) {
  const fix = ABWESENHEIT_ARTEN.has(form.art);
  const gueltig = form.bloecke.filter((b) => b.beginn && b.ende);
  const eintraege = fix || form.art === 'feiertag' ? [] : gueltig.map((b) => ({ datum, beginn: b.beginn, ende: b.ende, art: form.art === 'fortbildung' ? 'fortbildung' : (b.art ?? 'kernzeit'), notiz: b.notiz ?? null }));
  const d2 = {
    ...daten,
    zeiteintraege: [...daten.zeiteintraege.filter((e) => e.datum !== datum), ...eintraege],
    abwesenheiten: [...daten.abwesenheiten.filter((a) => !(a.von <= datum && datum <= a.bis)), ...(fix ? [{ von: datum, bis: datum, art: form.art }] : [])],
  };
  const bil = tagesBilanz(datum, d2);
  const arbeit = istAusEintraegen(eintraege);
  // overlap check through the core: summed single blocks vs. merged total
  const einzeln = eintraege.reduce((s, e) => s + istAusEintraegen([e]).bruttoTick, 0);
  const ueberlappt = einzeln > arbeit.bruttoTick;
  const endeVorBeginn = form.bloecke.some((b) => b.beginn && b.ende && b.ende <= b.beginn);
  // planning-time share of the daily target: same core formula with Grundzeit 0, so the ticks match
  const vertrag = vertragAm(daten.vertraege, datum);
  const nTage = anzahlArbeitstage(daten.dienstplan, datum);
  const vzTick = vertrag && vertrag.vz_min > 0 && nTage > 0 && bil.sollTick > 0 ? tagessoll(0, vertrag.vz_min, nTage) : 0;
  return {
    bil,
    vzTick,
    bruttoTick: arbeit.bruttoTick,
    pauseTick: bil.pauseAbzugTick,
    festerTag: fix || form.art === 'feiertag',
    warnung: endeVorBeginn
      ? 'Ein Block endet nicht nach seinem Beginn, er zählt nicht mit.'
      : ueberlappt
        ? 'Blöcke überschneiden sich, doppelte Zeit zählt nur einmal.'
        : form.art === 'feiertag' && bil.sollTick === 0
          ? 'Kein Soll laut Dienstplan: keine Gutschrift.'
          : '',
    pauseText: pauseText(arbeit, form),
  };
}

function pauseText(a, form) {
  if (ABWESENHEIT_ARTEN.has(form.art) || form.art === 'feiertag') return 'Bei Abwesenheit wird keine Pause berechnet.';
  const d = (t) => formatDauer(t);
  const min = (t) => `${Math.round(t / (60 * TICKS_PRO_SEKUNDE))} min`;
  if (!a.bruttoTick) return 'Ab 6 h Arbeitszeit sind mindestens 30 min Pause nötig (ab 9 h: 45 min).';
  if (!a.erforderlichTick) return 'Bis 6 h Arbeitszeit ist keine Pause nötig.';
  if (!a.abzugTick) return `Ab 6 h sind ${min(a.erforderlichTick)} Pause nötig. Die Lücke zwischen den Blöcken (${d(a.lueckenTick)}) zählt schon als Pause.`;
  if (!a.lueckenTick) return `Ab 6 h sind ${min(a.erforderlichTick)} Pause nötig. Keine Lücke zwischen den Blöcken, daher wird automatisch abgezogen.`;
  return `${min(a.erforderlichTick)} Pause nötig, Lücke ${d(a.lueckenTick)}: der Rest (${d(a.abzugTick)}) wird abgezogen.`;
}

/** What is stored for a day: the form state to start with. */
export function tagAusgangszustand(daten, datum) {
  const abw = daten.abwesenheiten.find((a) => a.von <= datum && datum <= a.bis);
  const eintraege = daten.zeiteintraege.filter((e) => e.datum === datum).sort((a, b) => a.beginn.localeCompare(b.beginn));
  const istFeiertag = daten.feiertage.some((f) => (typeof f === 'string' ? f : f.datum) === datum);
  if (abw) return { gespeichert: true, art: abw.art, bloecke: [], eintraege };
  if (eintraege.length) {
    const nurFortbildung = eintraege.every((e) => e.art === 'fortbildung');
    return { gespeichert: true, art: nurFortbildung ? 'fortbildung' : 'arbeit', bloecke: eintraege.map((e) => ({ beginn: zeitKurz(e.beginn), ende: zeitKurz(e.ende), art: e.art ?? 'kernzeit', notiz: e.notiz ?? '' })), eintraege };
  }
  return { gespeichert: istFeiertag, art: istFeiertag ? 'feiertag' : 'arbeit', bloecke: [], eintraege };
}

// ---------------------------------------------------------------------------
// Week
// ---------------------------------------------------------------------------

/** Suffix for a block that is not plain Kernzeit, e.g. " (Verfügungszeit)". */
const zeitArtZusatz = (e) => (e.art && e.art !== 'kernzeit' && e.art !== 'fortbildung' ? ` (${ZEIT_ART_NAMEN[e.art] ?? e.art})` : '');

/** Second line of a week row: status and times; "Gearbeitet" is left out where times are shown (they say it). */
export const wochenDetail = (t) => (t.status === 'Gearbeitet' && t.zeiten ? t.zeiten : `${t.status}${t.zeiten ? ` · ${t.zeiten}` : ''}`);

const minutenZwischen = (von, bis) => { const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); return Math.max(0, m(bis) - m(von)); };

/**
 * F-05/A21: Verfuegungszeit is a weekly value. "vorgesehen" = VZ per week of the contract valid in
 * that week, "eingetragen" = sum of the blocks with type Verfügungszeit (Mon-Sun). Display only,
 * Soll/Ist/Saldo are not touched. Returns { vorgesehenMin, eingetragenMin }.
 */
export function vzWoche(daten, von, bis, heute) {
  const bezug = heute < von ? von : heute < bis ? heute : bis; // contract valid on the last day that already counts
  const vertrag = vertragAm(daten.vertraege, bezug);
  const eingetragenMin = daten.zeiteintraege
    .filter((e) => e.datum >= von && e.datum <= bis && e.art === 'verfuegungszeit')
    .reduce((s, e) => s + minutenZwischen(zeitKurz(e.beginn), zeitKurz(e.ende)), 0);
  return { vorgesehenMin: vertrag ? Number(vertrag.vz_min) || 0 : 0, eingetragenMin };
}

/** Seven day rows plus the week total ("Soll bis heute"). */
export function wochenModell(daten, profil, datum, heute) {
  const von = wochenstart(datum);
  daten = mitAustritt(daten, profil);
  const tage = tageZwischen(von, addTage(von, 6)).map((tag) => {
    const zukunft = tag > heute;
    const vorStart = tag < profil.startdatum;
    const ausgeschieden = nachAustritt(tag, daten);
    const b = tagesBilanz(tag, daten);
    const eintraege = daten.zeiteintraege.filter((e) => e.datum === tag).sort((x, y) => x.beginn.localeCompare(y.beginn));
    let status;
    if (vorStart) status = 'vor Start';
    else if (ausgeschieden) status = 'ausgeschieden';
    else if (zukunft) status = b.abwesenheit ? `${ARTEN[b.abwesenheit]} (geplant)` : 'später';
    else if (b.abwesenheit) status = ARTEN[b.abwesenheit];
    else if (eintraege.length) status = eintraege.every((e) => e.art === 'fortbildung') ? 'Fortbildung' : 'Gearbeitet';
    else if (b.feiertag) status = 'Feiertag';
    else if (b.sollTick > 0) status = tag === heute ? 'heute' : 'offen'; // same rule as the banner: today is not open yet
    else status = 'dienstfrei';
    return {
      datum: tag, label: `${wochentagKurz(tag)} ${datumKurz(tag)}`, status, zaehlt: !zukunft && !vorStart && !ausgeschieden,
      zeiten: eintraege.map((e) => `${zeitKurz(e.beginn)}–${zeitKurz(e.ende)}${zeitArtZusatz(e)}`).join(' + '), bil: b, offen: status === 'offen',
      notizen: eintraege.filter((e) => e.notiz).map((e) => `${ZEIT_ART_NAMEN[e.art] ?? e.art}: ${e.notiz}`),
    };
  });
  const summe = wochenSaldo(datum, daten, { ab: profil.startdatum, bis: heute });
  const bis = addTage(von, 6);
  return { von, bis, kw: isoKw(datum), tage, summe, laufend: heute >= von && heute <= bis, vz: vzWoche(daten, von, bis, heute) };
}

// ---------------------------------------------------------------------------
// Month
// ---------------------------------------------------------------------------

export function monatsModell(daten, profil, datum, heute, grenzeMin, verfall = STANDARD_VERFALL) {
  daten = mitAustritt(daten, profil);
  const { von, bis } = monatsGrenzen(datum);
  const ende = heute < bis ? heute : bis;
  const opt = startOpt(profil);
  const m = monatsSaldo(datum, daten, { ab: profil.startdatum, bis: heute });
  const uebertragTick = uebertrag(addTage(von, -1), opt, daten);
  const saldoTick = ende < von ? uebertragTick : uebertrag(ende, opt, daten);
  const vertrag = vertragAm(daten.vertraege, ende < von ? von : ende);
  let urlaub = null, urlaubUebertrag = null;
  if (vertrag) {
    // F-34: carry-over from the previous year, expiring at the cut-off day set by the Leitung
    const r = resturlaubMitUebertrag(Number(datum.slice(0, 4)), daten, { startdatum: profil.startdatum, stichtag: verfall, bezugsdatum: ende < von ? von : ende });
    urlaub = { anspruch: Number(vertrag.urlaubstage_jahr), genommen: r.genommenTage, rest: r.resturlaubTage };
    if (r.uebertragOffenTage > 0) urlaubUebertrag = { tage: r.uebertragOffenTage, verfallDatum: r.verfallDatum };
  }
  return {
    von, bis, ende, laufend: heute >= von && heute <= bis, istZukunft: heute < von,
    sollTick: m.sollTick, istTick: m.istTick, monatSaldoTick: m.saldoTick,
    uebertragTick, uebertragAusStart: addTage(von, -1) < profil.startdatum, saldoTick,
    hinweis: hinweisPlus(saldoTick, grenzeMin), urlaub, urlaubUebertrag,
  };
}

// ---------------------------------------------------------------------------
// Stammdaten (current values of a person) and Monatsbogen
// ---------------------------------------------------------------------------

/** Values shown in the Stammdaten form: contract and roster valid today (or the first one). */
export function stammdatenAktuell(daten, heute) {
  const sortiert = [...daten.vertraege].sort((a, b) => a.gueltig_ab.localeCompare(b.gueltig_ab));
  const v = vertragAm(daten.vertraege, heute) ?? sortiert[0] ?? null;
  const tage = [false, false, false, false, false, false, false];
  const zeiten = tage.map(() => ({ beginn: '', ende: '' }));
  const mehrfach = [...tage];
  const planDatum = v ? (v.gueltig_ab > heute ? v.gueltig_ab : heute) : heute;
  const zeilen = [...dienstplanAm(daten.dienstplan, planDatum)].sort((a, b) => String(a.beginn ?? '').localeCompare(String(b.beginn ?? '')));
  for (const d of zeilen) {
    const i = d.wochentag - 1;
    if (tage[i]) { mehrfach[i] = true; continue; } // split duty: the first range is editable, the rest is kept
    tage[i] = true;
    zeiten[i] = { beginn: d.beginn ? zeitKurz(d.beginn) : '', ende: d.ende ? zeitKurz(d.ende) : '' };
  }
  return { vertrag: v, tage, zeiten, mehrfach };
}

export const tagessollTick = (grundMin, vzMin, n) => tagessoll(grundMin, vzMin, n);

/** Rows of the Monatsbogen (print sheet). Days after today and before the start do not count. */
export function bogenModell(daten, profil, datum, heute, grenzeMin, verfall = STANDARD_VERFALL) {
  const roh = daten;
  daten = mitAustritt(daten, profil);
  const { von, bis } = monatsGrenzen(datum);
  const zeilen = tageZwischen(von, bis).map((tag) => {
    const b = tagesBilanz(tag, daten);
    const zaehlt = tag <= heute && tag >= profil.startdatum && !nachAustritt(tag, daten);
    const eintraege = daten.zeiteintraege.filter((e) => e.datum === tag).sort((x, y) => x.beginn.localeCompare(y.beginn));
    const zeiten = eintraege.length
      ? eintraege.map((e) => `${zeitKurz(e.beginn)}–${zeitKurz(e.ende)}${zeitArtZusatz(e)}`).join(' + ')
      : b.abwesenheit ? ARTEN[b.abwesenheit] : b.feiertag ? 'Feiertag' : '';
    const offen = zaehlt && !eintraege.length && !b.abwesenheit && !b.feiertag && b.sollTick > 0 && tag < heute; // same rule as the week: an open day counts as 0:00
    return { datum: tag, label: `${wochentagKurz(tag)} ${datumDe(tag)}`, zeiten: zeiten || (offen ? 'offen' : ''), zaehlt, bil: b, offen };
  });
  return { zeilen, monat: monatsModell(roh, profil, datum, heute, grenzeMin, verfall) };
}

// ---------------------------------------------------------------------------
// "Mein Konto": the own contract and duty roster, read only (same data the person already reads for week/month)
// ---------------------------------------------------------------------------

/** Text of one contract version: "23:00 h/Woche (Grundzeit 21:00 + Verfügungszeit 2:00), 5 Arbeitstage". */
export function vertragText(v, arbeitstage) {
  const vz = v.vz_min ?? 0;
  return `${minutenText(v.grundzeit_min + vz)} h/Woche (Grundzeit ${minutenText(v.grundzeit_min)} + Verfügungszeit ${minutenText(vz)}), ${arbeitstage} ${arbeitstage === 1 ? 'Arbeitstag' : 'Arbeitstage'}`;
}

/** The same contract version as separate values for the account page. */
export function vertragTeile(v, arbeitstage) {
  const vz = v.vz_min ?? 0;
  return { wochen: minutenText(v.grundzeit_min + vz), grund: minutenText(v.grundzeit_min), vz: minutenText(vz), tage: arbeitstage };
}

/** Working days of a version = distinct weekdays of the duty roster valid from its start. */
const arbeitstageAb = (daten, datum) => new Set(dienstplanAm(daten.dienstplan, datum).map((d) => d.wochentag)).size;

/**
 * Contract and roster of one person for the page "Mein Konto".
 * -> { aktuell: { text, seit } | null, kuenftig: { text, ab } | null, plan: [{ tag, text }] | null }
 * Persons without a contract (Leitung/Traeger without own hours) give nulls, so the cards are left out.
 */
export function kontoSicht(daten, heute) {
  const aktuell = vertragAm(daten.vertraege, heute);
  const spaeter = [...daten.vertraege].filter((v) => v.gueltig_ab > heute).sort((a, b) => a.gueltig_ab.localeCompare(b.gueltig_ab))[0] ?? null;
  const zeile = (v) => vertragText(v, arbeitstageAb(daten, v.gueltig_ab));
  const aktuellDienst = dienstplanAm(daten.dienstplan, heute);
  let plan = null;
  if (aktuell || aktuellDienst.length) {
    plan = WOCHENTAGE.map((tag, i) => {
      const zeilen = aktuellDienst.filter((d) => d.wochentag === i + 1).sort((a, b) => String(a.beginn ?? '').localeCompare(String(b.beginn ?? '')));
      const text = zeilen.length ? zeilen.map((d) => (d.beginn && d.ende ? `${zeitKurz(d.beginn)}–${zeitKurz(d.ende)}` : 'Dienst')).join(' + ') : 'frei';
      return { tag, text };
    });
  }
  return {
    aktuell: aktuell ? { text: zeile(aktuell), seit: aktuell.gueltig_ab, teile: vertragTeile(aktuell, arbeitstageAb(daten, aktuell.gueltig_ab)) } : null,
    kuenftig: spaeter ? { text: zeile(spaeter), ab: spaeter.gueltig_ab, teile: vertragTeile(spaeter, arbeitstageAb(daten, spaeter.gueltig_ab)) } : null,
    plan,
  };
}
