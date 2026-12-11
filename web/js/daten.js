// Data layer: loads the rows the core needs and writes changes. It knows the tables and
// columns, nothing else does. All access goes through the api object (api.js or demo-api.js).
import { planeEintraege, planeAbwesenheit, planeDienstplan, planeSchliesszeit } from './logik.js';
import { leereDaten } from './modelle.js';
import { dienstplanAm, STANDARD_VERFALL } from './rechenkern.js';

export const STANDARD_GRENZE_MIN = 40 * 60;

const nachPerson = (zeilen) => {
  const m = new Map();
  for (const z of zeilen) {
    if (!m.has(z.mitarbeiter_id)) m.set(z.mitarbeiter_id, []);
    m.get(z.mitarbeiter_id).push(z);
  }
  return m;
};

export async function ladeProfil(api, userId) {
  const zeilen = await api.liste('mitarbeitende', { filter: { id: userId } });
  return zeilen[0] ?? null;
}

export async function ladeGrenzeMin(api) {
  const z = await api.liste('einstellungen').catch(() => []); // table may not exist yet
  return z[0]?.hinweisgrenze_min ?? STANDARD_GRENZE_MIN;
}

/** F-34: cut-off day for expiring carried-over vacation, "MM-TT" (default 03-31). */
export async function ladeVerfall(api) {
  const z = await api.liste('einstellungen').catch(() => []); // column may not exist yet
  return z[0]?.urlaub_verfall_stichtag ?? STANDARD_VERFALL;
}

/** Rows of one person in the shape of the core ({vertraege, dienstplan, ...}). */
export async function ladeDaten(api, personId) {
  const f = { mitarbeiter_id: personId };
  const [vertraege, dienstplan, zeiteintraege, abwesenheiten, feiertage] = await Promise.all([
    api.liste('arbeitsvertrag', { filter: f }),
    api.liste('dienstplan', { filter: f }),
    api.liste('zeiteintraege', { filter: f, order: 'datum.asc,beginn.asc' }),
    api.liste('abwesenheiten', { filter: f, order: 'von.asc' }),
    api.liste('feiertage', { order: 'datum.asc' }),
  ]);
  return { vertraege, dienstplan, zeiteintraege, abwesenheiten, feiertage };
}

/** Leitung/Traeger: everybody at once (RLS lets them read all rows). Returns Map id -> daten. */
export async function ladeAlle(api) {
  const [profile, vertraege, dienstplan, zeiteintraege, abwesenheiten, feiertage] = await Promise.all([
    api.liste('mitarbeitende', { order: 'nachname.asc,vorname.asc' }),
    api.liste('arbeitsvertrag'),
    api.liste('dienstplan'),
    api.liste('zeiteintraege'),
    api.liste('abwesenheiten'),
    api.liste('feiertage', { order: 'datum.asc' }),
  ]);
  const v = nachPerson(vertraege), d = nachPerson(dienstplan), z = nachPerson(zeiteintraege), a = nachPerson(abwesenheiten);
  const daten = new Map(profile.map((p) => [p.id, { ...leereDaten(), vertraege: v.get(p.id) ?? [], dienstplan: d.get(p.id) ?? [], zeiteintraege: z.get(p.id) ?? [], abwesenheiten: a.get(p.id) ?? [], feiertage }]));
  return { profile, daten, feiertage };
}

export const ladeHistorie = (api, personId) =>
  api.liste('aenderungshistorie', { filter: { mitarbeiter_id: personId }, order: 'geaendert_am.desc' });

// --- writing ---------------------------------------------------------------

async function fuehreAus(api, tabelle, plan) {
  for (const id of plan.loeschen ?? []) await api.loeschen(tabelle, id);
  for (const a of plan.aendern ?? []) await api.aendern(tabelle, a.id, a.werte);
  if (plan.einfuegen?.length) await api.einfuegen(tabelle, plan.einfuegen);
}

/**
 * Save one day of the signed-in person. `art` is the day type of the form.
 * Working days (arbeit/fortbildung) store the blocks and clear an absence of that day;
 * all other types store the absence (or nothing for "feiertag") and remove the day's entries.
 * The history trigger in the database keeps every old value.
 */
export async function speichereTag(api, { personId, datum, art, bloecke }, daten) {
  const heutigeEintraege = daten.zeiteintraege.filter((e) => e.datum === datum);
  const arbeitsTag = art === 'arbeit' || art === 'fortbildung';
  const wunsch = arbeitsTag ? bloecke.map((b) => ({ beginn: b.beginn, ende: b.ende, art: art === 'fortbildung' ? 'fortbildung' : 'kernzeit' })) : [];
  // keep the type of unchanged entries (e.g. "vertretung") when the day type stays "Gearbeitet"
  if (art === 'arbeit') {
    for (const w of wunsch) {
      const alt = heutigeEintraege.find((e) => e.beginn.slice(0, 5) === w.beginn && e.ende.slice(0, 5) === w.ende);
      if (alt && alt.art !== 'fortbildung') w.art = alt.art;
    }
  }
  const ePlan = planeEintraege(heutigeEintraege, wunsch);
  ePlan.einfuegen = ePlan.einfuegen.map((b) => ({ ...b, datum, mitarbeiter_id: personId }));
  const aPlan = planeAbwesenheit(daten.abwesenheiten, datum, arbeitsTag || art === 'feiertag' ? null : art);
  aPlan.einfuegen = aPlan.einfuegen.map((a) => ({ ...a, mitarbeiter_id: personId }));
  await fuehreAus(api, 'zeiteintraege', ePlan);
  await fuehreAus(api, 'abwesenheiten', aPlan);
}

