-- Fussball für Alle (2026-12-23): offene Nachmittage für Kinder, die noch nicht im Verein sind. Eigene Seite für Eltern: fussball.html, Widget: fussball-widget.js, Push: functions/fussball.
-- Eltern melden sich mit einem Einmalcode per E-Mail an (Supabase Auth). Sie haben KEINE Rolle in FCF Staff und erreichen nur die Funktionen mit ff_ich(), immer nur die eigene Familie.
-- Zugriff nur über Funktionen, die Tabellen sind für den Browser gesperrt. Leitung (Admin, Sportchef, Geschäftsstelle) pflegt Termine, Trainer sagen zu, die Rolle «shop» verkauft Karten.
-- Plätze = zugesagte Trainer × Kinder pro Trainer. Eine Karte trägt ihr Guthaben selber (rest), jede Anmeldung merkt sich die Karte, so stimmt auch die Rückgabe.
-- Kurse (ff_kurse): eine Serie von Terminen für bestimmte Jahrgänge. art «einzeln» = Anmeldung pro Nachmittag mit Guthaben, «ganz» = Anmeldung für alle Termine zusammen, bezahlt mit gleich vielen Bällen aus dem Guthaben (1 Ball = 1 Termin).
-- Idempotent. Dieses Repo ist öffentlich: hier keine Personendaten eintragen.
create table if not exists ff_einstellung (
  id int primary key default 1 check (id = 1),
  aktiv boolean not null default false,                                    -- erst dann zeigen Seite und Widget die Termine
  titel text not null default 'Fussball für Alle', text text, fuer text,
  pakete jsonb not null default '[{"anzahl":1,"preis":9},{"anzahl":5,"preis":45},{"anzahl":10,"preis":90}]',
  ferien jsonb not null default '[{"name":"Sportferien","von":"2027-02-01","bis":"2027-02-07"},{"name":"Frühlingsferien","von":"2027-03-26","bis":"2027-04-11"}]',
  whatsapp text, neuanmeldung text, kontakt text, "verkaufText" text not null default 'im Beizli und im Sportshop',
  datenschutz text);
insert into ff_einstellung (id) values (1) on conflict do nothing;
-- Einheitspreis CHF 9 pro Ball (Entscheid 23.12.2026), nur solange noch die ersten Preise stehen
update ff_einstellung set pakete = '[{"anzahl":1,"preis":9},{"anzahl":5,"preis":45},{"anzahl":10,"preis":90}]' where pakete = '[{"anzahl":1,"preis":10},{"anzahl":5,"preis":50},{"anzahl":10,"preis":80}]';
create table if not exists ff_termine (
  id text primary key default 'ft' || replace(gen_random_uuid()::text, '-', ''),
  datum date not null, von time not null, bis time not null, ort text,
  "proTrainer" int not null default 12 check ("proTrainer" between 1 and 50),
  hinweis text,
  status text not null default 'offen' check (status in ('offen', 'abgesagt')), grund text, "abgesagtAm" timestamptz, "gemeldetAm" timestamptz,
  "erstelltAm" timestamptz not null default now(), "erstelltVon" text,
  check (bis > von), unique (datum, von));
create table if not exists ff_kurse (
  id text primary key default 'ff' || replace(gen_random_uuid()::text, '-', ''),
  name text not null, art text not null default 'einzeln' check (art in ('einzeln', 'ganz')),
  "jgVon" int check ("jgVon" between 2000 and 2100), "jgBis" int check ("jgBis" between 2000 and 2100),           -- leer = alle Jahrgänge
  preis numeric check (preis >= 0), plaetze int check (plaetze between 1 and 200),                                -- nur «ganz»: Plätze für den ganzen Kurs. preis wird nicht mehr gebraucht (immer 0), der Kurs kostet einen Ball pro Termin.
  text text, whatsapp text, sichtbar boolean not null default true,                                               -- Infos für Eltern, eigener WhatsApp-Kanal des Kurses
  "erstelltAm" timestamptz not null default now(), "erstelltVon" text,
  check ("jgBis" >= "jgVon"), check (art = 'einzeln' or (preis is not null and plaetze is not null)));
alter table ff_kurse add column if not exists "helferProTag" int check ("helferProTag" between 1 and 9);          -- nur «ganz»: so viele Eltern helfen pro Termin mit, leer = keine Elternhilfe
alter table ff_termine add column if not exists "kursId" text references ff_kurse(id) on delete restrict;
alter table ff_termine add column if not exists "ersatzFuer" text references ff_termine(id) on delete set null;
-- Bestehende Termine ohne Kurs kommen in einen Kurs ohne Altersgrenze, für die Eltern ändert sich dadurch nichts
do $$ declare k text; begin
  if exists (select 1 from ff_termine where "kursId" is null) then
    insert into ff_kurse (name) values ('Fussball für Alle') returning id into k; update ff_termine set "kursId" = k where "kursId" is null;
  end if;
  alter table ff_termine alter column "kursId" set not null;
end $$;
-- Mehrere Kurse dürfen gleichzeitig laufen, im gleichen Kurs gibt es jeden Zeitpunkt nur einmal
alter table ff_termine drop constraint if exists ff_termine_datum_von_key;
create unique index if not exists ff_termine_einmal on ff_termine ("kursId", datum, von);
create table if not exists ff_familien (
  id text primary key default 'fa' || replace(gen_random_uuid()::text, '-', ''),
  email text not null unique, name text not null, handy text not null,
  "datenschutzAm" timestamptz not null default now(), "erstelltAm" timestamptz not null default now(),
  versuche int not null default 0, "versucheAb" timestamptz);
create table if not exists ff_kinder (
  id text primary key default 'fk' || replace(gen_random_uuid()::text, '-', ''),
  "familieId" text not null references ff_familien(id) on delete cascade,
  vorname text not null, nachname text not null, jahrgang int not null check (jahrgang between 2000 and 2100),
  "erstelltAm" timestamptz not null default now());
alter table ff_kinder add column if not exists ausnahmen text[] not null default '{}';                              -- Kurse, die die Leitung trotz anderem Jahrgang erlaubt
create index if not exists ff_kinder_familie on ff_kinder ("familieId");
create table if not exists ff_karten (
  id text primary key default 'fg' || replace(gen_random_uuid()::text, '-', ''),
  code text not null unique, anzahl int not null check (anzahl between 1 and 50), rest int not null, betrag numeric not null check (betrag >= 0),
  stelle text not null check (stelle in ('online', 'sportshop', 'beizli', 'geschaeftsstelle')),
  zahlart text not null check (zahlart in ('twint', 'bar', 'karte', 'gratis')),
  status text not null default 'verkauft' check (status in ('verkauft', 'eingeloest', 'storniert')),
  "gueltigBis" date not null,
  "verkauftAm" timestamptz not null default now(), "verkauftVon" text,
  "familieId" text references ff_familien(id) on delete set null, "eingeloestAm" timestamptz,
  grund text, "storniertAm" timestamptz, "storniertVon" text,
  check (rest between 0 and anzahl));
-- Kommentar (Pflicht bei Gratis) und Foto der Quittung (Pflicht beim Sportshop, Pfad im Bucket ff-quittungen)
alter table ff_karten add column if not exists bemerkung text;
alter table ff_karten add column if not exists quittung text;
-- Zeile mit kursId = Platz eines Kindes in einem ganzen Kurs, keine verkaufte Karte: anzahl = dafür abgezogene Bälle, rest und betrag sind 0. Ohne kindId ist der Platz wieder frei.
alter table ff_karten add column if not exists "kursId" text references ff_kurse(id) on delete restrict;
alter table ff_karten add column if not exists "kindId" text references ff_kinder(id) on delete set null;
-- Geschenk: Eine Familie gibt Bälle als neue Karte weiter. "geschenkVon" = wer sie gemacht hat, zählt nicht als Verkauf (betrag 0).
alter table ff_karten add column if not exists geschenk boolean not null default false;
alter table ff_karten add column if not exists "geschenkVon" text references ff_familien(id) on delete set null;
create index if not exists ff_karten_geschenk on ff_karten ("geschenkVon");
-- Online kaufen über Stripe: aus = nur Shop und Beizli, test = nur die Leitung sieht den Kauf (Testumgebung von Stripe, ohne Geld), an = alle Eltern. Dafür braucht es Impressum und Verkaufsbedingungen.
alter table ff_einstellung add column if not exists "onlineKauf" text not null default 'aus' check ("onlineKauf" in ('aus', 'test', 'an'));
alter table ff_einstellung add column if not exists agb text;
alter table ff_einstellung add column if not exists impressum text;
-- Ein Kauf pro Zeile, ohne Angaben zur Karte oder zum Twint-Konto. zahlung = Nummer bei Stripe, für Rückfragen und Rückerstattungen.
create table if not exists ff_zahlungen (
  id text primary key default 'fz' || replace(gen_random_uuid()::text, '-', ''),
  "familieId" text references ff_familien(id) on delete set null, anzahl int not null check (anzahl between 1 and 50), betrag numeric not null check (betrag > 0), echt boolean not null,
  status text not null default 'offen' check (status in ('offen', 'bezahlt', 'zurueck')), sitzung text, zahlung text, "karteId" text references ff_karten(id) on delete set null,
  am timestamptz not null default now(), "bezahltAm" timestamptz);
create index if not exists ff_zahlungen_familie on ff_zahlungen ("familieId", am);
create index if not exists ff_karten_kurs on ff_karten ("kursId");
create unique index if not exists ff_karten_kurskind on ff_karten ("kursId", "kindId");
create unique index if not exists ff_karten_quittung on ff_karten (quittung);
create index if not exists ff_karten_familie on ff_karten ("familieId");
create table if not exists ff_anmeldungen (
  id text primary key default 'fm' || replace(gen_random_uuid()::text, '-', ''),
  "terminId" text not null references ff_termine(id) on delete restrict,
  "kindId" text references ff_kinder(id) on delete set null, "karteId" text references ff_karten(id) on delete set null,
  status text not null default 'angemeldet' check (status in ('angemeldet', 'abgemeldet', 'verfallen', 'abgesagt')),   -- verfallen: nach der Frist abgemeldet, Guthaben kommt nicht zurück
  anwesend boolean not null default false, "anwesendVon" text,
  "ohneName" text, "ohneJahrgang" int, "ohneHandy" text, bezahlt boolean,                                             -- Kind ohne Anmeldung, vom Trainer am Platz erfasst
  "erstelltAm" timestamptz not null default now(), "geaendertAm" timestamptz);
alter table ff_anmeldungen add column if not exists nachgerueckt boolean not null default false;                    -- von der Warteliste nachgerückt: länger Zeit zum Abmelden
alter table ff_anmeldungen add column if not exists zurueck boolean not null default false;                          -- ganzer Kurs: Termin ohne Ersatz abgesagt, der Ball kam aufs Guthaben zurück
create index if not exists ff_anmeldungen_termin on ff_anmeldungen ("terminId");
create index if not exists ff_anmeldungen_kind on ff_anmeldungen ("kindId");
create unique index if not exists ff_anmeldung_einmal on ff_anmeldungen ("terminId", "kindId") where status = 'angemeldet';
-- Elternhilfe in einem ganzen Kurs: pro Kind mindestens ein Termin, gewählt bei der Anmeldung
create table if not exists ff_helfer (
  id text primary key default 'fh' || replace(gen_random_uuid()::text, '-', ''),
  "karteId" text not null references ff_karten(id) on delete cascade, "terminId" text not null references ff_termine(id) on delete cascade,
  name text not null, handy text not null, wissen text not null check (wissen in ('kein', 'gespielt', 'trainer')),
  am timestamptz not null default now(), unique ("karteId", "terminId"));
create index if not exists ff_helfer_termin on ff_helfer ("terminId");
-- Eine andere Familie im Kurs übernimmt den Einsatz: Der Eintrag bleibt beim Platz des Kindes, ihre Pflicht ist erfüllt. vorher = Angaben des ursprünglichen Helfers, falls der Einsatz zurückgeht.
alter table ff_helfer add column if not exists "uebernommenVon" text references ff_karten(id) on delete set null;
alter table ff_helfer add column if not exists vorher jsonb;
-- Mails an die Helfer, ohne Namen und Adressen: kalender (Eintrag nach der Zusage), woche und tag (Erinnerungen), abgesagt (Termin fällt aus), weg (Tag gewechselt),
-- uebernommen (an die bisherige Familie), zurueck (an die Familie, die übernommen hatte). an = Kursplatz der Familie, die die Mail bekommt.
create table if not exists ff_helfer_mails (
  "karteId" text not null references ff_karten(id) on delete cascade, "terminId" text not null references ff_termine(id) on delete cascade,
  art text not null check (art in ('kalender', 'woche', 'tag', 'abgesagt', 'weg')), ok boolean not null default false, versuche int not null default 1, anzahl int not null default 1, "zuletztAm" timestamptz default now(),
  primary key ("karteId", "terminId", art));
alter table ff_helfer_mails add column if not exists "an" text references ff_karten(id) on delete cascade;
alter table ff_helfer_mails drop constraint if exists ff_helfer_mails_art_check;
alter table ff_helfer_mails add constraint ff_helfer_mails_art_check check (art in ('kalender', 'woche', 'tag', 'abgesagt', 'weg', 'uebernommen', 'zurueck'));
create table if not exists ff_zusagen (
  "terminId" text not null references ff_termine(id) on delete cascade, "personId" text not null,
  dabei boolean not null, am timestamptz not null default now(), von text, primary key ("terminId", "personId"));
-- ---------- Wartelisten und Wechsel ins Team ----------
-- Flex: Die Anmeldung selber wartet (status «wartet»), der Ball ist reserviert. Kommt ein Trainer dazu oder wird ein Platz frei, rückt nach, wer sich zuerst gemeldet hat.
alter table ff_anmeldungen drop constraint if exists ff_anmeldungen_status_check;
alter table ff_anmeldungen add constraint ff_anmeldungen_status_check check (status in ('angemeldet', 'abgemeldet', 'verfallen', 'abgesagt', 'wartet', 'keinplatz'));   -- keinplatz: bis zur Frist kein Platz frei geworden, Ball ist zurück
create unique index if not exists ff_anmeldung_warten on ff_anmeldungen ("terminId", "kindId") where status in ('angemeldet', 'wartet');
-- Play: Ein frei gewordener Platz ist für das nächste Kind drei Tage reserviert (angebotBis), weil die Eltern Bälle und Helfertag noch brauchen
create table if not exists ff_warteliste (
  id text primary key default 'fw' || replace(gen_random_uuid()::text, '-', ''),
  "kursId" text not null references ff_kurse(id) on delete cascade, "kindId" text not null references ff_kinder(id) on delete cascade,
  am timestamptz not null default now(), "angebotBis" timestamptz, unique ("kursId", "kindId"));
-- War das Kind schon in einem Team, hat es bei Play Vorrang. Die App erkennt es an der Spielerliste (gleicher Name, gleicher Jahrgang), die Leitung kann es auch von Hand setzen.
alter table ff_kinder add column if not exists "warImTeam" boolean not null default false;
-- Team: Kinder aus Play melden sich für die Evaluation, die Leitung entscheidet pro Halbjahr
create table if not exists ff_team (
  id text primary key default 'fx' || replace(gen_random_uuid()::text, '-', ''),
  "kindId" text not null references ff_kinder(id) on delete cascade, am timestamptz not null default now(),
  status text not null default 'gemeldet' check (status in ('gemeldet', 'team', 'play', 'zurueck')), "entschiedenAm" timestamptz, von text);
create unique index if not exists ff_team_einmal on ff_team ("kindId") where status = 'gemeldet';
create index if not exists ff_team_kind on ff_team ("kindId");
-- Nachrichten an Eltern (Mail und Mitteilung), ohne Namen und Adressen. Verschickt von der Edge Function.
create table if not exists ff_post (
  id text primary key default 'fp' || replace(gen_random_uuid()::text, '-', ''),
  "kindId" text not null references ff_kinder(id) on delete cascade, "terminId" text references ff_termine(id) on delete cascade, "kursId" text references ff_kurse(id) on delete cascade,
  art text not null check (art in ('flex_platz', 'flex_kein', 'play_platz', 'play_vorbei', 'team_ja', 'team_nein')), bis timestamptz,
  am timestamptz not null default now(), ok boolean not null default false, versuche int not null default 0, "zuletztAm" timestamptz);
create index if not exists ff_post_offen on ff_post (am) where not ok;

create table if not exists ff_push (
  endpoint text primary key, "familieId" text not null references ff_familien(id) on delete cascade,
  p256dh text not null, auth text not null, "erstelltAm" timestamptz not null default now());

