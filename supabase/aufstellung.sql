-- Aufstellung fürs Spiel und Elternseite (24.12.2026). Neu und idempotent, ändert nichts an bestehenden Tabellen.
-- Trainer planen und speichern Spiele ihrer Teams (Ansicht «Aufstellung» in FCF Staff). Eltern sehen ohne Konto das Matchprogramm, den Live-Stand und mit dem PIN des Teams Namen, Treffpunkt und Fotos (eltern/index.html).
-- Was öffentlich ist, entscheidet au_team.sicht: 2 = öffentlich, 1 = nur mit PIN, 0 = niemand. Gefiltert wird hier in der Datenbank, nie erst im Browser.
-- Dieses Repo ist öffentlich: hier keine Personendaten eintragen.
create table if not exists au_team (
  "teamId" text primary key references teams(id) on delete cascade, n int not null default 9 check (n in (4, 6, 7, 9, 11)),
  sz jsonb not null default '{}', nummern jsonb not null default '{}', taktik jsonb not null default '{}',
  an boolean not null default false, sicht jsonb not null default '{"tore":2,"nam":1,"info":1,"auf":1,"tak":1,"jetzt":0,"fo":1,"le":0}',
  ohne text[] not null default '{}', pin text not null default lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0') check (pin ~ '^\d{6}$'),
  schluessel uuid not null default gen_random_uuid(), geaendert timestamptz not null default clock_timestamp());
-- s = Aufstellung, Wechsel, Tore und Notizen (nur für Trainer), u = Spieluhr, e = Auszug für die Eltern (ohne Notizen), ab = Zeitpunkt der Veröffentlichung (leer = beim Start der Uhr)
create table if not exists au_spiele (
  id text primary key check (id ~ '^[a-z0-9]{6,40}$'), "teamId" text not null references teams(id) on delete cascade, datum date, zeit text not null default '', gegner text not null default '', variante text not null default '',
  n int not null check (n in (4, 6, 7, 9, 11)), s jsonb, u jsonb, e jsonb, ab timestamptz, gemeldet jsonb, von text, geaendert timestamptz not null default clock_timestamp());
create index if not exists au_spiele_team on au_spiele ("teamId", datum desc);
create table if not exists au_fotos (
  pfad text primary key, "spielId" text not null references au_spiele(id) on delete cascade, "teamId" text not null references teams(id) on delete cascade, "erstelltAm" timestamptz not null default now());
create index if not exists au_fotos_spiel on au_fotos ("spielId");
-- Mitteilungen an Eltern: Gerät pro Team, ohne Namen und ohne Konto. zugang = Schlüssel des PIN, mit dem eingeschaltet wurde
create table if not exists au_abos (
  endpoint text not null check (endpoint like 'https://%' and length(endpoint) < 1000), "teamId" text not null references teams(id) on delete cascade, p256dh text not null, auth text not null, zugang text, "erstelltAm" timestamptz not null default now(), primary key (endpoint, "teamId"));
create table if not exists au_versuche ("teamId" text not null, zeit timestamptz not null default now());
create index if not exists au_versuche_team on au_versuche ("teamId", zeit);

