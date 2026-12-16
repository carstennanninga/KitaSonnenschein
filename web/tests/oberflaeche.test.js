// Tests for the UI logic (web/js/logik.js, modelle.js, daten.js, api.js) with invented data.
// The calculation itself is tested in rechenkern.test.js; here only the glue is checked.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMinuten, minutenText, minutenSaldoText, parseTage, addTage, addMonate, isoKw, pruefeBloecke,
  planeEintraege, planeAbwesenheit, beschreibeAenderung, datumDe, tageWort, tageText, planeDienstplan, planBloecke, planeSchliesszeit, gruppiereSchliesszeiten, zeitraumVorschau, ueberschneidungen,
} from '../js/logik.js';
import { tagZustand, speicherMeldung } from '../js/logik.js';
import { kontoSicht, vertragText } from '../js/modelle.js';
import { setzeDarstellung, ladeDarstellung, normalisiereDarstellung } from '../js/darstellung.js';
import { vzWoche, wochenDetail, tagVorschau, tagAusgangszustand, wochenModell, monatsModell, saldoHeute, leereDaten, stammdatenAktuell } from '../js/modelle.js';
import { formatDauer, formatSaldo } from '../js/rechenkern.js';
import { erzeugeApi, filterZuParametern, fehlerText } from '../js/api.js';
import { erzeugeDemoApi } from '../js/demo-api.js';
import { ladeDaten, speichereTag, speichereStammdaten, ladeHistorie, speichereSchliesszeit, ladeAlle, loescheSchliesszeit, speichereZeitraum, loescheAbwesenheit } from '../js/daten.js';

const MIN = 60 * 420;
// Person: 21 h + 2 h VZ, Mon-Thu -> 5:45 per day. 2026-12-07 is a Monday.
const profil = { id: 'p1', startdatum: '2026-11-02', startsaldo_min: 0 };
const daten = () => ({
  vertraege: [{ gueltig_ab: '2026-11-02', grundzeit_min: 1260, vz_min: 120, urlaubstage_jahr: '24.0' }],
  dienstplan: [1, 2, 3, 4].map((w) => ({ id: `d${w}`, gueltig_ab: '2026-11-02', wochentag: w, beginn: '08:00:00', ende: '14:00:00' })),
  zeiteintraege: [], abwesenheiten: [], feiertage: [],
});

describe('Eingaben', () => {
  test('h:mm und ganze Stunden werden zu Minuten', () => {
    assert.equal(parseMinuten('25:30'), 1530);
    assert.equal(parseMinuten('40'), 2400);
    assert.equal(parseMinuten('0:00'), 0);
  });
  test('Vorzeichen nur beim Startsaldo, ±0:00 ist erlaubt', () => {
    assert.ok(Number.isNaN(parseMinuten('-1:00')));
    assert.equal(parseMinuten('−1:10', { vorzeichen: true }), -70);
    assert.equal(parseMinuten('±0:00', { vorzeichen: true }), 0);
    assert.equal(parseMinuten('+1:30', { vorzeichen: true }), 90);
  });
  test('Dezimalzahlen und Sekunden werden abgelehnt', () => {
    assert.ok(Number.isNaN(parseMinuten('2,5')));
    assert.ok(Number.isNaN(parseMinuten('1:00:30')));
    assert.ok(Number.isNaN(parseMinuten('abc')));
  });
  test('Urlaubstage mit höchstens einer Nachkommastelle', () => {
    assert.equal(parseTage('27,5'), 27.5);
    assert.ok(Number.isNaN(parseTage('27,55')));
  });
  test('Anzeige-Gegenstücke', () => {
    assert.equal(minutenText(1530), '25:30');
    assert.equal(minutenSaldoText(0), '±0:00');
    assert.equal(minutenSaldoText(90), '+1:30');
  });
});

describe('Datum', () => {
  test('Tage und Monate addieren, auch über Jahresgrenzen', () => {
    assert.equal(addTage('2026-12-31', 1), '2027-01-01');
    assert.equal(addMonate('2026-12-01', 1), '2027-01-01');
    assert.equal(addMonate('2026-01-01', -1), '2025-12-01');
  });
  test('Kalenderwoche nach ISO', () => {
    assert.equal(isoKw('2026-12-03'), 49);
    assert.equal(isoKw('2026-12-10'), 50);
    assert.equal(isoKw('2027-01-01'), 53);
  });
});

describe('Zeitblöcke prüfen', () => {
  test('leere Blöcke werden ignoriert', () => {
    const r = pruefeBloecke([{ beginn: '', ende: '' }, { beginn: '08:00', ende: '12:00' }]);
    assert.equal(r.fehler, '');
    assert.equal(r.bloecke.length, 1);
  });
  test('Ende vor oder gleich Beginn und halbe Blöcke werden abgewiesen', () => {
    assert.match(pruefeBloecke([{ beginn: '12:00', ende: '08:00' }]).fehler, /Bis muss nach Von liegen/);
    assert.match(pruefeBloecke([{ beginn: '08:00', ende: '08:00' }]).fehler, /Bis muss nach Von liegen/);
    assert.match(pruefeBloecke([{ beginn: '08:00', ende: '' }]).fehler, /Von und Bis/);
  });
});

describe('Änderungspläne', () => {
  test('unveränderte Einträge bleiben unberührt', () => {
    const alt = [{ id: 'a', beginn: '08:00:00', ende: '12:00:00', art: 'kernzeit' }];
    const p = planeEintraege(alt, [{ beginn: '08:00', ende: '12:00', art: 'kernzeit' }]);
    assert.deepEqual(p, { einfuegen: [], aendern: [], loeschen: [] });
  });
  test('geänderter Eintrag wird aktualisiert, zusätzlicher angelegt, fehlender gelöscht', () => {
    const alt = [{ id: 'a', beginn: '08:00:00', ende: '12:00:00', art: 'kernzeit' }, { id: 'b', beginn: '13:00:00', ende: '15:00:00', art: 'kernzeit' }];
    const p = planeEintraege(alt, [{ beginn: '08:00', ende: '12:30', art: 'kernzeit' }]);
    assert.equal(p.aendern.length, 1);
    assert.deepEqual(p.aendern[0].werte.ende, '12:30');
    assert.deepEqual(p.loeschen, ['b']);
    assert.equal(p.einfuegen.length, 0);
  });
  test('Abwesenheit mitten in einem Zeitraum teilt ihn in zwei', () => {
    const zeilen = [{ id: 'x', von: '2026-12-07', bis: '2026-12-11', art: 'urlaub' }];
    const p = planeAbwesenheit(zeilen, '2026-12-09', 'krank');
    assert.deepEqual(p.aendern, [{ id: 'x', werte: { bis: '2026-12-08' } }]);
    assert.equal(p.einfuegen.length, 2);
    assert.ok(p.einfuegen.some((e) => e.von === '2026-12-10' && e.bis === '2026-12-11' && e.art === 'urlaub'));
    assert.ok(p.einfuegen.some((e) => e.von === '2026-12-09' && e.art === 'krank'));
  });
  test('Abwesenheit entfernen und gleiche Art unverändert lassen', () => {
    const zeilen = [{ id: 'x', von: '2026-12-09', bis: '2026-12-09', art: 'urlaub' }];
    assert.deepEqual(planeAbwesenheit(zeilen, '2026-12-09', null).loeschen, ['x']);
    assert.deepEqual(planeAbwesenheit(zeilen, '2026-12-09', 'urlaub'), { einfuegen: [], aendern: [], loeschen: [] });
  });
});

