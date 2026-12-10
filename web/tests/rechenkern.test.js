// Tests for web/js/rechenkern.js. Run: node --test web/tests/
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  MINUS, parseZeit, formatDauer, formatSaldo, parseDauer, wochentagIso, wochenstart,
  tagessoll, sollAm, periodenSumme, hinweisPlus, resturlaub, anzahlArbeitstage, istAusEintraegen, tagesBilanz, wochenSaldo, monatsSaldo, uebertrag,
} from '../js/rechenkern.js';

const MIN = 60 * 420; // ticks per minute (1 tick = 1/420 s)
const e = (beginn, ende) => ({ beginn, ende });
const ist = (...paare) => formatDauer(istAusEintraegen(paare.map(([b, en]) => e(b, en))).istTick);

// Fixture: Leitung, 25 h + 2 h VZ, duty Mon-Fri. 2026-12-07 is a Monday.
const leitung = {
  vertraege: [{ gueltig_ab: '2026-01-01', grundzeit_min: 25 * 60, vz_min: 2 * 60 }],
  dienstplan: [1, 2, 3, 4, 5].map((w) => ({ gueltig_ab: '2026-01-01', wochentag: w, beginn: '08:00', ende: '13:00' })),
  zeiteintraege: [], abwesenheiten: [], feiertage: [],
};

describe('Anzeige h:mm', () => {
  test('positive und negative Werte', () => {
    assert.equal(formatDauer(324 * MIN), '5:24');
    assert.equal(formatDauer(0), '0:00');
    assert.equal(formatDauer(-36 * MIN), `${MINUS}0:36`);
    assert.equal(formatDauer(-36 * MIN, '-'), '-0:36');
    assert.equal(formatDauer(-75 * MIN), `${MINUS}1:15`);
    assert.equal(formatDauer((65 * 3600 + 5 * 60) * 420), '65:05');
  });
  test('Saldo mit Pluszeichen', () => {
    assert.equal(formatSaldo(90 * MIN), '+1:30');
    assert.equal(formatSaldo(0), '0:00');
    assert.equal(formatSaldo(-5 * MIN), `${MINUS}0:05`);
  });
  test('Rückwandlung', () => {
    assert.equal(parseDauer('5:24'), 324 * MIN);
    assert.equal(parseDauer('-0:36'), -36 * MIN);
    assert.equal(parseDauer(`${MINUS}0:36`), -36 * MIN);
    assert.equal(parseDauer('+1:05'), 65 * MIN);
  });
  test('Gebrochene Ticks werden abgelehnt, Sekunden nur wenn nicht glatt', () => {
    assert.throws(() => formatDauer(1.5));
    assert.equal(formatDauer(24750 * 420), '6:52:30');
    assert.equal(formatDauer(-30 * 420), `${MINUS}0:00:30`);
    assert.equal(parseDauer('6:52:30'), 24750 * 420);
  });
});

describe('Datum', () => {
  test('Wochentag ISO und Wochenstart', () => {
    assert.equal(wochentagIso('2026-12-07'), 1);
    assert.equal(wochentagIso('2026-12-13'), 7);
    assert.equal(wochenstart('2026-12-13'), '2026-12-07');
    assert.equal(wochenstart('2026-12-07'), '2026-12-07');
  });
});

describe('Tagessoll (A4, A5)', () => {
  test('Leitung 25 h + 2 h VZ, 5 Tage = 5:24', () => {
    assert.equal(formatDauer(tagessoll(25 * 60, 2 * 60, 5)), '5:24');
  });
  test('Kollegin Mo–Do: 27 h auf 4 Tage = 6:45', () => {
    assert.equal(formatDauer(tagessoll(25 * 60, 2 * 60, 4)), '6:45');
  });
  test('Arbeitstage kommen aus dem Dienstplan, doppelte Blöcke zählen einmal', () => {
    const plan = [1, 1, 2, 3, 4].map((w) => ({ gueltig_ab: '2026-01-01', wochentag: w }));
    assert.equal(anzahlArbeitstage(plan, '2026-12-07'), 4);
  });
  test('Nicht teilbar: exakt, sekundengenau (27:30 / 4 = 6:52:30)', () => {
    assert.equal(formatDauer(tagessoll(25 * 60, 150, 4)), '6:52:30');
  });
  test('Dienstplan und Vertrag gelten ab Datum', () => {
    const d = { ...leitung, vertraege: [...leitung.vertraege, { gueltig_ab: '2026-12-01', grundzeit_min: 20 * 60, vz_min: 0 }] };
    assert.equal(tagesBilanz('2026-11-30', d).sollTick, (324) * MIN);
    assert.equal(tagesBilanz('2026-12-01', d).sollTick, (240) * MIN);
  });
  test('Dienstfreier Tag: Soll 0', () => {
    assert.equal(tagesBilanz('2026-12-12', leitung).sollTick, (0) * MIN); // Saturday
  });
});

