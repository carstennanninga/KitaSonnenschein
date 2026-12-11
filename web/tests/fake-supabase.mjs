// In-memory fake of Supabase Auth admin + PostgREST (with RLS rules of the migrations) for testing scripts/demo-daten-anlegen.mjs without a network.
import { randomUUID } from 'node:crypto';
const db = { mitarbeitende: [], arbeitsvertrag: [], dienstplan: [], zeiteintraege: [], abwesenheiten: [], feiertage: [], oeffnungszeiten: [], ausfaelle: [], einstellungen: [{ id: true, hinweisgrenze_min: 1800 }] };
const users = [];
const mk = (email, rolle, vorname) => { const id = randomUUID(); users.push({ id, email, pw: 'pw-' + rolle }); db.mitarbeitende.push({ id, vorname, nachname: 'Test', rolle, aktiv: true, startdatum: '2026-11-30', startsaldo_min: 0 }); return id; };
const L = mk('l@x.test', 'leitung', 'Test'), M = mk('m@x.test', 'mitarbeitende', 'Test'); mk('t@x.test', 'traeger', 'Test');
db.arbeitsvertrag.push({ id: randomUUID(), mitarbeiter_id: M, gueltig_ab: '2026-11-30', grundzeit_min: 1200, vz_min: 60, urlaubstage_jahr: '24.0' });
for (let w = 1; w <= 4; w++) db.dienstplan.push({ id: randomUUID(), mitarbeiter_id: M, gueltig_ab: '2026-11-30', wochentag: w, beginn: '08:00:00', ende: '12:00:00' });
db.zeiteintraege.push({ id: randomUUID(), mitarbeiter_id: M, datum: '2026-11-30', beginn: '08:00:00', ende: '12:00:00', art: 'kernzeit' }, { id: randomUUID(), mitarbeiter_id: M, datum: '2026-12-07', beginn: '08:00:00', ende: '15:00:00', art: 'kernzeit' });
db.abwesenheiten.push({ id: randomUUID(), mitarbeiter_id: M, von: '2026-12-08', bis: '2026-12-08', art: 'urlaub' });
const tokens = new Map();
const json = (s, b) => ({ ok: s < 400, status: s, text: async () => (b === undefined ? '' : JSON.stringify(b)), json: async () => b });
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(u); const p = url.pathname; const body = o.body ? JSON.parse(o.body) : undefined;
  if (p === '/auth/v1/admin/users' && o.method === 'GET' || (p === '/auth/v1/admin/users' && !o.method)) return json(200, { users: users.map(({ id, email }) => ({ id, email })) });
  if (p === '/auth/v1/admin/users' && o.method === 'POST') { const id = randomUUID(); users.push({ id, email: body.email, pw: body.password }); return json(200, { id }); }
  if (p.startsWith('/auth/v1/admin/users/') && o.method === 'PUT') { users.find((x) => x.id === p.split('/').pop()).pw = body.password; return json(200, {}); }
  if (p === '/auth/v1/token') { const us = users.find((x) => x.email === body.email && x.pw === body.password); if (!us) return json(400, { error_description: 'Invalid login credentials' }); const t = randomUUID(); tokens.set(t, us.id); return json(200, { access_token: t, refresh_token: 'r', expires_in: 3600, user: { id: us.id } }); }
  const uid = tokens.get((o.headers.Authorization ?? '').replace('Bearer ', ''));
  const t = p.replace('/rest/v1/', ''); const tab = db[t];
  const rolle = db.mitarbeitende.find((x) => x.id === uid)?.rolle;
  const f = [...url.searchParams].filter(([k]) => !['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)).map(([k, v]) => [k, v.replace(/^eq\./, '')]);
  const match = (r) => f.every(([k, v]) => String(r[k]) === v);
  const darfSchreiben = (r) => rolle === 'leitung' && ['mitarbeitende', 'arbeitsvertrag', 'dienstplan', 'einstellungen', 'oeffnungszeiten', 'ausfaelle'].includes(t) || (['zeiteintraege', 'abwesenheiten'].includes(t) && r.mitarbeiter_id === uid);
  if (!uid) return json(401, { message: 'JWT' });
  if (o.method === 'GET' || !o.method) return json(200, tab.filter(match).slice(Number(url.searchParams.get('offset')), Number(url.searchParams.get('offset')) + 1000));
  if (o.method === 'POST') {
    const out = [];
    for (const r of body) {
      if (!darfSchreiben(r)) return json(403, { message: 'rls' });
      const oc = url.searchParams.get('on_conflict')?.split(',');
      const ex = oc && tab.find((x) => oc.every((k) => x[k] === r[k]));
      if (ex) { Object.assign(ex, r); out.push(ex); } else { const n = { id: randomUUID(), ...r }; tab.push(n); out.push(n); }
    }
    return json(201, out);
  }
  if (o.method === 'PATCH') { const rs = tab.filter(match).filter(darfSchreiben); rs.forEach((r) => Object.assign(r, body)); return json(200, rs); }
  if (o.method === 'DELETE') { for (const r of tab.filter(match).filter(darfSchreiben)) tab.splice(tab.indexOf(r), 1); return json(204); }
};
