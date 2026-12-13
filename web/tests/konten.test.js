// Tests for account handling: password generator, validation, rights, the Edge Function flow
// (supabase/functions/konten/index.ts, run under Node with a fake fetch), api.js and the demo.
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  erzeugeStartpasswort, ALPHABET, corsKopf, pruefePasswort, pruefeNeuesKonto, darfAktion, authFehlerText, behandle, anfrage, FunktionsFehler,
} from '../../supabase/functions/konten/index.ts';
import { pruefeEigenesPasswort, gruppiereStartpasswort, pruefeKontoFormular } from '../js/konten.js';
import { erzeugeApi, jwtDaten, fehlerText } from '../js/api.js';
import { erzeugeDemoApi } from '../js/demo-api.js';

const UUID = '11111111-1111-4111-8111-111111111111';
const UUID2 = '22222222-2222-4222-8222-222222222222';
const jwt = (claims) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;

describe('Startpasswort', () => {
  test('hat 12 Zeichen aus dem eindeutigen Alphabet, mit Buchstaben und Ziffern', () => {
    for (let i = 0; i < 200; i++) {
      const pw = erzeugeStartpasswort();
      assert.equal(pw.length, 12);
      assert.match(pw, /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{12}$/);
      assert.match(pw, /[A-Z]/);
      assert.match(pw, /[2-9]/);
    }
  });
  test('Alphabet enthält keine verwechselbaren Zeichen', () => {
    for (const z of 'O0Il1') assert.ok(!ALPHABET.includes(z), z);
  });
  test('Zufallswerte ab der Verwerfungsgrenze werden übersprungen (kein Modulo-Fehler)', () => {
    const grenze = 256 - (256 % ALPHABET.length);
    const quelle = [grenze, 255, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 30]; // 14 values, 2 rejected, 12 used
    const pw = erzeugeStartpasswort((n) => Uint8Array.from({ length: n }, (_, i) => quelle[i % quelle.length]));
    assert.equal(pw.length, 12);
    assert.ok(pw.startsWith(ALPHABET[0] + ALPHABET[1]));
  });
  test('zwei Aufrufe liefern verschiedene Passwörter', () => {
    assert.notEqual(erzeugeStartpasswort(), erzeugeStartpasswort());
  });
  test('Anzeige in Vierergruppen', () => {
    assert.deepEqual(gruppiereStartpasswort('ABCDEFGHJKMN'), ['ABCD', 'EFGH', 'JKMN']);
  });
});

describe('Passwort wählen', () => {
  test('mindestens 10 Zeichen und zweimal gleich', () => {
    assert.match(pruefeEigenesPasswort('kurz', 'kurz'), /mindestens 10/);
    assert.match(pruefeEigenesPasswort('langes-passwort', 'langes-passwort!'), /nicht gleich/);
    assert.equal(pruefeEigenesPasswort('zehnzeichen', 'zehnzeichen'), null);
    assert.equal(pruefeEigenesPasswort('1234567890', '1234567890'), null);
    assert.match(pruefeEigenesPasswort('123456789', '123456789'), /mindestens 10/);
  });
  test('Server prüft dieselbe Grenze (10 bis 72)', () => {
    assert.ok(pruefePasswort('123456789'));
    assert.equal(pruefePasswort('1234567890'), null);
    assert.ok(pruefePasswort('x'.repeat(73)));
    assert.ok(pruefePasswort(undefined));
  });
});

describe('Neues Konto: Eingabe', () => {
  const ok = { vorname: ' Anna ', nachname: 'Muster', email: ' Anna@Kita.DE ', rolle: 'leitung' };
  test('Server normalisiert Name und E-Mail', () => {
    assert.deepEqual(pruefeNeuesKonto(ok), { vorname: 'Anna', nachname: 'Muster', email: 'anna@kita.de', rolle: 'leitung' });
  });
  test('Fehler sind deutsch und genau', () => {
    assert.throws(() => pruefeNeuesKonto({ ...ok, vorname: '' }), /Vor- und Nachnamen/);
    assert.throws(() => pruefeNeuesKonto({ ...ok, email: 'keine-mail' }), /gültige E-Mail/);
    assert.throws(() => pruefeNeuesKonto({ ...ok, rolle: 'admin' }), /Rolle/);
  });
  test('Formular prüft dasselbe im Browser', () => {
    assert.equal(pruefeKontoFormular({ ...ok, email: 'a@b.de' }), null);
    assert.match(pruefeKontoFormular({ ...ok, email: 'x' }), /E-Mail/);
    assert.match(pruefeKontoFormular({ ...ok, rolle: '' }), /Rolle/);
    assert.match(pruefeKontoFormular({ ...ok, nachname: ' ' }), /Nachnamen/);
  });
});

