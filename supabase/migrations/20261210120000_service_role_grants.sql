-- =====================================================================
-- Kita Sonnenschein – Rechte für service_role auf mitarbeitende
-- AP 9/10 · erstellt 10.12.2026 · Carsten
-- Anlass: scripts/testnutzer-anlegen.mjs trägt die Profile der Testnutzer über die
--   Data API (service_role-Key) in public.mitarbeitende ein und scheiterte mit
--   403 „permission denied for table mitarbeitende“.
-- Ursache: „Grant API access to new tables automatically“ ist absichtlich aus (siehe
--   Migration 1, Abschnitt 5). Dort bekam nur authenticated Rechte, service_role keine.
--   service_role umgeht zwar RLS, aber nicht die Tabellenrechte (GRANT).
-- Lösung: so knapp wie möglich, nur die eine Tabelle und nur das, was das Skript tut:
--   select  = Konflikterkennung beim Upsert (merge-duplicates bei erneutem Lauf)
--   insert  = neues Profil anlegen
--   update  = vorhandenes Profil beim erneuten Lauf überschreiben
--   Kein delete, keine anderen Tabellen, kein Zugriff für anon.
-- Der Schlüssel bleibt in .env und kommt nie in den Browser-Code.
-- =====================================================================

grant select, insert, update on public.mitarbeitende to service_role;
