-- Nachbildung der Supabase-Umgebung für einen lokalen Test mit reinem PostgreSQL 16
-- (Rollen anon/authenticated, auth.users, auth.uid() liest die simulierte Nutzer-ID)
create role anon nologin; create role authenticated nologin;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
-- Nachbildung der von Supabase angelegten Funktion für „RLS automatisch aktivieren“ (für Migration 2)
create function public.rls_auto_enable() returns event_trigger language plpgsql security definer as $$ begin end; $$;
