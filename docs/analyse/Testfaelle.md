---
projekt: Kita Sonnenschein – Digitale Arbeitszeiterfassung
arbeitspaket: AP 5 Testfälle mit Zahlen
aufgabe: 2d / Abgabe 2
stand: 10.12.2026
status: Entwurf, Rechenwege von Hand erstellt, Prüfung durch Carsten und danach Ayleen offen
---

# Testfälle mit Zahlen

Erweiterung der Tabelle „Arbeitszeiten und Verfügungszeiten“ aus dem Plan zu einer vollständigen Testfalltabelle. **54 Testfälle (T-01 … T-54)**, jeder mit Bezug zur Anforderung (siehe [Anforderungsanalyse](Anforderungsanalyse.md)), Eingabe, erwartetem Ergebnis in h:mm und Rechenweg. Alle Personen und Daten sind erfunden.

Dieselben Fälle liegen maschinenlesbar in [`testfaelle.json`](testfaelle.json) (Array aus `{ id, beschreibung, eingabe, erwartet }`). Der Rechenkern (AP 8) nutzt sie als Abnahmetests, die Oberfläche (AP 6, AP 9) als Bedienszenarien: Jeder Fall muss sich in der App eingeben und das Ergebnis ablesen lassen.

> **Vier-Augen-Prinzip:** Die Erwartungswerte wurden unabhängig vom Rechenkern erstellt und Schritt für Schritt von Hand durchgerechnet. Als Gegenprobe der Rechnung wurde zusätzlich ein Wegwerf-Skript über die ersten 51 Fälle laufen gelassen (0 Abweichungen); T-52 bis T-54 kamen später dazu und wurden von Hand gerechnet und im Rechenkern bestätigt; es liegt nicht im Repo und ist kein Teil des Rechenkerns. **Offen:** Nachrechnen durch Carsten, danach Prüfung durch Ayleen.

## Rechenregeln (Kurzfassung)

Intern wird **exakt und ohne Rundung** gerechnet, Eingaben (Beginn, Ende, Grundzeit, VZ) sind ganze Minuten. Details und Quellen: Annahmen A1–A22 im Plan.

1. **Tagessoll** = (Grundzeit + VZ je Woche) ÷ Arbeitstage laut Dienstplan, **ohne Rundung**, exakt (A4, A5, A16). Intern in 1/420 Sekunden, weil 420 = kgV von 1 bis 7 ist und die Division durch jede Zahl n = 1 … 7 aufgeht. Beispiel 27:30 ÷ 4 = 6:52:30, 27:30 ÷ 7 = 3:55:42,857 s. An Tagen ohne Dienstplan ist das Soll 0 (A9). Es gelten Mo–So, die Arbeitstage n können 1 bis 7 sein (A21); Sa und So sind normale Tage, Einträge zählen mit Pausenregel.
2. **Pause** (A6, A17): Summe der Einträge eines Tages **> 6:00** → mindestens 30 min, **> 9:00** → mindestens 45 min. Berechnet wird die Summe der Einträge, nicht die Spanne vom ersten Beginn bis zum letzten Ende. Lücken zwischen Einträgen zählen als Pause, abgezogen wird nur die fehlende Differenz. Überlappende Einträge werden zusammengelegt. Die Regel gilt für alle Eintragsarten, auch Fortbildung.
3. **Ist** = Einträge des Tages nach Pausenabzug + Gutschrift. Gutschrift = Tagessoll bei Urlaub, Krank, Entlastungstag (A3) und Feiertag, nur an Tagen mit Soll und höchstens einmal je Tag. Arbeit an einem Tag mit Gutschrift zählt zusätzlich. Freizeitausgleich schreibt nichts gut (A1).
4. **Saldo** = Ist − Soll, summiert aus den exakten Werten über Tag, Woche (Mo–So), Monat, ohne Drift. Zwischensummen werden nie gerundet. Die laufende Woche und der laufende Monat zählen nur **bis heute** (A19). **Übertrag** = Startsaldo + alle Salden ab Startdatum, immer neu aus den Einträgen berechnet (A14, A15).
5. **Anzeige:** Dauer `h:mm` (`5:24`, `0:08`, `25:00`), **mit Sekunden nur, wenn der Wert nicht glatt ist** (`6:52:30`). Gerundet wird nur die Anzeige, auf ganze Sekunden (halbe aufwärts, Betrag ohne Vorzeichen): 3:55:42,857 wird als `3:55:43` angezeigt, die Woche mit 7 solchen Tagen ergibt trotzdem exakt `27:30`. Salden mit Vorzeichen (`+1:54`, `-2:24`, `-0:52:30`, `0:00`), negatives Vorzeichen als Bindestrich `-`.
6. **Hinweis** auf Plusstunden: Gesamtsaldo ≥ Grenze. Die Leitung stellt die Grenze ein, Vorgabe 40:00 (A18).

## Eingabeformat in `testfaelle.json`

Die Felder von `eingabe` entsprechen den Datenstrukturen von `web/js/rechenkern.js` (Zeilen wie in den Tabellen der Migration). Eine Testfunktion ruft je nach `abfrage.typ` eine Rechenfunktion auf.

```json
{
  "id": "T-04",
  "beschreibung": "[F-06] Über 6 h ohne Lücke: 30 min Abzug",
  "eingabe": {
    "vertraege":     [{ "gueltig_ab": "2026-01-01", "grundzeit_min": 1500, "vz_min": 120 }],
    "dienstplan":    [{ "gueltig_ab": "2026-01-01", "wochentag": 1 }],
    "zeiteintraege": [{ "datum": "2026-12-07", "art": "kernzeit", "beginn": "08:00", "ende": "15:00" }],
    "abwesenheiten": [{ "von": "2026-12-09", "bis": "2026-12-09", "art": "urlaub" }],
    "feiertage":     ["2026-12-25"],
    "abfrage":       { "typ": "tag", "datum": "2026-12-07" }
  },
  "erwartet": { "ist": "6:30", "pause_abzug": "0:30" }
}
```

(Im Beispiel gekürzt: `dienstplan` hat in der Datei je Diensttag eine Zeile, `wochentag` 1 = Montag … 7 = Sonntag.)

| Feld | Bedeutung | Rechenkern-Funktion |
|---|---|---|
| `vertraege` | Wochen-Grundzeit und VZ in Minuten, gültig ab Datum | Eingabe für `sollAm` |
| `dienstplan` | eine Zeile je Diensttag, gültig ab Datum | Eingabe für `sollAm` |
| `zeiteintraege` | `datum`, `art`, `beginn`, `ende` (`HH:MM`) | Eingabe für `tagesBilanz` |
| `abwesenheiten` | Zeitraum `von`–`bis`, `art` = `urlaub`, `krank`, `entlastungstag`, `freizeitausgleich` | Eingabe für `tagesBilanz` |
| `feiertage` | Liste von Datumsangaben | Eingabe für `tagesBilanz` |

