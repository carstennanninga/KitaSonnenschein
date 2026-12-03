-- =====================================================================
-- Kita Sonnenschein – Initiales Datenbankschema
-- AP 7 Technik und Einrichtung · erstellt 03.12.2026 · Carsten
-- Bezug: Interviewauswertung + Annahmen A1–A15 (Obsidian-Notiz)
-- Rollen: mitarbeitende (nur eigene Daten), leitung (alles sehen + Stammdaten pflegen),
--         traeger (alles sehen, nichts ändern)
-- Alle Zeiten werden in Minuten bzw. als time gespeichert, Anzeige h:mm erfolgt in der App.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabellen
-- ---------------------------------------------------------------------

-- Beschäftigte, Leitung und Träger (1:1 zu auth.users)
create table public.mitarbeitende (
  id              uuid primary key references auth.users (id) on delete cascade,
  vorname         text not null,
  nachname        text not null,
  rolle           text not null default 'mitarbeitende'
                  check (rolle in ('mitarbeitende', 'leitung', 'traeger')),
  aktiv           boolean not null default true,
  startdatum      date not null default current_date,
  startsaldo_min  integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
comment on table  public.mitarbeitende is 'Personen mit Zugang zur App und ihre Rolle';
comment on column public.mitarbeitende.startsaldo_min is 'Übertrag aus den Papierzetteln beim Umstieg in Minuten (Annahme A15)';

-- Vertragliche Sollzeiten, gültig ab Datum (Änderungen nur durch Leitung, A15)
create table public.arbeitsvertrag (
  id                uuid primary key default gen_random_uuid(),
  mitarbeiter_id    uuid not null references public.mitarbeitende (id) on delete cascade,
  gueltig_ab        date not null,
  grundzeit_min     integer not null check (grundzeit_min >= 0),
  vz_min            integer not null default 0 check (vz_min >= 0),
  urlaubstage_jahr  numeric(4,1) not null default 0 check (urlaubstage_jahr >= 0),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (mitarbeiter_id, gueltig_ab)
);
comment on table  public.arbeitsvertrag is 'Wochensoll: Grundarbeitszeit + Verfügungszeit (z. B. 25 h + 2 h), gültig ab Datum';
comment on column public.arbeitsvertrag.vz_min is 'Verfügungszeit pro Woche in Minuten';

-- Fester Dienstplan: Kernzeiten je Wochentag, mehrere Blöcke pro Tag möglich (geteilter Dienst)
create table public.dienstplan (
  id              uuid primary key default gen_random_uuid(),
  mitarbeiter_id  uuid not null references public.mitarbeitende (id) on delete cascade,
  gueltig_ab      date not null,
  wochentag       smallint not null check (wochentag between 1 and 7),  -- 1 = Montag (ISO)
  beginn          time not null,
  ende            time not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ende > beginn)
);
comment on table public.dienstplan is 'Kernzeiten laut Dienstplan; Anzahl Arbeitstage ergibt das gemittelte Tagessoll (A4, A5)';

-- Frei eingetragene Arbeitszeiten (Kernzeit, VZ, Vertretung, Fortbildung …), auch gestückelt
create table public.zeiteintraege (
  id              uuid primary key default gen_random_uuid(),
  mitarbeiter_id  uuid not null default auth.uid() references public.mitarbeitende (id) on delete cascade,
  datum           date not null,
  beginn          time not null,
  ende            time not null,
  art             text not null
                  check (art in ('kernzeit', 'verfuegungszeit', 'vertretung', 'fortbildung', 'sonstiges')),
  notiz           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ende > beginn)
);
comment on table public.zeiteintraege is 'Ist-Zeiten; Pause wird nicht gespeichert, sondern in der Berechnung abgezogen (A6)';
create index zeiteintraege_mitarbeiter_datum_idx on public.zeiteintraege (mitarbeiter_id, datum);