do $$ declare t text; begin
  foreach t in array array['au_team', 'au_spiele', 'au_fotos', 'au_abos', 'au_versuche'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on %I to service_role', t); end loop;
end $$;
grant select on au_team, au_spiele, au_fotos to authenticated;

create or replace function au_darf(tid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(ist_leitung() or (app_rolle() in ('trainer', 'funktionaer') and tid in (select app_teams())), false)
$$;
-- Schreiben nur mit eigenem Zugang, nicht in der Vorschau «Ansicht als»
create or replace function au_schreibt(tid text) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not au_darf(tid) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if lower(app_email()) is distinct from lower(auth.jwt() ->> 'email') then raise exception 'In der Vorschau wird nichts gespeichert' using errcode = '42501'; end if;
end $$;
do $$ declare t text; begin
  foreach t in array array['au_team', 'au_spiele', 'au_fotos'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'team_lesen') then
      execute format('create policy team_lesen on %I for select to authenticated using (public.au_darf("teamId"))', t); end if; end loop;
end $$;

-- Einrichtung des Teams. Die Zeile entsteht beim ersten Öffnen
create or replace function au_team_holen(tid text) returns au_team language plpgsql security definer set search_path = public as $$
declare r au_team;
begin
  if not au_darf(tid) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  insert into au_team ("teamId", n) values (tid, coalesce((select case wert::int when 11 then 11 when 9 then 9 when 7 then 7 when 5 then 6 end from team_eckdaten where "teamId" = tid and feld = 'spielform' order by "saisonId" desc limit 1), 9)) on conflict do nothing;
  select * into r from au_team where "teamId" = tid; return r;
end $$;
-- Nur die mitgeschickten Felder ändern. «neuerPin» macht alle bisherigen Zugänge ungültig
create or replace function au_team_speichern(tid text, d jsonb) returns au_team language plpgsql security definer set search_path = public as $$
declare r au_team; k text;
begin
  perform au_schreibt(tid); perform au_team_holen(tid);
  if length(d::text) > 400000 then raise exception 'Zu viele Daten'; end if;
  if d ? 'sicht' then
    for k in select jsonb_object_keys(d -> 'sicht') loop
      if k not in ('tore', 'nam', 'info', 'auf', 'tak', 'jetzt', 'fo', 'le') or d -> 'sicht' ->> k not in ('0', '1', '2') then raise exception 'Unbekannte Einstellung'; end if; end loop;
    if d -> 'sicht' ->> 'fo' = '2' or d -> 'sicht' ->> 'le' = '2' then raise exception 'Fotos gibt es nur mit PIN'; end if;
  end if;
  update au_team t set n = coalesce((d ->> 'n')::int, t.n), sz = coalesce(d -> 'sz', t.sz), nummern = coalesce(d -> 'nummern', t.nummern), taktik = coalesce(d -> 'taktik', t.taktik), an = coalesce((d ->> 'an')::boolean, t.an),
    sicht = t.sicht || coalesce(d -> 'sicht', '{}'), ohne = case when d ? 'ohne' then array(select jsonb_array_elements_text(d -> 'ohne')) else t.ohne end,
    pin = case when d ? 'neuerPin' then lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0') else t.pin end,
    schluessel = case when d ? 'neuerPin' then gen_random_uuid() else t.schluessel end, geaendert = clock_timestamp()
    where t."teamId" = tid returning * into r;
  return r;
end $$;

-- Spiel speichern. basis = Stand, auf dem die Änderung beruht: Hat inzwischen jemand anders gespeichert, kommt dessen Stand zurück statt ihn zu überschreiben
create or replace function au_spiel_speichern(d jsonb, basis timestamptz default null, trotzdem boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare tid text := d ->> 'teamId'; alt au_spiele; r au_spiele;
begin
  perform au_schreibt(tid);
  if length(d::text) > 600000 then raise exception 'Zu viele Daten'; end if;
  select * into alt from au_spiele where id = d ->> 'id' for update;
  if found and alt."teamId" <> tid then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if found and not trotzdem and basis is distinct from alt.geaendert then return jsonb_build_object('konflikt', true, 'zeile', to_jsonb(alt) - 'e'); end if;
  insert into au_spiele as a (id, "teamId", datum, zeit, gegner, variante, n, s, u, e, ab, von) values (d ->> 'id', tid, nullif(d ->> 'datum', '')::date, left(coalesce(d ->> 'zeit', ''), 5), left(coalesce(d ->> 'gegner', ''), 60), left(coalesce(d ->> 'variante', ''), 40),
    (d ->> 'n')::int, d -> 's', d -> 'u', d -> 'e', nullif(d ->> 'ab', '')::timestamptz, lower(app_email()))
  on conflict (id) do update set datum = excluded.datum, zeit = excluded.zeit, gegner = excluded.gegner, variante = excluded.variante, n = excluded.n, s = excluded.s, u = excluded.u, e = excluded.e, ab = excluded.ab, von = excluded.von, geaendert = clock_timestamp()
  returning * into r;
  return jsonb_build_object('geaendert', r.geaendert);
end $$;
create or replace function au_spiel_loeschen(sid text) returns void language plpgsql security definer set search_path = public as $$
declare tid text; begin
  select "teamId" into tid from au_spiele where id = sid; if not found then return; end if;
  perform au_schreibt(tid); delete from au_spiele where id = sid;
end $$;

-- Fotos vom Spiel: spielfotos/<Team>/<Spiel>/<Datei>, privat. Eltern bekommen Links, die nach einer Stunde ablaufen (Edge Function «eltern»)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('spielfotos', 'spielfotos', false, 3145728, array['image/jpeg']) on conflict (id) do nothing;
create or replace function au_datei_ok(pfad text, schreiben boolean) returns boolean language sql stable security definer set search_path = public as $$
  select au_darf(split_part(pfad, '/', 1)) and exists (select 1 from au_spiele where id = split_part(pfad, '/', 2) and "teamId" = split_part(pfad, '/', 1))
    and (not schreiben or lower(app_email()) is not distinct from lower(auth.jwt() ->> 'email'))
$$;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'spielfotos_lesen') then
    create policy spielfotos_lesen on storage.objects for select to authenticated using (bucket_id = 'spielfotos' and public.au_datei_ok(name, false)); end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'spielfotos_hochladen') then
    create policy spielfotos_hochladen on storage.objects for insert to authenticated with check (bucket_id = 'spielfotos' and public.au_datei_ok(name, true)); end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'spielfotos_loeschen') then
    create policy spielfotos_loeschen on storage.objects for delete to authenticated using (bucket_id = 'spielfotos' and public.au_datei_ok(name, true)); end if;