**`abfrage`** legt fest, was berechnet wird:

| `typ` | Zusatzfelder | Funktion | prüfbare Felder in `erwartet` |
|---|---|---|---|
| `tagessoll` | `datum` | `sollAm` | `tagessoll` |
| `tag` | `datum` | `tagesBilanz` | `soll`, `ist`, `saldo`, `pause_abzug` |
| `woche` | `datum` (irgendein Tag der Woche), optional `heute` | `wochenSaldo` | `soll`, `ist`, `saldo` |
| `monat` | `datum` (irgendein Tag des Monats), optional `heute` | `monatsSaldo` | `soll`, `ist`, `saldo` |
| `periode` | `von`, `bis` | `periodenSumme` | `soll`, `ist`, `saldo` |
| `uebertrag` | `bis`, `startsaldo_min`, `startdatum`, optional `grenze_min` (Standard 2400 = 40:00) | `uebertrag` | `uebertrag`, bei T-38, T-39, T-44, T-45 zusätzlich `hinweis_plus` |
| `resturlaub` | `jahr`, `urlaubsanspruch_tage` | neue Funktion (Kann, wird gebaut) | `resturlaub` |

Regeln für den Abgleich:
- Geprüft werden nur die Felder, die in `erwartet` stehen. `tagessoll`, `soll`, `ist`, `pause_abzug` stehen als `h:mm` (oder `h:mm:ss`, wenn Sekunden ≠ 0) ohne Vorzeichen, `saldo` und `uebertrag` mit `+`/`-` (0 ohne Vorzeichen). Angezeigte Werte sind auf ganze Sekunden gerundet; verglichen wird der Anzeigetext, nicht ein gerundeter Zwischenwert. Wer aus angezeigten Werten summiert, erhält falsche Ergebnisse (siehe T-49). Minus als Bindestrich `-`.
- `heute` (nur T-43): Tage nach diesem Datum zählen weder zu Soll noch zu Ist, auch ihre Einträge nicht. Ohne `heute` wird die volle Woche bzw. der volle Monat gerechnet.
- `grenze_min`: Hinweisgrenze der Leitung in Minuten. `hinweis_plus` ist wahr, wenn der Übertrag ≥ Grenze ist.
- `pause_abzug` ist `abzugMin` aus `istAusEintraegen` bzw. `pauseAbzugMin` aus `tagesBilanz`.
- **Neue Funktionen nötig** (Kann-Anforderungen, werden gebaut): `hinweis_plus` (T-38, T-39, T-44, T-45) und `resturlaub` (T-40). Bis sie existieren, dürfen diese Fälle als „offen“ laufen.
- Gegenüber den Konventionen des Rechenkerns gibt es **keine Abweichung**. Fälle zu Eingabefehlern (Ende vor Beginn, Eintrag über Mitternacht) sind absichtlich nicht im JSON: Der Rechenkern ignoriert solche Zeilen, abgewiesen wird in Formular und Datenbank (siehe P-03).

## Personen und Zeiträume

| Kürzel | Person (erfunden) | Grundzeit + VZ | Dienst | Tagessoll |
|---|---|---|---|---|
| Leitung | Leitung nach Interviewbeispiel | 25:00 + 2:00 = 27:00 | Mo–Fr | 5:24 |
| Kollegin | Kollegin nach Interviewbeispiel | 21:00 + 2:00 = 23:00 | Mo–Do | 5:45 |
| Teilzeitkraft | Teilzeitkraft für den Monatsfall | 10:00 + 1:00 = 11:00 | Mo + Mi | 5:30 |
| Zweitkraft | Zweitkraft für den nicht glatten Fall | 24:00 + 3:30 = 27:30 | Mo–Do | 6:52:30 |
| Zweitkraft 7 | dieselbe Zeit auf 7 Tage verteilt | 24:00 + 3:30 = 27:30 | Mo–So | 3:55:42,857 (Anzeige 3:55:43) |

Die Beispielzeiten des Interviews (8–13, 8–15, 8–14, 8–13 + 14–17, 16–17 + 17–17:15) sind unverändert enthalten. Die Kollegin Mo–Do mit „23:00 bei 30 min Pause“ im Plan ist T-31 (Grundzeit 21:00 und VZ 2:00 sind im Interview nicht genannt, Carsten hat sie festgelegt und bestätigt). Kalender: 07.12.2026 ist ein Montag, 01.02.2027 und 01.03.2027 ebenfalls.

## Testfalltabelle

> Rechenwege meist in Minuten, bei nicht glatten Werten in Sekunden. „Pflichtpause“ = 30 min bei > 6:00, 45 min bei > 9:00. Der Rechenweg zeigt jeden Zwischenschritt.

### Tagessoll (A4, A5, A16)

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-01 | F-05 | Leitung: Grundzeit 25:00 + VZ 2:00, Dienst Mo–Fr. Tag: Mo 07.12.2026 | Tagessoll **5:24** | 25:00 = 1500 min, 2:00 = 120 min → Wochensoll 1620 min.<br>1620 ÷ 5 Arbeitstage = 324 min.<br>324 = 5 × 60 + 24 → **5:24**. |
| T-02 | F-05 | Kollegin: Grundzeit 21:00 + VZ 2:00, Dienst Mo–Do. Tag: Mo 07.12.2026 | Tagessoll **5:45** | 1260 + 120 = 1380 min Wochensoll (21:00 + 2:00 = 23:00).<br>1380 ÷ 4 Arbeitstage = 345 min = 5 × 60 + 45 → **5:45**.<br>Gegenprobe: ÷ 5 wäre 276 min = 4:36 → falsch. |
| T-03 | F-05 | Zweitkraft: Grundzeit 24:00 + VZ 3:30 (= 27:30), Dienst Mo–Do. Tag: Mo 07.12.2026 | Tagessoll **6:52:30** | 1440 + 210 = 1650 min Wochensoll = 99 000 s.<br>99 000 ÷ 4 = 24 750 s (geht ohne Rest auf).<br>24 750 s = 6 h (21 600 s) + 3 150 s; 3 150 s = 52 min (3 120 s) + 30 s → **6:52:30**.<br>Gegenprobe: 4 × 6:52:30 = 27:30:00, das Wochensoll bleibt genau 27:30. |
| T-41 | F-05 | Zweitkraft 24:00 + 3:30, Dienst Mo–Do, Mo 07.12.2026: Kernzeit 08:00–14:00 | Soll **6:52:30**, Ist 6:00, Saldo **-0:52:30** | Soll 24 750 s = 6:52:30 (T-03).<br>08:00–14:00 = 6:00 = 21 600 s, nicht > 6:00 → keine Pause.<br>Saldo = 21 600 − 24 750 = −3 150 s = −(52 min 30 s) → **-0:52:30**. |
| T-48 | F-05 | Zweitkraft 24:00 + 3:30 (= 27:30), Dienst Mo–So (7 Tage). Tag: Mo 07.12.2026 | Tagessoll **3:55:43** (exakt 3:55:42,857) | 1650 min = 99 000 s Wochensoll.<br>99 000 ÷ 7 = 14 142,857… s, exakt gerechnet (intern in 1/420 s: 99 000 × 420 ÷ 7 = 5 940 000, ohne Rest).<br>14 142,857 s = 3 h (10 800 s) + 3 342,857 s; 3 342,857 s = 55 min (3 300 s) + 42,857 s.<br>Anzeige: 42,857 s auf ganze Sekunden gerundet = 43 s → **3:55:43**. Nur die Anzeige wird gerundet. |

