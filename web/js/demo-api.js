// In-memory stand-in for api.js with INVENTED data, only for trying out the screens locally
// (index.html?demo=leitung|mitarbeitende|traeger on localhost). No network, no login.
// It mimics the few RLS rules that matter for the screens (own rows, read-only Traeger).
import { addTage, heuteIso } from './logik.js';

// Invented start password for the demo (the real one is made by the Edge Function).
const demoPasswort = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');

const ID = { leitung: 'u-leitung', mitarbeitende: 'u-svenja', traeger: 'u-traeger' };

export function erzeugeDemoApi(rolle = 'mitarbeitende', heute = heuteIso(), { muss = false } = {}) {
  const montag = addTage(heute, -((new Date(`${heute}T00:00:00Z`).getUTCDay() + 6) % 7));
  const start = addTage(montag, -28);
  const p = (id, vorname, nachname, r, saldo = 0) => ({ id, vorname, nachname, rolle: r, aktiv: true, startdatum: start, startsaldo_min: saldo });
  const db = {
    mitarbeitende: [
      p('u-leitung', 'Hanna', 'Berger', 'leitung', 90), p('u-svenja', 'Svenja', 'Roth', 'mitarbeitende', 0),
      p('u-tom', 'Tom', 'Lindner', 'mitarbeitende', 5400), p('u-mira', 'Mira', 'Aydin', 'mitarbeitende', -70), p('u-traeger', 'Test', 'Träger', 'traeger'),
    ],
    arbeitsvertrag: [
      { id: 'v1', mitarbeiter_id: 'u-leitung', gueltig_ab: start, grundzeit_min: 1500, vz_min: 120, urlaubstage_jahr: 30 },
      { id: 'v2', mitarbeiter_id: 'u-svenja', gueltig_ab: start, grundzeit_min: 1260, vz_min: 120, urlaubstage_jahr: 24 },
      { id: 'v3', mitarbeiter_id: 'u-tom', gueltig_ab: start, grundzeit_min: 1800, vz_min: 240, urlaubstage_jahr: 30 },
      { id: 'v4', mitarbeiter_id: 'u-mira', gueltig_ab: start, grundzeit_min: 1260, vz_min: 150, urlaubstage_jahr: 30 },
    ],
    dienstplan: [], zeiteintraege: [], abwesenheiten: [], feiertage: [{ datum: addTage(montag, -9), bezeichnung: 'Beispiel-Feiertag' }],
    aenderungshistorie: [
      { id: 1, tabelle: 'arbeitsvertrag', datensatz_id: 'v2', mitarbeiter_id: 'u-svenja', aktion: 'INSERT', alt: null, neu: { gueltig_ab: start, grundzeit_min: 1260, vz_min: 120, urlaubstage_jahr: 24 }, geaendert_von: 'u-leitung', geaendert_am: `${start}T08:00:00Z` },
    ],
    einstellungen: [{ id: true, hinweisgrenze_min: 2400 }],
    oeffnungszeiten: [1, 2, 3, 4, 5].map((w) => ({ wochentag: w, geschlossen: false, von: '07:30:00', bis: '16:30:00' })).concat([6, 7].map((w) => ({ wochentag: w, geschlossen: true, von: null, bis: null }))),
    ausfaelle: [
      { id: 'af1', von: addTage(heute, 3), bis: addTage(heute, 3), art: 'geschlossen', text: 'Schließtag Teamfortbildung' },
      { id: 'af2', von: heute, bis: addTage(heute, 1), art: 'eingeschraenkt', text: 'Notbetreuung wegen Krankheit, 8–13 Uhr' },
      { id: 'af3', von: addTage(heute, 20), bis: addTage(heute, 24), art: 'hinweis', text: 'Elternabend am Donnerstag um 19 Uhr' },
    ],
  };
  const plan = (pid, tage, b, e) => tage.forEach((w) => db.dienstplan.push({ id: `d-${pid}-${w}`, mitarbeiter_id: pid, gueltig_ab: start, wochentag: w, beginn: b, ende: e }));
  plan('u-leitung', [1, 2, 3, 4, 5], '08:00:00', '13:30:00');
  plan('u-svenja', [1, 3], '08:00:00', '17:00:00');
  plan('u-svenja', [2, 4], '14:00:00', '17:00:00');
  plan('u-tom', [1, 2, 3, 4, 5], '07:30:00', '14:15:00');
  plan('u-mira', [1, 2, 3, 4, 5], '08:00:00', '13:00:00');
  // a few worked days of the last weeks
  for (const [pid, b, e] of [['u-svenja', '08:00', '17:00'], ['u-tom', '07:30', '16:00'], ['u-leitung', '08:00', '14:00']]) {
    for (const off of [-27, -26, -25, -24, -20, -19, -18, -17, -13, -12, -11, -10]) {
      const d = addTage(montag, off);
      if (new Date(`${d}T00:00:00Z`).getUTCDay() % 6 === 0) continue;
      db.zeiteintraege.push({ id: `z-${pid}-${d}`, mitarbeiter_id: pid, datum: d, beginn: `${b}:00`, ende: `${e}:00`, art: 'kernzeit', notiz: null });
    }
  }
  db.abwesenheiten.push({ id: 'a1', mitarbeiter_id: 'u-svenja', von: addTage(montag, -7), bis: addTage(montag, -6), art: 'urlaub', notiz: null });

  let n = 100;
  // Demo stand-in for the "konten" Edge Function: accounts live next to the profiles.
  const konten = new Map(db.mitarbeitende.map((x) => [x.id, { email: `${x.vorname}.${x.nachname}@demo.example`.toLowerCase(), gesperrt: false, mussAendern: false }]));
  let mussEigenes = muss;
  const nurLeitung = () => { if (rolle !== 'leitung') throw new Error('Das darf nur die Leitung.'); };
  const eigene = ['zeiteintraege', 'abwesenheiten'];
  const sieht = (t, z) => rolle !== 'mitarbeitende' || ['feiertage', 'einstellungen', 'oeffnungszeiten', 'ausfaelle'].includes(t) || (z.mitarbeiter_id ?? z.id) === ID.mitarbeitende;
  const passt = (z, filter) => Object.entries(filter ?? {}).every(([k, v]) => (Array.isArray(v) ? { gte: z[k] >= v[1], lte: z[k] <= v[1] }[v[0]] : String(z[k]) === String(v)));
  const sortiere = (zeilen, order) => {
    if (!order) return zeilen;
    const [[k, richtung]] = order.split(',').slice(0, 1).map((o) => o.split('.'));
    return [...zeilen].sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (richtung === 'desc' ? -1 : 1));
  };
  const pruefeSchreiben = (t, z) => {
    if (rolle === 'traeger') throw new Error('Dafür fehlt die Berechtigung. Bitte neu anmelden.');
    if (rolle === 'mitarbeitende' && !(eigene.includes(t) && z.mitarbeiter_id === ID.mitarbeitende)) throw new Error('Dafür fehlt die Berechtigung. Bitte neu anmelden.');
  };
  return {
    async anmelden() { return { userId: ID[rolle] }; },
    async abmelden() {},
    async abmeldenAlle() {}, // demo: same as a normal sign-out
    sitzung: () => ({ userId: ID[rolle], email: konten.get(ID[rolle])?.email ?? '', mussPasswortAendern: mussEigenes }),
    async passwortAendern(neu) {
      if (String(neu).length < 10) throw new Error('Das Passwort muss mindestens 10 Zeichen lang sein.');
      mussEigenes = false;
    },
    async funktion(name, b) {
      if (name !== 'konten') throw new Error('Unbekannte Funktion.');
      nurLeitung();
      if (b.aktion === 'liste') return { konten: [...konten].map(([id, k]) => ({ id, ...k })) };
      if (b.aktion === 'anlegen') {
        const email = String(b.email).trim().toLowerCase();
        if ([...konten.values()].some((k) => k.email === email)) throw new Error('Zu dieser E-Mail-Adresse gibt es schon ein Konto.');
        const id = `u-neu${n++}`;
        db.mitarbeitende.push({ id, vorname: b.vorname.trim(), nachname: b.nachname.trim(), rolle: b.rolle, aktiv: true, startdatum: heute, startsaldo_min: 0 });
        konten.set(id, { email, gesperrt: false, mussAendern: true });
        return { id, email, startpasswort: demoPasswort() };
      }
      const k = konten.get(b.id);
      if (!k) throw new Error('Diese Person gibt es nicht.');
      if (b.aktion === 'passwort_setzen') { k.mussAendern = true; return { startpasswort: demoPasswort() }; }
      if (b.aktion === 'sperren' || b.aktion === 'entsperren') {
        if (b.aktion === 'sperren' && b.id === ID[rolle]) throw new Error('Das eigene Konto kann nicht gesperrt werden.');
        k.gesperrt = b.aktion === 'sperren';
        return { ok: true };
      }
      throw new Error('Unbekannte Aktion.');
    },
    async liste(t, { filter, order } = {}) {
      return structuredClone(sortiere(db[t].filter((z) => sieht(t, z) && passt(z, filter)), order));
    },
    async einfuegen(t, zeilen) {
      return zeilen.map((z) => { pruefeSchreiben(t, z); const neu = { id: `n${n++}`, ...structuredClone(z) }; db[t].push(neu); return neu; });
    },
    async upsert(t, zeilen, konflikt) {
      const spalten = konflikt.split(',');
      return zeilen.map((z) => {
        pruefeSchreiben(t, z);
        const alt = db[t].find((r) => spalten.every((k) => r[k] === z[k]));
        if (alt) return Object.assign(alt, structuredClone(z));
        const neu = { id: `n${n++}`, ...structuredClone(z) }; db[t].push(neu); return neu;
      });
    },
    async aendern(t, id, werte, spalte = 'id') {
      const z = db[t].find((r) => String(r[spalte]) === String(id));
      if (!z) throw new Error('Die Änderung wurde nicht gespeichert (keine Berechtigung oder Eintrag gelöscht).');
      if (rolle === 'traeger' || (rolle === 'mitarbeitende' && !(eigene.includes(t) && z.mitarbeiter_id === ID.mitarbeitende))) pruefeSchreiben(t, {});
      const alt = structuredClone(z);
      Object.assign(z, werte);
      if (db.aenderungshistorie && t !== 'einstellungen') db.aenderungshistorie.push({ id: n++, tabelle: t, datensatz_id: z.id, mitarbeiter_id: z.mitarbeiter_id ?? z.id, aktion: 'UPDATE', alt, neu: structuredClone(z), geaendert_von: ID[rolle], geaendert_am: new Date().toISOString() });
      return structuredClone(z);
    },
    async loeschen(t, id, spalte = 'id') {
      if (rolle === 'traeger') pruefeSchreiben(t, {});
      db[t] = db[t].filter((r) => String(r[spalte]) !== String(id));
    },
  };
}