describe('Rechenbeispiele aus dem Plan (7 Fälle)', () => {
  test('1 Tagessoll Leitung = 5:24', () => {
    assert.equal(tagesBilanz('2026-12-07', leitung).sollTick, (324) * MIN);
  });
  test('2 Urlaubstag Leitung: Ist = 5:24', () => {
    const b = tagesBilanz('2026-12-07', { ...leitung, abwesenheiten: [{ von: '2026-12-07', bis: '2026-12-07', art: 'urlaub' }] });
    assert.equal(formatDauer(b.istTick), '5:24');
    assert.equal(b.saldoTick, (0) * MIN);
  });
  test('3 Pause über 6 h: 8:00–15:00 = 6:30', () => assert.equal(ist(['08:00', '15:00']), '6:30'));
  test('4 Genau 6 h: 8:00–14:00 = 6:00', () => assert.equal(ist(['08:00', '14:00']), '6:00'));
  test('5 Geteilter Dienst 8–13 + 14–17 = 8:00', () => assert.equal(ist(['08:00', '13:00'], ['14:00', '17:00']), '8:00'));
  test('6 Gestückelt 16:00–17:00 + 17:00–17:15 = 1:15', () => assert.equal(ist(['16:00', '17:00'], ['17:00', '17:15']), '1:15'));
  test('7 Kollegin Mo–Do: 8:30 + 3:00 + 8:30 + 3:00 = 23:00', () => {
    const tage = [['08:00', '17:00'], ['14:00', '17:00'], ['08:00', '17:00'], ['14:00', '17:00']];
    const summe = tage.reduce((s, [b, en]) => s + istAusEintraegen([e(b, en)]).istTick, 0);
    assert.equal(formatDauer(summe), '23:00');
  });
});

describe('Pausenregel – Randfälle (A6)', () => {
  test('genau 6:00 ohne Pause', () => assert.equal(ist(['08:00', '14:00']), '6:00'));
  test('6:01 → 30 min Abzug', () => assert.equal(ist(['08:00', '14:01']), '5:31'));
  test('genau 9:00 → 30 min', () => assert.equal(ist(['08:00', '17:00']), '8:30'));
  test('9:01 → 45 min', () => assert.equal(ist(['08:00', '17:01']), '8:16'));
  test('Lücke von 30 min reicht, kein Abzug', () => assert.equal(ist(['08:00', '12:00'], ['12:30', '15:00']), '6:30'));
  test('Lücke von 10 min: nur Differenz (20 min) wird abgezogen', () => {
    const r = istAusEintraegen([e('08:00', '12:00'), e('12:10', '15:00')]);
    assert.equal(r.bruttoTick, (410) * MIN);
    assert.equal(r.abzugTick, (20) * MIN);
    assert.equal(r.istTick, (390) * MIN);
  });
  test('über 9 h mit 30 min Lücke: 15 min fehlen', () => {
    assert.equal(ist(['07:00', '12:00'], ['12:30', '17:00']), '9:15'); // 9:30 brutto − 15
  });
  test('über 9 h mit 1 h Lücke: kein Abzug', () => assert.equal(ist(['07:00', '12:00'], ['13:00', '18:00']), '10:00'));
  test('Reihenfolge egal, überlappende Einträge werden nicht doppelt gezählt', () => {
    assert.equal(ist(['10:00', '12:00'], ['08:00', '11:00']), '4:00');
  });
  test('keine Einträge → 0:00', () => assert.equal(ist(), '0:00'));
  test('Uhrzeit mit Sekunden (Postgres time) wird gelesen', () => assert.equal(parseZeit('08:15:00'), 495));
});

