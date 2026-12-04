-- ===== Anwesenheit pro Spieler aus dem NDS-Import (2026-12-04) =====
-- Im Supabase SQL Editor einmal ausführen. Kann gefahrlos mehrmals laufen.
-- Pro Kurs, Halbjahr und Teilnehmer/-in: Name, wie oft anwesend und wie viele Einheiten der Kurs hatte. Keine Geburtsdaten.
-- Ein neuer NDS-Import desselben Kurses und Halbjahrs ersetzt die Zeilen. Sehen: Sportleitung alles, Trainer nur ihre Teams.
create table if not exists anwesenheit (
  "saisonId" text not null references saisons(id) on delete cascade,
  halbjahr text not null check (halbjahr in ('H1', 'H2')),
  kurs text not null, "teamId" text,
  nachname text not null, vorname text not null default '',
  anwesend int not null default 0, einheiten int not null default 0,
  importiert timestamptz not null default now(),
  primary key ("saisonId", halbjahr, kurs, nachname, vorname));
alter table anwesenheit enable row level security;
drop policy if exists leitung on anwesenheit;
drop policy if exists trainer_lesen on anwesenheit;
create policy leitung on anwesenheit for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung()));
create policy trainer_lesen on anwesenheit for select to authenticated using ("teamId" in (select app_teams()));
revoke all on anwesenheit from anon;
grant select, insert, update, delete on anwesenheit to authenticated;
