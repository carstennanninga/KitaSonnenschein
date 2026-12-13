// Edge Function "konten": account administration without e-mail (Supabase Free only sends
// mails to project members). Needs the Auth admin API, so it runs with the service_role key,
// which Supabase injects as SUPABASE_SERVICE_ROLE_KEY. The key never leaves this function.
//
// Actions (POST, JSON body, caller sends the user JWT as "Authorization: Bearer"):
//   liste             Leitung   -> { konten: [{ id, email, gesperrt, mussAendern }] }
//   anlegen           Leitung   { vorname, nachname, email, rolle } -> { id, email, startpasswort }
//   passwort_setzen   Leitung   { id } -> { startpasswort }   (person must choose a new one at sign-in)
//   sperren           Leitung   { id }     (Auth admin ban, person can no longer sign in)
//   entsperren        Leitung   { id }
//   eigenes_passwort  everybody { passwort } -> sets the own password and clears "mussAendern"
//
// "Must change password" lives in app_metadata.muss_passwort_aendern: only the admin API can
// write app_metadata, so a person cannot clear the flag, except by choosing a new password here.
//
// Self-contained on purpose: the file is pasted into the Supabase dashboard as it is, so it has
// no imports. The logic is plain functions and runs under Node (see web/tests/konten-function.test.js).

export const ROLLEN = ['mitarbeitende', 'leitung', 'traeger'];
export const ERLAUBTE_URSPRUENGE = ['https://kitasonnenschein.carstennanninga.workers.dev'];
export const PASSWORT_MIN = 10;
export const PASSWORT_MAX = 72; // bcrypt cuts off after 72 bytes
// No look-alikes (0/O, 1/I/l): the start password is copied by hand from the screen.
export const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const STARTPASSWORT_LAENGE = 12;
const SPERRE = '876000h'; // about 100 years; "none" lifts the ban

export class FunktionsFehler extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ---- pure logic -------------------------------------------------------------------------

/** Start password with unbiased picks from ALPHABET; always has letters and digits. */
export function erzeugeStartpasswort(zufall: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const grenze = 256 - (256 % ALPHABET.length); // reject values that would skew the distribution
  for (;;) {
    let pw = '';
    while (pw.length < STARTPASSWORT_LAENGE) {
      for (const b of zufall(STARTPASSWORT_LAENGE * 2)) {
        if (b < grenze && pw.length < STARTPASSWORT_LAENGE) pw += ALPHABET[b % ALPHABET.length];
      }
    }
    if (/[A-Z]/.test(pw) && /[2-9]/.test(pw)) return pw;
  }
}

