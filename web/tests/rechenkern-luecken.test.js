// Tests für F-32 (Austritt), F-33 (offene Tage) und F-34 (Resturlaub-Übertrag).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { tagesBilanz, wochenSaldo, uebertrag, endsaldo, offeneTage, resturlaubMitUebertrag, urlaubstageImJahr, resturlaub, formatSaldo } from '../js/rechenkern.js';

const MIN = 60 * 420;
// Mo-Fr, 25 h + 2 h VZ = 5:24 pro Tag. 2026-12-07 ist ein Montag.
const basis = (extra = {}) => ({
  vertraege: [{ gueltig_ab: '2025-01-01', grundzeit_min: 1500, vz_min: 120, urlaubstage_jahr: 30 }],
  dienstplan: [1, 2, 3, 4, 5].map((w) => ({ gueltig_ab: '2025-01-01', wochentag: w, beginn: '08:00', ende: '13:00' })),
  zeiteintraege: [], abwesenheiten: [], feiertage: [], ...extra,
});
const arbeit = (datum) => ({ datum, beginn: '08:00', ende: '13:24' }); // exakt 5:24 = Tagessoll

describe('F-32 Austritt', () => {
  const d = basis({ zeiteintraege: [arbeit('2026-12-07'), arbeit('2026-12-08')], austritt: '2026-12-08' });
  test('Nach dem Austrittstag gibt es kein Soll mehr, auch keine Minus-Tage', () => {
    assert.equal(tagesBilanz('2026-12-09', d).sollTick, 0);
    assert.equal(tagesBilanz('2026-12-09', d).saldoTick, 0);
    assert.equal(tagesBilanz('2026-12-09', d).nachAustritt, true);
  });
  test('Der Austrittstag selbst zählt noch', () => {
    assert.equal(tagesBilanz('2026-12-08', d).sollTick, 324 * MIN);
    assert.equal(tagesBilanz('2026-12-08', d).nachAustritt, undefined);
  });
  test('Woche endet beim Austritt: Soll nur Mo und Di', () => {
    const w = wochenSaldo('2026-12-10', d, {});
    assert.equal(w.sollTick, 2 * 324 * MIN);
    assert.equal(w.sollGanzTick, 2 * 324 * MIN);
  });
  test('Übertrag nach dem Austritt bleibt auf dem Endsaldo stehen', () => {
    const opt = { startsaldoMin: 90, startdatum: '2026-12-07' };
    assert.equal(uebertrag('2026-12-08', opt, d), 90 * MIN);
    assert.equal(uebertrag('2027-06-30', opt, d), 90 * MIN);
  });
  test('Endsaldo = Übertrag zum Austrittsdatum; ohne Austritt null', () => {
    const opt = { startsaldoMin: 90, startdatum: '2026-12-07' };
    assert.equal(endsaldo({ ...opt, austritt: '2026-12-08' }, d), 90 * MIN);
    assert.equal(formatSaldo(endsaldo({ ...opt, austritt: '2026-12-07' }, d)), '+1:30');
    assert.equal(endsaldo({ ...opt, austritt: null }, d), null);
  });
  test('Einträge nach dem Austritt zählen nicht', () => {
    const x = basis({ zeiteintraege: [arbeit('2026-12-10')], austritt: '2026-12-08' });
    assert.equal(tagesBilanz('2026-12-10', x).istTick, 0);
  });
  test('Ohne Austritt ändert sich nichts', () => {
    const x = basis();
    assert.equal(tagesBilanz('2026-12-10', x).sollTick, 324 * MIN);
  });
});

