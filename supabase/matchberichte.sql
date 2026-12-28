-- News und Matchberichte (27.12.2026): Die Rolle «Medien & Matchberichte» schreibt in FCF Staff, der Bericht steht danach auf der Webseite. Idempotent.
-- Zwei Arten in einer Tabelle: Matchbericht ("teamId" gesetzt) und normale News (news = true, ohne Spiel, "teamId" leer, erscheint auf der Startseite und/oder bei den Teams in "teams").
-- Jede News hat ein Enddatum (bis, Standard Ende der Saison). Höchstens drei sind auf der Startseite angepinnt ("pinBis", "pinPos"), das macht nur Admin oder Geschäftsstelle (mb_pin). Abgelaufene Pins gelten von selbst nicht mehr.
-- Rolle «medien»: sieht nur die Berichte der eigenen Teams. app_rolle() liefert für sie nichts, darum bleiben alle übrigen Tabellen und Funktionen zu. Nur die Funktionen hier lesen "medienTeams" direkt.
-- Wer schon eine andere Rolle hat (z. B. Trainerin), kann mit "medienTeams" zusätzlich Berichte schreiben. {*} heisst ganzer Verein: alle Teams und News ohne Team.
-- Öffentlich ist nur, was veröffentlicht und noch nicht abgelaufen ist, über matchberichte_web und matchbericht_web. Keine Tabelle ist direkt lesbar.
-- Bilder tragen Tags: q = 'handy' (vorläufig, vom Handy des Teams) oder 'foto' (Fotograf), h = Hauptbild, p = für die Presse, x und y = Bildfokus in Prozent. Sobald ein Bild vom Fotografen da ist, ersetzt es auf der Webseite alle vom Handy.
-- Dieses Repo ist öffentlich: hier keine Personendaten eintragen.
alter table benutzer add column if not exists name text;
alter table benutzer add column if not exists "medienTeams" text[] not null default '{}';
alter table benutzer drop constraint if exists benutzer_rolle_check;
alter table benutzer add constraint benutzer_rolle_check check (rolle in ('admin', 'sportchef', 'trainer', 'funktionaer', 'vorstand', 'shop', 'geschaeftsstelle', 'medien'));
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'benutzer_medien_check') then
    alter table benutzer add constraint benutzer_medien_check check (rolle <> 'medien' or "personId" is null); end if;
end $$;
create or replace function app_rolle() returns text language sql stable security definer set search_path = public as $$
  select case when rolle = 'geschaeftsstelle' then 'admin' else rolle end from benutzer where lower(email) = (select lower(app_email())) and aktiv and rolle <> 'medien'
$$;

create or replace function mb_heute() returns date language sql stable set search_path = public as $$ select (now() at time zone 'Europe/Zurich')::date $$;
create or replace function mb_saison_ab() returns date language sql stable set search_path = public as $$
  select make_date(extract(year from h)::int - case when extract(month from h) < 7 then 1 else 0 end, 7, 1) from (select (now() at time zone 'Europe/Zurich')::date h) x
$$;
create or replace function mb_saison_bis() returns date language sql stable set search_path = public as $$ select (mb_saison_ab() + interval '1 year' - interval '1 day')::date $$;

create table if not exists matchberichte (
  id text primary key check (id ~ '^[a-z0-9]{8,20}$'), "teamId" text not null references teams(id) on delete cascade,
  datum date not null, zeit text not null default '', gegner text not null, heim boolean not null default true, art text not null default '',
  "torWir" int check ("torWir" between 0 and 99), "torGegner" int check ("torGegner" between 0 and 99),
  titel text not null default '', kurz text not null default '', text text not null default '', bilder jsonb not null default '[]', fotograf text not null default '',
  status text not null default 'entwurf' check (status in ('entwurf', 'oeffentlich', 'zurueck')),
  "einverstandenAm" timestamptz, "einverstandenVon" text, "veroeffentlichtAm" timestamptz, "veroeffentlichtVon" text, "geaendertVon" text, geaendert timestamptz not null default clock_timestamp());