### Pausenregel (A6, A17)

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-04 | F-06 | Leitung, Mo 07.12.2026, Kernzeit 08:00–15:00 | Ist **6:30**, Pausenabzug 0:30 | Summe 8:00–15:00 = 420 min.<br>420 > 360 → Pflichtpause 30 min. Lücke 0 min → Abzug 30 min.<br>420 − 30 = 390 min = **6:30**. |
| T-05 | F-06 | Leitung, Mo 07.12.2026, Kernzeit 08:00–14:00 | Ist **6:00**, Pausenabzug 0:00 | Summe = 360 min.<br>360 > 360 trifft nicht zu → keine Pause. Ist = 360 min = **6:00**. |
| T-06 | F-06 | Leitung, Mo 07.12.2026, Kernzeit 08:00–14:01 | Ist **5:31**, Pausenabzug 0:30 | Summe = 361 min > 360 → Pflichtpause 30 min, Lücke 0 → Abzug 30.<br>361 − 30 = 331 min = 5 × 60 + 31 → **5:31**. |
| T-07 | F-06 | Leitung, Mo 07.12.2026, Kernzeit 08:00–13:00 + 14:00–17:00 | Ist **8:00**, Pausenabzug 0:00 | Summe 300 + 180 = 480 min > 360 → Pflichtpause 30 min.<br>Lücke 13:00–14:00 = 60 min ≥ 30 → Abzug 0.<br>Ist = 480 min = **8:00**. |
| T-08 | F-06 | Leitung, Mo 07.12.2026, Kernzeit 08:00–12:00 + 12:15–17:15 | Ist **8:45**, Pausenabzug 0:15 | Summe 240 + 300 = 540 min. 540 > 360, aber nicht > 540 → Pflichtpause 30 min.<br>Lücke 12:00–12:15 = 15 min → fehlend 30 − 15 = 15 min.<br>540 − 15 = 525 min = 8 × 60 + 45 → **8:45**. |
| T-09 | F-06 | Leitung, Mo 07.12.2026, Kernzeit 08:00–17:00 | Ist **8:30**, Pausenabzug 0:30 | Summe = 540 min. 540 > 540 trifft nicht zu → Pflichtpause 30 min.<br>540 − 30 = 510 min = **8:30**. |
| T-10 | F-06 | Leitung, Mo 07.12.2026, Kernzeit 07:00–17:00 | Ist **9:15**, Pausenabzug 0:45 | Summe = 600 min > 540 → Pflichtpause 45 min, Lücke 0 → Abzug 45.<br>600 − 45 = 555 min = 9 × 60 + 15 → **9:15**. |
| T-11 | F-06 | Leitung, Mo 07.12.2026, Kernzeit 08:00–17:01 | Ist **8:16**, Pausenabzug 0:45 | Summe = 541 min > 540 → Pflichtpause 45 min.<br>541 − 45 = 496 min = 8 × 60 + 16 → **8:16**. |
| T-12 | F-06 | Leitung, Mo 07.12.2026, Kernzeit 07:00–12:00 + 12:30–17:30 | Ist **9:45**, Pausenabzug 0:15 | Summe 300 + 300 = 600 min > 540 → Pflichtpause 45 min.<br>Lücke 12:00–12:30 = 30 min → fehlend 45 − 30 = 15 min.<br>600 − 15 = 585 min = 9 × 60 + 45 → **9:45**. |
| T-13 | F-06 | Leitung, Mo 07.12.2026: Kernzeit 08:00–13:00 + Verfügungszeit 18:00–19:30 | Ist **6:30**, Pausenabzug 0:00 | Summe 300 + 90 = 390 min > 360 → Pflichtpause 30 min.<br>Lücke 13:00–18:00 = 300 min ≥ 30 → Abzug 0.<br>Ist = 390 min = **6:30** (kein Abzug, siehe A6). |
| T-46 | F-06 | Leitung (Mo–Fr), Sa 12.12.2026: Verfügungszeit 09:00–16:00 | Soll 0:00, Ist **6:30**, Saldo **+6:30**, Pausenabzug 0:30 | Samstag ist kein Dienstplantag → Soll 0.<br>09:00–16:00 = 420 min > 360 → Pflichtpause 30, Lücke 0 → Abzug 30.<br>420 − 30 = 390 min = **6:30**. Saldo = 390 − 0 = **+6:30**. |

### Gestückelte Zeiten, Überlappung, Anzeige

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-14 | F-01 | Leitung, Mo 07.12.2026, Verfügungszeit 16:00–17:00 + 17:00–17:15 | Ist **1:15**, Pausenabzug 0:00 | 60 + 15 = 75 min. 75 < 360 → keine Pause.<br>75 min = 1 × 60 + 15 → **1:15**. |
| T-15 | F-14 | Leitung, Mo 07.12.2026, Verfügungszeit 09:00–09:08 | Ist **0:08**, Tagessaldo **-5:16** | 09:00–09:08 = 8 min → **0:08** (Minuten immer zweistellig).<br>Soll 5:24 = 324 min. Saldo = 8 − 324 = −316 min = −(5 × 60 + 16) → **-5:16**. |
| T-16 | F-01 | Leitung, Mo 07.12.2026: 08:00–12:00 und 11:00–13:00 (überlappen 11:00–12:00) | Ist **5:00** | Zusammengelegt: 08:00–13:00 = 300 min (nicht 240 + 120 = 360).<br>300 < 360 → keine Pause. Ist = **5:00**. |

