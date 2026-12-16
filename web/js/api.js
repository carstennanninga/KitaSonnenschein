// The only module that talks to Supabase (Auth + PostgREST over fetch). Small on purpose,
// no dependencies. If supabase-js is vendored later, only this file and demo-api.js change:
// the rest of the app uses just the functions of the object returned by erzeugeApi().
//
// Interface (shared with demo-api.js):
//   anmelden(email, passwort) -> { userId }      abmelden()      sitzung() -> { userId, email, mussPasswortAendern } | null
//   funktion(name, body) -> json (Edge Function with the JWT of the signed-in person)
//   passwortAendern(neu)  own password via the "konten" function, then signs in again with it
//   liste(tabelle, { filter, order, select }) -> rows (paged, no 1000-row cut-off)
//   einfuegen(tabelle, zeilen) -> rows           aendern(tabelle, id, werte, spalte = 'id') -> row
//   loeschen(tabelle, id, spalte = 'id')                        upsert(tabelle, zeilen, onConflict) -> rows
// filter: { spalte: 'wert' } (eq) or { spalte: ['gte', 'wert'] } / ['in', [a, b]].

const SEITE = 1000; // PostgREST returns at most 1000 rows per request by default
const SCHLUESSEL = 'kita.sitzung';

export class ApiFehler extends Error {
  constructor(nachricht, status) {
    super(nachricht);
    this.status = status;
  }
}

/** Filter object -> PostgREST query pairs. */
export function filterZuParametern(filter = {}) {
  const out = [];
  for (const [spalte, wert] of Object.entries(filter)) {
    if (Array.isArray(wert)) {
      const [op, v] = wert;
      out.push([spalte, `${op}.${op === 'in' ? `(${v.join(',')})` : v}`]);
    } else {
      out.push([spalte, `eq.${wert}`]);
    }
  }
  return out;
}

/** Claims of a JWT (payload only, no signature check: the server checks it; the app only reads the flag). */
export function jwtDaten(token) {
  try {
    const b64 = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  } catch {
    return {};
  }
}

/** Plain-language German message for an error body of Auth or PostgREST. */
export function fehlerText(status, body) {
  if (typeof body?.fehler === 'string') return body.fehler; // Edge Function: already German
  const roh = String(body?.msg ?? body?.message ?? body?.error_description ?? body?.error ?? '');
  if (/invalid login credentials|invalid_credentials/i.test(roh)) return 'E-Mail oder Passwort stimmt nicht.';
  const code = String(body?.error_code ?? '');
  // Auth error codes that would otherwise show up in English (the code is checked as well as the text)
  if (code === 'user_banned' || /user is banned|user_banned/i.test(roh)) return 'Dieses Konto ist gesperrt. Bitte wende dich an die Leitung.';
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(roh)) return 'Die E-Mail-Adresse ist noch nicht bestätigt. Bitte wende dich an die Leitung.';
  if (status === 429 || /over_.*rate_limit|rate limit/i.test(code + roh)) return 'Zu viele Versuche. Bitte warte einen Moment und versuche es dann erneut.';
  if (code === 'weak_password' || /password.*(weak|short)|at least \d+ char/i.test(roh)) return 'Das Passwort ist zu schwach. Bitte ein längeres wählen.';
  if (code === 'same_password' || /different from the old/i.test(roh)) return 'Das neue Passwort muss sich vom bisherigen unterscheiden.';
  if (code === 'user_not_found' || /user not found/i.test(roh)) return 'Dieses Konto gibt es nicht mehr. Bitte wende dich an die Leitung.';
  if (/refresh_token|invalid refresh token|session_(expired|not_found)/i.test(code + roh)) return 'Die Anmeldung ist abgelaufen. Bitte neu anmelden.';
  if (status === 401 || status === 403) return 'Dafür fehlt die Berechtigung. Bitte neu anmelden.';
  if (status === 0) return 'Keine Verbindung. Bitte Internet prüfen und erneut versuchen.';
  if (/check constraint|violates/i.test(roh)) return 'Die Eingabe passt nicht zu den Regeln der Datenbank.';
  return roh ? `Fehler: ${roh}` : `Unerwarteter Fehler (${status}).`;
}

/**
 * @param {{ url: string, anonKey: string, speicher?: Storage-like, fetchFn?: Function, jetzt?: () => number }} opt
 */
