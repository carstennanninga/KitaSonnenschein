-- RLS-Tests mit erfundenen Personen: Lea (Leitung), Tom (Träger), Mia und Ben (Mitarbeitende)
-- Ablauf: 01_supabase_stub.sql -> Migrationen in supabase/migrations/ (in Reihenfolge) -> diese Datei
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.mitarbeitende (id, vorname, nachname, rolle) values
 ('00000000-0000-0000-0000-00000000000a','Lea','Leitung','leitung'),
 ('00000000-0000-0000-0000-00000000000b','Tom','Traeger','traeger'),
 ('00000000-0000-0000-0000-000000000001','Mia','Muster','mitarbeitende'),
 ('00000000-0000-0000-0000-000000000002','Ben','Beispiel','mitarbeitende');
insert into public.zeiteintraege (mitarbeiter_id, datum, beginn, ende, art) values
 ('00000000-0000-0000-0000-000000000001','2026-12-01','08:00','13:00','kernzeit'),
 ('00000000-0000-0000-0000-000000000002','2026-12-01','08:00','15:00','kernzeit');

-- T1 Mia sieht nur eigene Einträge (erwartet 1)
begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select count(*) from public.zeiteintraege; rollback;
-- T2 Mia trägt für Ben ein (erwartet: RLS-Fehler)
begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into public.zeiteintraege (mitarbeiter_id, datum, beginn, ende, art) values ('00000000-0000-0000-0000-000000000002','2026-12-02','16:00','17:00','verfuegungszeit'); rollback;
-- T4 Mia macht sich zur Leitung (erwartet 0 Zeilen)
begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
with u as (update public.mitarbeitende set rolle='leitung' where id='00000000-0000-0000-0000-000000000001' returning 1) select count(*) from u; rollback;
-- T5 Mia schreibt direkt in die Historie (erwartet: permission denied)
begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into public.aenderungshistorie (tabelle, aktion) values ('x','INSERT'); rollback;
-- T6 Träger sieht alle (erwartet 2), ändert nichts (0 Zeilen), legt keinen Feiertag an (RLS-Fehler)
begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select count(*) from public.zeiteintraege;
with u as (update public.zeiteintraege set notiz='x' returning 1) select count(*) from u;
insert into public.feiertage values ('2026-12-25','1. Weihnachtstag'); rollback;
-- T7 Leitung sieht alle (2), bucht Urlaub für Ben und legt Feiertag an (OK), ändert keine fremden Zeiteinträge (0)
begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select count(*) from public.zeiteintraege;
insert into public.abwesenheiten (mitarbeiter_id, von, bis, art) values ('00000000-0000-0000-0000-000000000002','2026-12-22','2026-12-23','urlaub');
insert into public.feiertage values ('2026-12-25','1. Weihnachtstag');
with u as (update public.zeiteintraege set notiz='x' returning 1) select count(*) from u; commit;
-- T8 Ben sieht die Urlaubsbuchung der Leitung in seiner Historie (abwesenheiten 1)
begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select tabelle, count(*) from public.aenderungshistorie group by 1 order by 1; rollback;
-- T9 Ohne Login (erwartet: permission denied)
begin; set local role anon; select count(*) from public.zeiteintraege; rollback;
-- T10 Mia ändert rückwirkend, Historie zeigt alt/neu (13:00 -> 13:30)
begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
update public.zeiteintraege set ende='13:30' where datum='2026-12-01';
select aktion, alt->>'ende', neu->>'ende' from public.aenderungshistorie where aktion='UPDATE'; commit;
-- T11 (ab Migration 2) Mia ruft den Rollen-Helfer direkt auf (erwartet: permission denied)
begin; set local role authenticated; set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select private.aktuelle_rolle(); rollback;
