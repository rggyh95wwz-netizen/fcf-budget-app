set client_min_messages = warning;
-- FCF Budget & Löhne – Datenbank für Supabase
-- Einmal im Supabase SQL Editor ausführen (ganzer Inhalt). Danach import.sql (Daten) ausführen.
-- Rollen: admin (alles), sportchef (alles ausser IBAN/AHV, Einstellungen, Auszahlungsstatus), trainer (eigene Teams).

-- ---------- Tabellen ----------
create table if not exists benutzer (
  email text primary key,
  rolle text not null default 'trainer' check (rolle in ('admin', 'sportchef', 'trainer')),
  "personId" text,
  aktiv boolean not null default true,
  notiz text
);

create table if not exists einstellungen (id int primary key default 1 check (id = 1), data json not null default '{}');

create table if not exists personen (
  id text primary key, anrede text, vorname text, nachname text, "ahvPflicht" text, eintritt numeric, aktiv boolean default true, notiz text
);
create table if not exists personen_privat (
  id text primary key references personen(id) on delete cascade,
  adresse text, plz text, ort text, email text, telefon text, iban text, "ahvNr" text
);
create table if not exists teams (id text primary key, name text, kategorie text, aktiv boolean default true);
create table if not exists funktionen (
  id text primary key, name text, bereich text, abrechnung text,
  spesenanteil numeric, "pauschaleHJ" numeric, "ansatzEinsatz" numeric, "bonusAb" numeric, bonus numeric
);
create table if not exists budgetpositionen (id text primary key, gruppe text, art text, name text);

create table if not exists saisons (id text primary key, name text, status text, notiz text);
create table if not exists zuordnungen (
  "saisonId" text not null references saisons(id) on delete cascade, id text not null,
  "personId" text, "teamId" text, "funktionId" text, rolle text,
  trainings numeric, spiele numeric, "einheitenBudget" numeric, grund numeric, js numeric, treue numeric, faktor numeric,
  "pauschaleH1" numeric, "pauschaleH2" numeric, "ansatzEinsatz" numeric, "budgetEinsaetze" numeric, "budgetManuell" numeric, notiz text,
  primary key ("saisonId", id)
);
create table if not exists teambudget (
  "saisonId" text not null references saisons(id) on delete cascade, "teamId" text not null, "positionId" text not null, betrag numeric,
  primary key ("saisonId", "teamId", "positionId")
);
create table if not exists team_eckdaten (
  "saisonId" text not null references saisons(id) on delete cascade, "teamId" text not null, feld text not null, wert numeric,
  primary key ("saisonId", "teamId", feld)
);
create table if not exists erfassung (
  "saisonId" text not null references saisons(id) on delete cascade, halbjahr text not null check (halbjahr in ('H1', 'H2')), "zuordnungId" text not null,
  einheiten numeric, einsaetze numeric, ok boolean, manuell numeric, korrektur numeric, bemerkung text,
  primary key ("saisonId", halbjahr, "zuordnungId")
);
create table if not exists belege (
  "saisonId" text not null references saisons(id) on delete cascade, halbjahr text not null check (halbjahr in ('H1', 'H2')), "personId" text not null,
  status text, datum text,
  primary key ("saisonId", halbjahr, "personId")
);
-- Reihenfolge der Anzeige (wie in der App sortiert)
alter table teams add column if not exists pos int;
alter table funktionen add column if not exists pos int;
alter table budgetpositionen add column if not exists pos int;
create index if not exists zuordnungen_person on zuordnungen ("personId");
create index if not exists zuordnungen_team on zuordnungen ("teamId");

-- ---------- Änderungsprotokoll: wer hat wann geändert ----------
create table if not exists meta (id int primary key default 1 check (id = 1), version bigint not null default 0, geaendert timestamptz, von text);
insert into meta (id) values (1) on conflict do nothing;
create table if not exists protokoll (id bigserial primary key, zeit timestamptz not null default now(), von text, tabelle text, aktion text, schluessel jsonb);

create or replace function protokolliere() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; k jsonb;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select jsonb_object_agg(key, value) into k from jsonb_each(to_jsonb(r))
    where key in ('id', 'saisonId', 'halbjahr', 'teamId', 'positionId', 'feld', 'zuordnungId', 'personId', 'email');
  update meta set version = version + 1, geaendert = now(), von = auth.jwt() ->> 'email' where id = 1;
  insert into protokoll (von, tabelle, aktion, schluessel) values (auth.jwt() ->> 'email', tg_table_name, tg_op, k);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['benutzer','einstellungen','personen','personen_privat','teams','funktionen','budgetpositionen','saisons','zuordnungen','teambudget','team_eckdaten','erfassung','belege'] loop
    execute format('drop trigger if exists protokoll_trg on %I', t);
    execute format('create trigger protokoll_trg after insert or update or delete on %I for each row execute function protokolliere()', t);
  end loop;
end $$;

-- ---------- Wer bin ich? ----------
create or replace function app_rolle() returns text language sql stable security definer set search_path = public as $$
  select rolle from benutzer where lower(email) = lower(auth.jwt() ->> 'email') and aktiv
$$;
create or replace function app_person() returns text language sql stable security definer set search_path = public as $$
  select "personId" from benutzer where lower(email) = lower(auth.jwt() ->> 'email') and aktiv
$$;
create or replace function ist_admin() returns boolean language sql stable as $$ select coalesce(app_rolle() = 'admin', false) $$;
create or replace function ist_leitung() returns boolean language sql stable as $$ select coalesce(app_rolle() in ('admin', 'sportchef'), false) $$;
create or replace function ist_benutzer() returns boolean language sql stable as $$ select app_rolle() is not null $$;
-- Teams, in denen ich (in irgendeiner Saison) eine Zuordnung habe
create or replace function app_teams() returns setof text language sql stable security definer set search_path = public as $$
  select distinct "teamId" from zuordnungen where "personId" = app_person() and "personId" is not null
$$;
-- Personen, die in meinen Teams eine Zuordnung haben
create or replace function team_personen() returns setof text language sql stable security definer set search_path = public as $$
  select distinct "personId" from zuordnungen where "teamId" in (select app_teams()) and "personId" is not null
$$;
-- Meine Zuordnungen (für Erfassung)
create or replace function meine_zuordnung(sid text, zid text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from zuordnungen where "saisonId" = sid and id = zid and "personId" = app_person())
$$;

-- Ist mein Beleg für dieses Halbjahr schon ausbezahlt? Dann keine Änderungen mehr durch Trainer.
create or replace function ausbezahlt(sid text, hj text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from belege where "saisonId" = sid and halbjahr = hj and "personId" = app_person() and status = 'ausbezahlt')
$$;

-- Für die App: Rolle, Person und Datenstand
create or replace function app_info() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('email', auth.jwt() ->> 'email', 'rolle', app_rolle(), 'personId', app_person(), 'version', (select version from meta where id = 1))
$$;
create or replace function data_version() returns bigint language sql stable security definer set search_path = public as $$
  select version from meta where id = 1
$$;
-- Besetzung meiner Teams (ohne Beträge), damit Trainer sehen, wer im Team mitarbeitet
create or replace function team_besetzung() returns table ("saisonId" text, "teamId" text, "personId" text, vorname text, nachname text, rolle text, funktion text)
language sql stable security definer set search_path = public as $$
  select z."saisonId", z."teamId", z."personId", p.vorname, p.nachname, z.rolle, f.name
  from zuordnungen z left join personen p on p.id = z."personId" left join funktionen f on f.id = z."funktionId"
  where ist_benutzer() and (ist_leitung() or z."teamId" in (select app_teams()))
$$;

-- Trainer dürfen bei der Erfassung nur Einheiten/Einsätze/Bemerkung setzen, nicht "bestätigt", "Betrag manuell" oder "Korrektur"
create or replace function erfassung_schutz() returns trigger language plpgsql as $$
begin
  if auth.jwt() ->> 'email' is not null and not ist_leitung() then
    if tg_op = 'INSERT' then new.ok := null; new.manuell := null; new.korrektur := null;
    else new.ok := old.ok; new.manuell := old.manuell; new.korrektur := old.korrektur; end if;
  end if;
  return new;
end $$;
drop trigger if exists erfassung_schutz on erfassung;
create trigger erfassung_schutz before insert or update on erfassung for each row execute function erfassung_schutz();

