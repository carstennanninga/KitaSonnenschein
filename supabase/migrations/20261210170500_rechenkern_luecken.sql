-- =====================================================================
-- Kita Sonnenschein – Austrittsdatum und Verfallstag für Resturlaub
-- erstellt 10.12.2026 · Chat kita-rechenkern2
-- F-32: mitarbeitende.austritt = letzter Arbeitstag (optional). Ab dem Tag danach gibt es
--       kein Soll mehr; der Endsaldo steht fest. Das Sperren des Logins ist nicht Teil davon.
-- F-34: einstellungen.urlaub_verfall_stichtag = Tag, bis zu dem Resturlaub aus dem Vorjahr
--       genommen sein muss, Format 'MM-TT', Vorgabe '03-31'. Der Tag selbst zählt noch.
-- Idempotent: darf mehrfach laufen. RLS/Grants bleiben unverändert (die Leitung darf
-- mitarbeitende und einstellungen bereits ändern; neue Spalten erben die Tabellenrechte).
-- =====================================================================

alter table public.mitarbeitende
  add column if not exists austritt date;
comment on column public.mitarbeitende.austritt is 'Letzter Arbeitstag, optional (F-32). Danach kein Soll mehr, Endsaldo steht fest';

alter table public.einstellungen
  add column if not exists urlaub_verfall_stichtag text not null default '03-31';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'einstellungen_urlaub_verfall_format') then
    alter table public.einstellungen
      add constraint einstellungen_urlaub_verfall_format
      check (urlaub_verfall_stichtag ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$');
  end if;
end $$;
comment on column public.einstellungen.urlaub_verfall_stichtag is 'Resturlaub aus dem Vorjahr verfällt nach diesem Tag, Format MM-TT, Vorgabe 03-31 (F-34)';
