---
projekt: Kita Sonnenschein – Digitale Arbeitszeiterfassung
aufgabe: 2 Anforderungsanalyse (a–d)
abgabe: Abgabe 2
arbeitspaket: AP 3, AP 4, AP 5
fach: LF10a / LF11a · WIT3 · Dr.-Ing. Smit
stand: 10.12.2026
status: Entwurf, Prüfung durch Carsten und Ayleen offen
---

# Anforderungsanalyse Kita Sonnenschein

Grundlage: Kundeninterview mit Frau Berends (Stand 30.11.2026, Zitate nach Abschnitten des Interviews: 1 Einstieg, 2 Arbeitszeiten und Sonderfälle, 3 Soll-Stunden und Übertrag, 4 Technik, 5 Wünsche, als „Interview Abschn. n“), Interviewauswertung und Annahmen A1–A15 im [Plan](../planung/Kita%20Sonnenschein%20Projekt.md), Projektauftrag (Aufgabe 2 a–d). Testbeispiele mit Zahlen: [Testfaelle.md](Testfaelle.md) und [testfaelle.json](testfaelle.json).

**Leitlinie:** Lieber einfach und zuverlässig rechnend als groß und unvollständig. Als **Muss** gilt nur, was für eine lauffähige Erfassung mit korrekter Berechnung nötig ist. Alles andere ist Soll oder Kann und fällt zuerst weg, wenn die Zeit knapp wird.

**Rückfragen an die Kita sind nicht möglich.** Jeder offene Punkt ist deshalb als begründete Annahme festgelegt (Abschnitt 5).

## 1 Legende

| Begriff | Bedeutung |
|---|---|
| F-nn / NF-nn | funktionale / nicht-funktionale Anforderung |
| **Muss** | ohne das ist die Lösung nicht abnahmefähig |
| **Soll** | wichtig, aber die Erfassung läuft auch ohne |
| **Kann** | im Interview als „schön, wenn es ginge“ genannt oder nur Komfort |
| Quelle | Stelle im Interview oder Annahme (A…) |
| Prüfkriterium | so wird die Anforderung abgenommen; „T-nn“ und „P-nn“ verweisen auf [Testfaelle.md](Testfaelle.md) |

## 2 Funktionale Anforderungen

