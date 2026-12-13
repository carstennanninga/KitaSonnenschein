// Demo data for the product video (Drehbuch sections 6.1 and 10). All persons are invented.
// Pure data plus a check against the calculation core, no network. Used by
// demo-daten-anlegen.mjs and by web/tests/demo-daten.test.js.
import {
  tagesBilanz, wochenSaldo, uebertrag, hinweisPlus, resturlaub, formatDauer, formatSaldo,
} from '../web/js/rechenkern.js';

export const WOCHE_VON = '2026-12-07';
export const WOCHE_BIS = '2026-12-13';
export const STICHTAG = '2026-12-13'; // recording day: no open duty day after the demo week
export const HINWEISGRENZE_MIN = 40 * 60;

const mo_fr = (beginn, ende) => [1, 2, 3, 4, 5].map((wochentag) => ({ wochentag, beginn, ende }));
const h = (stunden, minuten = 0) => stunden * 60 + minuten;

/**
 * key: how the person is found. `konto` = existing test account (env prefix),
 * `email` = account created by the script (never used for a login by people).
 */
export const PERSONEN = [
  {
    schluessel: 'hanna', vorname: 'Hanna', nachname: 'Berger', rolle: 'leitung', konto: 'TEST_LEITUNG',
    startdatum: '2026-12-07', startsaldoMin: 0, grundMin: h(25), vzMin: h(2), urlaub: 30,
    dienstplan: mo_fr('08:00', '13:00'),
    eintraege: [
      ...['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'].map((datum) => ({ datum, beginn: '08:00', ende: '13:00', art: 'kernzeit' })),
      { datum: '2026-12-12', beginn: '10:00', ende: '12:00', art: 'verfuegungszeit' },
    ],
    abwesenheiten: [],
  },
  {
    // Fri 11.12. and Sat 12.12. stay empty: they are entered live in the video (final state in `live`).
    schluessel: 'svenja', vorname: 'Svenja', nachname: 'Roth', rolle: 'mitarbeitende', konto: 'TEST_MITARBEITENDE',
    startdatum: '2026-12-07', startsaldoMin: h(12, 30), grundMin: h(25), vzMin: h(2), urlaub: 30,
    dienstplan: mo_fr('08:00', '13:00'),
    eintraege: [
      { datum: '2026-12-07', beginn: '08:00', ende: '13:00', art: 'kernzeit' },
      { datum: '2026-12-07', beginn: '14:00', ende: '17:00', art: 'kernzeit' },
      { datum: '2026-12-08', beginn: '08:00', ende: '15:00', art: 'kernzeit' },
    ],
    abwesenheiten: [
      { von: '2026-12-09', bis: '2026-12-09', art: 'urlaub' },
      { von: '2026-12-10', bis: '2026-12-10', art: 'krank' },
    ],
    live: {
      eintraege: [
        { datum: '2026-12-11', beginn: '08:00', ende: '13:00', art: 'kernzeit' },
        // Saturday: Verfügungszeit with a reason (F-01), shown in the video; the numbers do not depend on the type
        { datum: '2026-12-12', beginn: '10:00', ende: '12:00', art: 'verfuegungszeit', notiz: 'Elterngespräche vorbereitet' },
      ],
    },
  },
  {
    schluessel: 'tom', vorname: 'Tom', nachname: 'Lindner', rolle: 'mitarbeitende', email: 'tom.lindner@example.org',
    startdatum: '2026-12-09', startsaldoMin: h(40), grundMin: h(25), vzMin: h(2), urlaub: 30,
    dienstplan: mo_fr('08:00', '13:00'),
    eintraege: [],
    abwesenheiten: [{ von: '2026-12-09', bis: '2026-12-11', art: 'urlaub' }],
  },
  {
    // Scene 10: only Wed 09.12. has an entry. Thu 10.12. and Fri 11.12. stay open (no entry, no absence);
    // the sick leave for both days is booked live by Leitung (final state in `live`).
    schluessel: 'lena', vorname: 'Lena', nachname: 'Ott', rolle: 'mitarbeitende', email: 'lena.ott@example.org',
    startdatum: '2026-12-09', startsaldoMin: 0, grundMin: h(25), vzMin: h(2), urlaub: 30,
    dienstplan: mo_fr('08:00', '13:00'),
    eintraege: [{ datum: '2026-12-09', beginn: '08:00', ende: '13:00', art: 'kernzeit' }],
    abwesenheiten: [],
    live: { abwesenheiten: [{ von: '2026-12-10', bis: '2026-12-11', art: 'krank' }] },
  },
  {
    schluessel: 'mira', vorname: 'Mira', nachname: 'Aydin', rolle: 'mitarbeitende', email: 'mira.aydin@example.org',
    startdatum: '2026-12-07', startsaldoMin: 0, grundMin: h(21), vzMin: h(2), urlaub: 30,
    dienstplan: [
      { wochentag: 1, beginn: '08:00', ende: '17:00' }, { wochentag: 2, beginn: '14:00', ende: '17:00' },
      { wochentag: 3, beginn: '08:00', ende: '17:00' }, { wochentag: 4, beginn: '14:00', ende: '17:00' },
    ],
    eintraege: [
      { datum: '2026-12-07', beginn: '08:00', ende: '17:00', art: 'kernzeit' }, { datum: '2026-12-08', beginn: '14:00', ende: '17:00', art: 'kernzeit' },
      { datum: '2026-12-09', beginn: '08:00', ende: '17:00', art: 'kernzeit' }, { datum: '2026-12-10', beginn: '14:00', ende: '17:00', art: 'kernzeit' },
    ],
    abwesenheiten: [],
  },
  {
    schluessel: 'frieda', vorname: 'Frieda', nachname: 'Lorenz', rolle: 'traeger', konto: 'TEST_TRAEGER',
    startdatum: '2026-12-07', startsaldoMin: 0, grundMin: null, vzMin: null, urlaub: null,
    dienstplan: [], eintraege: [], abwesenheiten: [],
  },
];