### Urlaub, Krankheit, Entlastungstag, Freizeitausgleich, Feiertag (A1, A3, A9)

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-17 | F-07 | Leitung, Mi 09.12.2026: Urlaub | Soll 5:24, Ist **5:24**, Saldo 0:00 | Tagessoll = 1620 ÷ 5 = 324 min (siehe T-01).<br>Urlaub schreibt das Tagessoll gut: Ist = 324 min = **5:24**.<br>Saldo = 324 − 324 = **0:00**. |
| T-18 | F-07 | Kollegin (Mo–Do), Di 08.12.2026 (üblich 14:00–17:00 = 3:00): Krank | Soll 5:45, Ist **5:45**, Saldo 0:00 | Tagessoll 1380 ÷ 4 = 345 min (T-02).<br>Krank schreibt das Tagessoll gut, nicht die 3:00 des Tages: Ist = 345 min = **5:45**. Saldo 0. |
| T-19 | F-07 | Leitung, Fr 11.12.2026: Entlastungstag | Soll 5:24, Ist **5:24**, Saldo 0:00 | Wie Urlaub: Gutschrift = Tagessoll 324 min = **5:24**. Saldo 0:00. Es gibt kein Kontingent (A3). |
| T-20 | F-07 | Leitung, Do 10.12.2026: Freizeitausgleich | Soll 5:24, Ist **0:00**, Saldo **-5:24** | Soll bleibt 324 min. Freizeitausgleich schreibt nichts gut: Ist = 0.<br>Saldo = 0 − 324 = −324 min → **-5:24** (der Plus-Stand sinkt um 5:24). |
| T-21 | F-08 | Leitung (Mo–Fr), Fr 25.12.2026 ist Feiertag | Soll 5:24, Ist **5:24**, Saldo 0:00 | Freitag ist Arbeitstag → Soll 324 min. Feiertag schreibt 324 min gut. Saldo 0:00. |
| T-22 | F-08 | Kollegin (Mo–Do), Fr 25.12.2026 ist Feiertag | Soll 0:00, Ist **0:00**, Saldo 0:00 | Freitag ist kein Arbeitstag → Soll 0. Ohne Soll keine Gutschrift (A9): Ist 0, Saldo 0:00. |
| T-23 | F-08 | Leitung, Fr 25.12.2026: Feiertag und Urlaub gebucht | Ist **5:24**, Saldo 0:00 | Eine Gutschrift pro Tag: 324 min = **5:24**, nicht 648 min. Saldo 0:00. |
| T-24 | F-08 | Leitung, Fr 25.12.2026 (Feiertag): Kernzeit 08:00–13:00 | Ist **10:24**, Saldo **+5:00** | Gutschrift 324 min + gearbeitet 08:00–13:00 = 300 min (keine Pause, < 360) = 624 min = 10 × 60 + 24 → **10:24**.<br>Saldo = 624 − 324 = 300 min → **+5:00**. |

### Fortbildung (A10)

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-25 | F-09 | Leitung, Mi 09.12.2026: Fortbildung 09:00–13:00 | Ist **4:00**, Saldo **-1:24** | 09:00–13:00 = 240 min < 360 → keine Pause. Ist = **4:00**.<br>Saldo = 240 − 324 = −84 min = −(1 × 60 + 24) → **-1:24**. |
| T-26 | F-09 | Leitung, Mi 09.12.2026: Fortbildung 08:30–16:30 | Ist **7:30**, Saldo **+2:06** | 08:30–16:30 = 480 min > 360 → Pflichtpause 30, Lücke 0 → Abzug 30.<br>480 − 30 = 450 min = **7:30**.<br>Saldo = 450 − 324 = 126 min = 2 × 60 + 6 → **+2:06**. |

### Vertretung (A8)

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-27 | F-10 | Leitung, Mo 07.12.2026: nur Vertretung 14:00–17:00 (statt 08:00–13:00) | Ist **3:00**, Saldo **-2:24** | 14:00–17:00 = 180 min = **3:00**. Keine Sonderregel, das Soll bleibt 324 min.<br>Saldo = 180 − 324 = −144 min = −(2 × 60 + 24) → **-2:24** (Interview: „dann sind es Plusstunden“ ist rechnerisch falsch, siehe A8). |
| T-28 | F-10 | Leitung, Mo 07.12.2026: Kernzeit 08:00–13:00 + Vertretung 14:00–17:00 | Ist **8:00**, Saldo **+2:36** | 300 + 180 = 480 min > 360 → Pflichtpause 30. Lücke 13:00–14:00 = 60 ≥ 30 → Abzug 0. Ist = **8:00**.<br>Saldo = 480 − 324 = 156 min = 2 × 60 + 36 → **+2:36**. |
| T-29 | F-10 | Leitung (Mo–Fr), Sa 12.12.2026: Vertretung 10:00–13:00 | Soll 0:00, Ist **3:00**, Saldo **+3:00** | Samstag ist kein Dienstplantag → Soll 0. 10:00–13:00 = 180 min = **3:00**. Saldo = 180 − 0 = **+3:00**. |