| ID | Anforderung | Prio | Quelle | Prüfkriterium |
|---|---|---|---|---|
| F-01 | Beschäftigte tragen Zeiteinträge mit Datum, Beginn, Ende und Art (Kernzeit, Verfügungszeit, Vertretung, Fortbildung, Sonstiges) selbst ein. Mehrere Einträge je Tag sind möglich, auch lückenlos aneinander (gestückelt). Überlappende Einträge werden nicht doppelt gezählt. **Entscheidung Carsten 13.12.2026:** Die Art wählt man je Zeitblock in der Tageskarte (Kernzeit, Verfügungszeit, Vertretung, Sonstiges; Fortbildung bleibt „Art des Tages“), dazu eine optionale Begründung (höchstens 200 Zeichen, Feld `notiz`), sichtbar in Woche und Historie. Die Verfügungszeit zeigt die Woche als Wochenwert („vorgesehen · eingetragen“), nicht als Tagesanteil. Die Rechnung bleibt unverändert. | Muss | Interview Abschn. 1 („frei aufschreiben“, 16–17 + 17–17:15); A2 | T-14 ergibt 1:15, T-16 ergibt 5:00 statt 6:00, T-46 Eintrag am Samstag mit Pausenregel |
| F-02 | Einträge lassen sich rückwirkend nachtragen, ändern und löschen. Alle Salden und der Übertrag werden danach neu berechnet. | Muss | Interview Abschn. 2 („rückwirkend“); A14 | T-35 gegen T-36: gleiche Daten, ein Eintrag geändert, Übertrag ändert sich von -0:30 auf +2:30 |
| F-03 | Fehleingaben werden abgewiesen: Ende vor oder gleich Beginn, Eintrag über Mitternacht. | Muss | Interview Abschn. 1 („Fehler beim Aufschreiben“); Annahme | P-03 |
| F-04 | Die Leitung pflegt je Person: Grundzeit und VZ je Woche, Arbeitstage laut Dienstplan (1 bis 7 Tage je Woche, auch Sa und So), Urlaubsanspruch, Startsaldo und Startdatum. Änderungen gelten ab einem Datum: Jeder Tag wird mit den Werten gerechnet, die an diesem Tag galten, frühere Tage bleiben unverändert (A22). | Muss | Interview Abschn. 3, 5 (Dienstplan, Leitung pflegt); A5, A15 | T-34 (Startsaldo), T-37 (Änderung ab 14.12. ändert nur die Tage ab 14.12.) |
| F-05 | Das Tagessoll wird berechnet als (Grundzeit + VZ je Woche) ÷ Arbeitstage laut Dienstplan, **exakt, ohne Rundung** (z. B. 27:30 ÷ 4 = 6:52:30, 27:30 ÷ 7 = 3:55:42,857). Angezeigt wird h:mm, bei nicht glatten Werten auf ganze Sekunden gerundet. An Tagen ohne Dienstplan ist es 0 (A16). | Muss | Interview Abschn. 1, Abschn. 3 (27 h ÷ 5 = 5:24, Kollegin Mo–Do); A4, A5, A16 | T-01 5:24, T-02 5:45, T-03 6:52:30, T-41 Saldo -0:52:30, T-48 3:55:43 |
| F-06 | Die Pause wird automatisch abgezogen: Summe der Einträge eines Tages > 6:00 → 30 min, > 9:00 → 45 min. Lücken zwischen Einträgen zählen als Pause, abgezogen wird nur die Differenz. Genau 6:00 und genau 9:00 liegen noch unter der jeweiligen Schwelle. Die Pause wird nicht eingetragen. | Muss | Interview Abschn. 1, Abschn. 2 (8–14, 8–15, 8–13 + 14–17); A6, A17, § 4 ArbZG | T-04 bis T-13 |
| F-07 | Ganztägige Abwesenheiten buchen: Urlaub, Krank, Entlastungstag schreiben das Tagessoll gut (inklusive anteiliger VZ). Freizeitausgleich schreibt nichts gut und baut Plusstunden ab. Nur Tage mit Dienst erzeugen Gutschrift. | Muss | Interview Abschn. 1, Abschn. 2 (5:24 bei Urlaub, Krank, Entlastungstag), Abschn. 3 („Plus durch freie Tage“); A1, A3 | T-17 bis T-20 |
| F-08 | Die Leitung pflegt Feiertage. Ein Feiertag an einem Arbeitstag schreibt das Tagessoll gut, an einem dienstfreien Tag nicht. Je Tag wird höchstens einmal gutgeschrieben. Arbeit an einem Feiertag zählt zusätzlich. | Muss | Interview Abschn. 2 („immer 5:24“); A9 | T-21 bis T-24 |
| F-09 | Fortbildung zählt mit den tatsächlich eingetragenen Stunden (Minus möglich) und läuft durch die Pausenregel. | Muss | Interview Abschn. 2 („schaut, wie viele Stunden man gemacht hat“); A10, A17 | T-25, T-26 |
| F-10 | Vertretung zählt mit den tatsächlich gearbeiteten Stunden, ohne Sonderregel. Das Soll bleibt laut Dienstplan. | Muss | Interview Abschn. 2 (Vertretung 14–17 statt 8–13); A8 | T-27, T-28, T-29 |
| F-11 | Die Wochenübersicht (Mo–So) zeigt Soll, Ist und Saldo, als Plus oder Minus. Die laufende Woche zählt das Soll nur bis heute. | Muss | Interview Abschn. 5 („am Ende der Woche auftauchen, auch als Minus oder Plus“) | T-30, T-31, T-32, T-42 und T-49 (keine Drift), T-43 (bis heute), T-47 (VZ am Samstag) |
| F-12 | Die Monatsübersicht zeigt Soll, Ist und Saldo des Kalendermonats. Der laufende Monat zählt das Soll nur bis heute. | Muss | Interview Abschn. 1 („am Ende des Monats Plus oder Minus“) | T-33 |
| F-13 | Der Übertrag (laufender Gesamtsaldo) = Startsaldo + alle Salden ab Startdatum. Er wird immer neu aus den Einträgen berechnet, es gibt keinen Monatsabschluss. Er läuft über den Jahreswechsel weiter. | Muss | Interview Abschn. 3 (Übertrag „genau berechnet“, im Dezember „mitgenommen“, kein Monatsabschluss); A14, A15 | T-34, T-35, T-36, T-50, T-51 (52 Wochen ohne Abweichung) |
| F-14 | Alle Zeiten erscheinen als Stunden:Minuten (h:mm), nie als Dezimalzahl. Salden zeigen + oder -. Oberfläche, Meldungen und Ausdruck sind deutsch, Datum als TT.MM.JJJJ, Uhrzeit 24 h. | Muss | Interview Abschn. 2 („Stunden und Minuten, das wollten wir“) | T-15; Sichtprüfung aller Seiten |
| F-15 | Beschäftigte, Leitung und Träger melden sich mit eigenem Konto an. Ohne Anmeldung sind keine Daten sichtbar. | Muss | Interview Abschn. 4 (Rollen); A11 | P-01 |
| F-16 | Rollen: Mitarbeitende sehen und ändern nur ihre eigenen Daten. Die Leitung sieht alle Beschäftigten und pflegt Stammdaten, Dienstplan, Feiertage. Der Träger sieht alle, nur lesend. | Muss | Interview Abschn. 4 („jeder nur seine eigenen, Leitung und Träger alle“) | P-02, P-04 |
| F-17 | Jede Änderung an Einträgen wird gespeichert (wer, wann, alter und neuer Wert). Nichts wird überschrieben. | Muss | Interview Abschn. 5 („soll sichtbar bleiben, was geändert wurde“); A2, A14 | P-05 |
| F-18 | Ein Monatsbogen je Person ist druckbar oder als PDF speicherbar: Tagesliste mit Beginn, Ende, Pause, Ist, Soll, Saldo, Monatssummen, Übertrag, Druckdatum. Der Ausdruck ist als Kopie gekennzeichnet, der digitale Stand gilt. | Muss | Interview Abschn. 1, 4 (Ausdruck, Nachweis bei Prüfung); A2, A11, A13 | P-06 |
| F-19 | Leitung und Träger wählen eine Person aus einer Liste und sehen deren Wochen-, Monats- und Übertragsansicht. | Muss | Interview Abschn. 3, Abschn. 4 (Leitung und Träger sehen alle) | P-04 |
| F-20 | Die Änderungshistorie ist in der App einsehbar (Leitung für alle, Mitarbeitende für die eigenen Einträge). | Soll | Interview Abschn. 5 | P-05: Historie auf dem Bildschirm sichtbar |
| F-21 | Die Leitung bucht Schließzeiten (z. B. Sommerferien) einmal für alle, wählbar als Urlaub oder Freizeitausgleich. | Soll | Interview Abschn. 1 (Sommerferien „jedes Jahr anders“); A1 | P-09 |
| F-22 | Wochen- und Monatsansicht listen jeden Tag mit Einträgen, Abwesenheit, Ist, Soll und Tagessaldo auf („das habe ich gearbeitet, das muss ich noch machen“). | Soll | Interview Abschn. 5 | Sichtprüfung: Werte der Tageszeilen ergeben die Wochensumme aus T-30 |
| F-23 | Urlaubsübersicht mit Resturlaub = Urlaubsanspruch − genommene Urlaubstage des Jahres (Krank und Entlastungstag zählen nicht). Wird umgesetzt. | Kann | Interview Abschn. 5 („Urlaubsübersicht“, „diese Urlaubstage stehen mir noch zu“); A3, A15 | T-40 ergibt 27 |
| F-24 | Hinweis für die Leitung, wenn der Gesamtsaldo die Hinweisgrenze erreicht oder überschreitet (Gespräch zum Abbau). Die Leitung stellt die Grenze ein, Vorgabe 40:00. Kein Hinweis bei Minus. Wird umgesetzt. | Kann | Interview Abschn. 3 („bei 40 bis 50 Plusstunden sprechen wir“); A18 | T-38, T-39 (Vorgabe 40:00), T-44, T-45 (geänderte Grenze) |
| F-25 | ~~Export der Einträge als CSV, als Datensicherung neben dem Ausdruck.~~ **Gestrichen (10.12.2026, Entscheidung Carsten):** Die Datensicherung bleibt der Monatsbogen (F-18). Ein CSV-Export bringt für die Kita keinen zusätzlichen Nutzen und kostet Testzeit. Die Streichung betrifft nur den CSV-Export; Passwort zurücksetzen ist wieder aufgenommen (F-30). | gestrichen | Einrichtungsprotokoll Abschnitt 1 (Free-Tarif ohne Backups) | entfällt |
| F-26 | Freizeitausgleich: Die Leitung oder die Person bucht einen ganzen Tag als Freizeitausgleich. Er schreibt nichts gut und baut Plusstunden ab (Saldo des Tages = −Tagessoll). In der Oberfläche wählbar unter „Art des Tages“. | Soll | Interview Abschn. 3 („Plus immer durch freie Tage“); A1 | T-20 (Tag -5:24), T-53 (Übertrag sinkt von +10:00 auf +4:36) |
| F-27 | Dienstzeiten je Arbeitstag in den Stammdaten (Beginn und Ende je Wochentag laut Dienstplan). Sie sind die Grundlage für „Wie geplant bestätigen“: Die Tageskarte wird mit diesen Zeiten vorbelegt. **Ohne Dienstzeiten keine Vorbelegung**, die Person trägt dann von Hand ein. | Soll | Interview Abschn. 1, 5 („Dienstplan legt die Sollzeiten fest“, Eintragen mit einem Schritt); NF-02; A5 | P-11 |
| F-28 | Schließzeit ändern und löschen: Die Leitung ändert Zeitraum oder Art (Urlaub, Freizeitausgleich) einer gebuchten Schließzeit oder löscht sie, jeweils für alle Personen der Schließzeit. Zeiteinträge bleiben unberührt. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke, nicht im Interview; Bezug F-21 (Rückgängig für alle fehlte) | P-12 |
| F-29 | Feiertage für ein Jahr vorschlagen lassen: Die Leitung wählt Jahr und Bundesland, die App schlägt die gesetzlichen Feiertage vor, die Leitung prüft, ändert und übernimmt. Es wird nichts automatisch gespeichert. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke, nicht im Interview; Bezug F-08 und Abgrenzung „keine automatischen Feiertage“ (die Leitung entscheidet weiter selbst); Video Szene 13 | P-13 |
| F-30 | Passwort neu setzen **ohne E-Mail**: Die Leitung setzt ein Startpasswort, die Person wählt bei der ersten Anmeldung ein eigenes. Dasselbe gilt, wenn jemand sein Passwort vergessen hat (Leitung setzt neu). Begründung: Supabase Free versendet E-Mails nur an Projektmitglieder. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; Bezug F-15 | P-14 |
| F-31 | Die Leitung legt Konten in der App an (Name, E-Mail als Anmeldename, Rolle) und sperrt Konten. Das Startpasswort ist einmal sichtbar. Der Admin-Schlüssel gelangt nie in den Browser (serverseitige Funktion, nur für die Leitung). Der Träger kann keine Konten anlegen. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; Bezug Video Szene 13 Schritt 1, F-16 | P-15 |
| F-32 | Austrittsdatum: Die Leitung trägt je Person ein Austrittsdatum ein. Danach gibt es kein Soll mehr, der Endsaldo bleibt fest. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview | P-16 |
| F-33 | Offene Tage sichtbar: Vergangene Diensttage ohne Eintrag und ohne Abwesenheit zählen als offen (A23). Beschäftigte sehen „N Tage noch offen“, die Leitung sieht die Zahl je Person in der Liste. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; Bezug A23 | P-17 |
| F-34 | Resturlaub über den Jahreswechsel: Nicht genommener Urlaub wird ins neue Jahr übertragen und verfällt am 31.03. (Datum von der Leitung einstellbar). Urlaub wird zuerst vom Übertrag abgezogen (A24). | Soll | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; Bezug F-23, A24 | P-18 |
| F-35 | Die Anmeldeseite ist eine kleine Landingpage: kurze Erklärung der App, Anmeldung. Ohne Anmeldung sind keine Personendaten sichtbar. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; Bezug F-15 | P-19 |
| F-36 | Öffentliches Widget „Öffnungszeiten und Ausfälle“ zum Einbetten (iframe) auf der Kita-Homepage. Eigene Tabellen ohne Personenbezug, die Leitung pflegt sie, ohne Anmeldung lesbar. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; Bezug NF-05 (keine Personendaten) | P-20 |
| F-37 | Die Leitung bucht Abwesenheit für eine Person, zum Beispiel eine Krankmeldung per Telefon, auch wenn die Person nicht angemeldet ist. Es erscheint in der Historie als Änderung der Leitung. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; Bezug F-07, F-17 | P-21 |
| F-38 | Abwesenheit als Zeitraum von–bis: Mehrere Tage in einem Schritt buchen (Urlaub, Krank, Entlastungstag, Freizeitausgleich). Gutschrift nur an Diensttagen. | Soll | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; Bezug F-07 | P-22 |

