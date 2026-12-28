-- Buchungen (2026-12-22): Testspiele auf dem Kunstrasen, Vereinsbusse (Ford, VW) und Sperren. Ergänzt platzplanung.sql und hallenplanung.sql.
-- Zugriff nur über die Funktionen bu_*: Trainer fragen für ihre Teams an und sagen ab, der Spiko (Funktion SPIKO) oder die Leitung bestätigt Testspiele,
-- die Leitung (Admin, Geschäftsstelle, Sportchef) bestätigt Busse. Doppelbuchungen verhindert die Datenbank.
-- belegung_web() ist öffentlich (Widget belegung-widget.js) und liefert keine Personen. Idempotent. Dieses Repo ist öffentlich: hier keine Personendaten eintragen.
create extension if not exists btree_gist;

create table if not exists buchungen (
  id text primary key default 'bu' || replace(gen_random_uuid()::text, '-', ''),
  art text not null check (art in ('testspiel', 'bus', 'sperre')),
  objekt text not null check (objekt in ('kunstrasen', 'ford', 'vw')),
  von timestamptz not null, bis timestamptz not null,
  "teamId" text references teams(id) on delete set null,
  gegner text,                                    -- Testspiel: Gegner; Bus: Ziel und Zweck
  titel text,                                     -- Sperre oder übernommener Eintrag, steht so auf der Webseite
  status text not null default 'angefragt' check (status in ('angefragt', 'bestaetigt', 'abgelehnt', 'abgesagt')),
  "fahrerId" text references personen(id) on delete set null, "fahrerText" text,
  kontakt text, bemerkung text, grund text,
  verband boolean,                                -- Testspiel, Wahl des Spiko: true = über den Verband (Club Corner), false = nur intern
  tage int, kosten numeric,                       -- Bus: Tarif gemäss bu_tarif; kosten leer = auf Anfrage
  "personId" text references personen(id) on delete set null, "vonMail" text, "erstelltAm" timestamptz not null default now(),
  "entschiedenVon" text, "entschiedenAm" timestamptz,
  check (bis > von), check (art <> 'testspiel' or objekt = 'kunstrasen'), check (art <> 'bus' or objekt in ('ford', 'vw')),
  constraint buchungen_frei exclude using gist (objekt with =, tstzrange(von, bis) with &&) where (status in ('angefragt', 'bestaetigt')));
-- Busfahrten mit Spielzeit und Ort (2026-12-22, PR 103). "zeitOffen" = aus dem alten Busplan übernommen, Abfahrt und Rückgabe fehlen noch
alter table buchungen add column if not exists spielzeit time;
alter table buchungen add column if not exists ort text;
alter table buchungen add column if not exists "zeitOffen" boolean not null default false;
-- Zweck der Busfahrt und geschätzte Kilometer (Dezember 2026): bestimmt ab Saison 2027/28, wer den Treibstoff bezahlt, siehe bus_kosten() in bus_logbuch.sql
alter table buchungen add column if not exists zweck text check (zweck in ('spiel', 'testspiel', 'anlass', 'trainingslager'));
alter table buchungen add column if not exists "kmPlan" int check ("kmPlan" between 1 and 5000);
update buchungen set "zeitOffen" = true where art = 'bus' and bemerkung = 'Aus dem Busplan übernommen, Zeiten noch offen' and not "zeitOffen";
create index if not exists buchungen_von on buchungen (von);
create index if not exists buchungen_team on buchungen ("teamId");
create table if not exists bu_einstellungen (
  id int primary key default 1 check (id = 1), "testVon" date not null, "testBis" date not null,
  zeiten text[] not null default '{09:00,11:15,13:30,15:45,18:00}', dauer int not null default 135 check (dauer between 30 and 300), vorlauf int not null default 7 check (vorlauf between 0 and 60));
insert into bu_einstellungen (id, "testVon", "testBis") values (1, '2027-01-16', '2027-03-28') on conflict (id) do nothing;

