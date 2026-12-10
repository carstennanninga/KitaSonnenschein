import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ostersonntag, bussUndBettag, feiertageFuer, LAENDER } from '../js/feiertage.js';

describe('Feiertage eines Jahres (F-29)', () => {
  test('Ostersonntag stimmt für bekannte Jahre', () => {
    const bekannt = { 2000: '2000-04-23', 2008: '2008-03-23', 2019: '2019-04-21', 2020: '2020-04-12', 2021: '2021-04-04', 2022: '2022-04-17', 2023: '2023-04-09', 2024: '2024-03-31', 2025: '2025-04-20', 2026: '2026-04-05', 2027: '2027-03-28', 2028: '2028-04-16', 2038: '2038-04-25' };
    for (const [j, d] of Object.entries(bekannt)) assert.equal(ostersonntag(Number(j)), d, j);
  });
  test('Buß- und Bettag ist der Mittwoch vor dem 23. November', () => {
    assert.deepEqual([2024, 2025, 2026, 2027].map(bussUndBettag), ['2024-11-20', '2025-11-19', '2026-11-18', '2027-11-17']);
  });
  test('Sachsen 2026: bundesweite Tage, Reformationstag und Buß- und Bettag', () => {
    const f = feiertageFuer(2026, 'SN');
    assert.equal(f.length, 11);
    const d = Object.fromEntries(f.map((x) => [x.bezeichnung, x.datum]));
    assert.equal(d.Karfreitag, '2026-04-03');
    assert.equal(d.Ostermontag, '2026-04-06');
    assert.equal(d['Christi Himmelfahrt'], '2026-05-14');
    assert.equal(d.Pfingstmontag, '2026-05-25');
    assert.equal(d.Reformationstag, '2026-10-31');
    assert.equal(d['Buß- und Bettag'], '2026-11-18');
    assert.equal(d.Fronleichnam, undefined);
  });
  test('Bayern 2026: Drei Könige, Fronleichnam, Allerheiligen', () => {
    const f = feiertageFuer(2026, 'BY');
    assert.equal(f.length, 12);
    assert.equal(f.find((x) => x.bezeichnung === 'Fronleichnam').datum, '2026-06-04');
  });
  test('Länder mit zeitabhängigen Regeln: Berlin Frauentag ab 2019, MV ab 2023, Thüringen Weltkindertag ab 2019', () => {
    assert.ok(feiertageFuer(2026, 'BE').some((x) => x.bezeichnung === 'Internationaler Frauentag'));
    assert.ok(!feiertageFuer(2018, 'BE').some((x) => x.bezeichnung === 'Internationaler Frauentag'));
    assert.ok(!feiertageFuer(2022, 'MV').some((x) => x.bezeichnung === 'Internationaler Frauentag'));
    assert.ok(feiertageFuer(2023, 'MV').some((x) => x.bezeichnung === 'Internationaler Frauentag'));
    assert.ok(feiertageFuer(2026, 'TH').some((x) => x.bezeichnung === 'Weltkindertag'));
    assert.ok(feiertageFuer(2026, 'BB').some((x) => x.bezeichnung === 'Ostersonntag'));
  });
  test('Alle 16 Länder: sortiert, ohne doppelte Tage, mindestens die 9 bundesweiten', () => {
    assert.equal(LAENDER.length, 16);
    for (const l of LAENDER) {
      const f = feiertageFuer(2027, l.kuerzel);
      assert.ok(f.length >= 9, l.kuerzel);
      assert.deepEqual(f.map((x) => x.datum), [...f.map((x) => x.datum)].sort(), l.kuerzel);
      assert.equal(new Set(f.map((x) => x.datum)).size, f.length, l.kuerzel);
    }
  });
});
