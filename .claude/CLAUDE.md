# Kita Sonnenschein – Digitale Arbeitszeiterfassung

Berufsschul-Teamprojekt (LF10a / LF11a, Klasse WIT3, Lehrkraft Dr.-Ing. Smit, Schuljahr 2026/27).
Auftrag: Aus einem Kundeninterview Anforderungen ableiten, eine **lauffähige App** bauen, ein **Produktvideo (max. 4:00)** und eine **Kurzdoku (max. 2 Seiten)** abgeben. Kunde ist die fiktive Kita „Sonnenschein“ (14–16 Beschäftigte gleichzeitig, Leitung Frau Berends).

**Leitsatz der Lehrkraft:** Eine einfache, zuverlässig rechnende Lösung ist besser als eine große, unvollständige. Muss-Anforderungen zuerst.

## Sprache und Stil
- Antworten, Code-Kommentare, Commit-Nachrichten und Doku auf **Deutsch**.
- Bezeichner in Datenbank und Code deutsch und ohne Umlaute (`zeiteintraege`, `mitarbeiter_id`).
- Kurz und direkt antworten; Terminal-Befehle **ohne `#`-Kommentare** (die zsh auf dem Mac wertet `#` interaktiv nicht als Kommentar).

## Team und Zuständigkeiten
- **Carsten** – Technik & Umsetzung: AP 6 UI/UX-Entwurf, AP 7 Technik/Einrichtung, AP 8 Rechenkern, AP 9 Oberfläche Mitarbeitende, AP 10 Bereich Leitung, Demo-Aufnahme.
- **Ayleen Müller** – Analyse & Qualität: Anforderungen, Annahmen, **Testfälle mit Zahlen (AP 5)**, Testdurchlauf (AP 11), Drehbuch und Sprechertext.
- Vier-Augen-Prinzip: Ayleen rechnet die Testfälle von Hand, Carsten programmiert die Berechnung. **Testfälle nicht selbst festlegen**, sondern Ayleens Testfalltabelle umsetzen. Ihre Testfälle dienen zugleich als Szenarien für den UI/UX-Entwurf.
- Ayleens Ergebnisse (Anforderungsliste, Testfälle, Drehbuch) nur nach Rückfrage ändern.

## Technik
- **Backend:** Supabase (Free), Organisation „Kita Sonnenschein“, Projekt-Ref `jvwprdcjqudhqqsribsx`, Region Central EU (Frankfurt), Postgres 17.
- **Frontend:** Technologie noch **offen** (Entscheidung in AP 6/7). Vorgaben aus dem Interview: Handy zuerst (private Handys, Tablets pro Gruppe, Mitarbeiter-PC), große Bedienelemente, wenig Text, kein Excel-Gefühl, ein Kollege hat nur ein Tastenhandy → muss am Tablet/PC eintragen können. Keine laufenden Kosten.
- **Repo:** GitHub `carstennanninga/KitaSonnenschein`, Branch `main`. Supabase-GitHub-Integration verbunden, **„Deploy to production“ bewusst aus** → Push auf `main` ändert die Datenbank nicht.
- **Supabase CLI 3.5:** `db push` zielt standardmäßig auf lokal → für das Cloud-Projekt immer `--remote`. Datenbank-Passwort nur per `read -s "SUPABASE_DB_PASSWORD?DB-Passwort: "` + `export SUPABASE_DB_PASSWORD` für die Sitzung setzen.

## Datenmodell (Stand: Migrationen 20261203121500 + 20261203130000)
- `mitarbeitende` (Rolle: `mitarbeitende` | `leitung` | `traeger`, Startsaldo) · `arbeitsvertrag` (Grundzeit + VZ pro Woche in Minuten, gültig ab) · `dienstplan` (Kernzeiten je Wochentag, mehrere Blöcke) · `zeiteintraege` (Datum, Beginn, Ende, Art) · `abwesenheiten` (von–bis, Art) · `feiertage` · `aenderungshistorie` (nur per Trigger).
- Rollen-Helfer `private.ist_leitung()`, `private.darf_alle_sehen()` im nicht veröffentlichten Schema `private`.
- Rechte: Mitarbeitende verwalten nur eigene Zeiten/Abwesenheiten; Leitung sieht alles, pflegt Stammdaten/Feiertage, bucht Abwesenheiten für alle; Träger sieht alles, ändert nichts; ohne Login kein Zugriff.

## Wichtige Dokumente
- `docs/technik/Einrichtungsprotokoll.md` – **jeder technische Schritt** (was, wie, Ergebnis). Immer fortschreiben.
- `docs/planung/Kita Sonnenschein Projekt.md` – Interviewanalyse, Annahmen A1–A15, Arbeitspakete, Netzplan. Kopie der Obsidian-Notiz; vor Änderungen fragen, welche Fassung führend ist.
- `docs/KI-Nutzung.md` – Nachweis der KI-Nutzung (Pflicht für die Kurzdoku).
- `docs/technik/rls-test/` – lokale RLS-Tests (Postgres 16/17 + Stub der Supabase-Umgebung).
- `docs/aufgabe/` – Aufgabenstellung und Kundeninterview (nicht im Repo, per `.gitignore` ausgeschlossen).

## Zeitplan
- Meilensteine: **M1** nach Std 2 (Anforderungen, Annahmen, Testfälle, Grundgerüst), **M2** nach Std 4 (Rechenkern besteht alle Testfälle, Eintragen + Übersichten laufen), **M3** nach Std 6 + Hausarbeit (App, Video, Kurzdoku abgegeben). 1 Unterrichtsstunde = 90 min.
- Kritischer Pfad läuft über Carstens Pakete (AP 7 → 6 → 8 → 9 → 10 → 11). Wird es eng: Kann-Anforderungen streichen, Leitungsansicht als einfache Liste mit Druck – **Testzeit nicht kürzen**.

## Stand (03.12.2026)
- Erledigt: Supabase-Projekt, Schema + RLS eingespielt, Security Advisor sauber, Repo auf GitHub.
- Offen in AP 7: Ayleen in Supabase einladen (Rolle Developer), erfundene Testnutzer anlegen, Login (SMTP oder Passwort-Konten), Cron-Job gegen Pausieren, Frontend-Technologie festlegen.
