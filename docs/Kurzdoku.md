---
projekt: Kita Sonnenschein – Digitale Arbeitszeiterfassung
arbeitspaket: AP 13 Kurzdokumentation und Entscheidungsbegründung (höchstens 2 Seiten)
abgabe: Abgabe 5, Do 17.12.2026, 09:50
stand: 10.12.2026
status: Entwurf, Prüfung durch Carsten offen
---

# Kurzdokumentation Kita Sonnenschein

Digitale Arbeitszeiterfassung für die Kita „Sonnenschein“. Team: Ayleen Müller (Analyse und Qualität), Carsten Nanninga (Technik und Umsetzung). Alle Daten in App, Video und Doku sind erfunden.

## 1 Entscheidung und verworfene Alternativen

**Gewählt:** Eine Web-App im Browser (Vanilla JavaScript, ohne Build-Schritt) mit Supabase Free (Datenbank, Anmeldung, Region EU Frankfurt) und Hosting bei Cloudflare. Die Rechnung liegt in einem Rechenkern aus reinen Funktionen mit automatischen Tests.

**Warum:** Die Kita will von zu Hause und auf privaten Handys eintragen (Interview Abschn. 4), die Verfügungszeit am Wochenende kommt dazu (A21). Das geht nur mit einem Dienst, der aus dem Internet erreichbar ist. Er kostet im Free-Tarif nichts (NF-04). Die Regel „jeder sieht nur seine Stunden, Leitung und Träger alle“ setzt die Datenbank selbst durch (Row Level Security). „Keine Cloud“ im Interview beschreibt den Ist-Stand und ist kein Verbot; die Kita nutzt mit Stay Informed schon einen Online-Dienst (A12).

**Verworfen:**
- *Lokale Lösung im Kita-Netz (PocketBase):* Eintragen von zu Hause und am Wochenende ginge nicht.
- *Firebase:* Eine NoSQL-Datenbank passt schlechter zu Summen, Salden und Überträgen; Rollenregeln wären aufwendiger.
- *React/Svelte mit Build-Schritt:* zu viel Einrichtung für das Zeitbudget, mehr Fehlerquellen. Ohne Toolchain bleibt die Übergabe an den Träger einfach.
- *Low-Code (Glide, AppSheet, Softr):* Rechenlogik und Rollen lassen sich nicht abbilden, Free-Limits.
- *GitHub Pages:* für private Repos kostenpflichtig, daher Cloudflare.

## 2 Anforderung → Umsetzung → getestet

Vollständige Liste: [Anforderungsanalyse](analyse/Anforderungsanalyse.md), Testfälle: [Testfaelle.md](analyse/Testfaelle.md). „Rechenkern“ = automatische Abnahmetests T-01 bis T-54 (`npm test`, 148 Tests grün, Stand 10.12.2026). „Live“ = Prüfung AP 11 am 10.12.2026 in der echten App mit erfundenen Daten.

