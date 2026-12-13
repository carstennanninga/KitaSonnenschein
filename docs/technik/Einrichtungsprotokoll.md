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
| 6 | 03.12.2026 | Migration in Supabase einspielen und prüfen | ✅ erledigt (inkl. Sicherheitsnachbesserung) |
| 7 | | Erfundene Testnutzer anlegen | ⬜ offen |
| 8 | | Login (SMTP oder Passwort-Konten) | ⬜ offen |
| 9 | 10.12.2026 | Keepalive-Workflow gegen Pausieren (statt Cron-Job), main 40a1b47 | ✅ eingerichtet, Wirkung erst nach einer Woche prüfbar |
| 10 | 03.12.2026 | Claude-Code-Konfiguration (`.claude/`) für die Arbeit in VS Code | ✅ erledigt |
| 11 | 03.12.2026 | Frontend-Technologie entschieden (Vanilla JS, ES-Module, kein Build) | ✅ entschieden |
| 12 | 03.12.2026 | Hosting: Cloudflare-Verbindung zum privaten Repo steht (Klonen erfolgreich); erster Deploy schlug fehl, weil noch kein Frontend-Ordner existiert | 🟡 teilweise |
| 13 | 10.12.2026 | Node.js für Rechenkern-Tests geprüft (v26.5.1 vorhanden) | ✅ erledigt |
| 15 | 10.12.2026 | Rechenkern (AP 8) mit Tests in `web/js/` und `web/tests/` | ✅ Modul und Tests da, 51 von 51 Abnahmefällen grün |
| 16 | 10.12.2026 | Oberfläche Mitarbeitende und Leitung (AP 9, AP 10) in `web/`, Migrationen für `service_role` und Hinweisgrenze | 🟡 gebaut, lokal im Demo-Modus geprüft, Handtest mit Anmeldung offen |
| 14 | 03.12.2026 | Git-Push über SSH-Port 443 eingerichtet (Port 22 im Netz blockiert) | ✅ erledigt |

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
**Ergebnis:** Repository initialisiert, Branch `main`, Remote `origin` → `git@github.com:carstennanninga/KitaSonnenschein.git` (geprüft in `.git/config`; Push läuft über den SSH-Alias `github.com-private` für das private GitHub-Konto).
- `docs/aufgabe/` (Material der Lehrkraft) per `.gitignore` vom Repo ausgeschlossen.

**Erster Commit (03.12.2026):** `8439d35` „AP 7: Supabase-Setup, initiales Schema mit RLS, Einrichtungsprotokoll“ – 10 Dateien (u. a. Migration, `supabase/config.jsonc`, Protokoll, RLS-Tests, Planung).
- `git push -u origin main` abgelehnt (non-fast-forward): Das GitHub-Repo enthielt bereits eigene Commits (beim Anlegen erzeugt). → Zusammengeführt mit `git pull --no-rebase origin main --allow-unrelated-histories`: Merge ohne Konflikt, vom Remote kam nur `README.md` (1 Zeile).
- `git push -u origin main` (03.12.2026): ✅ `97626cb..35426da main -> main`, `main` verfolgt jetzt `origin/main`.
- GitHub-Integration geprüft (Dashboard → Project Settings → Integrations → GitHub, 03.12.2026):

| Einstellung | Wert |
|---|---|
| GitHub repository | carstennanninga/KitaSonnenschein (verbunden) |
| Working directory | `.` (Repo-Wurzel, enthält `supabase/`) |
| Deploy to production | **aus** |
| Branching / Preview-Branches | nur Pro-Plan, nicht genutzt |

- **Nachtrag Push-Weg (03.12.2026):** Ein Push per SSH auf Port 22 scheiterte mit Timeout (`ssh: connect to host github.com port 22: Operation timed out`), auch über den Alias `github.com-private`. Der SSH-Test auf `ssh.github.com:443` mit dem vorhandenen Key `~/.ssh/id_ed25519_github_private` war erfolgreich („successfully authenticated“). Bei Carsten ist ein Push per HTTPS einmalig gelungen (`640ac93`). Dauerhaft eingerichtet: Eintrag `github.com-private` in `~/.ssh/config` mit `HostName ssh.github.com` und `Port 443`; `origin` zeigt auf `git@github.com-private:carstennanninga/KitaSonnenschein.git`. Prüfung: `git ls-remote origin main` liefert den aktuellen Stand. Kein neuer Key angelegt, weil der vorhandene bereits funktioniert. (`gh ssh-key` bräuchte den Scope `admin:public_key`, der fehlt.)
- **Entscheidung:** „Deploy to production“ bleibt **aus**. Migrationen werden ausschließlich per CLI ausgerollt (`supabase db push --remote`, vorher immer `--dry-run`). So gibt es genau einen, kontrollierten und dokumentierten Weg; ein Push auf `main` verändert die Datenbank nicht. Der Push vom 03.12.2026 hat daher nichts ausgerollt.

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