## 3 Nicht-funktionale Anforderungen

| ID | Anforderung | Prio | Quelle | Prüfkriterium |
|---|---|---|---|---|
| NF-01 | **Korrektheit:** Die Berechnung ist exakt: ohne Rundung und ohne Dezimalrechnung (intern in 1/420 Sekunden), Summen aus den exakten Werten, keine Drift. Der Rechenkern besteht alle Fälle T-01 bis T-54. | Muss | Interview Abschn. 1 („Überträge stimmen nicht“); Projektauftrag („korrekte Berechnungen“) | automatischer Testlauf, 0 Abweichungen |
| NF-02 | **Bedienbarkeit:** Eine Testperson ohne Einweisung speichert einen Zeiteintrag in höchstens 2 Minuten und 5 Bedienschritten. Beschäftigte rechnen nie selbst. | Muss | Interview Abschn. 4, Abschn. 5 („so einfach wie möglich“, „keiner muss rechnen“) | P-08 |
| NF-03 | **Geräte:** Läuft im Browser auf Handy (Hochformat ab 360 px Breite), Tablet und PC, ohne App-Installation, in den aktuellen Versionen von Chrome, Safari, Firefox, Edge. Die Person mit Tastenhandy trägt am Gruppentablet oder PC ein. | Muss | Interview Abschn. 4 (private Handys, Tablets, PCs, ein Tastenhandy) | P-07 |
| NF-04 | **Kosten:** Keine laufenden Kosten im Betrieb (Supabase Free, Cloudflare Free, keine Zahlungsmittel hinterlegt). | Muss | Interview Abschn. 4 („keine Kosten“); A12 | Dashboards zeigen Free-Tarif; Kostenstand 0 € |
| NF-05 | **Datenschutz:** Datenhaltung in der EU (Frankfurt), Auftragsverarbeitung über die Supabase-DPA mit dem Träger als Kontoinhaber, Übertragung nur per HTTPS. Im Schulprojekt nur erfundene Daten. | Muss | Interview Abschn. 4; A12; Einrichtungsprotokoll Abschnitt 1 | Region im Dashboard = Central EU (Frankfurt); alle Seiten per https |
| NF-06 | **Zugriffsschutz:** Die Sichtbarkeitsregeln aus F-16 gelten in der Datenbank (Row Level Security), nicht nur in der Oberfläche. | Muss | Interview Abschn. 4; A11 | SQL-Tests in `docs/technik/rls-test` bestehen; P-02 |
| NF-07 | **Aufbewahrung:** Daten werden dauerhaft gespeichert, nichts wird automatisch gelöscht. | Muss | Interview Abschn. 1 (Nachweis bei Prüfung); A2, A11 | P-10 |
| NF-08 | **Leistung:** Wochenansicht und Monatsbogen laden bei 16 Beschäftigten und einem Jahr Daten in unter 2 Sekunden (Mengengerüst 14–16 gleichzeitig). | Soll | Interview Abschn. 5 (14 bis 16 Leute) | Messung im Browser mit Testdaten |
| NF-09 | **Lesbarkeit:** Schrift mindestens 16 px, Bedienelemente mindestens 44 px hoch, Kontrast mindestens 4,5:1. | Soll | Interview Abschn. 4 (unterschiedliche Technikfitness); Plan AP 6 | Lighthouse-Prüfung, Sichtprüfung am Handy |
| NF-10 | **Verfügbarkeit:** Der Free-Tarif pausiert nach einer Woche ohne Zugriff. Ein Cron-Job verhindert das. | Soll | Einrichtungsprotokoll Abschnitt 1 | Cron-Job läuft, Projekt bleibt über eine Woche ohne Nutzung aktiv |
| NF-11 | **Wartbarkeit und Übergabe:** Der Rechenkern besteht aus reinen Funktionen mit automatischen Tests. Der Code läuft ohne Build-Schritt. | Soll | Einrichtungsprotokoll Abschnitt 11; Projektauftrag („getestet“) | `node --test` läuft grün; Doku nennt den Startweg |