| Anforderung | Umsetzung | getestet |
|---|---|---|
| F-01, F-02 Zeiteinträge, gestückelt, rückwirkend | Tageskarte mit mehreren Zeitblöcken, Änderungen rechnen alles neu | ja: T-14, T-16, T-36; Oberfläche ja |
| F-03 Fehleingaben abweisen | Formular und Datenbank (`ende > beginn`) | Formular ja; Datenbank: [Carsten prüft] |
| F-04, F-05 Stammdaten ab Datum, Tagessoll ohne Rundung | Stammdaten der Leitung; Rechnung in 1/420 Sekunden | ja: T-01 bis T-03, T-37, T-41, T-48 |
| F-06 Pause automatisch | Summe > 6:00 → 30 min, > 9:00 → 45 min, Lücken zählen | ja: T-04 bis T-13, T-46 |
| F-07, F-08 Abwesenheiten, Feiertage, F-26 Freizeitausgleich | „Art des Tages“, Feiertage pflegt die Leitung | ja: T-17 bis T-24, T-53 |
| F-09, F-10 Fortbildung, Vertretung | tatsächliche Stunden, Soll bleibt | ja: T-25 bis T-29 |
| F-11 bis F-13 Woche, Monat, Übertrag | Soll bis heute, Übertrag immer neu gerechnet (A14, A19, A23) | ja: T-30 bis T-36, T-42, T-43, T-47, T-49 bis T-54 |
| F-14 Anzeige h:mm | nie Dezimalzahlen | ja: T-15, Sichtprüfung |
| F-15, F-16, F-19 Anmeldung, Rollen, Personenliste | Konten, RLS, Träger nur lesen | ja: SQL-Tests in `docs/technik/rls-test` und Live-Prüfung AP 11 (10.12.2026), alle drei Rollen angemeldet |
| F-17, F-20 Änderungshistorie | Datenbank-Trigger; Anzeige für die Leitung | Leitung ja (Live, AP 11); F-20 Anzeige für Mitarbeitende gebaut (nur lesen, nur eigene), Automatiktests grün; live seit 10.12.2026 14:05 (main 40a1b47) |
| F-18 Monatsbogen | Druckansicht, PDF über den Browser | Vorschau ja (Live); Druckdialog/PDF [Carsten prüft] |
| F-21 Schließzeiten für alle | Leitung trägt Von, Bis, Urlaub oder Freizeitausgleich für alle aktiven Beschäftigten ein, zweistufig bestätigt | Automatiktests grün; live seit 10.12.2026 14:05. Grenze: keine Liste gebuchter Schließzeiten, kein „Rückgängig für alle“ (nur je Person über den Tag) |
| F-23, F-24 Resturlaub, Hinweis ab 40 Plusstunden | Monatsansicht, Hinweisgrenze einstellbar | ja: T-38 bis T-40, T-44, T-45 |
| F-27 Dienstzeiten, „Wie geplant bestätigen“ | Dienstzeiten je Arbeitstag in den Stammdaten; ohne Dienstzeiten keine Vorbelegung | Automatiktests grün; live seit 10.12.2026 14:05, Migration `20261210160000_dienstplan_zeiten_optional` am 10.12.2026 um 14:04 eingespielt; manueller Test P-11 steht noch aus |
| F-25 CSV-Export | **gestrichen**, Ersatz ist der Monatsbogen | – |
| F-28 Schließzeit ändern/löschen, F-29 Feiertage vorschlagen | Liste gebuchter Schließzeiten mit Ändern/Löschen; Feiertage nach Jahr und Bundesland, Leitung übernimmt | live seit 10.12.2026 14:18; P-12, P-13 [Carsten prüft] |
| F-30, F-31 Passwort neu setzen, Konten anlegen und sperren | ohne E-Mail (Supabase Free mailt nur an Projektmitglieder): Startpasswort der Leitung, Person wählt eigenes; serverseitig, kein Admin-Schlüssel im Browser | gebaut (ee9dd3f, 64a5c6e), noch nicht auf main; Grenzen: Pflichtwechsel nur im Browser erzwungen, gesperrtes Konto behält Token bis 1 h, Träger-Passwort nur im Dashboard; P-14, P-15 |
| F-32 bis F-34 Austritt, offene Tage, Resturlaub-Übertrag | Austritt = letzter Arbeitstag, dann kein Soll; „N Tage noch offen“; Übertrag verfällt am 31.03. (A24, A25) | live seit 10.12.2026 14:37 (d333d55); P-16 bis P-18 |
| F-35, F-36 Landingpage, öffentliches Widget | Anmeldeseite mit Erklärung; Widget „Öffnungszeiten und Ausfälle“ per iframe, ohne Personendaten (App selbst nicht einbettbar) | live (6317821); P-19, P-20 |
| F-37, F-38 Abwesenheit für eine Person, als Zeitraum | Leitung bucht Urlaub/Krank/Entlastungstag/Freizeitausgleich von–bis (Reiter „Abwesenheit“, Live-Vorschau), auch ohne Login der Person; Mitarbeitende buchen eigene Zeiträume. Grenze: mehrere Schreibvorgänge ohne gemeinsame Transaktion, bei Störung erneut tippen | gebaut auf main (88cc7db, c067528), live in Kürze; P-21, P-22 |
| NF-02, NF-03, NF-09 Bedienbarkeit, Geräte, Lesbarkeit | Handy zuerst, Tippflächen ab 44 px, Schrift ab 16 px | Handy-Breite ja; Safari auf dem iPhone ja (Layoutfunde behoben); Firefox und Tablet nicht geprüft |
| NF-04, NF-05 Kosten, Datenschutz | Free-Tarife, EU-Region, HTTPS | ja (Dashboards) |