-- Kennung des Videos auf YouTube (11 Zeichen), leer = kein Video
alter table matchberichte add column if not exists video text not null default '' check (video = '' or video ~ '^[A-Za-z0-9_-]{11}$');
-- Normale News, Enddatum, Anpinnen. Bestehende Berichte laufen mit ihrer Saison ab
alter table matchberichte alter column "teamId" drop not null;
alter table matchberichte add column if not exists news boolean not null default false;
alter table matchberichte add column if not exists teams text[] not null default '{}';
alter table matchberichte add column if not exists startseite boolean not null default true;
alter table matchberichte add column if not exists "pinBis" date;
alter table matchberichte add column if not exists "pinPos" int not null default 0;
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'matchberichte' and column_name = 'bis') then
    alter table matchberichte add column bis date not null default mb_saison_bis();
    update matchberichte set bis = make_date(extract(year from datum)::int + case when extract(month from datum) < 7 then 0 else 1 end, 6, 30); end if;
  if not exists (select 1 from pg_constraint where conname = 'matchberichte_art_check') then
    alter table matchberichte add constraint matchberichte_art_check check (news = ("teamId" is null)); end if;
end $$;
create index if not exists matchberichte_team on matchberichte ("teamId", datum desc);
-- Spielplan des Teams. football.ch liefert nur kommende Spiele, darum merkt sich die App sie hier beim Öffnen
create table if not exists mb_spiele (
  "teamId" text not null references teams(id) on delete cascade, datum date not null, gegner text not null, zeit text not null default '', heim boolean not null default true, art text not null default '', primary key ("teamId", datum, gegner));
do $$ declare t text; begin
  foreach t in array array['matchberichte', 'mb_spiele'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on %I to service_role', t); end loop;
end $$;

-- ---------- Rechte ----------
create or replace function mb_teams() returns setof text language sql stable security definer set search_path = public as $$
  select unnest("medienTeams") from benutzer where lower(email) = (select lower(app_email())) and aktiv
$$;
-- Ein Team ist dabei, sobald jemand dafür schreiben darf
create or replace function mb_an(tid text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from benutzer where aktiv and tid = any("medienTeams"))
$$;
create or replace function mb_darf(tid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(tid in (select mb_teams()) or tid is not null and '*' in (select mb_teams()) or app_rolle() in ('admin', 'sportchef', 'vorstand') or (app_rolle() = 'trainer' and tid in (select app_teams()) and mb_an(tid)), false)
$$;
-- Leitung: schreibt News für den ganzen Verein und alle Teams. Alle anderen nur für die eigenen Teams
create or replace function mb_leitung() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_rolle() in ('admin', 'sportchef', 'vorstand'), false)
$$;
-- Schreibt für den ganzen Verein, durch die Rolle oder mit {*} in "medienTeams"
create or replace function mb_verein() returns boolean language sql stable security definer set search_path = public as $$
  select mb_leitung() or '*' in (select mb_teams())
$$;
create or replace function mb_recht(m matchberichte) returns boolean language sql stable security definer set search_path = public as $$
  select case when not m.news then mb_darf(m."teamId") else mb_verein() or (cardinality(m.teams) > 0 and not exists (select 1 from unnest(m.teams) t where not mb_darf(t))) end
$$;
create or replace function mb_echt() returns void language plpgsql stable security definer set search_path = public as $$
begin
  if lower(app_email()) is distinct from lower(auth.jwt() ->> 'email') then raise exception 'In der Vorschau wird nichts gespeichert' using errcode = '42501'; end if;
end $$;
create or replace function mb_schreibt(tid text) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not mb_darf(tid) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  perform mb_echt();
end $$;
create or replace function mb_schreibt_an(m matchberichte) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not mb_recht(m) then
    if m.news and cardinality(m.teams) = 0 and exists (select 1 from mb_teams()) then raise exception 'Bitte mindestens eines deiner Teams wählen'; end if;
    raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  perform mb_echt();
end $$;
create or replace function mb_ich() returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(b.name), ''), nullif(trim(p.vorname), ''), split_part(b.email, '@', 1)) from benutzer b left join personen p on p.id = b."personId" where lower(b.email) = (select lower(app_email())) and b.aktiv
$$;
-- Für den Start der App. nur = Rolle «medien», die App zeigt dann nichts anderes
create or replace function mb_start() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nur', coalesce((select rolle = 'medien' from benutzer where lower(email) = (select lower(app_email())) and aktiv), false), 'name', mb_ich(), 'leitung', mb_leitung(), 'verein', mb_verein(),
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.pos), '[]') from teams t where mb_darf(t.id) and (mb_an(t.id) or exists (select 1 from matchberichte m where m."teamId" = t.id))))
$$;