/**
 * Save Stammdaten (Leitung). Contract values and roster are versioned by "gueltig ab",
 * start balance and start date live on the profile.
 * `werte` = { grundMin, vzMin, urlaub, tage: bool[7], zeiten: [{beginn, ende}] x7, gueltigAb, startsaldoMin, startdatum, austritt }
 * (austritt = last working day or '' / null for none; undefined leaves it untouched).
 */
export async function speichereStammdaten(api, personId, werte, daten, profil) {
  await api.upsert('arbeitsvertrag', [{ mitarbeiter_id: personId, gueltig_ab: werte.gueltigAb, grundzeit_min: werte.grundMin, vz_min: werte.vzMin, urlaubstage_jahr: werte.urlaub }], 'mitarbeiter_id,gueltig_ab');

  // Roster: rewritten only when weekdays or duty times changed. Rows of the same valid-from date
  // are replaced, so the form always describes the complete roster from that date on.
  const bisher = dienstplanAm(daten.dienstplan, werte.gueltigAb);
  const plan = planeDienstplan(bisher, werte.tage, werte.zeiten ?? []);
  if (plan.fehler) throw new Error(plan.fehler);
  if (!plan.gleich) {
    for (const d of daten.dienstplan.filter((x) => x.gueltig_ab === werte.gueltigAb)) await api.loeschen('dienstplan', d.id);
    await api.einfuegen('dienstplan', plan.zeilen.map((z) => ({ mitarbeiter_id: personId, gueltig_ab: werte.gueltigAb, ...z })));
  }
  if (profil.startsaldo_min !== werte.startsaldoMin || profil.startdatum !== werte.startdatum) {
    await api.aendern('mitarbeitende', personId, { startsaldo_min: werte.startsaldoMin, startdatum: werte.startdatum });
  }
  if (werte.austritt !== undefined && (profil.austritt ?? null) !== (werte.austritt || null)) {
    await api.aendern('mitarbeitende', personId, { austritt: werte.austritt || null }); // F-32
  }
}

/**
 * F-21: the Leitung books a closing period for everybody at once. `personen` = [{ id, name,
 * abwesenheiten }]. Every person is handled on its own (no transaction); the result lists
 * the names that failed so the Leitung can run it again (idempotent: booked rows stay).
 */
export async function speichereSchliesszeit(api, personen, von, bis, art) {
  const fehler = [];
  let geaendert = 0;
  for (const p of personen) {
    const plan = planeSchliesszeit(p.abwesenheiten, von, bis, art);
    if (!plan.einfuegen.length && !plan.aendern.length && !plan.loeschen.length) continue;
    plan.einfuegen = plan.einfuegen.map((a) => ({ ...a, mitarbeiter_id: p.id }));
    try { await fuehreAus(api, 'abwesenheiten', plan); geaendert += 1; } catch { fehler.push(p.name); }
  }
  return { geaendert, fehler };
}

/** F-28: delete the rows of one closing period (only those ids, nothing else). Returns the names/ids that failed. */
export async function loescheSchliesszeit(api, ids) {
  const fehler = [];
  for (const id of ids) {
    try { await api.loeschen('abwesenheiten', id); } catch { fehler.push(id); }
  }
  return { geloescht: ids.length - fehler.length, fehler };
}

export async function speichereVerfall(api, stichtagMD) {
  await api.aendern('einstellungen', 'true', { urlaub_verfall_stichtag: stichtagMD });
}

/**
 * F-37/F-38: book one absence period for one person (self, or by the Leitung). Existing
 * absences inside the period are replaced/shortened, time entries stay. `ersetzeIds` = rows of
 * an absence that is being changed: they are removed after the new period is written, so a
 * failed write never loses the old booking.
 */
export async function speichereZeitraum(api, personId, von, bis, art, zeilen, ersetzeIds = []) {
  const plan = planeSchliesszeit(zeilen.filter((z) => !ersetzeIds.includes(z.id)), von, bis, art, null);
  plan.einfuegen = plan.einfuegen.map((a) => ({ ...a, mitarbeiter_id: personId }));
  await fuehreAus(api, 'abwesenheiten', plan);
  for (const id of ersetzeIds) await api.loeschen('abwesenheiten', id);
}

export const loescheAbwesenheit = (api, id) => api.loeschen('abwesenheiten', id);

export async function speichereGrenze(api, grenzeMin) {
  await api.aendern('einstellungen', 'true', { hinweisgrenze_min: grenzeMin });
}

export const speichereFeiertag = (api, datum, bezeichnung) => api.upsert('feiertage', [{ datum, bezeichnung }], 'datum');
export const loescheFeiertag = (api, datum) => api.loeschen('feiertage', datum, 'datum');