/** Core input of a person; `mitLive` adds the entries and absences that are made live in the video. */
export function kerndaten(p, mitLive = false) {
  const gueltig_ab = p.startdatum;
  return {
    vertraege: p.grundMin == null ? [] : [{ gueltig_ab, grundzeit_min: p.grundMin, vz_min: p.vzMin, urlaubstage_jahr: p.urlaub }],
    dienstplan: p.dienstplan.map((d) => ({ ...d, gueltig_ab })),
    zeiteintraege: [...p.eintraege, ...(mitLive ? p.live?.eintraege ?? [] : [])],
    abwesenheiten: [...p.abwesenheiten, ...(mitLive ? p.live?.abwesenheiten ?? [] : [])],
    feiertage: [],
  };
}

/** Numbers the video shows, recomputed with the core. */
export function gegenprobe(p, mitLive = true, stichtag = STICHTAG) {
  const daten = kerndaten(p, mitLive);
  const opt = { startsaldoMin: p.startsaldoMin, startdatum: p.startdatum };
  const w = wochenSaldo(stichtag, daten, { ab: p.startdatum, bis: stichtag });
  const u = uebertrag(stichtag, opt, daten);
  const r = p.urlaub == null ? null : resturlaub(2026, p.urlaub, daten);
  return {
    soll: formatDauer(w.sollTick), ist: formatDauer(w.istTick), saldo: formatSaldo(w.saldoTick),
    uebertrag: formatSaldo(u), hinweis: hinweisPlus(u, HINWEISGRENZE_MIN), resturlaub: r?.resturlaubTage ?? null,
    tagessoll: daten.vertraege.length ? formatDauer(tagesBilanz('2026-12-09', daten).sollTick) : null,
  };
}

/** Values from Drehbuch 6.1 ("Erwartete Werte"), for comparison. */
export const ERWARTET = {
  svenja: { soll: '27:00', ist: '32:18', saldo: '+5:18', uebertrag: '+17:48', resturlaub: 29 },
  hanna: { soll: '27:00', ist: '27:00', saldo: '0:00', uebertrag: '0:00' },
  tom: { saldo: '0:00', uebertrag: '+40:00', hinweis: true, resturlaub: 27 },
  // Lena: after the live booking (scene 10). Before it: Übertrag -11:12 and 2 open days (see LENA_VORHER).
  lena: { soll: '16:12', ist: '15:48', saldo: '−0:24', uebertrag: '−0:24' },
  mira: { soll: '23:00', ist: '23:00', saldo: '0:00', uebertrag: '0:00' },
};

/** Lena before the live booking (scene 10): Wed 5:00 (-0:24), Thu and Fri open (-5:24 each). */
export const LENA_VORHER = { uebertrag: '−11:12', offeneTage: 2 };

/** Public widget content (scene 15, F-35/F-36): opening hours of the invented day-care centre and one closure. */
export const OEFFNUNGSZEITEN = [1, 2, 3, 4, 5].map((wochentag) => ({ wochentag, geschlossen: false, von: '07:00', bis: '16:30' }))
  .concat([6, 7].map((wochentag) => ({ wochentag, geschlossen: true, von: null, bis: null })));
export const AUSFAELLE = [{ von: '2026-12-14', bis: '2026-12-14', art: 'geschlossen', text: 'Gruppe Sonne bleibt geschlossen.' }];
