// Pure helpers for account handling (no DOM): validation of the own password, display of the
// start password, role options. The Edge Function checks everything again on the server.
export const PASSWORT_MIN = 10;

export const ROLLEN_AUSWAHL = [
  ['mitarbeitende', 'Mitarbeitende'],
  ['leitung', 'Leitung'],
  ['traeger', 'Träger (nur lesen)'],
];

/** Own password: at least 10 characters, typed twice. Returns a German message or null. */
export function pruefeEigenesPasswort(pw, pw2) {
  if (typeof pw !== 'string' || pw.length < PASSWORT_MIN) return `Bitte mindestens ${PASSWORT_MIN} Zeichen wählen.`;
  if (pw !== pw2) return 'Die beiden Eingaben sind nicht gleich.';
  return null;
}

/** Start password in groups of four for easy copying by hand ("ABCD EFGH JKMN"). */
export function gruppiereStartpasswort(pw) {
  return String(pw).match(/.{1,4}/g) ?? [];
}

/** Input of the form "Neue Person"; returns a German message or null. */
export function pruefeKontoFormular({ vorname, nachname, email, rolle }) {
  if (!String(vorname ?? '').trim() || !String(nachname ?? '').trim()) return 'Bitte Vor- und Nachnamen angeben.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email ?? '').trim())) return 'Bitte eine gültige E-Mail-Adresse angeben.';
  if (!ROLLEN_AUSWAHL.some(([k]) => k === rolle)) return 'Bitte eine Rolle wählen.';
  return null;
}