describe('Historientexte', () => {
  test('Vertrag geändert zeigt alt → neu', () => {
    const t = beschreibeAenderung({ tabelle: 'arbeitsvertrag', aktion: 'UPDATE', alt: { gueltig_ab: '2026-09-01', grundzeit_min: 1500, vz_min: 60, urlaubstage_jahr: 30 }, neu: { gueltig_ab: '2026-09-01', grundzeit_min: 1500, vz_min: 120, urlaubstage_jahr: 30 } });
    assert.equal(t.gruppe, 'stamm');
    assert.match(t.text, /VZ 1:00 → 2:00/);
    assert.doesNotMatch(t.text, /Grundzeit/);
  });
  test('Zeiteintrag gelöscht', () => {
    const t = beschreibeAenderung({ tabelle: 'zeiteintraege', aktion: 'DELETE', alt: { datum: '2026-12-03', beginn: '08:00:00', ende: '15:00:00' }, neu: null });
    assert.equal(t.gruppe, 'eintraege');
    assert.equal(t.text, 'Zeiteintrag 03.12.2026 08:00–15:00 gelöscht');
  });
});

describe('Ansichtsmodelle (Zahlen kommen aus dem Rechenkern)', () => {
  test('Tagesvorschau: 8:00–15:00 ergibt 6:30 mit 0:30 Pause', () => {
    const v = tagVorschau(daten(), '2026-12-07', { art: 'arbeit', bloecke: [{ beginn: '08:00', ende: '15:00' }] });
    assert.equal(formatDauer(v.bil.istTick), '6:30');
    assert.equal(formatDauer(v.pauseTick), '0:30');
    assert.equal(formatDauer(v.bil.sollTick), '5:45');
    assert.equal(formatSaldo(v.bil.saldoTick), '+0:45');
  });
  test('Tagesvorschau: Verfügungszeit-Anteil des Tagessolls (VZ ÷ Arbeitstage) aus dem Rechenkern', () => {
    const v = tagVorschau(daten(), '2026-12-07', { art: 'arbeit', bloecke: [{ beginn: '08:00', ende: '13:00' }] });
    assert.equal(formatDauer(v.vzTick), '0:30');
    const frei = tagVorschau(daten(), '2026-12-05', { art: 'arbeit', bloecke: [] });
    assert.equal(frei.vzTick, 0);
  });
  test('Tagesvorschau: Urlaub schreibt das Tagessoll gut, Freizeitausgleich nicht', () => {
    assert.equal(formatDauer(tagVorschau(daten(), '2026-12-07', { art: 'urlaub', bloecke: [] }).bil.istTick), '5:45');
    assert.equal(formatDauer(tagVorschau(daten(), '2026-12-07', { art: 'freizeitausgleich', bloecke: [] }).bil.istTick), '0:00');
  });
  test('Tagesvorschau warnt bei überlappenden Blöcken, ohne doppelt zu zählen', () => {
    const v = tagVorschau(daten(), '2026-12-07', { art: 'arbeit', bloecke: [{ beginn: '08:00', ende: '10:00' }, { beginn: '09:00', ende: '11:00' }] });
    assert.match(v.warnung, /überschneiden/);
    assert.equal(formatDauer(v.bil.istTick), '3:00');
  });
  test('Tagesvorschau ersetzt die gespeicherten Einträge des Tages, nicht die anderer Tage', () => {
    const d = daten();
    d.zeiteintraege = [{ datum: '2026-12-07', beginn: '08:00:00', ende: '16:00:00', art: 'kernzeit' }, { datum: '2026-12-08', beginn: '08:00:00', ende: '12:00:00', art: 'kernzeit' }];
    const v = tagVorschau(d, '2026-12-07', { art: 'arbeit', bloecke: [{ beginn: '08:00', ende: '10:00' }] });
    assert.equal(formatDauer(v.bil.istTick), '2:00');
    assert.equal(d.zeiteintraege.length, 2, 'Eingabedaten bleiben unverändert');
  });
  test('Ausgangszustand: Abwesenheit, Einträge, Feiertag, leer', () => {
    const d = daten();
    d.abwesenheiten = [{ von: '2026-12-07', bis: '2026-12-08', art: 'krank' }];
    d.zeiteintraege = [{ datum: '2026-12-09', beginn: '08:00:00', ende: '12:00:00', art: 'fortbildung' }];
    d.feiertage = [{ datum: '2026-12-10', bezeichnung: 'Beispiel' }];
    assert.equal(tagAusgangszustand(d, '2026-12-08').art, 'krank');
    assert.equal(tagAusgangszustand(d, '2026-12-09').art, 'fortbildung');
    assert.equal(tagAusgangszustand(d, '2026-12-10').art, 'feiertag');
    assert.deepEqual(tagAusgangszustand(d, '2026-12-11'), { gespeichert: false, art: 'arbeit', bloecke: [], eintraege: [] });
  });
  test('Woche: Soll nur bis heute, Zeilen ergeben die Summe', () => {
    const d = daten();
    d.zeiteintraege = [{ datum: '2026-12-07', beginn: '08:00:00', ende: '14:00:00', art: 'kernzeit' }];
    const m = wochenModell(d, profil, '2026-12-09', '2026-12-08'); // today = Tuesday
    assert.equal(m.tage.length, 7);
    assert.equal(m.tage[2].status, 'später');
    assert.equal(m.tage[1].status, 'heute'); // today is not "offen" yet (banner rule), but it counts in the sum
    assert.equal(formatDauer(m.summe.sollTick), '11:30');
    const zeilenSoll = m.tage.filter((t) => t.zaehlt).reduce((s, t) => s + t.bil.sollTick, 0);
    assert.equal(zeilenSoll, m.summe.sollTick);
  });
  test('Monat: Saldo = Übertrag + Monatssaldo, Hinweis ab der Grenze', () => {
    const d = daten();
    // 1 Dec 2026 is a Tuesday (duty day, 5:45 target, no entry): balance = start balance - 5:45
    const p = { ...profil, startdatum: '2026-12-01', startsaldo_min: 2400 + 345 };
    const m = monatsModell(d, p, '2026-12-01', '2026-12-01', 2400);
    assert.equal(m.uebertragTick + m.monatSaldoTick, m.saldoTick);
    assert.equal(formatDauer(m.saldoTick), '40:00');
    assert.equal(m.hinweis, true, 'genau auf der Grenze löst aus');
    assert.equal(monatsModell(d, p, '2026-12-01', '2026-12-01', 2401).hinweis, false);
  });
  test('Monat: Resturlaub aus dem Anspruch (Zahl als Text aus der Datenbank)', () => {
    const d = daten();
    d.abwesenheiten = [{ von: '2026-12-07', bis: '2026-12-08', art: 'urlaub' }];
    const m = monatsModell(d, profil, '2026-12-01', '2026-12-10', 2400);
    assert.deepEqual(m.urlaub, { anspruch: 24, genommen: 2, rest: 22 });
  });
  test('Saldo heute ist der Startsaldo vor dem Startdatum', () => {
    assert.equal(saldoHeute({ ...profil, startsaldo_min: 90 }, daten(), '2026-10-01'), 90 * MIN);
  });
});

