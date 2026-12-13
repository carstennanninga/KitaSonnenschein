// Puts the invented demo data for the product video into the Supabase project.
//
//   node --env-file=<path to .env> scripts/demo-daten-anlegen.mjs              dry run (default, writes nothing)
//   node --env-file=<path to .env> scripts/demo-daten-anlegen.mjs --ausfuehren  writes
//
// Environment: SUPABASE_URL (falls back to web/js/config.js), SUPABASE_SERVICE_ROLE_KEY,
// TEST_LEITUNG|TEST_MITARBEITENDE|TRAEGER _EMAIL and _PASSWORT (the three existing test accounts).
//
// How it works and why:
// - The service_role key is only used for the Auth admin API (find / create the two accounts
//   without login, set a random password for them). service_role has no table grants beyond
//   mitarbeitende (migration 20261210120000), so all table access runs under normal logins and RLS:
//   Leitung writes profiles, contracts, rosters, the notice limit; everybody writes their own
//   time entries and absences (RLS allows only the owner to write entries).
// - The demo persons' data is REPLACED completely: everything of these persons that is not part of
//   the demo data is deleted (entries and absences of any date, other contracts, other roster
//   rows). The dry run lists every deletion. Change history keeps the old states (triggers).
// - Idempotent: a second run finds nothing to do. Nothing is printed that could be a key,
//   password or e-mail address.
import { randomBytes } from 'node:crypto';
import { erzeugeApi } from '../web/js/api.js';
import { SUPABASE_URL as CONFIG_URL, SUPABASE_ANON_KEY } from '../web/js/config.js';
import { PERSONEN, HINWEISGRENZE_MIN, WOCHE_VON, WOCHE_BIS, STICHTAG, gegenprobe, ERWARTET, LENA_VORHER, OEFFNUNGSZEITEN, AUSFAELLE } from './demo-daten.mjs';

const ausfuehren = process.argv.includes('--ausfuehren');
const url = process.env.SUPABASE_URL ?? CONFIG_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!serviceKey) {
  console.error('Fehlt: SUPABASE_SERVICE_ROLE_KEY (Start mit --env-file=<Pfad zur .env>).');
  process.exit(1);
}

const hm = (t) => String(t).slice(0, 5);
const nameVon = (p) => `${p.vorname} ${p.nachname}`;
const speicherNeu = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const apiNeu = () => erzeugeApi({ url, anonKey: SUPABASE_ANON_KEY, speicher: speicherNeu() });

// --- Auth admin (service_role): only to find/create the two login-free accounts ----------------
const adminKopf = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
async function adminNutzer() {
  const r = await fetch(`${url}/auth/v1/admin/users?page=1&per_page=1000`, { headers: adminKopf });
  if (!r.ok) throw new Error(`Auth-Admin nicht erreichbar (${r.status}). Stimmt der service_role-Key?`);
  return (await r.json()).users ?? [];
}
const zufallPasswort = () => randomBytes(24).toString('base64url'); // never printed

// --- Resolve people -> ids ------------------------------------------------------------------
const nutzer = await adminNutzer();
const idVonEmail = (email) => nutzer.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id ?? null;
for (const p of PERSONEN) {
  if (p.konto) {
    p.loginEmail = process.env[`${p.konto}_EMAIL`];
    p.loginPasswort = process.env[`${p.konto}_PASSWORT`];
    if (!p.loginEmail) { console.error(`Fehlt: ${p.konto}_EMAIL in der Umgebung.`); process.exit(1); }
    if (p.schluessel !== 'frieda' && !p.loginPasswort) { console.error(`Fehlt: ${p.konto}_PASSWORT in der Umgebung.`); process.exit(1); }
    p.id = idVonEmail(p.loginEmail);
    if (!p.id) { console.error(`${nameVon(p)}: Testkonto nicht gefunden (zuerst scripts/testnutzer-anlegen.mjs).`); process.exit(1); }
  } else {
    p.loginEmail = p.email;
    p.id = idVonEmail(p.email); // null = account would be created
  }
}