end $$;
create or replace function au_foto(p text, weg boolean default false) returns void language plpgsql security definer set search_path = public as $$
begin
  perform au_schreibt(split_part(p, '/', 1));
  if weg then delete from au_fotos where pfad = p; return; end if;
  if not exists (select 1 from au_spiele where id = split_part(p, '/', 2) and "teamId" = split_part(p, '/', 1)) or not exists (select 1 from storage.objects where bucket_id = 'spielfotos' and name = p) then raise exception 'Foto nicht gefunden'; end if;
  if (select count(*) from au_fotos where "spielId" = split_part(p, '/', 2)) >= 60 then raise exception 'Pro Spiel gehen höchstens 60 Fotos'; end if;
  insert into au_fotos (pfad, "spielId", "teamId") values (p, split_part(p, '/', 2), split_part(p, '/', 1)) on conflict do nothing;
end $$;

-- ---------- Eltern, ohne Konto ----------
create or replace function au_schluessel(t au_team) returns text language sql immutable security definer set search_path = public as $$
  select encode(extensions.digest(t.schluessel::text || t.pin, 'sha256'), 'hex')
$$;
-- Ein Spiel so, wie es jemand sehen darf. voll = PIN stimmt. Uhr und Tore erst am Spieltag, damit ein Probelauf niemanden stört
create or replace function au_auszug(g au_spiele, t au_team, voll boolean) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare e jsonb := coalesce(g.e, '{}'); heute date := (now() at time zone 'Europe/Zurich')::date; tag boolean := g.datum is not null and g.datum <= heute; los boolean; raus boolean; namen jsonb; r jsonb;
begin
  los := tag and (coalesce((g.u ->> 'base')::numeric, 0) > 0 or coalesce(g.u ->> 'on', '0') = '1');
  raus := los or coalesce(g.ab <= now(), false);
  -- Namen nach Nummer in der Aufstellung, nur wer dabei ist, ohne ausgenommene Kinder
  select coalesce(jsonb_object_agg((x.o - 1)::text, x.w), '{}') into namen from jsonb_array_elements_text(coalesce(e -> 'namen', '[]')) with ordinality x(w, o) where not coalesce(e -> 'ids' ->> (x.o - 1)::int, '') = any(t.ohne) and coalesce(e -> 'dabei' @> to_jsonb((x.o - 1)::int), false);
  r := jsonb_build_object('id', g.id, 'datum', g.datum, 'zeit', g.zeit, 'gegner', g.gegner, 'ort', e ->> 'ort', 'sz', e -> 'sz', 'halte', e -> 'halte', 'raus', raus, 'ab', g.ab);
  if tag and (t.sicht ->> 'tore' = '2' or voll and t.sicht ->> 'tore' = '1') then
    r := r || jsonb_build_object('u', jsonb_build_object('on', coalesce(g.u ->> 'on', '0') = '1', 'base', coalesce(g.u -> 'base', '0'), 'at', coalesce(g.u -> 'at', '0')), 'tore', coalesce((select jsonb_agg(
      case when t.sicht ->> 'nam' = '2' or voll and t.sicht ->> 'nam' = '1' then (x - 's' - 'a') || jsonb_strip_nulls(jsonb_build_object('s', namen ->> (x ->> 's'), 'a', namen ->> (x ->> 'a'))) else x - 's' - 'a' end order by o) from jsonb_array_elements(coalesce(e -> 'tore', '[]')) with ordinality q(x, o)), '[]'));
    if t.sicht ->> 'jetzt' = '2' or voll and t.sicht ->> 'jetzt' = '1' then r := r || jsonb_build_object('jetzt', e -> 'jetzt', 'namen', namen); end if;
  end if;
  if raus then
    if t.sicht ->> 'info' = '2' or voll and t.sicht ->> 'info' = '1' then r := r || jsonb_build_object('info', e -> 'info'); end if;
    if t.sicht ->> 'auf' = '2' or voll and t.sicht ->> 'auf' = '1' then r := r || jsonb_build_object('auf', e -> 'auf', 'namen', namen); end if;
    if t.sicht ->> 'tak' = '2' or voll and t.sicht ->> 'tak' = '1' then r := r || jsonb_build_object('tak', e -> 'tak'); end if;
  end if;
  return jsonb_strip_nulls(r);