export function erzeugeApi({ url, anonKey, speicher = globalThis.localStorage, fetchFn = (...a) => globalThis.fetch(...a), jetzt = () => Date.now() }) {
  let sitz = null; // { access_token, refresh_token, expires_at (s), userId }
  try {
    sitz = JSON.parse(speicher?.getItem(SCHLUESSEL) ?? 'null');
  } catch {
    sitz = null;
  }

  const sichern = () => {
    if (!speicher) return;
    if (sitz) speicher.setItem(SCHLUESSEL, JSON.stringify(sitz));
    else speicher.removeItem(SCHLUESSEL);
  };

  async function senden(pfad, { method = 'GET', headers = {}, body, token = null } = {}) {
    let res;
    try {
      res = await fetchFn(`${url}${pfad}`, {
        method,
        headers: { apikey: anonKey, Authorization: `Bearer ${token ?? anonKey}`, 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiFehler(fehlerText(0, null), 0);
    }
    const text = await res.text();
    let daten = null;
    try {
      daten = text ? JSON.parse(text) : null;
    } catch {
      daten = { message: text };
    }
    if (!res.ok) throw new ApiFehler(fehlerText(res.status, daten), res.status);
    return daten;
  }

  function sitzungSetzen(a) {
    sitz = {
      access_token: a.access_token,
      refresh_token: a.refresh_token,
      expires_at: a.expires_at ?? Math.floor(jetzt() / 1000) + (a.expires_in ?? 3600),
      userId: a.user?.id ?? sitz?.userId,
    };
    sichern();
  }

  async function token() {
    if (!sitz) throw new ApiFehler('Nicht angemeldet.', 401);
    if (sitz.expires_at - 60 <= Math.floor(jetzt() / 1000)) {
      try {
        sitzungSetzen(await senden('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: sitz.refresh_token } }));
      } catch (e) {
        if (e.status && e.status < 500) {
          sitz = null;
          sichern();
        }
        throw e;
      }
    }
    return sitz.access_token;
  }

  async function rest(tabelle, { method = 'GET', query = [], headers = {}, body } = {}) {
    const qs = query.length ? `?${query.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}` : '';
    return senden(`/rest/v1/${tabelle}${qs}`, { method, headers, body, token: await token() });
  }

  return {
    async anmelden(email, passwort) {
      sitzungSetzen(await senden('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: passwort } }));
      return { userId: sitz.userId };
    },
    async abmelden() {
      const t = sitz?.access_token;
      sitz = null;
      sichern();
      if (t) await senden('/auth/v1/logout', { method: 'POST', token: t }).catch(() => {}); // local sign-out counts even if this fails
    },
    /** Signs out on every device (all refresh tokens of the account), then locally. */
    async abmeldenAlle() {
      const t = sitz?.access_token;
      sitz = null;
      sichern();
      if (t) await senden('/auth/v1/logout?scope=global', { method: 'POST', token: t }).catch(() => {});
    },
    // "must choose an own password" flag: set by the Leitung in app_metadata, cannot be changed by the person
    sitzung: () => (sitz ? { userId: sitz.userId, email: jwtDaten(sitz.access_token).email ?? '', mussPasswortAendern: jwtDaten(sitz.access_token).app_metadata?.muss_passwort_aendern === true } : null),

    async funktion(name, body) {
      return senden(`/functions/v1/${name}`, { method: 'POST', body, token: await token() });
    },
    async passwortAendern(neu) {
      const email = jwtDaten(await token()).email;
      await this.funktion('konten', { aktion: 'eigenes_passwort', passwort: neu });
      // The old token still carries the flag: a fresh sign-in with the new password replaces it.
      return this.anmelden(email, neu);
    },

    async liste(tabelle, { filter = {}, order = null, select = '*' } = {}) {
      const alle = [];
      for (let offset = 0; ; offset += SEITE) {
        const query = [['select', select], ...filterZuParametern(filter)];
        if (order) query.push(['order', order]);
        query.push(['limit', String(SEITE)], ['offset', String(offset)]);
        const seite = await rest(tabelle, { query });
        alle.push(...seite);
        if (seite.length < SEITE) return alle;
      }
    },
    einfuegen: (tabelle, zeilen) => rest(tabelle, { method: 'POST', headers: { Prefer: 'return=representation' }, body: zeilen }),
    upsert: (tabelle, zeilen, onConflict) =>
      rest(tabelle, { method: 'POST', query: [['on_conflict', onConflict]], headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: zeilen }),
    async aendern(tabelle, id, werte, spalte = 'id') {
      const zeilen = await rest(tabelle, { method: 'PATCH', query: [[spalte, `eq.${id}`]], headers: { Prefer: 'return=representation' }, body: werte });
      // RLS hides rows silently: an empty answer means "not allowed" or "does not exist".
      if (!zeilen.length) throw new ApiFehler('Die Änderung wurde nicht gespeichert (keine Berechtigung oder Eintrag gelöscht).', 403);
      return zeilen[0];
    },
    async loeschen(tabelle, id, spalte = 'id') {
      await rest(tabelle, { method: 'DELETE', query: [[spalte, `eq.${id}`]] });
    },
  };
}