describe('Rechteprüfung', () => {
  test('nur die Leitung verwaltet Konten', () => {
    for (const a of ['liste', 'anlegen', 'passwort_setzen', 'sperren', 'entsperren']) {
      assert.equal(darfAktion(a, 'leitung'), true, a);
      assert.equal(darfAktion(a, 'mitarbeitende'), false, a);
      assert.equal(darfAktion(a, 'traeger'), false, a);
      assert.equal(darfAktion(a, null), false, a);
    }
  });
  test('das eigene Passwort ändert jede Person mit Profil', () => {
    for (const r of ['leitung', 'mitarbeitende', 'traeger']) assert.equal(darfAktion('eigenes_passwort', r), true);
    assert.equal(darfAktion('eigenes_passwort', null), false);
  });
  test('inaktives Profil und unbekannte Aktion haben keine Rechte', () => {
    assert.equal(darfAktion('anlegen', 'leitung', false), false);
    assert.equal(darfAktion('loeschen', 'leitung'), false);
  });
  test('CORS: Live-Domain und localhost, sonst kein Allow-Header', () => {
    assert.equal(corsKopf('https://kitasonnenschein.carstennanninga.workers.dev')['Access-Control-Allow-Origin'], 'https://kitasonnenschein.carstennanninga.workers.dev');
    assert.equal(corsKopf('http://localhost:8080')['Access-Control-Allow-Origin'], 'http://localhost:8080');
    assert.equal(corsKopf('http://127.0.0.1')['Access-Control-Allow-Origin'], 'http://127.0.0.1');
    assert.equal(corsKopf('https://boese.example')['Access-Control-Allow-Origin'], undefined);
    assert.equal(corsKopf('http://localhost.boese.example')['Access-Control-Allow-Origin'], undefined);
    assert.equal(corsKopf(null)['Access-Control-Allow-Origin'], undefined);
  });
  test('Auth-Fehler werden verständlich übersetzt', () => {
    assert.match(authFehlerText(422, { error_code: 'email_exists', msg: 'A user with this email address has already been registered' }), /schon ein Konto/);
    assert.match(authFehlerText(422, { error_code: 'weak_password' }), /zu schwach/);
    assert.match(authFehlerText(500, { msg: 'boom' }), /später erneut/);
  });
});

// ---- Edge Function flow against a fake Supabase ------------------------------------------
function fakeSupabase({ aufrufer = UUID, profile }) {
  const st = {
    profile: profile ?? [{ id: UUID, rolle: 'leitung', aktiv: true }, { id: UUID2, rolle: 'mitarbeitende', aktiv: true }],
    users: new Map([[UUID, { id: UUID, email: 'leitung@kita.de', app_metadata: {} }], [UUID2, { id: UUID2, email: 'svenja@kita.de', app_metadata: { muss_passwort_aendern: false } }]]),
    aufrufe: [], profilFehler: false,
  };
  const json = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status });
  st.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const body = init.body ? JSON.parse(init.body) : undefined;
    st.aufrufe.push({ methode: init.method ?? 'GET', pfad: u.pathname + u.search, body, auth: init.headers.Authorization });
    if (u.pathname === '/auth/v1/user') return init.headers.Authorization === 'Bearer gueltig' ? json(200, { id: aufrufer }) : json(401, { msg: 'bad jwt' });
    if (u.pathname === '/rest/v1/mitarbeitende') {
      if (init.method === 'POST') {
        if (st.profilFehler) return json(409, { message: 'dup' });
        st.profile.push(body); return json(201, null);
      }
      const id = u.searchParams.get('id').replace('eq.', '');
      return json(200, st.profile.filter((p) => p.id === id));
    }
    if (u.pathname === '/auth/v1/admin/users' && (init.method ?? 'GET') === 'GET') return json(200, { users: [...st.users.values()] });
    if (u.pathname === '/auth/v1/admin/users' && init.method === 'POST') {
      if ([...st.users.values()].some((x) => x.email === body.email)) return json(422, { error_code: 'email_exists', msg: 'already registered' });
      const neu = { id: '33333333-3333-4333-8333-333333333333', email: body.email, app_metadata: body.app_metadata, pw: body.password };
      st.users.set(neu.id, neu); return json(200, neu);
    }
    const m = u.pathname.match(/^\/auth\/v1\/admin\/users\/(.+)$/);
    if (m) {
      const k = st.users.get(m[1]);
      if (!k) return json(404, { msg: 'not found' });
      if (init.method === 'DELETE') { st.users.delete(m[1]); return json(200, {}); }
      if (body.password) k.pw = body.password;
      if (body.app_metadata) k.app_metadata = { ...k.app_metadata, ...body.app_metadata };
      if (body.ban_duration) k.banned_until = body.ban_duration === 'none' ? null : '2999-01-01T00:00:00Z';
      return json(200, k);
    }
    return json(500, {});
  };
  return st;
}
const mitFake = async (st, f) => {
  const orig = globalThis.fetch;
  globalThis.fetch = st.fetch;
  try { return await f(); } finally { globalThis.fetch = orig; }
};
const env = { url: 'https://x.supabase.co', dienstKey: 'DIENST' };

