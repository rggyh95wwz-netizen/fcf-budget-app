-- Platz- und Trainingsplanung (Etappe 1, 2026-12-15): Plätze mit Freigabe-Stufen, Grundplan der Teams, Garderoben mit Perioden, Heimspiele, Tagesplan mit Status.
-- Konzept: Vault 03_Zielplattform/konzept-platz-und-trainingsplanung.md
-- Rechte: Leitung (Admin, Sportchef) alles. Team PLATZWART (Funktion, mehrere Personen möglich): Ausnahmen, Heimspiele, Tagesplan und Bestätigung.
-- Alle Angemeldeten lesen (Trainer sehen ihre Einteilung). Idempotent, kann mehrfach ausgeführt werden.

insert into teams (id, name, kategorie, aktiv, pos)
  select 'PLATZWART', 'Platzwart', 'Funktionäre', true, coalesce(max(pos), 0) + 1 from teams
  on conflict (id) do nothing;
create or replace function ist_platzwart() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce('PLATZWART' in (select app_teams()), false)
$$;

create table if not exists pp_plaetze (
  id text primary key, name text not null, belag text not null default 'Naturrasen', groesse text,
  teilbar int not null default 4 check (teilbar in (1, 2, 4)),
  "maxTag" numeric not null default 3,
  eignung jsonb not null default '{}',          -- {"11":1,"9":2,"7":2,"5":3}; fehlt = nicht geeignet
  pos int, aktiv boolean not null default true);
create table if not exists pp_perioden (id text primary key, name text not null, von date not null, bis date not null);
create table if not exists pp_freigabe (
  "periodeId" text not null references pp_perioden(id) on delete cascade, "platzId" text not null references pp_plaetze(id) on delete cascade,
  wochentag int not null check (wochentag between 1 and 7), slot text not null,
  stufe text not null default 'voll' check (stufe in ('voll', 'eins', 'leicht', 'gesperrt')),
  primary key ("periodeId", "platzId", wochentag, slot));
create table if not exists pp_ausnahmen (
  id text primary key, datum date not null, "platzId" text not null references pp_plaetze(id) on delete cascade, slot text,   -- slot null = ganzer Tag
  stufe text not null check (stufe in ('voll', 'eins', 'leicht', 'gesperrt')), grund text, von text, erstellt timestamptz not null default now());
create table if not exists pp_team_profil (
  "teamId" text primary key references teams(id) on delete cascade,
  spielform text not null default '11' check (spielform in ('11', '9', '7', '5')),
  bedarf numeric not null default 1 check (bedarf in (1, 0.5, 0.25)),
  belastung text not null default 'normal' check (belastung in ('normal', 'leicht')),
  garderoben int not null default 1 check (garderoben between 0 and 3),
  gruppe text not null default 'herren' check (gruppe in ('frauen', 'herren', 'kinder')),
  "fixGarderobe" text, kunstrasen boolean not null default true);
create table if not exists pp_grundplan (
  id text primary key, "periodeId" text not null references pp_perioden(id) on delete cascade,
  wochentag int not null check (wochentag between 1 and 7), slot text not null, "teamId" text not null references teams(id) on delete cascade,
  bedarf numeric check (bedarf is null or bedarf in (1, 0.5, 0.25)), notiz text,
  unique ("periodeId", wochentag, slot, "teamId"));
create table if not exists pp_garderoben (id text primary key, name text not null, ort text not null default 'Hauptgebäude', standard boolean not null default true, pos int, aktiv boolean not null default true);
create table if not exists pp_garderoben_perioden (
  id text primary key, garderoben text[] not null, von date not null, bis date not null,
  verfuegbar boolean not null default false, grund text);
create table if not exists pp_heimspiele (
  id text primary key, datum date not null, anstoss time not null, "teamId" text not null references teams(id), gegner text,
  "platzId" text references pp_plaetze(id), garderoben text[] not null default '{}', dauer int not null default 90, vorher int not null default 60, nachher int not null default 30, notiz text);
create table if not exists pp_tagesplan (
  id text primary key, datum date not null, slot text not null, "teamId" text not null references teams(id) on delete cascade,
  "platzId" text references pp_plaetze(id), teil text not null default 'ganz' check (teil in ('ganz', 'H1', 'H2', 'V1', 'V2', 'V3', 'V4')),
  garderoben text[] not null default '{}', quelle text not null default 'manuell', begruendung text, notiz text,
  "geaendertAm" timestamptz default now(), "geaendertVon" text,
  unique (datum, slot, "teamId"));
create table if not exists pp_tag_status (
  datum date primary key, status text not null default 'entwurf' check (status in ('entwurf', 'vorschlag', 'bestaetigt', 'geaendert')),
  "bestaetigtVon" text, "bestaetigtAm" timestamptz, "geaendertAm" timestamptz default now());