-- ---------- Regeln (Row Level Security) ----------
do $$ declare t text; begin
  foreach t in array array['benutzer','einstellungen','personen','personen_privat','teams','funktionen','budgetpositionen','saisons','zuordnungen','teambudget','team_eckdaten','erfassung','belege','meta','protokoll'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists lesen on %I', t);
    execute format('drop policy if exists schreiben on %I', t);
    execute format('drop policy if exists aendern on %I', t);
    execute format('drop policy if exists loeschen on %I', t);
  end loop;
end $$;

-- Benutzer: nur Admin verwaltet; jede Person sieht den eigenen Eintrag
create policy lesen on benutzer for select using (ist_admin() or lower(email) = lower(auth.jwt() ->> 'email'));
create policy schreiben on benutzer for all using (ist_admin()) with check (ist_admin());

-- Allgemeine Stammdaten: alle Angemeldeten lesen, Leitung schreibt
create policy lesen on teams for select using (ist_benutzer());
create policy schreiben on teams for all using (ist_leitung()) with check (ist_leitung());
create policy lesen on funktionen for select using (ist_benutzer());
create policy schreiben on funktionen for all using (ist_leitung()) with check (ist_leitung());
create policy lesen on budgetpositionen for select using (ist_benutzer());
create policy schreiben on budgetpositionen for all using (ist_leitung()) with check (ist_leitung());
create policy lesen on saisons for select using (ist_benutzer());
create policy schreiben on saisons for all using (ist_leitung()) with check (ist_leitung());
create policy lesen on einstellungen for select using (ist_benutzer());
create policy schreiben on einstellungen for all using (ist_admin()) with check (ist_admin());

-- Personen: Leitung alle; Trainer sich selbst und die Personen in den eigenen Teams (nur Name)
create policy lesen on personen for select using (
  ist_leitung() or id = app_person()
  or id in (select team_personen()));
create policy schreiben on personen for all using (ist_leitung()) with check (ist_leitung());

-- Adresse, IBAN, AHV-Nr: nur Admin und die Person selbst
create policy lesen on personen_privat for select using (ist_admin() or id = app_person());
create policy schreiben on personen_privat for insert with check (ist_admin() or id = app_person());
create policy aendern on personen_privat for update using (ist_admin() or id = app_person()) with check (ist_admin() or id = app_person());
create policy loeschen on personen_privat for delete using (ist_admin());

-- Zuordnungen (Ansätze, Budget): Leitung alle, Trainer nur die eigenen
create policy lesen on zuordnungen for select using (ist_leitung() or "personId" = app_person());
create policy schreiben on zuordnungen for all using (ist_leitung()) with check (ist_leitung());

-- Teambudget und Eckdaten: Leitung alle, Trainer die eigenen Teams (nur lesen)
create policy lesen on teambudget for select using (ist_leitung() or "teamId" in (select app_teams()));
create policy schreiben on teambudget for all using (ist_leitung()) with check (ist_leitung());
create policy lesen on team_eckdaten for select using (ist_leitung() or "teamId" in (select app_teams()));
create policy schreiben on team_eckdaten for all using (ist_leitung()) with check (ist_leitung());

-- Erfassung: Leitung alle; Trainer liest und erfasst die eigenen Einheiten/Einsätze, solange nicht ausbezahlt
create policy lesen on erfassung for select using (ist_leitung() or meine_zuordnung("saisonId", "zuordnungId"));
create policy schreiben on erfassung for insert with check (ist_leitung() or (meine_zuordnung("saisonId", "zuordnungId") and not ausbezahlt("saisonId", halbjahr)));
create policy aendern on erfassung for update using (ist_leitung() or (meine_zuordnung("saisonId", "zuordnungId") and not ausbezahlt("saisonId", halbjahr)))
  with check (ist_leitung() or (meine_zuordnung("saisonId", "zuordnungId") and not ausbezahlt("saisonId", halbjahr)));
create policy loeschen on erfassung for delete using (ist_leitung());

-- Belege / Auszahlung: Leitung liest alle, Admin setzt den Status; Trainer sieht die eigenen
create policy lesen on belege for select using (ist_leitung() or "personId" = app_person());
create policy schreiben on belege for all using (ist_admin()) with check (ist_admin());

-- Protokoll: nur Admin
create policy lesen on protokoll for select using (ist_admin());

-- ---------- Zugriff über die API (unabhängig von den Projekteinstellungen) ----------
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
revoke all on all tables in schema public from anon;

-- Härtung (Supabase Security Advisor)
alter function public.ist_admin() set search_path = public;
alter function public.ist_leitung() set search_path = public;
alter function public.ist_benutzer() set search_path = public;
alter function public.erfassung_schutz() set search_path = public;
revoke execute on function public.app_info(), public.app_person(), public.app_rolle(), public.app_teams(), public.ausbezahlt(text, text), public.data_version(), public.meine_zuordnung(text, text), public.protokolliere(), public.team_besetzung(), public.team_personen() from public, anon;
revoke execute on function public.protokolliere() from authenticated;

-- ---------- Ansicht als Person (Admin prüft Rollen und Ansichten) ----------
-- Ein Admin kann für max. 2 Stunden die Rechte einer anderen Person übernehmen.
-- Alle Regeln (RLS) gelten dann wie für diese Person; das Protokoll hält weiterhin den echten Admin fest.
create table if not exists ansicht_als (admin_email text primary key, ziel_email text not null, seit timestamptz not null default now());
alter table ansicht_als enable row level security;
revoke all on ansicht_als from public, anon, authenticated;

create or replace function echt_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from benutzer where lower(email) = lower(auth.jwt() ->> 'email') and aktiv and rolle = 'admin')
$$;
create or replace function app_email() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select a.ziel_email from ansicht_als a where a.admin_email = lower(auth.jwt() ->> 'email') and a.seit > now() - interval '2 hours' and echt_admin()), auth.jwt() ->> 'email')
$$;
create or replace function app_rolle() returns text language sql stable security definer set search_path = public as $$
  select rolle from benutzer where lower(email) = lower(app_email()) and aktiv
$$;
create or replace function app_person() returns text language sql stable security definer set search_path = public as $$
  select "personId" from benutzer where lower(email) = lower(app_email()) and aktiv
$$;
create or replace function app_info() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('email', app_email(), 'rolle', app_rolle(), 'personId', app_person(), 'version', (select version from meta where id = 1),
    'echt', auth.jwt() ->> 'email', 'vorschau', lower(app_email()) is distinct from lower(auth.jwt() ->> 'email'))
$$;
alter policy lesen on benutzer using (ist_admin() or lower(email) = lower(app_email()));

create or replace function ansicht_setzen(ziel text) returns json language plpgsql volatile security definer set search_path = public as $$
begin
  if not echt_admin() then raise exception 'Nur Admins können die Ansicht wechseln' using errcode = '42501'; end if;
  if not exists (select 1 from benutzer where lower(email) = lower(ziel) and aktiv) then raise exception 'Kein aktiver Zugang für %', ziel; end if;
  insert into ansicht_als (admin_email, ziel_email, seit) values (lower(auth.jwt() ->> 'email'), lower(ziel), now())
    on conflict (admin_email) do update set ziel_email = excluded.ziel_email, seit = excluded.seit;
  return app_info();
end $$;
create or replace function ansicht_beenden() returns json language plpgsql volatile security definer set search_path = public as $$
begin
  delete from ansicht_als where admin_email = lower(auth.jwt() ->> 'email');
  return app_info();
end $$;
revoke execute on function public.echt_admin(), public.app_email(), public.ansicht_setzen(text), public.ansicht_beenden() from public, anon;
grant execute on function public.echt_admin(), public.app_email(), public.ansicht_setzen(text), public.ansicht_beenden() to authenticated;

-- ---------- Tempo: Rechte-Funktionen nur einmal pro Abfrage auswerten (statt pro Zeile) ----------
create or replace function app_email() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select a.ziel_email from ansicht_als a where a.admin_email = lower(auth.jwt() ->> 'email') and a.seit > now() - interval '2 hours' and (select echt_admin())), auth.jwt() ->> 'email')
$$;
create or replace function app_rolle() returns text language sql stable security definer set search_path = public as $$
  select rolle from benutzer where lower(email) = (select lower(app_email())) and aktiv
$$;
create or replace function app_person() returns text language sql stable security definer set search_path = public as $$
  select "personId" from benutzer where lower(email) = (select lower(app_email())) and aktiv
$$;
create or replace function app_teams() returns setof text language sql stable security definer set search_path = public as $$
  select distinct "teamId" from zuordnungen where "personId" = (select app_person()) and "personId" is not null
$$;
create or replace function team_personen() returns setof text language sql stable security definer set search_path = public as $$
  select distinct "personId" from zuordnungen where "teamId" in (select app_teams()) and "personId" is not null
$$;
create or replace function meine_zuordnung(sid text, zid text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from zuordnungen where "saisonId" = sid and id = zid and "personId" = (select app_person()))
$$;
-- alle meine Zuordnungen als "saisonId|id" (für Leseregeln, einmal pro Abfrage)
create or replace function meine_zuordnungen() returns setof text language sql stable security definer set search_path = public as $$
  select "saisonId" || '|' || id from zuordnungen where "personId" = (select app_person())
$$;
create or replace function ausbezahlt(sid text, hj text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from belege where "saisonId" = sid and halbjahr = hj and "personId" = (select app_person()) and status = 'ausbezahlt')
$$;
create or replace function team_besetzung() returns table ("saisonId" text, "teamId" text, "personId" text, vorname text, nachname text, rolle text, funktion text)
language sql stable security definer set search_path = public as $$
  select z."saisonId", z."teamId", z."personId", p.vorname, p.nachname, z.rolle, f.name
  from zuordnungen z left join personen p on p.id = z."personId" left join funktionen f on f.id = z."funktionId"
  where (select ist_benutzer()) and ((select ist_leitung()) or z."teamId" in (select app_teams()))
$$;
revoke execute on function public.meine_zuordnungen() from public, anon;
grant execute on function public.meine_zuordnungen() to authenticated;

-- Regeln umschreiben: f() -> (select f()); meine_zuordnung(...) in Leseregeln -> Mengenvergleich
do $$
declare r record; q text; c text; s text;
begin
  for r in select tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    q := r.qual; c := r.with_check;
    q := regexp_replace(q, '(?<!SELECT )\m(ist_admin|ist_leitung|ist_benutzer|app_person|app_email)\(\)', '(select \1())', 'g');
    c := regexp_replace(c, '(?<!SELECT )\m(ist_admin|ist_leitung|ist_benutzer|app_person|app_email)\(\)', '(select \1())', 'g');
    if r.policyname = 'lesen' then
      q := replace(q, 'meine_zuordnung("saisonId", "zuordnungId")', '(("saisonId" || ''|'' || "zuordnungId") in (select meine_zuordnungen()))');
    end if;
    s := format('alter policy %I on %I', r.policyname, r.tablename);
    if q is not null then s := s || ' using (' || q || ')'; end if;
    if c is not null then s := s || ' with check (' || c || ')'; end if;
    if q is distinct from r.qual or c is distinct from r.with_check then execute s; end if;
  end loop;
end $$;

-- ---------- Club Corner: ID, Rollen-Hinweis, Geburtsdatum ----------
alter table personen add column if not exists "ccId" text;
alter table personen add column if not exists "ccRollen" text;
alter table personen_privat add column if not exists geburtsdatum text;

-- J+S-Anerkennung aus Club Corner (2026-11-28)
alter table personen add column if not exists "jsBis" text;
alter table personen add column if not exists "jsDiplom" text;