describe('F-33 offene Tage', () => {
  test('Diensttag ohne Eintrag und Abwesenheit ist offen, Wochenende nicht', () => {
    assert.deepEqual(offeneTage('2026-12-04', '2026-12-08', basis()), ['2026-12-04', '2026-12-07', '2026-12-08']);
  });
  test('Eintrag (auch Fortbildung), jede Abwesenheit und Feiertag schließen den Tag', () => {
    const d = basis({
      zeiteintraege: [{ datum: '2026-12-07', beginn: '08:00', ende: '12:00', art: 'fortbildung' }],
      abwesenheiten: [{ von: '2026-12-08', bis: '2026-12-08', art: 'freizeitausgleich' }],
      feiertage: [{ datum: '2026-12-09' }],
    });
    assert.deepEqual(offeneTage('2026-12-07', '2026-12-10', d), ['2026-12-10']);
  });
  test('Vor dem Startdatum und nach dem Austritt gibt es keine offenen Tage', () => {
    assert.deepEqual(offeneTage('2026-12-01', '2026-12-10', basis({ austritt: '2026-12-08' }), '2026-12-07'), ['2026-12-07', '2026-12-08']);
  });
  test('Leerer Bereich (bis vor von) und dienstfreie Person', () => {
    assert.deepEqual(offeneTage('2026-12-08', '2026-12-07', basis()), []);
    assert.deepEqual(offeneTage('2026-12-07', '2026-12-11', basis({ dienstplan: [] })), []);
  });
  test('Anzahl stimmt mit den Minus-Tagen aus der Tagesbilanz überein (A23)', () => {
    const d = basis({ zeiteintraege: [arbeit('2026-12-07')] });
    const offen = offeneTage('2026-12-07', '2026-12-11', d);
    assert.equal(offen.length, 4);
    for (const t of offen) assert.equal(tagesBilanz(t, d).saldoTick, -324 * MIN);
  });
});

