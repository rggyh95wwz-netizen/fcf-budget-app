-- Angebote mit Startcode (2026-12-22): Kurse und Anlässe auf der Vereins-Webseite. Bezahlt wird mit einem Startcode, angemeldet wird im Sportmember-Event.
-- Zugriff nur über die Funktionen ang_*: Leitung (Admin, Geschäftsstelle, Sportchef) pflegt Angebote, die Rolle «shop» verkauft Codes.
-- Ein verkaufter Code belegt sofort einen Platz, es gibt nie mehr gültige Codes als Plätze. Jeder Code gilt einmal.
-- angebote_web() und startcode_einloesen() sind öffentlich (Widget angebote-widget.js). Den Link zu Sportmember gibt nur startcode_einloesen() mit gültigem Code heraus.
-- Idempotent. Dieses Repo ist öffentlich: hier keine Personendaten und keine Links zu Gratis-Tickets eintragen.
create table if not exists angebote (
  id text primary key default 'an' || replace(gen_random_uuid()::text, '-', ''),
  titel text not null, beschreibung text,
  von date not null, bis date not null, zeit text, ort text, fuer text,   -- zeit, fuer: freier Text, zum Beispiel «Mittwoch 14 bis 15:30» und «Jahrgang 2014 bis 2019»
  preis numeric not null default 0 check (preis >= 0),
  plaetze int not null check (plaetze between 1 and 1000),
  vergeben int not null default 0 check (vergeben >= 0),                  -- Plätze ohne Startcode, zum Beispiel direkt in Sportmember angemeldet
  anmeldeschluss date, "verkaufText" text, kontakt text,
  "smLink" text,                                                          -- Anmeldung mit dem Ticket CHF 0 in Sportmember, nie öffentlich
  aktiv boolean not null default false,
  "erstelltAm" timestamptz not null default now(), "erstelltVon" text,
  check (bis >= von), check (vergeben <= plaetze));
create table if not exists startcodes (
  id text primary key default 'sc' || replace(gen_random_uuid()::text, '-', ''),
  "angebotId" text not null references angebote(id) on delete restrict,
  code text not null unique,
  stelle text not null check (stelle in ('online', 'sportshop', 'beizli', 'geschaeftsstelle')),
  zahlart text not null check (zahlart in ('twint', 'bar', 'karte', 'gratis')),
  betrag numeric not null check (betrag >= 0),
  status text not null default 'verkauft' check (status in ('verkauft', 'eingeloest', 'storniert')),
  "verkauftAm" timestamptz not null default now(), "verkauftVon" text,
  kind text, "eingeloestAm" timestamptz,                                  -- Name des Kindes, wird 90 Tage nach dem Angebot gelöscht
  grund text, "storniertAm" timestamptz, "storniertVon" text);
create index if not exists startcodes_angebot on startcodes ("angebotId");

do $$ declare t text; begin
  foreach t in array array['angebote', 'startcodes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('create or replace trigger protokoll_trg after insert or update or delete on %I for each row execute function protokolliere()', t);
  end loop; end $$;

create or replace function ang_verkauft() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_rolle() = 'shop' or ist_leitung(), false)
$$;
-- Schreiben nur mit eigenem Zugang, nicht in der Vorschau «Ansicht als»
create or replace function ang_schreibt(nur_leitung boolean) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not (case when nur_leitung then coalesce(ist_leitung(), false) else ang_verkauft() end) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if lower(app_email()) is distinct from lower(auth.jwt() ->> 'email') then raise exception 'In der Vorschau kann nichts geändert werden' using errcode = '42501'; end if;
end $$;
create or replace function ang_frei(aid text) returns int language sql stable security definer set search_path = public as $$
  select greatest(a.plaetze - a.vergeben - (select count(*) from startcodes c where c."angebotId" = a.id and c.status <> 'storniert'), 0)::int from angebote a where a.id = aid
$$;