-- ---------- Sponsor ----------
-- Vertrag mit Leistung «Matchbericht …», «Logo auf der Webseite», dem Team und Laufzeit am Spieltag
create or replace function mb_sponsoren(tid text, tag date) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('firma', x.firma, 'webseite', x.webseite, 'logo', x.logo) order by x.firma), '[]') from (
    select distinct on (s.id) coalesce(nullif(s."logoText", ''), s.firma) firma, s.webseite, s.logo from sponsoren s join sponsor_vertraege v on v."sponsorId" = s.id
    where s.aktiv and v."aufWebseite" and v.leistung ilike 'matchbericht%' and tid = any(v.teams) and (v.beginn is null or v.beginn <= tag) and (v.ende is null or v.ende >= tag) order by s.id limit 2) x
$$;
-- Wer nur den Matchbericht unterstützt, ist kein Teamsponsor: Die Zeile unter dem nächsten Spiel und der Sponsoren-Block lassen diese Verträge weg
create or replace function sponsoren_web(team text default null) returns table (firma text, webseite text, logo text, leistung text) language sql stable security definer set search_path = public as $$
  select distinct on (s.id) coalesce(nullif(s."logoText", ''), s.firma), s.webseite, s.logo, v.leistung
  from sponsoren s join sponsor_vertraege v on v."sponsorId" = s.id
  where s.aktiv and v."aufWebseite" and v.leistung not ilike 'matchbericht%'
    and (v.beginn is null or v.beginn <= current_date) and (v.ende is null or v.ende >= current_date)
    and (case when coalesce(team, '') = '' then cardinality(v.teams) = 0 else team = any(v.teams) end)
  order by s.id, v.betrag desc nulls last
$$;

-- ---------- App ----------
create or replace function mb_liste(tid text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare heute date := (now() at time zone 'Europe/Zurich')::date;
begin
  if not mb_darf(tid) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return jsonb_build_object('saisonAb', mb_saison_ab(), 'mitVideo', true, 'mitFokus', true, 'sponsoren', mb_sponsoren(tid, heute),
    'berichte', (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object('sponsoren', mb_sponsoren(tid, m.datum)) order by m.datum desc, m.geaendert desc), '[]') from (select * from matchberichte where "teamId" = tid order by datum desc limit 80) m),
    'spiele', (select coalesce(jsonb_agg(jsonb_build_object('datum', y.datum, 'zeit', y.zeit, 'gegner', y.gegner, 'heim', y.heim, 'art', y.art) order by y.datum desc), '[]') from (
      select distinct on (x.datum) x.* from (
        select datum, zeit, gegner, heim, art, 1 r from mb_spiele where "teamId" = tid
        union all select datum, left(anstoss::text, 5), gegner, true, case when notiz ilike 'testspiel%' then 'test' else '' end, 2 from pp_heimspiele where "teamId" = tid and coalesce(gegner, '') <> '') x
      where x.datum between heute - 28 and heute + 21 and not exists (select 1 from matchberichte m where m."teamId" = tid and m.datum = x.datum) order by x.datum, x.r) y));
