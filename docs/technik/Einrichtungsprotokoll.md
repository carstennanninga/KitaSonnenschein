---
projekt: Kita Sonnenschein – Digitale Arbeitszeiterfassung
arbeitspaket: AP 7 Technik und Einrichtung
verantwortlich: Carsten
---

# Einrichtungsprotokoll Technik

Zweck: Jeder technische Schritt wird hier festgehalten (was, wie, Ergebnis), damit die Einrichtung jederzeit nachvollzogen und wiederholt werden kann. Grundlage für Kurzdoku (Aufgabe 5) und Testprotokoll (AP 11).
**Keine Geheimnisse in dieses Dokument** (Passwörter, Keys) – nur deren Ablageort.

## Übersicht

| Nr. | Datum | Schritt | Status |
|---|---|---|---|
| 1 | 03.12.2026 | Entscheidung Backend + Supabase-Projekt angelegt | ✅ erledigt |
| 2 | 03.12.2026 | Erste Migration (Schema, RLS, Grants) erstellt und lokal getestet | ✅ erledigt |
| 3 | | Ayleen in Supabase-Organisation einladen | ⬜ offen |
| 4 | 03.12.2026 | Lokalen Ordner mit GitHub-Repo verbinden | ✅ erledigt |
| 5 | 03.12.2026 | Supabase CLI initialisieren und Projekt verknüpfen | ✅ erledigt |
| 6 | 03.12.2026 | Migration in Supabase einspielen und prüfen | 🔄 eingespielt – Dashboard-Prüfung offen |
| 7 | | Erfundene Testnutzer anlegen | ⬜ offen |
| 8 | | Login (SMTP oder Passwort-Konten) | ⬜ offen |
| 9 | | Cron-Job gegen Pausieren | ⬜ offen |

---

## 1 · Entscheidung Backend und Supabase-Projekt (03.12.2026)

**Entscheidung:** Supabase Free, Region EU, statt lokaler Lösung (PocketBase) oder Firebase.

**Begründung:**
- „Keine Cloud“ im Interview = keine Kosten, kein Verbot (Kita nutzt bereits Stay Informed als Online-Dienst).
- Eintragen auf privaten Handys und von zu Hause ausdrücklich gewünscht → zentral erreichbarer Dienst nötig.
- Row Level Security (RLS) setzt „jeder sieht nur eigene Stunden, Leitung/Träger alle“ direkt in der Datenbank um.
- Relationale Datenbank (Postgres) eignet sich für Summen, Salden und Überträge besser als NoSQL (Firebase).
- Datenbedarf ~18 MB/Jahr bei 20 Beschäftigten → 500 MB Free-Limit reicht ~26 Jahre; Egress ~80 MB/Monat von 5 GB.

**Datenschutz (für Echtbetrieb):** AVV über die Supabase-DPA, die mit den Nutzungsbedingungen angenommen wird (DPA-Version vom 01.08.2026, kein Pro-Plan nötig). Kontoinhaber und Verantwortlicher wäre der Träger. Im Schulprojekt nur erfundene Daten → keine personenbezogenen Daten.

**Grenzen des Free-Tarifs:** Pausieren nach 1 Woche Inaktivität (→ Cron-Job, Schritt 9), keine automatischen Backups (→ monatlicher Ausdruck als Nachweis, optional CSV-Export), keine Verfügbarkeitsgarantie.

**Durchgeführt (Supabase-Dashboard):**
1. Neue Organisation „Kita Sonnenschein“ (Free) angelegt – getrennt von privaten Projekten, damit Teammitglieder nur dieses Projekt sehen und die spätere Übergabe an den Träger abgebildet ist.
2. Projekt angelegt mit:

| Einstellung | Wert | Grund |
|---|---|---|
| Organization | Kita Sonnenschein (Free) | Trennung, Übergabe an Träger |
| GitHub | carstennanninga/KitaSonnenschein | Schema als Code im Repo |
| Project name | Kita Sonnenschein | |
| Database password | generiert, im Passwort-Manager | nicht im Repo/Dokument |
| Region | Central EU (Frankfurt) | Daten in Deutschland |
| Enable Data API | an | Zugriff aus der App über supabase-js |
| Grant API access to new tables automatically | **aus** | Freigabe nur bewusst per `grant` in der Migration |
| Enable RLS on new tables automatically | **an** | keine Tabelle versehentlich offen |

**Ergebnis:** Projekt läuft (Free, Frankfurt).

---

## 2 · Erste Migration: Schema, RLS, Grants (03.12.2026)

**Datei:** `supabase/migrations/20261203121500_init_schema.sql`

**Tabellen:**

