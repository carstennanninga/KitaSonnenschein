# Rechenregeln (fachlich)

Quelle: Kundeninterview + Annahmen A1–A15 in `docs/planung/Kita Sonnenschein Projekt.md`. Rückfragen an die Kita sind **nicht möglich** – Lücken werden über begründete Annahmen geschlossen. Neue Annahmen nicht stillschweigend treffen, sondern Carsten vorlegen und dokumentieren.

## Einheiten
- Intern **ganze Minuten** (Integer), keine Dezimalstunden, kein Float.
- Anzeige immer **h:mm** (z. B. `5:24`, `-1:15`, `+12:05`).

## Soll
- Wochensoll = Grundzeit + Verfügungszeit (VZ) aus `arbeitsvertrag`, gültig ab Datum (A15).
- **Tagessoll = Wochensoll ÷ Anzahl Arbeitstage laut Dienstplan** (A4, A5). Beispiel Leitung: (25 h + 2 h) ÷ 5 = **5:24**.
- Soll nur an Tagen mit Dienst laut Dienstplan; an dienstfreien Tagen Soll = 0.

## Ist
- Ist = Summe aller Zeiteinträge des Tages (Kernzeit, VZ, Vertretung, Fortbildung, Sonstiges), auch gestückelt (16:00–17:00 + 17:00–17:15 = **1:15**).
- **Pause (A6):** Ist die Summe der Einträge eines Tages **> 6 h**, sind mindestens **30 min** Pause nötig, bei **> 9 h** mindestens **45 min**. Lücken zwischen Einträgen desselben Tages zählen als Pause; abgezogen wird nur die fehlende Differenz. Genau 6 h → keine Pause.
  - 8:00–15:00 → **6:30** · 8:00–14:00 → **6:00** · 8:00–13:00 + 14:00–17:00 → **8:00**
- **Vertretung (A8):** keine Sonderregel – zählt wie gearbeitet; Plus entsteht nur, wenn zusätzlich zur Kernzeit gearbeitet wird.
- **Fortbildung (A10):** tatsächliche Stunden als Zeiteintrag; Minus möglich.

## Abwesenheiten
- Urlaub, Krank, Entlastungstag (A3): Ist = **Tagessoll inkl. anteiliger VZ** (nur an Tagen mit Dienst).
- Feiertag (A9): wie Urlaub, aber nur an Tagen mit Dienst; an dienstfreien Tagen keine Gutschrift.
- Freizeitausgleich: keine Gutschrift (Soll bleibt) → baut Plusstunden ab.
- Schließzeit Sommerferien (A1): Leitung bucht zentral als Urlaub **oder** Freizeitausgleich.

## Saldo und Übertrag
- Tagessaldo = Ist − Soll; Wochen- und Monatssaldo als Summe.
- Übertrag = Startsaldo (`mitarbeitende.startsaldo_min`) + alle Salden ab `startdatum`. **Immer neu aus allen Einträgen berechnen** (kein Monatsabschluss, rückwirkende Änderungen erlaubt, A14). Jahreswechsel: Übertrag läuft einfach weiter.
- Keine Ober- oder Untergrenze. Hinweis ab **40 h Plus** (Kann-Anforderung: Gespräch mit Leitung).

## Tests
- Rechenfunktionen werden gegen **Ayleens Testfalltabelle (AP 5)** geprüft. Fehlt ein Wert, nachfragen statt erfinden.
- Rechenkern als reine Funktionen (ohne UI/DB) bauen, damit er isoliert testbar ist.