end $$;
-- Spiele für die Eltern, bei Varianten vom gleichen Spiel nur eine: die gestartete, sonst die ohne Variantennamen, sonst die neuste
create or replace function au_gueltig(tid text) returns setof au_spiele language sql stable security definer set search_path = public as $$
  select distinct on (datum, zeit, lower(gegner)) * from au_spiele where "teamId" = tid and gegner <> '' and e is not null and datum between (now() at time zone 'Europe/Zurich')::date - 30 and (now() at time zone 'Europe/Zurich')::date + 60
  order by datum, zeit, lower(gegner), (coalesce((u ->> 'base')::numeric, 0) > 0 or u ->> 'on' = '1') desc, (variante = '') desc, geaendert desc
$$;
-- Welches Spiel zuerst: läuft gerade, dann heute, dann bis zwei Tage nach dem Spiel das letzte, dann das nächste
create or replace function au_reihe(g au_spiele) returns int language sql stable set search_path = public as $$
  select case when g.datum = d and g.u ->> 'on' = '1' and to_timestamp((g.u ->> 'at')::numeric / 1000) > now() - interval '4 hours' then 0
    when g.datum = d and coalesce((g.u ->> 'base')::numeric, 0) < coalesce((g.e ->> 'sz')::numeric, 90) then 1 when g.datum = d then 2 when g.datum between d - 2 and d - 1 then 3 when g.datum > d then 4 else 5 end
  from (select (now() at time zone 'Europe/Zurich')::date as d) x