## 4 Abgrenzung – was die Lösung nicht leistet

- **Keine Zeiterfassung per Stempeluhr oder Zeitmessung.** Beschäftigte tragen Beginn und Ende selbst ein.
- **Keine Lohnabrechnung, kein Dienstplan-Editor, keine Schichtplanung.** Der Dienstplan geht als Arbeitstage je Person ein, nicht als Planungswerkzeug.
- **Keine Integration von Stay Informed** oder anderen Systemen (Interview: nicht gefordert).
- **Keine Genehmigungs- oder Unterschriftsprozesse**, keine Monatsabschlüsse (Interview Abschn. 3: gibt es heute nicht).
- **Keine halben Abwesenheitstage.** Urlaub, Krank, Entlastungstag, Freizeitausgleich und Feiertag gelten ganztägig (A20).
- **Keine Nachtdienste und keine Einträge über Mitternacht.** Ein Eintrag liegt immer an einem Kalendertag. **Ausweg:** Wer über Mitternacht arbeitet, trägt zwei Einträge ein (bis 23:59 am ersten Tag, ab 00:00 am Folgetag). Die Pausenregel gilt dann je Kalendertag. Das gehört in die Kurzdoku.
- **Keine automatische Übernahme von Feiertagen.** Die App schlägt sie für Jahr und Bundesland vor (F-29), gespeichert wird nur, was die Leitung prüft und übernimmt.
- **Keine Rechtsprüfung der Arbeitszeit.** Die Pausenregel folgt § 4 ArbZG, weitere Höchstgrenzen (Tages- oder Wochenhöchstarbeitszeit, Ruhezeit) werden nicht geprüft und nicht gemeldet.
- **Kein Eintragen am Tastenhandy.** Die Person nutzt Tablet oder PC.
- **Keine verbindliche Aufbewahrungsfrist.** Die Frist ist offen (Interview Abschn. 4: „weiß ich nicht“). Die Lösung löscht nichts, die Frist muss der Träger klären.
- **Keine Offline-Erfassung.** Ohne Internet ist kein Eintragen möglich.
- **Keine Datensicherung durch die Lösung selbst** (Free-Tarif ohne Backups). Der Ersatz ist der Monatsbogen (F-18); ein CSV-Export ist gestrichen (F-25).
- **Keine echten Personendaten im Schulprojekt.** Der Echtbetrieb braucht vorher die Zustimmung des Trägers zur Datenverarbeitung (siehe Abschnitt 5.3).