**6.3 Prüfung im Dashboard (03.12.2026)**
- **Table Editor:** alle 7 Tabellen im Schema `public` vorhanden (`abwesenheiten`, `aenderungshistorie`, `arbeitsvertrag`, `dienstplan`, `feiertage`, `mitarbeitende`, `zeiteintraege`), alle leer. Globus-Symbol = über die Data API erreichbar (durch die `grant`-Befehle). Beispiel `abwesenheiten`: 4 RLS-Policies (lesen, anlegen, ändern, löschen) – entspricht der Migration.
- **Security Advisor:** 0 Errors, **5 Warnings**, 0 Info.

| Warnung | Funktion | Bewertung | Maßnahme |
|---|---|---|---|
| Signed-In Users Can Execute SECURITY DEFINER Function | `public.aktuelle_rolle()` | über `/rest/v1/rpc` aufrufbar; verrät nur die eigene Rolle, trotzdem unnötig offen | in Schema `private`, Aufrufrecht für Nutzer entzogen |
| … | `public.ist_leitung()` | von RLS-Policies benötigt, aber nicht als API-Endpunkt | in Schema `private` (nicht über Data API veröffentlicht) |
| … | `public.darf_alle_sehen()` | wie oben | in Schema `private` |
| Public / Signed-In Users Can Execute SECURITY DEFINER Function (2×) | `public.rls_auto_enable()` | von Supabase für „RLS automatisch aktivieren“ angelegt, nur als Event-Trigger gedacht | Aufrufrecht für `public`, `anon`, `authenticated` entzogen |

**6.4 Migration 2: Sicherheitsnachbesserung (03.12.2026)**
**Datei:** `supabase/migrations/20261203130000_sicherheit_hilfsfunktionen.sql`
- Schema `private` angelegt (wird nicht über die Data API veröffentlicht), `usage` nur für `authenticated`.
- `aktuelle_rolle`, `ist_leitung`, `darf_alle_sehen` per `alter function … set schema private` verschoben. Die RLS-Policies verweisen intern auf die Funktion und zeigen danach automatisch `private.ist_leitung()` bzw. `private.darf_alle_sehen()`.
- Funktionsrümpfe von `ist_leitung`/`darf_alle_sehen` neu angelegt (sie riefen `public.aktuelle_rolle()` per Namen auf).
- `aktuelle_rolle()` ist nur noch intern aufrufbar; `ist_leitung()`/`darf_alle_sehen()` nur für `authenticated` (für die Policies nötig).
- `public.rls_auto_enable()`: Aufrufrecht entzogen (nur wenn vorhanden).

**Lokaler Test (PostgreSQL 16):** Migration 1 + 2 fehlerfrei. Rechte geprüft: `aktuelle_rolle` authenticated ✗ / anon ✗; `ist_leitung`, `darf_alle_sehen` authenticated ✓ / anon ✗; `rls_auto_enable` ✗ / ✗. Alle Tests T1–T10 unverändert bestanden, neu **T11**: direkter Aufruf von `private.aktuelle_rolle()` → ✅ permission denied.

**6.5 Migration 2 einspielen (03.12.2026)**
```bash
supabase db push --remote --dry-run
supabase db push --remote
```
- Laut Carsten erfolgreich eingespielt. (Terminal-Ausgabe nicht gesichert.)
- **Security Advisor → Refresh:** ✅ alle 5 Warnungen verschwunden.

**Ergebnis Schritt 6:** Datenbankschema mit RLS liegt in Supabase (Migrationen `20261203121500_init_schema` und `20261203130000_sicherheit_hilfsfunktionen`), Security Advisor ohne Fehler und Warnungen.

---

## 10 · Claude-Code-Konfiguration für VS Code (03.12.2026)

Für die weitere Umsetzung in VS Code mit Claude Code wurde ein Ordner `.claude/` angelegt. Er enthält Projektwissen, Regeln und Befehle, damit der KI-Assistent die Entscheidungen dieses Protokolls kennt und einhält.

| Datei | Inhalt |
|---|---|
| `.claude/CLAUDE.md` | Projektüberblick, Team und Zuständigkeiten, Technik, Stand, Arbeitsweise |
| `.claude/rules/rechenregeln.md` | fachliche Rechenregeln aus Interview und Annahmen A1–A15 |
| `.claude/rules/datenbank.md` | Regeln für Migrationen, RLS, Grants, Ausrollen per CLI (gilt für `supabase/**`) |
| `.claude/rules/sicherheit-datenschutz.md` | Geheimnisse, erfundene Daten, Schlüssel |
| `.claude/rules/dokumentation.md` | Protokollpflicht, KI-Nutzung, Commits, Sprache |
| `.claude/settings.json` | Berechtigungen: Lesen von `.env` gesperrt, Ausrollen/Pushen nur nach Rückfrage |
| `.claude/commands/*.md` | Befehle `/protokoll`, `/neue-migration`, `/status` |