$$;
-- stand = was das Gerät schon hat (v): ohne Änderung kommt nur die Uhrzeit zurück
create or replace function au_seite(team text, zugang text default null, spiel text default null, stand text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t au_team; g au_spiele; voll boolean; r jsonb;
begin
  select * into t from au_team where "teamId" = team and an; if not found then return null; end if;
  voll := coalesce(zugang = au_schluessel(t), false);
  select x.* into g from au_gueltig(team) x where spiel is null or x.id = spiel order by au_reihe(x), case when x.datum < (now() at time zone 'Europe/Zurich')::date then -(x.datum - date '2020-01-01') else x.datum - date '2020-01-01' end, x.zeit limit 1;
  r := jsonb_build_object('team', team, 'name', (select name from teams where id = team), 'voll', voll,
    'mehr', case when voll then '[]'::jsonb else (select coalesce(jsonb_agg(key), '[]') from jsonb_each_text(t.sicht) where value = '1') end,
    'fo', voll and t.sicht ->> 'fo' = '1', 'le', voll and t.sicht ->> 'le' = '1', 'fotos', case when voll and t.sicht ->> 'fo' = '1' then (select count(*) from au_fotos f where f."spielId" = g.id) else 0 end,
    'spiel', case when g.id is not null then au_auszug(g, t, voll) end,
    'liste', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'datum', x.datum, 'zeit', x.zeit, 'gegner', x.gegner) order by x.datum, x.zeit), '[]') from au_gueltig(team) x));
  if stand = md5(r::text) then r := '{}'; else stand := md5(r::text); end if;
  return r || jsonb_build_object('v', stand, 'jetzt', floor(extract(epoch from clock_timestamp()) * 1000));
end $$;
-- PIN prüfen, gibt den Zugang für dieses Gerät. Höchstens 20 falsche Versuche pro Stunde und 60 pro Tag und Team, schon geöffnete Geräte stört das nicht
create or replace function au_pin(team text, pin text) returns jsonb language plpgsql security definer set search_path = public as $$
declare t au_team;
begin
  select * into t from au_team where "teamId" = team and an; if not found then return jsonb_build_object('ok', false); end if;
  perform pg_advisory_xact_lock(hashtext('au_pin' || team));
  if (select count(*) filter (where zeit > now() - interval '1 hour') >= 20 or count(*) >= 60 from au_versuche v where v."teamId" = team and zeit > now() - interval '1 day') then return jsonb_build_object('ok', false, 'gesperrt', true); end if;
  if au_pin.pin is distinct from t.pin then insert into au_versuche ("teamId") values (team); return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'zugang', au_schluessel(t));
end $$;
-- Widget auf der Webseite: nur öffentliche Angaben, ohne Team alle Spiele von heute und den nächsten sieben Tagen
create or replace function au_widget(team text default null) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('jetzt', floor(extract(epoch from clock_timestamp()) * 1000), 'spiele', coalesce(jsonb_agg(jsonb_build_object('team', q.tid, 'name', q.name, 'spiel', q.a) order by q.r, q.datum, q.zeit), '[]')) from (
    select t."teamId" as tid, tm.name, x.datum, x.zeit, au_reihe(x) as r, au_auszug(x, t, false) - 'info' - 'auf' - 'tak' - 'jetzt' - 'namen' as a, row_number() over (partition by t."teamId" order by au_reihe(x), x.datum, x.zeit) as k
    from au_team t join teams tm on tm.id = t."teamId" cross join lateral au_gueltig(t."teamId") x where t.an and (au_widget.team is null or t."teamId" = au_widget.team) and au_reihe(x) < 5 and x.datum <= (now() at time zone 'Europe/Zurich')::date + 7) q where q.k = 1
$$;

