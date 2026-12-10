begin;
-- =====================================================================
-- Kita Sonnenschein – öffentliche Öffnungszeiten und Ausfälle (F-35, F-36)
-- erstellt 10.12.2026 · Chat kita-web
-- Anlass: Die Leitung pflegt Öffnungszeiten und Ausfälle für die Eltern. Das öffentliche
--   Widget (web/widget.html) und die Anmeldeseite lesen sie OHNE Anmeldung (Rolle anon).
-- Datenschutz: beide Tabellen enthalten keinerlei Personenbezug (keine Namen, keine
--   Abwesenheiten der Beschäftigten). Nur diese zwei Tabellen sind für anon lesbar.
-- Rechte: lesen anon + authenticated; schreiben nur die Leitung (Träger nur lesen).
-- Idempotent: darf mehrfach laufen (if not exists, drop policy if exists, on conflict).
-- Zurückrollen: drop table public.ausfaelle, public.oeffnungszeiten;
-- =====================================================================

create table if not exists public.oeffnungszeiten (
  wochentag   smallint primary key check (wochentag between 1 and 7),  -- 1 = Montag … 7 = Sonntag
  geschlossen boolean not null default false,
  von         time,
  bis         time,
  updated_at  timestamptz not null default now(),
  constraint oeffnungszeiten_zeiten check (
    (geschlossen and von is null and bis is null) or (not geschlossen and von is not null and bis is not null and bis > von)
  )
);
comment on table public.oeffnungszeiten is 'Öffnungszeiten je Wochentag für Eltern, öffentlich lesbar, ohne Personenbezug';

create table if not exists public.ausfaelle (
  id          uuid primary key default gen_random_uuid(),
  von         date not null,
  bis         date not null,
  art         text not null check (art in ('geschlossen', 'eingeschraenkt', 'hinweis')),
  text        text not null check (char_length(btrim(text)) between 1 and 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint ausfaelle_zeitraum check (bis >= von)
);
comment on table public.ausfaelle is 'Ausfälle und Hinweise mit Zeitraum für Eltern, öffentlich lesbar, ohne Personenbezug';
create index if not exists ausfaelle_bis_idx on public.ausfaelle (bis);

drop trigger if exists oeffnungszeiten_updated_at on public.oeffnungszeiten;
create trigger oeffnungszeiten_updated_at before update on public.oeffnungszeiten
  for each row execute function public.setze_updated_at();
drop trigger if exists ausfaelle_updated_at on public.ausfaelle;
create trigger ausfaelle_updated_at before update on public.ausfaelle
  for each row execute function public.setze_updated_at();

alter table public.oeffnungszeiten enable row level security;
alter table public.ausfaelle enable row level security;

drop policy if exists "oeffnungszeiten_lesen" on public.oeffnungszeiten;
create policy "oeffnungszeiten_lesen" on public.oeffnungszeiten for select to anon, authenticated using (true);
drop policy if exists "oeffnungszeiten_leitung_schreibt" on public.oeffnungszeiten;
create policy "oeffnungszeiten_leitung_schreibt" on public.oeffnungszeiten for all to authenticated
  using ((select private.ist_leitung())) with check ((select private.ist_leitung()));

drop policy if exists "ausfaelle_lesen" on public.ausfaelle;
create policy "ausfaelle_lesen" on public.ausfaelle for select to anon, authenticated using (true);
drop policy if exists "ausfaelle_leitung_schreibt" on public.ausfaelle;
create policy "ausfaelle_leitung_schreibt" on public.ausfaelle for all to authenticated
  using ((select private.ist_leitung())) with check ((select private.ist_leitung()));

grant select on public.oeffnungszeiten, public.ausfaelle to anon;
grant select, insert, update, delete on public.oeffnungszeiten, public.ausfaelle to authenticated;
grant all on public.oeffnungszeiten, public.ausfaelle to service_role;

-- Vorgabe: Mo–Fr 7:30–16:30, Sa/So geschlossen (erfundene Beispielwerte, die Leitung ändert sie).
insert into public.oeffnungszeiten (wochentag, geschlossen, von, bis) values
  (1, false, '07:30', '16:30'), (2, false, '07:30', '16:30'), (3, false, '07:30', '16:30'),
  (4, false, '07:30', '16:30'), (5, false, '07:30', '16:30'), (6, true, null, null), (7, true, null, null)
on conflict (wochentag) do nothing;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20261210173000', 'oeffentliche_oeffnungszeiten', array['(per SQL-Editor eingespielt)'])
on conflict (version) do nothing;
commit;