Zusätzlich angelegt: `docs/KI-Nutzung.md` (Nachweis der KI-Nutzung für die Kurzdoku, Aufgabe 5).

---

## 11 · Entscheidung Frontend-Technologie (03.12.2026)

**Entscheidung:** Vanilla JavaScript mit ES-Modulen, ohne Framework und ohne Build-Schritt. `supabase-js` wird als Datenzugriff eingebunden. Der Rechenkern liegt als reine Funktionen in eigenen Modul-Dateien und wird mit dem Node-Testrunner geprüft.

**Vorgeschlagene Ordnerstruktur (noch nicht angelegt):** `web/` für die Oberfläche, `web/js/rechenkern.js` für die reinen Rechenfunktionen, `web/tests/` für die Tests.

**Begründung:**
- Zeitbudget: Carsten hat rund 7,25 h Arbeit plus 2,25 h Puffer je Person. Ein Framework mit Build-Schritt würde Einrichtung und Fehlersuche zusätzlich kosten, vor allem bis M1 (nach Std 2) und M2 (nach Std 4).
- Lehrkraft-Leitsatz „einfache, zuverlässig rechnende Lösung“: weniger bewegliche Teile, weniger Fehlerquellen.
- Supabase liefert Daten und Rechte (RLS). Ein Framework würde daran nichts ändern.
- Mobile Bedienung (AP 6) ist mit CSS und großen Schaltflächen ohne Framework machbar. Die Druckansicht läuft über `@media print`.
- Übergabe an den Träger: Der Code ist ohne Toolchain lesbar und lauffähig.
- Carsten nutzt React und Svelte bereits viel. Das Framework wurde trotzdem bewusst nicht gewählt, um das Setup-Risiko im Projekt niedrig zu halten.

**Verworfene Optionen:**
- React + Vite + TypeScript: Setup und Build-Kette zu aufwendig für das Zeitbudget.
- Svelte oder Vue + Vite: ebenfalls Build-Schritt, geringerer Nutzen gegenüber dem Aufwand.
- Low-Code (Glide, AppSheet, Softr): Rechenlogik und Rollen mit RLS nicht abbildbar, Free-Limits.

**Konsequenzen:**
- Zustand (Auswahl Woche, Person) wird von Hand gehalten.
- Datenstrukturen werden über zentrale Feldnamen und die Rechenkern-Tests abgesichert.
- `supabase-js` in fester Version einbinden oder lokal ablegen (keine ungeprüfte Versionsänderung über CDN).