describe('Datenzugriff mit Demo-Api', () => {
  test('Tag speichern: Arbeit, dann Urlaub, dann zurück', async () => {
    const api = erzeugeDemoApi('mitarbeitende', '2026-12-10');
    const personId = 'u-svenja';
    let d = await ladeDaten(api, personId);
    const tag = '2026-12-10';
    await speichereTag(api, { personId, datum: tag, art: 'arbeit', bloecke: [{ beginn: '14:00', ende: '17:00' }] }, d);
    d = await ladeDaten(api, personId);
    assert.equal(d.zeiteintraege.filter((e) => e.datum === tag).length, 1);
    await speichereTag(api, { personId, datum: tag, art: 'urlaub', bloecke: [] }, d);
    d = await ladeDaten(api, personId);
    assert.equal(d.zeiteintraege.filter((e) => e.datum === tag).length, 0);
    assert.ok(d.abwesenheiten.some((a) => a.von === tag && a.art === 'urlaub'));
    await speichereTag(api, { personId, datum: tag, art: 'arbeit', bloecke: [{ beginn: '14:00', ende: '17:00' }] }, d);
    d = await ladeDaten(api, personId);
    assert.ok(!d.abwesenheiten.some((a) => a.von <= tag && tag <= a.bis));
  });
  test('Mitarbeitende dürfen keine fremden Daten ändern', async () => {
    const api = erzeugeDemoApi('mitarbeitende', '2026-12-10');
    await assert.rejects(() => api.einfuegen('zeiteintraege', [{ mitarbeiter_id: 'u-tom', datum: '2026-12-10', beginn: '08:00', ende: '09:00', art: 'kernzeit' }]), /Berechtigung/);
  });
  test('Träger darf nichts schreiben', async () => {
    const api = erzeugeDemoApi('traeger', '2026-12-10');
    await assert.rejects(() => api.aendern('mitarbeitende', 'u-tom', { startsaldo_min: 1 }), /Berechtigung/);
  });
  test('Stammdaten: neue Arbeitstage schreiben den Dienstplan ab „gültig ab“ neu', async () => {
    const api = erzeugeDemoApi('leitung', '2026-12-10');
    const d = await ladeDaten(api, 'u-svenja');
    const p = (await api.liste('mitarbeitende', { filter: { id: 'u-svenja' } }))[0];
    await speichereStammdaten(api, 'u-svenja', { grundMin: 1260, vzMin: 180, urlaub: 24, tage: [true, true, true, true, true, false, false], gueltigAb: '2026-12-14', startsaldoMin: 0, startdatum: p.startdatum }, d, p);
    const neu = await ladeDaten(api, 'u-svenja');
    assert.equal(neu.vertraege.length, 2);
    const ab = neu.dienstplan.filter((x) => x.gueltig_ab === '2026-12-14');
    assert.deepEqual([...new Set(ab.map((x) => x.wochentag))].sort(), [1, 2, 3, 4, 5]);
  });
});

describe('API-Client (fetch ersetzt)', () => {
  const antwort = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
  const speicher = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

  test('Filter werden zu PostgREST-Parametern', () => {
    assert.deepEqual(filterZuParametern({ a: '1', b: ['gte', '2026-01-01'], c: ['in', ['x', 'y']] }), [['a', 'eq.1'], ['b', 'gte.2026-01-01'], ['c', 'in.(x,y)']]);
  });
  test('Anmelden, Seiten über 1000 Zeilen werden nachgeladen, Bearer-Token wird gesendet', async () => {
    const aufrufe = [];
    const fetchFn = async (url, opt) => {
      aufrufe.push({ url, opt });
      if (url.includes('/auth/v1/token')) return antwort(200, { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'u1' } });
      const offset = Number(new URL(url).searchParams.get('offset'));
      return antwort(200, Array.from({ length: offset === 0 ? 1000 : 5 }, (_, i) => ({ id: offset + i })));
    };
    const api = erzeugeApi({ url: 'https://x.test', anonKey: 'ANON', speicher: speicher(), fetchFn });
    assert.deepEqual(await api.anmelden('a@b.test', 'pw'), { userId: 'u1' });
    const z = await api.liste('zeiteintraege', { filter: { mitarbeiter_id: 'u1' } });
    assert.equal(z.length, 1005);
    const rest = aufrufe.filter((a) => a.url.includes('/rest/v1/'));
    assert.equal(rest.length, 2);
    assert.equal(rest[0].opt.headers.Authorization, 'Bearer AT');
    assert.equal(rest[0].opt.headers.apikey, 'ANON');
    assert.match(rest[0].url, /mitarbeiter_id=eq\.u1/);
  });
  test('Abgelaufener Token wird vor der Anfrage erneuert', async () => {
    let jetzt = 1_000_000;
    const urls = [];
    const fetchFn = async (url) => {
      urls.push(url);
      if (url.includes('grant_type=password')) return antwort(200, { access_token: 'AT1', refresh_token: 'RT1', expires_in: 100, user: { id: 'u1' } });
      if (url.includes('grant_type=refresh_token')) return antwort(200, { access_token: 'AT2', refresh_token: 'RT2', expires_in: 3600 });
      return antwort(200, []);
    };
    const api = erzeugeApi({ url: 'https://x.test', anonKey: 'K', speicher: speicher(), fetchFn, jetzt: () => jetzt });
    await api.anmelden('a@b.test', 'pw');
    jetzt += 200_000;
    await api.liste('feiertage');
    assert.ok(urls.some((u) => u.includes('grant_type=refresh_token')));
  });
  test('Fehlermeldungen sind deutsch und verraten nichts Technisches', async () => {
    assert.equal(fehlerText(400, { error_description: 'Invalid login credentials' }), 'E-Mail oder Passwort stimmt nicht.');
    assert.match(fehlerText(0, null), /Keine Verbindung/);
    const api = erzeugeApi({ url: 'https://x.test', anonKey: 'K', speicher: speicher(), fetchFn: async () => antwort(400, { error_description: 'Invalid login credentials' }) });
    await assert.rejects(() => api.anmelden('a@b.test', 'falsch'), /E-Mail oder Passwort/);
  });
  test('Änderung ohne Treffer (RLS) wird als Fehler gemeldet', async () => {
    const fetchFn = async (url) => (url.includes('/auth/') ? antwort(200, { access_token: 'A', refresh_token: 'R', expires_in: 3600, user: { id: 'u' } }) : antwort(200, []));
    const api = erzeugeApi({ url: 'https://x.test', anonKey: 'K', speicher: speicher(), fetchFn });
    await api.anmelden('a@b.test', 'pw');
    await assert.rejects(() => api.aendern('mitarbeitende', 'u2', { aktiv: false }), /nicht gespeichert/);
  });
});