-- Teamausgaben (Ist pro Team, Testansicht Team-Seite)
create table if not exists ausgaben ("saisonId" text references saisons(id) on delete cascade, id text not null, "teamId" text, halbjahr text, datum text, "positionId" text, text text, betrag numeric, primary key ("saisonId", id));
alter table ausgaben enable row level security;
create policy lesen on ausgaben for select to authenticated using ((select ist_leitung()) or "teamId" in (select app_teams()));
create policy schreiben on ausgaben for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung()));
grant select, insert, update, delete on ausgaben to authenticated;
create trigger protokoll_trg after insert or update or delete on ausgaben for each row execute function protokolliere();
-- Teamspesen: laufende Erfassung (ausgaben) + Abrechnung pro Team und Halbjahr mit Status
alter table ausgaben add column if not exists art text;
alter table ausgaben add column if not exists beleg text;
alter table ausgaben add column if not exists "erfasstVon" text;
-- Teamspesen: Anrecht (wem der Betrag zusteht) und Anzahl Spiele bei Wäsche
alter table ausgaben add column if not exists "personId" text;
alter table ausgaben add column if not exists anzahl numeric;
create table if not exists spesen_abr (
  "saisonId" text not null references saisons(id) on delete cascade, "teamId" text not null, halbjahr text not null,
  status text not null default 'offen', spiele numeric, vorschuss numeric, "empfaengerId" text,
  "eingereichtAm" text, "eingereichtVon" text, "geprueftAm" text, "geprueftVon" text, "ausbezahltAm" text, notiz text,
  primary key ("saisonId", "teamId", halbjahr));
alter table spesen_abr enable row level security;
create or replace function spesen_offen(s text, t text, h text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select status from spesen_abr where "saisonId" = s and "teamId" = t and halbjahr = h), 'offen') = 'offen' $$;
revoke execute on function spesen_offen(text, text, text) from public, anon;
grant execute on function spesen_offen(text, text, text) to authenticated;
create policy lesen on spesen_abr for select to authenticated using ((select ist_leitung()) or "teamId" in (select app_teams()));
create policy leitung on spesen_abr for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung()));
create policy trainer_neu on spesen_abr for insert to authenticated with check ("teamId" in (select app_teams()) and status in ('offen', 'eingereicht'));
create policy trainer_aendern on spesen_abr for update to authenticated using ("teamId" in (select app_teams()) and status = 'offen') with check ("teamId" in (select app_teams()) and status in ('offen', 'eingereicht'));
grant select, insert, update, delete on spesen_abr to authenticated;
create trigger protokoll_trg after insert or update or delete on spesen_abr for each row execute function protokolliere();
-- Trainer dürfen Ausgaben ihrer Teams erfassen, solange die Abrechnung offen ist
create policy trainer_neu on ausgaben for insert to authenticated with check ("teamId" in (select app_teams()) and spesen_offen("saisonId", "teamId", halbjahr));
create policy trainer_aendern on ausgaben for update to authenticated using ("teamId" in (select app_teams()) and spesen_offen("saisonId", "teamId", halbjahr)) with check ("teamId" in (select app_teams()) and spesen_offen("saisonId", "teamId", halbjahr));
create policy trainer_loeschen on ausgaben for delete to authenticated using ("teamId" in (select app_teams()) and spesen_offen("saisonId", "teamId", halbjahr));
-- Belege (Fotos/PDF) im privaten Storage-Bucket 'belege', Pfad <saisonId>/<teamId>/<datei>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('belege', 'belege', false, 10485760, array['image/jpeg','image/png','image/heic','image/webp','application/pdf']) on conflict (id) do nothing;
create policy belege_lesen on storage.objects for select to authenticated using (bucket_id = 'belege' and ((select public.ist_leitung()) or (storage.foldername(name))[2] in (select public.app_teams())));
create policy belege_hochladen on storage.objects for insert to authenticated with check (bucket_id = 'belege' and ((select public.ist_leitung()) or (storage.foldername(name))[2] in (select public.app_teams())));
create policy belege_loeschen on storage.objects for delete to authenticated using (bucket_id = 'belege' and ((select public.ist_leitung()) or (storage.foldername(name))[2] in (select public.app_teams())));
-- Materiallager: Artikel, Buchungen (Einkauf ins Depot, Abgabe an Team = Belastung Teambudget ohne Auszahlung, Korrektur/Inventur)
-- Materialchef = Person mit Zuordnung im Team MATERIAL
create or replace function ist_material() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce('MATERIAL' in (select app_teams()), false)
$$;
create table if not exists material_artikel (id text primary key, name text, einheit text, notiz text, aktiv boolean default true, pos int);
alter table material_artikel enable row level security;
create policy lesen on material_artikel for select to authenticated using (true);
create policy schreiben on material_artikel for all to authenticated using ((select ist_leitung()) or (select ist_material())) with check ((select ist_leitung()) or (select ist_material()));
grant select, insert, update, delete on material_artikel to authenticated;
create trigger protokoll_trg after insert or update or delete on material_artikel for each row execute function protokolliere();
create table if not exists material_buchungen (id text primary key, datum text, typ text, "artikelId" text, menge numeric, betrag numeric, "teamId" text, "positionId" text, saison text, halbjahr text, text text, beleg text, gruppe text, "erfasstVon" text);
alter table material_buchungen enable row level security;
create policy lesen on material_buchungen for select to authenticated using ((select ist_leitung()) or (select ist_material()) or "teamId" in (select app_teams()));
create policy schreiben on material_buchungen for all to authenticated using ((select ist_leitung()) or (select ist_material())) with check ((select ist_leitung()) or (select ist_material()));
grant select, insert, update, delete on material_buchungen to authenticated;
create trigger protokoll_trg after insert or update or delete on material_buchungen for each row execute function protokolliere();
-- Fotos/Quittungen: Pfad <saison>/<teamId|MATERIAL>/mat_<id>.<ext>; Materialchef darf mat_-Dateien hochladen und lesen
create policy belege_material_lesen on storage.objects for select to authenticated using (bucket_id = 'belege' and storage.filename(name) like 'mat\_%' and (select public.ist_material()));
create policy belege_material_hochladen on storage.objects for insert to authenticated with check (bucket_id = 'belege' and storage.filename(name) like 'mat\_%' and (select public.ist_material()));
-- Materialchef sieht Teambudgets und Teamausgaben aller Teams (für Budgetanzeige bei Abgabe)
create policy material_lesen on teambudget for select to authenticated using ((select ist_material()));
create policy material_lesen on ausgaben for select to authenticated using ((select ist_material()));
alter table material_buchungen add column if not exists gratis boolean default false;
-- Saison-Parameter der Budget-Matrix für alle lesbar (Berechnungsgrundlage auf «Mein Team»)
create policy param_lesen on team_eckdaten for select to authenticated using ("teamId" = '_PARAM');
-- Trainer-Ausstattung: Sets und Gutscheine mit Einmalcode; Rolle 'shop' prüft und löst Gutscheine ein
alter table benutzer drop constraint if exists benutzer_rolle_check;
alter table benutzer add constraint benutzer_rolle_check check (rolle in ('admin', 'sportchef', 'trainer', 'shop'));
create table if not exists ausstattung_sets (id text primary key, name text, inhalt text, betrag numeric, link text, aktiv boolean default true, pos int);
alter table ausstattung_sets enable row level security;
create policy lesen on ausstattung_sets for select to authenticated using (true);
create policy schreiben on ausstattung_sets for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung()));
grant select, insert, update, delete on ausstattung_sets to authenticated;
create trigger protokoll_trg after insert or update or delete on ausstattung_sets for each row execute function protokolliere();
create table if not exists gutscheine ("saisonId" text references saisons(id) on delete cascade, id text not null, code text not null unique, "personId" text, "teamId" text, "setId" text, betrag numeric, "betragEff" numeric, status text, "gueltigBis" text, "erstelltAm" text, "erstelltVon" text, "eingeloestAm" text, "eingeloestVon" text, notiz text, "mitgliedId" text, empfaenger text, mail text, primary key ("saisonId", id));
alter table gutscheine enable row level security;
create policy lesen on gutscheine for select to authenticated using ((select ist_leitung()) or "personId" = (select app_person()));
create policy schreiben on gutscheine for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung()));
grant select, insert, update, delete on gutscheine to authenticated;
create trigger protokoll_trg after insert or update or delete on gutscheine for each row execute function protokolliere();
-- Prüfen: nur Shop und Leitung, liefert nur, was der Shop braucht
create or replace function gutschein_pruefen(p_code text) returns json language plpgsql stable security definer set search_path = public as $$
declare g gutscheine; r json;
begin
  if coalesce(app_rolle(), '') not in ('shop', 'admin', 'sportchef') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  select * into g from gutscheine where upper(code) = upper(trim(p_code));
  if not found then return json_build_object('gefunden', false); end if;
  select json_build_object('gefunden', true, 'code', g.code, 'status', case when g.status = 'versendet' and g."gueltigBis" < to_char(current_date, 'YYYY-MM-DD') then 'abgelaufen' else g.status end,
    'betrag', g.betrag, 'betragEff', g."betragEff", 'gueltigBis', g."gueltigBis", 'eingeloestAm', g."eingeloestAm",
    'trainer', coalesce((select trim(coalesce(vorname, '') || ' ' || coalesce(nachname, '')) from personen where id = g."personId"), g.empfaenger),
    'team', (select name from teams where id = g."teamId"),
    'set', (select name from ausstattung_sets where id = g."setId"), 'inhalt', (select inhalt from ausstattung_sets where id = g."setId")) into r;
  return r;
end $$;
create or replace function gutschein_einloesen(p_code text, p_betrag numeric) returns json language plpgsql volatile security definer set search_path = public as $$
declare g gutscheine;
begin
  if coalesce(app_rolle(), '') not in ('shop', 'admin', 'sportchef') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  select * into g from gutscheine where upper(code) = upper(trim(p_code)) for update;
  if not found then raise exception 'Code unbekannt'; end if;
  if g.status <> 'versendet' then raise exception 'Gutschein ist bereits %', g.status; end if;
  if g."gueltigBis" < to_char(current_date, 'YYYY-MM-DD') then raise exception 'Gutschein ist abgelaufen'; end if;
  if p_betrag is null or p_betrag < 0 or p_betrag > g.betrag then raise exception 'Betrag muss zwischen 0 und % liegen', g.betrag; end if;
  update gutscheine set status = 'eingeloest', "betragEff" = p_betrag, "eingeloestAm" = to_char(now() at time zone 'Europe/Zurich', 'YYYY-MM-DD HH24:MI'), "eingeloestVon" = app_email()
    where "saisonId" = g."saisonId" and id = g.id;
  return gutschein_pruefen(p_code);