## 5 Offene Fragen und Annahmen

Die Kita kann nicht befragt werden. Jede Lücke und jeder Widerspruch ist deshalb als Annahme festgelegt. Wie jede Annahme entstanden ist, steht im Plan; hier die Zuordnung zu den Anforderungen.

### 5.1 Annahmen A1–A15 (Wortlaut und Begründung im Plan, Abschnitt 1a)

| Annahme | Thema | Wirkt auf |
|---|---|---|
| A1 | Sommerferien: Schließtage zentral als Urlaub oder Freizeitausgleich | F-07, F-21 |
| A2 | Beginn und Ende speichern, nichts löschen, Monatsbogen als PDF, Pause nach § 4 ArbZG | F-01, F-06, F-17, F-18, NF-07 |
| A3 | Entlastungstag wie Urlaub, ohne Kontingent | F-07, F-23 |
| A4 | Tagessoll = (Grundzeit + VZ) ÷ Arbeitstage laut Dienstplan | F-05 |
| A5 | Arbeitstage aus dem Dienstplan, nicht fest 5 | F-04, F-05 |
| A6 | Pause automatisch, Lücken zählen, > 6 h = 30 min, > 9 h = 45 min | F-06 |
| A7 | Dienstbesprechung 14-tägig, zählt zur VZ, frei eingetragen | F-01 |
| A8 | Vertretung ohne Sonderregel | F-10 |
| A9 | Feiertag an dienstfreiem Tag ohne Gutschrift | F-08 |
| A10 | Fortbildung = tatsächliche Stunden, Minus möglich | F-09 |
| A11 | Dauerhafte Speicherung, Träger mit Lesezugriff, PDF zum Ausdrucken | F-15, F-16, F-18, NF-06, NF-07 |
| A12 | Eintragen von zu Hause und privaten Handys, keine Kosten: **angepasst, siehe 5.3** | NF-03, NF-04, NF-05 |
| A13 | Digital ist führend, Ausdruck ist Kopie | F-18 |
| A14 | Übertrag wird immer neu berechnet, Änderungen bleiben sichtbar | F-02, F-13, F-17 |
| A15 | Leitung pflegt Soll, VZ, Urlaubsanspruch, Startsaldo, gültig ab Datum | F-04, F-13 |

