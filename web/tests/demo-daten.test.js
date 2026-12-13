import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PERSONEN, ERWARTET, gegenprobe, kerndaten, LENA_VORHER, OEFFNUNGSZEITEN, AUSFAELLE } from '../../scripts/demo-daten.mjs';
import { tagesBilanz, formatDauer } from '../js/rechenkern.js';

describe('Demo-Daten: Verfügungszeit am Samstag (F-01)', () => {
  test('Svenja: Sa 12.12. ist ein Verfügungszeit-Block mit Begründung, Zahlen wie im Drehbuch', () => {
    const svenja = PERSONEN.find((p) => p.schluessel === 'svenja');
    const sa = svenja.live.eintraege.find((e) => e.datum === '2026-12-12');
    assert.deepEqual([sa.art, sa.notiz], ['verfuegungszeit', 'Elterngespräche vorbereitet']);
    for (const k of ['soll', 'ist', 'saldo', 'uebertrag']) assert.equal(gegenprobe(svenja, true)[k], ERWARTET.svenja[k], k); // the type does not change the numbers
  });
});

describe('Demo-Daten fürs Video: Gegenprobe mit dem Rechenkern', () => {
  for (const p of PERSONEN.filter((x) => ERWARTET[x.schluessel])) {
    test(`${p.vorname} ${p.nachname}: Zahlen wie im Drehbuch 6.1`, () => {
      const g = gegenprobe(p, true);
      for (const [k, v] of Object.entries(ERWARTET[p.schluessel])) assert.equal(g[k], v, k);
    });
  }
  test('Tagessoll: 5:24 (25:00 + 2:00 auf 5 Tage), Mira 5:45', () => {
    assert.equal(gegenprobe(PERSONEN.find((p) => p.schluessel === 'svenja')).tagessoll, '5:24');
    assert.equal(gegenprobe(PERSONEN.find((p) => p.schluessel === 'mira')).tagessoll, '5:45');
  });
  test('Svenja: Fr 11.12. und Sa 12.12. sind vor der Aufnahme leer', () => {
    const d = kerndaten(PERSONEN.find((p) => p.schluessel === 'svenja'), false);
    assert.equal(d.zeiteintraege.filter((e) => e.datum >= '2026-12-11').length, 0);
  });
  test('Svenja: Mo 07.12. hat 8:00 (Lücke zählt als Pause), Di 08.12. 6:30', () => {
    const d = kerndaten(PERSONEN.find((p) => p.schluessel === 'svenja'), false);
    assert.equal(formatDauer(tagesBilanz('2026-12-07', d).istTick), '8:00');
    assert.equal(formatDauer(tagesBilanz('2026-12-08', d).istTick), '6:30');
  });
  test('Lena (Szene 10): vor der Krankbuchung -11:12 und 2 offene Tage, danach -0:24', () => {
    const lena = PERSONEN.find((p) => p.schluessel === 'lena');
    assert.equal(gegenprobe(lena, false).uebertrag, LENA_VORHER.uebertrag);
    const d = kerndaten(lena, false);
    assert.equal(d.zeiteintraege.length, 1);
    assert.equal(d.abwesenheiten.length, 0);
    assert.equal(formatDauer(tagesBilanz('2026-12-09', d).istTick), '5:00');
    assert.equal(gegenprobe(lena, true).uebertrag, '−0:24');
  });
  test('Widget: Mo–Fr 07:00–16:30, Sa/So zu, ein Ausfall am Mo 14.12.', () => {
    assert.equal(OEFFNUNGSZEITEN.length, 7);
    assert.ok(OEFFNUNGSZEITEN.slice(0, 5).every((z) => z.von === '07:00' && z.bis === '16:30' && !z.geschlossen));
    assert.ok(OEFFNUNGSZEITEN.slice(5).every((z) => z.geschlossen && z.von === null));
    assert.equal(AUSFAELLE[0].von, '2026-12-14');
  });
});