describe('Einzahl und Mehrzahl bei Tagen', () => {
  test('„1 Tag“, sonst „Tage“ (auch 0, 0,5 und 30)', () => {
    const t = (n) => `${tageText(n)} ${tageWort(n)}`;
    assert.equal(t(1), '1 Tag');
    assert.equal(t(0), '0 Tage');
    assert.equal(t(0.5), '0,5 Tage');
    assert.equal(t(30), '30 Tage');
    assert.equal(t('1.0'), '1,0 Tag');
  });
});

describe('Dienstzeiten je Arbeitstag (Stammdaten)', () => {
  const bisher = [1, 2].map((w) => ({ gueltig_ab: '2026-11-02', wochentag: w, beginn: '08:00:00', ende: '13:00:00' }));
  const leer = () => Array.from({ length: 7 }, () => ({ beginn: '', ende: '' }));
  const mit = (i, beginn, ende) => { const z = leer(); z[i] = { beginn, ende }; return z; };

  test('unveränderte Zeiten ergeben „gleich“, geänderte nicht', () => {
    const z = leer(); z[0] = { beginn: '08:00', ende: '13:00' }; z[1] = { beginn: '08:00', ende: '13:00' };
    assert.equal(planeDienstplan(bisher, [true, true, false, false, false, false, false], z).gleich, true);
    z[1].ende = '12:00';
    const p = planeDienstplan(bisher, [true, true, false, false, false, false, false], z);
    assert.equal(p.gleich, false);
    assert.deepEqual(p.zeilen.find((x) => x.wochentag === 2), { wochentag: 2, beginn: '08:00', ende: '12:00' });
  });
  test('Arbeitstag ohne Zeiten wird gespeichert (beginn/ende leer), neuer Tag ohne Vorlage', () => {
    const p = planeDienstplan(bisher, [true, true, true, false, false, false, false], leer());
    assert.deepEqual(p.zeilen.find((x) => x.wochentag === 3), { wochentag: 3, beginn: null, ende: null });
  });
  test('nur ein Feld oder Ende vor Beginn ist ein Fehler', () => {
    assert.match(planeDienstplan([], [true, false, false, false, false, false, false], mit(0, '08:00', '')).fehler, /Mo: bitte/);
    assert.match(planeDienstplan([], [true, false, false, false, false, false, false], mit(0, '13:00', '08:00')).fehler, /nach dem Beginn/);
  });
  test('geteilter Dienst: weitere Zeilen desselben Tages bleiben erhalten', () => {
    const geteilt = [...bisher, { gueltig_ab: '2026-11-02', wochentag: 1, beginn: '14:00:00', ende: '17:00:00' }];
    const z = leer(); z[0] = { beginn: '08:00', ende: '13:00' }; z[1] = { beginn: '08:00', ende: '13:00' };
    const p = planeDienstplan(geteilt, [true, true, false, false, false, false, false], z);
    assert.equal(p.gleich, true);
    assert.equal(p.zeilen.filter((x) => x.wochentag === 1).length, 2);
  });
  test('Tag ohne Dienstzeit: keine Vorbelegung, aber Arbeitstag (Soll bleibt)', () => {
    const d = { ...daten(), dienstplan: [{ gueltig_ab: '2026-11-02', wochentag: 1, beginn: null, ende: null }, ...daten().dienstplan.filter((x) => x.wochentag !== 1)] };
    assert.deepEqual(planBloecke(d.dienstplan, '2026-12-07'), []);
    assert.equal(formatDauer(tagVorschau(d, '2026-12-07', { art: 'arbeit', bloecke: [] }).bil.sollTick), '5:45');
    assert.equal(stammdatenAktuell(d, '2026-12-10').tage[0], true);
  });
  test('Speichern mit Zeiten über die Schnittstelle, zweites Speichern ändert nichts', async () => {
    const api = erzeugeDemoApi('leitung', '2026-12-10');
    const p = (await api.liste('mitarbeitende', { filter: { id: 'u-svenja' } }))[0];
    const tage = [true, true, true, true, true, false, false];
    const z = leer(); for (const i of [0, 1, 2, 3, 4]) z[i] = { beginn: '08:00', ende: '13:00' };
    const werte = { grundMin: 1500, vzMin: 120, urlaub: 30, tage, zeiten: z, gueltigAb: '2026-12-14', startsaldoMin: p.startsaldo_min, startdatum: p.startdatum };
    await speichereStammdaten(api, 'u-svenja', werte, await ladeDaten(api, 'u-svenja'), p);
    const nach1 = (await ladeDaten(api, 'u-svenja')).dienstplan.filter((x) => x.gueltig_ab === '2026-12-14');
    assert.equal(nach1.length, 5);
    assert.ok(nach1.every((x) => x.beginn === '08:00' && x.ende === '13:00'));
    await speichereStammdaten(api, 'u-svenja', werte, await ladeDaten(api, 'u-svenja'), p);
    const nach2 = (await ladeDaten(api, 'u-svenja')).dienstplan.filter((x) => x.gueltig_ab === '2026-12-14');
    assert.deepEqual(nach2.map((x) => x.id).sort(), nach1.map((x) => x.id).sort());
  });
  test('Historie nennt die Dienstzeit, auch ohne Zeiten', () => {
    assert.match(beschreibeAenderung({ tabelle: 'dienstplan', aktion: 'INSERT', alt: null, neu: { wochentag: 1, beginn: '08:00:00', ende: '13:00:00', gueltig_ab: '2026-12-14' } }).text, /Dienstplan Mo 08:00–13:00/);
    assert.match(beschreibeAenderung({ tabelle: 'dienstplan', aktion: 'INSERT', alt: null, neu: { wochentag: 3, beginn: null, ende: null, gueltig_ab: '2026-12-14' } }).text, /ohne Dienstzeit/);
  });
});

describe('Eigene Änderungshistorie (F-20)', () => {
  test('Mitarbeitende lesen die Historie der eigenen Person, nicht die anderer', async () => {
    const api = erzeugeDemoApi('mitarbeitende', '2026-12-10');
    const eigene = await ladeHistorie(api, 'u-svenja');
    assert.ok(eigene.length > 0);
    assert.ok(eigene.every((h) => h.mitarbeiter_id === 'u-svenja'));
    assert.ok(eigene.every((h) => ['stamm', 'eintraege'].includes(beschreibeAenderung(h).gruppe)));
  });
});

