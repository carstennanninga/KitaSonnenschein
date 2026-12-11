import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('Demo-Skript gegen Nachbau von Supabase: erster Lauf schreibt, zweiter meldet „Nichts zu tun“', () => {
  const env = {
    ...process.env, SUPABASE_SERVICE_ROLE_KEY: 'fake', TEST_LEITUNG_EMAIL: 'l@x.test', TEST_LEITUNG_PASSWORT: 'pw-leitung',
    TEST_MITARBEITENDE_EMAIL: 'm@x.test', TEST_MITARBEITENDE_PASSWORT: 'pw-mitarbeitende', TEST_TRAEGER_EMAIL: 't@x.test', TEST_TRAEGER_PASSWORT: 'x',
  };
  const r = spawnSync(process.execPath, [new URL('./demo-skript-lauf.mjs', import.meta.url).pathname], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const [erster, zweiter] = r.stdout.split('=====ZWEITER LAUF');
  assert.match(erster, /Aktion\(en\) ausgeführt/);
  assert.match(erster, /Svenja Roth: Woche Soll 27:00 \/ Ist 25:18 \/ −1:42, Übertrag \+10:48/);
  assert.match(erster, /Öffnungszeiten setzen: Mo 07:00–16:30/);
  assert.match(erster, /Ausfall anlegen: 2026-12-14 \(geschlossen\)/);
  assert.match(erster, /Lena Ott: Woche Soll [\d:]+ \/ Ist 5:00 \/ −11:12, Übertrag −11:12/);
  assert.match(zweiter, /Gesamt: 0 anlegen\/ändern, 0 löschen\./);
  assert.match(zweiter, /Nichts zu tun/);
  assert.doesNotMatch(r.stdout, /pw-|@x\.test|fake/); // no secrets or addresses in the output
});