// --- Read current state as Leitung (can read everything) --------------------------------------
const leitungP = PERSONEN.find((p) => p.rolle === 'leitung');
const leitung = apiNeu();
await leitung.anmelden(leitungP.loginEmail, leitungP.loginPasswort);
const alle = {
  profile: await leitung.liste('mitarbeitende'),
  vertraege: await leitung.liste('arbeitsvertrag'),
  dienstplan: await leitung.liste('dienstplan'),
  eintraege: await leitung.liste('zeiteintraege'),
  abwesenheiten: await leitung.liste('abwesenheiten'),
  feiertage: await leitung.liste('feiertage'),
  einstellungen: await leitung.liste('einstellungen').catch(() => []),
  oeffnungszeiten: await leitung.liste('oeffnungszeiten').catch(() => null), // null = table missing (migration not applied)
  ausfaelle: await leitung.liste('ausfaelle').catch(() => null),
};

// --- Plan: list of actions {gruppe, text, loeschen, run(apis)} ------------------------------
const aktionen = [];
const add = (p, art, text, run, loeschen = false) => aktionen.push({ p, art, text, run, loeschen });
const warnungen = [];

for (const p of PERSONEN) {
  const profil = p.id ? alle.profile.find((x) => x.id === p.id) : null;
  const sollProfil = { vorname: p.vorname, nachname: p.nachname, rolle: p.rolle, aktiv: true, startdatum: p.startdatum, startsaldo_min: p.startsaldoMin };
  if (!profil) {
    add(p, 'profil', `Profil anlegen (${p.rolle}, Start ${p.startdatum}, Startsaldo ${p.startsaldoMin} min)`, async (c) => leitung.einfuegen('mitarbeitende', [{ id: c.id, ...sollProfil }]));
  } else {
    const diff = Object.keys(sollProfil).filter((k) => String(profil[k]) !== String(sollProfil[k]));
    if (diff.length) add(p, 'profil', `Profil ändern: ${diff.map((k) => `${k} ${profil[k]} → ${sollProfil[k]}`).join(', ')}`, async (c) => leitung.aendern('mitarbeitende', c.id, sollProfil));
  }
  if (p.id) {
    // contracts: exactly one row, valid from the start date
    const meine = alle.vertraege.filter((v) => v.mitarbeiter_id === p.id);
    if (p.grundMin != null) {
      const soll = { grundzeit_min: p.grundMin, vz_min: p.vzMin, urlaubstage_jahr: p.urlaub };
      const gleich = meine.find((v) => v.gueltig_ab === p.startdatum && v.grundzeit_min === p.grundMin && v.vz_min === p.vzMin && Number(v.urlaubstage_jahr) === p.urlaub);
      if (!gleich) add(p, 'vertrag', `Vertrag setzen ab ${p.startdatum}: Grundzeit ${p.grundMin / 60} h + VZ ${p.vzMin / 60} h, Urlaub ${p.urlaub}`, async (c) => leitung.upsert('arbeitsvertrag', [{ mitarbeiter_id: c.id, gueltig_ab: p.startdatum, ...soll }], 'mitarbeiter_id,gueltig_ab'));
    }
    for (const v of meine.filter((v) => p.grundMin == null || v.gueltig_ab !== p.startdatum)) {
      add(p, 'vertrag', `Vertrag löschen: gültig ab ${v.gueltig_ab}, ${v.grundzeit_min / 60} h + ${v.vz_min / 60} h`, async () => leitung.loeschen('arbeitsvertrag', v.id), true);
    }
    // roster: rows of the start date by key, everything else out
    const plan = alle.dienstplan.filter((d) => d.mitarbeiter_id === p.id);
    const key = (d) => `${d.wochentag}|${hm(d.beginn)}|${hm(d.ende)}`;
    const sollKeys = new Set(p.dienstplan.map(key));
    const vorhanden = new Set();
    for (const d of plan) {
      if (d.gueltig_ab === p.startdatum && sollKeys.has(key(d)) && !vorhanden.has(key(d))) vorhanden.add(key(d));
      else add(p, 'dienstplan', `Dienstplan-Zeile löschen: Wochentag ${d.wochentag} ${hm(d.beginn)}–${hm(d.ende)} (gültig ab ${d.gueltig_ab})`, async () => leitung.loeschen('dienstplan', d.id), true);
    }
    for (const d of p.dienstplan.filter((d) => !vorhanden.has(key(d)))) {
      add(p, 'dienstplan', `Dienstplan-Zeile anlegen: Wochentag ${d.wochentag} ${d.beginn}–${d.ende} (ab ${p.startdatum})`, async (c) => leitung.einfuegen('dienstplan', [{ mitarbeiter_id: c.id, gueltig_ab: p.startdatum, ...d }]));
    }
  } else {
    add(p, 'vertrag', 'Konto ohne Login anlegen (Zufallspasswort, wird nirgends ausgegeben)', async () => {}); // done in execute step 1
    if (p.grundMin != null) add(p, 'vertrag', `Vertrag setzen ab ${p.startdatum}: Grundzeit ${p.grundMin / 60} h + VZ ${p.vzMin / 60} h, Urlaub ${p.urlaub}`, async (c) => leitung.upsert('arbeitsvertrag', [{ mitarbeiter_id: c.id, gueltig_ab: p.startdatum, grundzeit_min: p.grundMin, vz_min: p.vzMin, urlaubstage_jahr: p.urlaub }], 'mitarbeiter_id,gueltig_ab'));
    for (const d of p.dienstplan) add(p, 'dienstplan', `Dienstplan-Zeile anlegen: Wochentag ${d.wochentag} ${d.beginn}–${d.ende} (ab ${p.startdatum})`, async (c) => leitung.einfuegen('dienstplan', [{ mitarbeiter_id: c.id, gueltig_ab: p.startdatum, ...d }]));
  }
  // entries and absences: replaced completely (any date)
  const ek = (e) => `${e.datum}|${hm(e.beginn)}|${hm(e.ende)}|${e.art}|${e.notiz ?? ''}`;
  const eigeneE = p.id ? alle.eintraege.filter((e) => e.mitarbeiter_id === p.id) : [];
  const sollE = new Map(p.eintraege.map((e) => [ek(e), e]));
  for (const e of eigeneE) {
    if (sollE.has(ek(e))) sollE.delete(ek(e));
    else add(p, 'eintrag', `Zeiteintrag löschen: ${e.datum} ${hm(e.beginn)}–${hm(e.ende)} (${e.art})`, async (c) => c.eigen.loeschen('zeiteintraege', e.id), true);
  }
  for (const e of sollE.values()) add(p, 'eintrag', `Zeiteintrag anlegen: ${e.datum} ${e.beginn}–${e.ende} (${e.art})`, async (c) => c.eigen.einfuegen('zeiteintraege', [{ mitarbeiter_id: c.id, ...e }]));
  const ak = (a) => `${a.von}|${a.bis}|${a.art}`;
  const eigeneA = p.id ? alle.abwesenheiten.filter((a) => a.mitarbeiter_id === p.id) : [];
  const sollA = new Map(p.abwesenheiten.map((a) => [ak(a), a]));
  for (const a of eigeneA) {
    if (sollA.has(ak(a))) sollA.delete(ak(a));
    else add(p, 'abwesenheit', `Abwesenheit löschen: ${a.von}${a.bis !== a.von ? `–${a.bis}` : ''} (${a.art})`, async (c) => c.eigen.loeschen('abwesenheiten', a.id), true);
  }
  for (const a of sollA.values()) add(p, 'abwesenheit', `Abwesenheit anlegen: ${a.von}${a.bis !== a.von ? `–${a.bis}` : ''} (${a.art})`, async (c) => c.eigen.einfuegen('abwesenheiten', [{ mitarbeiter_id: c.id, ...a }]));
}
// notice limit
const grenze = alle.einstellungen[0]?.hinweisgrenze_min;
if (grenze !== HINWEISGRENZE_MIN) add(null, 'einstellung', `Hinweisgrenze setzen: ${grenze ?? '(Tabelle fehlt?)'} → ${HINWEISGRENZE_MIN} min`, async () => leitung.aendern('einstellungen', 'true', { hinweisgrenze_min: HINWEISGRENZE_MIN }));
// public widget content: opening hours are set per weekday, closures from the demo list are added,
// other closures are left alone (the dry run only warns about them)
if (alle.oeffnungszeiten === null || alle.ausfaelle === null) {
  warnungen.push('Tabellen oeffnungszeiten/ausfaelle nicht lesbar (Migration 20261210173000 eingespielt?). Das Widget wird nicht befüllt.');
} else {
  const oz = (z) => `${z.geschlossen ? 'zu' : `${hm(z.von)}–${hm(z.bis)}`}`;
  const WT = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const abweichend = OEFFNUNGSZEITEN.filter((s) => { const i = alle.oeffnungszeiten.find((z) => z.wochentag === s.wochentag); return !i || oz(i) !== oz(s); });
  if (abweichend.length) add(null, 'widget', `Öffnungszeiten setzen: ${abweichend.map((s) => `${WT[s.wochentag]} ${oz(s)}`).join(', ')}`, async () => leitung.upsert('oeffnungszeiten', abweichend, 'wochentag'));
  for (const s of AUSFAELLE) {
    if (!alle.ausfaelle.some((x) => x.von === s.von && x.bis === s.bis && x.art === s.art && x.text === s.text)) add(null, 'widget', `Ausfall anlegen: ${s.von}${s.bis !== s.von ? `–${s.bis}` : ''} (${s.art}) „${s.text}“`, async () => leitung.einfuegen('ausfaelle', [s]));
  }
  const fremdeAusfaelle = alle.ausfaelle.filter((x) => !AUSFAELLE.some((s) => x.von === s.von && x.bis === s.bis && x.art === s.art && x.text === s.text));
  if (fremdeAusfaelle.length) warnungen.push(`${fremdeAusfaelle.length} weitere(r) Ausfall/Ausfälle im Widget vorhanden, werden nicht angefasst.`);
}
// notes: not touched, but relevant for the numbers
const fremdProfile = alle.profile.filter((x) => !PERSONEN.some((p) => p.id === x.id));
if (fremdProfile.length) warnungen.push(`${fremdProfile.length} weitere Profile in der Datenbank werden nicht angefasst (erscheinen in der Leitungsliste).`);
const fe = alle.feiertage.filter((f) => f.datum >= WOCHE_VON && f.datum <= WOCHE_BIS);
if (fe.length) warnungen.push(`${fe.length} Feiertag(e) in der Demo-Woche eingetragen. Das verschiebt die Zahlen. Das Skript löscht keine Feiertage.`);
else if (alle.feiertage.length) warnungen.push(`${alle.feiertage.length} Feiertag(e) außerhalb der Demo-Woche vorhanden (stören die Zahlen nicht).`);