describe('Schließzeiten für alle (F-21)', () => {
  const alt = [{ id: 'a1', von: '2026-12-21', bis: '2026-12-31', art: 'krank' }];
  test('neuer Zeitraum ohne Überschneidung wird einfach angelegt', () => {
    assert.deepEqual(planeSchliesszeit([], '2026-07-06', '2026-07-24', 'urlaub'), { einfuegen: [{ von: '2026-07-06', bis: '2026-07-24', art: 'urlaub', notiz: 'Schließzeit' }], aendern: [], loeschen: [] });
  });
  test('überschneidende Abwesenheiten werden gekürzt, geteilt oder ersetzt', () => {
    const p = planeSchliesszeit(alt, '2026-12-24', '2026-12-26', 'urlaub');
    assert.deepEqual(p.aendern, [{ id: 'a1', werte: { bis: '2026-12-23' } }]);
    assert.deepEqual(p.einfuegen, [{ von: '2026-12-27', bis: '2026-12-31', art: 'krank', notiz: null }, { von: '2026-12-24', bis: '2026-12-26', art: 'urlaub', notiz: 'Schließzeit' }]);
    assert.deepEqual(planeSchliesszeit(alt, '2026-12-20', '2027-01-02', 'urlaub').loeschen, ['a1']);
  });
  test('schon gleich gebuchter Zeitraum ändert nichts (zweites Eintragen ist harmlos)', () => {
    const p = planeSchliesszeit([{ id: 'x', von: '2026-07-01', bis: '2026-07-31', art: 'urlaub' }], '2026-07-06', '2026-07-24', 'urlaub');
    assert.deepEqual(p, { einfuegen: [], aendern: [], loeschen: [] });
  });
  test('Leitung trägt für alle ein, ein zweiter Durchlauf ändert nichts', async () => {
    const api = erzeugeDemoApi('leitung', '2026-12-10');
    const { profile, daten } = await ladeAlle(api);
    const ziel = () => profile.filter((p) => p.rolle !== 'traeger').map((p) => ({ id: p.id, name: p.vorname, abwesenheiten: daten.get(p.id).abwesenheiten }));
    const r = await speichereSchliesszeit(api, ziel(), '2027-02-01', '2027-02-05', 'freizeitausgleich');
    assert.equal(r.fehler.length, 0);
    assert.equal(r.geaendert, ziel().length);
    const nach = await ladeAlle(api);
    for (const p of profile.filter((x) => x.rolle !== 'traeger')) {
      assert.ok(nach.daten.get(p.id).abwesenheiten.some((a) => a.von === '2027-02-01' && a.bis === '2027-02-05' && a.art === 'freizeitausgleich'), p.id);
    }
    const nochmal = await speichereSchliesszeit(api, profile.filter((x) => x.rolle !== 'traeger').map((p) => ({ id: p.id, name: p.vorname, abwesenheiten: nach.daten.get(p.id).abwesenheiten })), '2027-02-01', '2027-02-05', 'freizeitausgleich');
    assert.equal(nochmal.geaendert, 0);
  });
});

describe('Schließzeit ändern und löschen (F-28)', () => {
  const alle = () => ladeAlle(erzeugeDemoApi('leitung', '2026-12-10'));
  const zeilen = (a) => [...a.daten.values()].flatMap((d) => d.abwesenheiten);
  const ziel = (a) => a.profile.filter((p) => p.rolle !== 'traeger').map((p) => ({ id: p.id, name: p.vorname, abwesenheiten: a.daten.get(p.id).abwesenheiten }));

  test('gebuchte Schließzeit erscheint als eine Gruppe mit Personenzahl', async () => {
    const api = erzeugeDemoApi('leitung', '2026-12-10');
    const a = await ladeAlle(api);
    await speichereSchliesszeit(api, ziel(a), '2027-02-01', '2027-02-05', 'urlaub');
    const g = gruppiereSchliesszeiten(zeilen(await ladeAlle(api)));
    assert.equal(g.length, 1);
    assert.deepEqual([g[0].von, g[0].bis, g[0].art, g[0].personen], ['2027-02-01', '2027-02-05', 'urlaub', ziel(a).length]);
  });
  test('Löschen entfernt nur die Zeilen dieser Schließzeit, persönliche Abwesenheiten bleiben', async () => {
    const api = erzeugeDemoApi('leitung', '2026-12-10');
    const a = await ladeAlle(api);
    const vorher = zeilen(a).length;
    await speichereSchliesszeit(api, ziel(a), '2027-02-01', '2027-02-05', 'urlaub');
    const g = gruppiereSchliesszeiten(zeilen(await ladeAlle(api)))[0];
    const r = await loescheSchliesszeit(api, g.ids);
    assert.deepEqual(r, { geloescht: ziel(a).length, fehler: [] });
    const nach = await ladeAlle(api);
    assert.equal(gruppiereSchliesszeiten(zeilen(nach)).length, 0);
    assert.equal(zeilen(nach).length, vorher);
  });
  test('Ändern = alte Gruppe löschen und neu buchen: Zeitraum und Art wechseln', async () => {
    const api = erzeugeDemoApi('leitung', '2026-12-10');
    const a = await ladeAlle(api);
    await speichereSchliesszeit(api, ziel(a), '2027-02-01', '2027-02-05', 'urlaub');
    const g = gruppiereSchliesszeiten(zeilen(await ladeAlle(api)))[0];
    await loescheSchliesszeit(api, g.ids);
    await speichereSchliesszeit(api, ziel(await ladeAlle(api)), '2027-02-08', '2027-02-12', 'freizeitausgleich');
    const neu = gruppiereSchliesszeiten(zeilen(await ladeAlle(api)));
    assert.deepEqual(neu.map((x) => [x.von, x.bis, x.art]), [['2027-02-08', '2027-02-12', 'freizeitausgleich']]);
  });
});

describe('Abwesenheit als Zeitraum (F-38)', () => {
  const plan = [1, 2, 3, 4, 5].map((w) => ({ wochentag: w, gueltig_ab: '2026-01-01', beginn: '08:00', ende: '13:00' }));
  test('zählt Diensttage und Urlaubstage, Wochenende zählt nicht', () => {
    const v = zeitraumVorschau('2026-12-07', '2026-12-18', plan, [], 'urlaub'); // two weeks Mon-Fri
    assert.equal(v.kalender, 12); assert.equal(v.diensttage, 10); assert.equal(v.gutschriftTage, 10);
    assert.equal(v.text, '10 Diensttage, 10 Urlaubstage');
  });
  test('Feiertag im Zeitraum wird nicht doppelt gutgeschrieben', () => {
    const v = zeitraumVorschau('2026-12-21', '2026-12-25', plan, [{ datum: '2026-12-25' }], 'urlaub');
    assert.deepEqual([v.diensttage, v.feiertageAnDienst, v.gutschriftTage], [5, 1, 4]);
    assert.equal(v.text, '5 Diensttage, 4 Urlaubstage (1 Feiertag zählt nicht doppelt)');
  });
  test('Freizeitausgleich schreibt nichts gut, Einzeltag und Einzahl', () => {
    assert.equal(zeitraumVorschau('2026-12-07', '2026-12-08', plan, [], 'freizeitausgleich').text, '2 Diensttage, ohne Gutschrift (baut Plusstunden ab)');
    assert.equal(zeitraumVorschau('2026-12-07', '2026-12-07', plan, [], 'krank').text, '1 Diensttag, 1 Krankheitstag');
  });
  test('Dienstplanwechsel im Zeitraum wird je Tag beachtet', () => {
    const neu = [...plan, { wochentag: 6, gueltig_ab: '2026-12-12', beginn: '08:00', ende: '12:00' }];
    // Mon-Fri 7..11 use the old roster (5 days); from the 12th only the new rows (Saturday) are valid -> 6
    assert.equal(zeitraumVorschau('2026-12-07', '2026-12-13', neu, [], 'urlaub').diensttage, 6);
  });
  test('ungültiger Zeitraum und Obergrenze', () => {
    assert.ok(zeitraumVorschau('2026-12-10', '2026-12-01', plan, [], 'urlaub').fehler);
    assert.ok(zeitraumVorschau('', '2026-12-01', plan, [], 'urlaub').fehler);
    assert.ok(zeitraumVorschau('2026-01-01', '2027-06-01', plan, [], 'urlaub').fehler);
  });
  test('Überschneidungen und persönliche Buchung ersetzt ohne Schließzeit-Kennung', () => {
    const z = [{ id: 'a', von: '2026-12-01', bis: '2026-12-10', art: 'krank', notiz: null }];
    assert.equal(ueberschneidungen(z, '2026-12-08', '2026-12-12', 'urlaub'), 1);
    assert.equal(ueberschneidungen(z, '2026-12-11', '2026-12-12', 'urlaub'), 0);
    assert.equal(ueberschneidungen(z, '2026-12-02', '2026-12-04', 'krank'), 0); // identical type already covers it
    const p = planeSchliesszeit(z, '2026-12-08', '2026-12-12', 'urlaub', null);
    assert.deepEqual(p.einfuegen, [{ von: '2026-12-08', bis: '2026-12-12', art: 'urlaub', notiz: null }]);
    assert.deepEqual(p.aendern, [{ id: 'a', werte: { bis: '2026-12-07' } }]);
  });
});

