-- Wo steht ein Mitglied in Sportmember und in der NDS (nur App-Team-Kürzel, keine Kontaktdaten).
-- null = noch nie nachgeführt. Schreibt der Admin-Client (gleiche Rechte wie appTeams), lesen wie die übrigen Spalten.
alter table public.mitglieder add column if not exists "smTeams" text[];
alter table public.mitglieder add column if not exists "ndsTeams" text[];
