-- =====================================================================
-- Kita Sonnenschein – Einstellungen (Hinweisgrenze Plusstunden)
-- AP 9/10 · erstellt 10.12.2026 · Carsten
-- Anlass: Die Leitung stellt die Hinweisgrenze für Plusstunden ein (A18, F-24, Vorgabe 40 h).
--   Die Grenze gilt für alle und muss auch für Mitarbeitende lesbar sein, weil der
--   Hinweis in deren Monatsansicht erscheint. Dafür gab es im Schema noch keinen Platz.
-- Aufbau: eine einzige Zeile (id ist immer true), nur Lesen für alle Angemeldeten,
--   Ändern nur für die Leitung. Kein Insert/Delete: die Zeile wird hier angelegt.
-- Keine Änderungshistorie-Trigger: protokolliere_aenderung() erwartet eine uuid als id.
-- =====================================================================

create table public.einstellungen (
  id                 boolean primary key default true check (id),
  hinweisgrenze_min  integer not null default 2400 check (hinweisgrenze_min > 0),
  updated_at         timestamptz not null default now()
);
comment on table  public.einstellungen is 'Genau eine Zeile mit den Einstellungen der Leitung';
comment on column public.einstellungen.hinweisgrenze_min is 'Hinweis auf Plusstunden ab diesem Gesamtsaldo in Minuten, Vorgabe 40 h (A18)';

insert into public.einstellungen (id) values (true);

create trigger einstellungen_updated_at before update on public.einstellungen
  for each row execute function public.setze_updated_at();

alter table public.einstellungen enable row level security;

create policy "einstellungen_lesen" on public.einstellungen
  for select to authenticated using (true);
create policy "einstellungen_leitung_aendert" on public.einstellungen
  for update to authenticated
  using ((select private.ist_leitung())) with check ((select private.ist_leitung()));

grant select, update on public.einstellungen to authenticated;