describe('F-34 Resturlaub mit Übertrag', () => {
  const urlaub = (von, bis = von) => ({ von, bis, art: 'urlaub' });
  const opt = { startdatum: '2025-01-01', bezugsdatum: '2026-02-15' };
  test('Ohne Urlaub im Vorjahr: ganzer Anspruch wird übertragen', () => {
    const r = resturlaubMitUebertrag(2026, basis(), opt);
    assert.equal(r.uebertragTage, 30);
    assert.equal(r.uebertragOffenTage, 30);
    assert.equal(r.resturlaubTage, 60);
    assert.equal(r.verfallDatum, '2026-03-31');
  });
  test('Vorjahr: Anspruch 30, genommen 4 (Mo-Fr 2025-12-01..04) → Übertrag 26', () => {
    const r = resturlaubMitUebertrag(2026, basis({ abwesenheiten: [urlaub('2025-12-01', '2025-12-04')] }), opt);
    assert.equal(r.uebertragTage, 26);
  });
  test('Genommener Urlaub im neuen Jahr verbraucht zuerst den Übertrag', () => {
    const d = basis({ abwesenheiten: [urlaub('2025-12-01', '2025-12-04'), urlaub('2026-02-02', '2026-02-06')] });
    const r = resturlaubMitUebertrag(2026, d, opt);
    assert.equal(r.genommenTage, 5);
    assert.equal(r.uebertragOffenTage, 21);
    assert.equal(r.resturlaubTage, 21 + 30);
  });
  test('Grenzfall: Tag genau am Stichtag verbraucht noch den Übertrag; Tag danach nicht', () => {
    // 2026-03-31 ist ein Dienstag, 2026-04-01 ein Mittwoch
    const d = basis({ abwesenheiten: [urlaub('2025-12-01', '2025-12-04'), urlaub('2026-03-31'), urlaub('2026-04-01')] });
    const r = resturlaubMitUebertrag(2026, d, { ...opt, bezugsdatum: '2026-04-10' });
    assert.equal(r.uebertragTage, 26);
    assert.equal(r.verfallenTage, 25); // 26 - 1 (am Stichtag) - 0
    assert.equal(r.uebertragOffenTage, 0);
    assert.equal(r.resturlaubTage, 30 - 1); // der Tag am 01.04. kommt aus dem eigenen Anspruch
  });
  test('Grenzfall: am Stichtag selbst ist der Übertrag noch nicht verfallen, am Tag danach schon', () => {
    const d = basis();
    assert.equal(resturlaubMitUebertrag(2026, d, { ...opt, bezugsdatum: '2026-03-31' }).uebertragOffenTage, 30);
    const danach = resturlaubMitUebertrag(2026, d, { ...opt, bezugsdatum: '2026-04-01' });
    assert.equal(danach.uebertragOffenTage, 0);
    assert.equal(danach.verfallenTage, 30);
    assert.equal(danach.resturlaubTage, 30);
  });
  test('Verfallener Übertrag wandert nicht ins übernächste Jahr', () => {
    const r = resturlaubMitUebertrag(2027, basis(), { startdatum: '2025-01-01', bezugsdatum: '2027-06-01' });
    assert.equal(r.uebertragTage, 30); // nur Rest von 2026 (eigener Anspruch), der Übertrag aus 2025 ist verfallen
  });
  test('Anderer Stichtag aus den Einstellungen', () => {
    const r = resturlaubMitUebertrag(2026, basis(), { ...opt, stichtag: '06-30', bezugsdatum: '2026-05-01' });
    assert.equal(r.uebertragOffenTage, 30);
    assert.equal(r.verfallDatum, '2026-06-30');
  });
  test('Der Übertrag beginnt ab dem Startdatum: im Startjahr gibt es keinen', () => {
    const r = resturlaubMitUebertrag(2026, basis(), { startdatum: '2026-01-05', bezugsdatum: '2026-02-15' });
    assert.equal(r.uebertragTage, 0);
    assert.equal(r.resturlaubTage, 30);
  });
  test('Eintritt im Laufe des Jahres: voller Anspruch ohne Anteil, Übertrag erst im Folgejahr', () => {
    const d = basis({ vertraege: [{ gueltig_ab: '2025-10-01', grundzeit_min: 1500, vz_min: 120, urlaubstage_jahr: 30 }] });
    assert.equal(resturlaubMitUebertrag(2025, d, { startdatum: '2025-10-01', bezugsdatum: '2025-11-01' }).resturlaubTage, 30);
    assert.equal(resturlaubMitUebertrag(2026, d, { startdatum: '2025-10-01', bezugsdatum: '2026-02-15' }).uebertragTage, 30);
  });
  test('Vertragswechsel mit anderem Anspruch: Übertrag nach dem Anspruch zum Jahresende, laufendes Jahr nach Bezugsdatum', () => {
    const d = basis({ vertraege: [
      { gueltig_ab: '2025-01-01', grundzeit_min: 1500, vz_min: 0, urlaubstage_jahr: 24 },
      { gueltig_ab: '2025-07-01', grundzeit_min: 1500, vz_min: 0, urlaubstage_jahr: 30 },
      { gueltig_ab: '2026-07-01', grundzeit_min: 1500, vz_min: 0, urlaubstage_jahr: 28 },
    ] });
    const r = resturlaubMitUebertrag(2026, d, { startdatum: '2025-01-01', bezugsdatum: '2026-02-15' });
    assert.equal(r.uebertragTage, 30); // 2025 endete mit Anspruch 30
    assert.equal(r.anspruchTage, 30); // Februar 2026: noch der alte Vertrag
    assert.equal(resturlaubMitUebertrag(2026, d, { startdatum: '2025-01-01', bezugsdatum: '2026-09-01' }).anspruchTage, 28);
  });
  test('Mehr genommen als Anspruch + Übertrag gibt keinen negativen Übertrag', () => {
    const d = basis({ abwesenheiten: [urlaub('2025-01-06', '2025-12-31')] });
    const r = resturlaubMitUebertrag(2026, d, opt);
    assert.equal(r.uebertragTage, 0);
    assert.ok(urlaubstageImJahr(2025, d).length > 30);
  });
  test('Ohne Übertrag stimmt das Ergebnis mit resturlaub() überein', () => {
    const d = basis({ abwesenheiten: [urlaub('2026-05-04', '2026-05-08')] });
    const alt = resturlaub(2026, 30, d);
    const neu = resturlaubMitUebertrag(2026, d, { startdatum: '2026-01-01', bezugsdatum: '2026-06-01' });
    assert.equal(neu.resturlaubTage, alt.resturlaubTage);
    assert.equal(neu.genommenTage, alt.genommenTage);
  });
});

