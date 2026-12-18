-- FCF Staff: Verzicht auf Auszahlung pro Funktion (Dezember 2026)
-- Einmal im Supabase SQL Editor ausführen. Kann mehrfach laufen, ohne Schaden.
-- erfassung.verzicht: Kommentar. Ist er gesetzt, wird für diese Funktion im Halbjahr CHF 0 ausbezahlt;
-- der Kommentar steht im Beleg und in den Listen. Rechte wie bei der übrigen Erfassung (Leitung und die Person selbst, nicht mehr nach der Freigabe).

alter table public.erfassung add column if not exists verzicht text;
alter table public.erfassung drop constraint if exists erfassung_verzicht_check;
alter table public.erfassung add constraint erfassung_verzicht_check check (verzicht is null or length(trim(verzicht)) between 3 and 300);