end $$;
revoke execute on function gutschein_pruefen(text), gutschein_einloesen(text, numeric) from public, anon;
grant execute on function gutschein_pruefen(text), gutschein_einloesen(text, numeric) to authenticated;
-- Edge Function gutschein-mail liest mit dem Secret-Key (service_role)
grant usage on schema public to service_role;
grant select on gutscheine, personen, personen_privat, ausstattung_sets, teams, einstellungen to service_role;
grant update ("notiz") on gutscheine to service_role;
-- Mail-Protokoll der Funktion «mail» (nur Admin liest)
create table if not exists mail_log (id bigserial primary key, zeit timestamptz not null default now(), typ text, an text, cc text, "personId" text, betreff text, von text, ok boolean, fehler text, ref text);
alter table mail_log enable row level security;
create policy lesen on mail_log for select to authenticated using ((select ist_admin()));
grant select on mail_log to authenticated;
grant select, insert on mail_log to service_role;
grant usage, select on sequence mail_log_id_seq to service_role;

-- Einladungen: Status pro Zugang (letzte Anmeldung aus auth.users, Einladung gesendet)
alter table benutzer add column if not exists eingeladen timestamptz;
create or replace function benutzer_status() returns table (email text, letzter_login timestamptz, eingeladen timestamptz)
language sql stable security definer set search_path = public as $$
  select b.email, (select max(u.last_sign_in_at) from auth.users u where lower(u.email) = lower(b.email)), b.eingeladen
  from benutzer b where ist_admin()
$$;
revoke execute on function public.benutzer_status() from public, anon;
grant execute on function public.benutzer_status() to authenticated;
grant select on benutzer to service_role;
grant update (eingeladen) on benutzer to service_role;

-- Mailarten Teamspesen und Beleg-Info: Lesen für die Edge Function «mail»
grant select on spesen_abr, zuordnungen, saisons, belege to service_role;

-- Mitglieder-Anmeldung: öffentliches Formular (?anmeldung), Edge Function «anmeldung» schreibt mit service_role.
-- Nur Admins lesen und bearbeiten (Ansicht «Neuanmeldungen»). Ausweis und Foto im privaten Bucket «anmeldungen» (Pfad <id>/<typ>.<ext>).
create table if not exists anmeldungen (
  id text primary key, erstellt timestamptz not null default now(), status text not null default 'neu',
  rolle text, vorname text, nachname text, geburtsdatum text, "teamId" text, email text,
  daten jsonb not null default '{}', dateien jsonb not null default '[]', checkliste jsonb not null default '{}',
  notiz text, "personId" text, "ccNr" text, geaendert timestamptz, "geaendertVon" text, "dateienGeloescht" timestamptz, quelle text, ip text);
alter table anmeldungen enable row level security;
drop policy if exists admin_alles on anmeldungen;
create policy admin_alles on anmeldungen for all to authenticated using ((select ist_admin())) with check ((select ist_admin()));
grant select, update, delete on anmeldungen to authenticated;
grant select, insert, update on anmeldungen to service_role;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('anmeldungen', 'anmeldungen', false, 8388608, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
drop policy if exists anmeldungen_lesen on storage.objects;
drop policy if exists anmeldungen_loeschen on storage.objects;
create policy anmeldungen_lesen on storage.objects for select to authenticated using (bucket_id = 'anmeldungen' and (select public.ist_admin()));
create policy anmeldungen_loeschen on storage.objects for delete to authenticated using (bucket_id = 'anmeldungen' and (select public.ist_admin()));

-- Rolle «geschaeftsstelle»: sieht nur «Neuanmeldungen» (Tabelle, Ausweis/Foto) und bekommt die Meldung bei neuen Anmeldungen
alter table benutzer drop constraint if exists benutzer_rolle_check;
alter table benutzer add constraint benutzer_rolle_check check (rolle in ('admin', 'sportchef', 'trainer', 'shop', 'geschaeftsstelle'));
create policy geschaeftsstelle on anmeldungen for all to authenticated using ((select app_rolle()) = 'geschaeftsstelle') with check ((select app_rolle()) = 'geschaeftsstelle');
create policy anmeldungen_gs_lesen on storage.objects for select to authenticated using (bucket_id = 'anmeldungen' and (select public.app_rolle()) = 'geschaeftsstelle');
create policy anmeldungen_gs_loeschen on storage.objects for delete to authenticated using (bucket_id = 'anmeldungen' and (select public.app_rolle()) = 'geschaeftsstelle');
-- 2026-11-30: Geschäftsstelle hat alle Rechte eines Admins (app_rolle liefert 'admin'); die echte Rolle in benutzer steuert nur die Anmelde-Meldung
create or replace function public.app_rolle() returns text language sql stable security definer set search_path to 'public' as $$
  select case when rolle = 'geschaeftsstelle' then 'admin' else rolle end from benutzer where lower(email) = (select lower(app_email())) and aktiv
$$;
create or replace function public.echt_admin() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from benutzer where lower(email) = lower(auth.jwt() ->> 'email') and aktiv and rolle in ('admin', 'geschaeftsstelle'))
$$;
-- ===== Datenschutz: automatisches Aufräumen (2026-11-30) =====
-- 1) Ausgetretene Personen: «inaktivSeit» merkt sich das Austrittsdatum. 180 Tage danach werden IBAN und AHV-Nummer gelöscht
--    (genug Zeit für die letzte Halbjahres-Auszahlung). Wird die Person wieder aktiv, fällt das Datum weg.
alter table personen add column if not exists "inaktivSeit" date;
create or replace function personen_inaktiv_seit() returns trigger language plpgsql set search_path = public as $$
begin
  if new.aktiv is false then new."inaktivSeit" := coalesce(new."inaktivSeit", current_date); else new."inaktivSeit" := null; end if;
  return new;
end $$;
create or replace trigger personen_inaktiv_trg before insert or update on personen for each row execute function personen_inaktiv_seit();

-- 2) Täglicher Lauf (pg_cron): private Daten von Ausgetretenen leeren, erledigte/abgelehnte Anmeldungen 90 Tage nach Abschluss löschen
--    (nur wenn Ausweis und Foto schon weg sind). Ausweis und Foto selbst löscht die Edge Function «anmeldung» (Aktion «aufraeumen»),
--    weil Dateien nur über die Storage-API gelöscht werden können.
create or replace function datenschutz_aufraeumen() returns jsonb language plpgsql security definer set search_path = public as $$
declare n_priv int; n_anm int;
begin
  update personen_privat pp set iban = null, "ahvNr" = null
    from personen p where p.id = pp.id and p.aktiv is false and p."inaktivSeit" <= current_date - 180
      and (coalesce(pp.iban, '') <> '' or coalesce(pp."ahvNr", '') <> '');
  get diagnostics n_priv = row_count;
  delete from anmeldungen where status in ('erledigt', 'abgelehnt') and coalesce(geaendert, erstellt) < now() - interval '90 days'
    and coalesce(jsonb_array_length(dateien), 0) = 0;
  get diagnostics n_anm = row_count;
  return jsonb_build_object('privatGeleert', n_priv, 'anmeldungenGeloescht', n_anm);
end $$;
revoke all on function datenschutz_aufraeumen() from public, anon, authenticated;
grant execute on function datenschutz_aufraeumen() to service_role;

-- Schlüssel für den Aufruf der Edge Function: liegt nur im Vault, die Funktion prüft ihn über aufraeumen_ok() (nur service_role).
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'aufraeumen_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'aufraeumen_token', 'Aufruf anmeldung/aufraeumen durch pg_cron');
  end if;
end $$;
create or replace function aufraeumen_ok(t text) returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'aufraeumen_token' and decrypted_secret = t and length(t) >= 32);
$$;
revoke all on function aufraeumen_ok(text) from public, anon, authenticated;
grant execute on function aufraeumen_ok(text) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;
-- cron.schedule mit gleichem Namen ersetzt einen bestehenden Job
select cron.schedule('datenschutz-db', '15 2 * * *', $$select public.datenschutz_aufraeumen()$$);
select cron.schedule('datenschutz-dateien', '0 2 * * *', $$select net.http_post(
  url := 'https://sudpqpimuisvokekmdoz.supabase.co/functions/v1/anmeldung',
  headers := '{"Content-Type": "application/json"}'::jsonb,
  body := jsonb_build_object('aktion', 'aufraeumen', 'token', (select decrypted_secret from vault.decrypted_secrets where name = 'aufraeumen_token')),
  timeout_milliseconds := 30000)$$);

-- ===== Zwei-Faktor-Anmeldung (MFA, Authenticator-App) (2026-11-30) =====
-- benutzer.mfa = true: diese Person braucht nach dem Mail-Code zusätzlich den Code aus der Authenticator-App (Sitzung «aal2»).
-- Ohne zweiten Faktor liefern app_email()/app_rolle()/app_person() nichts, damit greifen alle RLS-Regeln und die Mail-Funktion nicht.
alter table benutzer add column if not exists mfa boolean not null default false;
create or replace function mfa_noetig() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select bool_or(b.mfa) from benutzer b where lower(b.email) = lower(auth.jwt() ->> 'email') and b.aktiv), false)
    and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2'
$$;
create or replace function app_email() returns text language sql stable security definer set search_path = public as $$
  select case when (select mfa_noetig()) then null else
    coalesce((select a.ziel_email from ansicht_als a where a.admin_email = lower(auth.jwt() ->> 'email') and a.seit > now() - interval '2 hours' and (select echt_admin())), auth.jwt() ->> 'email') end
$$;
create or replace function echt_admin() returns boolean language sql stable security definer set search_path = public as $$
  select not (select mfa_noetig()) and exists (select 1 from benutzer where lower(email) = lower(auth.jwt() ->> 'email') and aktiv and rolle in ('admin', 'geschaeftsstelle'))
