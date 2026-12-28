-- Bus-Logbuch, Führerausweise und Push (2026-12-22). Ergänzt buchungen.sql.
-- Logbuch: Abfahrt und Rückgabe mit Kilometerstand (Foto Pflicht), Tank und Zustand. Führerausweis: Foto vorne und hinten, geprüft von Admin oder Geschäftsstelle.
-- Zugriff nur über die Funktionen bl_*, aw_*, push_*. Fotos liegen im privaten Bucket «bus». Fehlt der Ausweis, bleibt die Fahrt gültig, die App warnt und erinnert.
-- Versand (Push, sonst Mail) macht die Edge Function «bus», gestartet von pg_cron. Idempotent. Dieses Repo ist öffentlich: hier keine Personendaten eintragen.
create table if not exists bus_logbuch (
  id text primary key default 'bl' || replace(gen_random_uuid()::text, '-', ''),
  "buchungId" text not null references buchungen(id) on delete cascade, objekt text not null check (objekt in ('ford', 'vw')),
  art text not null check (art in ('abfahrt', 'rueckgabe')), km int not null check (km between 0 and 2000000), foto text not null,
  tank text check (tank in ('voll', 'halb', 'leer')), mangel text, "mangelFoto" text, "erledigtAm" timestamptz, "erledigtVon" text,
  "personId" text references personen(id) on delete set null, "vonMail" text, "erstelltAm" timestamptz not null default now(),
  unique ("buchungId", art), check (mangel is null or "mangelFoto" is not null));
create table if not exists fuehrerausweise (
  "personId" text primary key references personen(id) on delete cascade, vorne text, hinten text,
  status text not null default 'offen' check (status in ('offen', 'geprueft', 'zurueck', 'fehlt')), grund text,
  "eingereichtAm" timestamptz, "geprueftAm" timestamptz, "geprueftVon" text);
create table if not exists push_abos (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) < 1000), "personId" text not null references personen(id) on delete cascade,
  p256dh text not null, auth text not null, aktiv boolean not null default true, "erstelltAm" timestamptz not null default now());
create index if not exists push_abos_person on push_abos ("personId") where aktiv;
-- Jede Erinnerung geht pro Fahrt einmal raus, bei Fehlern höchstens drei Versuche
create table if not exists bus_erinnerungen (
  "buchungId" text not null references buchungen(id) on delete cascade, art text not null, versuche int not null default 1, ok boolean not null default false, "zuletztAm" timestamptz not null default now(),
  primary key ("buchungId", art));

do $$ declare t text; begin
  foreach t in array array['bus_logbuch', 'fuehrerausweise', 'push_abos', 'bus_erinnerungen'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on %I to service_role', t); end loop;
  foreach t in array array['bus_logbuch', 'fuehrerausweise'] loop
    execute format('create or replace trigger protokoll_trg after insert or update or delete on %I for each row execute function protokolliere()', t); end loop;
end $$;

-- Ausweisfotos sehen nur Admin und Geschäftsstelle (und die Person selbst)
create or replace function aw_darf() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_rolle() in ('admin', 'geschaeftsstelle'), false)
$$;
-- Wer mit einer Busfahrt zu tun hat: Team, anfragende Person, Fahrer/in, Leitung
create or replace function bl_darf(bid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_rolle(), 'shop') <> 'shop' and exists (select 1 from buchungen b where b.id = bid and b.art = 'bus'
    and (bu_darf('bus') or b."teamId" in (select app_teams()) or b."personId" = app_person() or b."fahrerId" = app_person()))
$$;
-- Dateien: logbuch/<Buchung>/<Datei> und ausweis/<Person>/<Datei>. Schreiben nur mit eigenem Zugang, nicht in der Vorschau «Ansicht als»
create or replace function bus_datei_ok(pfad text, schreiben boolean) returns boolean language sql stable security definer set search_path = public as $$
  select case split_part(pfad, '/', 1)
    when 'logbuch' then bl_darf(split_part(pfad, '/', 2))
    when 'ausweis' then coalesce(split_part(pfad, '/', 2) = app_person(), false) or (not schreiben and aw_darf())
    else false end and (not schreiben or lower(app_email()) is not distinct from lower(auth.jwt() ->> 'email'))
$$;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('bus', 'bus', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']) on conflict (id) do nothing;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'bus_lesen') then
    create policy bus_lesen on storage.objects for select to authenticated using (bucket_id = 'bus' and public.bus_datei_ok(name, false)); end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'bus_hochladen') then
    create policy bus_hochladen on storage.objects for insert to authenticated with check (bucket_id = 'bus' and public.bus_datei_ok(name, true)); end if;
