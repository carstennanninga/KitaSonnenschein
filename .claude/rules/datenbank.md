---
paths:
  - "supabase/**"
---

# Regeln für Datenbank und Migrationen

- Jede Schemaänderung ist eine **neue Migration** in `supabase/migrations/` (anlegen mit `supabase migration new <name>`). Bereits eingespielte Migrationen **nie ändern**.
- Kopf jeder Migration: Zweck, Datum, Autor, Bezug zu Anforderung/Annahme.
- **RLS auf jeder Tabelle** (`alter table … enable row level security`, auch wenn das Projekt es automatisch macht) und passende Policies pro Rolle.
- **Grants explizit** setzen – der API-Zugriff wird nicht automatisch freigegeben. `anon` bekommt nichts.
- Hilfsfunktionen mit `security definer` gehören ins Schema **`private`** (nicht über die Data API veröffentlicht), immer mit `set search_path = ''` und voll qualifizierten Namen.
- In Policies `(select auth.uid())` und `(select private.…())` verwenden (wird einmal pro Abfrage ausgewertet).
- Änderungshistorie nicht umgehen: neue fachliche Tabellen mit Personenbezug bekommen die Trigger `*_updated_at` und `*_historie`.
- Vor dem Einspielen möglichst lokal testen (`docs/technik/rls-test/`: Stub → alle Migrationen → Tests) und die Tests bei neuen Rechten erweitern.
- **Ausrollen nur per CLI und nur nach ausdrücklicher Freigabe durch Carsten:** erst `supabase db push --remote --dry-run`, Ausgabe zeigen, dann `supabase db push --remote`. Danach Security Advisor prüfen lassen.
- Nie `supabase db reset --linked`, `migration repair` oder direkte Änderungen im Dashboard ohne Rückfrage.
- Jeden Schritt im Einrichtungsprotokoll festhalten.
