-- Team-Warteliste: Jungs der Junioren G bis D melden sich mit dem kurzen Formular (?anmeldung) und stehen auf der gleichen Liste wie die Kinder aus FCF Play (ff_team).
-- Voraussetzung: schema.sql, fussball.sql, bewertungen.sql. Darf mehrfach laufen.
-- Kontaktdaten der Eltern liest nur die Sportleitung über tw_liste(). Bewertet werden die Kinder als Zeile in spieler mit teamId FFA (Name, Geburtsmonat).
create table if not exists tw_kinder (
  id text primary key default 'tw' || replace(gen_random_uuid()::text, '-', ''),
  schluessel text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),   -- im Link für die Eltern: auf der Liste bleiben oder austragen
  am timestamptz not null default now(), status text not null default 'gemeldet' check (status in ('gemeldet', 'team')),
  vorname text not null, nachname text not null, geburtsdatum date not null, eltern text not null, email text not null, handy text not null, "vorVerein" text,
  "entschiedenAm" timestamptz, von text,                                                  -- letzter Entscheid. Bei «kein Platz» bleibt das Kind auf der Liste.
  "bestaetigtAm" timestamptz not null default now(), "gefragtAm" timestamptz,             -- jährliche Frage, ob das Kind auf der Liste bleiben soll
  post text check (post in ('neu', 'team_ja', 'team_nein', 'frage')), "postAm" timestamptz, "postVersuche" int not null default 0,   -- offene E-Mail an die Eltern
  ip text);
alter table tw_kinder enable row level security;   -- keine Policy: Zugriff nur über die Funktionen unten
revoke all on tw_kinder from public, anon, authenticated, service_role;
grant select on tw_kinder to service_role;   -- nur für die verschlüsselte Vollsicherung, siehe sicherung.sql

-- Jahrgänge der Junioren G bis D in der laufenden Saison (Beginn im Juli): der älteste ist 13 Jahre vor dem Saisonstart geboren
create or replace function tw_ab_jahrgang() returns int language sql stable security definer set search_path = public as $$
  select (extract(year from ff_heute()) - case when extract(month from ff_heute()) < 7 then 1 else 0 end)::int - 13
$$;
-- Neue Meldung aus dem Formular, nur für die Edge Function anmeldung. Kommt die gleiche Meldung nochmals, bleibt es bei einer Zeile.
create or replace function tw_aufnehmen(d jsonb, vonip text) returns text language plpgsql security definer set search_path = public as $$
declare k tw_kinder; g date; vn text := left(trim(coalesce(d ->> 'vorname', '')), 60); nn text := left(trim(coalesce(d ->> 'nachname', '')), 60); m text := lower(left(trim(coalesce(d ->> 'email', '')), 120));
begin
  begin g := (d ->> 'geburtsdatum')::date; exception when others then raise exception 'Bitte den Geburtstag prüfen'; end;
  if vn = '' or nn = '' or m = '' or trim(coalesce(d ->> 'eltern', '')) = '' or trim(coalesce(d ->> 'handy', '')) = '' then raise exception 'Bitte alle Pflichtfelder ausfüllen'; end if;
  if g is null or extract(year from g) < tw_ab_jahrgang() or g > ff_heute() - interval '3 years' then raise exception 'Die Warteliste ist für Junioren G bis D (Jahrgang % und jünger)', tw_ab_jahrgang(); end if;
  perform pg_advisory_xact_lock(hashtext('tw_aufnehmen'));
  if (select count(*) from tw_kinder where am > now() - interval '1 hour' and ip = vonip) >= 5 or (select count(*) from tw_kinder where am > now() - interval '1 hour') >= 60 then
    raise exception 'Zu viele Anmeldungen in kurzer Zeit. Bitte später nochmals versuchen.' using errcode = '54000'; end if;
  select * into k from tw_kinder where status = 'gemeldet' and lower(vorname) = lower(vn) and lower(nachname) = lower(nn) and geburtsdatum = g and email = m limit 1;
  if k.id is not null then return null; end if;
  insert into tw_kinder (vorname, nachname, geburtsdatum, eltern, email, handy, "vorVerein", ip, post)
    values (vn, nn, g, left(trim(d ->> 'eltern'), 120), m, left(trim(d ->> 'handy'), 30), nullif(left(trim(d ->> 'vorVerein'), 120), ''), vonip, 'neu') returning * into k;
  insert into spieler (id, vorname, nachname, geb, "teamId", aktiv) values (k.id, k.vorname, k.nachname, to_char(g, 'YYYY-MM'), 'FFA', true);
  return k.id;
end $$;
-- Kind weg: die Zeile in der Spielerbewertung geht mit, samt Bewertungen
create or replace function tw_kind_weg() returns trigger language plpgsql security definer set search_path = public as $$ begin delete from spieler where id = old.id; return null; end $$;
create or replace trigger tw_kind_weg_trg after delete on tw_kinder for each row execute function tw_kind_weg();

-- Gemeinsame Liste für die Sportleitung: Formular und FCF Play
create or replace function tw_liste() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not ist_leitung() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return coalesce((select json_agg(x order by x.jahrgang desc, x.am) from (
    select t.id, t.id "spielerId", 'formular' quelle, t.status, t.vorname, t.nachname, t.geburtsdatum, extract(year from t.geburtsdatum)::int jahrgang, t.am, t.eltern, t.email, t.handy, t."vorVerein", t."entschiedenAm", t."gefragtAm",
        exists (select 1 from spieler s where s."teamId" <> 'FFA' and lower(trim(s.vorname)) = lower(t.vorname) and lower(trim(s.nachname)) = lower(t.nachname) and left(s.geb, 4) = extract(year from t.geburtsdatum)::text) "warImTeam"
      from tw_kinder t
    union all
    select x.id, n.id, 'play', x.status, n.vorname, n.nachname, null::date, n.jahrgang, x.am, f.name, f.email, f.handy, null, x."entschiedenAm", null, ff_vorrang(n.id)
      from ff_team x join ff_kinder n on n.id = x."kindId" join ff_familien f on f.id = n."familieId" where x.status = 'gemeldet' or x.status = 'team' and x."entschiedenAm" > now() - interval '90 days') x), '[]'::json);