do $$ declare t text; begin
  foreach t in array array['ff_einstellung', 'ff_kurse', 'ff_termine', 'ff_familien', 'ff_kinder', 'ff_karten', 'ff_anmeldungen', 'ff_helfer', 'ff_helfer_mails', 'ff_zusagen', 'ff_push', 'ff_warteliste', 'ff_team', 'ff_post', 'ff_zahlungen'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
  -- Protokoll nur für das, was der Verein pflegt. Eltern sollen dort nicht mit ihrer Mailadresse erscheinen, darum prüft die Bedingung die Rolle.
  foreach t in array array['ff_einstellung', 'ff_kurse', 'ff_termine', 'ff_zusagen', 'ff_karten'] loop
    execute format('create or replace trigger protokoll_trg after insert or update or delete on %I for each row when (app_rolle() is not null) execute function protokolliere()', t);
  end loop;
end $$;

-- ---------- Rechte und Hilfen ----------
create or replace function ff_leitung() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_rolle() in ('admin', 'sportchef', 'geschaeftsstelle'), false)
$$;
-- Schreiben in FCF Staff nur mit eigenem Zugang, nicht in der Vorschau «Ansicht als». wer: leitung, verkauf oder team
create or replace function ff_schreibt(wer text) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(case wer when 'leitung' then ff_leitung() when 'verkauf' then ff_leitung() or app_rolle() = 'shop' else app_rolle() is not null and app_rolle() <> 'shop' end, false) then
    raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if lower(app_email()) is distinct from lower(auth.jwt() ->> 'email') then raise exception 'In der Vorschau kann nichts geändert werden' using errcode = '42501'; end if;
end $$;
create or replace function ff_heute() returns date language sql stable set search_path = public as $$ select (now() at time zone 'Europe/Zurich')::date $$;
-- 18 Uhr am Vorabend: bis dann gilt die Warteliste, und Helfertage lassen sich ändern
create or replace function ff_frist(d date) returns timestamptz language sql stable set search_path = public as $$ select ((d - 1) + time '18:00') at time zone 'Europe/Zurich' $$;
create or replace function ff_vorbei(d date, b time) returns boolean language sql stable set search_path = public as $$ select ((d + b) at time zone 'Europe/Zurich') < now() $$;
create or replace function ff_beginn(d date, v time) returns timestamptz language sql stable set search_path = public as $$ select (d + v) at time zone 'Europe/Zurich' $$;
-- Abmelden geht bis zum Beginn. Den Ball gibt es nur bis 48 Stunden vorher zurück. Wer von der Warteliste nachrückt, hat es nicht in der Hand und darum Zeit bis 18 Uhr am Vorabend.
create or replace function ff_rueck_bis(d date, v time, nach boolean) returns timestamptz language sql stable set search_path = public as $$
  select case when nach then greatest(ff_frist(d), ff_beginn(d, v) - interval '48 hours') else ff_beginn(d, v) - interval '48 hours' end
$$;
-- Ganzer Kurs: Fehlt ein Kind an einem Tag, darf ein anderes für einen Ball mitspielen (Gast, die Karte hat keinen Kurs).
create or replace function ff_gast_frei(tid text) returns int language sql stable security definer set search_path = public as $$
  select greatest(count(*) filter (where a.status = 'abgemeldet' and c."kursId" = t."kursId" and c."kindId" = a."kindId") - count(*) filter (where a.status = 'angemeldet' and c."kursId" is null), 0)::int
    from ff_anmeldungen a join ff_termine t on t.id = a."terminId" join ff_karten c on c.id = a."karteId" where a."terminId" = tid
$$;
create or replace function ff_plaetze(tid text) returns int language sql stable security definer set search_path = public as $$
  select t."proTrainer" * (select count(*) from ff_zusagen z where z."terminId" = t.id and z.dabei)::int from ff_termine t where t.id = tid
$$;
create or replace function ff_belegt(tid text) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from ff_anmeldungen where "terminId" = tid and status = 'angemeldet'
$$;
create or replace function ff_ganz(kurs text) returns boolean language sql stable security definer set search_path = public as $$ select coalesce((select art = 'ganz' from ff_kurse where id = kurs), false) $$;
-- Belegte Plätze eines ganzen Kurses
create or replace function ff_kurs_belegt(kurs text) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from ff_karten where "kursId" = kurs and status = 'eingeloest' and "kindId" is not null
$$;
-- Ein ganzer Kurs kostet einen Ball pro kommenden Termin. Wer später einsteigt, zahlt also nur, was noch kommt.
create or replace function ff_kurs_baelle(kurs text) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from ff_termine t where t."kursId" = kurs and t.status = 'offen' and not ff_vorbei(t.datum, t.bis)
$$;
-- Dasselbe in Franken, nur zum Anzeigen: gerechnet mit dem Preis der kleinsten Karte
create or replace function ff_kurs_preis(kurs text) returns numeric language sql stable security definer set search_path = public as $$
  select ff_kurs_baelle(kurs) * (select (p ->> 'preis')::numeric / (p ->> 'anzahl')::int from ff_einstellung e, jsonb_array_elements(e.pakete) p where e.id = 1 order by (p ->> 'anzahl')::int limit 1)
$$;
create or replace function ff_passt(kid text, kurs text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from ff_kinder k, ff_kurse x where k.id = kid and x.id = kurs and (x.id = any(k.ausnahmen) or k.jahrgang between coalesce(x."jgVon", 0) and coalesce(x."jgBis", 9999)))
$$;
create or replace function ff_jahrgang_fehler(kurs text) returns text language sql stable security definer set search_path = public as $$
  select 'Der Kurs «' || name || '» ist für ' || case when "jgVon" is null then 'Jahrgang ' || "jgBis" || ' und älter' when "jgBis" is null then 'Jahrgang ' || "jgVon" || ' und jünger' when "jgVon" = "jgBis" then 'Jahrgang ' || "jgVon" else 'Jahrgang ' || "jgVon" || ' bis ' || "jgBis" end || '.' from ff_kurse where id = kurs
$$;
-- Ganzer Kurs: jedes angemeldete Kind an jedem kommenden Termin eintragen, wo es noch keinen Eintrag hat.
create or replace function ff_einschreiben(kurs text) returns void language sql security definer set search_path = public as $$
  insert into ff_anmeldungen ("terminId", "kindId", "karteId") select t.id, c."kindId", c.id from ff_karten c join ff_termine t on t."kursId" = c."kursId"
    where c."kursId" = kurs and c.status = 'eingeloest' and c."kindId" is not null and t.status = 'offen' and not ff_vorbei(t.datum, t.bis) and not exists (select 1 from ff_anmeldungen a where a."terminId" = t.id and a."kindId" = c."kindId" and (a."karteId" = c.id or a.status = 'angemeldet'));
$$;
-- ---------- Elternhilfe ----------
-- Freie Helferplätze an einem Termin, null = dieser Kurs braucht keine Helfer
create or replace function ff_helfer_frei(tid text) returns int language sql stable security definer set search_path = public as $$
  select greatest(k."helferProTag" - (select count(*) from ff_helfer h where h."terminId" = t.id)::int, 0) from ff_termine t join ff_kurse k on k.id = t."kursId" where t.id = tid and k."helferProTag" is not null
$$;
-- Alle freien Helferplätze an kommenden Terminen eines Kurses
create or replace function ff_helfer_offen(kurs text) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(ff_helfer_frei(t.id)), 0)::int from ff_termine t where t."kursId" = kurs and t.status = 'offen' and not ff_vorbei(t.datum, t.bis)
$$;
-- Kinder (samt freien Plätzen), die noch keinen Einsatz haben. Für sie bleiben Helferplätze reserviert, mehr als ein Tag pro Kind geht nur, wenn dann noch genug frei ist.
create or replace function ff_helfer_fehlt(kurs text) returns int language sql stable security definer set search_path = public as $$
  select greatest(k.plaetze - (select count(distinct h."karteId") from ff_helfer h join ff_termine t on t.id = h."terminId" where t."kursId" = k.id and t.status = 'offen')::int, 0) from ff_kurse k where k.id = kurs
$$;
-- Setzt die Helfertage eines Kursplatzes. Der Kurs ist beim Aufruf schon gesperrt. d: {termine: [id], name, handy, wissen}.
-- streng (Eltern): mindestens ein Tag, und ab 18 Uhr am Vorabend bleibt die Zusage stehen. Die Leitung darf alles anpassen.
create or replace function ff_helfer_setzen(cid text, d jsonb, streng boolean) returns void language plpgsql security definer set search_path = public as $$
declare c ff_karten; x text; t ff_termine; n int := 0; vorher text[]; frei int; hn text := left(trim(coalesce(d ->> 'name', '')), 80); hh text := left(trim(coalesce(d ->> 'handy', '')), 30); w text := coalesce(d ->> 'wissen', '');
begin
  select * into c from ff_karten where id = cid;
  if (select "helferProTag" from ff_kurse where id = c."kursId") is null then return; end if;
  if jsonb_typeof(coalesce(d -> 'termine', '[]')) <> 'array' or jsonb_array_length(coalesce(d -> 'termine', '[]')) > 50 then raise exception 'Bitte die Helfertage prüfen'; end if;
  vorher := array(select "terminId" from ff_helfer where "karteId" = cid);
  delete from ff_helfer h using ff_termine y where y.id = h."terminId" and h."karteId" = cid and (h."uebernommenVon" is null or not streng and not coalesce(d -> 'termine', '[]') ? h."terminId") and (y.status <> 'offen' or not ff_vorbei(y.datum, y.bis) and (not streng or ff_frist(y.datum) > now()));
  for x in select distinct jsonb_array_elements_text(coalesce(d -> 'termine', '[]')) loop
    continue when exists (select 1 from ff_helfer where "karteId" = cid and "terminId" = x);
    select * into t from ff_termine where id = x and "kursId" = c."kursId"; if t.id is null or t.status <> 'offen' or ff_vorbei(t.datum, t.bis) then raise exception 'An diesem Tag geht es nicht mehr, bitte wähle einen anderen Helfertag'; end if;
    if ff_helfer_frei(x) < 1 then raise exception '%', 'Am ' || to_char(t.datum, 'FMDD.FMMM.') || ' sind schon genug Helfer eingetragen, bitte wähle einen anderen Tag'; end if;
    if hn !~ '\S+\s+\S+' then raise exception 'Bitte Vorname und Nachname des Helfers angeben'; end if;
    if length(regexp_replace(hh, '\D', '', 'g')) not between 9 and 15 then raise exception 'Bitte eine gültige Handynummer des Helfers angeben'; end if;
    if w not in ('kein', 'gespielt', 'trainer') then raise exception 'Bitte angeben, wie gut der Helfer Fussball kennt'; end if;
    insert into ff_helfer ("karteId", "terminId", name, handy, wissen) values (cid, x, hn, hh, w);
    if x <> all(vorher) then n := n + 1; update ff_helfer_mails set ok = false, versuche = 0, "zuletztAm" = null where "karteId" = cid and "terminId" = x and art not in ('uebernommen', 'zurueck'); end if;
  end loop;
  if not streng then return; end if;
  frei := ff_helfer_offen(c."kursId");
  if not exists (select 1 from ff_helfer h join ff_termine y on y.id = h."terminId" where h."karteId" = cid and y.status = 'offen') then
    if frei > 0 then raise exception 'Bitte wähle mindestens einen Tag, an dem du mithilfst'; end if;                     -- sind alle Tage besetzt, geht die Anmeldung auch ohne
  elsif n > 0 and frei < ff_helfer_fehlt(c."kursId") and (select count(*) from ff_helfer h join ff_termine y on y.id = h."terminId" where h."karteId" = cid and y.status = 'offen') > 1 then raise exception 'Bitte wähle nur einen Tag, damit alle Familien einen Einsatz übernehmen können'; end if;
end $$;
-- Vorname und erster Buchstabe des Nachnamens: So sehen sich die Eltern eines Kurses im Helferplan
create or replace function ff_kurzname(n text) returns text language sql immutable set search_path = public as $$ select split_part(trim(n), ' ', 1) || coalesce(' ' || left(substring(trim(n) from '\s(\S+)$'), 1) || '.', '') $$;
-- Mail von Hand einreihen
create or replace function ff_helfer_mail(karte text, termin text, was text, an text) returns void language sql security definer set search_path = public as $$
  insert into ff_helfer_mails ("karteId", "terminId", art, "an", versuche, anzahl, "zuletztAm") values (karte, termin, was, an, 0, 0, null)
  on conflict ("karteId", "terminId", art) do update set "an" = excluded."an", ok = false, versuche = 0, "zuletztAm" = null
$$;
-- Einsatz an die ursprüngliche Familie zurückgeben, der Kalendereintrag geht nochmals an sie
create or replace function ff_helfer_rueck(hid text) returns void language plpgsql security definer set search_path = public as $$
declare h ff_helfer;
begin
  select * into h from ff_helfer where id = hid and "uebernommenVon" is not null for update; if h.id is null then return; end if;
  perform ff_helfer_mail(h."karteId", h."terminId", 'zurueck', h."uebernommenVon");
  update ff_helfer set name = h.vorher ->> 'name', handy = h.vorher ->> 'handy', wissen = h.vorher ->> 'wissen', "uebernommenVon" = null, vorher = null, am = now() where id = hid;
  delete from ff_helfer_mails where "karteId" = h."karteId" and "terminId" = h."terminId" and art = 'uebernommen' and not ok;
  update ff_helfer_mails set ok = false, versuche = 0, "zuletztAm" = null where "karteId" = h."karteId" and "terminId" = h."terminId" and art = 'kalender';
end $$;
-- Hat ein Platz im Kurs kein Kind mehr (ausgetragen, Kind oder Konto gelöscht), verschwinden auch die Angaben der Helfer
create or replace function ff_helfer_weg() returns trigger language plpgsql security definer set search_path = public as $$
declare x text;
begin
  delete from ff_helfer where "karteId" = new.id;
  for x in select id from ff_helfer where "uebernommenVon" = new.id loop perform ff_helfer_rueck(x); end loop;                      -- übernommene Einsätze gehen an die ursprüngliche Familie zurück
  return null;
end $$;
create or replace trigger ff_helfer_weg_trg after update of "kindId" on ff_karten for each row when (old."kindId" is not null and new."kindId" is null) execute function ff_helfer_weg();
-- Fällige Mails: Kalendereintrag sofort, Erinnerungen 7 Tage und 24 Stunden vor Beginn (nur wenn die Zusage älter ist). Nach drei Fehlversuchen ist Schluss.
drop function if exists ff_helfer_faellig();
create or replace function ff_helfer_faellig() returns table (karte text, termin text, was text, an text) language sql stable security definer set search_path = public as $$
  with t as (select id, status, (datum + von) at time zone 'Europe/Zurich' ab from ff_termine where datum >= ff_heute()),
  h as (select x."karteId", x."terminId", coalesce(x."uebernommenVon", x."karteId") an, x.am, t.status, t.ab from ff_helfer x join t on t.id = x."terminId" where t.ab > now()),
  f as (select "karteId" k, "terminId" i, 'kalender' a, an from h where status = 'offen'
    union all select "karteId", "terminId", 'woche', an from h where status = 'offen' and now() >= ab - interval '7 days' and now() < ab - interval '24 hours' and am < ab - interval '7 days'
    union all select "karteId", "terminId", 'tag', an from h where status = 'offen' and now() >= ab - interval '24 hours' and am < ab - interval '24 hours'
    union all select "karteId", "terminId", 'abgesagt', an from h where status = 'abgesagt'
    union all select m."karteId", m."terminId", 'weg', coalesce(m."an", m."karteId") from ff_helfer_mails m join t on t.id = m."terminId" where m.art = 'kalender' and m.ok and t.status = 'offen' and t.ab > now() and not exists (select 1 from ff_helfer x where x."karteId" = m."karteId" and x."terminId" = m."terminId")
    union all select m."karteId", m."terminId", m.art, m."an" from ff_helfer_mails m join t on t.id = m."terminId" where m.art in ('uebernommen', 'zurueck') and not m.ok and t.status = 'offen' and t.ab > now())
  select f.k, f.i, f.a, f.an from f join ff_karten c on c.id = f.an join ff_kinder n on n.id = c."kindId" left join ff_helfer_mails m on m."karteId" = f.k and m."terminId" = f.i and m.art = f.a
    where m.art is null or not m.ok and m.versuche < 3 and m.anzahl < 10 and (m."zuletztAm" is null or m."zuletztAm" < now() - interval '9 minutes')
$$;
-- Nur für die Edge Function: fällige Mails reservieren, damit nie eine doppelt rausgeht. Empfänger ist die Adresse des Elternkontos.
create or replace function ff_helfer_holen() returns json language sql security definer set search_path = public as $$
  with r as (insert into ff_helfer_mails as m ("karteId", "terminId", art, "an") select karte, termin, was, an from ff_helfer_faellig() limit 20
    on conflict ("karteId", "terminId", art) do update set "an" = excluded."an", versuche = m.versuche + 1, anzahl = m.anzahl + 1, "zuletztAm" = now() where not m.ok and (m."zuletztAm" is null or m."zuletztAm" < now() - interval '9 minutes') returning m."karteId", m."terminId", m.art, m."an")
  select coalesce(json_agg(json_build_object('karte', r."karteId", 'termin', r."terminId", 'art', r.art, 'email', f.email, 'eltern', f.name, 'kind', n.vorname, 'helfer', case when r.art in ('kalender', 'woche', 'tag') then h.name end, 'wer', ff_kurzname(h.name), 'kursId', k.id, 'kurs', k.name, 'ort', t.ort, 'grund', t.grund,
      'ab', (t.datum + t.von) at time zone 'Europe/Zurich', 'bis', (t.datum + t.bis) at time zone 'Europe/Zurich', 'kontakt', e.kontakt)), '[]'::json)
    from r join ff_karten c on c.id = r."an" join ff_kinder n on n.id = c."kindId" join ff_familien f on f.id = n."familieId" join ff_termine t on t.id = r."terminId" join ff_kurse k on k.id = t."kursId" join ff_einstellung e on e.id = 1
      left join ff_helfer h on h."karteId" = r."karteId" and h."terminId" = r."terminId"