end $$;
-- Kommende Spiele merken. Verschobene Spiele fallen dabei weg, gespielte bleiben
create or replace function mb_plan(tid text, l jsonb) returns void language plpgsql security definer set search_path = public as $$
declare heute date := (now() at time zone 'Europe/Zurich')::date;
begin
  perform mb_schreibt(tid);
  if jsonb_typeof(l) is distinct from 'array' or jsonb_array_length(l) not between 1 and 80 then return; end if;
  delete from mb_spiele where "teamId" = tid and (datum > heute or datum < heute - 400);
  insert into mb_spiele ("teamId", datum, gegner, zeit, heim, art)
    select distinct on (d, g) tid, d, g, z, h, a from (select (x ->> 'datum')::date d, left(trim(x ->> 'gegner'), 60) g, case when x ->> 'zeit' ~ '^\d\d:\d\d$' then x ->> 'zeit' else '' end z, coalesce((x ->> 'heim')::boolean, true) h, case when x ->> 'art' in ('test', 'cup') then x ->> 'art' else '' end a from jsonb_array_elements(l) x) q
    where d between heute and heute + 400 and g <> '' on conflict ("teamId", datum, gegner) do update set zeit = excluded.zeit, heim = excluded.heim, art = excluded.art;
end $$;
create or replace function mb_fehlt(m matchberichte) returns text language sql stable set search_path = public as $$
  select case when not m.news and (m."torWir" is null or m."torGegner" is null) then 'Das Resultat fehlt' when m.titel = '' then 'Der Titel fehlt' when m.kurz = '' then 'Der Kurztext fehlt' when m.datum > mb_heute() then case when m.news then 'Das Datum der News liegt in der Zukunft' else 'Das Spiel ist noch nicht gespielt' end
    when m.news and not m.startseite and cardinality(m.teams) = 0 then 'Bitte wählen, wo die News erscheinen soll' when m.bis < mb_heute() then 'Das Datum «Sichtbar bis» liegt in der Vergangenheit' end