-- Leitung sieht alles, der Shop nur aktive Angebote und die eigenen Verkäufe, ohne Namen der Kinder
create or replace function ang_liste() returns json language plpgsql stable security definer set search_path = public as $$
declare lt boolean := coalesce(ist_leitung(), false); ich text := lower(app_email()); heute date := (now() at time zone 'Europe/Zurich')::date;
begin
  if not ang_verkauft() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return json_build_object('leitung', lt,
    'angebote', coalesce((select json_agg(json_build_object('id', a.id, 'titel', a.titel, 'beschreibung', a.beschreibung, 'von', a.von, 'bis', a.bis, 'zeit', a.zeit, 'ort', a.ort, 'fuer', a.fuer,
        'preis', a.preis, 'plaetze', a.plaetze, 'vergeben', a.vergeben, 'frei', ang_frei(a.id), 'anmeldeschluss', a.anmeldeschluss, 'verkaufText', a."verkaufText", 'kontakt', a.kontakt, 'aktiv', a.aktiv,
        'smLink', case when lt then a."smLink" end) order by a.von, a.titel)
      from angebote a where lt or (a.aktiv and a.bis >= heute)), '[]'::json),
    'codes', coalesce((select json_agg(json_build_object('id', c.id, 'angebotId', c."angebotId", 'code', c.code, 'stelle', c.stelle, 'zahlart', c.zahlart, 'betrag', c.betrag, 'status', c.status,
        'verkauftAm', c."verkauftAm", 'verkauftVon', case when lt then c."verkauftVon" end, 'kind', case when lt then c.kind end, 'eingeloestAm', c."eingeloestAm", 'grund', c.grund) order by c."verkauftAm" desc)
      from startcodes c where lt or (c."verkauftVon" = ich and c."verkauftAm" > now() - interval '30 days')), '[]'::json));
end $$;

create or replace function ang_speichern(d jsonb) returns text language plpgsql security definer set search_path = public as $$
declare a angebote; alt angebote; belegt int := 0; txt text;
begin
  perform ang_schreibt(true);
  if nullif(d ->> 'id', '') is not null then
    select * into alt from angebote where id = d ->> 'id' for update; if alt.id is null then raise exception 'Angebot nicht gefunden'; end if;
    select count(*) into belegt from startcodes where "angebotId" = alt.id and status <> 'storniert';
  end if;
  a.titel := left(nullif(trim(d ->> 'titel'), ''), 120); if a.titel is null then raise exception 'Titel angeben'; end if;
  a.von := nullif(d ->> 'von', '')::date; a.bis := coalesce(nullif(d ->> 'bis', '')::date, a.von);
  if a.von is null then raise exception 'Datum angeben'; end if; if a.bis < a.von then raise exception 'Das Ende liegt vor dem Beginn'; end if;
  a.anmeldeschluss := nullif(d ->> 'anmeldeschluss', '')::date;
  a.preis := round(coalesce(nullif(d ->> 'preis', '')::numeric, 0), 2); if a.preis < 0 or a.preis > 10000 then raise exception 'Preis prüfen'; end if;
  a.plaetze := nullif(d ->> 'plaetze', '')::int; a.vergeben := coalesce(nullif(d ->> 'vergeben', '')::int, 0);
  if a.plaetze is null or a.plaetze not between 1 and 1000 then raise exception 'Anzahl Plätze angeben (1 bis 1000)'; end if;
  if a.vergeben < 0 then raise exception 'Vergebene Plätze prüfen'; end if;
  if a.plaetze < a.vergeben + belegt then raise exception 'Es sind schon % Plätze vergeben', a.vergeben + belegt; end if;
  txt := nullif(trim(d ->> 'smLink'), '');
  if txt is not null and txt !~ '^https://(www\.)?(sportmember\.ch|holdsport\.dk|holdsport\.net)/[A-Za-z0-9/_?=&%.-]+$' then raise exception 'Der Link muss zu Sportmember führen'; end if;
  a."smLink" := left(txt, 500); a.aktiv := coalesce((d ->> 'aktiv')::boolean, false);
  if a.aktiv and a."smLink" is null then raise exception 'Für die Webseite braucht es den Link zur Anmeldung in Sportmember'; end if;
  if alt.id is null then
    insert into angebote (titel, beschreibung, von, bis, zeit, ort, fuer, preis, plaetze, vergeben, anmeldeschluss, "verkaufText", kontakt, "smLink", aktiv, "erstelltVon")
    values (a.titel, left(nullif(trim(d ->> 'beschreibung'), ''), 2000), a.von, a.bis, left(nullif(trim(d ->> 'zeit'), ''), 120), left(nullif(trim(d ->> 'ort'), ''), 120), left(nullif(trim(d ->> 'fuer'), ''), 120),
      a.preis, a.plaetze, a.vergeben, a.anmeldeschluss, left(nullif(trim(d ->> 'verkaufText'), ''), 300), left(nullif(trim(d ->> 'kontakt'), ''), 120), a."smLink", a.aktiv, lower(app_email()))
    returning id into a.id;
  else
    a.id := alt.id;
    update angebote set titel = a.titel, beschreibung = left(nullif(trim(d ->> 'beschreibung'), ''), 2000), von = a.von, bis = a.bis, zeit = left(nullif(trim(d ->> 'zeit'), ''), 120), ort = left(nullif(trim(d ->> 'ort'), ''), 120),
      fuer = left(nullif(trim(d ->> 'fuer'), ''), 120), preis = a.preis, plaetze = a.plaetze, vergeben = a.vergeben, anmeldeschluss = a.anmeldeschluss, "verkaufText" = left(nullif(trim(d ->> 'verkaufText'), ''), 300),
      kontakt = left(nullif(trim(d ->> 'kontakt'), ''), 120), "smLink" = a."smLink", aktiv = a.aktiv where id = a.id;
  end if;
  return a.id;