describe('Abwesenheiten (A3, A8, A9, A10)', () => {
  const mit = (extra) => ({ ...leitung, ...extra });
  const tag = '2026-12-08'; // Tuesday
  const abw = (art) => [{ von: tag, bis: tag, art }];

  for (const art of ['urlaub', 'krank', 'entlastungstag']) {
    test(`${art} schreibt das Tagessoll gut`, () => {
      const b = tagesBilanz(tag, mit({ abwesenheiten: abw(art) }));
      assert.equal(b.istTick, (324) * MIN);
      assert.equal(b.saldoTick, (0) * MIN);
    });
  }
  test('Freizeitausgleich: keine Gutschrift, Soll bleibt → Minus', () => {
    assert.equal(tagesBilanz(tag, mit({ abwesenheiten: abw('freizeitausgleich') })).saldoTick, (-324) * MIN);
  });
  test('Urlaub über mehrere Tage inkl. Wochenende: nur Diensttage zählen', () => {
    const d = mit({ abwesenheiten: [{ von: '2026-12-07', bis: '2026-12-13', art: 'urlaub' }] });
    const w = wochenSaldo('2026-12-09', d);
    assert.equal(w.sollTick, (5 * 324) * MIN);
    assert.equal(w.saldoTick, (0) * MIN);
  });
  test('Feiertag an Diensttag: Gutschrift', () => {
    assert.equal(tagesBilanz(tag, mit({ feiertage: [tag] })).saldoTick, (0) * MIN);
    assert.equal(tagesBilanz(tag, mit({ feiertage: [{ datum: tag, bezeichnung: 'Test' }] })).istTick, (324) * MIN);
  });
  test('Feiertag an dienstfreiem Tag: keine Gutschrift (A9)', () => {
    const b = tagesBilanz('2026-12-12', mit({ feiertage: ['2026-12-12'] }));
    assert.equal(b.istTick, (0) * MIN);
    assert.equal(b.saldoTick, (0) * MIN);
  });
  test('Urlaub und Feiertag am selben Tag: nur einmal gutgeschrieben', () => {
    assert.equal(tagesBilanz(tag, mit({ abwesenheiten: abw('urlaub'), feiertage: [tag] })).istTick, (324) * MIN);
  });
  test('Fortbildung zählt tatsächliche Stunden, Minus möglich (A10)', () => {
    const b = tagesBilanz(tag, mit({ zeiteintraege: [{ datum: tag, beginn: '09:00', ende: '12:00', art: 'fortbildung' }] }));
    assert.equal(b.istTick, (180) * MIN);
    assert.equal(formatSaldo(b.saldoTick), `${MINUS}2:24`);
  });
  test('Vertretung ohne Sonderregel: zusätzlich gearbeitet = Plus (A8)', () => {
    const b = tagesBilanz(tag, mit({ zeiteintraege: [
      { datum: tag, beginn: '08:00', ende: '13:00', art: 'kernzeit' },
      { datum: tag, beginn: '14:00', ende: '17:00', art: 'vertretung' },
    ] }));
    assert.equal(b.istTick, (480) * MIN);
    assert.equal(b.saldoTick, (156) * MIN);
  });
  test('Vertretung statt Kernzeit (Verschiebung): wie gearbeitet, hier Minus', () => {
    const b = tagesBilanz(tag, mit({ zeiteintraege: [{ datum: tag, beginn: '14:00', ende: '17:00', art: 'vertretung' }] }));
    assert.equal(b.saldoTick, (180 - 324) * MIN);
  });
  test('Arbeit am dienstfreien Tag: Soll 0, alles Plus', () => {
    const b = tagesBilanz('2026-12-12', mit({ zeiteintraege: [{ datum: '2026-12-12', beginn: '09:00', ende: '11:00', art: 'sonstiges' }] }));
    assert.equal(b.saldoTick, (120) * MIN);
  });
});