$$;
-- Namen der Bilder für die Webseite, Hauptbild zuerst. Bilder vom Fotografen ersetzen jene vom Handy
create or replace function mb_bilder(b jsonb) returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(x -> 'n' order by coalesce((x ->> 'h')::boolean, false) desc, o), '[]') from jsonb_array_elements(b) with ordinality y(x, o) where x ->> 'q' = 'foto' or not b @> '[{"q": "foto"}]'
$$;
-- Bildfokus je Bild: {Name: [x, y]}
create or replace function mb_fokus(b jsonb) returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(x ->> 'n', jsonb_build_array(x -> 'x', x -> 'y')), '{}') from jsonb_array_elements(b) x where x ? 'x'
$$;
-- Speichern. basis = Stand, auf dem die Änderung beruht: Hat inzwischen jemand anders gespeichert, kommt dessen Stand zurück statt ihn zu überschreiben
create or replace function mb_speichern(d jsonb, basis timestamptz default null, einverstanden boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare alt matchberichte; neu matchberichte; r matchberichte; b jsonb := coalesce(d -> 'bilder', '[]'); da boolean;
begin
  select * into alt from matchberichte where id = d ->> 'id' for update; da := found;
  if da then perform mb_schreibt_an(alt); end if;
  neu.news := coalesce(alt.news, (d ->> 'news')::boolean, false); neu."teamId" := case when not neu.news then d ->> 'teamId' end;
  neu.teams := case when neu.news then coalesce((select array_agg(t.id order by t.pos) from teams t where coalesce(d -> 'teams', '[]') ? t.id), '{}') else '{}' end;
  neu.startseite := not neu.news or coalesce((d ->> 'startseite')::boolean, alt.startseite, true);
  neu.bis := coalesce(nullif(d ->> 'bis', '')::date, alt.bis, mb_saison_bis());
  perform mb_schreibt_an(neu);
  if da and alt."teamId" is distinct from neu."teamId" then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if neu.bis > mb_heute() + 800 then raise exception 'Das Datum «Sichtbar bis» liegt zu weit in der Zukunft'; end if;
  if da and basis is distinct from alt.geaendert then return jsonb_build_object('konflikt', true, 'zeile', to_jsonb(alt)); end if;
  if not da and basis is not null then raise exception 'Der Bericht wurde gelöscht'; end if;
  if jsonb_typeof(b) <> 'array' or jsonb_array_length(b) > 30 then raise exception 'Höchstens 30 Bilder'; end if;
  if exists (select 1 from jsonb_array_elements(b) x where coalesce(x ->> 'n', '') !~ '^[a-z0-9]{8,24}$' or coalesce(x ->> 'q', '') not in ('handy', 'foto')) then raise exception 'Unbekanntes Bild'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('n', x ->> 'n', 'q', x ->> 'q', 'h', coalesce((x ->> 'h')::boolean, false), 'p', coalesce((x ->> 'p')::boolean, false))
    || case when jsonb_typeof(x -> 'x') = 'number' and jsonb_typeof(x -> 'y') = 'number' then jsonb_build_object('x', least(greatest(round((x ->> 'x')::numeric), 0), 100), 'y', least(greatest(round((x ->> 'y')::numeric), 0), 100)) else '{}' end order by o), '[]') into b from jsonb_array_elements(b) with ordinality y(x, o);
  if length(d ->> 'text') > 12000 then raise exception 'Der Bericht ist zu lang'; end if;
  insert into matchberichte as m (id, "teamId", datum, zeit, gegner, heim, art, "torWir", "torGegner", titel, kurz, text, bilder, fotograf, video, news, teams, startseite, bis, "geaendertVon")
    values (d ->> 'id', neu."teamId", (d ->> 'datum')::date, left(coalesce(d ->> 'zeit', ''), 5), case when neu.news then '' else left(trim(d ->> 'gegner'), 60) end, coalesce((d ->> 'heim')::boolean, true), case when d ->> 'art' in ('test', 'cup') then d ->> 'art' else '' end,
      case when not neu.news then nullif(d ->> 'torWir', '')::int end, case when not neu.news then nullif(d ->> 'torGegner', '')::int end, left(trim(coalesce(d ->> 'titel', '')), 100), left(trim(coalesce(d ->> 'kurz', '')), 300), trim(coalesce(d ->> 'text', '')), b, left(trim(coalesce(d ->> 'fotograf', '')), 80), coalesce(d ->> 'video', ''), neu.news, neu.teams, neu.startseite, neu.bis, mb_ich())
    on conflict (id) do update set datum = excluded.datum, zeit = excluded.zeit, gegner = excluded.gegner, heim = excluded.heim, art = excluded.art, "torWir" = excluded."torWir", "torGegner" = excluded."torGegner", titel = excluded.titel, kurz = excluded.kurz, text = excluded.text,
      bilder = excluded.bilder, fotograf = excluded.fotograf, video = excluded.video, teams = excluded.teams, startseite = excluded.startseite, bis = excluded.bis,
      "pinBis" = case when excluded.startseite and m."pinBis" is not null then least(m."pinBis", excluded.bis) end, "geaendertVon" = excluded."geaendertVon", geaendert = clock_timestamp()
    returning * into r;
  if not r.news and r.gegner = '' then raise exception 'Der Gegner fehlt'; end if;
  if r.status = 'oeffentlich' then
    if mb_fehlt(r) is not null then raise exception '%', mb_fehlt(r); end if;
    if exists (select 1 from jsonb_array_elements(r.bilder) x where not alt.bilder @> jsonb_build_array(jsonb_build_object('n', x -> 'n'))) then
      if not coalesce(einverstanden, false) then raise exception 'Bitte bestätigen, dass alle auf den Bildern einverstanden sind'; end if;
      update matchberichte set "einverstandenAm" = now(), "einverstandenVon" = lower(app_email()) where id = r.id returning * into r; end if;
  end if;
  return jsonb_build_object('zeile', to_jsonb(r));