$$;
create or replace function ff_helfer_ok(karte text, termin text, was text) returns void language sql security definer set search_path = public as $$ update ff_helfer_mails set ok = true where "karteId" = karte and "terminId" = termin and art = was $$;
-- pg_cron alle 10 Minuten: ruft die Edge Function nur, wenn etwas fällig ist. Schlüssel wie bei den Bus-Erinnerungen (aufraeumen_ok)
create or replace function ff_helfer_tick() returns void language plpgsql security definer set search_path = public as $$
begin
  perform ff_warten_ende();
  if not exists (select 1 from ff_helfer_faellig()) and not exists (select 1 from ff_post_faellig()) then return; end if;
  perform net.http_post(url := 'https://sudpqpimuisvokekmdoz.supabase.co/functions/v1/fussball', headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('aktion', 'helfer', 'token', (select decrypted_secret from vault.decrypted_secrets where name = 'aufraeumen_token')), timeout_milliseconds := 30000);
end $$;
-- Karten gelten bis Ende der folgenden Saison (30. Juni)
create or replace function ff_gueltig_bis(d date) returns date language sql immutable set search_path = public as $$
  select make_date(extract(year from d)::int + case when extract(month from d) >= 7 then 2 else 1 end, 6, 30)
$$;
create or replace function ff_code() returns text language plpgsql volatile set search_path = public as $$
declare abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := uuid_send(gen_random_uuid()); r text := ''; i int;
begin
  foreach i in array array[0, 1, 2, 3, 9, 10, 11, 12] loop r := r || substr(abc, get_byte(b, i) % 32 + 1, 1); end loop;
  return 'FFA-' || left(r, 4) || '-' || right(r, 4);
end $$;
-- Einen Ball auf die Karte zurückgeben. Ist sie inzwischen abgelaufen, gilt sie noch ein halbes Jahr. Beim Platz in einem ganzen Kurs geht er auf eine Karte der Familie, von der schon Bälle weg sind.
create or replace function ff_zurueck(kid text) returns void language plpgsql security definer set search_path = public as $$
declare c ff_karten; z text := kid;
begin
  select * into c from ff_karten where id = kid;
  if c."kursId" is not null then select id into z from ff_karten where "familieId" = c."familieId" and "kursId" is null and status = 'eingeloest' and rest < anzahl order by "gueltigBis" desc, id limit 1 for update; end if;
  update ff_karten set rest = least(rest + 1, anzahl), "gueltigBis" = case when "gueltigBis" < ff_heute() then ff_heute() + 180 else "gueltigBis" end where id = z;
end $$;

-- ---------- Wartelisten ----------
create or replace function ff_warten_anzahl(tid text) returns int language sql stable security definer set search_path = public as $$ select count(*)::int from ff_anmeldungen where "terminId" = tid and status = 'wartet' $$;
-- Flex: freie Plätze der Reihe nach vergeben. Nur bis zur Frist, danach könnten die Eltern nicht mehr gratis absagen.
create or replace function ff_nachruecken(tid text) returns void language plpgsql security definer set search_path = public as $$
declare t ff_termine; a record;
begin
  if not exists (select 1 from ff_anmeldungen where "terminId" = tid and status = 'wartet') then return; end if;
  select * into t from ff_termine where id = tid for update;
  if t.status <> 'offen' or now() > ff_frist(t.datum) or ff_ganz(t."kursId") then return; end if;
  for a in select id, "kindId" from ff_anmeldungen where "terminId" = tid and status = 'wartet' order by "erstelltAm", id limit greatest(ff_plaetze(tid) - ff_belegt(tid), 0) loop
    update ff_anmeldungen set status = 'angemeldet', nachgerueckt = true, "geaendertAm" = now() where id = a.id;
    insert into ff_post ("kindId", "terminId", "kursId", art) values (a."kindId", tid, t."kursId", 'flex_platz');
  end loop;
end $$;
-- Play: Vorrang für Kinder, die schon in einem Team waren
create or replace function ff_vorrang(kid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select k."warImTeam" or exists (select 1 from spieler s where s."teamId" <> 'FFA' and lower(trim(s.vorname)) = lower(k.vorname) and lower(trim(s.nachname)) = lower(k.nachname) and left(s.geb, 4) = k.jahrgang::text) from ff_kinder k where k.id = kid), false)
$$;
-- Plätze, die gerade für Kinder der Warteliste reserviert sind
create or replace function ff_kurs_reserviert(kurs text, ohne text default null) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from ff_warteliste where "kursId" = kurs and "angebotBis" > now() and "kindId" is distinct from ohne
$$;
create or replace function ff_kurs_frei(kurs text, fuer text default null) returns int language sql stable security definer set search_path = public as $$
  select greatest(k.plaetze - ff_kurs_belegt(k.id) - ff_kurs_reserviert(k.id, fuer), 0) from ff_kurse k where k.id = kurs
$$;
create or replace function ff_kurs_nachruecken(kurs text) returns void language plpgsql security definer set search_path = public as $$
declare w record; e timestamptz;
begin
  if not exists (select 1 from ff_warteliste where "kursId" = kurs) then return; end if;
  perform 1 from ff_kurse where id = kurs for update;
  select max((datum + von) at time zone 'Europe/Zurich') into e from ff_termine where "kursId" = kurs and status = 'offen';
  if e is null or e <= now() then delete from ff_warteliste where "kursId" = kurs; return; end if;                                                                          -- Kurs vorbei
  for w in delete from ff_warteliste where "kursId" = kurs and "angebotBis" <= now() returning "kindId" loop insert into ff_post ("kindId", "kursId", art) values (w."kindId", kurs, 'play_vorbei'); end loop;
  for w in select id, "kindId" from ff_warteliste where "kursId" = kurs and "angebotBis" is null order by ff_vorrang("kindId") desc, am, id limit ff_kurs_frei(kurs) loop
    update ff_warteliste set "angebotBis" = least(now() + interval '3 days', e) where id = w.id;
    insert into ff_post ("kindId", "kursId", art, bis) values (w."kindId", kurs, 'play_platz', least(now() + interval '3 days', e));
  end loop;
end $$;
-- Rang eines Kindes auf der Warteliste, 1 = als Nächstes dran
create or replace function ff_kurs_rang(wid text) returns int language sql stable security definer set search_path = public as $$
  select r::int from (select x.id, row_number() over (order by ff_vorrang(x."kindId") desc, x.am, x.id) r from ff_warteliste x where x."angebotBis" is null and x."kursId" = (select "kursId" from ff_warteliste where id = wid)) y where y.id = wid
$$;
-- Jede Änderung, die einen Platz frei macht, lässt sofort nachrücken: neue Zusage, mehr Kinder pro Trainer, Abmeldung, mehr Plätze im Kurs, ausgetragenes Kind
create or replace function ff_nachruecken_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'ff_termine' then perform ff_nachruecken(new.id); elsif tg_table_name = 'ff_kurse' then perform ff_kurs_nachruecken(new.id); elsif tg_table_name = 'ff_karten' then perform ff_kurs_nachruecken(new."kursId"); else perform ff_nachruecken(new."terminId"); end if;
  return null;
end $$;
create or replace trigger ff_rueck_zusage after insert or update on ff_zusagen for each row when (new.dabei) execute function ff_nachruecken_trg();
create or replace trigger ff_rueck_termin after update of "proTrainer" on ff_termine for each row when (new."proTrainer" > old."proTrainer") execute function ff_nachruecken_trg();
create or replace trigger ff_rueck_anmeldung after update of status on ff_anmeldungen for each row when (old.status = 'angemeldet' and new.status <> 'angemeldet') execute function ff_nachruecken_trg();
create or replace trigger ff_rueck_kurs after update of plaetze on ff_kurse for each row when (new.plaetze > old.plaetze) execute function ff_nachruecken_trg();
create or replace trigger ff_rueck_karte after update of "kindId" on ff_karten for each row when (old."kindId" is not null and new."kindId" is null and new."kursId" is not null) execute function ff_nachruecken_trg();
-- Alle 10 Minuten: Ist die Frist da und kein Platz frei geworden, kommt der Ball zurück. Nicht genutzte Angebote bei Play gehen ans nächste Kind.
create or replace function ff_warten_ende() returns void language plpgsql security definer set search_path = public as $$
declare a record; x text;
begin
  for x in select distinct t.id from ff_anmeldungen w join ff_termine t on t.id = w."terminId" where w.status = 'wartet' and (now() > ff_frist(t.datum) or t.status <> 'offen') order by t.id loop
    perform 1 from ff_termine where id = x for update;
    for a in update ff_anmeldungen set status = 'keinplatz', "geaendertAm" = now() where "terminId" = x and status = 'wartet' returning "kindId", "karteId" loop
      if a."karteId" is not null then perform ff_zurueck(a."karteId"); end if;
      if a."kindId" is not null then insert into ff_post ("kindId", "terminId", "kursId", art) select a."kindId", x, "kursId", 'flex_kein' from ff_termine where id = x; end if;
    end loop;
  end loop;
  for x in select distinct "kursId" from ff_warteliste where "angebotBis" <= now() order by 1 loop perform ff_kurs_nachruecken(x); end loop;
end $$;
-- Nur für die Edge Function: offene Nachrichten reservieren. Was sich inzwischen erledigt hat, fällt weg.
create or replace function ff_post_faellig() returns setof ff_post language sql stable security definer set search_path = public as $$
  select p.* from ff_post p where not p.ok and p.versuche < 3 and (p."zuletztAm" is null or p."zuletztAm" < now() - interval '9 minutes') and p.am > now() - interval '2 days'
    and (p.art <> 'flex_platz' or exists (select 1 from ff_anmeldungen a where a."terminId" = p."terminId" and a."kindId" = p."kindId" and a.status = 'angemeldet'))
    and (p.art <> 'play_platz' or exists (select 1 from ff_warteliste w where w."kursId" = p."kursId" and w."kindId" = p."kindId" and w."angebotBis" > now()))
$$;
create or replace function ff_post_holen() returns json language sql security definer set search_path = public as $$
  with r as (update ff_post set versuche = versuche + 1, "zuletztAm" = now() where id in (select id from ff_post_faellig() order by am limit 20) and not ok and ("zuletztAm" is null or "zuletztAm" < now() - interval '9 minutes') returning *)
  select coalesce(json_agg(json_build_object('id', r.id, 'art', r.art, 'erster', r.versuche = 1, 'email', f.email, 'eltern', f.name, 'kind', n.vorname, 'kursId', r."kursId", 'kurs', k.name, 'baelle', case when r.art = 'play_platz' then ff_kurs_baelle(r."kursId") end, 'bis', r.bis, 'ort', t.ort,
      'ab', (t.datum + t.von) at time zone 'Europe/Zurich', 'ende', (t.datum + t.bis) at time zone 'Europe/Zurich', 'kontakt', e.kontakt, 'neuanmeldung', e.neuanmeldung,
      'abos', case when r.versuche = 1 then coalesce((select json_agg(json_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)) from ff_push p where p."familieId" = f.id), '[]'::json) else '[]'::json end)), '[]'::json)
    from r join ff_kinder n on n.id = r."kindId" join ff_familien f on f.id = n."familieId" join ff_einstellung e on e.id = 1 left join ff_kurse k on k.id = r."kursId" left join ff_termine t on t.id = r."terminId"
$$;
create or replace function ff_post_ok(pid text) returns void language sql security definer set search_path = public as $$ update ff_post set ok = true where id = pid $$;

-- ---------- Öffentlich: Seite und Widget ----------
create or replace function ff_web() returns json language sql stable security definer set search_path = public as $$
  select case when not e.aktiv then json_build_object('aktiv', false, 'titel', e.titel, 'termine', '[]'::json) else json_build_object('aktiv', true, 'titel', e.titel, 'text', e.text, 'fuer', e.fuer, 'pakete', e.pakete, 'whatsapp', e.whatsapp,
    'neuanmeldung', e.neuanmeldung, 'kontakt', e.kontakt, 'verkaufText', e."verkaufText", 'datenschutz', e.datenschutz, 'online', e."onlineKauf" = 'an', 'agb', e.agb, 'impressum', e.impressum,
    'kurse', coalesce((select json_agg(json_build_object('id', k.id, 'name', k.name, 'art', k.art, 'jgVon', k."jgVon", 'jgBis', k."jgBis", 'text', k.text, 'whatsapp', k.whatsapp, 'baelle', case when k.art = 'ganz' then ff_kurs_baelle(k.id) end, 'preis', case when k.art = 'ganz' then ff_kurs_preis(k.id) end, 'plaetze', k.plaetze, 'helfer', k."helferProTag", 'helferMehr', k."helferProTag" is not null and ff_helfer_offen(k.id) > ff_helfer_fehlt(k.id),
        'frei', case when k.art = 'ganz' then ff_kurs_frei(k.id) end, 'warten', case when k.art = 'ganz' then (select count(*) from ff_warteliste w where w."kursId" = k.id and w."angebotBis" is null) end, 'anzahl', (select count(*) from ff_termine t where t."kursId" = k.id and t.status = 'offen')) order by (select min(t.datum) from ff_termine t where t."kursId" = k.id and not ff_vorbei(t.datum, t.bis)), k."jgVon" desc nulls last, k.name)
      from ff_kurse k where k.sichtbar and exists (select 1 from ff_termine t where t."kursId" = k.id and not ff_vorbei(t.datum, t.bis))), '[]'::json),
    'termine', coalesce((select json_agg(json_build_object('id', t.id, 'kursId', t."kursId", 'datum', t.datum, 'von', to_char(t.von, 'HH24:MI'), 'bis', to_char(t.bis, 'HH24:MI'), 'ort', t.ort, 'hinweis', t.hinweis, 'helferFrei', ff_helfer_frei(t.id),
        'ersatz', (select min(x.datum) from ff_termine x where x."ersatzFuer" = t.id and x.status = 'offen'),
        'status', t.status, 'grund', t.grund, 'plaetze', ff_plaetze(t.id), 'frei', greatest(ff_plaetze(t.id) - ff_belegt(t.id), 0), 'warten', ff_warten_anzahl(t.id), 'frist', ff_frist(t.datum), 'beginn', ff_beginn(t.datum, t.von), 'rueckBis', ff_rueck_bis(t.datum, t.von, false),
        'gast', case when k.art = 'ganz' and t.status = 'offen' and ff_beginn(t.datum, t.von) > now() then ff_gast_frei(t.id) end) order by t.datum, t.von)
      from ff_termine t join ff_kurse k on k.id = t."kursId" where k.sichtbar and not ff_vorbei(t.datum, t.bis)), '[]'::json)) end
  from ff_einstellung e where e.id = 1
$$;