/** CORS only for the live domain and localhost; other origins get no allow header. */
export function corsKopf(ursprung: string | null): Record<string, string> {
  const ok = !!ursprung && (ERLAUBTE_URSPRUENGE.includes(ursprung) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(ursprung));
  return {
    ...(ok ? { 'Access-Control-Allow-Origin': ursprung! } : {}),
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

/** Own password: at least 10 characters. Returns a German message or null if fine. */
export function pruefePasswort(pw: unknown): string | null {
  if (typeof pw !== 'string' || pw.length < PASSWORT_MIN) return `Das Passwort muss mindestens ${PASSWORT_MIN} Zeichen lang sein.`;
  if (pw.length > PASSWORT_MAX) return `Das Passwort darf höchstens ${PASSWORT_MAX} Zeichen lang sein.`;
  return null;
}

/** Validated and normalised input for "anlegen"; throws FunktionsFehler(400) with a German text. */
export function pruefeNeuesKonto(b: Record<string, unknown>) {
  const vorname = String(b.vorname ?? '').trim();
  const nachname = String(b.nachname ?? '').trim();
  const email = String(b.email ?? '').trim().toLowerCase();
  const rolle = String(b.rolle ?? '');
  if (!vorname || !nachname) throw new FunktionsFehler(400, 'Bitte Vor- und Nachnamen angeben.');
  if (vorname.length > 60 || nachname.length > 60) throw new FunktionsFehler(400, 'Der Name ist zu lang (höchstens 60 Zeichen).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new FunktionsFehler(400, 'Bitte eine gültige E-Mail-Adresse angeben. Sie ist der Benutzername.');
  if (!ROLLEN.includes(rolle)) throw new FunktionsFehler(400, 'Bitte eine Rolle wählen: Mitarbeitende, Leitung oder Träger.');
  return { vorname, nachname, email, rolle };
}

export const istUuid = (s: unknown) => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** Rights per action: only Leitung administers, every signed-in person may change the own password. */
export function darfAktion(aktion: string, rolle: string | null, aktiv = true): boolean {
  if (aktion === 'eigenes_passwort') return rolle !== null && aktiv;
  if (['liste', 'anlegen', 'passwort_setzen', 'sperren', 'entsperren'].includes(aktion)) return rolle === 'leitung' && aktiv;
  return false;
}

/** Plain German text for an Auth/PostgREST error body. */
export function authFehlerText(status: number, body: any): string {
  const roh = String(body?.msg ?? body?.message ?? body?.error_description ?? body?.error ?? '');
  if (/already (been )?registered|email_exists|already exists/i.test(roh) || body?.error_code === 'email_exists') return 'Zu dieser E-Mail-Adresse gibt es schon ein Konto.';
  if (/weak_password|password.*(short|weak)|at least \d+ char/i.test(roh) || body?.error_code === 'weak_password') return 'Das Passwort ist zu schwach. Bitte ein längeres, weniger einfaches wählen.';
  if (/same_password|different from the old/i.test(roh) || body?.error_code === 'same_password') return 'Das neue Passwort muss sich vom bisherigen unterscheiden.';
  if (status === 404) return 'Das Konto wurde nicht gefunden.';
  return 'Das hat nicht geklappt. Bitte später erneut versuchen.';
}

// ---- Supabase access (fetch only, no library) -------------------------------------------

type Umgebung = { url: string; dienstKey: string };

async function aufruf(env: Umgebung, pfad: string, init: { method?: string; body?: unknown; token?: string; headers?: Record<string, string> } = {}) {
  let res: Response;
  try {
    res = await fetch(`${env.url}${pfad}`, {
      method: init.method ?? 'GET',
      headers: { apikey: env.dienstKey, Authorization: `Bearer ${init.token ?? env.dienstKey}`, 'Content-Type': 'application/json', ...init.headers },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new FunktionsFehler(502, 'Der Server ist gerade nicht erreichbar. Bitte später erneut versuchen.');
  }
  const text = await res.text();
  let daten: any = null;
  try { daten = text ? JSON.parse(text) : null; } catch { daten = { message: text }; }
  return { ok: res.ok, status: res.status, daten };
}

async function aufrufOk(env: Umgebung, pfad: string, init = {}) {
  const r = await aufruf(env, pfad, init);
  if (!r.ok) throw new FunktionsFehler(r.status === 404 ? 404 : r.status === 422 || r.status === 400 ? 400 : 500, authFehlerText(r.status, r.daten));
  return r.daten;
}

/** Who is calling: user id from the token (checked by Auth) and the role from the profile table. */
async function aufrufer(env: Umgebung, token: string) {
  const u = await aufruf(env, '/auth/v1/user', { token });
  if (!u.ok || !u.daten?.id) throw new FunktionsFehler(401, 'Bitte neu anmelden.');
  const p = await aufruf(env, `/rest/v1/mitarbeitende?select=rolle,aktiv&id=eq.${u.daten.id}`);
  const zeile = p.ok ? p.daten?.[0] : null;
  return { id: u.daten.id as string, rolle: (zeile?.rolle ?? null) as string | null, aktiv: zeile?.aktiv !== false };
}

async function alleKonten(env: Umgebung) {
  const out: any[] = [];
  for (let seite = 1; ; seite++) {
    const d = await aufrufOk(env, `/auth/v1/admin/users?page=${seite}&per_page=200`);
    const nutzer = d?.users ?? [];
    out.push(...nutzer);
    if (nutzer.length < 200) return out;
  }
}

async function profilVorhanden(env: Umgebung, id: string) {
  const p = await aufruf(env, `/rest/v1/mitarbeitende?select=id&id=eq.${id}`);
  return p.ok && p.daten?.length === 1;
}

/** Handles one request body; exported so the whole flow can be tested with a fake fetch. */
export async function behandle(env: Umgebung, token: string | null, body: Record<string, unknown>) {
  const aktion = String(body.aktion ?? '');
  if (!token) throw new FunktionsFehler(401, 'Bitte neu anmelden.');
  const ich = await aufrufer(env, token);
  if (!darfAktion(aktion, ich.rolle, ich.aktiv)) {
    throw new FunktionsFehler(403, ['liste', 'anlegen', 'passwort_setzen', 'sperren', 'entsperren', 'eigenes_passwort'].includes(aktion) ? 'Das darf nur die Leitung.' : 'Unbekannte Aktion.');
  }

  if (aktion === 'eigenes_passwort') {
    const fehler = pruefePasswort(body.passwort);
    if (fehler) throw new FunktionsFehler(400, fehler);
    await aufrufOk(env, `/auth/v1/admin/users/${ich.id}`, { method: 'PUT', body: { password: body.passwort, app_metadata: { muss_passwort_aendern: false } } });
    return { ok: true };
  }

  if (aktion === 'liste') {
    const konten = (await alleKonten(env)).map((u) => ({
      id: u.id, email: u.email ?? '',
      gesperrt: !!u.banned_until && new Date(u.banned_until).getTime() > Date.now(),
      mussAendern: u.app_metadata?.muss_passwort_aendern === true,
    }));
    return { konten };
  }

  if (aktion === 'anlegen') {
    const k = pruefeNeuesKonto(body);
    const startpasswort = erzeugeStartpasswort();
    const neu = await aufrufOk(env, '/auth/v1/admin/users', {
      method: 'POST',
      body: { email: k.email, password: startpasswort, email_confirm: true, app_metadata: { muss_passwort_aendern: true } },
    });
    // The profile must match the new Auth user (same id), exactly like scripts/demo-daten-anlegen.mjs does.
    const profil = await aufruf(env, '/rest/v1/mitarbeitende', {
      method: 'POST', headers: { Prefer: 'return=minimal' },
      body: { id: neu.id, vorname: k.vorname, nachname: k.nachname, rolle: k.rolle, aktiv: true },
    });
    if (!profil.ok) {
      await aufruf(env, `/auth/v1/admin/users/${neu.id}`, { method: 'DELETE' }); // no half-created account
      throw new FunktionsFehler(500, 'Das Konto konnte nicht angelegt werden (Profil). Bitte erneut versuchen.');
    }
    return { id: neu.id, email: k.email, startpasswort };
  }

  // remaining actions work on an existing person
  if (!istUuid(body.id)) throw new FunktionsFehler(400, 'Es wurde keine Person angegeben.');
  const ziel = String(body.id);
  if (!(await profilVorhanden(env, ziel))) throw new FunktionsFehler(404, 'Diese Person gibt es nicht.');
  if ((aktion === 'sperren') && ziel === ich.id) throw new FunktionsFehler(400, 'Das eigene Konto kann nicht gesperrt werden.');

  if (aktion === 'passwort_setzen') {
    const startpasswort = erzeugeStartpasswort();
    await aufrufOk(env, `/auth/v1/admin/users/${ziel}`, { method: 'PUT', body: { password: startpasswort, app_metadata: { muss_passwort_aendern: true } } });
    return { startpasswort };
  }
  // sperren / entsperren
  await aufrufOk(env, `/auth/v1/admin/users/${ziel}`, { method: 'PUT', body: { ban_duration: aktion === 'sperren' ? SPERRE : 'none' } });
  return { ok: true };
}

export async function anfrage(req: Request, env: Umgebung): Promise<Response> {
  const cors = corsKopf(req.headers.get('origin'));
  const antwort = (status: number, daten: unknown) => new Response(JSON.stringify(daten), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return antwort(405, { fehler: 'Nur POST ist erlaubt.' });
  try {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '') || null;
    const body = await req.json().catch(() => ({}));
    return antwort(200, await behandle(env, token, body && typeof body === 'object' ? body : {}));
  } catch (e) {
    if (e instanceof FunktionsFehler) return antwort(e.status, { fehler: e.message });
    return antwort(500, { fehler: 'Unerwarteter Fehler auf dem Server.' });
  }
}

// @ts-ignore: Deno exists only on the Supabase runtime, not under Node (tests)
if (typeof Deno !== 'undefined') {
  // @ts-ignore
  Deno.serve((req: Request) => anfrage(req, { url: Deno.env.get('SUPABASE_URL')!, dienstKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')! }));
}