### 5.2 Ergänzende Annahmen A16–A22 (neu in AP 3 und AP 5)

Beim Rechnen der Testfälle zeigten sich Lücken, die A1–A15 nicht schließen. Sie sind hier festgelegt, von Carsten am 10.12.2026 entschieden und in die Annahmentabelle des Plans übernommen.

| Nr. | Offener Punkt | Festgelegte Annahme | Begründung |
|---|---|---|---|
| A16 | Das Tagessoll ist nicht immer in ganzen Minuten teilbar (27:30 ÷ 4 = 6:52:30, 27:30 ÷ 7 = 3:55:42,857) | **Keine Rundung, die Stunden müssen genau sein.** Intern wird in 1/420 Sekunden gerechnet. 420 ist das kleinste gemeinsame Vielfache von 1 bis 7, damit Wochensoll ÷ n für jede Zahl n von Arbeitstagen exakt aufgeht. Summen für Woche, Monat und Saldo werden nie zwischengerundet. **Gerundet wird nur die Anzeige**, auf ganze Sekunden (halbe aufwärts), Sekunden werden nur gezeigt, wenn der Wert nicht glatt ist. Bei n = 7 zeigt ein Tag 3:55:43, die Woche ergibt trotzdem genau 27:30, weil aus den exakten Werten summiert wird | Entscheidung Carsten. Ein Rechnen mit gerundeten Tageswerten würde driften (7 × 3:55:43 = 27:30:01, über 52 Wochen 52 s Abweichung). Mit 1/420 s bleibt die Summe auf die Sekunde genau, ohne Bruchzahlen oder Dezimalrechnung (T-42, T-48 bis T-51) |
| A17 | Worauf beziehen sich die Pausenschwellen? | Auf die **Summe** der Einträge eines Tages, nicht auf die Spanne. Überlappende Einträge werden zusammengelegt. Die Regel gilt für alle Eintragsarten, **auch Fortbildung**, und für jeden Wochentag | Folgt A6 („Tagesarbeitszeit“). Entscheidung Carsten: Fortbildung ist Arbeitszeit, deshalb gilt die Pausenregel (T-26). Bei Kernzeit plus Abendtermin (T-13) zählt die lange Lücke als Pause |
| A18 | Ab wann kommt der Hinweis auf Plusstunden? | Hinweis bei Gesamtsaldo ≥ Grenze, nur Plus. **Die Leitung stellt die Grenze ein, Vorgabe 40:00** | Interview „40 bis 50“, Entscheidung Carsten. Kann-Anforderung, wird gebaut (T-38, T-39, T-44, T-45) |
| A19 | Zählen noch nicht vergangene Tage einer Woche oder eines Monats zum Soll? | **Nein.** Die laufende Woche und der laufende Monat zeigen das Soll **bis heute**. Vergangene Zeiträume werden voll gerechnet | Entscheidung Carsten, sonst stünde mitten in der Woche ein künstliches Minus. T-43 |
| A20 | Halbe Abwesenheitstage, Abwesenheit plus Arbeit am selben Tag | Abwesenheiten gelten ganztägig. Wird an einem Tag mit Gutschrift zusätzlich gearbeitet, zählt die Arbeit obendrauf (T-24) | Interview nennt keine halben Tage. Einfachere Regel, weniger Fehlerquellen |
| A21 | Gibt es Sa und So? | **Ja, es gilt Mo–So.** VZ kann auch am Wochenende genutzt werden. Sa und So sind normale Tage: Ist zählt mit Pausenregel, Soll gibt es nur an Dienstplan-Tagen. Die Zahl der Arbeitstage n je Woche kann 1 bis 7 sein | Entscheidung Carsten. Die frei einteilbare VZ (Interview Abschn. 2) schließt das Wochenende nicht aus. T-29, T-46, T-47, T-48, T-49 |
| A22 | Ab wann gelten geänderte Stammdaten? | Jeder Tag wird mit der Arbeitszeit gerechnet, die für diesen Zeitraum festgelegt war (Variante A). Nachträgliche Änderungen verändern frühere Tage nicht | Entscheidung Carsten, folgt A15. Soll und Gutschrift eines Tages bleiben stabil, wenn der Vertrag sich ändert (T-37) |
| A23 | Zählt ein vergangener Diensttag ohne Eintrag? | **Ja, als offen mit Ist 0:00, also als Minus.** Das Soll des Tages bleibt, bis die Person einträgt oder eine Abwesenheit bucht. Der Tag zählt in Woche, Monat und Übertrag gleich (T-54) | Entscheidung Carsten (10.12.2026), Umsetzung im Rechenkern und in der Oberfläche („offen“). Der UI-Entwurf nahm offene Tage aus der Summe; so stimmen Woche, Monat und Übertrag überein. Heutige und künftige Tage zählen nicht (A19) |
| A24 | Wie wird übertragener Resturlaub verbraucht? | Urlaub wird zuerst vom Übertrag aus dem Vorjahr abgezogen, danach vom neuen Anspruch. Der Rest des Übertrags verfällt am Verfall-Stichtag (Vorgabe 31.03., einschließlich, die Leitung stellt ihn ein). **Bestätigt von Carsten, 10.12.2026** | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; sonst würde der Übertrag am 31.03. unnötig verfallen |
| A25 | Austritt, offene Tage, Resturlaub-Übertrag: Randfälle | Austrittsdatum = **letzter Arbeitstag**; ab dem Folgetag kein Soll und keine offenen Tage, der Endsaldo bleibt fest. „Heute“ zählt nicht als offen. Kein anteiliger Urlaubsanspruch. Der Anspruch eines Vorjahres ist der Vertrag zum 31.12. dieses Jahres | Entscheidung Carsten 10.12.2026, Logiklücke/Erweiterung, nicht im Interview; Umsetzung F-32 bis F-34 (Commits d64ae4e, d7c5303) |

