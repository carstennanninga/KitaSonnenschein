# Sicherheit und Datenschutz

- **Nur erfundene Daten** (Vorgabe der Aufgabe). Keine echten Namen, keine echten Firmen- oder Personendaten – auch nicht im Video oder in Screenshots.
- **Keine Geheimnisse** in Code, Repo, Doku oder Chat: Datenbank-Passwort, `service_role`-Key, Zugangsdaten. Im Protokoll steht nur, *wo* sie liegen (Passwort-Manager, macOS-Schlüsselbund).
- `.env`-Dateien nicht lesen und nicht ausgeben. Konfiguration über `.env` (in `.gitignore`), Vorlage als `.env.example` ohne echte Werte.
- Im Frontend nur Projekt-URL und `anon`-Key. Der `service_role`-Key umgeht RLS und gehört nie in den Browser.
- Rechte werden in der Datenbank durchgesetzt (RLS), nicht nur in der Oberfläche.
- Echtbetrieb (nur Doku): Träger wäre Kontoinhaber und Verantwortlicher; AVV über die Supabase-DPA (mit den Nutzungsbedingungen angenommen, Version 01.08.2026).