end $$;

-- Alles für die App in einem Aufruf: Logbuch der sichtbaren Fahrten, offene Mängel, eigener Ausweis, Ausweis-Stand der Fahrer/innen
create or replace function bl_liste() returns json language plpgsql stable security definer set search_path = public as $$
declare db boolean := bu_darf('bus'); pr boolean := aw_darf(); ich text := app_person();
begin
  if coalesce(app_rolle(), 'shop') = 'shop' then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return json_build_object('leitung', db, 'pruefen', pr,
    'logbuch', coalesce((select json_agg(json_build_object('id', l.id, 'bid', l."buchungId", 'art', l.art, 'km', l.km, 'foto', l.foto, 'tank', l.tank, 'mangel', l.mangel, 'mangelFoto', l."mangelFoto", 'erledigtAm', l."erledigtAm", 'am', l."erstelltAm",
        'von', nullif(trim(concat_ws(' ', p.vorname, p.nachname)), '')) order by l."erstelltAm") from bus_logbuch l left join personen p on p.id = l."personId" where l."erstelltAm" > now() - interval '400 days' and bl_darf(l."buchungId")), '[]'),
    'fahrten', case when db then coalesce((select json_agg(x order by x.von desc) from (select b.id, b.objekt, b.von, b.bis, b."teamId", b.gegner, b.ort, b.zweck, b."fahrerId", coalesce(nullif(trim(concat_ws(' ', f.vorname, f.nachname)), ''), b."fahrerText") as fahrer
        from buchungen b left join personen f on f.id = b."fahrerId" where b.art = 'bus' and b.status = 'bestaetigt' and b.von < now() and b.von > now() - interval '400 days' order by b.von desc limit 300) x), '[]') end,
    'maengel', coalesce((select json_agg(json_build_object('objekt', objekt, 'text', mangel, 'am', "erstelltAm") order by "erstelltAm") from bus_logbuch where mangel is not null and "erledigtAm" is null), '[]'),
    'km', coalesce((select json_object_agg(objekt, km) from (select distinct on (objekt) objekt, km from bus_logbuch order by objekt, "erstelltAm" desc) k), '{}'),
    'ausweis', (select json_build_object('status', status, 'grund', grund, 'vorne', vorne, 'hinten', hinten, 'eingereichtAm', "eingereichtAm", 'geprueftAm', "geprueftAm") from fuehrerausweise where "personId" = ich),
    -- Stand pro Fahrt, für alle, die mit der Fahrt zu tun haben
    'stand', coalesce((select json_object_agg(b.id, case when b."fahrerId" is null then 'extern' else coalesce(a.status, 'fehlt') end) from buchungen b left join fuehrerausweise a on a."personId" = b."fahrerId"
        where b.art = 'bus' and b.status in ('angefragt', 'bestaetigt') and b.bis > now() - interval '8 days' and bl_darf(b.id)), '{}'),
    'fahrer', (select coalesce(json_agg(distinct b.id), '[]') from buchungen b where b.art = 'bus' and b."fahrerId" = ich and b.status in ('angefragt', 'bestaetigt') and b.bis > now() - interval '8 days'),
    'ausweise', case when db then coalesce((select json_agg(json_build_object('personId', p.id, 'name', concat_ws(' ', p.vorname, p.nachname), 'status', coalesce(a.status, 'fehlt'), 'geprueftAm', a."geprueftAm", 'grund', a.grund,
        'vorne', case when pr then a.vorne end, 'hinten', case when pr then a.hinten end, 'bid', n.id, 'von', n.von, 'objekt', n.objekt, 'teamId', n."teamId") order by n.von nulls last, p.nachname)
        from personen p left join fuehrerausweise a on a."personId" = p.id
        left join lateral (select b.id, b.von, b.objekt, b."teamId" from buchungen b where b."fahrerId" = p.id and b.art = 'bus' and b.status in ('angefragt', 'bestaetigt') and b.bis > now() order by b.von limit 1) n on true
        where n.id is not null or a.status in ('offen', 'geprueft', 'zurueck')), '[]') end,
    'push', (select decrypted_secret from vault.decrypted_secrets where name = 'push_oeffentlich'));
end $$;