describe('Oberflächenlogik zu F-32/F-33/F-34', async () => {
  const { parseStichtag, stichtagText, beschreibeAenderung } = await import('../js/logik.js');
  const { offeneTageInfo, istAusgeschieden, endsaldoPerson, monatsModell, wochenModell, saldoHeute } = await import('../js/modelle.js');
  const { offenText, offenKurz, offenHinweis } = await import('../js/offene-tage.js');
  const profil = { startdatum: '2026-12-01', startsaldo_min: 0 };

  test('Stichtag: TT.MM. wird zu MM-TT, Unsinn wird abgelehnt', () => {
    assert.equal(parseStichtag('31.03.'), '03-31');
    assert.equal(parseStichtag('1.4'), '04-01');
    assert.equal(parseStichtag('31.04.'), '');
    assert.equal(parseStichtag('29.02.'), '');
    assert.equal(parseStichtag('abc'), '');
    assert.equal(stichtagText('03-31'), '31.03.');
  });
  test('Offene Tage: heute zählt nicht, Zahl und erster Tag kommen aus dem Kern', () => {
    const i = offeneTageInfo(basis(), profil, '2026-12-09');
    assert.deepEqual(i.tage, ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08']);
    assert.equal(i.anzahl, 6);
    assert.equal(i.erster, '2026-12-01');
    assert.equal(offeneTageInfo(basis(), { ...profil, austritt: '2026-12-02' }, '2026-12-09').anzahl, 2);
  });
  test('Hinweistexte: Einzahl und Mehrzahl, kein Hinweis ohne offene Tage', () => {
    assert.equal(offenText(1), '1 Tag noch offen');
    assert.equal(offenText(3), '3 Tage noch offen');
    assert.equal(offenKurz(1), '1 offener Tag');
    assert.equal(offenHinweis({ anzahl: 0, erster: null }), '');
    assert.match(offenHinweis({ anzahl: 2, erster: '2026-12-01' }), /data-offen="2026-12-01"/);
  });
  test('Ausgeschieden erst ab dem Tag nach dem Austritt; Endsaldo steht fest', () => {
    const p = { ...profil, austritt: '2026-12-08', startsaldo_min: 90 };
    assert.equal(istAusgeschieden(p, '2026-12-08'), false);
    assert.equal(istAusgeschieden(p, '2026-12-09'), true);
    assert.equal(istAusgeschieden(profil, '2030-01-01'), false);
    const d = basis();
    const end = endsaldoPerson(p, d);
    assert.equal(end, 90 * MIN - 6 * 324 * MIN); // sechs offene Diensttage, Austritt am 08.12.
    assert.equal(saldoHeute(p, d, '2027-03-01'), end);
    assert.equal(endsaldoPerson(profil, d), null);
  });
  test('Woche nach dem Austritt: Status ausgeschieden, zählt nicht', () => {
    const w = wochenModell(basis(), { ...profil, austritt: '2026-12-08' }, '2026-12-09', '2026-12-11');
    const mi = w.tage.find((t) => t.datum === '2026-12-09');
    assert.equal(mi.status, 'ausgeschieden');
    assert.equal(mi.zaehlt, false);
  });
  test('Monat: Übertrag aus dem Vorjahr erscheint mit Verfallstag, nur solange er offen ist', () => {
    const p = { ...profil, startdatum: '2025-01-01' };
    const m = monatsModell(basis(), p, '2026-02-01', '2026-02-15', 2400, '03-31');
    assert.deepEqual(m.urlaubUebertrag, { tage: 30, verfallDatum: '2026-03-31' });
    assert.equal(m.urlaub.rest, 60);
    assert.equal(monatsModell(basis(), p, '2026-05-01', '2026-05-15', 2400, '03-31').urlaubUebertrag, null);
    assert.equal(monatsModell(basis(), profil, '2026-12-01', '2026-12-10', 2400).urlaubUebertrag, null); // Startjahr: kein Übertrag
  });
  test('Historie: Austritt wird lesbar beschrieben', () => {
    const h = { tabelle: 'mitarbeitende', aktion: 'UPDATE', alt: { austritt: null }, neu: { austritt: '2026-12-31' } };
    assert.match(beschreibeAenderung(h).text, /Austritt 31\.12\.2026/);
  });
});