-- ---------- Eltern: immer nur die eigene Familie, erkannt an der Mailadresse der Anmeldung ----------
create or replace function ff_mail() returns text language plpgsql stable security definer set search_path = public as $$
declare m text := lower(nullif(trim(auth.jwt() ->> 'email'), ''));
begin if m is null then raise exception 'Bitte zuerst anmelden' using errcode = '42501'; end if; return m; end $$;
create or replace function ff_familie() returns text language plpgsql stable security definer set search_path = public as $$
declare f text;
begin select id into f from ff_familien where email = ff_mail(); if f is null then raise exception 'Bitte zuerst deinen Namen und deine Handynummer angeben'; end if; return f; end $$;
create or replace function ff_guthaben(fid text) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(rest), 0)::int from ff_karten where "familieId" = fid and status = 'eingeloest' and "gueltigBis" >= ff_heute()
$$;
create or replace function ff_ich() returns json language plpgsql stable security definer set search_path = public as $$
declare f ff_familien; m text := ff_mail();
begin
  select * into f from ff_familien where email = m;
  if f.id is null then return json_build_object('email', m, 'neu', true, 'guthaben', 0, 'kinder', '[]'::json, 'anmeldungen', '[]'::json, 'karten', '[]'::json, 'kurse', '[]'::json); end if;
  return json_build_object('email', m, 'neu', false, 'name', f.name, 'handy', f.handy, 'guthaben', ff_guthaben(f.id), 'kauf', ff_kauf_modus(),
    'kinder', coalesce((select json_agg(json_build_object('id', k.id, 'vorname', k.vorname, 'nachname', k.nachname, 'jahrgang', k.jahrgang, 'ausnahmen', k.ausnahmen) order by k."erstelltAm") from ff_kinder k where k."familieId" = f.id), '[]'::json),
    'karten', coalesce((select json_agg(json_build_object('anzahl', c.anzahl, 'rest', c.rest, 'gueltigBis', c."gueltigBis", 'am', c."eingeloestAm") order by c."gueltigBis") from ff_karten c where c."familieId" = f.id and c.status = 'eingeloest' and c."kursId" is null), '[]'::json),
    'geschenke', coalesce((select json_agg(json_build_object('id', c.id, 'code', case when c.status = 'verkauft' then c.code end, 'anzahl', c.anzahl, 'gueltigBis', c."gueltigBis", 'am', c."verkauftAm", 'stand', case when c.status <> 'verkauft' then 'eingeloest' when c."gueltigBis" < ff_heute() then 'abgelaufen' else 'offen' end) order by c."verkauftAm" desc)
      from ff_karten c where c."geschenkVon" = f.id and c.status <> 'storniert' and c."familieId" is distinct from f.id and (c.status = 'verkauft' and c."gueltigBis" >= ff_heute() or c."verkauftAm" > now() - interval '60 days')), '[]'::json),
    'kurse', coalesce((select json_agg(json_build_object('kursId', c."kursId", 'kindId', c."kindId", 'helfer', coalesce((select json_agg(json_build_object('id', h.id, 'terminId', h."terminId", 'datum', t.datum, 'gilt', t.status = 'offen', 'fest', ff_frist(t.datum) <= now(), 'uebernommen', h."uebernommenVon" is not null,
          'name', case when h."uebernommenVon" is null then h.name else ff_kurzname(h.name) end, 'handy', case when h."uebernommenVon" is null then h.handy end, 'wissen', case when h."uebernommenVon" is null then h.wissen end) order by t.datum, t.von)
        from ff_helfer h join ff_termine t on t.id = h."terminId" where h."karteId" = c.id), '[]'::json),
        'zusatz', coalesce((select json_agg(json_build_object('id', h.id, 'fest', ff_frist(t.datum) <= now(), 'datum', t.datum, 'name', h.name, 'wissen', h.wissen) order by t.datum, t.von) from ff_helfer h join ff_termine t on t.id = h."terminId" where h."uebernommenVon" = c.id and t.status = 'offen'), '[]'::json), 'war', (select count(*) from ff_anmeldungen a where a."karteId" = c.id and a.anwesend)) order by c."eingeloestAm") from ff_karten c join ff_kinder k on k.id = c."kindId" where k."familieId" = f.id and c.status = 'eingeloest'), '[]'::json),
    'helferplan', coalesce((select json_agg(json_build_object('id', h.id, 'terminId', h."terminId", 'name', ff_kurzname(h.name), 'eigen', coalesce(coalesce(nu."familieId", n."familieId") = f.id, false), 'vergeben', h."uebernommenVon" is not null) order by h.am)
      from ff_helfer h join ff_termine t on t.id = h."terminId" join ff_karten c on c.id = h."karteId" join ff_kinder n on n.id = c."kindId" left join ff_karten cu on cu.id = h."uebernommenVon" left join ff_kinder nu on nu.id = cu."kindId"
      where t.status = 'offen' and not ff_vorbei(t.datum, t.bis) and t."kursId" in (select x."kursId" from ff_karten x join ff_kinder y on y.id = x."kindId" where y."familieId" = f.id and x.status = 'eingeloest')), '[]'::json),
    'warteliste', coalesce((select json_agg(json_build_object('kursId', w."kursId", 'kindId', w."kindId", 'rang', ff_kurs_rang(w.id), 'bis', case when w."angebotBis" > now() then w."angebotBis" end) order by w.am) from ff_warteliste w join ff_kinder k on k.id = w."kindId" where k."familieId" = f.id and (w."angebotBis" is null or w."angebotBis" > now())), '[]'::json),
    'team', coalesce((select json_agg(json_build_object('kindId', y."kindId", 'status', y.status, 'am', coalesce(y."entschiedenAm", y.am))) from (select distinct on (x."kindId") x.* from ff_team x join ff_kinder k on k.id = x."kindId" where k."familieId" = f.id order by x."kindId", x.am desc) y where y.status <> 'zurueck'), '[]'::json),
    'anmeldungen', coalesce((select json_agg(json_build_object('id', a.id, 'terminId', a."terminId", 'kindId', a."kindId", 'status', a.status, 'rueckBis', ff_rueck_bis(t.datum, t.von, a.nachgerueckt), 'rang', case when a.status = 'wartet' then (select count(*) from ff_anmeldungen x where x."terminId" = a."terminId" and x.status = 'wartet' and (x."erstelltAm", x.id) <= (a."erstelltAm", a.id)) end) order by a."erstelltAm")
      from ff_anmeldungen a join ff_kinder k on k.id = a."kindId" join ff_termine t on t.id = a."terminId" where k."familieId" = f.id and t.datum >= ff_heute()), '[]'::json));
end $$;
-- Verlauf fürs Guthaben, nur die eigene Familie: eingelöste Karten (+), ganze Kurse (-Bälle), Anmeldungen (-1), Rückgaben (+1), zu spät abgemeldet (0), abgelaufene Karten (-Rest). Die Summe von «n» ist das Guthaben.
-- Läuft über die Karten statt über die Kinder, damit auch Buchungen eines entfernten Kindes sichtbar bleiben.
create or replace function ff_verlauf() returns json language plpgsql stable security definer set search_path = public as $$
declare f text := ff_familie();
begin
  return coalesce((with a as (
      select x.*, t.datum, k.vorname from ff_anmeldungen x join ff_karten c on c.id = x."karteId" join ff_termine t on t.id = x."terminId" left join ff_kinder k on k.id = x."kindId" where c."familieId" = f and c."kursId" is null
    ), v as (
      select 'karte' art, c."eingeloestAm" am, c.anzahl n, c.betrag, null::date datum, case when c.geschenk then case when c."geschenkVon" = f then 'zurueck' else 'geschenk' end when c.stelle = 'online' then 'online' end kind, 1 r from ff_karten c where c."familieId" = f and c.status = 'eingeloest' and c."kursId" is null
      union all select 'geschenk', c."verkauftAm", -c.anzahl, null, null, null, 1 from ff_karten c where c."geschenkVon" = f
      union all select 'kurs', c."eingeloestAm", -c.anzahl, null, null, x.name || coalesce(' für ' || k.vorname, ''), 1 from ff_karten c join ff_kurse x on x.id = c."kursId" left join ff_kinder k on k.id = c."kindId" where c."familieId" = f and c.status = 'eingeloest'
      union all select 'abgesagt', x."geaendertAm", 1, null, t.datum, k.vorname, 3 from ff_anmeldungen x join ff_karten c on c.id = x."karteId" join ff_termine t on t.id = x."terminId" left join ff_kinder k on k.id = x."kindId" where c."familieId" = f and c."kursId" is not null and x.zurueck
      union all select case status when 'wartet' then 'wartet' else 'anmeldung' end, "erstelltAm", -1, null, datum, vorname, 2 from a
      union all select status, coalesce("geaendertAm", "erstelltAm"), case status when 'verfallen' then 0 else 1 end, null, datum, vorname, 3 from a where status not in ('angemeldet', 'wartet')
      union all select 'abgelaufen', (c."gueltigBis" + 1)::timestamp at time zone 'Europe/Zurich', -c.rest, null, c."gueltigBis", null, 4 from ff_karten c where c."familieId" = f and c.status = 'eingeloest' and c.rest > 0 and c."gueltigBis" < ff_heute()
    ) select json_agg(json_build_object('art', art, 'am', am, 'n', n, 'betrag', betrag, 'datum', datum, 'kind', kind) order by am, r) from v), '[]'::json);
end $$;
create or replace function ff_familie_speichern(d jsonb) returns void language plpgsql security definer set search_path = public as $$
declare m text := ff_mail(); n text := left(trim(coalesce(d ->> 'name', '')), 80); h text := left(trim(coalesce(d ->> 'handy', '')), 30);
begin
  if n !~ '\S+\s+\S+' then raise exception 'Bitte Vorname und Nachname angeben'; end if;
  if length(regexp_replace(h, '\D', '', 'g')) not between 9 and 15 then raise exception 'Bitte eine gültige Handynummer angeben'; end if;
  if not exists (select 1 from ff_familien where email = m) and coalesce((d ->> 'datenschutz')::boolean, false) is not true then raise exception 'Bitte dem Datenschutz zustimmen'; end if;
  insert into ff_familien (email, name, handy) values (m, n, h) on conflict (email) do update set name = excluded.name, handy = excluded.handy;
end $$;
create or replace function ff_kind_speichern(d jsonb) returns text language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); v text := left(trim(coalesce(d ->> 'vorname', '')), 60); n text := left(trim(coalesce(d ->> 'nachname', '')), 60); j int; r text; jetzt int := extract(year from ff_heute())::int;
begin
  if v = '' or n = '' then raise exception 'Bitte Vorname und Nachname des Kindes angeben'; end if;
  if coalesce(d ->> 'jahrgang', '') !~ '^\d{4}$' then raise exception 'Bitte den Jahrgang mit vier Ziffern angeben'; end if;
  j := (d ->> 'jahrgang')::int; if j not between jetzt - 18 and jetzt - 3 then raise exception 'Bitte den Jahrgang prüfen'; end if;
  if nullif(d ->> 'id', '') is not null then
    update ff_kinder set vorname = v, nachname = n, jahrgang = j where id = d ->> 'id' and "familieId" = f returning id into r; if r is null then raise exception 'Kind nicht gefunden'; end if; return r;
  end if;
  perform 1 from ff_familien where id = f for update;
  if (select count(*) from ff_kinder where "familieId" = f) >= 10 then raise exception 'Es sind höchstens 10 Kinder pro Konto möglich'; end if;
  if exists (select 1 from ff_kinder where "familieId" = f and lower(vorname) = lower(v) and lower(nachname) = lower(n)) then raise exception 'Dieses Kind ist schon erfasst'; end if;
  insert into ff_kinder ("familieId", vorname, nachname, jahrgang) values (f, v, n, j) returning id into r; return r;
end $$;
-- Reihenfolge der Sperren überall gleich: zuerst der Termin, dann die Karten
create or replace function ff_eintragen(kid text, tid text, warten boolean) returns json language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); t ff_termine; k ff_kurse; c text; a text; voll boolean; ganz boolean;
begin
  if not exists (select 1 from ff_kinder where id = kid and "familieId" = f) then raise exception 'Kind nicht gefunden'; end if;
  select * into t from ff_termine where id = tid for update;
  select * into k from ff_kurse where id = t."kursId"; ganz := k.art = 'ganz';
  if t.id is null or not k.sichtbar or not (select aktiv from ff_einstellung where id = 1) then raise exception 'Termin nicht gefunden'; end if;
  if t.status <> 'offen' then raise exception 'Dieser Nachmittag ist abgesagt'; end if;
  if ff_vorbei(t.datum, t.bis) then raise exception 'Dieser Nachmittag ist vorbei'; end if;
  if exists (select 1 from ff_anmeldungen where "terminId" = tid and "kindId" = kid and status = 'angemeldet') then raise exception 'Das Kind ist schon angemeldet'; end if;
  if exists (select 1 from ff_anmeldungen where "terminId" = tid and "kindId" = kid and status = 'wartet') then raise exception 'Das Kind ist schon auf der Warteliste'; end if;
  if ganz then select id into c from ff_karten where "kursId" = k.id and "kindId" = kid and status = 'eingeloest'; end if;
  if c is not null then   -- Platz im Kurs ist schon bezahlt: das Kind kommt nach einer Abmeldung doch, ausser ein Gast hat den Platz
    if ff_gast_frei(tid) = 0 and ff_belegt(tid) >= k.plaetze then raise exception 'Der Platz ist für diesen Tag schon an ein anderes Kind vergeben'; end if;
    select id into a from ff_anmeldungen where "terminId" = tid and "kindId" = kid and "karteId" = c order by "erstelltAm" desc limit 1;
    if a is null then insert into ff_anmeldungen ("terminId", "kindId", "karteId") values (tid, kid, c); else update ff_anmeldungen set status = 'angemeldet', "geaendertAm" = now() where id = a; end if;
    return json_build_object('guthaben', ff_guthaben(f), 'ganz', true);
  end if;
  if not ff_passt(kid, k.id) then raise exception '%', ff_jahrgang_fehler(k.id); end if;
  if exists (select 1 from ff_anmeldungen x join ff_termine y on y.id = x."terminId" where x."kindId" = kid and x.status in ('angemeldet', 'wartet') and y.datum = t.datum and y.von < t.bis and y.bis > t.von) then raise exception 'Das Kind ist zu dieser Zeit schon in einem anderen Kurs angemeldet'; end if;
  if ganz and (warten or ff_beginn(t.datum, t.von) <= now() or ff_gast_frei(tid) = 0) then raise exception 'An diesem Tag ist kein einzelner Platz frei'; end if;
  voll := not ganz and ff_belegt(tid) >= ff_plaetze(tid);
  if voll and not warten then raise exception 'Dieser Nachmittag ist ausgebucht'; end if;
  if voll and now() > ff_frist(t.datum) then raise exception 'Die Warteliste ist seit 18 Uhr am Vorabend geschlossen'; end if;
  select id into c from ff_karten where "familieId" = f and status = 'eingeloest' and rest > 0 and "gueltigBis" >= t.datum order by "gueltigBis", "eingeloestAm" limit 1 for update;
  if c is null then raise exception 'Dein Guthaben reicht nicht. Bitte zuerst eine Karte einlösen.'; end if;
  update ff_karten set rest = rest - 1 where id = c and rest > 0; if not found then raise exception 'Dein Guthaben reicht nicht. Bitte zuerst eine Karte einlösen.'; end if;
  insert into ff_anmeldungen ("terminId", "kindId", "karteId", status) values (tid, kid, c, case when voll then 'wartet' else 'angemeldet' end);
  return json_build_object('guthaben', ff_guthaben(f), 'frei', greatest(ff_plaetze(tid) - ff_belegt(tid), 0), 'wartet', voll);
end $$;
create or replace function ff_anmelden(kid text, tid text) returns json language sql security definer set search_path = public as $$ select ff_eintragen(kid, tid, false) $$;
-- Warteliste Flex: gleiche Regeln wie beim Anmelden, der Ball ist ab jetzt reserviert. Ist doch ein Platz frei, gilt es gleich als Anmeldung.
create or replace function ff_warten(kid text, tid text) returns json language sql security definer set search_path = public as $$ select ff_eintragen(kid, tid, true) $$;
-- Warteliste Play, ohne Bälle. ja = false trägt das Kind wieder aus.
create or replace function ff_kurs_warten(kid text, kurs text, ja boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from ff_kinder where id = kid and "familieId" = ff_familie()) then raise exception 'Kind nicht gefunden'; end if;
  perform 1 from ff_kurse where id = kurs and art = 'ganz' and sichtbar for update; if not found then raise exception 'Kurs nicht gefunden'; end if;
  if not ja then delete from ff_warteliste where "kursId" = kurs and "kindId" = kid; perform ff_kurs_nachruecken(kurs); return; end if;
  if exists (select 1 from ff_karten where "kursId" = kurs and "kindId" = kid) then raise exception 'Das Kind ist schon in diesem Kurs'; end if;
  if not ff_passt(kid, kurs) then raise exception '%', ff_jahrgang_fehler(kurs); end if;
  if ff_kurs_baelle(kurs) = 0 then raise exception 'Dieser Kurs ist vorbei.'; end if;
  if ff_kurs_frei(kurs) > 0 then raise exception 'Im Kurs ist ein Platz frei, du kannst direkt buchen.'; end if;
  insert into ff_warteliste ("kursId", "kindId") values (kurs, kid) on conflict do nothing;
end $$;
-- Ins Team: melden können sich Kinder mit einem Platz bei Play. Damit erscheinen sie in der Spielerbewertung beim Team «Fussball für Alle» (FFA), zurückziehen geht bis zum Entscheid.
create or replace function ff_team_melden(kid text, ja boolean) returns void language plpgsql security definer set search_path = public as $$
declare k ff_kinder;
begin
  select * into k from ff_kinder where id = kid and "familieId" = ff_familie() for update; if k.id is null then raise exception 'Kind nicht gefunden'; end if;
  if not ja then update ff_team set status = 'zurueck', "entschiedenAm" = now() where "kindId" = kid and status = 'gemeldet'; update spieler set aktiv = false, geaendert = now() where id = kid; return; end if;
  if not exists (select 1 from ff_karten c join ff_kurse x on x.id = c."kursId" where c."kindId" = kid and c.status = 'eingeloest' and x.art = 'ganz') then raise exception 'Melden können sich Kinder, die bei FCF Play dabei sind'; end if;
  insert into ff_team ("kindId") values (kid) on conflict do nothing;
  insert into spieler (id, vorname, nachname, geb, "teamId", aktiv) values (kid, k.vorname, k.nachname, k.jahrgang::text, 'FFA', true)
    on conflict (id) do update set vorname = excluded.vorname, nachname = excluded.nachname, geb = excluded.geb, "teamId" = 'FFA', aktiv = true, geaendert = now();