end $$;
-- Entscheid nach der Evaluation. Ins Team: E-Mail mit dem Link zum ganzen Formular. Kein Platz: Das Kind bleibt auf der Liste und ist bei der nächsten Evaluation wieder dabei.
create or replace function tw_entscheid(tid text, team boolean) returns void language plpgsql security definer set search_path = public as $$
declare k tw_kinder;
begin
  perform ff_schreibt('leitung'); if not ist_leitung() then raise exception 'Keine Berechtigung: Das entscheidet die Sportleitung'; end if;
  select * into k from tw_kinder where id = tid for update; if k.id is null then raise exception 'Kind nicht gefunden'; end if;
  if k.status <> 'gemeldet' then raise exception 'Dieses Kind hat schon einen Platz'; end if;
  if not team and k."entschiedenAm" > now() - interval '60 days' then raise exception 'Die Eltern haben diesen Bescheid am % schon bekommen', to_char(k."entschiedenAm" at time zone 'Europe/Zurich', 'DD.MM.YYYY'); end if;
  update tw_kinder set status = case when team then 'team' else 'gemeldet' end, "entschiedenAm" = now(), von = lower(app_email()), post = case when team then 'team_ja' else 'team_nein' end, "postAm" = null, "postVersuche" = 0 where id = tid;
  if team then update spieler set aktiv = false, geaendert = now() where id = tid; end if;
end $$;
create or replace function tw_weg(tid text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform ff_schreibt('leitung'); if not ist_leitung() then raise exception 'Keine Berechtigung'; end if;
  delete from tw_kinder where id = tid; if not found then raise exception 'Kind nicht gefunden'; end if;
end $$;

-- Für die Eltern über den Link in der E-Mail, nur über die Edge Function: ansehen, bleiben, austragen
create or replace function tw_link(s text, was text) returns json language plpgsql security definer set search_path = public as $$
declare k tw_kinder;
begin
  select * into k from tw_kinder where schluessel = s and length(s) = 64 and status = 'gemeldet' for update;
  if k.id is null then return json_build_object('da', false); end if;
  if was = 'bleiben' then update tw_kinder set "bestaetigtAm" = now(), "gefragtAm" = null, post = case when post = 'frage' then null else post end where id = k.id;
  elsif was = 'weg' then delete from tw_kinder where id = k.id; end if;
  return json_build_object('da', true, 'vorname', k.vorname, 'seit', k.am);
end $$;
-- Offene E-Mails reservieren, höchstens 3 Versuche
create or replace function tw_post_holen() returns json language sql security definer set search_path = public as $$
  with r as (update tw_kinder set "postVersuche" = "postVersuche" + 1, "postAm" = now() where id in (select id from tw_kinder where post is not null and "postVersuche" < 3 and ("postAm" is null or "postAm" < now() - interval '9 minutes') order by am limit 30 for update skip locked) returning *)
  select coalesce(json_agg(json_build_object('id', id, 'art', post, 'vorname', vorname, 'nachname', nachname, 'jahrgang', extract(year from geburtsdatum)::int, 'eltern', eltern, 'email', email, 'schluessel', schluessel, 'neuanmeldung', (select neuanmeldung from ff_einstellung where id = 1))), '[]'::json) from r
$$;
create or replace function tw_post_ok(tid text, was text) returns void language sql security definer set search_path = public as $$
  update tw_kinder set "gefragtAm" = case when was = 'frage' then now() else "gefragtAm" end, post = null, "postAm" = null, "postVersuche" = 0 where id = tid and post = was
$$;

-- Datenschutz, täglich: nach einem Jahr fragen, 30 Tage nach der Frage ohne Antwort löschen. Wer einen Platz hat, wird 90 Tage nach dem Entscheid gelöscht (die Anmeldung steht dann in den Neuanmeldungen).
create or replace function tw_aufraeumen() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update tw_kinder set ip = null where ip is not null and am < now() - interval '1 day';
  delete from tw_kinder where status = 'team' and "entschiedenAm" < now() - interval '90 days' or status = 'gemeldet' and "gefragtAm" < now() - interval '30 days';
  get diagnostics n = row_count;
  update tw_kinder set post = 'frage', "postAm" = null, "postVersuche" = 0 where status = 'gemeldet' and "gefragtAm" is null and "bestaetigtAm" < now() - interval '12 months' and (post is null or "postAm" < now() - interval '7 days');
  return n;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('teamwarteliste-aufraeumen', '5 2 * * *', 'select public.tw_aufraeumen()'); end if;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'tw\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function tw_liste(), tw_entscheid(text, boolean), tw_weg(text) to authenticated;
grant execute on function tw_ab_jahrgang(), tw_aufnehmen(jsonb, text), tw_link(text, text), tw_post_holen(), tw_post_ok(text, text) to service_role;
notify pgrst, 'reload schema';
-- Kontrolle: sollte 1 Tabelle und 10 Funktionen zeigen
select (select count(*) from pg_tables where tablename = 'tw_kinder') as "Tabellen", (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'tw\_%') as "Funktionen";