describe('Edge Function konten', () => {
  test('anlegen: Auth-Konto mit Kennzeichen, Profil mit gleicher ID, Startpasswort nur in der Antwort', async () => {
    const st = fakeSupabase({});
    const r = await mitFake(st, () => behandle(env, 'gueltig', { aktion: 'anlegen', vorname: 'Neu', nachname: 'Person', email: 'Neu@Kita.de', rolle: 'mitarbeitende' }));
    assert.match(r.startpasswort, /^[A-Z2-9]{12}$/);
    assert.equal(r.email, 'neu@kita.de');
    const neu = st.users.get(r.id);
    assert.equal(neu.app_metadata.muss_passwort_aendern, true);
    assert.equal(neu.pw, r.startpasswort);
    assert.deepEqual(st.profile.at(-1), { id: r.id, vorname: 'Neu', nachname: 'Person', rolle: 'mitarbeitende', aktiv: true });
  });
  test('anlegen: doppelte E-Mail gibt deutsche Meldung', async () => {
    const st = fakeSupabase({});
    await assert.rejects(mitFake(st, () => behandle(env, 'gueltig', { aktion: 'anlegen', vorname: 'A', nachname: 'B', email: 'svenja@kita.de', rolle: 'leitung' })), /schon ein Konto/);
  });
  test('anlegen: scheitert das Profil, wird das Auth-Konto wieder entfernt', async () => {
    const st = fakeSupabase({});
    st.profilFehler = true;
    await assert.rejects(mitFake(st, () => behandle(env, 'gueltig', { aktion: 'anlegen', vorname: 'A', nachname: 'B', email: 'neu@kita.de', rolle: 'leitung' })), /Profil/);
    assert.equal(st.users.size, 2);
  });
  test('Mitarbeitende dürfen nichts verwalten (403), ohne Token 401, schlechtes Token 401', async () => {
    const st = fakeSupabase({ aufrufer: UUID2 });
    for (const a of ['anlegen', 'liste', 'passwort_setzen', 'sperren', 'entsperren']) {
      await assert.rejects(mitFake(st, () => behandle(env, 'gueltig', { aktion: a, id: UUID })), (e) => e instanceof FunktionsFehler && e.status === 403 && /nur die Leitung/.test(e.message));
    }
    await assert.rejects(mitFake(st, () => behandle(env, null, { aktion: 'liste' })), (e) => e.status === 401);
    await assert.rejects(mitFake(st, () => behandle(env, 'ungueltig', { aktion: 'liste' })), (e) => e.status === 401);
    assert.ok(!st.aufrufe.some((a) => a.pfad.startsWith('/auth/v1/admin') && a.methode !== 'GET'));
  });
  test('passwort_setzen: neues Startpasswort und Kennzeichen gesetzt', async () => {
    const st = fakeSupabase({});
    const r = await mitFake(st, () => behandle(env, 'gueltig', { aktion: 'passwort_setzen', id: UUID2 }));
    assert.equal(st.users.get(UUID2).pw, r.startpasswort);
    assert.equal(st.users.get(UUID2).app_metadata.muss_passwort_aendern, true);
  });
  test('passwort_setzen: unbekannte Person und ungültige ID', async () => {
    const st = fakeSupabase({});
    await assert.rejects(mitFake(st, () => behandle(env, 'gueltig', { aktion: 'passwort_setzen', id: '44444444-4444-4444-8444-444444444444' })), /gibt es nicht/);
    await assert.rejects(mitFake(st, () => behandle(env, 'gueltig', { aktion: 'passwort_setzen', id: 'x' })), /keine Person/);
  });
  test('sperren und entsperren; das eigene Konto sperrt man nicht', async () => {
    const st = fakeSupabase({});
    await mitFake(st, () => behandle(env, 'gueltig', { aktion: 'sperren', id: UUID2 }));
    assert.ok(st.users.get(UUID2).banned_until);
    const l = await mitFake(st, () => behandle(env, 'gueltig', { aktion: 'liste' }));
    assert.equal(l.konten.find((k) => k.id === UUID2).gesperrt, true);
    await mitFake(st, () => behandle(env, 'gueltig', { aktion: 'entsperren', id: UUID2 }));
    assert.ok(!st.users.get(UUID2).banned_until);
    await assert.rejects(mitFake(st, () => behandle(env, 'gueltig', { aktion: 'sperren', id: UUID })), /eigene Konto/);
  });
  test('eigenes_passwort: setzt Passwort und löscht das Kennzeichen, nur für sich selbst', async () => {
    const st = fakeSupabase({ aufrufer: UUID2 });
    st.users.get(UUID2).app_metadata.muss_passwort_aendern = true;
    await assert.rejects(mitFake(st, () => behandle(env, 'gueltig', { aktion: 'eigenes_passwort', passwort: 'kurz' })), /mindestens 10/);
    assert.equal(st.users.get(UUID2).app_metadata.muss_passwort_aendern, true);
    // an attacker-chosen id in the body is ignored: the token decides whose password changes
    await mitFake(st, () => behandle(env, 'gueltig', { aktion: 'eigenes_passwort', passwort: 'mein-neues-passwort', id: UUID }));
    assert.equal(st.users.get(UUID2).pw, 'mein-neues-passwort');
    assert.equal(st.users.get(UUID2).app_metadata.muss_passwort_aendern, false);
    assert.equal(st.users.get(UUID).pw, undefined);
  });
  test('HTTP: OPTIONS, falsche Methode, JSON-Fehler und CORS-Kopf', async () => {
    const st = fakeSupabase({});
    const mit = (init) => mitFake(st, () => anfrage(new Request('https://f.example/konten', init), env));
    const pre = await mit({ method: 'OPTIONS', headers: { origin: 'http://localhost:3000' } });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), 'http://localhost:3000');
    assert.equal((await mit({ method: 'GET' })).status, 405);
    const r = await mit({ method: 'POST', headers: { origin: 'https://boese.example', authorization: 'Bearer gueltig' }, body: JSON.stringify({ aktion: 'liste' }) });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'), null);
    const ohne = await mit({ method: 'POST', body: '{}' });
    assert.equal(ohne.status, 401);
    assert.match((await ohne.json()).fehler, /neu anmelden/);
  });
});

