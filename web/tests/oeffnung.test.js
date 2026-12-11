// Tests for the public opening hours / closures logic (web/js/oeffnung.js) with invented data.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  wochentagVon, zeitText, normalisiereWoche, ausfaelleImFenster, pruefeOeffnungszeile, pruefeAusfall, zeitraumText, ladeOeffnungOeffentlich, oeffnungHtml,
} from '../js/oeffnung.js';
import { erzeugeDemoApi } from '../js/demo-api.js';

const HEUTE = '2026-12-10'; // a Thursday
const zeiten = [1, 2, 3, 4, 5].map((w) => ({ wochentag: w, geschlossen: false, von: '07:30:00', bis: '16:30:00' }));

describe('Öffnungszeiten', () => {
  test('Wochentag und Zeitformat h:mm', () => {
    assert.equal(wochentagVon('2026-12-10'), 4);
    assert.equal(wochentagVon('2026-12-13'), 7);
    assert.equal(zeitText('07:30:00'), '7:30');
    assert.equal(zeitText('16:05'), '16:05');
  });
  test('fehlende Wochentage gelten als geschlossen, immer 7 Zeilen', () => {
    const w = normalisiereWoche(zeiten);
    assert.equal(w.length, 7);
    assert.deepEqual(w[0], { wochentag: 1, geschlossen: false, von: '07:30', bis: '16:30' });
    assert.equal(w[5].geschlossen, true);
    assert.equal(normalisiereWoche([]).every((z) => z.geschlossen), true);
  });
  test('Prüfung der Zeilen', () => {
    assert.equal(pruefeOeffnungszeile({ geschlossen: true }, 6), null);
    assert.equal(pruefeOeffnungszeile({ geschlossen: false, von: '07:30', bis: '16:30' }, 1), null);
    assert.match(pruefeOeffnungszeile({ geschlossen: false, von: '07:30', bis: '' }, 2), /^Di:/);
    assert.match(pruefeOeffnungszeile({ geschlossen: false, von: '16:30', bis: '07:30' }, 3), /^Mi:/);
    assert.match(pruefeOeffnungszeile({ geschlossen: false, von: '08:00', bis: '08:00' }, 3), /nach „von“/);
  });
});

describe('Ausfälle', () => {
  const a = (von, bis, art = 'geschlossen', text = 'x') => ({ id: von + bis, von, bis, art, text });
  test('Fenster: laufende und kommende bis 60 Tage, sortiert, Vergangenes raus', () => {
    const liste = ausfaelleImFenster([
      a('2027-01-20', '2027-01-20'), a('2026-12-01', '2026-12-09'), a('2026-12-09', '2026-12-10'), a('2026-12-12', '2026-12-12'),
      a('2027-02-08', '2027-02-08'), a('2027-02-09', '2027-02-09'),
    ], HEUTE);
    assert.deepEqual(liste.map((x) => x.von), ['2026-12-09', '2026-12-12', '2027-01-20', '2027-02-08']);
  });
  test('Prüfung', () => {
    const ok = { von: '2026-12-12', bis: '2026-12-12', art: 'hinweis', text: 'Elternabend' };
    assert.equal(pruefeAusfall(ok), null);
    assert.match(pruefeAusfall({ ...ok, bis: '2026-12-11' }), /Ende/);
    assert.match(pruefeAusfall({ ...ok, text: '   ' }), /Text/);
    assert.match(pruefeAusfall({ ...ok, art: 'krank' }), /Art/);
    assert.match(pruefeAusfall({ ...ok, von: '' }), /„von“/);
    assert.match(pruefeAusfall({ ...ok, text: 'x'.repeat(201) }), /zu lang/);
  });
  test('Zeitraum als TT.MM.JJJJ', () => {
    assert.equal(zeitraumText(a('2026-12-12', '2026-12-12')), '12.12.2026');
    assert.equal(zeitraumText(a('2026-12-12', '2026-12-14')), '12.12.2026–14.12.2026');
  });
});

describe('Anzeige und Laden', () => {
  test('HTML: heute hervorgehoben, Text maskiert, laufender Ausfall markiert, Leermeldung', () => {
    const html = oeffnungHtml({ zeiten, ausfaelle: [{ id: '1', von: HEUTE, bis: HEUTE, art: 'eingeschraenkt', text: '<b>Notbetreuung</b>, 8–13 Uhr' }] }, HEUTE);
    assert.equal((html.match(/class="heute"/g) ?? []).length, 1);
    assert.match(html, /Donnerstag<\/span>\s*<span class="zt">7:30–16:30 Uhr/);
    assert.match(html, /Samstag<\/span>\s*<span class="zt zu">geschlossen/);
    assert.match(html, /&lt;b&gt;Notbetreuung&lt;\/b&gt;/);
    assert.doesNotMatch(html, /<b>/);
    assert.match(html, /af-jetzt/);
    assert.match(oeffnungHtml({ zeiten, ausfaelle: [] }, HEUTE), /Keine Ausfälle oder Hinweise/);
  });
  test('kompakt: kurze Wochentage', () => {
    assert.match(oeffnungHtml({ zeiten, ausfaelle: [] }, HEUTE, { kompakt: true }), /<span class="wt">Do<\/span>/);
  });
  test('Laden nur der zwei Tabellen mit dem öffentlichen Schlüssel', async () => {
    const urls = [];
    const fetchFn = async (u, o) => { urls.push([u, o.headers]); return { ok: true, json: async () => [] }; };
    await ladeOeffnungOeffentlich({ url: 'https://x.test', anonKey: 'PUB', fetchFn });
    assert.equal(urls.length, 2);
    assert.ok(urls.every(([u]) => /\/rest\/v1\/(oeffnungszeiten|ausfaelle)\?/.test(u)));
    assert.ok(urls.every(([, h]) => h.apikey === 'PUB' && h.Authorization === 'Bearer PUB'));
  });
  test('Fehler werden verständlich gemeldet', async () => {
    await assert.rejects(ladeOeffnungOeffentlich({ url: 'u', anonKey: 'k', fetchFn: async () => ({ ok: false, status: 500 }) }), /nicht abrufbar/);
    await assert.rejects(ladeOeffnungOeffentlich({ url: 'u', anonKey: 'k', fetchFn: async () => { throw new Error('x'); } }), /Keine Verbindung/);
  });
});

describe('Demo-Api: Rechte für Öffnungszeiten', () => {
  test('Leitung schreibt, Träger nicht, Mitarbeitende lesen', async () => {
    const l = erzeugeDemoApi('leitung', HEUTE);
    const [neu] = await l.einfuegen('ausfaelle', [{ von: HEUTE, bis: HEUTE, art: 'hinweis', text: 'Test' }]);
    assert.ok((await l.liste('ausfaelle')).some((x) => x.id === neu.id));
    await l.upsert('oeffnungszeiten', [{ wochentag: 1, geschlossen: true, von: null, bis: null }], 'wochentag');
    assert.equal((await l.liste('oeffnungszeiten')).find((z) => z.wochentag === 1).geschlossen, true);
    await l.loeschen('ausfaelle', neu.id);
    const t = erzeugeDemoApi('traeger', HEUTE);
    await assert.rejects(t.einfuegen('ausfaelle', [{ von: HEUTE, bis: HEUTE, art: 'hinweis', text: 'x' }]));
    const m = erzeugeDemoApi('mitarbeitende', HEUTE);
    assert.ok((await m.liste('oeffnungszeiten')).length === 7);
    await assert.rejects(m.einfuegen('ausfaelle', [{ von: HEUTE, bis: HEUTE, art: 'hinweis', text: 'x' }]));
  });
});
