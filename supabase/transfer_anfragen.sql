-- Transferanfragen: Wer von einem anderen Verein zum FCF wechseln möchte, schreibt über das Widget «Mitmachen beim FCF» (mitmachen-widget.js).
-- Die Anfrage geht an den Sportchef, der für das passende Team zuständig ist. Er entscheidet in FCF Staff unter Spielerbewertung › Transfers.
-- Voraussetzung: schema.sql, fussball.sql (ff_schreibt, ff_heute). Darf mehrfach laufen.
create table if not exists tr_anfragen (
  id text primary key default 'tr' || replace(gen_random_uuid()::text, '-', ''),
  am timestamptz not null default now(), status text not null default 'neu' check (status in ('neu', 'zugesagt', 'abgesagt')),
  geschlecht text not null check (geschlecht in ('m', 'w')), jahrgang int not null, name text not null, verein text not null, team text not null,   -- verein, team = bisher
  kontakt text not null, email text not null, handy text not null, text text,
  "teamId" text not null,                                      -- Vorschlag nach Jahrgang, bei der Zusage das gewählte Team
  "entschiedenAm" timestamptz, von text, ip text);
create index if not exists tr_anfragen_am on tr_anfragen (am);
alter table tr_anfragen enable row level security;   -- keine Policy: Zugriff nur über die Funktionen unten
revoke all on tr_anfragen from public, anon, authenticated, service_role;
grant select on tr_anfragen to service_role;         -- nur lesen, für die nächtliche Sicherung (verschlüsselt)

-- Jahr, in dem die laufende Saison begonnen hat (Beginn am 1. Juli, wie im Widget)
create or replace function tr_saison() returns int language sql stable security definer set search_path = public as $$
  select (extract(year from ff_heute()) - case when extract(month from ff_heute()) < 7 then 1 else 0 end)::int
$$;
-- Passendes Team nach Jahrgang. Es bestimmt den zuständigen Sportchef und ist im Fenster «Zusagen» vorgewählt.
create or replace function tr_team(g text, jg int) returns text language sql stable security definer set search_path = public as $$
  select case when g = 'w' then case when a <= 10 then 'FF11' when a <= 13 then 'FF14' when a <= 17 then 'FF17' else 'DAMEN1' end
    else case when a <= 7 then 'G' when a <= 9 then 'F' when a <= 11 then 'E' when a <= 13 then 'D7' when a <= 15 then 'C1' when a <= 17 then 'B1' else 'H1' end end
  from (select tr_saison() - jg a) x
$$;
-- Neue Anfrage, nur für die Edge Function anmeldung. Kommt die gleiche Anfrage nochmals, bleibt es bei einer Zeile (null).
create or replace function tr_aufnehmen(d jsonb, vonip text) returns json language plpgsql security definer set search_path = public as $$
declare a tr_anfragen; g text := d ->> 'geschlecht'; jg int; n text := left(trim(coalesce(d ->> 'name', '')), 120); m text := lower(left(trim(coalesce(d ->> 'email', '')), 120));
begin
  begin jg := (d ->> 'jahrgang')::int; exception when others then jg := null; end;
  if g is null or g not in ('m', 'w') or jg is null or jg not between tr_saison() - 18 and tr_saison() - 5 then raise exception 'Bitte Jahrgang und Geschlecht wählen'; end if;
  if n = '' or m = '' or trim(coalesce(d ->> 'verein', '')) = '' or trim(coalesce(d ->> 'team', '')) = '' or trim(coalesce(d ->> 'kontakt', '')) = '' or trim(coalesce(d ->> 'handy', '')) = '' then raise exception 'Bitte alle Pflichtfelder ausfüllen'; end if;
  perform pg_advisory_xact_lock(hashtext('tr_aufnehmen'));
  if (select count(*) from tr_anfragen where am > now() - interval '1 hour' and ip = vonip) >= 5 or (select count(*) from tr_anfragen where am > now() - interval '1 hour') >= 60 then
    raise exception 'Zu viele Anfragen in kurzer Zeit. Bitte später nochmals versuchen.' using errcode = '54000'; end if;
  if exists (select 1 from tr_anfragen where status = 'neu' and lower(name) = lower(n) and jahrgang = jg and email = m) then return null; end if;
  insert into tr_anfragen (geschlecht, jahrgang, name, verein, team, kontakt, email, handy, text, "teamId", ip)
    values (g, jg, n, left(trim(d ->> 'verein'), 120), left(trim(d ->> 'team'), 60), left(trim(d ->> 'kontakt'), 120), m, left(trim(d ->> 'handy'), 30), nullif(left(trim(d ->> 'text'), 1000), ''), tr_team(g, jg), vonip) returning * into a;
  return json_build_object('id', a.id, 'teamId', a."teamId");