end $$;
create or replace function mb_status(bid text, neu text, einverstanden boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare r matchberichte;
begin
  select * into r from matchberichte where id = bid for update; if not found then raise exception 'Bericht nicht gefunden'; end if;
  perform mb_schreibt_an(r);
  if neu = 'oeffentlich' then
    if mb_fehlt(r) is not null then raise exception '%', mb_fehlt(r); end if;
    if jsonb_array_length(r.bilder) > 0 and not coalesce(einverstanden, false) then raise exception 'Bitte bestätigen, dass alle auf den Bildern einverstanden sind'; end if;
    update matchberichte set status = neu, "veroeffentlichtAm" = coalesce("veroeffentlichtAm", now()), "veroeffentlichtVon" = lower(app_email()), geaendert = clock_timestamp(),
      "einverstandenAm" = case when jsonb_array_length(bilder) > 0 then now() end, "einverstandenVon" = case when jsonb_array_length(bilder) > 0 then lower(app_email()) end where id = bid returning * into r;
  elsif neu = 'zurueck' and r.status = 'oeffentlich' then update matchberichte set status = neu, "pinBis" = null, "geaendertVon" = mb_ich(), geaendert = clock_timestamp() where id = bid returning * into r;
  else raise exception 'Unbekannter Status'; end if;
  return jsonb_build_object('zeile', to_jsonb(r));
end $$;
create or replace function mb_loeschen(bid text) returns void language plpgsql security definer set search_path = public as $$
declare r matchberichte;
begin
  select * into r from matchberichte where id = bid for update; if not found then return; end if;
  perform mb_schreibt_an(r);
  if r.status = 'oeffentlich' then raise exception 'Bitte den Bericht zuerst zurückziehen'; end if;
  delete from matchberichte where id = bid;
end $$;

-- ---------- Anpinnen auf der Startseite, höchstens drei ----------
create or replace function mb_sichtbar(m matchberichte) returns boolean language sql stable set search_path = public as $$
  select m.status = 'oeffentlich' and m.bis >= (now() at time zone 'Europe/Zurich')::date
$$;
create or replace function mb_gepinnt(m matchberichte) returns boolean language sql stable set search_path = public as $$
  select mb_sichtbar(m) and m.startseite and coalesce(m."pinBis" >= (now() at time zone 'Europe/Zurich')::date, false)
$$;
-- tag leer = Pin wegnehmen. statt = Kennung der News, die ihren Platz abgibt, wenn schon drei angepinnt sind
create or replace function mb_pin(bid text, tag date default null, statt text default null) returns void language plpgsql security definer set search_path = public as $$
declare r matchberichte; pos int;
begin
  if app_rolle() is distinct from 'admin' then raise exception 'Anpinnen können nur Admin und Geschäftsstelle' using errcode = '42501'; end if;
  perform mb_echt(); perform pg_advisory_xact_lock(hashtext('mb_pin'));
  select * into r from matchberichte where id = bid for update; if not found then raise exception 'News nicht gefunden'; end if;
  if tag is null then update matchberichte set "pinBis" = null where id = bid; return; end if;
  if not mb_sichtbar(r) or not r.startseite then raise exception 'Nur News, die auf der Startseite stehen, können angepinnt werden'; end if;
  if tag < mb_heute() then raise exception 'Das Datum «Angepinnt bis» liegt in der Vergangenheit'; end if;
  pos := case when mb_gepinnt(r) then r."pinPos" end;
  if pos is null and statt is not null then
    select "pinPos" into pos from matchberichte m where id = statt and mb_gepinnt(m); update matchberichte set "pinBis" = null where id = statt; end if;
  if (select count(*) from matchberichte m where mb_gepinnt(m) and id <> bid) >= 3 then raise exception 'Es sind schon drei News angepinnt'; end if;
  update matchberichte set "pinBis" = least(tag, bis), "pinPos" = coalesce(pos, (select coalesce(max(m."pinPos"), 0) + 1 from matchberichte m where mb_gepinnt(m))) where id = bid;
end $$;
create or replace function mb_pin_ordnung(ids text[]) returns void language plpgsql security definer set search_path = public as $$
begin
  if app_rolle() is distinct from 'admin' then raise exception 'Anpinnen können nur Admin und Geschäftsstelle' using errcode = '42501'; end if;
  perform mb_echt(); perform pg_advisory_xact_lock(hashtext('mb_pin'));
  update matchberichte m set "pinPos" = array_position(ids, m.id) where m.id = any(ids) and mb_gepinnt(m);
end $$;

-- ---------- Bilder ----------
-- matchberichte/<Team oder «verein» bei normalen News>/<Bericht>/<Bild>.jpg (2000 px, reicht auch für die Zeitung) und <Bild>-k.jpg (640 px). Der Name ist zufällig. Öffentlich abrufbar, sobald man die Adresse kennt: Wer ein Bild ganz weghaben will, löscht es im Bericht
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('matchberichte', 'matchberichte', true, 3145728, array['image/jpeg']) on conflict (id) do nothing;
create or replace function mb_datei_ok(pfad text, schreiben boolean) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from matchberichte m where m.id = split_part(pfad, '/', 2) and coalesce(m."teamId", 'verein') = split_part(pfad, '/', 1) and mb_recht(m)) and pfad ~ '^[^/]+/[a-z0-9]+/[a-z0-9]{8,24}(-k)?\.jpg$'
    and (not schreiben or lower(app_email()) is not distinct from lower(auth.jwt() ->> 'email'))