end $$;
-- Name oder Jahrgang geändert, Kind gelöscht: die Zeile in der Spielerbewertung geht mit (samt Bewertungen)
create or replace function ff_kind_spieler() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then delete from spieler where id = old.id; else update spieler set vorname = new.vorname, nachname = new.nachname, geb = new.jahrgang::text, geaendert = now() where id = new.id; end if; return null;
end $$;
create or replace trigger ff_kind_spieler_trg after delete or update of vorname, nachname, jahrgang on ff_kinder for each row execute function ff_kind_spieler();
create or replace function ff_abmelden(aid text) returns json language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); a ff_anmeldungen; t ff_termine; gibt boolean;
begin
  select * into t from ff_termine where id = (select x."terminId" from ff_anmeldungen x join ff_kinder k on k.id = x."kindId" where x.id = aid and k."familieId" = f) for update;
  if t.id is null then raise exception 'Anmeldung nicht gefunden'; end if;
  select * into a from ff_anmeldungen where id = aid for update;
  if a.status = 'wartet' then update ff_anmeldungen set status = 'abgemeldet', "geaendertAm" = now() where id = aid; perform ff_zurueck(a."karteId"); return json_build_object('zurueck', true, 'guthaben', ff_guthaben(f)); end if;   -- von der Warteliste: Ball immer zurück
  if a.status <> 'angemeldet' then raise exception 'Das Kind ist nicht mehr angemeldet'; end if;
  if a.anwesend or ff_beginn(t.datum, t.von) <= now() then raise exception 'Abmelden geht nur bis zum Beginn'; end if;
  if exists (select 1 from ff_karten where id = a."karteId" and "kursId" is not null) then update ff_anmeldungen set status = 'abgemeldet', "geaendertAm" = now() where id = aid; return json_build_object('zurueck', false, 'ganz', true, 'guthaben', ff_guthaben(f)); end if;
  gibt := now() <= ff_rueck_bis(t.datum, t.von, a.nachgerueckt);
  update ff_anmeldungen set status = case when gibt then 'abgemeldet' else 'verfallen' end, "geaendertAm" = now() where id = aid;
  if gibt then perform ff_zurueck(a."karteId"); end if;
  return json_build_object('zurueck', gibt, 'guthaben', ff_guthaben(f));
end $$;
-- Kind entfernen: offene Anmeldungen werden vorher abgemeldet (mit Rückgabe bis zur Frist)
create or replace function ff_kind_loeschen(kid text) returns void language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); a text;
begin
  if not exists (select 1 from ff_kinder where id = kid and "familieId" = f) then raise exception 'Kind nicht gefunden'; end if;
  for a in select x.id from ff_anmeldungen x join ff_termine t on t.id = x."terminId" where x."kindId" = kid and x.status in ('angemeldet', 'wartet') and not x.anwesend and ff_beginn(t.datum, t.von) > now() order by t.datum, t.id loop perform ff_abmelden(a); end loop;
  delete from ff_kinder where id = kid;
end $$;
-- Falsche Codes zählen: nach 10 Fehlversuchen in einer Stunde ist Pause. Darum kommt hier eine Antwort statt einer Ausnahme zurück (sonst ginge der Zähler verloren).
create or replace function ff_code_pruefen(code text) returns json language plpgsql security definer set search_path = public as $$
declare f ff_familien; c ff_karten; k text := upper(regexp_replace(coalesce(ff_code_pruefen.code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  select * into f from ff_familien where id = ff_familie() for update;
  if f."versucheAb" is null or f."versucheAb" < now() - interval '1 hour' then f.versuche := 0; f."versucheAb" := now(); end if;
  if f.versuche >= 10 then return json_build_object('ok', false, 'fehler', 'Zu viele falsche Codes. Bitte in einer Stunde nochmals versuchen.'); end if;
  if length(k) = 11 and left(k, 3) = 'FFA' then select * into c from ff_karten x where x.code = 'FFA-' || substr(k, 4, 4) || '-' || substr(k, 8, 4) for update; end if;
  if c.id is null or c.status <> 'verkauft' or c."gueltigBis" < ff_heute() then
    if c.id is not null and c."familieId" = f.id then return json_build_object('ok', false, 'fehler', 'Diese Karte hast du schon eingelöst. Das Guthaben ist im Konto.'); end if;
    update ff_familien set versuche = f.versuche + 1, "versucheAb" = f."versucheAb" where id = f.id;
    return json_build_object('ok', false, 'fehler', case when c.id is null then 'Diesen Code gibt es nicht. Bitte nochmals prüfen.' when c.status = 'eingeloest' then 'Dieser Code ist schon eingelöst.' when c.status = 'storniert' then 'Dieser Code gilt nicht mehr.' else 'Diese Karte ist abgelaufen.' end);
  end if;
  return json_build_object('ok', true, 'id', c.id, 'anzahl', c.anzahl, 'familieId', f.id);
end $$;
create or replace function ff_einloesen(code text) returns json language plpgsql security definer set search_path = public as $$
declare p json := ff_code_pruefen(code);
begin
  if not (p ->> 'ok')::boolean then return p; end if;
  update ff_karten set status = 'eingeloest', "familieId" = p ->> 'familieId', "eingeloestAm" = now() where id = p ->> 'id';
  return json_build_object('ok', true, 'anzahl', (p ->> 'anzahl')::int, 'guthaben', ff_guthaben(p ->> 'familieId'));
end $$;
-- ---------- Online kaufen (Edge Function «zahlung») ----------
-- Start und Stand ruft die Function mit der Anmeldung der Eltern auf. Sitzung, Gutschrift und Rückerstattung gehen nur mit service_role, nachdem Stripe die Zahlung gemeldet hat.
create or replace function ff_kauf_modus() returns text language sql stable security definer set search_path = public as $$
  select case when e.aktiv and e."onlineKauf" = 'an' then 'an' when e."onlineKauf" = 'test' and ff_leitung() then 'test' end from ff_einstellung e where e.id = 1
$$;
create or replace function ff_kauf_start(anzahl int) returns json language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); m text := ff_kauf_modus(); p numeric; z ff_zahlungen;
begin
  if m is null then raise exception 'Der Online-Kauf ist im Moment nicht möglich'; end if;
  select (x ->> 'preis')::numeric into p from ff_einstellung e, jsonb_array_elements(e.pakete) x where e.id = 1 and (x ->> 'anzahl')::int = ff_kauf_start.anzahl; if p is null then raise exception 'Diese Karte gibt es nicht'; end if;
  perform 1 from ff_familien where id = f for update;
  if (select count(*) from ff_zahlungen x where x."familieId" = f and x.status = 'offen' and x.am > now() - interval '1 hour') >= 10 then raise exception 'Zu viele Versuche. Bitte in einer Stunde nochmals versuchen.'; end if;
  insert into ff_zahlungen ("familieId", anzahl, betrag, echt) values (f, ff_kauf_start.anzahl, p, m = 'an') returning * into z;
  return json_build_object('id', z.id, 'anzahl', z.anzahl, 'rappen', (z.betrag * 100)::int, 'echt', z.echt, 'email', ff_mail());
end $$;
create or replace function ff_kauf_stand(zid text) returns json language plpgsql stable security definer set search_path = public as $$
declare z ff_zahlungen;
begin
  select * into z from ff_zahlungen where id = zid and "familieId" = ff_familie(); if z.id is null then raise exception 'Kauf nicht gefunden'; end if;
  return json_build_object('status', z.status, 'anzahl', z.anzahl, 'echt', z.echt, 'sitzung', z.sitzung);
end $$;
create or replace function ff_kauf_sitzung(zid text, sitzung text) returns void language sql security definer set search_path = public as $$ update ff_zahlungen set sitzung = ff_kauf_sitzung.sitzung where id = zid $$;
-- Gutschrift, genau einmal pro Kauf: Stripe meldet eine Zahlung manchmal mehrfach. Ein Testkauf zählt nicht als Einnahme.
create or replace function ff_kauf_ok(zid text, rappen int, waehrung text, echt boolean, art text, hinweis text, beleg text) returns void language plpgsql security definer set search_path = public as $$
declare z ff_zahlungen; c text;
begin
  select * into z from ff_zahlungen where id = zid for update; if z.id is null then raise exception 'Kauf nicht gefunden'; end if;
  if z.status <> 'offen' then return; end if;
  if rappen is distinct from (z.betrag * 100)::int or lower(waehrung) is distinct from 'chf' or ff_kauf_ok.echt is distinct from z.echt then raise exception 'Die Zahlung passt nicht zum Kauf'; end if;
  insert into ff_karten (code, anzahl, rest, betrag, stelle, zahlart, status, "gueltigBis", "familieId", "eingeloestAm", bemerkung)
    values (ff_code(), z.anzahl, z.anzahl, case when z.echt then z.betrag else 0 end, 'online', case when not z.echt then 'gratis' when art = 'twint' then 'twint' else 'karte' end, case when z."familieId" is null then 'verkauft' else 'eingeloest' end, ff_gueltig_bis(ff_heute()),
      z."familieId", case when z."familieId" is not null then now() end, case when z.echt then hinweis else 'Testkauf' end) returning id into c;    -- Konto inzwischen gelöscht: Die Karte bleibt offen, die Leitung kann den Code weitergeben
  update ff_zahlungen set status = 'bezahlt', "bezahltAm" = now(), zahlung = beleg, "karteId" = c where id = zid;
end $$;
-- Ganz zurückerstattet (in Stripe): Sind noch alle Bälle da, verschwinden sie. Sonst bleiben die Bälle, und die Leitung sieht den Hinweis. Die Einnahme ist in beiden Fällen weg.
create or replace function ff_kauf_zurueck(zid text, echt boolean) returns void language plpgsql security definer set search_path = public as $$
declare z ff_zahlungen;
begin
  select * into z from ff_zahlungen where id = zid for update; if z.id is null or z.status = 'zurueck' or ff_kauf_zurueck.echt is distinct from z.echt then return; end if;
  if z.status = 'offen' then raise exception 'Die Zahlung ist noch nicht verbucht'; end if;
  perform 1 from ff_familien where id = z."familieId" for update;
  update ff_karten set status = 'storniert', rest = 0, "storniertAm" = now(), grund = 'In Stripe zurückerstattet' where id = z."karteId" and rest = anzahl and status <> 'storniert';
  if not found then update ff_karten set betrag = 0, bemerkung = 'In Stripe zurückerstattet, Bälle waren schon gebraucht' where id = z."karteId" and status <> 'storniert'; end if;
  update ff_zahlungen set status = 'zurueck' where id = zid;
end $$;
-- Bälle verschenken: Sie gehen vom eigenen Guthaben weg auf eine neue Karte mit Code. Sie gilt so lange wie der Ball, der zuerst abläuft.
create or replace function ff_schenken(anzahl int) returns json language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); n int := ff_schenken.anzahl; offen int; w int; c record; bis date; r ff_karten;
begin
  if n is null or n not between 1 and 50 then raise exception 'Bitte die Anzahl Bälle prüfen'; end if;
  perform 1 from ff_familien where id = f for update;
  if (select count(*) from ff_karten x where x."geschenkVon" = f and x.status = 'verkauft' and x."gueltigBis" >= ff_heute()) >= 20 then raise exception 'Es sind schon 20 Gutscheine offen. Nimm zuerst einen zurück.'; end if;
  offen := n;
  for c in select x.id, x.rest, x."gueltigBis" from ff_karten x where x."familieId" = f and x."kursId" is null and x.status = 'eingeloest' and x.rest > 0 and x."gueltigBis" >= ff_heute() order by x."gueltigBis", x."eingeloestAm", x.id for update loop
    exit when offen = 0; w := least(c.rest, offen); update ff_karten set rest = rest - w where id = c.id; offen := offen - w; bis := least(bis, c."gueltigBis");
  end loop;
  if offen > 0 then raise exception 'So viele Bälle hast du nicht mehr'; end if;
  insert into ff_karten (code, anzahl, rest, betrag, stelle, zahlart, "gueltigBis", geschenk, "geschenkVon") values (ff_code(), n, n, 0, 'online', 'gratis', bis, true, f) returning * into r;
  return json_build_object('id', r.id, 'code', r.code, 'anzahl', n, 'gueltigBis', bis, 'guthaben', ff_guthaben(f));
end $$;
-- Noch nicht eingelöst: Die Bälle kommen zurück aufs eigene Guthaben, der Code gilt nicht mehr.
create or replace function ff_schenken_zurueck(cid text) returns json language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); c ff_karten;
begin
  select * into c from ff_karten where id = cid and "geschenkVon" = f for update; if c.id is null then raise exception 'Gutschein nicht gefunden'; end if;
  if c.status <> 'verkauft' then raise exception 'Der Gutschein ist schon eingelöst'; end if;
  if c."gueltigBis" < ff_heute() then raise exception 'Der Gutschein ist abgelaufen'; end if;
  update ff_karten set status = 'eingeloest', "familieId" = f, "eingeloestAm" = now() where id = cid;
  return json_build_object('guthaben', ff_guthaben(f));
end $$;
-- Ganzen Kurs mit Bällen buchen. baelle = was die Seite angezeigt hat: Hat sich der Kurs seither geändert, bucht niemand zu einem anderen Preis.
create or replace function ff_kurs_buchen(kid text, kurs text, baelle int, helfer jsonb) returns json language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); k ff_kurse; n int; offen int; w int; c record; platz text; gast text[];
begin
  perform 1 from ff_familien where id = f for update;
  if not exists (select 1 from ff_kinder where id = kid and "familieId" = f) then raise exception 'Kind nicht gefunden'; end if;
  select * into k from ff_kurse where id = kurs and art = 'ganz' and sichtbar for update; if k.id is null then raise exception 'Kurs nicht gefunden'; end if;
  if exists (select 1 from ff_karten where "kursId" = kurs and "kindId" = kid) then raise exception 'Das Kind ist schon in diesem Kurs'; end if;
  if not ff_passt(kid, kurs) then raise exception '%', ff_jahrgang_fehler(kurs); end if;
  n := ff_kurs_baelle(kurs); if n = 0 then raise exception 'Dieser Kurs ist vorbei.'; end if;
  if ff_kurs_frei(kurs, kid) = 0 then raise exception 'Dieser Kurs ist ausgebucht.'; end if;
  if ff_kurs_buchen.baelle is distinct from n then raise exception 'Der Kurs hat sich geändert, er kostet jetzt % Bälle. Bitte prüfe ihn nochmals.', n; end if;
  -- War das Kind an einzelnen Tagen schon als Gast angemeldet, kommen diese Bälle zuerst zurück
  select array_agg(x.id) into gast from ff_anmeldungen x join ff_termine t on t.id = x."terminId" where t."kursId" = kurs and x."kindId" = kid and x.status = 'angemeldet' and t.status = 'offen' and not ff_vorbei(t.datum, t.bis);
  perform ff_zurueck("karteId") from ff_anmeldungen where id = any(gast);
  offen := n;
  for c in select id, rest from ff_karten where "familieId" = f and "kursId" is null and status = 'eingeloest' and rest > 0 and "gueltigBis" >= ff_heute() order by "gueltigBis", "eingeloestAm" for update loop
    exit when offen = 0; w := least(c.rest, offen); update ff_karten set rest = rest - w where id = c.id; offen := offen - w;
  end loop;
  if offen > 0 then raise exception 'Dein Guthaben reicht nicht. Der Kurs braucht % Bälle, es fehlen noch %.', n, offen; end if;
  insert into ff_karten (code, anzahl, rest, "kursId", "kindId", "familieId", betrag, stelle, zahlart, status, "gueltigBis", "eingeloestAm", bemerkung)
    values (ff_code(), n, 0, kurs, kid, f, 0, 'online', 'gratis', 'eingeloest', (select max(datum) from ff_termine where "kursId" = kurs and status = 'offen'), now(), 'Mit Bällen gebucht') returning id into platz;
  update ff_anmeldungen set "karteId" = platz, "geaendertAm" = now() where id = any(gast);
  delete from ff_warteliste where "kursId" = kurs and "kindId" = kid;
  perform ff_helfer_setzen(platz, helfer, true);
  perform ff_einschreiben(kurs);
  return json_build_object('ok', true, 'guthaben', ff_guthaben(f));
end $$;
create or replace function ff_helfer_speichern(kid text, kurs text, d jsonb) returns void language plpgsql security definer set search_path = public as $$
declare c text;
begin
  perform 1 from ff_kurse where id = kurs for update;
  select k.id into c from ff_karten k join ff_kinder n on n.id = k."kindId" where k."kursId" = kurs and k."kindId" = kid and k.status = 'eingeloest' and n."familieId" = ff_familie(); if c is null then raise exception 'Das Kind ist nicht in diesem Kurs'; end if;
  perform ff_helfer_setzen(c, d, true);
