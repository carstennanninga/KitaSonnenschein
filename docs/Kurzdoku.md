---
projekt: Kita Sonnenschein – Digitale Arbeitszeiterfassung
arbeitspaket: AP 13 Kurzdokumentation und Entscheidungsbegründung (höchstens 2 Seiten)
abgabe: Abgabe 5, Do 17.12.2026, 09:50
stand: 13.12.2026
status: Entwurf, Prüfung durch Carsten offen
---

# Kurzdokumentation Kita Sonnenschein

Digitale Arbeitszeiterfassung für die Kita „Sonnenschein“. Team: Ayleen Müller (Analyse und Qualität), Carsten Nanninga (Technik und Umsetzung). Alle Daten in App, Video und Doku sind erfunden.

## 1 Entscheidung und verworfene Alternativen

**Gewählt:** Web-App im Browser (Vanilla JavaScript, ohne Build-Schritt), Supabase Free (Datenbank, Anmeldung, EU Frankfurt), Hosting bei Cloudflare. Die Rechnung steckt in einem Rechenkern aus reinen Funktionen mit automatischen Tests.

**Warum:** Die Kita will von zu Hause und mit privaten Handys eintragen (Interview Abschn. 4), die Verfügungszeit am Wochenende kommt dazu (A21). Das braucht einen Dienst aus dem Internet; im Free-Tarif kostet er nichts (NF-04). „Jeder sieht nur seine Stunden, Leitung und Träger alle“ setzt die Datenbank selbst durch (Row Level Security). „Keine Cloud“ im Interview beschreibt den Ist-Stand, kein Verbot; Stay Informed ist schon ein Online-Dienst (A12).

**Verworfen:** *PocketBase im Kita-Netz* (kein Eintragen von zu Hause), *Firebase* (NoSQL passt schlecht zu Salden, Rollenregeln aufwendiger), *React/Svelte mit Build* (zu viel Einrichtung, schwerere Übergabe), *Low-Code* (Rechenlogik und Rollen nicht abbildbar), *GitHub Pages* (private Repos kostenpflichtig).

## 2 Anforderung → Umsetzung → getestet

Vollständig: [Anforderungsanalyse](analyse/Anforderungsanalyse.md), [Testfälle](analyse/Testfaelle.md). 266 automatische Tests grün (davon Rechenkern T-01 bis T-54, Stand 13.12.2026). „Live“ = Prüfung in der echten App mit erfundenen Daten.

| Anforderung | Umsetzung | getestet |
|---|---|---|
| F-01 bis F-03 Zeiteinträge, gestückelt, rückwirkend, Fehleingaben | Tageskarte mit mehreren Blöcken, je Block Art (z. B. Verfügungszeit) und optionale Begründung; Formular und Datenbank prüfen `ende > beginn` | T-14, T-16, T-36, P-23; Datenbankprüfung [Carsten prüft] |
| F-04 bis F-06 Stammdaten ab Datum, Tagessoll, Pause | Rechnung in 1/420 Sekunden; > 6:00 → 30 min, > 9:00 → 45 min, Lücken zählen | T-01 bis T-13, T-37, T-41, T-46, T-48 |
| F-07 bis F-10, F-26 Abwesenheit, Feiertage, Fortbildung, Vertretung, Freizeitausgleich | „Art des Tages“, Feiertage pflegt die Leitung | T-17 bis T-29, T-53 |
| F-11 bis F-14 Woche, Monat, Übertrag, h:mm | Soll bis heute (A19), offene Tage zählen als Minus (A23) | T-30 bis T-36, T-42, T-43, T-47, T-49 bis T-54 |
| F-15 bis F-17, F-19, F-20 Anmeldung, Rollen, Historie | Konten, RLS, Trigger; Träger nur lesen | SQL-Tests, Live-Prüfung AP 11 (alle drei Rollen) |
| F-18 Monatsbogen | Druckansicht, PDF über den Browser | Vorschau live; Druckdialog [Carsten prüft] |
| F-21, F-28 Schließzeiten für alle, ändern/löschen | zweistufig bestätigt, Liste mit Ändern/Löschen | live. Grenze: eine Schließzeit über die Personenliste ändern zerlegt sie in eigene Gruppen |
| F-23, F-24, F-33, F-34 Resturlaub, Hinweis ab 40 Plusstunden, Übertrag | Hinweisgrenze einstellbar; Urlaubsübertrag verfällt am 31.03. (A24, A25) | T-38 bis T-40, T-44, T-45; live |
| F-27, F-29, F-32 Dienstzeiten („Wie geplant bestätigen“), Feiertage vorschlagen, Austritt | Dienstzeiten je Arbeitstag; Feiertage nach Jahr und Bundesland (Niedersachsen) | live; P-11 bis P-13, P-16 [Carsten prüft] |
| F-35, F-36 Landingpage, Widget | Öffnungszeiten und Ausfälle per iframe, ohne Personendaten | live; P-19, P-20 |
| F-37, F-38 Abwesenheit für eine Person, als Zeitraum | Reiter „Abwesenheit“ mit Vorschau, auch ohne Login der Person | live (88cc7db, c067528); P-21, P-22 |
| F-30, F-31 Passwort setzen, Konten anlegen/sperren | ohne E-Mail (Supabase Free mailt nur an Projektmitglieder): Startpasswort, serverseitige Edge Function | live; P-14, P-15, gesperrtes Konto erhält deutsche Meldung. Grenzen: Pflichtwechsel nur im Browser, gesperrtes Konto behält Token bis 1 h |
| F-25 CSV-Export | **gestrichen**, Ersatz Monatsbogen | – |
| NF-02 bis NF-05, NF-09 Bedienung, Geräte, Kosten, Datenschutz | Handy zuerst, Free-Tarife, EU-Region | Handy und iPhone-Safari ja; Firefox, Tablet nicht geprüft |