describe('Leitung bucht Abwesenheit für eine Person (F-37)', () => {
  const tom = async (api) => { const a = await ladeAlle(api); const p = a.profile.find((x) => x.nachname === 'Lindner') ?? a.profile.find((x) => x.rolle === 'mitarbeitende'); return { p, zeilen: a.daten.get(p.id).abwesenheiten, a }; };
  test('bucht einen Zeitraum, ersetzt Überschneidung, ändert und löscht – nur bei dieser Person', async () => {
    const api = erzeugeDemoApi('leitung', '2026-12-10');
    const { p, a } = await tom(api);
    const andere = [...a.daten.entries()].filter(([id]) => id !== p.id).map(([, d]) => d.abwesenheiten.length);
    await speichereZeitraum(api, p.id, '2027-03-01', '2027-03-05', 'urlaub', a.daten.get(p.id).abwesenheiten);
    let z = (await tom(api)).zeilen.filter((x) => x.von >= '2027-03-01');
    assert.deepEqual(z.map((x) => [x.von, x.bis, x.art, x.notiz ?? null]), [['2027-03-01', '2027-03-05', 'urlaub', null]]);
    // overlapping booking of another type replaces the middle part (split)
    await speichereZeitraum(api, p.id, '2027-03-03', '2027-03-03', 'krank', (await tom(api)).zeilen);
    z = (await tom(api)).zeilen.filter((x) => x.von >= '2027-03-01').sort((x, y) => x.von.localeCompare(y.von));
    assert.deepEqual(z.map((x) => [x.von, x.bis, x.art]), [['2027-03-01', '2027-03-02', 'urlaub'], ['2027-03-03', '2027-03-03', 'krank'], ['2027-03-04', '2027-03-05', 'urlaub']]);
    // change one row: written first, old row removed afterwards
    const krank = z[1];
    await speichereZeitraum(api, p.id, '2027-03-03', '2027-03-04', 'entlastungstag', (await tom(api)).zeilen, [krank.id]);
    z = (await tom(api)).zeilen.filter((x) => x.von >= '2027-03-01').sort((x, y) => x.von.localeCompare(y.von));
    assert.ok(!z.some((x) => x.id === krank.id));
    assert.ok(z.some((x) => x.art === 'entlastungstag' && x.von === '2027-03-03' && x.bis === '2027-03-04'));
    await loescheAbwesenheit(api, z.find((x) => x.art === 'entlastungstag').id);
    assert.ok(!(await tom(api)).zeilen.some((x) => x.art === 'entlastungstag'));
    const nach = await ladeAlle(api);
    assert.deepEqual([...nach.daten.entries()].filter(([id]) => id !== p.id).map(([, d]) => d.abwesenheiten.length), andere);
  });
  test('Mitarbeitende buchen einen Zeitraum für sich selbst', async () => {
    const api = erzeugeDemoApi('mitarbeitende', '2026-12-10');
    const profil = (await api.liste('mitarbeitende')).find((x) => x.rolle === 'mitarbeitende');
    const daten = await ladeDaten(api, profil.id);
    await speichereZeitraum(api, profil.id, '2027-04-05', '2027-04-09', 'urlaub', daten.abwesenheiten);
    assert.ok((await ladeDaten(api, profil.id)).abwesenheiten.some((x) => x.von === '2027-04-05' && x.bis === '2027-04-09'));
  });
});

describe('Austritt in Tag und Woche (F-32)', () => {
  const d = () => ({ ...daten(), austritt: '2026-12-09' });
  test('Tagesbilanz nach dem Austritt hat kein Soll, der Austrittstag noch', async () => {
    const { tagesBilanz } = await import('../js/rechenkern.js');
    assert.equal(tagesBilanz('2026-12-10', d()).sollTick, 0);
    assert.equal(tagesBilanz('2026-12-10', d()).nachAustritt, true);
    assert.ok(tagesBilanz('2026-12-09', d()).sollTick > 0);
  });
  test('tagVorschau mit mitAustritt zeigt nach dem Austritt kein Soll', async () => {
    const { mitAustritt } = await import('../js/modelle.js');
    const v = tagVorschau(mitAustritt(leereDatenMit(), { austritt: '2026-12-09' }), '2026-12-10', { art: 'arbeit', bloecke: [{ beginn: '08:00', ende: '13:00' }] });
    assert.equal(v.bil.sollTick, 0);
  });
  test('heute ohne Eintrag steht in der Woche nicht als „offen“', () => {
    const w = wochenModell(daten(), profil, '2026-12-09', '2026-12-09');
    assert.equal(w.tage.find((t) => t.datum === '2026-12-09').status, 'heute');
    assert.equal(w.tage.find((t) => t.datum === '2026-12-08').status, 'offen');
  });
});
const leereDatenMit = () => ({ ...daten(), austritt: undefined });

