-- =====================================================================
-- Kita Sonnenschein – Sicherheitsnachbesserung nach Security Advisor
-- AP 7 · erstellt 03.12.2026 · Carsten
-- Anlass: 5 Warnungen „Public/Signed-In Users Can Execute SECURITY DEFINER Function“
--   - public.aktuelle_rolle(), public.ist_leitung(), public.darf_alle_sehen()
--     waren über die Data API als RPC aufrufbar (/rest/v1/rpc/...).
--   - public.rls_auto_enable() (von Supabase für „RLS automatisch aktivieren“ angelegt)
--     war für anon und authenticated ausführbar.
-- Lösung:
--   - Rollen-Helfer in das nicht veröffentlichte Schema „private“ verschieben.
--     Die RLS-Policies verweisen intern auf die Funktion (OID) und funktionieren weiter.
--   - aktuelle_rolle() nur noch intern (kein Aufrufrecht für Nutzer nötig, da die
--     aufrufenden Funktionen mit Rechten des Eigentümers laufen).
--   - rls_auto_enable() darf niemand über die API aufrufen; als Event-Trigger läuft sie weiter.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

alter function public.aktuelle_rolle()  set schema private;
alter function public.ist_leitung()     set schema private;
alter function public.darf_alle_sehen() set schema private;

-- Funktionsrümpfe verweisen per Namen auf aktuelle_rolle() -> auf neues Schema anpassen
create or replace function private.ist_leitung()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(private.aktuelle_rolle() = 'leitung', false);
$$;

create or replace function private.darf_alle_sehen()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(private.aktuelle_rolle() in ('leitung', 'traeger'), false);
$$;

revoke execute on function private.aktuelle_rolle(), private.ist_leitung(), private.darf_alle_sehen()
  from public, anon, authenticated;
grant execute on function private.ist_leitung(), private.darf_alle_sehen() to authenticated;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;