describe('Woche, Monat, Übertrag (A14, A15)', () => {
  // Week 2026-12-07..13: Mon 8:00-13:30 (5:30, no break), Tue vacation, Wed 8:00-12:00 (4:00), Thu/Fri nothing
  const data = {
    ...leitung,
    zeiteintraege: [
      { datum: '2026-12-07', beginn: '08:00', ende: '13:30', art: 'kernzeit' },
      { datum: '2026-12-09', beginn: '08:00', ende: '12:00', art: 'kernzeit' },
    ],
    abwesenheiten: [{ von: '2026-12-08', bis: '2026-12-08', art: 'urlaub' }],
  };
  test('Wochensaldo = Ist − Soll', () => {
    const w = wochenSaldo('2026-12-10', data);
    assert.equal(w.von, '2026-12-07');
    assert.equal(w.bis, '2026-12-13');
    assert.equal(w.sollTick, (1620) * MIN);
    assert.equal(w.istTick, (330 + 324 + 240) * MIN);
    assert.equal(formatSaldo(w.saldoTick), `${MINUS}12:06`);
  });
  test('Monatssaldo summiert alle Tage des Kalendermonats', () => {
    const m = monatsSaldo('2026-12-15', data);
    assert.equal(m.von, '2026-12-01');
    assert.equal(m.bis, '2026-12-31');
    assert.equal(m.sollTick, (23 * 324) * MIN); // Dec 2026 has 23 weekdays
    assert.equal(m.saldoTick, (330 + 324 + 240 - 23 * 324) * MIN);
  });
  test('Übertrag = Startsaldo + alle Salden ab Startdatum', () => {
    const stamm = { startsaldoMin: 600, startdatum: '2026-12-07' };
    assert.equal(uebertrag('2026-12-13', stamm, data), (600 + 330 + 324 + 240 - 1620) * MIN);
  });
  test('Tage vor dem Startdatum zählen nicht, vor Start nur Startsaldo', () => {
    const stamm = { startsaldoMin: 600, startdatum: '2026-12-09' };
    assert.equal(uebertrag('2026-12-09', stamm, data), (600 + 240 - 324) * MIN);
    assert.equal(uebertrag('2026-12-01', stamm, data), (600) * MIN);
  });
  test('Rückwirkende Änderung verändert den Übertrag sofort (immer neu gerechnet)', () => {
    const stamm = { startsaldoMin: 0, startdatum: '2026-12-07' };
    const vorher = uebertrag('2026-12-13', stamm, data);
    const nachher = uebertrag('2026-12-13', stamm, {
      ...data,
      zeiteintraege: [...data.zeiteintraege, { datum: '2026-12-10', beginn: '08:00', ende: '10:00', art: 'kernzeit' }],
    });
    assert.equal(nachher - vorher, (120) * MIN);
  });
  test('Jahreswechsel: Übertrag läuft einfach weiter', () => {
    const stamm = { startsaldoMin: 0, startdatum: '2026-12-28' };
    // 28.-31.12. + 1.1. (Fri), nothing entered: 5 duty days × 5:24 minus
    assert.equal(uebertrag('2027-01-01', stamm, data), (-5 * 324) * MIN);
  });
});

// Acceptance tests from Ayleen's test cases (AP 5): read in as soon as the file exists.
// Expected values are taken over unchanged; mismatches are reported, never "fixed" in the case.
const kandidaten = [
  process.env.TESTFAELLE_PFAD,
  fileURLToPath(new URL('../../docs/analyse/testfaelle.json', import.meta.url)),
  '/Users/carsten/Workspace/private/kita-wt-anforderungen/docs/analyse/testfaelle.json',
].filter(Boolean);
const testfallDatei = kandidaten.find((p) => existsSync(p));

// Cases that need functions which do not exist yet (Kann requirements): marked "offen".
const OFFEN = {};

function fuehreAus(eingabe) {
  const { abfrage: q, ...daten } = eingabe;
  const d = { zeiteintraege: [], abwesenheiten: [], feiertage: [], ...daten };
  const aus = {};
  const summe = (r) => ({ soll: formatDauer(r.sollTick), ist: formatDauer(r.istTick), saldo: formatSaldo(r.saldoTick, '-') });
  switch (q.typ) {
    case 'tagessoll': aus.tagessoll = formatDauer(sollAm(q.datum, d)); break;
    case 'tag': {
      const b = tagesBilanz(q.datum, d);
      Object.assign(aus, summe(b), { pause_abzug: formatDauer(b.pauseAbzugTick) });
      break;
    }
    case 'woche': Object.assign(aus, summe(wochenSaldo(q.datum, d, { bis: q.heute }))); break;
    case 'monat': Object.assign(aus, summe(monatsSaldo(q.datum, d, { bis: q.heute }))); break;
    case 'periode': Object.assign(aus, summe(periodenSumme(q.von, q.bis, d))); break;
    case 'uebertrag': {
      const u = uebertrag(q.bis, { startsaldoMin: q.startsaldo_min, startdatum: q.startdatum }, d);
      aus.uebertrag = formatSaldo(u, '-');
      aus.hinweis_plus = hinweisPlus(u, q.grenze_min ?? undefined);
      break;
    }
    case 'resturlaub':
      aus.resturlaub = String(resturlaub(q.jahr, q.urlaubsanspruch_tage, d).resturlaubTage);
      break;
    default: throw new Error(`Unbekannter Abfragetyp: ${q.typ}`);
  }
  return aus;
}