// ---- browser side ---------------------------------------------------------------------------
describe('api.js: Kennzeichen, Funktion, Passwort ändern', () => {
  test('jwtDaten liest die Daten, kaputte Tokens ergeben leeres Objekt', () => {
    assert.equal(jwtDaten(jwt({ email: 'a@b.de' })).email, 'a@b.de');
    assert.deepEqual(jwtDaten('kaputt'), {});
  });
  test('Funktionsfehler wird unverändert (deutsch) angezeigt', () => {
    assert.equal(fehlerText(403, { fehler: 'Das darf nur die Leitung.' }), 'Das darf nur die Leitung.');
  });
  test('sitzung() meldet das Kennzeichen; passwortAendern ruft die Function und meldet neu an', async () => {
    const aufrufe = [];
    const spei = new Map();
    const speicher = { getItem: (k) => spei.get(k) ?? null, setItem: (k, v) => spei.set(k, v), removeItem: (k) => spei.delete(k) };
    let neuesPasswort = null;
    const fetchFn = async (url, init) => {
      const u = new URL(url); const body = init.body ? JSON.parse(init.body) : null;
      aufrufe.push({ pfad: u.pathname + u.search, body, auth: init.headers.Authorization });
      if (u.pathname === '/auth/v1/token' && body.password === 'startPW') return new Response(JSON.stringify({ access_token: jwt({ email: 'p@kita.de', app_metadata: { muss_passwort_aendern: true } }), refresh_token: 'r', expires_in: 3600, user: { id: UUID2 } }));
      if (u.pathname === '/auth/v1/token' && body.password === neuesPasswort) return new Response(JSON.stringify({ access_token: jwt({ email: 'p@kita.de', app_metadata: { muss_passwort_aendern: false } }), refresh_token: 'r2', expires_in: 3600, user: { id: UUID2 } }));
      if (u.pathname === '/functions/v1/konten') { neuesPasswort = body.passwort; return new Response('{"ok":true}'); }
      return new Response('{}', { status: 500 });
    };
    const api = erzeugeApi({ url: 'https://x.supabase.co', anonKey: 'pub', speicher, fetchFn });
    await api.anmelden('p@kita.de', 'startPW');
    assert.equal(api.sitzung().mussPasswortAendern, true);
    await api.passwortAendern('mein-eigenes-passwort');
    const fn = aufrufe.find((a) => a.pfad === '/functions/v1/konten');
    assert.deepEqual(fn.body, { aktion: 'eigenes_passwort', passwort: 'mein-eigenes-passwort' });
    assert.match(fn.auth, /^Bearer x\./);
    assert.equal(api.sitzung().mussPasswortAendern, false);
  });
});