## 3 Arbeitsteilung und Abweichungen von der Planung

**Zuständigkeiten (Plan):** Ayleen: Analyse, Annahmen, Testfälle, Test, Drehbuch. Carsten: Technik, Rechenkern, Oberfläche, Leitungsbereich, Demo-Aufnahme. Beide: Arbeitsplan, Kurzdoku, Abgabe.

**Abweichungen:**
- Ayleen ist krank. Carsten hat AP 3, 4, 5 und AP 12a (Drehbuch) übernommen.
- **Vier-Augen-Prinzip:** Testfälle und Rechenkern entstanden in getrennten Durchgängen, die Testfälle wurden von Hand gerechnet, bevor der Rechenkern dagegen lief. Die Handprüfung durch Carsten und die Prüfung durch Ayleen stehen noch aus.
- Annahme A12 geändert: Supabase und Cloudflare statt lokaler Lösung. Neue Annahmen A16 bis A23.
- Kein `supabase-js`, die Oberfläche spricht die Schnittstelle direkt an (nur `api.js`).
- Offene Tage zählen als Minus (A23), anders als im UI-Entwurf. Anforderungen F-26 und F-27 sind hinzugekommen, F-25 wurde gestrichen.
- **Zusatzaufwand:** Für F-28 bis F-31 hat Carsten Projektstunden genutzt, die aus Ayleens Anteil stammen und wegen ihrer Krankheit frei waren: [Zahl der Stunden folgt].
- Gegen das Pausieren des Free-Tarifs läuft ein Keepalive-Workflow (alle 3 Tage, nur mit dem öffentlichen Schlüssel; die Antwort 401/42501 zählt als Erfolg). Die Wirkung zeigt sich erst nach einer Woche ohne Nutzung.
- Live-Prüfung AP 11 am 10.12.2026 mit allen drei Rollen: Rechenwerte stimmen, keine Konsolenfehler; Funde wurden behoben (Protokoll: Einrichtungsprotokoll Abschnitt 17).

## 4 Risiken und Grenzen

- **Zustimmung des Trägers und Auftragsverarbeitung (A12):** Ohne Zustimmung gibt es keinen Echtbetrieb. Der Träger soll Kontoinhaber werden und die Supabase-Auftragsverarbeitung annehmen.
- **Free-Tarif:** Das Projekt pausiert nach einer Woche ohne Zugriff, es gibt keine automatischen Backups und keine Verfügbarkeitsgarantie. Ersatz für Backups ist der Monatsbogen.
- **Kein Transaktions-Umbau:** Eine Änderung eines Tages besteht aus mehreren Schreibvorgängen, die nicht in einer Datenbank-Transaktion laufen. Bricht die Verbindung mittendrin ab, kann ein Tag teilweise gespeichert sein. Die Änderungshistorie zeigt den Zustand, die Person kann den Tag neu speichern.
- **Nicht enthalten:** Eintragen ohne Internet, halbe Abwesenheitstage, Einträge über Mitternacht (Ausweg: zwei Einträge, bis 23:59 und ab 00:00), keine eigene Datensicherung.
- **Offen ohne Antwort der Kita:** Aufbewahrungsfrist, Bundesland (Feiertage), Zählung der Sommerschließung (A1).

## 5 KI-Nutzung

Claude und Claude Code (Anthropic) wurden für Anforderungsentwurf, Testfälle mit Rechenwegen, Datenbankschema, Rechenkern, Oberfläche, Drehbuch und diese Doku genutzt. Für Video und Stimme kommen im Abspann zusätzlich eine selbst erzeugte KI-Stimme und Schnittwerkzeuge dazu. Einzelnachweis mit Datum, Zweck und Prüfung: [KI-Nutzung.md](KI-Nutzung.md).

**Was selbst geprüft oder geändert wurde:** [Carsten prüft selbst]