// --- Report --------------------------------------------------------------------------------
console.log(`${ausfuehren ? 'AUSFÜHREN' : 'TROCKENLAUF (schreibt nichts)'} · Demo-Woche ${WOCHE_VON} bis ${WOCHE_BIS}, Stichtag ${STICHTAG}`);
for (const p of PERSONEN) {
  const mine = aktionen.filter((a) => a.p === p);
  console.log(`\n${nameVon(p)} (${p.rolle})${p.konto ? ' · vorhandenes Testkonto' : ' · Konto ohne Login'}: ${mine.length ? `${mine.length} Änderung(en)` : 'nichts zu tun'}`);
  for (const a of mine) console.log(`  ${a.loeschen ? '−' : '+'} ${a.text}`);
}
for (const a of aktionen.filter((a) => !a.p)) console.log(`\n${a.text}`);
for (const w of warnungen) console.log(`\nHinweis: ${w}`);
console.log(`\nGesamt: ${aktionen.filter((a) => !a.loeschen).length} anlegen/ändern, ${aktionen.filter((a) => a.loeschen).length} löschen.`);

// --- Execute ---------------------------------------------------------------------------------
if (!ausfuehren) {
  console.log('\nZum Schreiben dasselbe Kommando mit --ausfuehren starten.');
} else if (aktionen.length === 0) {
  console.log('\nNichts zu tun, der Stand stimmt schon.');
} else {
  // 1. accounts without login: create, then set a fresh random password for this run
  const sitzungen = new Map();
  for (const p of PERSONEN.filter((p) => !p.konto)) {
    if (!p.id) {
      const r = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers: adminKopf, body: JSON.stringify({ email: p.email, password: zufallPasswort(), email_confirm: true }) });
      if (!r.ok) throw new Error(`${nameVon(p)}: Konto anlegen fehlgeschlagen (${r.status}).`);
      p.id = (await r.json()).id;
    }
  }
  // 2. run actions in groups; entries/absences need the owner's login (RLS)
  const eigenApi = async (p) => {
    if (p.rolle === 'leitung') return leitung;
    if (sitzungen.has(p.id)) return sitzungen.get(p.id);
    const api = apiNeu();
    let pw = p.loginPasswort;
    if (!p.konto) {
      pw = zufallPasswort();
      const r = await fetch(`${url}/auth/v1/admin/users/${p.id}`, { method: 'PUT', headers: adminKopf, body: JSON.stringify({ password: pw }) });
      if (!r.ok) throw new Error(`${nameVon(p)}: Passwort setzen fehlgeschlagen (${r.status}).`);
    }
    await api.anmelden(p.loginEmail, pw);
    sitzungen.set(p.id, api);
    return api;
  };
  const reihenfolge = ['profil', 'vertrag', 'dienstplan', 'einstellung', 'widget', 'eintrag', 'abwesenheit'];
  let nr = 0;
  for (const art of reihenfolge) {
    for (const a of aktionen.filter((x) => x.art === art)) {
      const ctx = a.p ? { id: a.p.id, eigen: art === 'eintrag' || art === 'abwesenheit' ? await eigenApi(a.p) : null } : {};
      await a.run(ctx);
      nr += 1;
    }
  }
  console.log(`\n${nr} Aktion(en) ausgeführt.`);
  // 3. verify what is in the database now with the core (Svenja: without the two live days)
  const neu = {
    profile: await leitung.liste('mitarbeitende'), vertraege: await leitung.liste('arbeitsvertrag'), dienstplan: await leitung.liste('dienstplan'),
    eintraege: await leitung.liste('zeiteintraege'), abwesenheiten: await leitung.liste('abwesenheiten'),
  };
  const { wochenSaldo, uebertrag, resturlaub, hinweisPlus, formatDauer, formatSaldo } = await import('../web/js/rechenkern.js');
  console.log('\nNachprüfung aus der Datenbank (Rechenkern, Stichtag ' + STICHTAG + '):');
  for (const p of PERSONEN.filter((p) => p.grundMin != null)) {
    const f = (t) => t.filter((r) => r.mitarbeiter_id === p.id);
    const daten = { vertraege: f(neu.vertraege), dienstplan: f(neu.dienstplan), zeiteintraege: f(neu.eintraege), abwesenheiten: f(neu.abwesenheiten), feiertage: alle.feiertage };
    const pr = neu.profile.find((x) => x.id === p.id);
    const w = wochenSaldo(STICHTAG, daten, { ab: pr.startdatum, bis: STICHTAG });
    const u = uebertrag(STICHTAG, { startsaldoMin: pr.startsaldo_min, startdatum: pr.startdatum }, daten);
    console.log(`  ${nameVon(p)}: Woche Soll ${formatDauer(w.sollTick)} / Ist ${formatDauer(w.istTick)} / ${formatSaldo(w.saldoTick)}, Übertrag ${formatSaldo(u)}, Resturlaub ${resturlaub(2026, Number(p.urlaub), daten).resturlaubTage}${hinweisPlus(u, HINWEISGRENZE_MIN) ? ', Hinweis' : ''}${p.live ? `  (${p.live.eintraege ? 'Fr/Sa noch leer, Live-Tage fehlen' : 'Krankbuchung fehlt noch, Live-Aufnahme'})` : ''}`);
  }
}

// --- Expected values from the script (always printed, local) -----------------------------------
console.log('\nGegenprobe laut Drehbuch 6.1 (Endstand inkl. Svenjas Live-Tage):');
for (const p of PERSONEN.filter((p) => ERWARTET[p.schluessel])) {
  const g = gegenprobe(p, true);
  const e = ERWARTET[p.schluessel];
  const ok = Object.entries(e).every(([k, v]) => g[k] === v);
  console.log(`  ${nameVon(p)}: Woche ${g.soll} / ${g.ist} / ${g.saldo}, Übertrag ${g.uebertrag}, Resturlaub ${g.resturlaub}${g.hinweis ? ', Hinweis' : ''} → ${ok ? 'stimmt' : 'ABWEICHUNG'}`);
}
console.log(`  Lena Ott vor der Krankbuchung (Szene 10): Übertrag ${gegenprobe(PERSONEN.find((p) => p.schluessel === 'lena'), false).uebertrag} (erwartet ${LENA_VORHER.uebertrag}), ${LENA_VORHER.offeneTage} Tage offen.`);
console.log(`  Widget: Öffnungszeiten Mo–Fr 07:00–16:30, Ausfall ${AUSFAELLE.map((s) => s.von).join(', ')}.`);