### Wochensaldo

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-30 | F-11 | Leitung, Woche 07.–13.12.2026:<br>Mo Kernzeit 08–13 + VZ 15:00–16:30<br>Di Kernzeit 08–13 + VZ 16–17<br>Mi Urlaub<br>Do Kernzeit 08–13 + VZ 18–19<br>Fr Kernzeit 08–13 | Soll 27:00, Ist **28:54**, Saldo **+1:54** | **Soll:** 5 Arbeitstage × 324 = 1620 min = 27:00.<br>**Mo:** 300 + 90 = 390 min > 360 → Pflichtpause 30; Lücke 13:00–15:00 = 120 → Abzug 0 → 390.<br>**Di:** 300 + 60 = 360, nicht > 360 → 360.<br>**Mi:** Urlaub → 324.<br>**Do:** 300 + 60 = 360 → 360.<br>**Fr:** 300.<br>**Ist:** 390 + 360 + 324 + 360 + 300 = 1734 min = 28 × 60 + 54 = 28:54.<br>**Saldo:** 1734 − 1620 = 114 min = 1 × 60 + 54 → **+1:54**. |
| T-31 | F-11 | Kollegin (Mo–Do), Woche 07.–13.12.2026: Mo 08–17, Di 14–17, Mi 08–17, Do 14–17 | Soll 23:00, Ist **23:00**, Saldo 0:00 | **Soll:** 4 × 345 = 1380 min = 23:00 (Fr, Sa, So ohne Soll).<br>**Mo, Mi:** 540 min, nicht > 540 → Pflichtpause 30 → 510 min = 8:30.<br>**Di, Do:** 180 min < 360 → 3:00.<br>**Ist:** 510 + 180 + 510 + 180 = 1380 min = **23:00**. Saldo **0:00**. |
| T-32 | F-11 | Leitung, Woche 07.–13.12.2026: Mo–Fr je Kernzeit 08:00–13:00, keine VZ eingetragen | Soll 27:00, Ist **25:00**, Saldo **-2:00** | Soll 1620 min = 27:00. Ist 5 × 300 = 1500 min (je Tag < 360, keine Pause) = 25:00.<br>Saldo = 1500 − 1620 = −120 min → **-2:00** (Interview: VZ „eben als Minusstunden“). |
| T-42 | F-11 | Zweitkraft 24:00 + 3:30, Dienst Mo–Do, Woche 07.–13.12.2026: Urlaub Mo–Do | Soll 27:30, Ist **27:30**, Saldo **0:00** | Tagessoll 24 750 s (T-03).<br>Soll: 4 × 24 750 = 99 000 s = 27:30.<br>Ist: 4 Urlaubstage × 24 750 = 99 000 s = **27:30**.<br>Saldo 0. Mit Minutenrundung wären es 4 × 6:53 = 27:32 gewesen, genau diese Drift gibt es nicht mehr. |
| T-43 | F-11 | Wie T-30 (Leitung, Einträge Mo–Fr), aber heute ist Mi 09.12.2026. Do und Fr liegen in der Zukunft | Soll 16:12, Ist **17:54**, Saldo **+1:42** | Gerechnet wird Mo bis Mi (Do 10. und Fr 11. werden abgeschnitten, auch ihre Einträge).<br>**Soll:** 3 × 324 = 972 min = 16:12.<br>**Ist:** Mo 390 + Di 360 + Mi Urlaub 324 = 1074 min = 17 × 60 + 54 = 17:54 (Einträge siehe T-30).<br>**Saldo:** 1074 − 972 = 102 min = 1 × 60 + 42 → **+1:42**. |
| T-47 | F-11 | Leitung (Mo–Fr), Woche 07.–13.12.2026: Mo–Fr je Kernzeit 08:00–13:00, Sa 12.12. Verfügungszeit 10:00–12:00 | Soll 27:00, Ist **27:00**, Saldo **0:00** | Soll 5 × 324 = 1620 min = 27:00 (Sa, So ohne Soll).<br>Ist: 5 × 300 = 1500 min + Sa 120 min (< 360, keine Pause) = 1620 min = **27:00**.<br>Saldo **0:00**. Ohne die Samstags-VZ wäre es -2:00 (T-32). |
| T-49 | F-11 | Wie T-48, Woche 07.–13.12.2026: Urlaub Mo–So | Soll **27:30**, Ist **27:30**, Saldo **0:00** | Tagessoll exakt 99 000 ÷ 7 s (T-48).<br>Soll: 7 × (99 000 ÷ 7) = 99 000 s = 27:30.<br>Ist: 7 Urlaubstage × (99 000 ÷ 7) = 99 000 s = **27:30**. Saldo 0.<br>Zur Warnung: 7 × 3:55:43 (angezeigter Wert) = 27:30:01, das ist **nicht** der Erwartungswert. |

### Monatssaldo

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-33 | F-12 | Teilzeitkraft: Grundzeit 10:00 + VZ 1:00, Dienst Mo + Mi, Februar 2027 (8 Diensttage).<br>Mo 01.02 Kernzeit 08–13 + VZ 14–15 · Mi 03.02 Kernzeit 08:00–13:30 · Mo 08.02 Krank · Mi 10.02 Kernzeit 08–13 + VZ 13:00–14:30 · Mo 15.02 Urlaub · Mi 17.02 Feiertag (Testfeiertag) · Mo 22.02 Fortbildung 09–12 · Mi 24.02 Kernzeit 08:00–13:30 + VZ 18–19 | Soll 44:00, Ist **43:30**, Saldo **-0:30** | **Soll:** Tagessoll (600 + 60) ÷ 2 = 330 min. 8 Diensttage × 330 = 2640 min = 44:00.<br>**01.02:** 300 + 60 = 360, nicht > 360 → 360.<br>**03.02:** 330.<br>**08.02:** Krank → 330.<br>**10.02:** 300 + 90 = 390 > 360 → Pflichtpause 30, Lücke 0 → 360.<br>**15.02:** Urlaub → 330.<br>**17.02:** Feiertag → 330.<br>**22.02:** Fortbildung 180 (< 360).<br>**24.02:** 330 + 60 = 390 > 360; Lücke 13:30–18:00 = 270 ≥ 30 → Abzug 0 → 390.<br>**Ist:** 360 + 330 + 330 + 360 + 330 + 330 + 180 + 390 = 2610 min = 43 × 60 + 30 = 43:30.<br>**Saldo:** 2610 − 2640 = −30 min → **-0:30**. |

