import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PERSONEN, ERWARTET, gegenprobe, kerndaten } from '../../scripts/demo-daten.mjs';
import { tagesBilanz, formatDauer } from '../js/rechenkern.js';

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
});