$$;
create or replace function app_info() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('email', app_email(), 'rolle', app_rolle(), 'personId', app_person(), 'version', (select version from meta where id = 1),
    'echt', auth.jwt() ->> 'email', 'vorschau', lower(app_email()) is distinct from lower(auth.jwt() ->> 'email'),
    'mfa', (select mfa_noetig()), 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'))
$$;
-- Für die Benutzerliste: wer hat die Authenticator-App schon eingerichtet?
create or replace function benutzer_mfa() returns table(email text, eingerichtet boolean) language sql stable security definer set search_path = public as $$
  select b.email, exists (select 1 from auth.mfa_factors f join auth.users u on u.id = f.user_id where lower(u.email) = lower(b.email) and f.status = 'verified')
  from benutzer b where (select ist_admin())
$$;
-- Handy verloren: ein Admin setzt die Authenticator-App einer Person zurück, danach richtet sie sie beim nächsten Login neu ein.
create or replace function mfa_zuruecksetzen(p_email text) returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (select echt_admin()) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  delete from auth.mfa_factors where user_id in (select id from auth.users where lower(email) = lower(p_email));
  get diagnostics n = row_count; return n;
end $$;
revoke all on function mfa_zuruecksetzen(text) from public, anon;
grant execute on function mfa_zuruecksetzen(text) to authenticated;

-- ===== Zwei-Faktor erst bei heiklen Daten («Step-up», 2026-11-30) =====
-- Anmeldung normal mit Mail-Code. Für Zugänge mit benutzer.mfa braucht es den zweiten Code (Sitzung «aal2») nur für:
-- private Personendaten (IBAN, AHV, Adresse, Geburtsdatum), Neuanmeldungen inkl. Ausweis/Foto und Änderungen an Benutzern/Rollen.
create or replace function aal_ok() returns boolean language sql stable security definer set search_path = public as $$
  select not (select mfa_noetig())
$$;
-- Die generelle Sperre aus dem ersten Schritt wieder aufheben (app_email/echt_admin wie vorher)
create or replace function app_email() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select a.ziel_email from ansicht_als a where a.admin_email = lower(auth.jwt() ->> 'email') and a.seit > now() - interval '2 hours' and (select echt_admin())), auth.jwt() ->> 'email')
$$;
create or replace function echt_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from benutzer where lower(email) = lower(auth.jwt() ->> 'email') and aktiv and rolle in ('admin', 'geschaeftsstelle'))
$$;
-- Einschränkende Regeln (restrictive: gelten zusätzlich zu allen anderen)
drop policy if exists mfa_privat on personen_privat;
create policy mfa_privat on personen_privat as restrictive for all to authenticated using ((select aal_ok())) with check ((select aal_ok()));
drop policy if exists mfa_anmeldungen on anmeldungen;
create policy mfa_anmeldungen on anmeldungen as restrictive for all to authenticated using ((select aal_ok())) with check ((select aal_ok()));
drop policy if exists mfa_benutzer_neu on benutzer;
create policy mfa_benutzer_neu on benutzer as restrictive for insert to authenticated with check ((select aal_ok()));
drop policy if exists mfa_benutzer_aendern on benutzer;
create policy mfa_benutzer_aendern on benutzer as restrictive for update to authenticated using ((select aal_ok())) with check ((select aal_ok()));
drop policy if exists mfa_benutzer_entfernen on benutzer;
create policy mfa_benutzer_entfernen on benutzer as restrictive for delete to authenticated using ((select aal_ok()));
drop policy if exists mfa_anmeldungen_dateien on storage.objects;
create policy mfa_anmeldungen_dateien on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'anmeldungen' or (select aal_ok())) with check (bucket_id <> 'anmeldungen' or (select aal_ok()));
-- Zurücksetzen der Authenticator-App nur mit zweitem Code
create or replace function mfa_zuruecksetzen(p_email text) returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not ((select echt_admin()) and (select aal_ok())) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  delete from auth.mfa_factors where user_id in (select id from auth.users where lower(email) = lower(p_email));
  get diagnostics n = row_count; return n;
end $$;

-- ===== 2FA an die Rolle geknüpft: Admin und Geschäftsstelle immer, andere nur mit Häkchen =====
create or replace function mfa_noetig() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select bool_or(b.mfa or b.rolle in ('admin', 'geschaeftsstelle')) from benutzer b where lower(b.email) = lower(auth.jwt() ->> 'email') and b.aktiv), false)
    and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2'
$$;

-- ===== Spielerbewertung G bis D (2026-11-30) =====
-- Spielerbewertung (G bis D): Trainer bewerten die Spielerinnen und Spieler ihres Teams pro Halbjahr,
-- Sportchefs und Admins sehen alle Bewertungen. Im Supabase SQL Editor einmal ausführen.

-- Spieler: nur Club-Corner-ID, Vorname, Nachname und Geburtsmonat (JJJJ-MM), sonst keine Daten
create table if not exists spieler (
  id text primary key,                 -- Club Corner PersonID
  vorname text, nachname text, geb text,
  "teamId" text, "ccTeam" text, aktiv boolean not null default true,
  "inaktivSeit" date, geaendert timestamptz default now());

-- Bewertungen: jede Trainerin und jeder Trainer bewertet einzeln (eine Zeile pro Spieler, Halbjahr und Person), Werte 1 bis 5 pro Kriterium.
-- Die Note einer Person im Halbjahr ist der Schnitt aller Einzelbewertungen.
create table if not exists bewertungen (
  "spielerId" text not null references spieler(id) on delete cascade,
  "saisonId" text not null, halbjahr text not null check (halbjahr in ('H1', 'H2')),
  "teamId" text, art text check (art in ('GE', 'DA')),
  werte jsonb not null default '{}', kommentare jsonb not null default '{}', note numeric,
  von text not null, "vonName" text, geaendert timestamptz default now(),
  primary key ("spielerId", "saisonId", halbjahr, von));

alter table spieler enable row level security;
alter table bewertungen enable row level security;

-- Spieler der eigenen Teams (für die Leseregeln, läuft mit den Rechten der Datenbank)
create or replace function team_spieler() returns setof text language sql stable security definer set search_path = public as $$
  select id from spieler where "teamId" in (select app_teams())
$$;
revoke all on function team_spieler() from public, anon;
grant execute on function team_spieler() to authenticated;

drop policy if exists leitung on spieler;
drop policy if exists trainer_lesen on spieler;
create policy leitung on spieler for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung()));
create policy trainer_lesen on spieler for select to authenticated using ("teamId" in (select app_teams()));

drop policy if exists leitung on bewertungen;
drop policy if exists trainer_lesen on bewertungen;
drop policy if exists trainer_neu on bewertungen;
drop policy if exists trainer_aendern on bewertungen;
create policy leitung on bewertungen for all to authenticated using ((select ist_leitung())) with check ((select ist_leitung()));
-- Trainer sehen auch frühere Bewertungen ihrer Spieler (Entwicklung, Team-Schnitt), schreiben aber nur ihre eigene Bewertung für ihr Team
create policy trainer_lesen on bewertungen for select to authenticated using ("spielerId" in (select team_spieler()));
create policy trainer_neu on bewertungen for insert to authenticated
  with check ("spielerId" in (select team_spieler()) and "teamId" in (select app_teams()) and lower(von) = lower((select app_email())));
create policy trainer_aendern on bewertungen for update to authenticated
  using ("spielerId" in (select team_spieler()) and "teamId" in (select app_teams()) and lower(von) = lower((select app_email())))
  with check ("spielerId" in (select team_spieler()) and "teamId" in (select app_teams()) and lower(von) = lower((select app_email())));

revoke all on spieler, bewertungen from anon;
grant select, insert, update, delete on spieler, bewertungen to authenticated;

-- Austritt merken: wer nicht mehr in Club Corner ist, wird inaktiv (für das spätere Löschen)
create or replace function spieler_inaktiv_seit() returns trigger language plpgsql set search_path = public as $$
begin
  if new.aktiv is false then new."inaktivSeit" := coalesce(new."inaktivSeit", current_date); else new."inaktivSeit" := null; end if;
  return new;
end $$;
drop trigger if exists spieler_inaktiv_trg on spieler;
create trigger spieler_inaktiv_trg before insert or update on spieler for each row execute function spieler_inaktiv_seit();

-- ===== Rollen Funktionär und Vorstand (2026-11-30) =====
-- Rollen Funktionär und Vorstand (2026-11-30). Im Supabase SQL Editor einmal ausführen.
-- Funktionär: wie Trainer (eigene Teams, eigene Einsätze und Belege), aber keine Spielerbewertung.
-- Vorstand: sieht alles wie die Sportleitung, ändert nichts. Nicht sichtbar: IBAN/AHV (personen_privat), Spielerbewertung, Benutzer, Neuanmeldungen, Protokoll.

alter table benutzer drop constraint if exists benutzer_rolle_check;
alter table benutzer add constraint benutzer_rolle_check check (rolle in ('admin', 'sportchef', 'trainer', 'funktionaer', 'vorstand', 'shop', 'geschaeftsstelle'));

create or replace function ist_vorstand() returns boolean language sql stable set search_path = public as $$ select coalesce(app_rolle() = 'vorstand', false) $$;
revoke all on function ist_vorstand() from public, anon;
grant execute on function ist_vorstand() to authenticated;

-- Vorstand: nur lesen
do $$ declare t text; begin
  foreach t in array array['ausgaben', 'belege', 'erfassung', 'gutscheine', 'material_buchungen', 'personen', 'spesen_abr', 'team_eckdaten', 'teambudget', 'zuordnungen'] loop
    execute format('drop policy if exists vorstand_lesen on %I', t);
    execute format('create policy vorstand_lesen on %I for select to authenticated using ((select ist_vorstand()))', t);
  end loop;
end $$;
drop policy if exists belege_vorstand_lesen on storage.objects;
create policy belege_vorstand_lesen on storage.objects for select to authenticated using (bucket_id = 'belege' and (select public.ist_vorstand()));

create or replace function team_besetzung() returns table ("saisonId" text, "teamId" text, "personId" text, vorname text, nachname text, rolle text, funktion text)
  language sql stable security definer set search_path = public as $$
  select z."saisonId", z."teamId", z."personId", p.vorname, p.nachname, z.rolle, f.name
  from zuordnungen z left join personen p on p.id = z."personId" left join funktionen f on f.id = z."funktionId"
  where (select ist_benutzer()) and ((select ist_leitung()) or (select ist_vorstand()) or z."teamId" in (select app_teams()))
$$;

