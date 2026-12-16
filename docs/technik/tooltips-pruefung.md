> Stand 16.12.2026: Die Tooltips sind bis auf das (i) am Stundenkonto im Monat entfernt (Teil D der Oberflächen-Aufräumung); die Prüfung unten gilt nur noch historisch.

# Prüfung der Info-Symbole (i)

Anlass: Carsten wollte wissen, wo die (i) wirklich nötig sind und wo der Zusammenhang schnell klar ist.
Maßstab: **Behalten**, wenn der Tipp etwas erklärt, das aus Beschriftung und Umfeld nicht sofort klar ist
(Rechenregeln, Fachbegriffe, Folgen einer Aktion). **Entfernen**, wenn er nur die Beschriftung wiederholt
oder die Zahl/das Feld selbsterklärend ist. **Kürzen**, wenn nötig, aber zu lang.
Alle Tipps laufen über `tip()` in `web/js/ui.js` (44-px-Fläche, Box mit 16 px Schrift). Sonst gibt es keine
Info-Symbole; die zwei `title`-Texte an den Saldo-Plaketten der Personenliste sind Hover-Zusätze und bleiben.

**Vorher 24 Tipps, nachher 20:** 4 entfernt, 15 gekürzt, 2 nur leicht angepasst (Verfall, Startsaldo), 3 unverändert (Pause, Startdatum, Tagessoll-Formel).
Zeilen beziehen sich auf den Stand nach dieser Änderung (entfernte Stellen: Zeile des früheren Tipps).