## 3 Arbeitsteilung und Abweichungen

**Plan:** Ayleen: Analyse, Annahmen, Testfälle, Test, Drehbuch. Carsten: Technik, Oberfläche, Demo-Aufnahme. Beide: Arbeitsplan, Kurzdoku, Abgabe.

**Abweichungen:** Ayleen ist krank, Carsten hat AP 3, 4, 5 und 12a übernommen. Testfälle wurden von Hand gerechnet, bevor der Rechenkern dagegen lief; Handprüfung und Prüfung durch Ayleen stehen aus. A12 geändert (Supabase und Cloudflare statt lokal), neue Annahmen A16 bis A25. Kein `supabase-js`. F-25 gestrichen, F-26 bis F-38 hinzugekommen. **Aufwand:** Plan 9,5 h je Person (6 × 90 min Unterricht + 0,5 h Hausarbeit), am 17.12. kamen je 1,5 h dazu. Ist Carsten: 03.12. 3 h, 10.12. 3 h, Hausarbeit 0,5 h, 17.12. 1,5 h. Ist Ayleen: 03.12. 3 h; am 10.12. krank. **Zusatzaufwand** für F-28 bis F-38 aus Ayleens freien Projektstunden vom 10.12.: 3 h. Ein Keepalive-Workflow (täglich, nur öffentlicher Schlüssel) soll das Pausieren des Free-Tarifs verhindern; seine Wirkung zeigt sich erst nach einer Woche ohne Nutzung.

## 4 Risiken und Grenzen

- **Träger (A12):** Ohne Zustimmung und Auftragsverarbeitung kein Echtbetrieb; der Träger soll Kontoinhaber werden.
- **Free-Tarif:** Pausiert nach einer Woche ohne Zugriff, keine Backups, keine Verfügbarkeitsgarantie. Ersatz: Monatsbogen.
- **Keine Transaktion:** Ein Tag besteht aus mehreren Schreibvorgängen. Bei Verbindungsabbruch kann er teilweise gespeichert sein; die Person speichert ihn neu.
- **Nicht enthalten:** Eintragen ohne Internet, halbe Abwesenheitstage, Einträge über Mitternacht (Ausweg: zwei Einträge), eigene Datensicherung.
- **Offen bei der Kita:** Aufbewahrungsfrist, Zählung der Sommerschließung (A1).
- **Begriffe:** „Stundenkonto“ ist der Stand mit Übertrag (Monat, Monatsbogen, Leitungsliste); „Plus/Minus“ gilt für einen Tag oder Monat. Es gibt nur noch ein (i), an der Hauptzahl im Monat.
- **Ausblick (nicht gebaut):** Monatsübersicht für den Träger, „Wer fehlt heute?“.

## 5 KI-Nutzung

Claude und Claude Code (Anthropic) für Anforderungsentwurf, Testfälle mit Rechenwegen, Schema, Rechenkern, Oberfläche, Drehbuch und diese Doku; dazu im Video eine selbst erzeugte KI-Stimme. Einzelnachweis: [KI-Nutzung.md](KI-Nutzung.md).

**Was selbst geprüft oder geändert wurde:** [Carsten prüft selbst]
