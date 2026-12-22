-- Trainingsplan im Grundplan (2026-12-22): Garderoben und fester Platz pro Training, dazu Einträge ohne Team (z. B. Torhütertraining) mit eigener Zeit.
-- Ergänzt platzplanung.sql, gleiche Rechte: Alle Angemeldeten lesen, die Leitung schreibt. Idempotent. Dieses Repo ist öffentlich: hier keine Personendaten eintragen.
alter table pp_grundplan add column if not exists garderoben text[];
alter table pp_grundplan add column if not exists "platzId" text references pp_plaetze(id) on delete set null;
create table if not exists pp_zusatz (
  id text primary key, "periodeId" text not null references pp_perioden(id) on delete cascade, wochentag int not null check (wochentag between 1 and 7),
  von time not null, bis time not null, titel text not null, "platzId" text references pp_plaetze(id) on delete set null, garderoben text[] not null default '{}', check (bis > von));
alter table pp_zusatz enable row level security;
revoke all on pp_zusatz from anon;
grant select, insert, update, delete on pp_zusatz to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'pp_zusatz' and policyname = 'lesen') then create policy lesen on pp_zusatz for select to authenticated using ((select ist_benutzer())); end if;
  if not exists (select 1 from pg_policies where tablename = 'pp_zusatz' and policyname = 'schreiben') then create policy schreiben on pp_zusatz for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung())); end if;
end $$;
create or replace trigger protokoll_trg after insert or update or delete on pp_zusatz for each row execute function protokolliere();
-- Garderoben aus der Notiz «Garderobe 1 und 2» übernehmen (Trainingsplan 26/27)
update pp_grundplan set garderoben = (select array_agg('G' || m[1]) from regexp_matches(notiz, '(\d+)', 'g') m), notiz = null where notiz ~ '^Garderobe \d+( und \d+)?$';
-- Die fünf schon früher erfassten Trainings vom Dienstag
update pp_grundplan g set garderoben = x.g from (values ('FF11', 'S1', '{G9}'::text[]), ('FF14', 'S1', '{G9}'), ('FF17', 'S2', '{G9}'), ('DAMEN1', 'S2', '{G10}')) x(t, s, g)
  where g."periodeId" = 'per-2027-fr' and g.wochentag = 2 and g."teamId" = x.t and g.slot = x.s and g.garderoben is null;
-- G-Junioren: «kleiner Platz» = Platz 5
update pp_grundplan set "platzId" = 'P5' where id = 'so27-G-3S1' and "platzId" is null;
insert into pp_zusatz (id, "periodeId", wochentag, von, bis, titel) select v.* from (values ('zu27-ffa', 'per-2027-fr', 3, '14:00'::time, '15:45'::time, 'Fussball für alle'), ('zu27-th', 'per-2027-fr', 1, '17:30', '18:30', 'Torhüter C-D')) v(id, p, w, von, bis, t)
  where exists (select 1 from pp_perioden where id = v.p) on conflict (id) do nothing;
-- Kontrolle: sollte 2 zeigen
select count(*) from pp_zusatz;