| Datei:Zeile | Beschriftung | Tipptext (alt, sinngemäß) | Entscheidung | Grund |
|---|---|---|---|---|
| `ansicht-tag.js:42` | Art des Tages | Welche Arten das Tagessoll gutschreiben, Freizeitausgleich, Fortbildung | **gekürzt** | Folge der Auswahl ist nicht erkennbar; Text auf die drei Regeln reduziert |
| `ansicht-tag.js:88` | Pause (automatisch) | wechselnder Text, warum wie viel Pause abgezogen wird | **behalten** | Rechenregel (6 h/9 h, Lücken), kurz und zur Situation passend |
| `ansicht-tag.js:89` | Soll | Formel, Sekunden, Verfügungszeit im Soll, Hinweis zum Eintragen | **gekürzt** | Rechenregel und Fachbegriff; Wiederholungen („Summen bleiben exakt“) gestrichen |
| `ansicht-woche.js:24` | Soll bis heute | Laufende Woche zählt nur bis heute; „offen“ = Ist 0:00 | **gekürzt** | „bis heute“ und „offen“ sind sonst nicht erklärt; Text halbiert |
| `ansicht-monat.js` (Zeile 29 alt) | Übertrag bis Ende … | „Saldo bis zum Vormonat, kein Monatsabschluss“ | **entfernt** | Beschriftung („Übertrag bis Ende November“) und Zahl sind klar; „kein Monatsabschluss“ ist keine Bedienhilfe |
| `ansicht-monat.js` (Zeile 32 alt) | Saldo heute / Saldo Ende … | „Übertrag plus Plus/Minus dieses Monats“ | **entfernt** | steht direkt darüber als Zeilen (Übertrag, Plus/Minus); der Tipp wiederholt die Zeilen davor |
| `ansicht-monat.js:34` | ⚠ Ab … h Plus erreicht | Gespräch führen, Grenze stellt die Leitung ein | **gekürzt** | Folge/Handlungshinweis, nicht aus dem Symbol ableitbar |
| `ansicht-monat.js:40` | Resturlaub | Anspruch, Übertrag, Verfall, nur Diensttage, Krank zählt nicht | **gekürzt** | Rechenregel mit Verfall; auf einen Satz weniger gebracht |
| `abwesenheit-zeitraum.js:24` | Zeitraum buchen / Abwesenheit buchen | Gutschrift, Feiertage, Ersetzen, Zeiteinträge | **gekürzt** | Folge der Aktion (ersetzt Einträge) ist wichtig; die Vorschauzeile darunter erklärt die Tage |
| `ansicht-leitung.js:72` | Hinweis ab (Plusstunden) | ab welchem Saldo, gilt für alle, auch in der Monatsansicht | **gekürzt** | zeigt, wo der Hinweis erscheint; Vorgabe 40:00 steht schon im Feld |
| `ansicht-leitung.js:76` | Resturlaub verfällt am | Verfall des Vorjahresurlaubs, Vorgabe, Tag zählt noch | **behalten (leicht gekürzt)** | Fachregel, Format-Hinweis TT.MM. nötig |
| `ansicht-leitung.js:89` | Feiertage | Gutschrift an Arbeitstagen, Bundesland | **gekürzt** | Rechenregel; Satz zur Pflege durch die Leitung war selbstverständlich |
| `ansicht-leitung.js:95` | Feiertage vorschlagen | berechnet Feiertage, prüfen, nicht doppelt | **gekürzt** | wichtig ist nur: örtliche Feiertage fehlen; Rest sagen Liste und Meldung |
| `ansicht-leitung.js:104` | Schließzeiten | einmal für alle, ersetzt, Zeiteinträge bleiben | **gekürzt** | Folge der Aktion (ersetzt Abwesenheiten) |
| `ansicht-leitung.js` (Zeile 254 alt) | Endsaldo zum … | „bis einschließlich Austrittstag, danach unverändert“ | **entfernt** | Beschriftung nennt Datum und Begriff; Wert ändert sich ersichtlich nicht |
| `ansicht-leitung.js:290` | Grundzeit | feste Stunden pro Woche am Kind, Format h:mm | **gekürzt** | „am Kind“ ist der Fachbegriff; das Format zeigt der Platzhalter h:mm |
| `ansicht-leitung.js:291` | Verfügungszeit | VZ: Vorbereitung/Besprechung, zählt zum Soll | **gekürzt** | Fachbegriff „VZ“ (Abkürzung) wird erklärt |
| `ansicht-leitung.js` (Zeile 292 alt) | Arbeitstage | „Arbeitstage laut Dienstplan, auch Sa/So; daraus Tagessoll“ | **entfernt** | alle sieben Tage stehen als Tasten da, das Tagessoll steht live darunter (Formel-Tipp) |
| `ansicht-leitung.js:294` | Dienstzeiten | Vorbelegung, ohne Zeiten kein Vorbelegen | **gekürzt** | Folge für „Eintragen“; die Leer-Regel steht als sichtbarer Hinweis darunter |
| `ansicht-leitung.js:301` | Gültig ab | ab wann neue Werte gelten, frühere Tage bleiben | **gekürzt** | Folge der Änderung (Rückwirkung) |
| `ansicht-leitung.js:305` | Startsaldo | Übertrag aus den Papierzetteln, mit Vorzeichen | **behalten (Beispiel ergänzt)** | Fachbegriff, Vorzeichen-Format |
| `ansicht-leitung.js:306` | Startdatum | ab diesem Tag zählt die Erfassung, davor nur Startsaldo | **behalten** | Folge/Regel, nicht selbsterklärend |
| `ansicht-leitung.js:307` | Austrittsdatum | letzter Arbeitstag, Endsaldo, „Ausgeschieden“, Zugang sperren | **gekürzt** | Folgen der Eingabe (kein Soll mehr, Liste, Konten) sind wichtig |
| `ansicht-leitung.js:325` | Tagessoll (live) | (Grundzeit + VZ) ÷ Arbeitstage = … | **behalten** | zeigt die Rechnung mit den eingegebenen Zahlen |

Nicht über (i), weil rechtlich/organisatorisch wichtig und daher dauerhaft sichtbar: die Rolle „Träger · nur lesen“ in der
Kopfzeile (`app.js`), „Träger (nur lesen)“ in der Kontenauswahl (`konten.js`), die gesperrten Felder der Träger-Ansicht
und die Hinweise unter den Feldern.