describe('Soll bis Stichtag, Hinweis, Resturlaub', () => {
  // Week 2026-12-07..13, Mon-Wed worked 5:24 each, Thu/Fri still to come
  const d = { ...leitung, zeiteintraege: ['07', '08', '09'].map((t) => ({ datum: `2026-12-${t}`, beginn: '08:00', ende: '13:24', art: 'kernzeit' })) };
  test('Woche bis Mittwoch: Soll 16:12, Saldo 0:00', () => {
    const w = wochenSaldo('2026-12-09', d, { bis: '2026-12-09' });
    assert.equal(formatDauer(w.sollTick), '16:12');
    assert.equal(formatSaldo(w.saldoTick), '0:00');
    assert.equal(formatDauer(w.sollGanzTick), '27:00');
  });
  test('Ohne Stichtag zählt die ganze Woche', () => {
    assert.equal(formatSaldo(wochenSaldo('2026-12-09', d).saldoTick, '-'), '-10:48');
  });
  test('Stichtag nach Periodenende ändert nichts, vor Periodenbeginn ist alles 0', () => {
    assert.equal(wochenSaldo('2026-12-09', d, { bis: '2027-01-01' }).sollTick, 27 * 60 * MIN);
    assert.equal(wochenSaldo('2026-12-09', d, { bis: '2026-12-06' }).sollTick, 0);
  });
  test('Monat bis Stichtag: 1.12.–10.12. = 8 Diensttage', () => {
    assert.equal(monatsSaldo("2026-12-10", d, { bis: "2026-12-10" }).sollTick, 8 * 324 * MIN);
  });
  test('Exakt ohne Drift: 27,5 h auf 4 Tage ergibt über die Woche genau 27:30', () => {
    const k = { vertraege: [{ gueltig_ab: '2026-01-01', grundzeit_min: 1500, vz_min: 150 }],
      dienstplan: [1, 2, 3, 4].map((w) => ({ gueltig_ab: '2026-01-01', wochentag: w })), zeiteintraege: [], abwesenheiten: [], feiertage: [] };
    assert.equal(formatDauer(wochenSaldo('2026-12-07', k).sollTick), '27:30');
    assert.equal(formatDauer(tagesBilanz('2026-12-07', k).sollTick), '6:52:30');
  });
  test('Hinweis: Grenze einstellbar, Vorgabe 40 h, genau die Grenze löst aus', () => {
    assert.equal(hinweisPlus(2400 * MIN), true);
    assert.equal(hinweisPlus(2399 * MIN), false);
    assert.equal(hinweisPlus(1800 * MIN, 1800), true);
    assert.equal(hinweisPlus(1799 * MIN, 1800), false);
  });
  test('Resturlaub zählt nur Urlaub an Diensttagen, nicht Krank/Feiertag/Wochenende', () => {
    const r = resturlaub(2027, 30, { ...leitung, feiertage: ['2027-03-02'], abwesenheiten: [
      { von: '2027-03-01', bis: '2027-03-07', art: 'urlaub' }, // Mon-Sun: Mon, Wed, Thu, Fri count (Tue holiday)
      { von: '2027-03-15', bis: '2027-03-15', art: 'krank' },
      { von: '2026-12-31', bis: '2026-12-31', art: 'urlaub' }, // other year
    ] });
    assert.equal(r.genommenTage, 4);
    assert.equal(r.resturlaubTage, 26);
  });
});