end $$;

-- 8 zufällige Zeichen ohne 0, 1, I und O, rund eine Billion Möglichkeiten
create or replace function ang_code() returns text language plpgsql volatile set search_path = public as $$
declare abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := uuid_send(gen_random_uuid()); r text := ''; i int;
begin
  foreach i in array array[0, 1, 2, 3, 9, 10, 11, 12] loop r := r || substr(abc, get_byte(b, i) % 32 + 1, 1); end loop;
  return 'FCF-' || left(r, 4) || '-' || right(r, 4);
end $$;
-- Verkauf vor Ort. Die Zeile des Angebots bleibt gesperrt, so gibt es auch bei gleichzeitigem Verkauf nie zu viele Codes.
create or replace function ang_verkaufen(aid text, stelle text, zahlart text) returns json language plpgsql security definer set search_path = public as $$
declare a angebote; c startcodes;
begin
  perform ang_schreibt(false);
  select * into a from angebote where id = aid for update; if a.id is null then raise exception 'Angebot nicht gefunden'; end if;
  if not a.aktiv then raise exception 'Dieses Angebot ist nicht aktiv'; end if;
  if a.bis < (now() at time zone 'Europe/Zurich')::date then raise exception 'Dieses Angebot ist vorbei'; end if;
  if ang_verkaufen.stelle is null or ang_verkaufen.stelle not in ('sportshop', 'beizli', 'geschaeftsstelle') then raise exception 'Verkaufsstelle wählen'; end if;
  if ang_verkaufen.zahlart is null or ang_verkaufen.zahlart not in ('twint', 'bar', 'karte', 'gratis') then raise exception 'Zahlart wählen'; end if;
  if ang_verkaufen.zahlart = 'gratis' and a.preis > 0 and not coalesce(ist_leitung(), false) then raise exception 'Gratis-Codes gibt nur die Leitung heraus' using errcode = '42501'; end if;
  if ang_frei(aid) < 1 then raise exception 'Ausgebucht, es gibt keinen freien Platz mehr'; end if;
  insert into startcodes ("angebotId", code, stelle, zahlart, betrag, "verkauftVon")
  values (aid, ang_code(), ang_verkaufen.stelle, ang_verkaufen.zahlart, case when ang_verkaufen.zahlart = 'gratis' then 0 else a.preis end, lower(app_email())) returning * into c;
  return json_build_object('id', c.id, 'code', c.code, 'betrag', c.betrag, 'frei', ang_frei(aid));
end $$;
-- Stornieren macht den Platz wieder frei. Der Shop darf eigene, noch nicht eingelöste Codes vom gleichen Tag stornieren, sonst nur die Leitung.
create or replace function ang_stornieren(cid text, grund text) returns void language plpgsql security definer set search_path = public as $$
declare c startcodes;
begin
  perform ang_schreibt(false);
  select * into c from startcodes where id = cid for update; if c.id is null then raise exception 'Code nicht gefunden'; end if;
  if not coalesce(ist_leitung(), false) and not (c."verkauftVon" = lower(app_email()) and c.status = 'verkauft' and (c."verkauftAm" at time zone 'Europe/Zurich')::date = (now() at time zone 'Europe/Zurich')::date) then
    raise exception 'Diesen Code kann nur die Leitung stornieren' using errcode = '42501'; end if;
  if c.status = 'storniert' then raise exception 'Der Code ist schon storniert'; end if;
  if coalesce(trim(ang_stornieren.grund), '') = '' then raise exception 'Bitte einen Grund angeben'; end if;
  update startcodes set status = 'storniert', grund = left(trim(ang_stornieren.grund), 300), "storniertAm" = now(), "storniertVon" = lower(app_email()) where id = cid;
end $$;