**Hosting (Recherche 03.12.2026, Websuche, nicht im Dashboard geprüft):**
- **GitHub Pages:** Für private Repos ist ein kostenpflichtiger Plan nötig (GitHub Pro oder höher). Laut [GitHub-Planübersicht](https://docs.github.com/en/get-started/learning-about-github/githubs-plans) ist Pages im Free-Konto nur für öffentliche Repos verfügbar. Ausgeschlossen.
- **Cloudflare Pages (Free):** Laut [Cloudflare-Limits](https://developers.cloudflare.com/pages/platform/limits) 500 Builds pro Monat und 1 gleichzeitiger Build, Build-Timeout 20 min. Die Suche ergab keine Einschränkung für private Repos, bestätigt ist das aber nicht. Die Limits betreffen Builds, die bei dieser App kaum anfallen, weil es keinen Build-Schritt gibt.
- **Entscheidung:** Cloudflare Pages wird genutzt, das Repo bleibt **privat**. Ein öffentliches Repo wurde geprüft und verworfen: Namen in `.claude/CLAUDE.md`, Commit-E-Mail in der Historie, Ayleens Arbeitsplan-PDF und Interview-Auszüge in der Projektnotiz (Zustimmung und Schulvorgabe nicht geklärt).
- **Erster Deploy in Cloudflare (03.12.2026, Log laut Carsten eingefügt):**
  - Verbindung zum privaten Repo: ✅ „Cloning repository…“ erfolgreich.
  - Deploy-Befehl war `npx wrangler deploy` (Standard der Workers-Builds). Fehler: „Could not detect a directory containing static files (e.g. html, css and js)“.
  - Ursache: Im Repo gibt es noch keinen Frontend-Ordner (`web/`). Der Fehler ist erwartet, solange die Oberfläche fehlt.
  - Gewählt: Weg 1, `wrangler.jsonc` im Root mit `assets.directory = "./web"`. Angelegt (nicht committet): `web/index.html` als Platzhalter, `wrangler.jsonc`.
  - Commit `640ac93`, Push nach GitHub ✅. Der Cloudflare-Deploy ist laut Carsten (03.12.2026, 14:02) durchgelaufen. Die Build-Ausgabe ist nicht gesichert.
  - Worker im Dashboard heißt `kitasonnenschein` (Abweichung zum Namen in `wrangler.jsonc`, dort auf `kitasonnenschein` angeglichen, noch nicht committet). workers.dev-URL zunächst deaktiviert, Schalter von Carsten eingeschaltet.
  - **Live-Prüfung (03.12.2026, 14:14):** `https://kitasonnenschein.carstennanninga.workers.dev/` → HTTP 200, `text/html`, Platzhalterseite ausgeliefert. Vorher (14:13) 404 mit „error code: 1042“, also vermutlich Verbreitungsverzögerung nach dem Einschalten.
  - Offen: Commit der Namensänderung in `wrangler.jsonc` (und dieses Protokoll), danach Push und erneuter Deploy.
- **Offen:** Free-Konto ohne Zahlungsmittel (nicht geprüft).
- **Alternative:** Netlify (Free) wurde nicht geprüft.

Nach der Einrichtung: Site-URL und Redirect-URLs in den Supabase-Auth-Einstellungen eintragen.

**Node.js (Punkt 13, geprüft 10.12.2026):** `node --version` → `v26.5.1`. Damit läuft der eingebaute Testrunner `node --test`, es ist nichts zu installieren.

**Ergebnis:** Technologie festgelegt, Node.js vorhanden, Hosting offen.

---

## 15 · Rechenkern AP 8 (10.12.2026)

**Aufbau** (Ordnerkonvention aus Abschnitt 11):

| Datei | Inhalt |
|---|---|
| `web/js/rechenkern.js` | reine Funktionen, keine Abhängigkeiten, ES-Modul (Browser und Node) |
| `web/tests/rechenkern.test.js` | Tests mit `node:test`, Beschreibungen auf Deutsch |
| `package.json` | nur `"type": "module"` und das Skript `npm test`, keine Pakete |

Intern **ganze Ticks** (Felder `…Tick`), 1 Tick = 1/420 s. 420 ist das kgV von 1 bis 7, daher ist Wochensoll ÷ n für jede Zahl von 1 bis 7 Diensttagen eine ganze Zahl (27:30 ÷ 7 = 3:55:42,857… s exakt). Es wird beim Rechnen nie gerundet, Summen über Tag, Woche, Monat und Übertrag driften nicht. Gerundet wird nur in `formatDauer` (ganze Sekunden, halb auf). Minuten aus der Datenbank werden beim Eintritt umgerechnet. Mo–So sind normale Tage: Ist zählt voll mit Pausenregel, Soll gibt es nur an Dienstplan-Tagen; `Number` reicht bis 2^53 Ticks (rund 600 Mio. Stunden). Daten als `YYYY-MM-DD`, Uhrzeiten als `HH:MM` (auch `HH:MM:SS` aus Postgres). Die Eingabe hat die Form der Tabellen aus der Migration (`arbeitsvertrag`, `dienstplan`, `zeiteintraege`, `abwesenheiten`, `feiertage`).

| Funktion | Zweck | Annahme |
|---|---|---|
| `tagessoll(grundzeitMin, vzMin, arbeitstage)` | (Grundzeit + VZ) ÷ Arbeitstage, exakt in Ticks (27:30 ÷ 4 = 6:52:30) | A4, A5, A16 |
| `sollAm(datum, daten)` | Soll des Tages aus Vertrag und Dienstplan, an dienstfreien Tagen 0 | A5, A9 |
| `istAusEintraegen(eintraege)` | Ist eines Tages; Lücken = Pause; > 6 h → 30 min, > 9 h → 45 min, nur die fehlende Differenz wird abgezogen | A6 |
| `tagesBilanz(datum, daten)` | Soll, Ist, Gutschrift, Saldo; Urlaub/Krank/Entlastungstag/Feiertag schreiben das Tagessoll gut (einmal pro Tag, nur an Diensttagen); Freizeitausgleich nicht | A3, A9 |
| `wochenSaldo`, `monatsSaldo` | Summe der Tagessalden (Woche Mo–So, Kalendermonat); mit `{ bis: Stichtag }` Soll, Ist und Saldo nur bis einschließlich Stichtag (der Stichtag wird übergeben, der Kern liest keine Uhr) | A19 |
| `uebertrag(bisDatum, {startsaldoMin, startdatum}, daten)` | Startsaldo + alle Tagessalden ab Startdatum, immer neu gerechnet | A14, A15 |
| `hinweisPlus(saldoSek, grenzeMin = 2400)` | Hinweis, wenn Saldo ≥ Grenze; Grenze von der Leitung einstellbar, Vorgabe 40 h | A18 |
| `resturlaub(jahr, anspruchTage, daten)` | Anspruch − Urlaubstage des Jahres (nur `urlaub`, nur Diensttage, nicht an Feiertagen) | |
| `formatDauer`, `formatSaldo`, `parseDauer` | Anzeige `h:mm` (mit `:ss`, nur wenn nicht glatt; gerundet auf ganze Sekunden), negativ mit „−“ (z. B. `−0:36`); `formatSaldo` setzt bei Plus ein „+“ | |

Festlegungen ohne eigene Annahme (zur Prüfung): Fortbildung ist ein normaler Zeiteintrag und läuft durch die Pausenregel; überlappende Einträge werden zusammengelegt; Einträge an Tagen mit Gutschrift (z. B. Arbeit am Feiertag) zählen zusätzlich.

**Tests starten** (im Repo-Ordner, keine Installation nötig):
```bash
npm test
# oder direkt
node --test "web/tests/*.test.js"
```
Hinweis: Node 26 nimmt bei `node --test` keinen Ordner mehr, sondern Dateien oder ein Glob-Muster.

**Stand (10.12.2026):** 112 Tests, 112 grün, 0 rot, 0 offen. Davon sind 51 Abnahmetests aus `docs/analyse/testfaelle.json` (Ayleen, T-01 bis T-51), Erwartungswerte unverändert übernommen, alle grün. Die Datei wird über `TESTFAELLE_PFAD`, `docs/analyse/` im Repo oder den Worktree des Anforderungs-Chats gefunden; fehlt sie, wird der Block übersprungen.

---

## 16 · Oberfläche AP 9 und AP 10 (10.12.2026)

**Grundlage:** abgenommener Entwurf `docs/entwurf/ui-entwurf.html`. Vanilla JavaScript mit ES-Modulen, kein Build-Schritt (Abschnitt 11). Die gesamte Rechnung kommt aus `web/js/rechenkern.js`; die Oberfläche wählt nur Zeitraum und Stichtag und formatiert.

**Aufbau `web/`**

| Datei | Aufgabe |
|---|---|
| `index.html`, `css/app.css` | Gerüst, Hell/Dunkel nach Systemeinstellung, Tippflächen ab 44 px, Schrift ab 16 px, feste Plätze für Meldungen und Listen |
| `js/config.js` | Projekt-URL und öffentlicher (anon/publishable) Schlüssel. **Der Schlüssel muss dort noch eingetragen werden.** Der `service_role`-Key gehört nie hierher |
| `js/api.js` | einziges Modul mit Netzzugriff: Auth (Passwort-Anmeldung, Token erneuern) und PostgREST über `fetch`, mit Seitenabruf über 1000 Zeilen. **Abweichung von Abschnitt 11:** kein `supabase-js`, weil ohne Rückfrage nichts hinzugefügt wird. Ein Tausch betrifft nur `api.js` und `demo-api.js` |
| `js/daten.js` | Tabellen laden und speichern (Tag, Stammdaten, Hinweisgrenze, Feiertage) |
| `js/modelle.js` | Ansichtsmodelle: ruft `rechenkern.js` auf, keine eigene Rechnung |
| `js/logik.js` | Datum, Eingaben (h:mm, nie Dezimalzahlen), Prüfungen, Änderungspläne, Historientexte |
| `js/ansicht-tag.js`, `-woche.js`, `-monat.js`, `-leitung.js`, `druck.js` | Bildschirme: Tageseintrag, Woche Mo–So mit „Soll bis heute“, Monat mit Saldo/Übertrag/Resturlaub/Hinweis, Liste/Stammdaten/Historie/Feiertage, Monatsbogen als Druckansicht |
| `js/demo-api.js` | erfundene Daten im Speicher, nur zum lokalen Ausprobieren |
| `js/app.js` | Anmeldung, Reiter je Rolle |

**Rollen:** Mitarbeitende: Tag, Woche, Monat. Leitung: zusätzlich „Beschäftigte“ (Liste mit Saldo, Hinweisgrenze, Stammdaten, Historie, Woche/Monat je Person, Feiertage). Träger: nur „Beschäftigte“, alle Eingaben gesperrt; die Sperre in der Datenbank sichert RLS.

**Lokal starten** (kein Build, keine Installation):
```bash
cd web && python3 -m http.server 8765
```
Dann `http://localhost:8765/`. Für die echte Anmeldung vorher den öffentlichen Schlüssel in `web/js/config.js` eintragen. Ohne Anmeldung, mit erfundenen Daten: `http://localhost:8765/?demo=mitarbeitende`, `?demo=leitung` oder `?demo=traeger` (nur auf localhost; `&heute=2026-12-10` setzt das Datum fest).

**Migrationen (am 10.12.2026 eingespielt, siehe unten):**
- `20261210120000_service_role_grants.sql`: `select, insert, update` auf `public.mitarbeitende` für `service_role`, damit `scripts/testnutzer-anlegen.mjs` die Profile eintragen kann.
- `20261210120500_einstellungen.sql`: Tabelle `einstellungen` mit einer Zeile (Hinweisgrenze, Vorgabe 40:00), lesbar für alle Angemeldeten, änderbar nur für die Leitung. Ohne sie zeigt die App die Vorgabe 40:00 und kann sie nicht speichern.

**Einspielen der Migrationen (10.12.2026):** Die Supabase-CLI kam auch über den Handy-Hotspot nicht durch. Der Pooler auf Port 5432 lief in einen Timeout, ebenso die Direktverbindung, die nur über IPv6 erreichbar ist. Deshalb hat Carsten beide Migrationen am 10.12.2026 über den SQL-Editor eingespielt und `20261210120000` sowie `20261210120500` in `supabase_migrations.schema_migrations` eingetragen. Ein `supabase db push --remote --dry-run` wurde dadurch nicht ausgeführt. Danach lief `scripts/testnutzer-anlegen.mjs`: Die Profile für Leitung, Mitarbeitende und Träger sind eingetragen.

**Getestet (10.12.2026):** `npm test`: 145 Tests, 145 grün (112 Rechenkern, 33 Oberfläche: Eingaben, Datum, Zeitblöcke, Änderungspläne, Historientexte, Ansichtsmodelle, Speichern über die Demo-Schnittstelle, API-Client mit ersetztem `fetch`). Im Demo-Modus im Browser (Handy-Breite, dunkel) für alle drei Rollen durchgeklickt: Tag bestätigen, auf Urlaub umstellen, Woche, Monat, Liste, Stammdaten speichern, Hinweisgrenze ändern, Druckansicht, Träger gesperrt. Keine Konsolenfehler. **Nicht getestet:** Anmeldung und alle Zugriffe auf Supabase (RLS, Historie-Trigger, echte Antworten der Data API), Drucken als PDF, Safari/Firefox, Tablet/PC-Breite.

**Festlegungen und Abweichungen vom Entwurf**
- Tage ohne Eintrag an Diensttagen stehen als „offen“ und zählen mit Ist 0:00 als Minus (wie im Rechenkern). Der Entwurf nahm offene Tage aus der Summe. So stimmen Woche, Monat und Übertrag überein.
- „Freizeitausgleich“ ist zusätzlich in „Art des Tages“ (F-07). „Feiertag“ ist nur wählbar, wenn die Leitung den Tag als Feiertag angelegt hat.
- Wer einen Tag auf Urlaub, Krank, Entlastungstag, Freizeitausgleich oder Feiertag stellt, löscht damit die Zeiteinträge des Tages (die Änderungshistorie behält sie).
- Stammdaten: zusätzlich „Startdatum“. Ändert die Leitung die Arbeitstage, bekommen neue Tage die Kernzeit des ersten bisherigen Diensttags; ein Kernzeiten-Editor gehört nicht zu AP 10.
- Gestrichen (Entscheidung Carsten, 10.12.2026, siehe Anforderungsanalyse F-25): CSV-Export und Passwort-Zurücksetzen.
- Nicht gebaut (bleiben Anforderungen): Schließzeiten für alle (F-21), Änderungshistorie für Mitarbeitende (F-20).

---

## 17 · AP 11 Live-Prüfung 10.12.2026

**Wann und wie:** 10.12.2026, 10:20–10:45, in der echten App im Browser, alle drei Rollen echt angemeldet, nur erfundene Daten. Zusätzlich hat Carsten am selben Tag auf dem iPhone (Safari, iOS) geprüft.

| Prüfpunkt | Ergebnis |
|---|---|
| Anmeldung und Zugriffsregeln (RLS, P-01, P-02, P-04) | ✓ Leitung sieht alle. Mitarbeitende sehen nur eigene Daten (Anfragen nur mit eigener ID, kein Reiter „Beschäftigte“). Träger nur lesen: alle Felder und Knöpfe gesperrt, 0 freie Eingaben |
| Konsole und Netz | ✓ keine Konsolenfehler, keine Anfragen mit Status ≥ 400 |
| Rechenwerte in allen Rollen | ✓ u. a. Tagessoll 5:45 und 5:24, Pause −0:30 bei 8–15, geteilter Dienst 8:00, Urlaub 5:45, rückwirkende Einträge ändern den Übertrag, Resturlaub, Hinweisgrenze 20:00 und 40:00, Feiertag anlegen und löschen |
| Änderungshistorie Leitung (P-05) | ✓ Stammdaten-Historie sichtbar. Historie für Mitarbeitende (F-20) wird gebaut, Prüfung danach |
| Monatsbogen (P-06) | ✓ Vorschau. Die Spalte „+/−“ war bei 375 px abgeschnitten, behoben in b64813e. Echter Druckdialog und PDF nicht ausgelöst: **[Carsten prüft]** |
| Safari auf dem iPhone (P-07) | ✓ Layoutpunkte gefunden (Bottom-Navigation, Zeitfelder, Fokusrand, Scrollen beim Reiterwechsel, Sticky-Kopf) und behoben in c6692f0, 80cf153, 8f88540 |
| Firefox, Tablet | nicht geprüft |
| F-21 Schließzeiten, F-27 Vorbelegung (P-11) | zum Zeitpunkt der Prüfung im Bau, danach gebaut und live, siehe Abschnitt 18 |
| F-03 Eingabeprüfung in der Datenbank, Gegen Pausieren (NF-10) | F-03: **[Carsten prüft]**; Pausieren: Keepalive-Workflow, siehe Abschnitt 18 |

**Weitere Funde und Behebung:** eigenes Profil nach dem Speichern (ca1d13d), Anzeige „1 Tag“ (58612a5), Info-Knöpfe auf 44 px, Feiertag-„×“ und Querscrollen (b64813e).

---

## 18 · F-20, F-21, F-27 nach AP 11 (10.12.2026)

**Stand:** gebaut auf Branch `feat/oberflaechen` und auf origin gesichert, Automatiktests 167 von 167 grün. **Migration am 10.12.2026 um 14:04 eingespielt (Carsten). Live seit 10.12.2026 14:05, main `40a1b47`, Hash-Abgleich bestanden.**

| Anforderung | Umsetzung | Commit |
|---|---|---|
| F-27 Dienstzeiten je Arbeitstag | In den Stammdaten je aktivem Tag „von–bis“ (48 px), Hinweis „Leer lassen, wenn der Tag keine feste Dienstzeit hat“. Kein automatischer Dienstplan 08–12 mehr. Ohne Zeiten keine Vorbelegung und kein „Wie geplant bestätigen“ (das Soll bleibt). Prüfung: nur ein Feld oder Ende vor Beginn gibt eine Meldung. Der Dienstplan wird nur bei Änderung neu geschrieben, ab „Gültig ab“; die Historie zeigt die Dienstzeiten | 2f5d2be |
| F-20 Historie für Mitarbeitende | Reiter „Monat“, Karte „Änderungshistorie“ (Meine Einträge / Stammdaten), nur lesen. Fremdänderungen „(Leitung)“, eigene „(von dir)“. Policy `aenderungshistorie_lesen`, Test: nur die eigene Historie | b5e73c2 |
| F-21 Schließzeiten | Leitungsansicht unter „Feiertage“: Von, Bis, „Als Urlaub / Freizeitausgleich“, „Für alle eintragen“ (alle aktiven Mitarbeitenden und die Leitung, nicht der Träger), zweistufige Bestätigung. Vorhandene Abwesenheiten im Zeitraum werden ersetzt, gekürzt oder geteilt, gleiche Art bereits gebucht: keine Änderung. Zeiteinträge bleiben. Bei Teilfehler erscheint eine Namensliste, erneutes Tippen holt die Fehlenden nach | d089ed4 |

**Migration:** `20261210160000_dienstplan_zeiten_optional` (Spalten `beginn` und `ende` im Dienstplan nullable), Commit f5e600c. Von Carsten per SQL-Editor eingespielt, 10.12.2026 um 14:04. Das Demo-Skript passt nach F-27 unverändert; der Trockenlauf gegen die echte DB fand nichts zu tun, die Zielwerte aus Drehbuch 6.1 sind nachgerechnet (Svenja +5:18 / Übertrag +17:48, Tom +40:00 mit Hinweis, Hanna 0:00, Mira 0:00).

**Weitere Änderungen in main 40a1b47:**
- Monatsbogen passt auf eine A4-Seite im Hochformat (ce944cd).
- Keepalive-Workflow gegen das Pausieren des Free-Tarifs (40a1b47): läuft täglich (vorher alle 3 Tage; der geplante Lauf blieb aus, deshalb am 13.12. auf täglich umgestellt), nutzt nur den Publishable Key, die Antworten 401 und 42501 zählen als Erfolg. Das ersetzt den geplanten Cron-Job (Schritt 9); die Wirkung ist erst nach einer Woche ohne Nutzung nachweisbar.

**Grenzen (für die Kurzdoku):** keine Liste gebuchter Schließzeiten, kein „Rückgängig für alle“ (nur je Person über den Tag).

---

## 19 · Ausbau F-28 bis F-38 (10.12.2026)

**Stand:** F-28 und F-29 sind live seit 10.12.2026 14:18 (Commits b489e95, 444dccb, 8f3825b). F-30 bis F-38 sind geplant, Stand folgt. Ziel laut Hauptchat: Freitag Abend fertig, Samstag 12:00 Freeze für das Video. Die Stunden stammen aus Ayleens Anteil (krankheitsbedingt frei). Quelle jeweils: Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview.

| Anforderung | Inhalt | Prüfung | Bereich | Stand |
|---|---|---|---|---|
| F-28 | Schließzeit ändern und löschen | P-12 | Oberfläche | live 14:18 |
| F-29 | Feiertage für ein Jahr vorschlagen, Leitung übernimmt | P-13 | Oberfläche | live 14:18 |
| F-30 | Passwort neu setzen ohne E-Mail (Startpasswort, Person wählt eigenes) | P-14 | Konten | gebaut (ee9dd3f, 64a5c6e), noch nicht auf main |
| F-31 | Konten in der App anlegen und sperren, Startpasswort einmal sichtbar, serverseitig | P-15 | Konten | gebaut (ee9dd3f, 64a5c6e), noch nicht auf main |
| F-32 | Austrittsdatum (letzter Arbeitstag, danach kein Soll, Endsaldo fest) | P-16 | Rechenkern | live seit 10.12.2026 14:37 (d333d55) |
| F-33 | Offene Tage sichtbar („N Tage noch offen“, Zahl je Person für die Leitung) | P-17 | Rechenkern | live seit 10.12.2026 14:37 (d333d55) |
| F-34 | Resturlaub über den Jahreswechsel (verfällt am 31.03., einstellbar) | P-18 | Rechenkern | live seit 10.12.2026 14:37 (d333d55) |
| F-35 | Anmeldeseite als kleine Landingpage | P-19 | Web | live (6317821) |
| F-36 | Öffentliches Widget „Öffnungszeiten und Ausfälle“ per iframe (`widget.html`, Beispielseite `widget-beispiel.html`; die App selbst ist nicht einbettbar) | P-20 | Web | live (6317821) |
| F-37 | Leitung bucht Abwesenheit für eine Person (auch ohne Login) | P-21 | Oberfläche | gebaut, main 88cc7db |
| F-38 | Abwesenheit als Zeitraum von–bis | P-22 | Oberfläche | gebaut, main c067528 |

**Migrationen (von Carsten am 10.12.2026 um 14:36 eingespielt):** `20261210170500_rechenkern_luecken` (Spalten `mitarbeitende.austritt`, `einstellungen.urlaub_verfall_stichtag`), `20261210173000_oeffentliche_oeffnungszeiten`. Der Keepalive-Workflow fragt jetzt `oeffnungszeiten` ab (nur HTTP 200 zählt). Neue Annahmen A24 (bestätigt) und A25.

**Weitere Live-Änderungen:** 924c1ef (Fix: nach dem Speichern in der Leitungsansicht blieben Reiter Woche/Monat und Schließzeiten-Knöpfe tot, TypeError `ctx.alle` null; jetzt über `neuRendern(ctx)`; Browser-Ablauftest `web/tests/leitung-ablauf.mjs`, 13 Schritte, `npm run test:browser`).

**F-30/F-31 (Konten):** gebaut, noch nicht auf main: ee9dd3f (Edge Function „konten“), 64a5c6e (UI), keine Migration, Kennzeichen `app_metadata.muss_passwort_aendern`. Bereitstellung durch Carsten im Supabase-Dashboard (Edge Functions → Deploy a new function → Via Editor, Name „konten“, Code aus `supabase/functions/konten/index.ts`, Verify JWT aus, weil die Function das Token selbst prüft, keine Secrets). UI: „+ Neue Person anlegen“ (Vorname, Nachname, E-Mail, Rolle) → Karte mit 12-stelligem Startpasswort in Vierergruppen, „Kopieren“, „nur jetzt sichtbar“ → „Weiter zu den Stammdaten“; Reiter „Konto“ (Benutzername, Status, „Neues Startpasswort setzen“, Sperren/Entsperren, eigenes Konto nicht sperrbar); Erstanmeldung „Eigenes Passwort wählen“ (mind. 10 Zeichen); freiwillig Avatar → „Passwort ändern“. Grenzen: Pflichtwechsel nur im Browser erzwungen (nicht per RLS); Träger-Konten nicht in der Personenliste; ein gesperrtes Konto behält ein ausgestelltes Token bis zu 1 h.

**Entscheidung F-30:** ohne E-Mail, weil Supabase Free nur an Projektmitglieder mailt.

**Umsetzung, Commits, Migrationen, Tests, Live-Stand:** folgen.