$$;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'matchberichte_lesen') then
    create policy matchberichte_lesen on storage.objects for select to authenticated using (bucket_id = 'matchberichte' and public.mb_datei_ok(name, false)); end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'matchberichte_hochladen') then
    create policy matchberichte_hochladen on storage.objects for insert to authenticated with check (bucket_id = 'matchberichte' and public.mb_datei_ok(name, true)); end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'matchberichte_loeschen') then
    create policy matchberichte_loeschen on storage.objects for delete to authenticated using (bucket_id = 'matchberichte' and public.mb_datei_ok(name, true)); end if;
end $$;

-- ---------- Webseite, ohne Konto ----------
create or replace function mb_karte(m matchberichte) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'team', coalesce(m."teamId", 'verein'), 'news', m.news, 'teams', case when m.news then to_jsonb(m.teams) else jsonb_build_array(m."teamId") end,
    'teamName', case when not m.news then (select name from teams where id = m."teamId") when cardinality(m.teams) between 1 and 2 then (select string_agg(name, ' und ' order by pos) from teams where id = any(m.teams)) else 'Verein' end, 'datum', m.datum, 'gegner', m.gegner, 'heim', m.heim, 'art', m.art, 'wir', m."torWir", 'sie', m."torGegner",
    'titel', m.titel, 'kurz', m.kurz, 'bild', mb_bilder(m.bilder) ->> 0, 'bilder', jsonb_array_length(mb_bilder(m.bilder)), 'video', m.video, 'fokus', mb_fokus(m.bilder), 'sponsoren', mb_sponsoren(m."teamId", m.datum))