-- Spielerbewertung: nur Rolle Trainer (plus Sportchef/Admin über die Regel «leitung»)
drop policy if exists trainer_lesen on spieler;
create policy trainer_lesen on spieler for select to authenticated using ((select app_rolle()) = 'trainer' and "teamId" in (select app_teams()));
drop policy if exists trainer_lesen on bewertungen;
drop policy if exists trainer_neu on bewertungen;
drop policy if exists trainer_aendern on bewertungen;
create policy trainer_lesen on bewertungen for select to authenticated using ((select app_rolle()) = 'trainer' and "spielerId" in (select team_spieler()));
create policy trainer_neu on bewertungen for insert to authenticated
  with check ((select app_rolle()) = 'trainer' and "spielerId" in (select team_spieler()) and "teamId" in (select app_teams()) and lower(von) = lower((select app_email())));
create policy trainer_aendern on bewertungen for update to authenticated
  using ((select app_rolle()) = 'trainer' and "spielerId" in (select team_spieler()) and "teamId" in (select app_teams()) and lower(von) = lower((select app_email())))
  with check ((select app_rolle()) = 'trainer' and "spielerId" in (select team_spieler()) and "teamId" in (select app_teams()) and lower(von) = lower((select app_email())));

-- Teamspesen: Administration und Halbjahres-Abschluss pro Abrechnung kürzen (2026-12-01). Im Supabase SQL Editor einmal ausführen.
-- Leer = volle Pauschale. Nur Sportleitung/Admin/Geschäftsstelle dürfen den Wert setzen, die App begrenzt ihn auf die Pauschale.
alter table spesen_abr add column if not exists "adminBetrag" numeric check ("adminBetrag" >= 0);
alter table spesen_abr add column if not exists "abschlussBetrag" numeric check ("abschlussBetrag" >= 0);
alter table spesen_abr add column if not exists "adminPersonId" text;
alter table spesen_abr add column if not exists "abschlussPersonId" text;

create or replace function spesen_abr_kuerzung_schutz() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' and not (select ist_leitung()) then
    if tg_op = 'INSERT' then new."adminBetrag" := null; new."abschlussBetrag" := null;
    else new."adminBetrag" := old."adminBetrag"; new."abschlussBetrag" := old."abschlussBetrag"; end if;
  end if;
  return new;
end $$;
revoke all on function spesen_abr_kuerzung_schutz() from public, anon;
drop trigger if exists spesen_abr_kuerzung on spesen_abr;
create trigger spesen_abr_kuerzung before insert or update on spesen_abr for each row execute function spesen_abr_kuerzung_schutz();
-- Nachtrag früherer Auszahlungen (z. B. Rückrunde 25/26) direkt beim Beleg.
-- Leer = App rechnet wie bisher aus den Einsätzen. Gesetzt = diese Werte gelten (Brutto, Spesenanteil, AHV-Abzug).
-- nachtrag = true: bereits bezahlt und verbucht, kommt in den Lohnausweis, aber nicht in TKB-Datei und Bexio-Buchungen.
alter table belege add column if not exists brutto numeric check (brutto is null or brutto >= 0);
alter table belege add column if not exists spesen numeric check (spesen is null or spesen >= 0);
alter table belege add column if not exists ahv numeric check (ahv is null or ahv >= 0);
alter table belege add column if not exists nachtrag boolean not null default false;
alter table belege add column if not exists notiz text;
-- Kontrolle: sollte 5 Zeilen zeigen
select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = 'belege' and column_name in ('brutto','spesen','ahv','nachtrag','notiz');

-- Defekte: Liste aller Meldungen aus «Defekt melden» mit Status (2026-12-02)
-- Die Mail-Funktion trägt jede Meldung ein (service_role). Leitung und Materialchef ändern den Status, Vorstand liest, Trainer sehen ihre eigenen Meldungen.
create table if not exists defekte (
  id text primary key,
  erstellt timestamptz not null default now(),
  von text not null,
  "vonName" text,
  "personId" text,
  material text not null,
  "teamId" text,
  ort text,
  text text,
  ziel text not null check (ziel in ('anlage', 'material')),
  foto text,
  status text not null default 'offen' check (status in ('offen', 'in_arbeit', 'erledigt', 'verworfen')),
  notiz text,
  "geaendertAm" timestamptz,
  "geaendertVon" text,
  "infoGesendet" timestamptz
);
alter table defekte enable row level security;
drop policy if exists lesen on defekte;
create policy lesen on defekte for select to authenticated using ((select ist_leitung()) or (select ist_material()) or (select ist_vorstand()) or lower(von) = lower((select app_email())));
drop policy if exists bearbeiten on defekte;
create policy bearbeiten on defekte for update to authenticated using ((select ist_leitung()) or (select ist_material())) with check ((select ist_leitung()) or (select ist_material()));
grant select, update on defekte to authenticated;
grant select, insert, update on defekte to service_role;
-- Fotos liegen im Bucket belege unter DEFEKT/<team>/dk_<id>.jpg (Leitung und Team lesen über die bestehenden Regeln)
drop policy if exists belege_defekt_lesen on storage.objects;
create policy belege_defekt_lesen on storage.objects for select to authenticated using (bucket_id = 'belege' and storage.filename(name) like 'dk\_%' and ((select public.ist_material()) or (select public.ist_vorstand())));
-- Kontrolle: sollte 1 Tabelle und 2 Regeln zeigen
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'defekte') as tabelle,
       (select count(*) from pg_policies where tablename = 'defekte') as regeln;

-- ---------- Status pro Einsatz und pro Spese (4.12.2026) ----------
-- Entschädigung: Status pro Erfassung (Zuordnung): leer = erfasst, 'bestaetigt' (Person/Trainer: stimmt), 'freigegeben' (Sportchef). Ausbezahlt steht weiterhin in belege.
alter table erfassung add column if not exists status text;
alter table erfassung add column if not exists "statusAm" text;
alter table erfassung add column if not exists "statusVon" text;
alter table erfassung drop constraint if exists erfassung_status_chk;
alter table erfassung add constraint erfassung_status_chk check (status is null or status in ('bestaetigt', 'freigegeben'));
-- Teamspesen: Prüfung pro Beleg durch den Sportchef: leer, 'ok' (geprüft) oder 'frage' (Rückfrage)
alter table ausgaben add column if not exists pruefung text;
alter table ausgaben add column if not exists "pruefNotiz" text;
alter table ausgaben drop constraint if exists ausgaben_pruefung_chk;
alter table ausgaben add constraint ausgaben_pruefung_chk check (pruefung is null or pruefung in ('ok', 'frage'));

-- Trainer dürfen bei der Erfassung nur Einheiten/Einsätze/Bemerkung und «bestätigt» setzen, nicht freigeben; freigegebene Zeilen nicht mehr ändern
create or replace function erfassung_schutz() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.jwt() ->> 'email' is not null and not ist_leitung() then
    if tg_op = 'UPDATE' and old.status = 'freigegeben' then raise exception 'Schon vom Sportchef freigegeben, bitte beim Sportchef melden'; end if;
    if tg_op = 'INSERT' then new.ok := null; new.manuell := null; new.korrektur := null;
    else new.ok := old.ok; new.manuell := old.manuell; new.korrektur := old.korrektur; end if;
    if new.status = 'freigegeben' then new.status := case when tg_op = 'UPDATE' then old.status else null end; end if;
  end if;
  return new;
end $$;

-- Nur Leitung (Sportchef, Admin) setzt die Prüfung eines Belegs
create or replace function ausgaben_pruefung_schutz() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.jwt() ->> 'email' is not null and not ist_leitung() then
    if tg_op = 'INSERT' then new.pruefung := null; new."pruefNotiz" := null;
    else new.pruefung := old.pruefung; new."pruefNotiz" := old."pruefNotiz"; end if;
  end if;
  return new;
end $$;
drop trigger if exists ausgaben_pruefung_schutz on ausgaben;
create trigger ausgaben_pruefung_schutz before insert or update on ausgaben for each row execute function ausgaben_pruefung_schutz();

-- ---------- Budget-Protokoll, Freigabe und Begründung (4.12.2026) ----------
-- Jede Änderung am Budget (Teambudget, Team-Eckdaten/Parameter, Zuordnungen = Budget Personen) wird pro Feld protokolliert: alt → neu, wer, wann.
-- Ist das Budget einer Saison freigegeben, braucht jede weitere Änderung eine Begründung (budget_anpassung). Die Zeilen sind dann als «nach Freigabe» markiert.

create table if not exists budget_freigabe ("saisonId" text primary key references saisons(id) on delete cascade, am timestamptz not null default now(), von text default (auth.jwt() ->> 'email'), "personId" text default app_person());
create table if not exists budget_anpassung (
  id bigserial primary key, "saisonId" text not null references saisons(id) on delete cascade,
  am timestamptz not null default now(), von text not null default (auth.jwt() ->> 'email'), "personId" text default app_person(),
  grund text not null check (length(trim(grund)) >= 3), offen boolean not null default true, "abgeschlossenAm" timestamptz
);
create table if not exists budget_log (
  id bigserial primary key, zeit timestamptz not null default now(), von text, "personId" text, "saisonId" text,
  tabelle text, "teamId" text, schluessel text, feld text, alt text, neu text,
  "nachFreigabe" boolean not null default false, "anpassungId" bigint references budget_anpassung(id) on delete set null
);
create index if not exists budget_log_saison on budget_log ("saisonId", id desc);