### 5.3 Anpassung A12: Cloud statt lokaler Lösung

**Vorläufige Fassung (Aufgabe 1):** lokale, kostenlose Lösung im Kita-Netz.

**Entschieden in Aufgabe 3:** Supabase Free (Region EU, Frankfurt) und Cloudflare statt lokaler Lösung.

**Hauptgrund:** Die Kita wünscht, dass Beschäftigte „am Ende des Tages, gerne auch zu Hause“ auf ihrem privaten Handy eintragen (Interview Abschn. 4). Das kann eine rein lokale Lösung im Kita-Netz nicht leisten. Folgerung, vom Interview nicht ausdrücklich genannt: Wer krank ist, könnte bei einer lokalen Lösung erst nach der Rückkehr in die Kita nachtragen. Bis dahin wäre der Saldo falsch, und Einträge gingen leicht vergessen. Dass Nachtragen grundsätzlich erlaubt ist, steht im Interview (Abschn. 2: „Das machen die Mitarbeitenden selbst, und sie dürfen das auch rückwirkend tun“). Der Krankheitsfall beim Nachtragen ist unsere Folgerung.

**Zweiter Grund:** Die VZ kann auch am Wochenende genutzt werden (A21), meist von zu Hause. Auch das kann eine lokale Lösung in der Kita nicht leisten. Dass das Wochenende gemeint ist und meist zu Hause gearbeitet wird, ist eine Folgerung aus der „frei einteilbaren“ VZ (Interview Abschn. 2), keine ausdrückliche Aussage.