do $$ declare t text; begin
  foreach t in array array['pp_plaetze','pp_perioden','pp_freigabe','pp_ausnahmen','pp_team_profil','pp_grundplan','pp_garderoben','pp_garderoben_perioden','pp_heimspiele','pp_tagesplan','pp_tag_status'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists lesen on %I', t);
    execute format('create policy lesen on %I for select to authenticated using ((select ist_benutzer()))', t);
    execute format('drop policy if exists schreiben on %I', t);
    if t in ('pp_ausnahmen', 'pp_heimspiele', 'pp_tagesplan', 'pp_tag_status') then
      execute format('create policy schreiben on %I for all to authenticated using ((select ist_leitung()) or (select ist_platzwart())) with check ((select ist_leitung()) or (select ist_platzwart()))', t);
    else
      execute format('create policy schreiben on %I for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung()))', t);
    end if;
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('drop trigger if exists protokoll_trg on %I', t);
    execute format('create trigger protokoll_trg after insert or update or delete on %I for each row execute function protokolliere()', t);
  end loop; end $$;

-- Grunddaten (nur wenn noch leer). Kleine Allmend: 7 Plätze, alle mit Flutlicht; 4 leicht verkürzt, 5 = 9er-Feld.
insert into pp_plaetze (id, name, belag, groesse, teilbar, "maxTag", eignung, pos) values
  ('P1', 'Platz 1 Hauptplatz', 'Naturrasen', 'Grossfeld (Stadion)', 1, 1, '{"11":1}', 1),
  ('P2', 'Platz 2', 'Naturrasen', 'Grossfeld', 4, 3, '{"11":1,"9":2,"7":2,"5":3}', 2),
  ('P3', 'Platz 3', 'Naturrasen', 'Grossfeld', 4, 3, '{"11":1,"9":1,"7":1,"5":2}', 3),
  ('P4', 'Platz 4', 'Naturrasen', 'Grossfeld, leicht verkürzt', 4, 3, '{"11":2,"9":1,"7":1,"5":2}', 4),
  ('P5', 'Platz 5', 'Naturrasen', '9er-Feld', 2, 4, '{"9":1,"7":1,"5":1}', 5),
  ('P6', 'Platz 6', 'Naturrasen', 'Grossfeld, Kindertore', 4, 4, '{"11":3,"9":2,"7":1,"5":1}', 6),
  ('P7', 'Platz 7 Kunstrasen', 'Kunstrasen', 'Grossfeld', 4, 6, '{"11":2,"9":2,"7":2,"5":2}', 7)
  on conflict (id) do nothing;
insert into pp_garderoben (id, name, ort, standard, pos)
  select 'G' || i, 'Garderobe ' || i, 'Hauptgebäude', true, i from generate_series(1, 10) i on conflict (id) do nothing;
insert into pp_garderoben (id, name, ort, standard, pos) values ('E1', 'Eishalle 1', 'Eishalle', false, 11), ('E2', 'Eishalle 2', 'Eishalle', false, 12) on conflict (id) do nothing;
insert into pp_garderoben_perioden (id, garderoben, von, bis, verfuegbar, grund) values
  ('gp-eis-2026', '{G9,G10}', '2026-10-01', '2027-03-31', false, 'Eishockey (Eissaison)'),
  ('gp-eishalle-2027', '{E1,E2}', '2027-04-01', '2027-09-30', true, 'Eishalle ausserhalb der Eissaison')
  on conflict (id) do nothing;
insert into pp_perioden (id, name, von, bis) values ('per-2027-fr', 'Frühling 2027', '2027-02-15', '2027-06-30') on conflict (id) do nothing;
insert into pp_freigabe ("periodeId", "platzId", wochentag, slot, stufe)
  select 'per-2027-fr', p.id, d, s, 'voll' from pp_plaetze p, generate_series(1, 5) d, unnest(array['S1','S2','S3']) s
  on conflict do nothing;
-- Team-Profile mit Vorgaben (leicht = G, F, E, D-7, FF-9, FF-11, FF-14)
insert into pp_team_profil ("teamId", spielform, bedarf, belastung, garderoben, gruppe)
  select t.id,
    case when t.id in ('G','F','E') then '5' when t.id in ('D7','FF11') then '7' when t.id in ('D9b','D-Prom','FF14') then '9' else '11' end,
    case when t.id in ('D7','FF11') then 0.25 when t.kategorie = 'Herren' or t.id in ('DAMEN1','A-Prom','YLB','YLC') then 1 else 0.5 end,
    case when t.id in ('G','F','E','D7','FF11','FF14') then 'leicht' else 'normal' end,
    case when t.id in ('G','F','E') then 2 else 1 end,
    case when t.kategorie = 'Juniorinnen und Frauen' then 'frauen' when t.kategorie = 'Kinderfussball' then 'kinder' else 'herren' end
  from teams t where t.aktiv and t.kategorie in ('Kinderfussball', 'Junioren', 'Juniorinnen und Frauen', 'Herren', 'Senioren')
  on conflict ("teamId") do nothing;
-- Kontrolle: sollte 11 zeigen
select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'pp\_%';
