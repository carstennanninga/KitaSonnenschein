---
description: Neue Datenbank-Migration nach den Projektregeln anlegen
argument-hint: [name_der_migration] [was soll sich ändern]
---

Lege eine neue Migration an: $ARGUMENTS

1. `supabase migration new <name>` ausführen (Name in snake_case, deutsch).
2. SQL nach `.claude/rules/datenbank.md` schreiben: Kopfkommentar mit Zweck und Bezug, RLS, Policies je Rolle, explizite Grants, Hilfsfunktionen in `private`, Historien-Trigger für Tabellen mit Personenbezug.
3. Lokale Tests in `docs/technik/rls-test/` erweitern und – wenn möglich – ausführen.
4. Änderung erklären und **nicht selbst einspielen**. Carsten die Befehle nennen: erst `supabase db push --remote --dry-run`, dann `supabase db push --remote`.
5. Einrichtungsprotokoll fortschreiben.