| Tabelle | Inhalt | Bezug |
|---|---|---|
| `mitarbeitende` | Person, Rolle (mitarbeitende/leitung/traeger), Startsaldo | Rollen, A15 |
| `arbeitsvertrag` | Grundzeit + VZ pro Woche, Urlaubsanspruch, gültig ab | Soll, A4, A15 |
| `dienstplan` | Kernzeiten je Wochentag, mehrere Blöcke pro Tag | Soll aus Dienstplan, A5 |
| `zeiteintraege` | frei eingetragene Zeiten (Kernzeit, VZ, Vertretung, Fortbildung) | freie Eintragung, A8, A10 |
| `abwesenheiten` | Urlaub, Krank, Entlastungstag, Freizeitausgleich (von–bis) | A1, A3 |
| `feiertage` | gelten für alle | A9 |
| `aenderungshistorie` | alt/neu als JSON, wer, wann – nur per Trigger | „sichtbar, was geändert wurde“, A14 |

**Designentscheidungen:**
- Pause wird nicht gespeichert, sondern in der Berechnung abgezogen (A6).
- Zeiten als `time`, Soll in Minuten → Anzeige h:mm in der App.
- Rollenprüfung über `security definer`-Funktionen (`ist_leitung()`, `darf_alle_sehen()`), damit RLS-Policies nicht rekursiv werden.
- Policies: Mitarbeitende verwalten nur eigene Zeiten/Abwesenheiten; Leitung sieht alles, pflegt Stammdaten, Feiertage und darf Abwesenheiten für alle buchen (Schließtage); Träger sieht alles, ändert nichts; ohne Login (`anon`) kein Zugriff.
- Zeiteinträge anderer Personen darf auch die Leitung nicht ändern (Interview: Beschäftigte tragen selbst nach).

**Test (lokal, PostgreSQL 16, Supabase-Umgebung nachgebildet):** Skripte in `docs/technik/rls-test/` (01 Stub → Migration → 02 Tests).

| Test | Erwartet | Ergebnis |
|---|---|---|
| T1 Mitarbeiterin sieht nur eigene Einträge | 1 | ✅ 1 |
| T2 Mitarbeiterin trägt für andere Person ein | Fehler | ✅ RLS-Fehler |
| T4 Mitarbeiterin ändert eigene Rolle | 0 Zeilen | ✅ 0 |
| T5 Direkter Schreibzugriff auf Historie | Fehler | ✅ permission denied |
| T6 Träger sieht alle / ändert nichts / kein Feiertag | 2 / 0 / Fehler | ✅ |
| T7 Leitung sieht alle, bucht Urlaub für andere, legt Feiertag an, ändert keine fremden Zeiten | 2 / OK / OK / 0 | ✅ |
| T8 Betroffene Person sieht Buchung der Leitung in eigener Historie | 1 | ✅ |
| T9 Ohne Login | Fehler | ✅ permission denied |
| T10 Rückwirkende Änderung in Historie mit alt/neu | 13:00 → 13:30 | ✅ |

**Ergebnis:** Migration läuft fehlerfrei, alle Rechte-Tests bestanden. Noch nicht in Supabase eingespielt (→ Schritt 6).

---

## 3 · Ayleen einladen
_offen_ – geplant: Organisation „Kita Sonnenschein“ → Team → Invite, Rolle **Developer** (zählt nicht gegen ihr eigenes Free-Kontingent, kein Zugriff auf Abrechnung/Organisationseinstellungen).

## 4 · Lokalen Ordner mit GitHub-Repo verbinden (03.12.2026)

Terminal:
```bash
cd ~/Workspace/private/kita-sonnenschein
git init -b main
git remote add origin git@github.com:carstennanninga/KitaSonnenschein.git
git fetch origin
```
**Ergebnis:** Repository initialisiert, Branch `main`, Remote `origin` → `git@github.com:carstennanninga/KitaSonnenschein.git` (geprüft in `.git/config`). Noch kein Commit.

## 5 · Supabase CLI initialisieren und Projekt verknüpfen

**5.1 Login (03.12.2026)** – Terminal im Projektordner:
```bash
supabase login
```
- Anmeldung im Browser bestätigt → Ausgabe „You are now logged in. Happy coding!“
- Der Zugriffs-Token der CLI liegt im **macOS-Schlüsselbund** (Eintrag „Supabase CLI“). macOS fragt beim ersten Zugriff nach dem Mac-Anmeldepasswort → „Immer erlauben“.
- Installierte Version: v3.1.0, Hinweis auf v3.5.0 → Update vor den nächsten Schritten.

**5.2 Update und Link (03.12.2026)**
```bash
brew upgrade supabase                          # 3.1.0 -> 3.5.0
supabase --version                             # 3.5.0
supabase link --project-ref jvwprdcjqudhqqsribsx
```
- Ausgabe Link: „Target: project jvwprdcjqudhqqsribsx · Finished supabase link.“
- Link legt Arbeitsdateien in `supabase/.temp/` an (u. a. `project-ref`, `linked-project.json`) – per `.gitignore` ausgeschlossen.
- Projekt-Referenz: `jvwprdcjqudhqqsribsx` (kein Geheimnis, steht auch in der Projekt-URL).