-- ---------- Nur für die Edge Function «eltern» (service_role) ----------
-- Bilder, die dieser Zugang sehen darf: Fotos vom Spiel und Gesichter für «Namen lernen»
create or replace function au_bilder(team text, zugang text, spiel text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t au_team; g au_spiele;
begin
  select * into t from au_team where "teamId" = team and an; if not found or zugang is distinct from au_schluessel(t) then return null; end if;
  select * into g from au_gueltig(team) x where x.id = spiel; if not found then return null; end if;
  return jsonb_build_object('fotos', case when t.sicht ->> 'fo' = '1' then (select coalesce(jsonb_agg(pfad order by "erstelltAm" desc), '[]') from au_fotos where "spielId" = g.id) else '[]' end,
    'kinder', case when t.sicht ->> 'le' = '1' then (select coalesce(jsonb_agg(jsonb_build_object('name', x.w, 'pfad', m.foto, 'nr', t.nummern ->> m."ccId")), '[]') from jsonb_array_elements_text(g.e -> 'namen') with ordinality x(w, o)
      join mitglieder m on m."ccId" = g.e -> 'ids' ->> (x.o - 1)::int where m.foto is not null and not m."ccId" = any(t.ohne) and team = any(m."appTeams" || array(select s."teamId" from spieler s where s.id = m."ccId"))) else '[]' end);
end $$;
create or replace function au_abo(team text, zugang text, abo jsonb, weg boolean default false) returns boolean language plpgsql security definer set search_path = public as $$
declare t au_team; ep text := abo ->> 'endpoint';
begin
  if weg then delete from au_abos where endpoint = ep and "teamId" = team; return true; end if;
  select * into t from au_team where "teamId" = team and an; if not found then return false; end if;
  if coalesce(ep, '') !~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' then return false; end if;
  if t.sicht ->> 'tore' <> '2' and zugang is distinct from au_schluessel(t) then return false; end if;
  if (select count(*) from au_abos where "teamId" = team) >= 500 then return false; end if;
  insert into au_abos (endpoint, "teamId", p256dh, auth, zugang) values (ep, team, left(abo #>> '{keys,p256dh}', 200), left(abo #>> '{keys,auth}', 100), zugang)
    on conflict (endpoint, "teamId") do update set p256dh = excluded.p256dh, auth = excluded.auth, zugang = excluded.zugang, "erstelltAm" = now();
  return true;
end $$;
-- Was ist seit der letzten Mitteilung passiert? Merkt sich den Stand, damit nichts doppelt rausgeht. Nur am Spieltag
create or replace function au_melden(sid text) returns jsonb language plpgsql security definer set search_path = public as $$
declare g au_spiele; t au_team; w int; k int; alt jsonb; los boolean; aus boolean; l jsonb := '[]'; x jsonb; namen jsonb;
begin
  select * into g from au_spiele where id = sid for update; if not found then return null; end if;
  select * into t from au_team where "teamId" = g."teamId" and an; if not found or t.sicht ->> 'tore' = '0' or g.datum is distinct from (now() at time zone 'Europe/Zurich')::date or g.gegner = '' then return null; end if;
  select count(*) filter (where z ->> 'wir' = '1'), count(*) filter (where z ->> 'wir' <> '1') into w, k from jsonb_array_elements(coalesce(g.e -> 'tore', '[]')) z;
  los := coalesce((g.u ->> 'base')::numeric, 0) > 0 or coalesce(g.u ->> 'on', '0') = '1'; aus := coalesce((g.u ->> 'base')::numeric, 0) >= coalesce((g.e ->> 'sz')::numeric, 999);
  alt := coalesce(g.gemeldet, '{"los":false,"aus":false,"tore":0}');
  if los and not (alt ->> 'los')::boolean then l := l || '[{"art":"los"}]'; end if;
  if w + k > (alt ->> 'tore')::int then
    select z into x from jsonb_array_elements(g.e -> 'tore') with ordinality q(z, o) order by coalesce((z ->> 'm')::int, 999) desc, o desc limit 1;
    select coalesce(jsonb_object_agg((n.o - 1)::text, n.w), '{}') into namen from jsonb_array_elements_text(g.e -> 'namen') with ordinality n(w, o) where not coalesce(g.e -> 'ids' ->> (n.o - 1)::int, '') = any(t.ohne);
    l := l || jsonb_build_array(jsonb_build_object('art', 'tor', 'wir', x ->> 'wir' = '1', 'm', x -> 'm', 'name', namen ->> (x ->> 's')));
  end if;
  if aus and not (alt ->> 'aus')::boolean then l := l || '[{"art":"aus"}]'; end if;
  update au_spiele set gemeldet = jsonb_build_object('los', los or (alt ->> 'los')::boolean, 'aus', aus or (alt ->> 'aus')::boolean, 'tore', w + k) where id = sid;
  return jsonb_build_object('team', g."teamId", 'gegner', g.gegner, 'stand', w || ':' || k, 'neu', l, 'nam', t.sicht -> 'nam', 'tore', t.sicht -> 'tore', 'zugang', au_schluessel(t));
end $$;
-- Fotos, die weg können: 30 Tage nach dem Hochladen, oder das Spiel ist gelöscht
create or replace function au_alte_fotos() returns setof text language sql stable security definer set search_path = public as $$
  select name from storage.objects o where bucket_id = 'spielfotos' and (created_at < now() - interval '30 days' or created_at < now() - interval '1 day' and not exists (select 1 from au_fotos f where f.pfad = o.name)) limit 500
$$;
-- Täglich: alte Versuche, Spiele nach zwei Jahren, Geräte nach 400 Tagen. Fotos löscht die Edge Function 30 Tage nach dem Hochladen
create or replace function au_aufraeumen() returns void language plpgsql security definer set search_path = public as $$
begin
  delete from au_versuche where zeit < now() - interval '2 days'; delete from au_abos where "erstelltAm" < now() - interval '400 days'; delete from au_spiele where coalesce(datum, geaendert::date) < current_date - 730;
  perform net.http_post(url := 'https://sudpqpimuisvokekmdoz.supabase.co/functions/v1/eltern', headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('aktion', 'aufraeumen', 'token', (select decrypted_secret from vault.decrypted_secrets where name = 'aufraeumen_token')), timeout_milliseconds := 30000);
end $$;

do $$ declare f text; begin
  foreach f in array array['au_darf(text)', 'au_team_holen(text)', 'au_team_speichern(text, jsonb)', 'au_spiel_speichern(jsonb, timestamptz, boolean)', 'au_spiel_loeschen(text)', 'au_datei_ok(text, boolean)', 'au_foto(text, boolean)'] loop
    execute 'revoke all on function ' || f || ' from public, anon'; execute 'grant execute on function ' || f || ' to authenticated'; end loop;
  foreach f in array array['au_seite(text, text, text, text)', 'au_pin(text, text)', 'au_widget(text)'] loop
    execute 'revoke all on function ' || f || ' from public'; execute 'grant execute on function ' || f || ' to anon, authenticated'; end loop;
  foreach f in array array['au_schreibt(text)', 'au_schluessel(au_team)', 'au_auszug(au_spiele, au_team, boolean)', 'au_gueltig(text)', 'au_reihe(au_spiele)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated'; end loop;
  foreach f in array array['au_bilder(text, text, text)', 'au_abo(text, text, jsonb, boolean)', 'au_melden(text)', 'au_alte_fotos()', 'au_aufraeumen()'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated'; execute 'grant execute on function ' || f || ' to service_role'; end loop;
end $$;
do $$ begin
  if not exists (select 1 from cron.job where jobname = 'eltern-aufraeumen') then perform cron.schedule('eltern-aufraeumen', '20 3 * * *', 'select public.au_aufraeumen()'); end if;
end $$;