create or replace function bl_eintragen(bid text, d jsonb) returns text language plpgsql security definer set search_path = public as $$
declare b buchungen; a text := d ->> 'art'; k int; m text := left(nullif(trim(d ->> 'mangel'), ''), 500); mf text := nullif(d ->> 'mangelFoto', ''); ab int; neu text; p text := 'logbuch/' || bid || '/';
begin
  perform bu_schreibt();
  if not bl_darf(bid) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  select * into b from buchungen where id = bid for update;
  if b.status <> 'bestaetigt' then raise exception 'Diese Fahrt ist nicht bestätigt'; end if;
  if a is null or a not in ('abfahrt', 'rueckgabe') then raise exception 'Abfahrt oder Rückgabe wählen'; end if;
  if now() < date_trunc('day', b.von at time zone 'Europe/Zurich') at time zone 'Europe/Zurich' then raise exception 'Das Logbuch geht erst am Tag der Fahrt auf'; end if;
  if coalesce(d ->> 'km', '') !~ '^\d{1,7}$' then raise exception 'Kilometerstand eingeben'; end if;
  k := (d ->> 'km')::int;
  if not starts_with(coalesce(d ->> 'foto', ''), p) then raise exception 'Foto vom Kilometerstand fehlt'; end if;
  if m is not null and not starts_with(coalesce(mf, ''), p) then raise exception 'Bei einem Mangel braucht es ein Foto'; end if;
  if (d ->> 'zustand') is distinct from (case when m is null then 'ok' else 'mangel' end) then raise exception 'Bitte den Zustand wählen und einen Mangel beschreiben'; end if;
  if a = 'rueckgabe' then
    if coalesce(d ->> 'tank', '') not in ('voll', 'halb', 'leer') then raise exception 'Tank wählen'; end if;
    select km into ab from bus_logbuch where "buchungId" = bid and art = 'abfahrt';
    if k < ab then raise exception 'Der Kilometerstand ist tiefer als bei der Abfahrt (% km)', ab; end if;
  elsif exists (select 1 from bus_logbuch where "buchungId" = bid and art = 'rueckgabe') then raise exception 'Die Rückgabe ist schon erfasst'; end if;
  insert into bus_logbuch ("buchungId", objekt, art, km, foto, tank, mangel, "mangelFoto", "personId", "vonMail")
    values (bid, b.objekt, a, k, d ->> 'foto', case when a = 'rueckgabe' then d ->> 'tank' end, m, case when m is not null then mf end, app_person(), lower(app_email())) returning id into neu;
  return neu;
exception when unique_violation then raise exception 'Das ist schon erfasst';
end $$;
-- Falscher Kilometerstand: Leitung korrigiert die Zahl, das Foto bleibt
create or replace function bl_km(lid text, km int) returns void language plpgsql security definer set search_path = public as $$
begin
  perform bu_schreibt(); if not bu_darf('bus') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if bl_km.km is null or bl_km.km not between 0 and 2000000 then raise exception 'Kilometerstand eingeben'; end if;
  if exists (select 1 from bus_logbuch l join bus_logbuch x on x."buchungId" = l."buchungId" and x.id <> l.id where l.id = lid and case l.art when 'abfahrt' then bl_km.km > x.km else bl_km.km < x.km end) then
    raise exception 'Bei der Rückgabe kann der Kilometerstand nicht tiefer sein als bei der Abfahrt'; end if;
  update bus_logbuch l set km = bl_km.km where l.id = lid;