-- Abwesenheiten mit Tagessoll-Gutschrift (Urlaub, Krankheit, Entlastungstag, Freizeitausgleich)
create table public.abwesenheiten (
  id              uuid primary key default gen_random_uuid(),
  mitarbeiter_id  uuid not null default auth.uid() references public.mitarbeitende (id) on delete cascade,
  von             date not null,
  bis             date not null,
  art             text not null
                  check (art in ('urlaub', 'krank', 'entlastungstag', 'freizeitausgleich')),
  notiz           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (bis >= von)
);
comment on table public.abwesenheiten is 'Urlaub/Krank/Entlastungstag = Tagessoll inkl. anteiliger VZ; Freizeitausgleich baut Plus ab (A1, A3)';
create index abwesenheiten_mitarbeiter_von_idx on public.abwesenheiten (mitarbeiter_id, von);

-- Feiertage gelten für alle (Gutschrift nur an Tagen mit Dienst, A9)
create table public.feiertage (
  datum        date primary key,
  bezeichnung  text not null
);

-- Änderungshistorie: wird ausschließlich per Trigger befüllt („sichtbar, was geändert wurde“)
create table public.aenderungshistorie (
  id              bigint generated always as identity primary key,
  tabelle         text not null,
  datensatz_id    uuid,
  mitarbeiter_id  uuid,
  aktion          text not null check (aktion in ('INSERT', 'UPDATE', 'DELETE')),
  alt             jsonb,
  neu             jsonb,
  geaendert_von   uuid,
  geaendert_am    timestamptz not null default now()
);
create index aenderungshistorie_mitarbeiter_idx on public.aenderungshistorie (mitarbeiter_id, geaendert_am);

-- ---------------------------------------------------------------------
-- 2. Hilfsfunktionen für Rollen (security definer, damit RLS nicht rekursiv prüft)
-- ---------------------------------------------------------------------
create or replace function public.aktuelle_rolle()
returns text
language sql stable security definer
set search_path = ''
as $$
  select rolle from public.mitarbeitende where id = (select auth.uid());
$$;

create or replace function public.ist_leitung()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(public.aktuelle_rolle() = 'leitung', false);
$$;

create or replace function public.darf_alle_sehen()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(public.aktuelle_rolle() in ('leitung', 'traeger'), false);
$$;

