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
