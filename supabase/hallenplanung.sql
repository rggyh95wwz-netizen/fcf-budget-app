-- Hallenplanung Winter (2026-12-22): Hallen mit Kontaktperson, Winter (Zeitraum und Pausen) und fixe Wochen-Slots. Ergänzt platzplanung.sql.
-- Rechte: Leitung (Admin, Sportchef) bearbeitet. Lesen: alle Angemeldeten die Hallen; Winter und Slots erst, wenn der Winter freigegeben ist
-- (Leitung, Vorstand und Platzwart immer). Nichts für anon: Namen und Telefonnummern der Kontaktpersonen sind nie öffentlich.
-- Idempotent, kann mehrfach ausgeführt werden. Dieses Repo ist öffentlich: hier keine Kontaktdaten eintragen, nur in der App.

create table if not exists hp_hallen (
  id text primary key, name text not null,
  raeume text[] not null default '{}',            -- z. B. {unten,oben}; leer = ganze Halle
  kontakt text, telefon text, email text, adresse text, hinweis text,
  pos int, aktiv boolean not null default true);
-- Kunstrasen im gleichen Plan (2026-12-22): art 'platz' = Teile kombinierbar, hp_slots.raum z. B. '1' oder '1+2'
alter table hp_hallen add column if not exists art text not null default 'halle';
create table if not exists hp_winter (
  id text primary key, name text not null, von date not null, bis date not null,
  pausen jsonb not null default '[]',             -- [{"von":"2026-12-14","bis":"2027-01-11","grund":"Winterpause"}]
  freigegeben boolean not null default false,
  check (bis >= von));
alter table hp_winter add column if not exists hinweise text;   -- Fusszeilen auf dem Aushang
create table if not exists hp_slots (
  id text primary key,
  "winterId" text not null references hp_winter(id) on delete cascade,
  "halleId" text not null references hp_hallen(id) on delete restrict,
  raum text, wochentag int not null check (wochentag between 1 and 7), von time not null, bis time not null,
  "teamId" text references teams(id) on delete set null,
  bezeichnung text,                               -- Kürzel im Plan, z. B. D9c; ohne Team und Bezeichnung = frei
  provisorisch boolean not null default false,
  ab date, notiz text,
  check (bis > von));
create index if not exists hp_slots_winter on hp_slots ("winterId");
create index if not exists hp_slots_halle on hp_slots ("halleId");
create index if not exists hp_slots_team on hp_slots ("teamId");

create or replace function hp_sieht_entwurf() returns boolean language sql stable set search_path = public as $$
  select coalesce(ist_leitung() or ist_platzwart() or app_rolle() = 'vorstand', false)
$$;
revoke all on function hp_sieht_entwurf() from public, anon;
grant execute on function hp_sieht_entwurf() to authenticated;

do $$ declare t text; begin
  foreach t in array array['hp_hallen', 'hp_winter', 'hp_slots'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists lesen on %I', t);
    execute format('drop policy if exists schreiben on %I', t);
    execute format('create policy schreiben on %I for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung()))', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('drop trigger if exists protokoll_trg on %I', t);
    execute format('create trigger protokoll_trg after insert or update or delete on %I for each row execute function protokolliere()', t);
  end loop; end $$;
create policy lesen on hp_hallen for select to authenticated using ((select ist_benutzer()));
create policy lesen on hp_winter for select to authenticated using ((select hp_sieht_entwurf()) or (freigegeben and (select ist_benutzer())));
create policy lesen on hp_slots for select to authenticated using ((select hp_sieht_entwurf())
  or ((select ist_benutzer()) and exists (select 1 from hp_winter w where w.id = "winterId" and w.freigegeben)));
-- Kontrolle: sollte 3 zeigen
select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'hp\_%';