$$;
-- Übersicht für die App: alle Berichte und News, die man bearbeiten darf, die Pins der Startseite und die Spiele ohne Bericht
create or replace function mb_alles() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('heute', mb_heute(), 'saisonBis', mb_saison_bis(), 'leitung', mb_leitung(), 'verein', mb_verein(), 'pin', coalesce(app_rolle() = 'admin', false),
    'pins', (select coalesce(jsonb_agg(mb_karte(m) || jsonb_build_object('pinBis', m."pinBis") order by m."pinPos", m."pinBis"), '[]') from matchberichte m where mb_gepinnt(m) and (mb_leitung() or exists (select 1 from mb_teams()) or app_rolle() = 'trainer')),
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'spiel', mb_an(t.id) or mb_verein() and coalesce(t.kategorie, '') not in ('Funktionäre', 'Schiedsrichter', 'Offene Angebote'), 'sponsoren', mb_sponsoren(t.id, mb_heute())) order by t.pos), '[]') from teams t where mb_darf(t.id) and (t.aktiv or mb_an(t.id))),
    'berichte', (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object('sponsoren', mb_sponsoren(m."teamId", m.datum), 'gepinnt', mb_gepinnt(m)) order by m.datum desc, m.geaendert desc), '[]') from (select * from matchberichte x where mb_recht(x) order by datum desc, geaendert desc limit 300) m),
    'spiele', (select coalesce(jsonb_agg(to_jsonb(y) - 'r' order by y.datum desc, y."teamId"), '[]') from (
      select distinct on (x."teamId", x.datum) x.* from (
        select "teamId", datum, zeit, gegner, heim, art, 1 r from mb_spiele
        union all select "teamId", datum, left(anstoss::text, 5), gegner, true, case when notiz ilike 'testspiel%' then 'test' else '' end, 2 from pp_heimspiele where coalesce(gegner, '') <> '') x
      where x.datum between mb_heute() - 28 and mb_heute() + 21 and mb_an(x."teamId") and mb_darf(x."teamId") and not exists (select 1 from matchberichte m where m."teamId" = x."teamId" and m.datum = x.datum) order by x."teamId", x.datum, x.r) y))
$$;
-- Startseite (ohne Team): zuerst die Pins in ihrer Reihenfolge, dann das Neuste. Mit Team: alles zu diesem Team, das Neuste zuerst
create or replace function matchberichte_web(team text default null, anzahl int default 6) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(mb_karte(m) || jsonb_build_object('pin', o.pin) order by o.pin desc, case when o.pin then m."pinPos" end, m.datum desc, m."veroeffentlichtAm" desc), '[]') from (
    select x.id, coalesce(team, '') = '' and mb_gepinnt(x) pin from matchberichte x where mb_sichtbar(x) and (case when coalesce(team, '') = '' then x.startseite else x."teamId" = team or team = any(x.teams) end)
    order by 2 desc, case when coalesce(team, '') = '' and mb_gepinnt(x) then x."pinPos" end, x.datum desc, x."veroeffentlichtAm" desc limit least(greatest(anzahl, 1), 60)) o join matchberichte m on m.id = o.id
$$;
create or replace function matchbericht_web(bid text) returns jsonb language sql stable security definer set search_path = public as $$
  select mb_karte(m) || jsonb_build_object('text', m.text, 'alle', mb_bilder(m.bilder), 'fotograf', m.fotograf) from matchberichte m where m.id = bid and mb_sichtbar(m)
$$;

do $$ declare f text; begin
  foreach f in array array['mb_start()', 'mb_liste(text)', 'mb_plan(text, jsonb)', 'mb_speichern(jsonb, timestamptz, boolean)', 'mb_status(text, text, boolean)', 'mb_loeschen(text)', 'mb_alles()', 'mb_pin(text, date, text)', 'mb_pin_ordnung(text[])', 'mb_datei_ok(text, boolean)'] loop
    execute 'revoke all on function ' || f || ' from public, anon'; execute 'grant execute on function ' || f || ' to authenticated'; end loop;
  foreach f in array array['matchberichte_web(text, int)', 'matchbericht_web(text)'] loop
    execute 'revoke all on function ' || f || ' from public'; execute 'grant execute on function ' || f || ' to anon, authenticated'; end loop;
  foreach f in array array['mb_teams()', 'mb_an(text)', 'mb_darf(text)', 'mb_schreibt(text)', 'mb_ich()', 'mb_sponsoren(text, date)', 'mb_saison_ab()', 'mb_saison_bis()', 'mb_heute()', 'mb_leitung()', 'mb_verein()', 'mb_echt()', 'mb_recht(matchberichte)', 'mb_schreibt_an(matchberichte)', 'mb_sichtbar(matchberichte)', 'mb_gepinnt(matchberichte)', 'mb_fehlt(matchberichte)', 'mb_bilder(jsonb)', 'mb_fokus(jsonb)', 'mb_karte(matchberichte)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated'; end loop;
end $$;