do $$ declare t text; begin
  foreach t in array array['buchungen', 'bu_einstellungen'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('create or replace trigger protokoll_trg after insert or update or delete on %I for each row execute function protokolliere()', t);
  end loop; end $$;

create or replace function ist_spiko() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from zuordnungen where "funktionId" = 'SPIKO' and "personId" is not null and "personId" = (select app_person())
    and "saisonId" = (select case when extract(month from h) >= 7 then extract(year from h)::int || '-' || right((extract(year from h)::int + 1)::text, 2)
      else (extract(year from h)::int - 1) || '-' || right(extract(year from h)::int::text, 2) end from (select now() at time zone 'Europe/Zurich' as h) x))
$$;
create or replace function bu_darf(art text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(ist_leitung() or (bu_darf.art = 'testspiel' and ist_spiko()), false)
$$;
-- Schreiben nur mit eigenem Zugang, nicht in der Vorschau «Ansicht als»
create or replace function bu_schreibt() returns void language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(app_rolle(), 'shop') = 'shop' then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if lower(app_email()) is distinct from lower(auth.jwt() ->> 'email') then raise exception 'In der Vorschau kann nichts gebucht werden' using errcode = '42501'; end if;
end $$;
-- Tarif für Teams: 1 bis 2 Tage gratis, 3 bis 8 Tage CHF 75 pro Tag (Nachwuchs gratis), länger auf Anfrage (null)
create or replace function bu_tarif(tage int, kategorie text) returns numeric language sql immutable set search_path = public as $$
  select case when tage > 8 then null when tage <= 2 or kategorie in ('Kinderfussball', 'Junioren') then 0 else tage * 75 end::numeric
$$;
create or replace function bu_nachwuchs(tid text) returns text language sql stable security definer set search_path = public as $$
  select case when kategorie = 'Juniorinnen und Frauen' and name ilike 'Juniorinnen%' then 'Junioren' else kategorie end from teams where id = tid
$$;
-- Bestätigtes Testspiel als Heimspiel in die Platzplanung (Tagesplan, Infoscreen, Start der Trainer), sonst wieder entfernen
create or replace function bu_heimspiel(bid text) returns void language plpgsql security definer set search_path = public as $$
declare b buchungen;
begin
  select * into b from buchungen where id = bid;
  if b.art = 'testspiel' and b.status = 'bestaetigt' and b."teamId" is not null then
    insert into pp_heimspiele (id, datum, anstoss, "teamId", gegner, "platzId", garderoben, dauer, vorher, nachher, notiz)
    values ('bu-' || b.id, (b.von at time zone 'Europe/Zurich')::date, (b.von at time zone 'Europe/Zurich')::time, b."teamId", b.gegner,
      (select id from pp_plaetze where belag = 'Kunstrasen' order by pos limit 1), '{}', 90, 0, 0, case when b.verband is false then 'Testspiel, nur intern' else 'Testspiel' end)
    on conflict (id) do nothing;
  else delete from pp_heimspiele where id = 'bu-' || bid; end if;
end $$;

create or replace function bu_liste(ab date default null) returns json language plpgsql stable security definer set search_path = public as $$
declare dt boolean := bu_darf('testspiel'); db boolean := bu_darf('bus'); ich text := app_person(); a timestamptz;
begin
  if coalesce(app_rolle(), 'shop') = 'shop' then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  a := coalesce(ab, (now() at time zone 'Europe/Zurich')::date - 7)::timestamp at time zone 'Europe/Zurich';
  return (with mt as (select app_teams() as id),
    basis as (select b.*, (coalesce(b."teamId" in (select id from mt), false) or (ich is not null and b."personId" = ich)) as mein,
      case b.art when 'bus' then db else dt end as darf from buchungen b where b.bis >= a),
    -- vorherige und nächste Fahrt mit demselben Bus: Name und Telefon sehen auch die Nachbarn
    nb as (select id, lag(mein) over w or lead(mein) over w as nachbar from basis where art = 'bus' and status = 'bestaetigt' window w as (partition by objekt order by von))
    select json_build_object('einstellungen', (select row_to_json(e) from bu_einstellungen e where id = 1), 'darfTest', dt, 'darfBus', db, 'zweckOk', true,
      'buchungen', coalesce((select json_agg(json_build_object('id', b.id, 'art', b.art, 'objekt', b.objekt, 'von', b.von, 'bis', b.bis, 'teamId', b."teamId", 'gegner', b.gegner, 'titel', b.titel,
          'status', b.status, 'verband', b.verband, 'ort', b.ort, 'spielzeit', to_char(b.spielzeit, 'HH24:MI'), 'zeitOffen', b."zeitOffen", 'mein', b.mein, 'tage', b.tage, 'zweck', b.zweck, 'kmPlan', b."kmPlan", 'erstelltAm', b."erstelltAm",
          'fahrer', case when b.art = 'bus' then coalesce(nullif(trim(concat_ws(' ', f.vorname, f.nachname)), ''), b."fahrerText") end,
          'fahrerTel', case when b.art = 'bus' and (b.mein or b.darf or coalesce(nb.nachbar, false)) then fp.telefon end,
          'fahrerId', case when b.mein or b.darf then b."fahrerId" end, 'kosten', case when b.mein or b.darf then b.kosten end,
          'kontakt', case when b.mein or b.darf then b.kontakt end, 'bemerkung', case when b.mein or b.darf then b.bemerkung end, 'grund', case when b.mein or b.darf then b.grund end,
          'vonName', case when b.mein or b.darf then nullif(trim(concat_ws(' ', p.vorname, p.nachname)), '') end) order by b.von)
        from basis b left join nb on nb.id = b.id left join personen f on f.id = b."fahrerId" left join personen_privat fp on fp.id = b."fahrerId" left join personen p on p.id = b."personId"
        where b.status in ('angefragt', 'bestaetigt') or b.mein or b.darf), '[]'::json)));
end $$;
-- Mögliche Fahrer eines Teams (nur Namen), für eigene Teams oder die Leitung
create or replace function bu_fahrer(tid text) returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', p.id, 'name', concat_ws(' ', p.vorname, p.nachname)) order by p.vorname), '[]') from personen p
  where p.aktiv is not false and (bu_darf('bus') or tid in (select app_teams())) and p.id in (select "personId" from zuordnungen where "teamId" = tid)
$$;

create or replace function bu_anfragen(d jsonb) returns text language plpgsql security definer set search_path = public as $$
declare e bu_einstellungen; b buchungen; heute date := (now() at time zone 'Europe/Zurich')::date; tag date; t teams; ltz text := 'Europe/Zurich';
begin
  perform bu_schreibt();
  select * into e from bu_einstellungen where id = 1;
  select * into t from teams where id = d ->> 'teamId' and aktiv is not false; if t.id is null then raise exception 'Team wählen'; end if;
  b.art := d ->> 'art'; if b.art is null or b.art not in ('testspiel', 'bus') then raise exception 'Art fehlt'; end if;
  if not bu_darf(b.art) and t.id not in (select app_teams()) then raise exception 'Du kannst nur für deine Teams buchen' using errcode = '42501'; end if;
  b.gegner := left(nullif(trim(d ->> 'gegner'), ''), 120);
  if b.gegner is null then raise exception '%', case b.art when 'bus' then 'Gegner oder Zweck angeben' else 'Gegner angeben' end; end if;
  b.von := (d ->> 'von')::timestamp at time zone ltz; tag := (b.von at time zone ltz)::date; if b.von is null then raise exception 'Datum fehlt'; end if;
  if b.art = 'testspiel' then
    b.objekt := 'kunstrasen'; b.bis := b.von + make_interval(mins => e.dauer);
    if t.kategorie in ('Funktionäre', 'Schiedsrichter') then raise exception 'Für dieses Team gibt es keine Testspiele'; end if;
    if tag not between e."testVon" and e."testBis" or extract(isodow from tag) < 6 or not to_char(b.von at time zone ltz, 'HH24:MI') = any (e.zeiten) then raise exception 'Das ist kein Testspiel-Slot'; end if;
    if tag < heute + e.vorlauf and not bu_darf('testspiel') then raise exception 'Anfragen geht bis % Tage vor dem Spiel. Bitte melde dich direkt beim Spiko.', e.vorlauf; end if;
  else
    b.objekt := d ->> 'objekt'; if b.objekt is null or b.objekt not in ('ford', 'vw') then raise exception 'Bus wählen'; end if;
    b.bis := (d ->> 'bis')::timestamp at time zone ltz; if b.bis is null or b.bis <= b.von then raise exception 'Die Rückgabe muss nach der Abfahrt sein'; end if;
    if b.von < now() then raise exception 'Die Abfahrt liegt in der Vergangenheit'; end if;
    b.tage := (b.bis at time zone ltz)::date - tag + 1; if b.tage > 31 then raise exception 'Höchstens 31 Tage'; end if;
    b.kosten := bu_tarif(b.tage, bu_nachwuchs(t.id)); b.ort := left(nullif(trim(d ->> 'ort'), ''), 120); b.spielzeit := nullif(d ->> 'spielzeit', '')::time;
    if b.ort is null then raise exception 'Ort angeben'; end if;
    b.zweck := nullif(d ->> 'zweck', ''); b."kmPlan" := nullif(d ->> 'kmPlan', '')::int;
    b."fahrerId" := nullif(d ->> 'fahrerId', ''); b."fahrerText" := left(nullif(trim(d ->> 'fahrerText'), ''), 80);
    if b."fahrerId" is not null and not exists (select 1 from zuordnungen where "teamId" = t.id and "personId" = b."fahrerId") then raise exception 'Diese Person gehört nicht zum Team'; end if;
    if b."fahrerId" is null and b."fahrerText" is null then raise exception 'Fahrerin oder Fahrer angeben'; end if;
  end if;
  if (select count(*) from buchungen where "vonMail" = lower(app_email()) and status = 'angefragt') >= 20 then raise exception 'Zu viele offene Anfragen'; end if;
  insert into buchungen (art, objekt, von, bis, "teamId", gegner, "fahrerId", "fahrerText", kontakt, bemerkung, tage, kosten, "personId", "vonMail", ort, spielzeit, zweck, "kmPlan")
  values (b.art, b.objekt, b.von, b.bis, t.id, b.gegner, b."fahrerId", b."fahrerText", left(nullif(trim(d ->> 'kontakt'), ''), 200), left(nullif(trim(d ->> 'bemerkung'), ''), 500), b.tage, b.kosten, app_person(), lower(app_email()), b.ort, b.spielzeit, b.zweck, b."kmPlan")
  returning id into b.id;
  return b.id;
exception when exclusion_violation then raise exception '%', case b.art when 'bus' then 'Der Bus ist in dieser Zeit schon vergeben' else 'Dieser Slot ist schon vergeben' end;
end $$;

-- Busfahrt anpassen: Zeiten, Spielzeit, Ort. Der Bus bleibt bestätigt. Mehr Miettage geht nur über die Leitung oder eine neue Anfrage.
create or replace function bu_aendern(bid text, d jsonb) returns void language plpgsql security definer set search_path = public as $$
declare b buchungen; v timestamptz := (d ->> 'von')::timestamp at time zone 'Europe/Zurich'; e timestamptz := (d ->> 'bis')::timestamp at time zone 'Europe/Zurich'; n int;
begin
  perform bu_schreibt();
  select * into b from buchungen where id = bid for update; if b.id is null or b.art <> 'bus' then raise exception 'Buchung nicht gefunden'; end if;
  if not (bu_darf('bus') or coalesce(b."teamId" in (select app_teams()), false) or (b."personId" is not null and b."personId" = app_person())) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if b.status not in ('angefragt', 'bestaetigt') then raise exception 'Diese Buchung ist schon erledigt'; end if;
  if b.bis < now() then raise exception 'Der Termin ist vorbei'; end if;
  if v is null or e is null or e <= v then raise exception 'Die Rückgabe muss nach der Abfahrt sein'; end if;
  if v < now() and v is distinct from b.von then raise exception 'Die Abfahrt liegt in der Vergangenheit'; end if;
  if e < now() then raise exception 'Die Rückgabe liegt in der Vergangenheit'; end if;
  n := (e at time zone 'Europe/Zurich')::date - (v at time zone 'Europe/Zurich')::date + 1; if n > 31 then raise exception 'Höchstens 31 Tage'; end if;
  if not bu_darf('bus') and n > coalesce(b.tage, 1) then raise exception 'Für mehr Tage bitte neu anfragen'; end if;
  if coalesce(trim(d ->> 'gegner'), '') = '' then raise exception 'Gegner oder Zweck angeben'; end if;
  if coalesce(trim(d ->> 'ort'), '') = '' then raise exception 'Ort angeben'; end if;
  update buchungen set von = v, bis = e, gegner = left(trim(d ->> 'gegner'), 120), ort = left(trim(d ->> 'ort'), 120), spielzeit = nullif(d ->> 'spielzeit', '')::time, "zeitOffen" = false,
    zweck = case when d ? 'zweck' then nullif(d ->> 'zweck', '') else b.zweck end, "kmPlan" = case when d ? 'kmPlan' then nullif(d ->> 'kmPlan', '')::int else b."kmPlan" end,
    bemerkung = nullif(b.bemerkung, 'Aus dem Busplan übernommen, Zeiten noch offen'), tage = n, kosten = bu_tarif(n, bu_nachwuchs(b."teamId")) where id = bid;
exception when exclusion_violation then raise exception 'Der Bus ist in dieser Zeit schon vergeben';
end $$;

create or replace function bu_entscheiden(bid text, ja boolean, grund text default null, verband boolean default null) returns void language plpgsql security definer set search_path = public as $$
declare b buchungen;
begin
  perform bu_schreibt();
  select * into b from buchungen where id = bid for update; if b.id is null then raise exception 'Buchung nicht gefunden'; end if;
  if not bu_darf(b.art) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if b.status <> 'angefragt' then raise exception 'Diese Anfrage ist schon erledigt'; end if;
  if ja is null then raise exception 'Entscheid fehlt'; end if;
  if ja and b.art = 'testspiel' and bu_entscheiden.verband is null then raise exception 'Bitte wählen: über den Verband oder nur intern'; end if;
  if not ja and coalesce(trim(bu_entscheiden.grund), '') = '' then raise exception 'Bitte einen Grund angeben'; end if;
  update buchungen set status = case when ja then 'bestaetigt' else 'abgelehnt' end, grund = case when ja then null else left(trim(bu_entscheiden.grund), 500) end,
    verband = case when ja and b.art = 'testspiel' then bu_entscheiden.verband end,
    "entschiedenVon" = lower(app_email()), "entschiedenAm" = now() where id = bid;
  perform bu_heimspiel(bid);
end $$;
-- Termin löschen (Team, Spiko oder Leitung): mit Grund, der Eintrag bleibt als «abgesagt» gespeichert, der Termin ist sofort frei
create or replace function bu_absagen(bid text, grund text default null) returns void language plpgsql security definer set search_path = public as $$
declare b buchungen;
begin
  perform bu_schreibt();
  select * into b from buchungen where id = bid for update; if b.id is null then raise exception 'Buchung nicht gefunden'; end if;
  if not (bu_darf(b.art) or (b.art <> 'sperre' and (coalesce(b."teamId" in (select app_teams()), false) or (b."personId" is not null and b."personId" = app_person())))) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if b.status not in ('angefragt', 'bestaetigt') then raise exception 'Diese Buchung ist schon erledigt'; end if;
  if b.bis < now() then raise exception 'Der Termin ist vorbei'; end if;
  if b.art <> 'sperre' and coalesce(trim(bu_absagen.grund), '') = '' then raise exception 'Bitte einen Grund angeben'; end if;
  update buchungen set status = 'abgesagt', grund = left(nullif(trim(bu_absagen.grund), ''), 500), "entschiedenVon" = lower(app_email()), "entschiedenAm" = now() where id = bid;
  perform bu_heimspiel(bid);
end $$;
-- Kurse, Fremdvereine, Service am Bus: Leitung für alles, Spiko für den Kunstrasen
create or replace function bu_sperren(d jsonb) returns text language plpgsql security definer set search_path = public as $$
declare o text := d ->> 'objekt'; v timestamptz := (d ->> 'von')::timestamp at time zone 'Europe/Zurich'; b timestamptz := (d ->> 'bis')::timestamp at time zone 'Europe/Zurich'; neu text;
begin
  perform bu_schreibt();
  if not bu_darf(case when o = 'kunstrasen' then 'testspiel' else 'bus' end) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if v is null or b is null or b <= v then raise exception 'Von und bis prüfen'; end if;
  if coalesce(trim(d ->> 'titel'), '') = '' then raise exception 'Titel angeben'; end if;
  insert into buchungen (art, objekt, von, bis, titel, status, "personId", "vonMail") values ('sperre', o, v, b, left(trim(d ->> 'titel'), 80), 'bestaetigt', app_person(), lower(app_email())) returning id into neu;
  return neu;
exception when exclusion_violation then raise exception 'In dieser Zeit gibt es schon eine Buchung';
end $$;
create or replace function bu_zeitraum(von date, bis date, vorlauf int) returns void language plpgsql security definer set search_path = public as $$
begin
  perform bu_schreibt(); if not ist_leitung() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if von is null or bis is null or bis < von then raise exception 'Von und bis prüfen'; end if;
  update bu_einstellungen e set "testVon" = bu_zeitraum.von, "testBis" = bu_zeitraum.bis, vorlauf = bu_zeitraum.vorlauf where id = 1;
end $$;

-- Öffentlich: Belegung ohne Personen. Busse nur frei, teilweise belegt oder belegt, Trainings ohne Teamnamen.
create or replace function belegung_web(von date default null, bis date default null) returns json language sql stable security definer set search_path = public as $$
  with z as (select a, least(coalesce(belegung_web.bis, a + 7), a + 62) as e from (select greatest(coalesce(belegung_web.von, h), h - 7) as a from (select (now() at time zone 'Europe/Zurich')::date as h) x) y),
  b as (select x.* from buchungen x, z where x.status in ('angefragt', 'bestaetigt') and x.bis > a::timestamp at time zone 'Europe/Zurich' and x.von < (e + 1)::timestamp at time zone 'Europe/Zurich')
  select json_build_object('von', (select a from z), 'bis', (select e from z), 'heute', (now() at time zone 'Europe/Zurich')::date,
    'slots', (select json_build_object('von', "testVon", 'bis', "testBis", 'zeiten', zeiten, 'dauer', dauer) from bu_einstellungen where id = 1),
    'kunstrasen', coalesce((select json_agg(json_build_object('von', to_char(b.von at time zone 'Europe/Zurich', 'YYYY-MM-DD"T"HH24:MI'), 'bis', to_char(b.bis at time zone 'Europe/Zurich', 'YYYY-MM-DD"T"HH24:MI'),
      'status', b.status, 'titel', case when b.status = 'angefragt' then 'reserviert' when b.art = 'sperre' then coalesce(b.titel, 'belegt') else 'Spiel ' || coalesce(t.name, b.titel, 'FC Frauenfeld') end) order by b.von)
      from b left join teams t on t.id = b."teamId" where b.objekt = 'kunstrasen'), '[]'::json),
    'training', coalesce((select json_agg(distinct jsonb_build_object('tag', d.tag, 'von', to_char(s.von, 'HH24:MI'), 'bis', to_char(s.bis, 'HH24:MI')))
      from z, lateral (select g::date as tag from generate_series(a::timestamp, e::timestamp, interval '1 day') g) d
      join hp_winter w on d.tag between w.von and w.bis and not exists (select 1 from jsonb_array_elements(w.pausen) p where d.tag between (p ->> 'von')::date and (p ->> 'bis')::date)
      join hp_slots s on s."winterId" = w.id and s.wochentag = extract(isodow from d.tag) and (s.ab is null or s.ab <= d.tag) and (s."teamId" is not null or s.bezeichnung is not null)
      join hp_hallen h on h.id = s."halleId" and h.art = 'platz'), '[]'::json),
    -- Busse: pro Tag nur belegt oder teilweise belegt (unter 10 Stunden), ohne Zeiten, Team und Status
    'busse', coalesce((select json_agg(json_build_object('bus', objekt, 'von', tag, 'bis', tag, 'teil', not offen and minuten < 600, 'status', 'bestaetigt') order by tag, objekt) from (
      select b.objekt, g::date as tag, bool_or(b."zeitOffen") as offen,
        sum(extract(epoch from least(b.bis, (g + interval '1 day') at time zone 'Europe/Zurich') - greatest(b.von, g at time zone 'Europe/Zurich')) / 60) as minuten
      from z, generate_series(a::timestamp, e::timestamp, interval '1 day') g join b on b.von < (g + interval '1 day') at time zone 'Europe/Zurich' and b.bis > g at time zone 'Europe/Zurich'
      where b.objekt <> 'kunstrasen' group by 1, 2) x), '[]'::json))
$$;

-- Öffentlich: bestätigte Testspiele eines Teams für den Kalender-Link in Sportmember (Edge Function «kalender»). Ohne Personen.
create or replace function kalender_web(team text) returns json language sql stable security definer set search_path = public as $$
  select json_build_object('team', t.name, 'spiele', coalesce((select json_agg(json_build_object('id', b.id, 'von', b.von, 'bis', b.bis, 'gegner', b.gegner, 'verband', b.verband, 'stand', coalesce(b."entschiedenAm", b."erstelltAm")) order by b.von)
    from buchungen b where b."teamId" = t.id and b.art = 'testspiel' and b.status = 'bestaetigt' and b.bis > now() - interval '60 days'), '[]'::json))
  from teams t where t.id = team and t.aktiv is not false
$$;

do $$ declare f text; begin
  foreach f in array array['ist_spiko()', 'bu_darf(text)', 'bu_liste(date)', 'bu_fahrer(text)', 'bu_anfragen(jsonb)', 'bu_aendern(text, jsonb)', 'bu_entscheiden(text, boolean, text, boolean)', 'bu_absagen(text, text)', 'bu_sperren(jsonb)', 'bu_zeitraum(date, date, int)'] loop
    execute 'revoke all on function ' || f || ' from public, anon'; execute 'grant execute on function ' || f || ' to authenticated'; end loop;
  foreach f in array array['bu_schreibt()', 'bu_heimspiel(text)', 'bu_nachwuchs(text)', 'bu_tarif(int, text)'] loop execute 'revoke all on function ' || f || ' from public, anon, authenticated'; end loop;
end $$;
revoke all on function belegung_web(date, date) from public;
grant execute on function belegung_web(date, date) to anon, authenticated;
revoke all on function kalender_web(text) from public;
grant execute on function kalender_web(text) to anon, authenticated;
-- Kontrolle: sollte 2 zeigen
select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('buchungen', 'bu_einstellungen');