end $$;

-- Liste für die Sportleitung. «angemeldet»: Die Anmeldung zu einer Zusage ist eingetroffen (gleicher Name, gleicher Jahrgang).
create or replace function tr_liste() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not ff_leitung() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return coalesce((select json_agg(x order by x.am) from (
    select t.id, t.am, t.status, t.geschlecht, t.jahrgang, t.jahrgang <= extract(year from t.am)::int - case when extract(month from t.am) < 7 then 1 else 0 end - 18 erwachsen, t.name, t.verein, t.team, t.kontakt, t.email, t.handy, t.text, t."teamId", t."entschiedenAm", t.von,
      t.status = 'zugesagt' and exists (select 1 from anmeldungen n where n.erstellt > t.am and lower(trim(n.vorname) || ' ' || trim(n.nachname)) = lower(t.name) and (t.jahrgang::text = left(n.geburtsdatum, 4) or t.jahrgang <= tr_saison() - 18)) angemeldet
    from tr_anfragen t) x), '[]'::json);
end $$;
create or replace function tr_offen() returns int language sql stable security definer set search_path = public as $$
  select case when ff_leitung() then (select count(*)::int from tr_anfragen where status = 'neu') else 0 end
$$;
-- Entscheid. Die Mail an die Familie schickt die Edge Function gleich danach. Geht sie nicht raus, nimmt tr_zurueck() den Entscheid zurück.
create or replace function tr_entscheid(tid text, zusage boolean, team text) returns json language plpgsql security definer set search_path = public as $$
declare a tr_anfragen; alt text;
begin
  perform ff_schreibt('leitung');
  select * into a from tr_anfragen where id = tid for update; if a.id is null then raise exception 'Anfrage nicht gefunden'; end if;
  if a.status <> 'neu' then raise exception 'Diese Anfrage ist schon entschieden'; end if;
  if zusage is null or zusage and not exists (select 1 from teams where id = tr_entscheid.team and aktiv is not false) then raise exception 'Bitte ein Team wählen'; end if;
  alt := a."teamId";
  update tr_anfragen set status = case when zusage then 'zugesagt' else 'abgesagt' end, "teamId" = case when zusage then tr_entscheid.team else "teamId" end, "entschiedenAm" = now(), von = lower(app_email()) where id = tid returning * into a;
  return json_build_object('id', a.id, 'name', a.name, 'kontakt', a.kontakt, 'email', a.email, 'teamId', a."teamId", 'vorher', alt);
end $$;
create or replace function tr_zurueck(tid text, vorher text) returns void language sql security definer set search_path = public as $$
  update tr_anfragen set status = 'neu', "teamId" = coalesce(vorher, "teamId"), "entschiedenAm" = null, von = null where id = tid
$$;
create or replace function tr_weg(tid text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform ff_schreibt('leitung');
  delete from tr_anfragen where id = tid; if not found then raise exception 'Anfrage nicht gefunden'; end if;
end $$;

-- Datenschutz, täglich: Anschluss nach einem Tag, entschiedene Anfragen nach 90 Tagen, offene nach einem Jahr
create or replace function tr_aufraeumen() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update tr_anfragen set ip = null where ip is not null and am < now() - interval '1 day';
  delete from tr_anfragen where status <> 'neu' and "entschiedenAm" < now() - interval '90 days' or status = 'neu' and am < now() - interval '1 year';
  get diagnostics n = row_count; return n;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('transferanfragen-aufraeumen', '10 2 * * *', 'select public.tr_aufraeumen()'); end if;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('tr_saison', 'tr_team', 'tr_aufnehmen', 'tr_liste', 'tr_offen', 'tr_entscheid', 'tr_zurueck', 'tr_weg', 'tr_aufraeumen') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function tr_liste(), tr_offen(), tr_entscheid(text, boolean, text), tr_weg(text) to authenticated;
grant execute on function tr_aufnehmen(jsonb, text), tr_zurueck(text, text) to service_role;
notify pgrst, 'reload schema';
-- Kontrolle: sollte 1 Tabelle und 9 Funktionen zeigen
select (select count(*) from pg_tables where tablename = 'tr_anfragen') as "Tabellen", (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'tr\_%') as "Funktionen";