describe('Mo–So, n = 7, driftfreie Ticks', () => {
  const woche7 = (extra = {}) => ({
    vertraege: [{ gueltig_ab: '2026-01-01', grundzeit_min: 1500, vz_min: 150 }], // 27:30
    dienstplan: [1, 2, 3, 4, 5, 6, 7].map((w) => ({ gueltig_ab: '2026-01-01', wochentag: w })),
    zeiteintraege: [], abwesenheiten: [], feiertage: [], ...extra,
  });
  test('27:30 ÷ 7 = 3:55:43 in der Anzeige, exakt 27:30 über sieben Tage', () => {
    const d = woche7();
    assert.equal(formatDauer(tagessoll(1500, 150, 7)), '3:55:43');
    assert.equal(formatDauer(wochenSaldo('2026-12-07', d).sollTick), '27:30');
    assert.equal(wochenSaldo('2026-12-07', d).sollTick, 27.5 * 3600 * 420);
  });
  test('sechs Tage: 27:30 ÷ 6 = 4:35', () => {
    assert.equal(formatDauer(tagessoll(1500, 150, 6)), '4:35');
    assert.equal(anzahlArbeitstage([1, 2, 3, 4, 5, 6].map((w) => ({ gueltig_ab: '2026-01-01', wochentag: w })), '2026-12-07'), 6);
  });
  test('Wochenende: Sa/So haben Soll und zählen voll mit Pausenregel', () => {
    const d = woche7({ zeiteintraege: [{ datum: '2026-12-12', beginn: '08:00', ende: '15:00', art: 'vertretung' }] });
    const b = tagesBilanz('2026-12-12', d);
    assert.equal(b.istTick, 390 * MIN);
    assert.equal(b.pauseAbzugTick, 30 * MIN);
    assert.equal(b.sollTick, tagessoll(1500, 150, 7));
  });
  test('Wochenende ohne Dienst: Soll 0, Ist voll als Plus; Urlaub ohne Dienst gibt nichts', () => {
    const d = { ...woche7(), dienstplan: [1, 2, 3, 4, 5].map((w) => ({ gueltig_ab: '2026-01-01', wochentag: w })),
      zeiteintraege: [{ datum: '2026-12-12', beginn: '09:00', ende: '12:00', art: 'sonstiges' }],
      abwesenheiten: [{ von: '2026-12-13', bis: '2026-12-13', art: 'urlaub' }] };
    assert.equal(tagesBilanz('2026-12-12', d).saldoTick, 180 * MIN);
    assert.equal(tagesBilanz('2026-12-13', d).istTick, 0);
  });
  test('Keine Drift: 51 volle Wochen Urlaub bei n = 7 ergeben exakt 51 × 27:30', () => {
    const d = woche7({ abwesenheiten: [{ von: '2026-01-05', bis: '2026-12-27', art: 'urlaub' }] });
    const u = uebertrag('2026-12-27', { startsaldoMin: 0, startdatum: '2026-01-05' }, d);
    assert.equal(u, 0);
    assert.equal(periodenSumme('2026-01-05', '2026-12-27', d).sollTick, 51 * 27.5 * 3600 * 420);
  });
  test('Großer Saldo bleibt exakte Ganzzahl (100 000 h)', () => {
    const u = uebertrag('2026-12-09', { startsaldoMin: 100000 * 60, startdatum: '2026-12-09' }, woche7({ abwesenheiten: [{ von: '2026-12-09', bis: '2026-12-09', art: 'urlaub' }] }));
    assert.equal(u, 100000 * 3600 * 420);
    assert.ok(Number.isSafeInteger(u + 1));
    assert.equal(formatSaldo(u + 210), '+100000:00:01'); // half a second rounds up
  });
  test('Rundung nur in der Anzeige: halbe Sekunde auf, negativ ohne „−0:00“', () => {
    assert.equal(formatDauer(209), '0:00');
    assert.equal(formatDauer(-209), '0:00');
    assert.equal(formatDauer(210), '0:00:01');
    assert.equal(formatDauer(-210), `${MINUS}0:00:01`);
    assert.equal(formatSaldo(209), '0:00');
  });
});

describe('Abnahmetests aus testfaelle.json', { skip: testfallDatei ? false : 'docs/analyse/testfaelle.json liegt nicht vor' }, () => {
  const faelle = testfallDatei ? JSON.parse(readFileSync(testfallDatei, 'utf8')) : [];
  for (const f of faelle) {
    test(`${f.id} ${f.beschreibung}`, { skip: OFFEN[f.id] ? `offen: ${OFFEN[f.id]}` : false }, () => {
      const aus = fuehreAus(f.eingabe);
      for (const [feld, soll] of Object.entries(f.erwartet)) {
        assert.equal(aus[feld], soll, `${f.id}: Feld "${feld}"`);
      }
    });
  }
});
