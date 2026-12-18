-- FCF Staff: «Funktion nicht ausgeübt» (18.12.2026)
-- Einmal im Supabase SQL Editor ausführen. Kann mehrfach laufen, ohne Schaden.
-- Wie der Verzicht (erfassung.verzicht = Kommentar, Betrag CHF 0), aber mit erfassung."vzArt" = 'nicht':
-- die Person hat die Funktion im Halbjahr nicht ausgeübt, es besteht kein Anspruch. Leer = freiwilliger Verzicht.
alter table public.erfassung add column if not exists "vzArt" text;
alter table public.erfassung drop constraint if exists erfassung_vzart_check;
alter table public.erfassung add constraint erfassung_vzart_check check ("vzArt" is null or ("vzArt" = 'nicht' and verzicht is not null));