-- ---------------------------------------------------------------------
-- 3. Trigger: updated_at pflegen und Änderungen protokollieren
-- ---------------------------------------------------------------------
create or replace function public.setze_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.protokolliere_aenderung()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  if tg_op = 'DELETE' then r := to_jsonb(old); else r := to_jsonb(new); end if;

  insert into public.aenderungshistorie
    (tabelle, datensatz_id, mitarbeiter_id, aktion, alt, neu, geaendert_von)
  values (
    tg_table_name,
    (r ->> 'id')::uuid,
    coalesce(r ->> 'mitarbeiter_id', r ->> 'id')::uuid,
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    auth.uid()
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['mitarbeitende', 'arbeitsvertrag', 'dienstplan', 'zeiteintraege', 'abwesenheiten']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.setze_updated_at()', t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.protokolliere_aenderung()', t || '_historie', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Row Level Security (zusätzlich zur Projekteinstellung explizit, damit reproduzierbar)
-- ---------------------------------------------------------------------
alter table public.mitarbeitende       enable row level security;
alter table public.arbeitsvertrag      enable row level security;
alter table public.dienstplan          enable row level security;
alter table public.zeiteintraege       enable row level security;
alter table public.abwesenheiten       enable row level security;
alter table public.feiertage           enable row level security;
alter table public.aenderungshistorie  enable row level security;

-- mitarbeitende: eigene Zeile oder Leitung/Träger sehen; nur Leitung schreibt
create policy "mitarbeitende_lesen" on public.mitarbeitende
  for select to authenticated
  using (id = (select auth.uid()) or (select public.darf_alle_sehen()));
create policy "mitarbeitende_leitung_schreibt" on public.mitarbeitende
  for all to authenticated
  using ((select public.ist_leitung())) with check ((select public.ist_leitung()));

-- arbeitsvertrag: eigene lesen, Leitung/Träger alle; nur Leitung schreibt
create policy "arbeitsvertrag_lesen" on public.arbeitsvertrag
  for select to authenticated
  using (mitarbeiter_id = (select auth.uid()) or (select public.darf_alle_sehen()));
create policy "arbeitsvertrag_leitung_schreibt" on public.arbeitsvertrag
  for all to authenticated
  using ((select public.ist_leitung())) with check ((select public.ist_leitung()));

-- dienstplan: wie arbeitsvertrag
create policy "dienstplan_lesen" on public.dienstplan
  for select to authenticated
  using (mitarbeiter_id = (select auth.uid()) or (select public.darf_alle_sehen()));
create policy "dienstplan_leitung_schreibt" on public.dienstplan
  for all to authenticated
  using ((select public.ist_leitung())) with check ((select public.ist_leitung()));

-- zeiteintraege: jede Person verwaltet nur eigene Einträge (auch rückwirkend); Leitung/Träger lesen alle
create policy "zeiteintraege_lesen" on public.zeiteintraege
  for select to authenticated
  using (mitarbeiter_id = (select auth.uid()) or (select public.darf_alle_sehen()));
create policy "zeiteintraege_eigene_anlegen" on public.zeiteintraege
  for insert to authenticated
  with check (mitarbeiter_id = (select auth.uid()));
create policy "zeiteintraege_eigene_aendern" on public.zeiteintraege
  for update to authenticated
  using (mitarbeiter_id = (select auth.uid())) with check (mitarbeiter_id = (select auth.uid()));
create policy "zeiteintraege_eigene_loeschen" on public.zeiteintraege
  for delete to authenticated
  using (mitarbeiter_id = (select auth.uid()));

-- abwesenheiten: eigene verwalten; Leitung darf zusätzlich für alle buchen (z. B. Schließtage, A1)
create policy "abwesenheiten_lesen" on public.abwesenheiten
  for select to authenticated
  using (mitarbeiter_id = (select auth.uid()) or (select public.darf_alle_sehen()));
create policy "abwesenheiten_anlegen" on public.abwesenheiten
  for insert to authenticated
  with check (mitarbeiter_id = (select auth.uid()) or (select public.ist_leitung()));
create policy "abwesenheiten_aendern" on public.abwesenheiten
  for update to authenticated
  using (mitarbeiter_id = (select auth.uid()) or (select public.ist_leitung()))
  with check (mitarbeiter_id = (select auth.uid()) or (select public.ist_leitung()));
create policy "abwesenheiten_loeschen" on public.abwesenheiten
  for delete to authenticated
  using (mitarbeiter_id = (select auth.uid()) or (select public.ist_leitung()));

-- feiertage: alle angemeldeten lesen, Leitung pflegt
create policy "feiertage_lesen" on public.feiertage
  for select to authenticated using (true);
create policy "feiertage_leitung_schreibt" on public.feiertage
  for all to authenticated
  using ((select public.ist_leitung())) with check ((select public.ist_leitung()));

-- aenderungshistorie: nur lesen (eigene bzw. Leitung/Träger alle); geschrieben wird nur per Trigger
create policy "aenderungshistorie_lesen" on public.aenderungshistorie
  for select to authenticated
  using (mitarbeiter_id = (select auth.uid()) or (select public.darf_alle_sehen()));

-- ---------------------------------------------------------------------
-- 5. Grants (API-Zugriff wurde beim Anlegen bewusst NICHT automatisch freigegeben)
--    anon bekommt nichts: ohne Login keine Daten.
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.mitarbeitende,
  public.arbeitsvertrag,
  public.dienstplan,
  public.zeiteintraege,
  public.abwesenheiten,
  public.feiertage
to authenticated;

grant select on public.aenderungshistorie to authenticated;

revoke execute on function public.aktuelle_rolle(), public.ist_leitung(), public.darf_alle_sehen(),
  public.setze_updated_at(), public.protokolliere_aenderung() from public, anon;
grant execute on function public.aktuelle_rolle(), public.ist_leitung(), public.darf_alle_sehen() to authenticated;