### Startsaldo und Übertrag (A14, A15)

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-34 | F-13 | Wie T-33, zusätzlich Startsaldo +12:30 ab 01.02.2027. Frage: Übertrag am 28.02.2027 | Übertrag **+12:00** | Februar-Saldo laut T-33 = −30 min.<br>Startsaldo +12:30 = 750 min.<br>750 + (−30) = 720 min = 12 × 60 → **+12:00**. |
| T-35 | F-13 | Wie T-33, Startsaldo 0:00 ab 01.02.2027. Frage: Übertrag am 28.02.2027 (= Stand zu Beginn März) | Übertrag **-0:30** | Startsaldo 0 + Februar-Saldo (−30 min, T-33) = −30 min → **-0:30**. |
| T-36 | F-02 | Wie T-35, aber der Eintrag Mo 22.02. wurde nachträglich auf Fortbildung 09:00–15:30 geändert. Frage: Übertrag am 28.02.2027 | Übertrag **+2:30** (vorher -0:30) | Neuer Wert 22.02.: 09:00–15:30 = 390 min > 360 → Pflichtpause 30, Lücke 0 → 360 min (vorher 180).<br>Februar-Ist = 2610 − 180 + 360 = 2790 min; Soll 2640 min.<br>Saldo = 150 min = 2 × 60 + 30 → **+2:30**. Differenz zu T-35: +180 min = 3:00. Es gibt keinen gespeicherten Monatswert, der veraltet. |
| T-50 | F-13 | Zweitkraft 24:00 + 3:30, Dienst Mo–So. Urlaub durchgehend von Mo 07.12.2026 bis So 05.12.2027 (52 Wochen = 364 Tage). Zeitraum dieselben 364 Tage | Soll **1430:00**, Ist **1430:00**, Saldo **0:00** | Soll: 52 Wochen × 27:30 = 52 × 99 000 s = 5 148 000 s = 1430:00 (364 Tage × 99 000 ÷ 7 s, ohne Rest).<br>Ist: jeder Tag schreibt dieses exakte Tagessoll gut → ebenfalls 5 148 000 s.<br>Würde jeder Tag auf 3:55:43 gerundet, ergäben 364 Tage 364 × 14 143 = 5 148 052 s = 1430:00:52, also 52 s Abweichung. Erwartet ist genau **1430:00** und Saldo **0:00**. |
| T-51 | F-13 | Wie T-50, aber statt Urlaub: Mo–Fr jeder der 52 Wochen Kernzeit 08:00–13:30 (260 Einträge, in der JSON-Datei ausgeschrieben), Sa und So keine Einträge | Soll **1430:00**, Ist **1430:00**, Saldo **0:00** | Soll wie T-50: 5 148 000 s = 1430:00.<br>Ist je Tag: 08:00–13:30 = 330 min, nicht > 360 → keine Pause. Je Woche 5 × 330 = 1650 min = 27:30. 52 Wochen × 1650 = 85 800 min = 1430:00.<br>Saldo = 0. Mit gerundetem Tagessoll wäre das Soll 1430:00:52 und der Saldo -0:00:52. |
| T-52 | F-11 | Leitung (Mo–Fr), Woche 07.–13.12.2026 (Demo-Woche des Produktvideos, Szene 8): Mo Kernzeit 08–13 + Vertretung 14–17 · Di Kernzeit 08–15 · Mi Urlaub · Do Krank · Fr Kernzeit 08–13 · Sa Verfügungszeit 10–12 | Soll 27:00, Ist **32:18**, Saldo **+5:18** | **Soll:** 5 × 324 = 1620 min = 27:00.<br>**Mo:** 300 + 180 = 480 min > 360 → Pflichtpause 30, Lücke 60 ≥ 30 → Abzug 0 → 480 (T-28).<br>**Di:** 420 − 30 = 390 (T-04).<br>**Mi:** Urlaub 324. **Do:** Krank 324.<br>**Fr:** 300. **Sa:** 120 (< 360, Soll 0).<br>**Ist:** 480 + 390 + 324 + 324 + 300 + 120 = 1938 min = 32 × 60 + 18 = 32:18.<br>**Saldo:** 1938 − 1620 = 318 min = 5 × 60 + 18 → **+5:18**. |
| T-53 | F-26 | Leitung (Mo–Fr), Startsaldo +10:00 ab Mo 07.12.2026. Mo–Mi Urlaub, Do 10.12. Freizeitausgleich. Übertrag am 10.12.2026 | Übertrag **+4:36** | Startsaldo 10:00 = 600 min.<br>Mo–Mi: Urlaub, Saldo je Tag 0.<br>Do: Freizeitausgleich schreibt nichts gut, Soll 324 → Saldo −324 (T-20).<br>600 − 324 = 276 min = 4 × 60 + 36 → **+4:36**. |
| T-54 | F-11 | Leitung (Mo–Fr), Woche 07.–13.12.2026 (vergangen): nur Mo Kernzeit 08:00–13:00, sonst keine Einträge, keine Abwesenheit | Soll 27:00, Ist **5:00**, Saldo **-22:00** | Soll 1620 min = 27:00 (A23: vergangene Diensttage ohne Eintrag zählen als offen).<br>Ist: Mo 300 min (< 360, keine Pause), Di–Fr je 0 = 300 min = **5:00**.<br>Saldo = 300 − 1620 = −1320 min = −(22 × 60) → **-22:00**. |

### Stammdaten ändern sich ab Datum (A15)

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-37 | F-04 | Leitung (Mo–Fr): VZ 2:00 bis 13.12.2026, ab Mo 14.12.2026 VZ 4:00. Urlaub Fr 11.12. und Mo 14.12. Zeitraum 11.–14.12.2026 | Soll 11:12, Ist **11:12**, Saldo 0:00 | **Fr 11.12.:** (1500 + 120) ÷ 5 = 324 min = 5:24.<br>**Sa 12., So 13.:** kein Dienstplantag, Soll 0.<br>**Mo 14.12.:** (1500 + 240) ÷ 5 = 1740 ÷ 5 = 348 min = 5:48.<br>Soll = 324 + 348 = 672 min = 11 × 60 + 12 = **11:12**. Urlaub schreibt je Tag das dann gültige Tagessoll gut → Ist 672 min. Saldo 0:00. |

### Hinweis ab 40 Plusstunden (Kann)

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-38 | F-24 | Leitung, Startsaldo +40:00 ab Mi 09.12.2026, an dem Tag Urlaub. Übertrag am 09.12.2026 | Übertrag **+40:00**, Hinweis **ja** | Urlaubstag: Ist 324 − Soll 324 = 0.<br>Übertrag = 2400 + 0 = 2400 min = 40 × 60 → **+40:00**.<br>Schwelle 40:00 = 2400 min, Vergleich „≥“ → Hinweis ja. |
| T-39 | F-24 | Wie T-38, Startsaldo +39:59 | Übertrag **+39:59**, Hinweis **nein** | 2399 + 0 = 2399 min = 39 × 60 + 59 → **+39:59**. 2399 < 2400 → kein Hinweis. |
| T-44 | F-24 | Leitung, Startsaldo +45:00 ab Mi 09.12.2026 (Urlaub), Grenze 50:00 eingestellt. Übertrag am 09.12.2026 | Übertrag **+45:00**, Hinweis **nein** | Urlaubstag: Saldo 0 → Übertrag 2700 min = 45:00.<br>Grenze 50:00 = 3000 min; 2700 < 3000 → kein Hinweis (mit der Standardgrenze 40:00 gäbe es einen). |
| T-45 | F-24 | Leitung, Startsaldo +30:00 ab Mi 09.12.2026 (Urlaub), Grenze 30:00 eingestellt. Übertrag am 09.12.2026 | Übertrag **+30:00**, Hinweis **ja** | Übertrag = 1800 min = 30:00. Grenze 30:00 = 1800 min, Vergleich „≥“ → Hinweis ja (mit Standardgrenze 40:00 nein). |

### Resturlaub (Kann)

| ID | Anf. | Eingabe | Erwartet | Rechenweg |
|---|---|---|---|---|
| T-40 | F-23 | Leitung, Urlaubsanspruch 30 Tage/Jahr 2027. Mo 01.–Mi 03.03. Urlaub, Do 04.03. Krank, Fr 05.03. Entlastungstag. Frage: Resturlaub 2027 | Resturlaub **27** Tage | Urlaubstage = Mo, Di, Mi = 3 (Krank und Entlastungstag verbrauchen keinen Urlaub, A3).<br>30 − 3 = **27**. |
## Nicht-rechnerische Prüfungen