**Abweichung:** `supabase init` schlug zunächst fehl („Unexpected positional arguments“), weil hinter dem Befehl ein Kommentar mit `#` stand. Die zsh auf macOS wertet `#` im interaktiven Terminal standardmäßig **nicht** als Kommentar. → Befehle im Terminal ohne Kommentare ausführen.
Hinweis: CLI 3.5 legt die Konfiguration als `supabase/config.jsonc` an (ältere Versionen: `config.toml`).

**5.3 Init (03.12.2026)**
```bash
supabase init
```
- Ausgabe: „Finished supabase init.“ → `supabase/config.jsonc` angelegt.
- Hinweis der CLI auf den experimentellen lokalen Stack (`SUPABASE_EXPERIMENTAL_STACK=1 … --force`) bewusst **nicht** genutzt: lokale Entwicklung mit Docker ist für das Projekt nicht nötig, gearbeitet wird direkt gegen das Remote-Projekt.

**Erkenntnis CLI 3.5:** `supabase db push` zielt standardmäßig auf den **lokalen** Stack (127.0.0.1:54322, braucht Docker). Ein erster Testlauf `supabase db push --dry-run` scheiterte deshalb mit „ECONNREFUSED 127.0.0.1:54322“. Für das verknüpfte Projekt in der Cloud ist `--remote` nötig.

## 6 · Migration einspielen und prüfen

**6.1 Probelauf**
Versuch 1 (03.12.2026): `supabase db push --remote --dry-run`
- Ergebnis: Fehler „failed to connect as temp role … Connection terminated unexpectedly“ beim Verbindungsaufbau über den Pooler (`aws-0-eu-central-1.pooler.supabase.com`). Die CLI konnte sich nicht mit einer temporären Login-Rolle anmelden und verlangt das Datenbank-Passwort über `SUPABASE_DB_PASSWORD`.

Versuch 2 (03.12.2026): Passwort nur für die Terminal-Sitzung gesetzt (nicht in Historie/Datei):
```bash
read -s "SUPABASE_DB_PASSWORD?DB-Passwort: "
export SUPABASE_DB_PASSWORD
supabase db push --remote --dry-run
```
- Ergebnis (2×): „failed to connect … host=aws-0-eu-central-1.pooler.supabase.com … Connection timed out“.
- Geprüft: Pooler-Adresse aus `supabase/.temp/pooler-url` stimmt (`aws-0-eu-central-1.pooler.supabase.com:5432`, Postgres 17). Anmeldung ist also nicht das Problem, sondern die Verbindung kommt gar nicht zustande.
- Vermutung: Das Netzwerk blockiert ausgehende Datenbank-Ports (5432/6543).

Versuch 3 (03.12.2026): erneut `supabase db push --remote --dry-run`
- Diesmal wählte die CLI die **Direktverbindung** `db.jvwprdcjqudhqqsribsx.supabase.co` statt des Poolers.
- Ergebnis: „password authentication failed for user "postgres" (SQLSTATE 28P01)“.
- Bewertung: Die Verbindung zur Datenbank **steht** (der Server antwortet) – die Netzwerk-Vermutung ist damit für die Direktverbindung widerlegt. Ursache ist ein **falsches Passwort** in `SUPABASE_DB_PASSWORD` (vermutlich beim verdeckten Einfügen vertippt oder ein anderes Passwort kopiert).
- Nebenbei: Versehentlich eingefügte Terminal-Ausgaben wurden von der zsh als Befehle interpretiert („command not found“ u. Ä.) – ohne Auswirkungen.

Versuch 4 (03.12.2026): Variable geleert und Passwort neu eingegeben:
```bash
unset SUPABASE_DB_PASSWORD
read -s "SUPABASE_DB_PASSWORD?DB-Passwort: "
export SUPABASE_DB_PASSWORD
supabase db push --remote --dry-run
```
- Ergebnis: ✅ „Would push these migrations: • 20261203121500_init_schema.sql · Finished supabase db push.“
- Probelauf erfolgreich, genau die erwartete Migration steht an. Noch nichts eingespielt.

**6.2 Einspielen (03.12.2026)**
```bash
supabase db push --remote
supabase migration list --remote
```
- Bestätigung mit `Y`. Laut Carsten erfolgreich; `migration list` zeigt `20261203121500` lokal und remote. (Terminal-Ausgabe nicht gesichert.)

**6.3 Prüfung im Dashboard** – _offen_: Table Editor (7 Tabellen, RLS aktiv), Security Advisor