end $$;
-- Einsatz einer anderen Familie übernehmen, bis zum Beginn des Termins. Voraussetzung: eigenes Kind im gleichen Kurs, die Familien haben sich abgesprochen.
create or replace function ff_helfer_uebernehmen(hid text, d jsonb) returns void language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); h ff_helfer; t ff_termine; c text; hn text := left(trim(coalesce(d ->> 'name', '')), 80); hh text := left(trim(coalesce(d ->> 'handy', '')), 30); w text := coalesce(d ->> 'wissen', '');
begin
  select y.* into t from ff_helfer x join ff_termine y on y.id = x."terminId" where x.id = hid; if t.id is null then raise exception 'Diesen Einsatz gibt es nicht mehr'; end if;
  perform 1 from ff_kurse where id = t."kursId" for update;
  select * into h from ff_helfer where id = hid for update; if h.id is null then raise exception 'Diesen Einsatz gibt es nicht mehr'; end if;
  select k.id into c from ff_karten k join ff_kinder n on n.id = k."kindId" where k."kursId" = t."kursId" and k.status = 'eingeloest' and n."familieId" = f order by k."eingeloestAm" limit 1; if c is null then raise exception 'Übernehmen können nur Eltern, deren Kind im gleichen Kurs ist' using errcode = '42501'; end if;
  if t.status <> 'offen' or (t.datum + t.von) at time zone 'Europe/Zurich' <= now() then raise exception 'Dieser Einsatz lässt sich nicht mehr übernehmen'; end if;
  if h."uebernommenVon" is not null then raise exception 'Diesen Einsatz hat schon jemand übernommen'; end if;
  if exists (select 1 from ff_helfer x join ff_karten k on k.id in (x."karteId", x."uebernommenVon") join ff_kinder n on n.id = k."kindId" where x."terminId" = t.id and n."familieId" = f and (x."uebernommenVon" is null or x."uebernommenVon" = k.id)) then raise exception 'Du hilfst an diesem Tag schon mit'; end if;
  if (d ->> 'abgesprochen') is distinct from 'true' then raise exception 'Bitte sprecht euch zuerst ab und setze das Häkchen'; end if;
  if hn !~ '\S+\s+\S+' then raise exception 'Bitte Vorname und Nachname angeben'; end if;
  if length(regexp_replace(hh, '\D', '', 'g')) not between 9 and 15 then raise exception 'Bitte eine gültige Handynummer angeben'; end if;
  if w not in ('kein', 'gespielt', 'trainer') then raise exception 'Bitte angeben, wie gut du Fussball kennst'; end if;
  update ff_helfer set vorher = jsonb_build_object('name', h.name, 'handy', h.handy, 'wissen', h.wissen), name = hn, handy = hh, wissen = w, "uebernommenVon" = c, am = now() where id = hid;
  perform ff_helfer_mail(h."karteId", h."terminId", 'uebernommen', h."karteId");
  delete from ff_helfer_mails where "karteId" = h."karteId" and "terminId" = h."terminId" and art = 'zurueck' and not ok;
  update ff_helfer_mails set ok = false, versuche = 0, "zuletztAm" = null where "karteId" = h."karteId" and "terminId" = h."terminId" and art = 'kalender';
end $$;
-- Die ursprüngliche Familie holt ihren Einsatz zurück, zum Beispiel weil sie sich nicht abgesprochen haben. Auch die andere Familie kann ihn zurückgeben, bis 18 Uhr am Vorabend.
create or replace function ff_helfer_zurueck(hid text) returns void language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); t ff_termine; besitzer boolean; andere boolean;
begin
  select y.* into t from ff_helfer x join ff_termine y on y.id = x."terminId" where x.id = hid and x."uebernommenVon" is not null; if t.id is null then raise exception 'Dieser Einsatz ist nicht übernommen'; end if;
  select n."familieId" = f, nu."familieId" = f into besitzer, andere from ff_helfer h join ff_karten c on c.id = h."karteId" left join ff_kinder n on n.id = c."kindId" join ff_karten cu on cu.id = h."uebernommenVon" left join ff_kinder nu on nu.id = cu."kindId" where h.id = hid;
  if not coalesce(besitzer, false) and not coalesce(andere, false) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if (t.datum + t.von) at time zone 'Europe/Zurich' <= now() or not coalesce(besitzer, false) and ff_frist(t.datum) <= now() then raise exception 'Das geht so kurzfristig nicht mehr, bitte melde dich bei uns'; end if;
  perform ff_helfer_rueck(hid);
end $$;
create or replace function ff_helfer_leitung(cid text, d jsonb) returns void language plpgsql security definer set search_path = public as $$
declare k text;
begin
  perform ff_schreibt('leitung');
  select "kursId" into k from ff_karten where id = cid and "kindId" is not null; if k is null then raise exception 'Das Kind ist nicht in diesem Kurs'; end if;
  perform 1 from ff_kurse where id = k for update; perform ff_helfer_setzen(cid, d, false);