describe('Demo-Modus', () => {
  test('Leitung legt an, setzt Startpasswort, sperrt; eigenes Konto nicht', async () => {
    const api = erzeugeDemoApi('leitung', '2026-12-10');
    const r = await api.funktion('konten', { aktion: 'anlegen', vorname: 'Neu', nachname: 'Person', email: 'neu@demo.example', rolle: 'mitarbeitende' });
    assert.match(r.startpasswort, /^[A-Z2-9]{12}$/);
    assert.ok((await api.liste('mitarbeitende')).some((p) => p.id === r.id));
    await assert.rejects(api.funktion('konten', { aktion: 'anlegen', vorname: 'X', nachname: 'Y', email: 'neu@demo.example', rolle: 'leitung' }), /schon ein Konto/);
    assert.match((await api.funktion('konten', { aktion: 'passwort_setzen', id: r.id })).startpasswort, /^[A-Z2-9]{12}$/);
    await api.funktion('konten', { aktion: 'sperren', id: 'u-tom' });
    assert.equal((await api.funktion('konten', { aktion: 'liste' })).konten.find((k) => k.id === 'u-tom').gesperrt, true);
    await assert.rejects(api.funktion('konten', { aktion: 'sperren', id: 'u-leitung' }), /eigene Konto/);
  });
  test('Mitarbeitende dürfen die Funktion nicht benutzen; Pflichtwechsel lässt sich zeigen', async () => {
    const api = erzeugeDemoApi('mitarbeitende', '2026-12-10', { muss: true });
    await assert.rejects(api.funktion('konten', { aktion: 'liste' }), /nur die Leitung/);
    assert.equal(api.sitzung().mussPasswortAendern, true);
    await assert.rejects(api.passwortAendern('kurz'), /mindestens 10/);
    await api.passwortAendern('langes-passwort');
    assert.equal(api.sitzung().mussPasswortAendern, false);
  });
});

describe('Auth-Fehler auf Deutsch', () => {
  test('gesperrtes Konto', () => {
    assert.equal(fehlerText(400, { error_code: 'user_banned', msg: 'User is banned' }), 'Dieses Konto ist gesperrt. Bitte wende dich an die Leitung.');
    assert.match(fehlerText(400, { msg: 'User is banned' }), /gesperrt/);
  });
  test('weitere Codes', () => {
    assert.match(fehlerText(400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' }), /nicht bestätigt/);
    assert.match(fehlerText(429, { error_code: 'over_request_rate_limit', msg: 'Request rate limit reached' }), /Zu viele Versuche/);
    assert.match(fehlerText(422, { error_code: 'weak_password', msg: 'Password should be at least 6 characters.' }), /zu schwach/);
    assert.match(fehlerText(422, { error_code: 'same_password' }), /unterscheiden/);
    assert.match(fehlerText(400, { error_code: 'refresh_token_not_found' }), /abgelaufen/);
    assert.equal(fehlerText(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }), 'E-Mail oder Passwort stimmt nicht.');
  });
});