alter table budget_freigabe enable row level security;
alter table budget_anpassung enable row level security;
alter table budget_log enable row level security;
drop policy if exists lesen on budget_freigabe; drop policy if exists setzen on budget_freigabe; drop policy if exists aendern on budget_freigabe; drop policy if exists aufheben on budget_freigabe;
create policy lesen on budget_freigabe for select to authenticated using ((select ist_benutzer()));
create policy setzen on budget_freigabe for insert to authenticated with check ((select ist_leitung()));
create policy aendern on budget_freigabe for update to authenticated using ((select ist_leitung())) with check ((select ist_leitung()));
create policy aufheben on budget_freigabe for delete to authenticated using ((select ist_admin()));
drop policy if exists lesen on budget_anpassung; drop policy if exists anlegen on budget_anpassung; drop policy if exists abschliessen on budget_anpassung;
create policy lesen on budget_anpassung for select to authenticated using ((select app_rolle()) in ('admin', 'sportchef', 'vorstand', 'geschaeftsstelle'));
create policy anlegen on budget_anpassung for insert to authenticated with check ((select ist_leitung()) and lower(von) = lower(auth.jwt() ->> 'email'));
create policy abschliessen on budget_anpassung for update to authenticated using ((select ist_leitung()) and lower(von) = lower(auth.jwt() ->> 'email')) with check (lower(von) = lower(auth.jwt() ->> 'email'));
drop policy if exists lesen on budget_log;
create policy lesen on budget_log for select to authenticated using ((select app_rolle()) in ('admin', 'sportchef', 'vorstand', 'geschaeftsstelle'));
grant select, insert, update, delete on budget_freigabe to authenticated;
grant select, insert, update on budget_anpassung to authenticated;
grant usage, select on sequence budget_anpassung_id_seq to authenticated;
grant select on budget_log to authenticated;
-- budget_log wird nur vom Trigger geschrieben (security definer), nie direkt von der App

create or replace function budget_protokolliere() returns trigger language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o); sid text := r ->> 'saisonId'; wer text := auth.jwt() ->> 'email';
  pid text; fr boolean; anp bigint; schl text; felder text[]; k text;
begin
  if tg_table_name = 'team_eckdaten' and ((r ->> 'feld') like 'm:%' or (r ->> 'feld') like 'nds:%') then return null; end if;   -- «manuell übersteuert» und J+S-Ist aus dem NDS-Import sind kein Budget
  felder := case tg_table_name when 'teambudget' then array['betrag'] when 'team_eckdaten' then array['wert']
    else array(select jsonb_object_keys(r) except select unnest(array['saisonId', 'id', 'notiz'])) end;
  schl := case tg_table_name when 'teambudget' then r ->> 'positionId' when 'team_eckdaten' then r ->> 'feld' else r ->> 'id' end;
  select exists (select 1 from budget_freigabe f where f."saisonId" = sid) into fr;
  if wer is not null then
    select b."personId" into pid from benutzer b where lower(b.email) = lower(wer);
    select a.id into anp from budget_anpassung a where a."saisonId" = sid and lower(a.von) = lower(wer) and a.offen and a.am > now() - interval '12 hours' order by a.id desc limit 1;
  end if;
  foreach k in array felder loop
    if (o -> k) is distinct from (n -> k) and not (coalesce(o ->> k, '') = '' and coalesce(n ->> k, '') = '') then
      insert into budget_log (von, "personId", "saisonId", tabelle, "teamId", schluessel, feld, alt, neu, "nachFreigabe", "anpassungId")
      values (coalesce(wer, 'System'), pid, sid, tg_table_name, coalesce(n ->> 'teamId', o ->> 'teamId'), schl, k, o ->> k, n ->> k, fr, anp);
    end if;
  end loop;
  return null;
end $$;

drop trigger if exists budget_log_trg on teambudget;
create trigger budget_log_trg after insert or update or delete on teambudget for each row execute function budget_protokolliere();
drop trigger if exists budget_log_trg on team_eckdaten;
create trigger budget_log_trg after insert or update or delete on team_eckdaten for each row execute function budget_protokolliere();
drop trigger if exists budget_log_trg on zuordnungen;
create trigger budget_log_trg after insert or update or delete on zuordnungen for each row execute function budget_protokolliere();

-- Freigabe und Aufhebung erscheinen ebenfalls im Protokoll
create or replace function budget_freigabe_log() returns trigger language plpgsql security definer set search_path = public as $$
declare r budget_freigabe; wer text := coalesce(auth.jwt() ->> 'email', 'System');
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  insert into budget_log (von, "personId", "saisonId", tabelle, feld, neu, "nachFreigabe")
  values (wer, (select b."personId" from benutzer b where lower(b.email) = lower(wer)), r."saisonId", 'freigabe', case when tg_op = 'DELETE' then 'aufgehoben' else 'freigegeben' end, to_char(r.am at time zone 'Europe/Zurich', 'DD.MM.YYYY HH24:MI'), tg_op <> 'DELETE');
  return null;
end $$;
drop trigger if exists budget_freigabe_log on budget_freigabe;
create trigger budget_freigabe_log after insert or update or delete on budget_freigabe for each row execute function budget_freigabe_log();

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

-- Patronate: Spieler/innen-Patronate für die Vereins-Webseite (Holdsport-Widget liest öffentlich mit dem publishable key).
-- Öffentlich lesbar sind nur sichtbare Einträge. Schreiben: Leitung (Admin, Sportchef) oder Person im Team SPONSORING.
-- Bilder im öffentlichen Bucket «patronate», Pfad <teamId>/<datei>. Idempotent, kann mehrfach ausgeführt werden.
insert into teams (id, name, kategorie, aktiv, pos)
  select 'SPONSORING', 'Sponsoring', 'Funktionäre', true, coalesce(max(pos), 0) + 1 from teams
  on conflict (id) do nothing;
