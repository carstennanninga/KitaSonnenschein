-- =====================================================================
-- Kita Sonnenschein – Dienstzeiten im Dienstplan optional
-- erstellt 10.12.2026 · Carsten
-- Anlass: In den Stammdaten wird je Arbeitstag „Dienst von–bis“ eingetragen. Ein Arbeitstag
--   darf auch ohne Zeiten bestehen (dann zählt er für das Tagessoll, es gibt aber keine
--   Vorbelegung und kein „Wie geplant bestätigen“). Dafür dürfen beginn und ende leer sein.
-- Wirkung: nur not null entfällt. Die Prüfung ende > beginn bleibt (sie lässt NULL durch).
--   Vorhandene Zeilen und der Rechenkern ändern sich nicht (er nutzt nur den Wochentag).
-- Zurückrollen (nur solange keine Zeile ohne Zeiten existiert):
--   alter table public.dienstplan alter column beginn set not null, alter column ende set not null;
-- =====================================================================

alter table public.dienstplan
  alter column beginn drop not null,
  alter column ende   drop not null;