Für Muss-Anforderungen ohne Zahlenbeispiel. Sie laufen im Testdurchgang (AP 11), nicht im Rechenkern.

| ID | Anf. | Prüfung | Erwartet |
|---|---|---|---|
| P-01 | F-15 | Anmeldung mit erfundenem Testkonto, danach mit falschem Passwort | Richtig: Zugang. Falsch: Fehlermeldung, kein Zugang zu Daten |
| P-02 | F-16, NF-06 | Zwei Testkonten Mitarbeitende A und B: A öffnet Wochen- und Monatsansicht | A sieht nur eigene Einträge und Salden. B-Daten tauchen nirgends auf, auch nicht per direkter Abfrage (SQL-Test in `docs/technik/rls-test`) |
| P-03 | F-03 | Eintrag mit Ende vor Beginn (z. B. 22:00–06:00) speichern. Eintrag am Samstag oder Sonntag speichern | Ende vor Beginn wird abgewiesen mit verständlicher Meldung; die Datenbank lehnt die Zeile ebenfalls ab (`check (ende > beginn)`). Der Wochenend-Eintrag wird gespeichert (A21) |
| P-04 | F-16 | Leitung und Träger melden sich an | Beide sehen alle Beschäftigten. Leitung kann Stammdaten, Dienstplan, Feiertage pflegen. Träger kann nur lesen |
| P-05 | F-17, F-20 | Eintrag ändern und löschen | Historie zeigt je Änderung wer, wann, alter und neuer Wert; nichts wird überschrieben |
| P-06 | F-18 | Monatsbogen für Februar 2027 (Fall T-33) drucken oder als PDF speichern | Tagesliste, Summen 44:00 / 43:30 / -0:30, Übertrag, Druckdatum und Hinweis „Kopie, digitaler Stand gilt“ (A13) |
| P-07 | NF-03 | Aufruf auf Handy (Hochformat), Tablet, PC | Alle Seiten bedienbar, keine Installation |
| P-08 | NF-02 | Testperson ohne Einweisung trägt „08:00–13:00 Kernzeit“ ein | Gespeichert in höchstens 2 Minuten und 5 Bedienschritten |
| P-09 | F-21 | Leitung bucht Schließtage für alle als Urlaub bzw. Freizeitausgleich | Jede Person bekommt den Eintrag; Salden entsprechen T-17 bzw. T-20 |
| P-10 | NF-07 | Eintrag älter als ein Jahr nachtragen | Möglich, nichts wurde automatisch gelöscht |
| P-12 | F-28 | Leitung hat 14.–18.12.2026 als Urlaub für alle gebucht. Sie ändert den Zeitraum auf 14.–16.12. und danach löscht sie die Schließzeit | Nach der Änderung haben alle Personen Urlaub nur noch am 14.–16.12.; Salden stimmen mit T-17. Nach dem Löschen ist bei allen Personen kein Urlaub aus dieser Schließzeit mehr gebucht, Zeiteinträge sind unverändert. Mitarbeitende und Träger sehen die Funktion nicht |
| P-13 | F-29 | Leitung wählt Jahr 2027 und Bundesland, lässt Feiertage vorschlagen, entfernt einen Vorschlag und übernimmt den Rest | Es wird nur gespeichert, was die Leitung übernimmt. Ein schon vorhandener Feiertag wird nicht doppelt angelegt. Ein Feiertag an einem Arbeitstag schreibt danach das Tagessoll gut (T-21), an einem dienstfreien Tag nicht (T-22) |
| P-14 | F-30 | Leitung setzt für Svenja ein Startpasswort. Svenja meldet sich damit an | Beim ersten Anmelden verlangt die App ein eigenes Passwort. Danach gilt nur das neue, das Startpasswort funktioniert nicht mehr. Mitarbeitende und Träger können für andere kein Passwort setzen |
| P-15 | F-31 | Leitung legt ein Konto mit erfundener Testadresse an (Rolle Mitarbeitende), notiert das einmal sichtbare Startpasswort und sperrt das Konto danach. Eine Mitarbeitende und der Träger versuchen dasselbe | Die Person kann sich mit dem Startpasswort anmelden und sieht nur eigene Daten (P-02). Das Startpasswort ist nach dem Schließen nicht mehr abrufbar. Nach dem Sperren ist keine Anmeldung möglich, Daten und Salden bleiben erhalten. Mitarbeitende und Träger können kein Konto anlegen oder sperren. Im Browser kommt kein Admin-Schlüssel vor |
| P-16 | F-32 | Leitung (Mo–Fr, 25:00 + 2:00), Startsaldo 0:00 ab 07.12.2026, Austrittsdatum Mi 09.12.2026, Mo–Mi je Urlaub. Frage: Woche 07.–13.12. und Saldo am 31.12.2026 | Soll 16:12 (3 × 5:24), Ist 16:12, Saldo 0:00. Do und Fr zählen nicht als offen und nicht als Minus. Der Saldo am 31.12.2026 ist unverändert 0:00. Die Leitung sieht „Endsaldo zum 09.12.2026“ und die Person unter „Ausgeschieden (1)“. Austritt = letzter Arbeitstag (A25) |
| P-17 | F-33 | Svenja (Mo–Fr) hat nur am Mo 07.12. einen Eintrag, heute ist Sa 12.12.2026. Mira (Mo–Do) hat alle Diensttage eingetragen | Svenja sieht „4 Tage noch offen“ (Di bis Fr; heute zählt nicht) mit Knopf „Zum ersten offenen Tag“, die Leitung sieht in der Liste „· 4 offene Tage“ bei Svenja, bei Mira 0. Trägt Svenja den Di nach, steht dort 3 |
| P-18 | F-34 | Anspruch 30 Tage. 2026 sind 3 Urlaubstage genommen (Rest 27, T-40). Ansicht Januar 2027, dann 05.01. bis 07.01.2027 Urlaub (3 Tage), danach Ansicht am 01.04.2027 | Ende 2026: 27 Tage Übertrag. Anfang 2027: 27 Übertrag + 30 Anspruch. Nach den 3 Urlaubstagen: Übertrag 24, Anspruch 30 (Übertrag wird zuerst verbraucht, A24). Ab 01.04.2027 ist der Übertrag verfallen (Stichtag 31.03. einschließlich), es bleiben 30. Anspruch eines Vorjahres ist der Vertrag zum 31.12. Stellt die Leitung den Stichtag auf 30.06., bleibt er bis dahin gültig |
| P-23 | F-01, F-05 | Svenja trägt für Sa 12.12.2026 den Block 10:00–12:00 mit Art „Verfügungszeit“ und Begründung „Elterngespräche vorbereitet“ ein; danach Woche 07.–13.12. ansehen (als Svenja und als Leitung bei Svenja). Zum Vergleich ein Block mit Art „Kernzeit“ und ohne Begründung | Das Begründungsfeld erscheint nur bei Art ≠ Kernzeit. Ist 2:00, Soll 0:00, Saldo +2:00 wie bei T-47 (die Art ändert keine Zahl). Die Wochenzeile zeigt „10:00–12:00 (Verfügungszeit)“ mit der Begründung darunter und „Verfügungszeit diese Woche: vorgesehen 2:00 · eingetragen 2:00“. Die Historie nennt Art und Begründung. „Wie geplant bestätigen“ legt weiter Kernzeit an |
| P-24 | NF-09, F-01 | Am iPhone (Safari) als Svenja: Tag öffnen, bei einem Block die Art wählen; Zeitraum buchen öffnen; Monat → Monatsbogen öffnen; Avatar antippen | Das Auswahlmenü der Art schließt nach dem Tippen von selbst; Von/Bis liegen innerhalb der Karte (bei schmaler Breite untereinander); der Monatsbogen zeigt je Tag eine Karte (Datum, Zeiten, Pause, Ist, Soll, ±) ohne Seitwärtswischen, Schrift mindestens 16 px, die Knöpfe „Drucken / als PDF sichern“ und „Schließen“ stehen untereinander; der Avatar öffnet „Mein Konto“ mit Name, Rolle, E-Mail und dem Abschnitt „Passwort ändern“, „Zurück“ führt in die App. Gilt für Mitarbeitende, Leitung und Träger |
| P-19 | F-35 | Anmeldeseite ohne Anmeldung öffnen (Handy, PC) | Kurze Erklärung der App und Anmeldefeld sind sichtbar, keine Personendaten, keine Seitenfehler |
| P-20 | F-36 | Widget-Adresse ohne Anmeldung aufrufen und in eine Testseite einbetten (iframe). Danach trägt die Leitung eine Öffnungszeit und einen Ausfall ein; eine Mitarbeitende versucht dasselbe | Das Widget zeigt Öffnungszeiten und Ausfälle, ohne Namen oder Salden. Eine Änderung der Leitung erscheint nach dem Neuladen. Mitarbeitende und Träger können nichts ändern. Anonyme Abfragen der Personentabellen werden abgewiesen |
| P-21 | F-37 | Leitung bucht für Svenja, die nicht angemeldet ist, einen Tag als Krank | Der Tag zeigt bei Svenja Krank mit Ist 5:24 (T-18). Die Historie vermerkt die Leitung als Urheber. Eine Mitarbeitende kann das für andere nicht, der Träger auch nicht |
| P-22 | F-38 | Leitung bucht für Svenja (Mo–Fr, 25:00 + 2:00) Krank von Mo 14.12. bis So 20.12.2026 | Mo–Fr je Ist 5:24 (Gutschrift 5 × 5:24 = 27:00), Sa und So keine Gutschrift (Soll 0, T-22). Woche: Soll 27:00, Ist 27:00, Saldo 0:00. Ein Zeitraum mit Beginn nach Ende wird abgewiesen |
| P-11 | F-27 | Leitung trägt für Svenja Dienstzeiten je Arbeitstag ein; Svenja öffnet die Tageskarte. Danach Dienstzeiten entfernen und erneut öffnen | Mit Dienstzeiten ist die Karte vorbelegt und „Wie geplant bestätigen“ speichert diese Zeiten. Ohne Dienstzeiten ist die Karte leer, nichts wird vorgeschlagen |