-- Öffentlich: offene Angebote mit freien Plätzen, ohne Personen und ohne Link zu Sportmember
create or replace function angebote_web() returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', a.id, 'titel', a.titel, 'beschreibung', a.beschreibung, 'von', a.von, 'bis', a.bis, 'zeit', a.zeit, 'ort', a.ort, 'fuer', a.fuer, 'preis', a.preis,
    'frei', ang_frei(a.id), 'anmeldeschluss', a.anmeldeschluss, 'zu', coalesce(a.anmeldeschluss < h.heute, false), 'verkaufText', a."verkaufText", 'kontakt', a.kontakt) order by a.von, a.titel), '[]'::json)
  from angebote a, (select (now() at time zone 'Europe/Zurich')::date as heute) h where a.aktiv and a.bis >= h.heute
$$;
-- Öffentlich: Code prüfen, einlösen und erst dann den Link zur Anmeldung zurückgeben.
-- Wer die Seite verliert, kommt mit demselben Code und demselben Namen nochmals zum Link. Antwort bei Fehlern absichtlich knapp.
create or replace function startcode_einloesen(aid text, p_code text, p_kind text) returns json language plpgsql volatile security definer set search_path = public as $$
declare a angebote; c startcodes; k text := left(regexp_replace(trim(coalesce(p_kind, '')), '\s+', ' ', 'g'), 80); roh text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
begin
  if length(k) < 3 or position(' ' in k) = 0 then return json_build_object('ok', false, 'text', 'Bitte Vorname und Nachname des Kindes angeben.'); end if;
  if left(roh, 3) = 'FCF' and length(roh) = 11 then roh := substr(roh, 4); end if;
  if length(roh) <> 8 then return json_build_object('ok', false, 'text', 'Dieser Code ist nicht gültig. Bitte nochmals prüfen.'); end if;
  select * into a from angebote where id = aid and aktiv and bis >= (now() at time zone 'Europe/Zurich')::date;
  if a.id is null or a."smLink" is null then return json_build_object('ok', false, 'text', 'Dieses Angebot ist nicht mehr offen.'); end if;
  select * into c from startcodes where code = 'FCF-' || left(roh, 4) || '-' || right(roh, 4) for update;
  if c.id is null or c.status = 'storniert' then return json_build_object('ok', false, 'text', 'Dieser Code ist nicht gültig. Bitte nochmals prüfen.'); end if;
  if c."angebotId" <> aid then return json_build_object('ok', false, 'text', 'Dieser Code gehört zu einem anderen Angebot.'); end if;
  if c.status = 'eingeloest' then
    if lower(coalesce(c.kind, '')) <> lower(k) then return json_build_object('ok', false, 'text', 'Dieser Code wurde schon benutzt. Jeder Code gilt für ein Kind.'); end if;
    return json_build_object('ok', true, 'link', a."smLink", 'nochmals', true);
  end if;
  update startcodes set status = 'eingeloest', kind = k, "eingeloestAm" = now() where id = c.id;
  return json_build_object('ok', true, 'link', a."smLink", 'nochmals', false);
end $$;

-- Datenschutz: Namen der Kinder 90 Tage nach dem Angebot löschen, jede Nacht
create or replace function ang_aufraeumen() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update startcodes c set kind = null from angebote a where a.id = c."angebotId" and a.bis < current_date - 90 and c.kind is not null;
  get diagnostics n = row_count; return n;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('angebote-aufraeumen', '45 2 * * *', 'select public.ang_aufraeumen()'); end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['ang_liste()', 'ang_speichern(jsonb)', 'ang_verkaufen(text, text, text)', 'ang_stornieren(text, text)'] loop
    execute 'revoke all on function ' || f || ' from public, anon'; execute 'grant execute on function ' || f || ' to authenticated'; end loop;
  foreach f in array array['ang_verkauft()', 'ang_schreibt(boolean)', 'ang_frei(text)', 'ang_code()', 'ang_aufraeumen()'] loop execute 'revoke all on function ' || f || ' from public, anon, authenticated'; end loop;
  foreach f in array array['angebote_web()', 'startcode_einloesen(text, text, text)'] loop
    execute 'revoke all on function ' || f || ' from public'; execute 'grant execute on function ' || f || ' to anon, authenticated'; end loop;
end $$;
-- Nächtliche Sicherung (service_role) liest nur diese Spalten, bewusst ohne den Namen des Kindes
grant select on angebote to service_role;
grant select (id, "angebotId", code, stelle, zahlart, betrag, status, "verkauftAm", "verkauftVon", "eingeloestAm", grund, "storniertAm", "storniertVon") on startcodes to service_role;
-- Kontrolle: sollte 2 zeigen
select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('angebote', 'startcodes');