create or replace function ist_sponsoring() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce('SPONSORING' in (select app_teams()), false)
$$;
create table if not exists patronate (
  id text primary key,
  "teamId" text not null references teams(id),
  name text not null,
  nummer text,
  position text,
  patron text,
  link text,
  foto text,
  logo text,
  sichtbar boolean not null default true,
  pos int,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text
);
alter table patronate enable row level security;
drop policy if exists oeffentlich_lesen on patronate;
create policy oeffentlich_lesen on patronate for select to anon using (sichtbar);
drop policy if exists lesen on patronate;
create policy lesen on patronate for select to authenticated using (true);
drop policy if exists schreiben on patronate;
create policy schreiben on patronate for all to authenticated using ((select ist_leitung()) or (select ist_sponsoring())) with check ((select ist_leitung()) or (select ist_sponsoring()));
grant select on patronate to anon;
grant select on patronate to service_role;   -- Edge Function anmeldung (Sponsoring-Formular: freie Spieler-Patronate)
grant select, insert, update, delete on patronate to authenticated;
drop trigger if exists protokoll_trg on patronate;
create trigger protokoll_trg after insert or update or delete on patronate for each row execute function protokolliere();
-- Öffentlicher Bucket: Bilder sind über die öffentliche URL abrufbar; hochladen/ersetzen/löschen nur Leitung oder SPONSORING.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('patronate', 'patronate', true, 2097152, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
drop policy if exists patronate_hochladen on storage.objects;
create policy patronate_hochladen on storage.objects for insert to authenticated with check (bucket_id = 'patronate' and ((select public.ist_leitung()) or (select public.ist_sponsoring())));
drop policy if exists patronate_ersetzen on storage.objects;
create policy patronate_ersetzen on storage.objects for update to authenticated using (bucket_id = 'patronate' and ((select public.ist_leitung()) or (select public.ist_sponsoring())));
drop policy if exists patronate_loeschen on storage.objects;
create policy patronate_loeschen on storage.objects for delete to authenticated using (bucket_id = 'patronate' and ((select public.ist_leitung()) or (select public.ist_sponsoring())));
drop policy if exists patronate_lesen on storage.objects;
create policy patronate_lesen on storage.objects for select to authenticated using (bucket_id = 'patronate');
-- Sponsoren: Sponsoren mit Kontakt, Verträge mit Laufzeit, Rechnungsliste pro Periode (Rechnung selbst in Bexio).
-- Lesen/Schreiben: Leitung (Admin, Geschäftsstelle, Sportchef) oder Person im Team SPONSORING. Keine Kontaktdaten öffentlich.
-- Webseite: nur Name, Webseite und Logo von Sponsoren mit laufendem Vertrag über die Funktion sponsoren_web(team).
-- Logos im öffentlichen Bucket «patronate» unter sponsoren/<datei>. Idempotent.
create table if not exists sponsoren (
  id text primary key,
  firma text not null,
  "logoText" text,
  kontakt text,
  adresse text,
  plz text,
  ort text,
  email text,
  telefon text,
  webseite text,
  logo text,
  notiz text,
  "bexioNr" text,
  aktiv boolean not null default true,
  "anmeldungId" text,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text
);
create table if not exists sponsor_vertraege (
  id text primary key,
  "sponsorId" text not null references sponsoren(id) on delete cascade,
  leistung text not null,
  paket text,
  teams text[] not null default '{}',
  betrag numeric(10,2),
  rhythmus text not null default 'saison' check (rhythmus in ('jahr', 'saison', 'halbjahr', 'einmalig')),
  beginn date,
  ende date,
  "aufWebseite" boolean not null default true,
  notiz text,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text
);
create table if not exists sponsor_rechnungen (
  id text primary key,
  "vertragId" text references sponsor_vertraege(id) on delete set null,
  "sponsorId" text not null references sponsoren(id) on delete cascade,
  periode text not null,
  text text,
  betrag numeric(10,2),
  status text not null default 'offen' check (status in ('offen', 'bexio', 'bezahlt', 'storniert')),
  "bexioNr" text,
  "erstelltAm" timestamptz default now(),
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text,
  unique ("vertragId", periode)
);
create index if not exists sponsor_vertraege_sponsor on sponsor_vertraege ("sponsorId");
create index if not exists sponsor_rechnungen_sponsor on sponsor_rechnungen ("sponsorId");
do $$ declare t text; begin
  foreach t in array array['sponsoren', 'sponsor_vertraege', 'sponsor_rechnungen'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists alles on %I', t);
    execute format('create policy alles on %I for all to authenticated using ((select ist_leitung()) or (select ist_sponsoring())) with check ((select ist_leitung()) or (select ist_sponsoring()))', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('drop trigger if exists protokoll_trg on %I', t);
    execute format('create trigger protokoll_trg after insert or update or delete on %I for each row execute function protokolliere()', t);
  end loop;
end $$;
-- Öffentliche Logos für die Webseite: laufende Verträge mit «auf Webseite». Ohne Team = alle laufenden Vereinssponsoren (Vertrag ohne Team).
create or replace function sponsoren_web(team text default null)
returns table (firma text, webseite text, logo text, leistung text)
language sql stable security definer set search_path = public as $$
  select distinct on (s.id) coalesce(nullif(s."logoText", ''), s.firma), s.webseite, s.logo, v.leistung
  from sponsoren s join sponsor_vertraege v on v."sponsorId" = s.id
  where s.aktiv and v."aufWebseite"
    and (v.beginn is null or v.beginn <= current_date) and (v.ende is null or v.ende >= current_date)
    and (case when coalesce(team, '') = '' then cardinality(v.teams) = 0 else team = any(v.teams) end)
  order by s.id, v.betrag desc nulls last
$$;
revoke all on function sponsoren_web(text) from public;
grant execute on function sponsoren_web(text) to anon, authenticated;

-- Kontakte für die Webseite: Vorstand, Funktionäre, Schiedsrichter und Trainer aus den Zuordnungen der laufenden Saison.
-- Steuerung in der App (Webseite › Kontakte): sichtbar, Titel, Reihenfolge, Funktionsadresse (Mail/Telefon) pro Person und Team.
-- Private Telefonnummer/E-Mail erscheinen nur mit Einwilligung der Person (web_einwilligung), sonst Funktionsadresse oder nichts.
-- Bearbeiten: Admin, Sportchef, Vorstand, Geschäftsstelle und Personen im Team KOORD. Einwilligung: zusätzlich die Person selbst.
-- Webseite: kontakte_web(ansicht, team) für anon. Idempotent.
create or replace function ist_kontakte() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_rolle() in ('admin', 'sportchef', 'vorstand', 'geschaeftsstelle'), false) or coalesce('KOORD' in (select app_teams()), false)
$$;
create table if not exists web_kontakte (
  id text primary key,                      -- personId|teamId
  "personId" text not null references personen(id) on delete cascade,
  "teamId" text not null references teams(id) on delete cascade,
  titel text,                               -- leer = Standardtitel aus der Zuordnung
  pos int,                                  -- leer = Standardreihenfolge
  sichtbar boolean,                         -- leer = Standard (Mini-Schiris, Wäsche, Event-Helfer verborgen)
  mail text,                                -- Funktionsadresse, z. B. spielbetrieb@fcf.ch
  tel text,                                 -- Funktionstelefon
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text
);
create table if not exists web_einwilligung (
  "personId" text primary key references personen(id) on delete cascade,
  tel boolean not null default false,
  mail boolean not null default false,
  am timestamptz default now(),
  "erfasstVon" text,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text
);
create index if not exists web_kontakte_team on web_kontakte ("teamId");
do $$ declare t text; begin
  foreach t in array array['web_kontakte', 'web_einwilligung'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists lesen on %I', t);
    execute format('create policy lesen on %I for select to authenticated using ((select ist_benutzer()))', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('drop trigger if exists protokoll_trg on %I', t);
    execute format('create trigger protokoll_trg after insert or update or delete on %I for each row execute function protokolliere()', t);
  end loop;
end $$;
drop policy if exists schreiben on web_kontakte;
create policy schreiben on web_kontakte for all to authenticated using ((select ist_kontakte())) with check ((select ist_kontakte()));
drop policy if exists schreiben on web_einwilligung;
create policy schreiben on web_einwilligung for all to authenticated
  using ((select ist_kontakte()) or "personId" = (select app_person()))
  with check ((select ist_kontakte()) or "personId" = (select app_person()));

-- Laufende Saison: ab Juli die neue (2026-27), sonst die alte; Fallback = neueste vorhandene.
create or replace function kontakte_saison() returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select id from saisons where id = (case when extract(month from current_date) >= 7
      then extract(year from current_date)::int else extract(year from current_date)::int - 1 end)::text
      || '-' || lpad(((case when extract(month from current_date) >= 7
      then extract(year from current_date)::int else extract(year from current_date)::int - 1 end + 1) % 100)::text, 2, '0')),
    (select max(id) from saisons))
$$;

-- Alle Kontakt-Kandidaten mit Standardwerten und Einstellungen, ohne private Daten (für App und Webseite).
create or replace function kontakte_basis()
returns table (id text, "personId" text, "teamId" text, ansicht text, team_name text, team_pos int, sfv text,
  name text, titel_standard text, titel text, sichtbar_standard boolean, sichtbar boolean, rang int, pos int,
  mail text, tel text, hat_mail boolean, hat_tel boolean, ok_mail boolean, ok_tel boolean)
language sql stable security definer set search_path = public as $$
  with z as (
    select z."personId", z."teamId", z."funktionId" f, coalesce(trim(z.rolle), '') r, fn.name fname,
      t.name tname, t.kategorie kat, coalesce(t.pos, 99) tpos, t."ccTeamId" cc,
      trim(coalesce(p.vorname, '') || ' ' || coalesce(p.nachname, '')) pname
    from zuordnungen z join teams t on t.id = z."teamId" join personen p on p.id = z."personId"
    left join funktionen fn on fn.id = z."funktionId"
    where z."saisonId" = kontakte_saison() and z."personId" is not null and coalesce(t.aktiv, true) and coalesce(p.aktiv, true)
      and t.id <> 'VEREIN'
  ), k as (
    select z.*,
      case when z."teamId" = 'VORSTAND' then 'vorstand'
        when z.kat = 'Funktionäre' then 'funktionaere'
        when z.kat = 'Schiedsrichter' then 'schiedsrichter'
        when z.cc is not null then 'trainer' end ansicht,
      case
        when z."teamId" = 'VORSTAND' then coalesce(nullif(regexp_replace(z.r, '^Vorstand\s+', ''), ''), 'Vorstand')
        when z.kat = 'Funktionäre' and z.f = 'TH' then 'Torhütertrainer/in'
        when z.kat = 'Funktionäre' then coalesce(nullif(z.r, ''), z.fname, 'Funktionär/in')
        when z.kat = 'Schiedsrichter' then case when z.f in ('SRC', 'MINIL') and z.r <> '' then z.r
          when z.f = 'MINI' then 'Mini-Schiri' else 'Schiedsrichter/in' end
        when z.f = 'TK' then 'Teamkoordination'
        when z.f = 'TH' or z.r ~* '(^|\s)TH' or z.r ~* 'torh' then 'Torhütertrainer/in'
        when z.r ~* 'haupt' then 'Haupttrainer/in'
        when z.r ~* 'assist' then 'Assistenztrainer/in'
        when z.r ~* 'betreu' then 'Betreuer/in'
        when z.r ~* 'masseu|physio' then 'Masseur/in'
        else 'Trainer/in' end titel_std,
      case
        when z."teamId" = 'VORSTAND' then case when z.r ~* 'präsident' then 1 when z.r = '' then 9 else 5 end
        when z.kat = 'Schiedsrichter' then case when z.f in ('SRC', 'MINIL') then 1 else 5 end
        when z.kat = 'Funktionäre' then case when z.f in ('KOORD', 'SPIKO', 'EVT', 'MAT', 'MED', 'SPEZ', 'TH') and z.r <> '' then 3 else 7 end
        when z.r ~* 'haupt' then 1 when z.r ~* 'assist' then 2 when z.f = 'TK' then 6 when z.r ~* 'betreu|masseu' then 7 else 4 end rang_std,
      not (z.f in ('MINI', 'WAE')
        or z.r ~* 'helfer|eingang|kasse|zaun|papiersammlung'
        or (z.kat = 'Funktionäre' and z."teamId" <> 'VORSTAND' and z.f = 'TR' and z.r = '')) sichtbar_std
    from z
  ), d as (
    select distinct on (k."personId", k."teamId") k.* from k where k.ansicht is not null
    order by k."personId", k."teamId", k.rang_std, k.titel_std
  )
  select d."personId" || '|' || d."teamId", d."personId", d."teamId", d.ansicht, d.tname, d.tpos, d.cc,
    d.pname, d.titel_std, coalesce(nullif(w.titel, ''), d.titel_std), d.sichtbar_std, coalesce(w.sichtbar, d.sichtbar_std),
    d.rang_std, w.pos, nullif(w.mail, ''), nullif(w.tel, ''),
    coalesce(pp.email, '') <> '', coalesce(pp.telefon, '') <> '', coalesce(e.mail, false), coalesce(e.tel, false)
  from d
  left join web_kontakte w on w.id = d."personId" || '|' || d."teamId"
  left join personen_privat pp on pp.id = d."personId"
  left join web_einwilligung e on e."personId" = d."personId"
$$;
revoke all on function kontakte_basis() from public, anon;
grant execute on function kontakte_basis() to authenticated;

-- Öffentlich: sichtbare Kontakte einer Ansicht (vorstand, funktionaere, schiedsrichter, trainer) oder eines Teams.
-- Telefon/E-Mail: Funktionsadresse, sonst privat nur mit Einwilligung.
drop function if exists kontakte_web(text, text);
create or replace function kontakte_web(ansicht text default 'vorstand', team text default null)
returns table (gruppe text, kategorie text, team_id text, team_name text, team_pos int, sfv text, titel text, name text, tel text, mail text)
language sql stable security definer set search_path = public as $$
  select b.ansicht, t.kategorie, b."teamId", b.team_name, b.team_pos, b.sfv, b.titel, b.name,
    coalesce(b.tel, case when b.ok_tel then nullif(pp.telefon, '') end),
    coalesce(b.mail, case when b.ok_mail then nullif(pp.email, '') end)
  from kontakte_basis() b join teams t on t.id = b."teamId" left join personen_privat pp on pp.id = b."personId"
  where b.sichtbar
    and (case when coalesce(team, '') <> '' then b."teamId" = team else b.ansicht = kontakte_web.ansicht end)
  order by b.team_pos, b."teamId", coalesce(b.pos, b.rang * 10), b.name
$$;
revoke all on function kontakte_web(text, text) from public;
grant execute on function kontakte_web(text, text) to anon, authenticated;

-- ---------- Verzicht auf Auszahlung pro Funktion (18.12.2026), siehe verzicht.sql ----------
alter table erfassung add column if not exists verzicht text;

-- ---------- Sportchef bestätigt, Vorstand gibt frei (18.12.2026), siehe freigabe_vorstand.sql ----------
alter table erfassung add column if not exists stimmt text;

-- ---------- Funktion nicht ausgeübt (18.12.2026), siehe nicht_ausgeuebt.sql ----------
alter table erfassung add column if not exists "vzArt" text;