## Rückverfolgung Anforderung → Testfall

| Anforderung | Testfälle |
|---|---|
| F-01 Zeiteintrag, gestückelt, Art je Block | T-14, T-16, P-23 |
| F-02 Nachträge, Neuberechnung | T-36 |
| F-03 Eingabeprüfung | P-03 |
| F-04 Stammdaten ab Datum | T-34, T-37 |
| F-05 Tagessoll | T-01, T-02, T-03, T-18, T-41, T-48, P-23 (VZ-Wochenzeile) |
| F-06 Pause | T-04 bis T-13, T-26, T-46 |
| F-07 Abwesenheiten | T-17 bis T-20 |
| F-08 Feiertag | T-21 bis T-24 |
| F-09 Fortbildung | T-25, T-26 |
| F-10 Vertretung | T-27 bis T-29 |
| F-11 Wochensaldo | T-30 bis T-32, T-42, T-43, T-47, T-49, T-52, T-54 |
| F-12 Monatssaldo | T-33 |
| F-13 Übertrag, Startsaldo | T-34, T-35, T-36, T-50, T-51 |
| F-14 Anzeige h:mm | T-15 (und alle Erwartungswerte) |
| F-15 Anmeldung | P-01 |
| F-16 Rollen | P-02, P-04 |
| F-17 Historie speichern, F-20 Anzeige | P-05 |
| F-18 Monatsbogen | P-06 |
| F-21 Schließtage | P-09 |
| F-26 Freizeitausgleich | T-20, T-53 |
| F-27 Dienstzeiten, Vorbelegung | P-11 |
| F-28 Schließzeit ändern/löschen | P-12 |
| F-29 Feiertage vorschlagen | P-13 |
| F-30 Passwort neu setzen | P-14 |
| F-31 Konten anlegen und sperren | P-15 |
| F-32 Austrittsdatum | P-16 |
| F-33 Offene Tage sichtbar | P-17 |
| F-34 Resturlaub über den Jahreswechsel | P-18 |
| F-35 Anmeldeseite als Landingpage | P-19 |
| F-36 Öffentliches Widget | P-20 |
| F-37 Abwesenheit für eine Person buchen | P-21 |
| F-38 Abwesenheit als Zeitraum | P-22 |
| F-23 Resturlaub (Kann) | T-40 |
| F-24 Hinweis, einstellbare Grenze (Kann) | T-38, T-39, T-44, T-45 |
| NF-01 Korrektheit | alle T-Fälle |
| NF-02, NF-03, NF-06, NF-07 | P-08, P-07, P-02, P-10 |

Ohne eigenen Testfall: F-19 (Person auswählen, wird mit P-04 geprüft), F-22, NF-04, NF-05, NF-08 bis NF-11 – sie werden in der Anforderungsanalyse über ihr Prüfkriterium abgenommen.