**Weitere Gründe:** keine Kosten (Free-Tarif, eigene Anforderung NF-04), EU-Standort mit Auftragsverarbeitungsvertrag (Supabase-DPA, Träger als Kontoinhaber), kein eigener Server zu betreuen.

**Lesart „keine Cloud“:** „Eine Cloud haben wir auch nicht“ (Interview Abschn. 4) beschreibt den Ist-Stand und ist kein Verbot. Die Kita nutzt mit Stay Informed bereits einen Online-Dienst. Der Wunsch „keine Kosten“ bleibt eine eigene Anforderung (NF-04) und wird vom Free-Tarif erfüllt. Die Lösung weicht damit vom Ist-Stand „keine Cloud“ ab, nicht von einer Vorgabe.

**Grenzen des Free-Tarifs:** Pausieren nach einer Woche ohne Zugriff (Cron-Job, NF-10), keine automatischen Backups (Monatsbogen; CSV-Export gestrichen, F-25), keine Verfügbarkeitsgarantie.

**Offenes Risiko:** Der Träger muss der Cloud-Lösung samt Auftragsverarbeitungsvertrag zustimmen (siehe 5.5).

### 5.4 Widersprüche im Interview und wie sie entschieden sind

| Widerspruch | Entscheidung | Annahme |
|---|---|---|
| Pause „muss eingetragen werden“ (Abschn. 1) gegen „wird nicht mitgeschrieben“ (Abschn. 2) | Automatisch abgezogen, nichts eintragen | A6 |
| Alle arbeiten 5 Tage, aber eine Kollegin nur Mo–Do | Arbeitstage kommen aus dem Dienstplan | A5 |
| Mitteln (5:24) gegen unterschiedlich lange Tage | Gemitteltes Tagessoll gilt für Krank, Urlaub, Feiertag (T-18) | A4 |
| Vertretung „Plusstunden“ obwohl weniger Stunden | Gezählt wird, was gearbeitet wurde (T-27, T-28) | A8 |
| Eintragen „gerne auch zu Hause“ auf privaten Handys gegen „Eine Cloud haben wir auch nicht“ (Ist-Stand, kein Verbot) | Cloud mit EU-Standort, weil nur sie das Eintragen von zu Hause erlaubt; keine Kosten bleibt eigene Anforderung | A12 |
| Kein Monatsabschluss gegen genauer Übertrag | Übertrag wird immer neu berechnet | A14 |
| Digital gewünscht, am Ende ausdrucken | Digital führend, Ausdruck ist Kopie | A13 |
| Dienstbesprechung „jeden Mittwoch“ (Abschn. 1) gegen „alle 2 Wochen“ (Abschn. 2) | Für die Berechnung egal, wird frei eingetragen | A7 |
| „Jeder sieht nur seine Zeiten“ gegen heutige Mappe „alle sehen alles“ | Zielzustand ist die Rollenregel | F-16 |

### 5.5 Offene Punkte ohne Antwort der Kita

Diese Punkte bleiben offen und werden **nicht** als Rückfrage an die Kita gestellt, sondern im Video und in der Kurzdoku als Grenze benannt:
- Aufbewahrungsfrist und gewünschtes Format des Trägers (A11: dauerhaft speichern, PDF anbieten).
- Zustimmung des Trägers zur Cloud-Lösung und zum Auftragsverarbeitungsvertrag (A12).
- Bundesland der Kita und damit die Feiertage (Leitung pflegt sie).
- Wie die Sommerschließung in der Kita wirklich gezählt werden soll (A1 lässt beides zu).