describe('Art je Zeitblock und Begründung (F-01)', () => {
  const tag = '2026-12-12'; // Saturday: no duty, nothing stored for Svenja before
  const lade = (api) => ladeDaten(api, 'u-svenja');
  const eintraege = async (api) => (await lade(api)).zeiteintraege.filter((e) => e.datum === tag);

  test('Plan: geänderte Art oder Begründung ändert die Zeile, gleiche Zeile bleibt unberührt', () => {
    const alt = [{ id: 'e1', beginn: '10:00:00', ende: '12:00:00', art: 'kernzeit', notiz: null }];
    assert.deepEqual(planeEintraege(alt, [{ beginn: '10:00', ende: '12:00', art: 'kernzeit', notiz: null }]), { einfuegen: [], aendern: [], loeschen: [] });
    const p = planeEintraege(alt, [{ beginn: '10:00', ende: '12:00', art: 'verfuegungszeit', notiz: 'Elterngespräche' }]);
    assert.deepEqual(p.aendern, [{ id: 'e1', werte: { beginn: '10:00', ende: '12:00', art: 'verfuegungszeit', notiz: 'Elterngespräche' } }]);
    assert.equal(planeEintraege(alt, [{ beginn: '10:00', ende: '12:00', art: 'kernzeit', notiz: 'nur Grund' }]).aendern.length, 1);
  });
  test('Prüfung: Begründung höchstens 200 Zeichen, wird gekürzt um Leerzeichen, Art Vorgabe Kernzeit', () => {
    assert.match(pruefeBloecke([{ beginn: '10:00', ende: '12:00', notiz: 'x'.repeat(201) }]).fehler, /höchstens 200 Zeichen/);
    const ok = pruefeBloecke([{ beginn: '10:00', ende: '12:00', notiz: '  Grund  ' }]).bloecke[0];
    assert.deepEqual([ok.art, ok.notiz], ['kernzeit', 'Grund']);
  });
  test('Dienstplan-Vorbelegung („Wie geplant bestätigen“) liefert Kernzeit ohne Begründung', async () => {
    const api = erzeugeDemoApi('mitarbeitende', '2026-12-10');
    const d = await lade(api);
    const plan = planBloecke(d.dienstplan, '2026-12-14');
    assert.ok(plan.length > 0 && plan.every((b) => b.art === 'kernzeit' && b.notiz === ''));
    await speichereTag(api, { personId: 'u-svenja', datum: '2026-12-14', art: 'arbeit', bloecke: pruefeBloecke(plan).bloecke }, d);
    const gespeichert = (await lade(api)).zeiteintraege.filter((e) => e.datum === '2026-12-14');
    assert.ok(gespeichert.length > 0 && gespeichert.every((e) => e.art === 'kernzeit' && !e.notiz));
  });
  test('Verfügungszeit mit Begründung speichern, wieder laden, unverändert erneut speichern, dann ändern und löschen', async () => {
    const api = erzeugeDemoApi('mitarbeitende', '2026-12-13');
    let d = await lade(api);
    await speichereTag(api, { personId: 'u-svenja', datum: tag, art: 'arbeit', bloecke: [{ beginn: '10:00', ende: '12:00', art: 'verfuegungszeit', notiz: ' Elterngespräche vorbereitet ' }] }, d);
    let e = await eintraege(api);
    assert.deepEqual([e.length, e[0].art, e[0].notiz], [1, 'verfuegungszeit', 'Elterngespräche vorbereitet']);
    // the form is filled from what is stored and saved again: nothing changes (same row id)
    d = await lade(api);
    const form = tagAusgangszustand(d, tag);
    assert.deepEqual([form.bloecke[0].art, form.bloecke[0].notiz], ['verfuegungszeit', 'Elterngespräche vorbereitet']);
    await speichereTag(api, { personId: 'u-svenja', datum: tag, art: 'arbeit', bloecke: form.bloecke }, d);
    const id = e[0].id;
    e = await eintraege(api);
    assert.equal(e[0].id, id);
    // change the reason and the type
    await speichereTag(api, { personId: 'u-svenja', datum: tag, art: 'arbeit', bloecke: [{ ...form.bloecke[0], art: 'vertretung', notiz: '' }] }, await lade(api));
    e = await eintraege(api);
    assert.deepEqual([e[0].art, e[0].notiz ?? null], ['vertretung', null]);
  });
  test('Tagesart „Fortbildung“ überschreibt die Art, ein vorhandener Fortbildungsblock eines gemischten Tages bleibt', async () => {
    const api = erzeugeDemoApi('mitarbeitende', '2026-12-13');
    const d = await lade(api);
    await speichereTag(api, { personId: 'u-svenja', datum: tag, art: 'fortbildung', bloecke: [{ beginn: '09:00', ende: '12:00', art: 'sonstiges' }] }, d);
    assert.equal((await eintraege(api))[0].art, 'fortbildung');
    await speichereTag(api, { personId: 'u-svenja', datum: tag, art: 'arbeit', bloecke: [{ beginn: '09:00', ende: '12:00', art: 'fortbildung' }, { beginn: '13:00', ende: '14:00', art: 'kernzeit' }] }, await lade(api));
    const e = await eintraege(api);
    assert.deepEqual(e.map((x) => x.art).sort(), ['fortbildung', 'kernzeit']);
  });
  test('Die Art ändert Soll, Ist und Saldo nicht (nur Anzeige)', () => {
    const d = { ...leereDaten(), vertraege: [{ gueltig_ab: '2026-01-01', grundzeit_min: 1500, vz_min: 120, urlaubstage_jahr: '30.0' }], dienstplan: [] };
    const mit = (art) => tagVorschau(d, tag, { art: 'arbeit', bloecke: [{ beginn: '10:00', ende: '12:00', art, notiz: null }] }).bil.saldoTick;
    assert.equal(mit('verfuegungszeit'), mit('kernzeit'));
    assert.equal(mit('vertretung'), mit('sonstiges'));
  });
  test('Historie beschreibt Art und Begründung', () => {
    const neu = { datum: tag, beginn: '10:00:00', ende: '12:00:00', art: 'verfuegungszeit', notiz: 'Elterngespräche vorbereitet' };
    assert.match(beschreibeAenderung({ tabelle: 'zeiteintraege', aktion: 'INSERT', alt: null, neu }).text, /\(Verfügungszeit\), Begründung „Elterngespräche vorbereitet“ angelegt/);
    const t = beschreibeAenderung({ tabelle: 'zeiteintraege', aktion: 'UPDATE', alt: { ...neu, art: 'kernzeit', notiz: null }, neu }).text;
    assert.match(t, /Art Kernzeit → Verfügungszeit, Begründung „Elterngespräche vorbereitet“/);
  });
});