end $$;
create or replace function ff_push_an(d jsonb) returns void language plpgsql security definer set search_path = public as $$
declare f text := ff_familie(); e text := d ->> 'endpoint';
begin
  if coalesce(e, '') !~ '^https://' or length(e) > 1000 or coalesce(d #>> '{keys,p256dh}', '') = '' or coalesce(d #>> '{keys,auth}', '') = '' then raise exception 'Ungültige Angaben'; end if;
  if (select count(*) from ff_push where "familieId" = f and endpoint <> e) >= 6 then delete from ff_push where endpoint = (select endpoint from ff_push where "familieId" = f order by "erstelltAm" limit 1); end if;
  insert into ff_push (endpoint, "familieId", p256dh, auth) values (e, f, left(d #>> '{keys,p256dh}', 200), left(d #>> '{keys,auth}', 100))
  on conflict (endpoint) do update set "familieId" = excluded."familieId", p256dh = excluded.p256dh, auth = excluded.auth, "erstelltAm" = now();
end $$;
create or replace function ff_push_aus(adresse text) returns void language sql security definer set search_path = public as $$ delete from ff_push where endpoint = adresse and "familieId" = ff_familie() $$;
-- Löscht eine Familie samt Kindern. Offene Anmeldungen werden frei, Restguthaben verfällt. Der Zugang (auth.users) geht mit, ausser die Adresse gehört zu FCF Staff.
create or replace function ff_familie_weg(fid text) returns void language plpgsql security definer set search_path = public as $$
declare m text;
begin
  perform 1 from ff_termine where id in (select a."terminId" from ff_anmeldungen a join ff_kinder k on k.id = a."kindId" where k."familieId" = fid) order by id for update;
  update ff_anmeldungen set status = 'abgemeldet', "geaendertAm" = now() where status in ('angemeldet', 'wartet') and not anwesend and "kindId" in (select id from ff_kinder where "familieId" = fid)
    and "terminId" in (select id from ff_termine where not ff_vorbei(datum, bis));
  update ff_karten set rest = 0 where "familieId" = fid;
  delete from ff_familien where id = fid returning email into m;
  delete from auth.users u where lower(u.email) = m and not exists (select 1 from benutzer b where lower(b.email) = m);
end $$;
create or replace function ff_konto_loeschen() returns void language sql security definer set search_path = public as $$ select ff_familie_weg(ff_familie()) $$;

-- ---------- FCF Staff ----------
-- Leitung sieht alles, Trainer die Termine und die Kinderliste der eigenen Nachmittage (Telefon nur am Trainingstag), der Shop nur Preise und eigene Verkäufe
create or replace function ff_liste() returns json language plpgsql stable security definer set search_path = public as $$
declare r text := app_rolle(); lt boolean := ff_leitung(); ich text := app_person(); mail text := lower(app_email()); shop boolean := coalesce(r = 'shop', false);
begin
  if r is null then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return json_build_object('leitung', lt, 'verkauf', lt or shop, 'personId', ich,
    'dabei', coalesce((select json_agg(t.datum order by t.datum) from ff_zusagen z join ff_termine t on t.id = z."terminId" where z."personId" = ich and z.dabei and t.status = 'offen' and ff_vorbei(t.datum, t.bis) and t.datum >= ff_heute() - 400), '[]'::json),   -- eigene Nachmittage für die Entschädigung
    'einstellung', (select case when lt then to_json(e) else json_build_object('aktiv', e.aktiv, 'titel', e.titel, 'pakete', e.pakete) end from ff_einstellung e where e.id = 1),
    'kurse', coalesce((select json_agg(json_build_object('id', k.id, 'name', k.name, 'art', k.art, 'jgVon', k."jgVon", 'jgBis', k."jgBis", 'baelle', case when k.art = 'ganz' then ff_kurs_baelle(k.id) end, 'preis', case when k.art = 'ganz' then ff_kurs_preis(k.id) end, 'plaetze', k.plaetze, 'helferProTag', k."helferProTag", 'text', k.text, 'whatsapp', k.whatsapp, 'sichtbar', k.sichtbar, 'belegt', ff_kurs_belegt(k.id),
        'warten', case when k.art = 'ganz' then (select count(*) from ff_warteliste w where w."kursId" = k.id) end,
        'warteliste', case when lt and k.art = 'ganz' then coalesce((select json_agg(json_build_object('name', n.vorname || ' ' || n.nachname, 'jahrgang', n.jahrgang, 'eltern', f.name, 'handy', f.handy, 'am', w.am, 'vorrang', ff_vorrang(n.id), 'bis', case when w."angebotBis" > now() then w."angebotBis" end) order by w."angebotBis" nulls last, ff_vorrang(n.id) desc, w.am)
          from ff_warteliste w join ff_kinder n on n.id = w."kindId" join ff_familien f on f.id = n."familieId" where w."kursId" = k.id), '[]'::json) else '[]'::json end,
        'laeuft', exists (select 1 from ff_termine t where t."kursId" = k.id and t.status = 'offen' and not ff_vorbei(t.datum, t.bis)),
        'kinder', case when lt and k.art = 'ganz' then coalesce((select json_agg(json_build_object('karteId', c.id, 'name', n.vorname || ' ' || n.nachname, 'jahrgang', n.jahrgang, 'eltern', f.name, 'handy', f.handy, 'helfer', coalesce((select json_agg(json_build_object('terminId', h."terminId", 'datum', t.datum, 'gilt', t.status = 'offen', 'uebernommen', h."uebernommenVon" is not null, 'name', h.name, 'handy', h.handy, 'wissen', h.wissen) order by t.datum, t.von)
            from ff_helfer h join ff_termine t on t.id = h."terminId" where h."karteId" = c.id), '[]'::json), 'war', (select count(*) from ff_anmeldungen a where a."karteId" = c.id and a.anwesend)) order by n.vorname, n.nachname)
          from ff_karten c join ff_kinder n on n.id = c."kindId" join ff_familien f on f.id = n."familieId" where c."kursId" = k.id and c.status = 'eingeloest'), '[]'::json) else '[]'::json end) order by (select min(t.datum) from ff_termine t where t."kursId" = k.id and not ff_vorbei(t.datum, t.bis)), k."jgVon" desc nulls last, k.name) from ff_kurse k), '[]'::json),
    'termine', case when shop then '[]'::json else coalesce((select json_agg(json_build_object('id', t.id, 'kursId', t."kursId", 'ersatzFuer', t."ersatzFuer", 'datum', t.datum, 'von', to_char(t.von, 'HH24:MI'), 'bis', to_char(t.bis, 'HH24:MI'), 'ort', t.ort, 'proTrainer', t."proTrainer",
        'hinweis', t.hinweis, 'status', t.status, 'grund', t.grund, 'gemeldetAm', t."gemeldetAm", 'plaetze', ff_plaetze(t.id), 'belegt', ff_belegt(t.id), 'warten', ff_warten_anzahl(t.id), 'vorbei', ff_vorbei(t.datum, t.bis),
        'ich', (select z.dabei from ff_zusagen z where z."terminId" = t.id and z."personId" = ich),
        'trainer', coalesce((select json_agg(json_build_object('personId', z."personId", 'name', trim(coalesce(p.vorname, '') || ' ' || coalesce(p.nachname, '')), 'dabei', z.dabei) order by p.vorname, p.nachname)
          from ff_zusagen z join personen p on p.id = z."personId" where z."terminId" = t.id and (lt or z.dabei)), '[]'::json),
        'helfer', case when k."helferProTag" is not null and (lt or exists (select 1 from ff_zusagen z where z."terminId" = t.id and z."personId" = ich and z.dabei)) then coalesce((select json_agg(json_build_object('name', h.name, 'wissen', h.wissen, 'kind', n.vorname, 'handy', case when lt or t.datum = ff_heute() then h.handy end) order by h.am)
          from ff_helfer h join ff_karten c on c.id = coalesce(h."uebernommenVon", h."karteId") left join ff_kinder n on n.id = c."kindId" where h."terminId" = t.id), '[]'::json) end,
        'liste', (lt or exists (select 1 from ff_zusagen z where z."terminId" = t.id and z."personId" = ich and z.dabei))) order by t.datum, t.von)
      from ff_termine t join ff_kurse k on k.id = t."kursId" where t.datum >= ff_heute() - case when lt then 400 else 7 end), '[]'::json) end,
    'karten', case when lt or shop then coalesce((select json_agg(json_build_object('id', c.id, 'code', case when c.status = 'verkauft' then c.code else left(c.code, 8) || '…' end, 'anzahl', c.anzahl, 'rest', c.rest, 'betrag', c.betrag, 'stelle', c.stelle, 'zahlart', c.zahlart,
        'status', c.status, 'verkauftAm', c."verkauftAm", 'verkauftVon', case when lt then c."verkauftVon" end, 'eigen', c."verkauftVon" = mail, 'gueltigBis', c."gueltigBis", 'grund', c.grund, 'bemerkung', c.bemerkung, 'quittung', c.quittung) order by c."verkauftAm" desc)
      from ff_karten c where c."kursId" is null and not c.geschenk and (lt or (c."verkauftVon" = mail and c."verkauftAm" > now() - interval '30 days'))), '[]'::json) else '[]'::json end,
    'familien', case when lt then coalesce((select json_agg(json_build_object('id', f.id, 'name', f.name, 'email', f.email, 'handy', f.handy, 'guthaben', ff_guthaben(f.id), 'push', exists (select 1 from ff_push p where p."familieId" = f.id),
        'kinder', coalesce((select json_agg(json_build_object('id', k.id, 'name', k.vorname || ' ' || k.nachname, 'jahrgang', k.jahrgang, 'ausnahmen', k.ausnahmen, 'warImTeam', k."warImTeam", 'vorrang', ff_vorrang(k.id),
            'besucht', (select count(*) from ff_anmeldungen a where a."kindId" = k.id and a.anwesend)) order by k.jahrgang) from ff_kinder k where k."familieId" = f.id), '[]'::json)) order by f.name)
      from ff_familien f), '[]'::json) else '[]'::json end,
    'team', case when lt then coalesce((select json_agg(json_build_object('id', x.id, 'kindId', x."kindId", 'status', x.status, 'am', x.am, 'entschiedenAm', x."entschiedenAm", 'name', n.vorname || ' ' || n.nachname, 'jahrgang', n.jahrgang, 'eltern', f.name, 'handy', f.handy,
        'kurs', (select string_agg(ku.name, ', ') from ff_karten c join ff_kurse ku on ku.id = c."kursId" where c."kindId" = n.id and c.status = 'eingeloest'),
        'note', case when ist_leitung() then b.note end, 'n', case when ist_leitung() then b.n end, 'per', b.per) order by x.status = 'gemeldet' desc, n.jahrgang desc, case when ist_leitung() then b.note end desc nulls last, x.am)
      from ff_team x join ff_kinder n on n.id = x."kindId" join ff_familien f on f.id = n."familieId"
        left join lateral (select round(avg(z.note), 1) note, count(*) n, z."saisonId" || '|' || z.halbjahr per from bewertungen z where z."spielerId" = x."kindId" and z.note is not null group by z."saisonId", z.halbjahr order by z."saisonId" desc, z.halbjahr desc limit 1) b on true
      where x.status = 'gemeldet' or x.status <> 'zurueck' and x."entschiedenAm" > now() - interval '200 days'), '[]'::json) else '[]'::json end,
    'jahrgaenge', case when lt then coalesce((select json_agg(json_build_object('jahrgang', x.jg, 'anmeldungen', x.n, 'kinder', x.kinder) order by x.jg) from (   -- gleiche Zeitspanne wie die Termine oben
        select coalesce(k.jahrgang, a."ohneJahrgang") jg, count(*) n, count(distinct coalesce(a."kindId", a.id)) kinder from ff_anmeldungen a join ff_termine t on t.id = a."terminId" left join ff_kinder k on k.id = a."kindId"
        where a.status = 'angemeldet' and t.status = 'offen' and t.datum >= ff_heute() - 400 group by 1) x), '[]'::json) else '[]'::json end);
end $$;
create or replace function ff_kinderliste(tid text) returns json language plpgsql stable security definer set search_path = public as $$
declare t ff_termine; lt boolean := ff_leitung(); tel boolean;
begin
  select * into t from ff_termine where id = tid; if t.id is null then raise exception 'Termin nicht gefunden'; end if;
  if not lt and not exists (select 1 from ff_zusagen where "terminId" = tid and "personId" = app_person() and dabei) then raise exception 'Die Liste sehen nur Trainer, die an diesem Nachmittag dabei sind' using errcode = '42501'; end if;
  tel := lt or t.datum = ff_heute();
  return coalesce((select json_agg(json_build_object('id', a.id, 'vorname', coalesce(k.vorname, a."ohneName", 'Gelöscht'), 'nachname', k.nachname, 'jahrgang', coalesce(k.jahrgang, a."ohneJahrgang"), 'anwesend', a.anwesend,
      'eltern', case when tel then f.name end, 'handy', case when tel then coalesce(f.handy, a."ohneHandy") end, 'ohne', a."ohneName" is not null, 'bezahlt', a.bezahlt, 'fehlt', a.status = 'abgemeldet', 'wartet', a.status = 'wartet', 'gast', ff_ganz(t."kursId") and exists (select 1 from ff_karten c where c.id = a."karteId" and c."kursId" is null)) order by a.status = 'wartet', case when a.status = 'wartet' then a."erstelltAm" end, lower(coalesce(k.vorname, a."ohneName", 'Gelöscht')), k.nachname)
    from ff_anmeldungen a left join ff_kinder k on k.id = a."kindId" left join ff_familien f on f.id = k."familieId" where a."terminId" = tid and (a.status in ('angemeldet', 'wartet') or (a.status = 'abgemeldet' and ff_ganz(t."kursId") and exists (select 1 from ff_karten c where c.id = a."karteId" and c."kindId" = a."kindId")))), '[]'::json);
end $$;
-- Trainer für sich, Leitung auch für andere. dabei = null setzt zurück auf «Offen»
create or replace function ff_zusage(tid text, dabei boolean, pid text default null) returns void language plpgsql security definer set search_path = public as $$
declare t ff_termine; p text := coalesce(nullif(pid, ''), app_person());
begin
  perform ff_schreibt('team');
  if p is distinct from app_person() and not ff_leitung() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if p is null or not exists (select 1 from personen where id = p) then raise exception 'Dein Zugang ist mit keiner Person verknüpft'; end if;
  select * into t from ff_termine where id = tid for update; if t.id is null then raise exception 'Termin nicht gefunden'; end if;
  if t.status <> 'offen' then raise exception 'Dieser Nachmittag ist abgesagt'; end if; if ff_vorbei(t.datum, t.bis) then raise exception 'Dieser Nachmittag ist vorbei'; end if;
  if ff_zusage.dabei is null then delete from ff_zusagen z where z."terminId" = tid and z."personId" = p; return; end if;
  if ff_zusage.dabei and exists (select 1 from ff_zusagen z join ff_termine y on y.id = z."terminId" where z."personId" = p and z.dabei and y.id <> tid and y.status = 'offen' and y.datum = t.datum and y.von < t.bis and y.bis > t.von) then
    raise exception '%', to_char(t.datum, 'FMDD.FMMM.') || ': Zu dieser Zeit ist die Person schon in einem anderen Kurs dabei'; end if;
  insert into ff_zusagen ("terminId", "personId", dabei, von) values (tid, p, ff_zusage.dabei, lower(app_email()))
  on conflict ("terminId", "personId") do update set dabei = excluded.dabei, am = now(), von = excluded.von;
end $$;
-- Leitung: eine Person für alle kommenden Termine eines Kurses eintragen
create or replace function ff_kurs_zusage(kurs text, pid text) returns int language plpgsql security definer set search_path = public as $$
declare x text; n int := 0;
begin
  perform ff_schreibt('leitung'); if nullif(pid, '') is null then raise exception 'Bitte eine Person wählen'; end if;
  for x in select id from ff_termine where "kursId" = kurs and status = 'offen' and not ff_vorbei(datum, bis) order by datum, von loop perform ff_zusage(x, true, pid); n := n + 1; end loop; return n;
end $$;
-- Abhaken und Kind ohne Anmeldung: Trainer nur am Trainingstag und nur, wenn sie dabei sind
create or replace function ff_am_platz(tid text) returns void language plpgsql stable security definer set search_path = public as $$
declare t ff_termine;
begin
  perform ff_schreibt('team'); select * into t from ff_termine where id = tid; if t.id is null then raise exception 'Termin nicht gefunden'; end if;
  if t.status <> 'offen' then raise exception 'Dieser Nachmittag ist abgesagt'; end if;
  if t.datum > ff_heute() then raise exception 'Abhaken geht erst am Trainingstag'; end if;
  if not ff_leitung() and not (t.datum = ff_heute() and exists (select 1 from ff_zusagen where "terminId" = tid and "personId" = app_person() and dabei)) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
end $$;
create or replace function ff_anwesend(aid text, ja boolean) returns void language plpgsql security definer set search_path = public as $$
declare a ff_anmeldungen;
begin
  select * into a from ff_anmeldungen where id = aid; perform ff_am_platz(a."terminId");
  update ff_anmeldungen set anwesend = coalesce(ja, false), "anwesendVon" = lower(app_email()), "geaendertAm" = now() where id = aid and status = 'angemeldet'; if not found then raise exception 'Das Kind ist nicht mehr angemeldet'; end if;
end $$;
create or replace function ff_ohne_anmeldung(tid text, d jsonb) returns void language plpgsql security definer set search_path = public as $$
declare n text := left(trim(coalesce(d ->> 'name', '')), 100); j text := coalesce(d ->> 'jahrgang', ''); h text := left(trim(coalesce(d ->> 'handy', '')), 30);
begin
  perform ff_am_platz(tid);
  if n = '' then raise exception 'Bitte den Namen des Kindes angeben'; end if; if j <> '' and j !~ '^20\d\d$' then raise exception 'Bitte den Jahrgang prüfen'; end if;
  if length(regexp_replace(h, '\D', '', 'g')) not between 9 and 15 then raise exception 'Bitte die Handynummer der Eltern angeben, für den Notfall'; end if;
  insert into ff_anmeldungen ("terminId", "ohneName", "ohneJahrgang", "ohneHandy", bezahlt, anwesend, "anwesendVon") values (tid, n, nullif(j, '')::int, h, coalesce((d ->> 'bezahlt')::boolean, false), true, lower(app_email()));
end $$;
-- Eintrag «ohne Anmeldung» wieder entfernen (Tippfehler)
create or replace function ff_ohne_weg(aid text) returns void language plpgsql security definer set search_path = public as $$
declare a ff_anmeldungen;
begin select * into a from ff_anmeldungen where id = aid and "ohneName" is not null; perform ff_am_platz(a."terminId"); delete from ff_anmeldungen where id = a.id; end $$;

create or replace function ff_einstellung_speichern(d jsonb) returns void language plpgsql security definer set search_path = public as $$
declare x jsonb; p jsonb; fe jsonb; zahlen int[];
begin
  perform ff_schreibt('leitung');
  p := coalesce(d -> 'pakete', '[]'); if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 6 then raise exception 'Bitte mindestens eine Karte mit Preis angeben'; end if;
  for x in select * from jsonb_array_elements(p) loop
    if coalesce(x ->> 'anzahl', '') !~ '^\d{1,2}$' or (x ->> 'anzahl')::int not between 1 and 50 or coalesce(x ->> 'preis', '') !~ '^\d{1,4}(\.\d{1,2})?$' then raise exception 'Bitte Anzahl und Preis der Karten prüfen'; end if;
    if (x ->> 'anzahl')::int = any(zahlen) then raise exception 'Jede Anzahl darf nur einmal vorkommen'; end if; zahlen := zahlen || (x ->> 'anzahl')::int;
  end loop;
  fe := coalesce(d -> 'ferien', '[]');
  for x in select * from jsonb_array_elements(fe) loop if (x ->> 'bis')::date < (x ->> 'von')::date then raise exception 'Bitte die Daten der Schulferien prüfen'; end if; end loop;
  if coalesce(d ->> 'whatsapp', '') !~ '^(https://(www\.)?whatsapp\.com/channel/\S+)?$' then raise exception 'Der Link zum WhatsApp-Kanal beginnt mit https://whatsapp.com/channel/'; end if;
  if coalesce(d ->> 'neuanmeldung', '') !~ '^(https://\S+)?$' then raise exception 'Der Link zur Neuanmeldung muss mit https:// beginnen'; end if;
  if coalesce((d ->> 'aktiv')::boolean, false) and coalesce(trim(d ->> 'datenschutz'), '') = '' then raise exception 'Vor dem Veröffentlichen braucht es den Text zum Datenschutz'; end if;
  update ff_einstellung set aktiv = coalesce((d ->> 'aktiv')::boolean, false), titel = coalesce(left(nullif(trim(d ->> 'titel'), ''), 80), 'Fussball für Alle'), text = left(nullif(trim(d ->> 'text'), ''), 3000), fuer = left(nullif(trim(d ->> 'fuer'), ''), 120),
    pakete = (select jsonb_agg(jsonb_build_object('anzahl', (y ->> 'anzahl')::int, 'preis', (y ->> 'preis')::numeric) order by (y ->> 'anzahl')::int) from jsonb_array_elements(p) y),
    ferien = (select coalesce(jsonb_agg(jsonb_build_object('name', left(coalesce(y ->> 'name', ''), 60), 'von', (y ->> 'von')::date, 'bis', (y ->> 'bis')::date) order by y ->> 'von'), '[]') from jsonb_array_elements(fe) y),
    whatsapp = nullif(d ->> 'whatsapp', ''), neuanmeldung = nullif(d ->> 'neuanmeldung', ''), kontakt = left(nullif(trim(d ->> 'kontakt'), ''), 200), "verkaufText" = coalesce(left(nullif(trim(d ->> 'verkaufText'), ''), 200), 'im Beizli und im Sportshop'),
    datenschutz = left(nullif(trim(d ->> 'datenschutz'), ''), 6000),
    "onlineKauf" = coalesce(d ->> 'onlineKauf', "onlineKauf"), agb = case when d ? 'agb' then left(nullif(trim(d ->> 'agb'), ''), 6000) else agb end, impressum = case when d ? 'impressum' then left(nullif(trim(d ->> 'impressum'), ''), 2000) else impressum end where id = 1;
  if exists (select 1 from ff_einstellung where id = 1 and "onlineKauf" = 'an' and (agb is null or impressum is null)) then raise exception 'Für den Online-Kauf braucht es Impressum und Verkaufsbedingungen'; end if;
end $$;
-- Kurs anlegen oder ändern. termine: neue Termine [{datum, von, bis, ort}], bestehende bleiben, doppelte lässt die Funktion weg. Die Art lässt sich nach dem Anlegen nicht mehr ändern.
create or replace function ff_kurs_speichern(d jsonb) returns json language plpgsql security definer set search_path = public as $$
declare k ff_kurse; n text := left(nullif(trim(d ->> 'name'), ''), 80); a text := coalesce(d ->> 'art', 'einzeln'); jv int; jb int; pl int; pt int; hp int; x jsonb; neu int := 0; dt jsonb := coalesce(d -> 'termine', '[]');
begin
  perform ff_schreibt('leitung');
  if nullif(d ->> 'id', '') is not null then select * into k from ff_kurse where id = d ->> 'id' for update; if k.id is null then raise exception 'Kurs nicht gefunden'; end if; a := k.art; end if;
  if n is null then raise exception 'Bitte einen Namen angeben'; end if;
  if a not in ('einzeln', 'ganz') then raise exception 'Bitte die Art der Anmeldung wählen'; end if;
  if coalesce(d ->> 'jgVon', '') !~ '^(20\d\d)?$' or coalesce(d ->> 'jgBis', '') !~ '^(20\d\d)?$' then raise exception 'Bitte die Jahrgänge mit vier Ziffern angeben'; end if;
  jv := nullif(d ->> 'jgVon', '')::int; jb := nullif(d ->> 'jgBis', '')::int; if jb < jv then raise exception 'Bitte die Jahrgänge prüfen, zuerst der ältere, zum Beispiel 2016 bis 2018'; end if;
  if coalesce(trim(d ->> 'whatsapp'), '') !~ '^(https://(www\.)?whatsapp\.com/channel/\S+)?$' then raise exception 'Der WhatsApp-Link beginnt mit https://whatsapp.com/channel/'; end if;
  if a = 'ganz' then
    if coalesce(d ->> 'plaetze', '') !~ '^\d{1,3}$' or (d ->> 'plaetze')::int not between 1 and 200 then raise exception 'Bitte die Plätze im Kurs angeben (1 bis 200)'; end if; pl := (d ->> 'plaetze')::int;
    if coalesce(d ->> 'helferProTag', '') !~ '^\d?$' then raise exception 'Bitte Helfer pro Termin prüfen (0 bis 9)'; end if; hp := case when d ? 'helferProTag' then nullif(nullif(d ->> 'helferProTag', '')::int, 0) else k."helferProTag" end;
    if k.id is not null and pl < ff_kurs_belegt(k.id) then raise exception 'Es sind schon % Plätze vergeben', ff_kurs_belegt(k.id); end if;
  end if;
  if jsonb_typeof(dt) <> 'array' or jsonb_array_length(dt) > 200 then raise exception 'Bitte die Termine prüfen'; end if;
  if k.id is null then
    if jsonb_array_length(dt) = 0 then raise exception 'Ein Kurs braucht mindestens einen Termin'; end if;
    insert into ff_kurse (name, art, "jgVon", "jgBis", preis, plaetze, "helferProTag", text, whatsapp, sichtbar, "erstelltVon") values (n, a, jv, jb, case a when 'ganz' then 0 end, pl, hp, left(nullif(trim(d ->> 'text'), ''), 2000), nullif(trim(d ->> 'whatsapp'), ''), coalesce((d ->> 'sichtbar')::boolean, true), lower(app_email())) returning * into k;
  else
    if not coalesce((d ->> 'sichtbar')::boolean, true) and (ff_kurs_belegt(k.id) > 0 or exists (select 1 from ff_anmeldungen y join ff_termine t on t.id = y."terminId" where t."kursId" = k.id and y.status in ('angemeldet', 'wartet') and not ff_vorbei(t.datum, t.bis)) or exists (select 1 from ff_warteliste where "kursId" = k.id)) then raise exception 'Es sind schon Kinder angemeldet, der Kurs muss sichtbar bleiben'; end if;
    update ff_kurse set name = n, "jgVon" = jv, "jgBis" = jb, plaetze = pl, "helferProTag" = hp, text = left(nullif(trim(d ->> 'text'), ''), 2000), whatsapp = nullif(trim(d ->> 'whatsapp'), ''), sichtbar = coalesce((d ->> 'sichtbar')::boolean, true) where id = k.id;
  end if;
  if jsonb_array_length(dt) > 0 then
    if coalesce(d ->> 'proTrainer', '') !~ '^\d{1,2}$' or (d ->> 'proTrainer')::int not between 1 and 50 then raise exception 'Bitte Kinder pro Trainer prüfen (1 bis 50)'; end if; pt := (d ->> 'proTrainer')::int;
    for x in select * from jsonb_array_elements(dt) loop
      if nullif(x ->> 'datum', '') is null or nullif(x ->> 'von', '') is null or nullif(x ->> 'bis', '') is null or (x ->> 'bis')::time <= (x ->> 'von')::time then raise exception 'Bitte Datum und Zeit prüfen'; end if;
      insert into ff_termine ("kursId", datum, von, bis, ort, "proTrainer", "erstelltVon") values (k.id, (x ->> 'datum')::date, (x ->> 'von')::time, (x ->> 'bis')::time, left(nullif(trim(x ->> 'ort'), ''), 120), pt, lower(app_email())) on conflict do nothing;
      if found then neu := neu + 1; end if;
    end loop;
    perform ff_einschreiben(k.id);
  end if;
  return json_build_object('id', k.id, 'neu', neu);
end $$;
create or replace function ff_kurs_loeschen(kurs text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform ff_schreibt('leitung'); perform 1 from ff_kurse where id = kurs for update;
  if exists (select 1 from ff_anmeldungen a join ff_termine t on t.id = a."terminId" where t."kursId" = kurs) or exists (select 1 from ff_karten where "kursId" = kurs) then raise exception 'Zu diesem Kurs gibt es Anmeldungen oder Karten. Bitte die Termine einzeln absagen.'; end if;
  delete from ff_termine where "kursId" = kurs; delete from ff_kurse where id = kurs;
end $$;
-- Leitung nimmt ein Kind aus einem ganzen Kurs, zum Beispiel nach einer Verletzung. Der Platz ist wieder frei, eine Rückzahlung macht die Geschäftsstelle.
create or replace function ff_kurs_austragen(cid text) returns void language plpgsql security definer set search_path = public as $$
declare c ff_karten;
begin
  perform ff_schreibt('leitung');
  select * into c from ff_karten where id = cid and "kursId" is not null and "kindId" is not null; if c.id is null then raise exception 'Das Kind ist nicht in diesem Kurs'; end if;
  perform 1 from ff_kurse where id = c."kursId" for update;
  update ff_anmeldungen a set status = 'abgemeldet', "geaendertAm" = now() from ff_termine t where t.id = a."terminId" and a."karteId" = cid and a.status = 'angemeldet' and not a.anwesend and not ff_vorbei(t.datum, t.bis);
  update ff_karten set "kindId" = null where id = cid;
end $$;
-- Entscheid nach der Evaluation. Die Eltern bekommen eine Mail. Wer ins Team kommt, meldet sich mit dem normalen Formular an.
create or replace function ff_team_entscheid(mid text, team boolean) returns void language plpgsql security definer set search_path = public as $$
declare k text;
begin
  perform ff_schreibt('leitung'); if not ist_leitung() then raise exception 'Keine Berechtigung: Das entscheidet die Sportleitung'; end if;
  update ff_team set status = case when team then 'team' else 'play' end, "entschiedenAm" = now(), von = lower(app_email()) where id = mid and status = 'gemeldet' returning "kindId" into k; if k is null then raise exception 'Diese Meldung ist schon entschieden'; end if;
  if team then update ff_kinder set "warImTeam" = true where id = k; end if;
  update spieler set aktiv = false, geaendert = now() where id = k;
  insert into ff_post ("kindId", art) values (k, case when team then 'team_ja' else 'team_nein' end);
end $$;
create or replace function ff_war_im_team(kid text, ja boolean) returns void language plpgsql security definer set search_path = public as $$
begin perform ff_schreibt('leitung'); update ff_kinder set "warImTeam" = ja where id = kid; if not found then raise exception 'Kind nicht gefunden'; end if; end $$;
-- Kind mit anderem Jahrgang für bestimmte Kurse freigeben
create or replace function ff_ausnahme(kid text, kurse text[]) returns void language plpgsql security definer set search_path = public as $$
begin perform ff_schreibt('leitung'); update ff_kinder set ausnahmen = coalesce((select array_agg(id) from ff_kurse where id = any(ff_ausnahme.kurse)), '{}') where id = kid; if not found then raise exception 'Kind nicht gefunden'; end if; end $$;
create or replace function ff_termin_speichern(d jsonb) returns text language plpgsql security definer set search_path = public as $$
declare t ff_termine; dt date := nullif(d ->> 'datum', '')::date; v time := nullif(d ->> 'von', '')::time; b time := nullif(d ->> 'bis', '')::time; r text; k text := coalesce((select "kursId" from ff_termine where id = nullif(d ->> 'id', '')), nullif(d ->> 'kursId', ''));
begin
  perform ff_schreibt('leitung');
  if dt is null or v is null or b is null or b <= v then raise exception 'Bitte Datum und Zeit prüfen'; end if;
  if coalesce(d ->> 'proTrainer', '') !~ '^\d{1,2}$' or (d ->> 'proTrainer')::int not between 1 and 50 then raise exception 'Bitte Kinder pro Trainer prüfen (1 bis 50)'; end if;
  perform 1 from ff_kurse where id = k for update; if not found then raise exception 'Bitte zuerst einen Kurs wählen'; end if;
  if exists (select 1 from ff_termine x where x."kursId" = k and x.datum = dt and x.von = v and x.id is distinct from nullif(d ->> 'id', '')) then raise exception 'An diesem Tag gibt es schon einen Termin zur gleichen Zeit'; end if;
  if nullif(d ->> 'id', '') is null then
    insert into ff_termine ("kursId", datum, von, bis, ort, "proTrainer", hinweis, "erstelltVon") values (k, dt, v, b, left(nullif(trim(d ->> 'ort'), ''), 120), (d ->> 'proTrainer')::int, left(nullif(trim(d ->> 'hinweis'), ''), 300), lower(app_email())) returning id into r; perform ff_einschreiben(k); return r;
  end if;
  select * into t from ff_termine where id = d ->> 'id' for update; if t.id is null then raise exception 'Termin nicht gefunden'; end if;
  if dt <> t.datum and ff_belegt(t.id) + ff_warten_anzahl(t.id) > 0 then raise exception 'Es sind schon Kinder angemeldet. Bitte absagen und einen neuen Termin anlegen, damit alle davon erfahren.'; end if;
  update ff_termine set datum = dt, von = v, bis = b, ort = left(nullif(trim(d ->> 'ort'), ''), 120), "proTrainer" = (d ->> 'proTrainer')::int, hinweis = left(nullif(trim(d ->> 'hinweis'), ''), 300) where id = t.id;
  return t.id;
end $$;
create or replace function ff_termin_loeschen(tid text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform ff_schreibt('leitung'); perform 1 from ff_termine where id = tid for update;
  if exists (select 1 from ff_anmeldungen where "terminId" = tid) then raise exception 'Zu diesem Termin gibt es Anmeldungen. Bitte absagen statt löschen.'; end if;
  delete from ff_termine where id = tid;
end $$;
-- Absagen: jedes angemeldete Kind bekommt den Nachmittag zurück. Die Mitteilung an die Eltern verschickt danach die Edge Function «fussball».
-- ersatz: freiwilliger Ersatztermin mit gleicher Zeit und gleichem Ort. In einem ganzen Kurs sind dort gleich alle Kinder eingetragen.
create or replace function ff_absagen(tid text, grund text, ersatz date) returns json language plpgsql security definer set search_path = public as $$
declare t ff_termine; a record; n int := 0; ganz boolean; gibt boolean;
begin
  perform ff_schreibt('leitung');
  select * into t from ff_termine where id = tid for update; if t.id is null then raise exception 'Termin nicht gefunden'; end if; ganz := ff_ganz(t."kursId");
  if t.status = 'abgesagt' then raise exception 'Dieser Nachmittag ist schon abgesagt'; end if; if ff_vorbei(t.datum, t.bis) then raise exception 'Dieser Nachmittag ist vorbei'; end if;
  if ersatz is not null then
    if ersatz < ff_heute() or ersatz = t.datum then raise exception 'Bitte das Datum für den Ersatz prüfen'; end if;
    if exists (select 1 from ff_termine x where x."kursId" = t."kursId" and x.datum = ersatz and x.von = t.von) then raise exception 'An diesem Tag hat der Kurs schon einen Termin'; end if;
    insert into ff_termine ("kursId", datum, von, bis, ort, "proTrainer", "ersatzFuer", "erstelltVon") values (t."kursId", ersatz, t.von, t.bis, t.ort, t."proTrainer", tid, lower(app_email()));
  end if;
  update ff_termine set status = 'abgesagt', grund = left(nullif(trim(ff_absagen.grund), ''), 200), "abgesagtAm" = now(), "gemeldetAm" = null where id = tid;
  -- Einzelne Nachmittage: Ball immer zurück. Ganzer Kurs: nur ohne Ersatz, dafür auch für Kinder, die sich für diesen Tag abgemeldet haben.
  for a in select y.id, y."karteId" from ff_anmeldungen y where y."terminId" = tid and (y.status in ('angemeldet', 'wartet') or (ganz and y.status = 'abgemeldet' and exists (select 1 from ff_karten c where c.id = y."karteId" and c."kindId" = y."kindId"))) order by y."karteId" loop
    gibt := a."karteId" is not null and not (ganz and ersatz is not null and exists (select 1 from ff_karten c where c.id = a."karteId" and c."kursId" is not null));   -- Gäste sind am Ersatztermin nicht eingetragen
    update ff_anmeldungen set status = 'abgesagt', anwesend = false, "geaendertAm" = now(), zurueck = ganz and gibt where id = a.id; if gibt then perform ff_zurueck(a."karteId"); end if; n := n + 1;
  end loop;
  if ganz then perform ff_einschreiben(t."kursId"); end if;
  return json_build_object('kinder', n);
end $$;
create or replace function ff_absagen(tid text, grund text) returns json language sql security definer set search_path = public as $$ select ff_absagen(ff_absagen.tid, ff_absagen.grund, null::date) $$;
-- Nur für die Edge Function: wem die Absage gemeldet wird. Setzt gleichzeitig den Stempel, damit nie zweimal gemeldet wird.
create or replace function ff_absage_holen(tid text) returns json language plpgsql security definer set search_path = public as $$
declare t ff_termine;
begin
  update ff_termine set "gemeldetAm" = now() where id = tid and status = 'abgesagt' and "gemeldetAm" is null returning * into t; if t.id is null then return null; end if;
  return json_build_object('datum', t.datum, 'grund', t.grund, 'kurs', (select name from ff_kurse where id = t."kursId"), 'ganz', ff_ganz(t."kursId"), 'ersatz', (select min(x.datum) from ff_termine x where x."ersatzFuer" = tid and x.status = 'offen'), 'abos', coalesce((select json_agg(json_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth)) from ff_push p
    where p."familieId" in (select k."familieId" from ff_anmeldungen a join ff_kinder k on k.id = a."kindId" where a."terminId" = tid and a.status = 'abgesagt')), '[]'::json));
end $$;

create or replace function ff_karte_neu(anzahl int, preis numeric, bis date, stelle text, zahlart text, bemerkung text, quittung text) returns json language plpgsql security definer set search_path = public as $$
declare c ff_karten; bem text := nullif(left(trim(ff_karte_neu.bemerkung), 300), ''); beleg text := nullif(trim(ff_karte_neu.quittung), '');
begin
  if ff_karte_neu.stelle is null or ff_karte_neu.stelle not in ('sportshop', 'beizli', 'geschaeftsstelle') then raise exception 'Verkaufsstelle wählen'; end if;
  if ff_karte_neu.zahlart is null or ff_karte_neu.zahlart not in ('twint', 'bar', 'karte', 'gratis') then raise exception 'Zahlart wählen'; end if;
  if ff_karte_neu.zahlart = 'gratis' and not ff_leitung() then raise exception 'Gratis-Karten gibt nur die Leitung heraus' using errcode = '42501'; end if;
  if ff_karte_neu.zahlart = 'gratis' and bem is null then raise exception 'Bei Gratis braucht es einen Kommentar'; end if;
  if ff_karte_neu.stelle = 'sportshop' and ff_karte_neu.zahlart <> 'gratis' and beleg is null then raise exception 'Beim Sportshop braucht es ein Foto der Quittung'; end if;
  if beleg is not null and not exists (select 1 from storage.objects o where o.bucket_id = 'ff-quittungen' and o.name = beleg and o.owner_id = auth.uid()::text) then raise exception 'Die Quittung ist nicht angekommen, bitte nochmals hochladen'; end if;
  if beleg is not null and exists (select 1 from ff_karten k where k.quittung = beleg) then raise exception 'Diese Quittung gehört schon zu einer Karte'; end if;
  insert into ff_karten (code, anzahl, rest, betrag, stelle, zahlart, "gueltigBis", "verkauftVon", bemerkung, quittung)
  values (ff_code(), ff_karte_neu.anzahl, ff_karte_neu.anzahl, case when ff_karte_neu.zahlart = 'gratis' then 0 else ff_karte_neu.preis end, ff_karte_neu.stelle, ff_karte_neu.zahlart, ff_karte_neu.bis, lower(app_email()), bem, beleg) returning * into c;
  return json_build_object('id', c.id, 'code', c.code);
end $$;
create or replace function ff_verkaufen(anzahl int, stelle text, zahlart text, bemerkung text, quittung text) returns json language plpgsql security definer set search_path = public as $$
declare preis numeric;
begin
  perform ff_schreibt('verkauf');
  select (p ->> 'preis')::numeric into preis from ff_einstellung e, jsonb_array_elements(e.pakete) p where (p ->> 'anzahl')::int = ff_verkaufen.anzahl; if preis is null then raise exception 'Diese Karte gibt es nicht'; end if;
  return ff_karte_neu(ff_verkaufen.anzahl, preis, ff_gueltig_bis(ff_heute()), ff_verkaufen.stelle, ff_verkaufen.zahlart, ff_verkaufen.bemerkung, ff_verkaufen.quittung);
end $$;
-- Bisheriger Aufruf ohne Kommentar und Quittung: bleibt für offene Fenster mit alter Fassung, mit den gleichen Regeln
create or replace function ff_verkaufen(anzahl int, stelle text, zahlart text) returns json language sql security definer set search_path = public as $$
  select ff_verkaufen(ff_verkaufen.anzahl, ff_verkaufen.stelle, ff_verkaufen.zahlart, null::text, null::text)
$$;
create or replace function ff_stornieren(cid text, grund text) returns void language plpgsql security definer set search_path = public as $$
declare c ff_karten;
begin
  perform ff_schreibt('verkauf');
  select * into c from ff_karten where id = cid for update; if c.id is null then raise exception 'Karte nicht gefunden'; end if;
  if not ff_leitung() and not (c."verkauftVon" = lower(app_email()) and (c."verkauftAm" at time zone 'Europe/Zurich')::date = ff_heute()) then raise exception 'Diese Karte kann nur die Leitung stornieren' using errcode = '42501'; end if;
  if c.status <> 'verkauft' then raise exception '%', case c.status when 'eingeloest' then 'Die Karte ist schon eingelöst und lässt sich nicht mehr stornieren' else 'Die Karte ist schon storniert' end; end if;
  if coalesce(trim(ff_stornieren.grund), '') = '' then raise exception 'Bitte einen Grund angeben'; end if;
  update ff_karten set status = 'storniert', rest = 0, grund = left(trim(ff_stornieren.grund), 300), "storniertAm" = now(), "storniertVon" = lower(app_email()) where id = cid;
end $$;

-- ---------- Datenschutz: täglich aufräumen ----------
-- Familien 12 Monate nach der letzten Teilnahme löschen, ausser es ist noch gültiges Guthaben da. Kinder ohne Anmeldung: Telefon nach 30 Tagen, Name nach 12 Monaten.
create or replace function ff_aufraeumen() returns int language plpgsql security definer set search_path = public as $$
declare f text; n int := 0;
begin
  for f in select x.id from ff_familien x where ff_guthaben(x.id) = 0
      and greatest(x."erstelltAm"::date, (select max(c."eingeloestAm")::date from ff_karten c where c."familieId" = x.id),
        (select max(t.datum) from ff_anmeldungen a join ff_kinder k on k.id = a."kindId" join ff_termine t on t.id = a."terminId" where k."familieId" = x.id)) < ff_heute() - interval '12 months' loop
    perform ff_familie_weg(f); n := n + 1; end loop;
  update ff_anmeldungen a set "ohneHandy" = null from ff_termine t where t.id = a."terminId" and a."ohneHandy" is not null and t.datum < ff_heute() - 30;
  update ff_anmeldungen a set "ohneName" = 'Gelöscht', "ohneJahrgang" = null from ff_termine t where t.id = a."terminId" and a."ohneName" is not null and a."ohneName" <> 'Gelöscht' and t.datum < ff_heute() - interval '12 months';
  delete from ff_post where am < now() - interval '60 days';
  delete from ff_zahlungen where status = 'offen' and am < now() - interval '60 days';
  return n;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('fussball-aufraeumen', '50 2 * * *', 'select public.ff_aufraeumen()');
    perform cron.schedule('fussball-helfer', '*/10 * * * *', 'select public.ff_helfer_tick()'); end if;
end $$;

-- Neue Funktionen sind in Postgres für alle ausführbar: zuerst alles sperren, dann gezielt öffnen. Frühere Funktionen, die hier nicht mehr stehen (zum Beispiel für die Kurskarte), sind damit gesperrt.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'ff\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if (select proname from pg_proc where oid = f) in ('ff_ich', 'ff_verlauf', 'ff_familie_speichern', 'ff_kind_speichern', 'ff_kind_loeschen', 'ff_anmelden', 'ff_warten', 'ff_kurs_warten', 'ff_team_melden', 'ff_team_entscheid', 'ff_war_im_team', 'ff_abmelden', 'ff_einloesen', 'ff_schenken', 'ff_schenken_zurueck', 'ff_kauf_start', 'ff_kauf_stand', 'ff_kurs_buchen', 'ff_helfer_speichern', 'ff_helfer_uebernehmen', 'ff_helfer_zurueck', 'ff_push_an', 'ff_push_aus', 'ff_konto_loeschen',
        'ff_liste', 'ff_kinderliste', 'ff_zusage', 'ff_anwesend', 'ff_ohne_anmeldung', 'ff_ohne_weg', 'ff_einstellung_speichern', 'ff_kurs_speichern', 'ff_kurs_loeschen', 'ff_kurs_austragen', 'ff_helfer_leitung', 'ff_kurs_zusage', 'ff_ausnahme', 'ff_termin_speichern', 'ff_termin_loeschen', 'ff_absagen', 'ff_verkaufen', 'ff_stornieren', 'ff_web')
      then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
grant execute on function ff_web() to anon;
grant execute on function ff_absage_holen(text), ff_helfer_holen(), ff_helfer_ok(text, text, text), ff_post_holen(), ff_post_ok(text), ff_kauf_sitzung(text, text), ff_kauf_ok(text, int, text, boolean, text, text, text), ff_kauf_zurueck(text, boolean) to service_role;
-- Nächtliche Sicherung und Edge Function (service_role): keine Namen, Mailadressen oder Telefonnummern von Familien
revoke all on ff_einstellung, ff_kurse, ff_termine, ff_familien, ff_kinder, ff_karten, ff_anmeldungen, ff_helfer, ff_helfer_mails, ff_zusagen, ff_push, ff_warteliste, ff_team, ff_post, ff_zahlungen from service_role;
grant select on ff_einstellung, ff_kurse, ff_termine, ff_zusagen, ff_karten, ff_zahlungen to service_role;
grant select (id, "terminId", "kindId", "karteId", status, anwesend, bezahlt, zurueck, "erstelltAm", "geaendertAm") on ff_anmeldungen to service_role;
grant select, delete on ff_push to service_role;
-- Quittungen des Sportshops: privat. Hochladen, wer verkaufen darf, ansehen die Leitung und wer sie hochgeladen hat. Kein Ändern, kein Löschen.
create or replace function ff_verkauf_darf() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((ff_leitung() or app_rolle() = 'shop') and lower(app_email()) = lower(auth.jwt() ->> 'email'), false)
$$;
revoke all on function ff_verkauf_darf() from public, anon;
grant execute on function ff_verkauf_darf(), ff_leitung() to authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('ff-quittungen', 'ff-quittungen', false, 5242880, array['image/jpeg', 'application/pdf']) on conflict (id) do nothing;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'ff_quittungen_lesen') then
    create policy ff_quittungen_lesen on storage.objects for select to authenticated using (bucket_id = 'ff-quittungen' and ((select public.ff_leitung()) or (owner_id = (select auth.uid())::text and (select public.ff_verkauf_darf())))); end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'ff_quittungen_hochladen') then
    create policy ff_quittungen_hochladen on storage.objects for insert to authenticated with check (bucket_id = 'ff-quittungen' and (select public.ff_verkauf_darf())); end if;
end $$;
-- Kontrolle: sollte 14 zeigen
select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'ff\_%';