end $$;
create or replace function bl_mangel(lid text, erledigt boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  perform bu_schreibt(); if not bu_darf('bus') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  update bus_logbuch set "erledigtAm" = case when erledigt then now() end, "erledigtVon" = case when erledigt then lower(app_email()) end where id = lid and mangel is not null;
end $$;

create or replace function aw_einreichen(vorne text, hinten text) returns void language plpgsql security definer set search_path = public as $$
declare ich text := app_person(); p text := 'ausweis/' || app_person() || '/';
begin
  perform bu_schreibt(); if ich is null then raise exception 'Dein Zugang ist mit keiner Person verknüpft'; end if;
  if not starts_with(coalesce(aw_einreichen.vorne, ''), p) or not starts_with(coalesce(aw_einreichen.hinten, ''), p) then raise exception 'Es braucht ein Foto der Vorderseite und der Rückseite'; end if;
  insert into fuehrerausweise as f ("personId", vorne, hinten, status, "eingereichtAm") values (ich, aw_einreichen.vorne, aw_einreichen.hinten, 'offen', now())
    on conflict ("personId") do update set vorne = excluded.vorne, hinten = excluded.hinten, status = 'offen', grund = null, "eingereichtAm" = now(), "geprueftAm" = null, "geprueftVon" = null;
end $$;
-- Busfahrten, die das Team bezahlt (Testspiel, Anlass, Trainingslager), mit Kilometern aus dem Logbuch. Den Betrag rechnet die App. Leitung und Vorstand sehen alle, Trainer ihre Teams.
create or replace function bus_kosten(von date, bis date) returns json language plpgsql stable security definer set search_path = public as $$
declare alle boolean := coalesce(app_rolle() in ('admin', 'sportchef', 'vorstand', 'geschaeftsstelle'), false);
begin
  if coalesce(app_rolle(), 'shop') = 'shop' then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return coalesce((select json_agg(json_build_object('id', b.id, 'teamId', b."teamId", 'von', b.von, 'zweck', b.zweck, 'gegner', b.gegner, 'ort', b.ort, 'kmPlan', b."kmPlan", 'km', r.km - a.km) order by b.von)
    from buchungen b left join bus_logbuch a on a."buchungId" = b.id and a.art = 'abfahrt' left join bus_logbuch r on r."buchungId" = b.id and r.art = 'rueckgabe'
    where b.art = 'bus' and b.status in ('angefragt', 'bestaetigt') and b.zweck in ('testspiel', 'anlass', 'trainingslager') and b."teamId" is not null
      and (b.von at time zone 'Europe/Zurich')::date between bus_kosten.von and bus_kosten.bis and (alle or b."teamId" in (select app_teams()))), '[]'::json);
end $$;

-- Fotos zurückziehen: Die Dateien löscht die Edge Function «bus»
create or replace function aw_loeschen() returns void language plpgsql security definer set search_path = public as $$
begin
  perform bu_schreibt();
  update fuehrerausweise set vorne = null, hinten = null, status = 'fehlt', grund = null, "geprueftAm" = null, "geprueftVon" = null where "personId" = app_person();
end $$;
create or replace function aw_entscheiden(pid text, ja boolean, grund text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  perform bu_schreibt(); if not aw_darf() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if ja is null then raise exception 'Entscheid fehlt'; end if;
  if not ja and coalesce(trim(aw_entscheiden.grund), '') = '' then raise exception 'Bitte einen Grund angeben'; end if;
  update fuehrerausweise f set status = case when ja then 'geprueft' else 'zurueck' end, grund = case when not ja then left(trim(aw_entscheiden.grund), 300) end, "geprueftAm" = now(), "geprueftVon" = lower(app_email())
    where f."personId" = pid and f.vorne is not null and f.status in ('offen', 'geprueft', 'zurueck');
  if not found then raise exception 'Kein Ausweis zum Prüfen'; end if;
end $$;

create or replace function push_an(d jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  perform bu_schreibt(); if app_person() is null then raise exception 'Dein Zugang ist mit keiner Person verknüpft'; end if;
  if coalesce(d ->> 'endpoint', '') !~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' then raise exception 'Dieser Browser wird nicht unterstützt'; end if;
  if (select count(*) from push_abos where "personId" = app_person() and aktiv) >= 10 then update push_abos set aktiv = false where endpoint = (select endpoint from push_abos where "personId" = app_person() and aktiv order by "erstelltAm" limit 1); end if;
  insert into push_abos (endpoint, "personId", p256dh, auth) values (d ->> 'endpoint', app_person(), left(d #>> '{keys,p256dh}', 200), left(d #>> '{keys,auth}', 100))
    on conflict (endpoint) do update set "personId" = excluded."personId", p256dh = excluded.p256dh, auth = excluded.auth, aktiv = true, "erstelltAm" = now();
end $$;
create or replace function push_aus(adresse text) returns void language sql security definer set search_path = public as $$
  update push_abos set aktiv = false where endpoint = adresse and "personId" = app_person()
$$;

-- ---------- Nur für die Edge Function «bus» (service_role) ----------
-- Schlüsselpaar für Push: Die Edge Function erzeugt es beim ersten Lauf, es liegt nur im Vault
create or replace function push_schluessel(oeffentlich text default null, privat text default null) returns json language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('push_schluessel'));
  if oeffentlich is not null and privat is not null and not exists (select 1 from vault.secrets where name in ('push_oeffentlich', 'push_privat')) then
    perform vault.create_secret(oeffentlich, 'push_oeffentlich', 'Push (VAPID), öffentlicher Teil'); perform vault.create_secret(privat, 'push_privat', 'Push (VAPID), geheimer Teil');
  end if;
  return (select json_object_agg(name, decrypted_secret) from vault.decrypted_secrets where name in ('push_oeffentlich', 'push_privat'));
end $$;
-- Fällige Erinnerungen: am Miettag 2 Stunden vor Abfahrt (nicht vor 07:00, ausser die Fahrt beginnt früher), bei der Rückgabezeit, am nächsten Morgen um 08:00;
-- fehlt der Ausweis: 7 Tage und 1 Tag vorher um 09:00. Nach 12 Stunden verfällt eine Erinnerung.
create or replace function bl_faellig() returns table (bid text, art text) language sql stable security definer set search_path = public as $$
  with f as (select b.id, b.von, b.bis, b.von at time zone 'Europe/Zurich' as v, b.bis at time zone 'Europe/Zurich' as r, coalesce(a.status, 'fehlt') as aw, b."fahrerId",
      exists (select 1 from bus_logbuch l where l."buchungId" = b.id and l.art = 'abfahrt') as ab, exists (select 1 from bus_logbuch l where l."buchungId" = b.id and l.art = 'rueckgabe') as rue
    from buchungen b left join fuehrerausweise a on a."personId" = b."fahrerId" where b.art = 'bus' and b.status = 'bestaetigt' and b.bis > now() - interval '3 days' and b.von < now() + interval '9 days'),
  z as (select id, 'abfahrt' as art, case when v - interval '2 hours' >= date_trunc('day', v) + interval '7 hours' then v - interval '2 hours' else least(date_trunc('day', v) + interval '7 hours', v - interval '1 hour') end as wann from f where not ab and not rue
    union all select id, 'rueckgabe', r from f where not rue
    union all select id, 'nachfrage', date_trunc('day', r) + interval '32 hours' from f where not rue
    union all select id, 'ausweis7', date_trunc('day', v) - interval '7 days' + interval '9 hours' from f where "fahrerId" is not null and aw in ('fehlt', 'zurueck') and von > now()
    union all select id, 'ausweis1', date_trunc('day', v) - interval '1 day' + interval '9 hours' from f where "fahrerId" is not null and aw in ('fehlt', 'zurueck') and von > now())
  select z.id, z.art from z left join bus_erinnerungen e on e."buchungId" = z.id and e.art = z.art
  where now() at time zone 'Europe/Zurich' between z.wann and z.wann + interval '12 hours' and (e.art is null or (not e.ok and e.versuche < 3 and e."zuletztAm" < now() - interval '9 minutes'))
$$;
-- Fällige Erinnerungen reservieren, damit sie nie doppelt rausgehen
create or replace function bl_holen() returns table (bid text, art text) language sql security definer set search_path = public as $$
  insert into bus_erinnerungen as e ("buchungId", art) select f.bid, f.art from bl_faellig() f
  on conflict ("buchungId", art) do update set versuche = e.versuche + 1, "zuletztAm" = now() where not e.ok returning e."buchungId", e.art
$$;
-- pg_cron alle 10 Minuten: ruft die Edge Function nur, wenn etwas fällig ist. Schlüssel wie bei datenschutz-dateien (aufraeumen_ok)
create or replace function bl_tick(was text default 'faellig') returns void language plpgsql security definer set search_path = public as $$
begin
  if was = 'faellig' and not exists (select 1 from bl_faellig()) then return; end if;
  perform net.http_post(url := 'https://sudpqpimuisvokekmdoz.supabase.co/functions/v1/bus', headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('aktion', was, 'token', (select decrypted_secret from vault.decrypted_secrets where name = 'aufraeumen_token')), timeout_milliseconds := 30000);
end $$;

do $$ declare f text; begin
  foreach f in array array['aw_darf()', 'bl_darf(text)', 'bus_datei_ok(text, boolean)', 'bl_liste()', 'bus_kosten(date, date)', 'bl_eintragen(text, jsonb)', 'bl_km(text, int)', 'bl_mangel(text, boolean)', 'aw_einreichen(text, text)', 'aw_loeschen()', 'aw_entscheiden(text, boolean, text)', 'push_an(jsonb)', 'push_aus(text)'] loop
    execute 'revoke all on function ' || f || ' from public, anon'; execute 'grant execute on function ' || f || ' to authenticated'; end loop;
  foreach f in array array['push_schluessel(text, text)', 'bl_faellig()', 'bl_holen()', 'bl_tick(text)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated'; execute 'grant execute on function ' || f || ' to service_role'; end loop;
end $$;
-- Erst einschalten, wenn die Edge Function «bus» läuft:
-- select cron.schedule('bus-erinnerungen', '*/10 * * * *', $$select public.bl_tick()$$);
-- select cron.schedule('bus-aufraeumen', '30 2 * * *', $$select public.bl_tick('aufraeumen')$$);
-- Kontrolle: sollte 4 zeigen
select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('bus_logbuch', 'fuehrerausweise', 'push_abos', 'bus_erinnerungen');