describe('Verfügungszeit als Wochenwert (F-05, A21)', () => {
  const profil = { startdatum: '2026-12-07' };
  const daten = {
    ...leereDaten(),
    vertraege: [{ gueltig_ab: '2026-12-07', grundzeit_min: 1500, vz_min: 120, urlaubstage_jahr: '30.0' }],
    dienstplan: [1, 2, 3, 4, 5].map((w) => ({ wochentag: w, gueltig_ab: '2026-12-07', beginn: '08:00', ende: '13:00' })),
    zeiteintraege: [
      { datum: '2026-12-12', beginn: '10:00:00', ende: '12:00:00', art: 'verfuegungszeit', notiz: 'Elterngespräche vorbereitet' },
      { datum: '2026-12-08', beginn: '08:00:00', ende: '13:00:00', art: 'kernzeit', notiz: null },
      { datum: '2026-12-09', beginn: '08:00:00', ende: '09:30:00', art: 'verfuegungszeit', notiz: null },
    ],
  };
  test('vorgesehen = VZ aus dem Vertrag, eingetragen = Summe der Verfügungszeit-Blöcke der Woche', () => {
    assert.deepEqual(vzWoche(daten, '2026-12-07', '2026-12-13', '2026-12-13'), { vorgesehenMin: 120, eingetragenMin: 210 });
    assert.deepEqual(vzWoche(daten, '2026-12-14', '2026-12-20', '2026-12-13'), { vorgesehenMin: 120, eingetragenMin: 0 }); // next week: planned only
    assert.deepEqual(vzWoche({ ...daten, vertraege: [] }, '2026-12-07', '2026-12-13', '2026-12-13'), { vorgesehenMin: 0, eingetragenMin: 210 });
  });
  test('Wochenzeilen zeigen die Art und die Begründung, die Summen bleiben gleich', () => {
    const m = wochenModell(daten, profil, '2026-12-10', '2026-12-13');
    const sa = m.tage.find((t) => t.datum === '2026-12-12');
    assert.equal(sa.zeiten, '10:00–12:00 (Verfügungszeit)');
    assert.deepEqual(sa.notizen, ['Verfügungszeit: Elterngespräche vorbereitet']);
    assert.equal(m.tage.find((t) => t.datum === '2026-12-08').zeiten, '08:00–13:00'); // Kernzeit gets no suffix
    assert.deepEqual(m.vz, { vorgesehenMin: 120, eingetragenMin: 210 });
    const ohneArt = wochenModell({ ...daten, zeiteintraege: daten.zeiteintraege.map((e) => ({ ...e, art: 'kernzeit' })) }, profil, '2026-12-10', '2026-12-13');
    assert.equal(formatDauer(m.summe.istTick), formatDauer(ohneArt.summe.istTick));
    assert.equal(formatSaldo(m.summe.saldoTick), formatSaldo(ohneArt.summe.saldoTick));
  });
});

describe('Wochenzeile: zweite Zeile ohne Doppelung', () => {
  test('„Gearbeitet“ entfällt, wo Zeiten stehen; andere Stati bleiben', () => {
    assert.equal(wochenDetail({ status: 'Gearbeitet', zeiten: '10:00–12:00 (Verfügungszeit)' }), '10:00–12:00 (Verfügungszeit)');
    assert.equal(wochenDetail({ status: 'Urlaub', zeiten: '' }), 'Urlaub');
    assert.equal(wochenDetail({ status: 'Fortbildung', zeiten: '09:00–12:00' }), 'Fortbildung · 09:00–12:00');
    assert.equal(wochenDetail({ status: 'offen', zeiten: '' }), 'offen');
  });
});

describe('Aufräumen Teil A: Vorschlag, Lösch-Meldung', () => {
  const plan = [{ beginn: '08:00', ende: '16:00' }];
  test('ein vorbelegter, ungespeicherter Tag ist ein „Vorschlag“', () => {
    assert.equal(tagZustand({ gespeichert: false, art: 'arbeit', bloecke: [{ ...plan[0] }], plan }), 'vorschlag');
  });
  test('geänderte, ungespeicherte Zeiten sind „ungespeichert“, ein gespeicherter Tag hat keinen Zustand', () => {
    assert.equal(tagZustand({ gespeichert: false, art: 'arbeit', bloecke: [{ beginn: '09:00', ende: '16:00' }], plan }), 'ungespeichert');
    assert.equal(tagZustand({ gespeichert: true, art: 'arbeit', bloecke: [{ ...plan[0] }], plan }), '');
    assert.equal(tagZustand({ gespeichert: false, art: 'arbeit', bloecke: [{ beginn: '', ende: '' }], plan: [] }), '');
  });
  test('Speichern ohne Blöcke bei vorhandenen Einträgen meldet „Gelöscht“, sonst „Gespeichert“', () => {
    assert.match(speicherMeldung({ hatteEintraege: true, bloecke: [], art: 'arbeit' }), /^Gelöscht/);
    assert.match(speicherMeldung({ hatteEintraege: true, bloecke: plan, art: 'arbeit' }), /^Gespeichert/);
    assert.match(speicherMeldung({ hatteEintraege: false, bloecke: [], art: 'arbeit' }), /^Gespeichert/);
  });
});

describe('Mein Konto: Vertrag, Dienstplan, Darstellung', () => {
  const daten = {
    vertraege: [{ gueltig_ab: '2026-01-01', grundzeit_min: 1260, vz_min: 120 }, { gueltig_ab: '2027-02-01', grundzeit_min: 1200, vz_min: 120 }],
    dienstplan: [1, 2, 3, 4, 5].map((w) => ({ gueltig_ab: '2026-01-01', wochentag: w, beginn: '08:00:00', ende: '13:00:00' })),
  };
  test('Vertragszeile nennt Gesamt, Grundzeit, Verfügungszeit und Arbeitstage', () => {
    assert.equal(vertragText(daten.vertraege[0], 5), '23:00 h/Woche (Grundzeit 21:00 + Verfügungszeit 2:00), 5 Arbeitstage');
    assert.match(vertragText(daten.vertraege[0], 1), /1 Arbeitstag$/);
  });
  test('aktueller und künftiger Vertrag, Wochenplan mit „frei“', () => {
    const k = kontoSicht(daten, '2026-12-16');
    assert.equal(k.aktuell.seit, '2026-01-01');
    assert.match(k.aktuell.text, /^23:00 h\/Woche/);
    assert.equal(k.kuenftig.ab, '2027-02-01');
    assert.match(k.kuenftig.text, /^22:00 h\/Woche/);
    assert.deepEqual(k.plan.map((z) => z.text), ['08:00–13:00', '08:00–13:00', '08:00–13:00', '08:00–13:00', '08:00–13:00', 'frei', 'frei']);
  });
  test('ohne Vertrag (z. B. Träger) gibt es keine Karten, keinen Fehler', () => {
    assert.deepEqual(kontoSicht({ vertraege: [], dienstplan: [] }, '2026-12-16'), { aktuell: null, kuenftig: null, plan: null });
  });
  test('Darstellung wird gespeichert, auf <html> angewendet und beim Laden gelesen', () => {
    const speicher = new Map(); const mock = { getItem: (k) => speicher.get(k) ?? null, setItem: (k, v) => speicher.set(k, v), removeItem: (k) => speicher.delete(k) };
    const wurzel = { dataset: {} };
    assert.equal(setzeDarstellung('dunkel', { speicher: mock, wurzel }), 'dunkel');
    assert.equal(wurzel.dataset.theme, 'dark'); assert.equal(ladeDarstellung(mock), 'dunkel');
    setzeDarstellung('hell', { speicher: mock, wurzel }); assert.equal(wurzel.dataset.theme, 'light');
    setzeDarstellung('geraet', { speicher: mock, wurzel }); assert.equal(wurzel.dataset.theme, undefined); assert.equal(ladeDarstellung(mock), 'geraet');
    assert.equal(normalisiereDarstellung('quatsch'), 'geraet');
  });
});
