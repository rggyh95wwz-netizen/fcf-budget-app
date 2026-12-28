-- Teamspesen: Rechnung an den Verein (ab Saison 2027/28). Der Eintrag zählt zum Teambudget, wird aber niemandem ausbezahlt.
alter table ausgaben add column if not exists zahlweg text;      -- 'verein' = Rechnung geht an den Verein, leer = selber bezahlt
alter table ausgaben add column if not exists absprache text;    -- mit wem es abgesprochen ist

-- Gutschein für eine Konsumation im Beizli: gebunden an Spieler und Heimspieltag, verfällt am Ende des Tages.
-- Jeder Spieler hat einen festen Code (konsum_codes). Wer an welchem Tag Anrecht hat, steht im Aufgebot (konsumationen, eine Zeile pro Spieler und Tag).
-- Das Beizli braucht keinen Zugang zur App: beizli.html mit einem geheimen Link. «Neuer Link» in der App macht den alten ungültig.
-- Alle Tabellen sind gesperrt, gearbeitet wird nur über die Funktionen kg_*. Kann mehrmals ausgeführt werden.
create table if not exists konsum_einstellung (id int primary key default 1 check (id = 1), schluessel uuid not null default gen_random_uuid(), max numeric not null default 10 check (max > 0 and max <= 100));
insert into konsum_einstellung (id) values (1) on conflict do nothing;
create table if not exists konsum_codes ("mitgliedId" text primary key, code text not null unique, mail text, "gesendetAm" timestamptz, "erstelltAm" timestamptz not null default now());
create table if not exists konsumationen (id uuid primary key default gen_random_uuid(), "saisonId" text not null references saisons(id) on delete cascade, "teamId" text not null references teams(id) on delete cascade, datum date not null, gegner text not null default '', zeit text not null default '',
  "mitgliedId" text not null, name text not null, max numeric not null, betrag numeric, "eingeloestAm" timestamptz, "freigegebenVon" text, unique (datum, "mitgliedId"));
create index if not exists konsumationen_team on konsumationen ("saisonId", "teamId", datum);
do $$ declare t text; begin
  foreach t in array array['konsum_einstellung', 'konsum_codes', 'konsumationen'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, update on %I to service_role', t); end loop;
end $$;

-- Ein Spieltag endet um 3 Uhr früh, damit das Beizli nach Mitternacht noch einlösen kann
create or replace function kg_heute() returns date language sql stable set search_path = public as $$ select ((now() at time zone 'Europe/Zurich') - interval '3 hours')::date $$;
create or replace function kg_saison(d date) returns text language sql immutable set search_path = public as $$
  select y || '-' || lpad(((y + 1) % 100)::text, 2, '0') from (select extract(year from d)::int - case when extract(month from d) < 7 then 1 else 0 end y) x $$;
create or replace function kg_sieht(tid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(app_rolle() in ('admin', 'sportchef', 'vorstand', 'geschaeftsstelle') or (app_rolle() in ('trainer', 'funktionaer') and tid in (select app_teams())), false) $$;
-- Schreiben: Leitung oder Trainer des Teams, nicht in der Ansicht einer anderen Person
create or replace function kg_schreibt(tid text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((ist_leitung() or (app_rolle() in ('trainer', 'funktionaer') and tid in (select app_teams()))) and lower(app_email()) = lower(auth.jwt() ->> 'email'), false) $$;

-- Stand pro Saison: Spieltage mit Anzahl und Betrag, nur Teams, die man sehen darf
create or replace function kg_stand(p_saison text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if app_rolle() is null then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return jsonb_build_object('max', (select max from konsum_einstellung), 'schluessel', case when ist_leitung() then (select schluessel from konsum_einstellung) end, 'tage', coalesce((
    select jsonb_agg(to_jsonb(x) order by x.datum, x."teamId") from (
      select "teamId", datum, max(gegner) gegner, max(zeit) zeit, count(*) n, count(betrag) ein, coalesce(sum(betrag), 0) chf, coalesce(sum(max) filter (where betrag is null and datum >= kg_heute()), 0) offen
      from konsumationen where "saisonId" = p_saison and kg_sieht("teamId") group by "teamId", datum) x), '[]'));
end $$;
-- Spieler eines Teams mit Code und das Aufgebot der Spieltage
create or replace function kg_team(p_team text, p_saison text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not kg_sieht(p_team) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return jsonb_build_object('spieler', coalesce((select jsonb_agg(jsonb_build_object('id', m."ccId", 'nn', m.nachname, 'vn', m.vorname, 'code', c.code, 'mail', c.mail, 'gesendet', c."gesendetAm") order by m.nachname, m.vorname)
      from mitglieder m left join konsum_codes c on c."mitgliedId" = m."ccId" where m.spieler and m.aktiv and p_team = any(m."appTeams")), '[]'),
    'aufgebot', coalesce((select jsonb_agg(jsonb_build_object('datum', datum, 'id', "mitgliedId", 'name', name, 'betrag', betrag) order by datum, name) from konsumationen where "teamId" = p_team and "saisonId" = p_saison), '[]'));
end $$;
create or replace function kg_code() returns text language plpgsql volatile set search_path = public as $$
declare abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := extensions.gen_random_bytes(10); r text := 'BZ-'; i int; begin
  for i in 0..9 loop r := r || substr(abc, 1 + get_byte(b, i) % 32, 1); end loop; return r; end $$;
create or replace function kg_code_fuer(mid text) returns void language sql volatile security definer set search_path = public as $$
  insert into konsum_codes ("mitgliedId", code) values (mid, kg_code()) on conflict ("mitgliedId") do nothing $$;
-- Aufgebot freigeben oder ändern. Bezogene Konsumationen bleiben. Mehr als das Budget «Verpflegung» geht nicht.
create or replace function kg_freigeben(p_team text, p_datum date, p_gegner text, p_zeit text, p_ids text[]) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare sid text := kg_saison(p_datum); mx numeric; bud numeric; weg numeric; neu int; frei numeric;
begin
  if not kg_schreibt(p_team) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if p_datum < kg_heute() then raise exception 'Der Spieltag ist vorbei'; end if;
  if p_datum > kg_heute() + 200 then raise exception 'Der Spieltag liegt zu weit in der Zukunft'; end if;
  perform pg_advisory_xact_lock(hashtext('konsumation'));
  select max into mx from konsum_einstellung;
  delete from konsumationen where "teamId" = p_team and datum = p_datum and betrag is null;
  select coalesce(sum(betrag), 0) into bud from teambudget where "saisonId" = sid and "teamId" = p_team and "positionId" = 'verpflegung';
  if bud <= 0 then raise exception 'Das Team hat in dieser Saison kein Budget «Verpflegung»'; end if;
  select coalesce(sum(coalesce(betrag, case when datum >= kg_heute() then max else 0 end)), 0) into weg from konsumationen where "teamId" = p_team and "saisonId" = sid;
  weg := weg + (select coalesce(sum(betrag), 0) from ausgaben where "saisonId" = sid and "teamId" = p_team and "positionId" = 'verpflegung');
  insert into konsumationen ("saisonId", "teamId", datum, gegner, zeit, "mitgliedId", name, max, "freigegebenVon")
    select sid, p_team, p_datum, left(coalesce(p_gegner, ''), 80), left(coalesce(p_zeit, ''), 5), m."ccId", trim(coalesce(m.vorname, '') || ' ' || coalesce(m.nachname, '')), mx, app_email()
    from mitglieder m where m."ccId" = any(p_ids) and m.spieler and m.aktiv and p_team = any(m."appTeams") on conflict (datum, "mitgliedId") do nothing;
  get diagnostics neu = row_count;
  frei := bud - weg - neu * mx;
  if frei < 0 then raise exception 'Das Budget «Verpflegung» reicht noch für % Konsumationen', greatest(0, floor((bud - weg) / mx))::int; end if;
  perform kg_code_fuer("mitgliedId") from konsumationen where "teamId" = p_team and datum = p_datum;
  return jsonb_build_object('n', neu, 'frei', frei);
end $$;
create or replace function kg_mail(p_team text, p_mitglied text, p_mail text) returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not kg_schreibt(p_team) or not exists (select 1 from mitglieder where "ccId" = p_mitglied and spieler and aktiv and p_team = any("appTeams")) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if coalesce(trim(p_mail), '') <> '' and trim(p_mail) !~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$' then raise exception 'Die E-Mail ist ungültig'; end if;
  perform kg_code_fuer(p_mitglied);
  update konsum_codes set mail = nullif(trim(p_mail), '') where "mitgliedId" = p_mitglied;
end $$;
-- Höchstbetrag und Link fürs Beizli (nur Leitung)
create or replace function kg_einstellen(p_max numeric default null, p_neuer_link boolean default false) returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not coalesce(ist_leitung() and lower(app_email()) = lower(auth.jwt() ->> 'email'), false) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if p_max is not null and not (p_max > 0 and p_max <= 100) then raise exception 'Betrag zwischen 1 und 100 wählen'; end if;
  update konsum_einstellung set max = coalesce(p_max, max), schluessel = case when p_neuer_link then gen_random_uuid() else schluessel end where id = 1;
end $$;

-- Seite fürs Beizli, ohne Anmeldung, nur mit dem geheimen Schlüssel
create or replace function kg_beizli(p_schluessel uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from konsum_einstellung where schluessel = p_schluessel) then raise exception 'Dieser Link gilt nicht mehr' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'team', t.name, 'gegner', k.gegner, 'zeit', k.zeit, 'max', k.max, 'betrag', k.betrag, 'um', to_char(k."eingeloestAm" at time zone 'Europe/Zurich', 'HH24:MI'), 'code', c.code) order by t.name, k.name)
    from konsumationen k join teams t on t.id = k."teamId" left join konsum_codes c on c."mitgliedId" = k."mitgliedId" where k.datum = kg_heute()), '[]');
end $$;
-- Einlösen (Betrag) oder am gleichen Tag zurücknehmen (Betrag leer). Jeder Gutschein nur einmal.
create or replace function kg_einloesen(p_schluessel uuid, p_id uuid, p_betrag numeric) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare k konsumationen;
begin
  if not exists (select 1 from konsum_einstellung where schluessel = p_schluessel) then raise exception 'Dieser Link gilt nicht mehr' using errcode = '42501'; end if;
  select * into k from konsumationen where id = p_id and datum = kg_heute() for update;
  if not found then raise exception 'Heute nicht gültig'; end if;
  if p_betrag is null then update konsumationen set betrag = null, "eingeloestAm" = null where id = p_id;
  else
    if k.betrag is not null then raise exception 'Schon eingelöst'; end if;
    if not (p_betrag > 0 and p_betrag <= k.max) then raise exception 'Höchstens CHF %', k.max; end if;
    update konsumationen set betrag = round(p_betrag, 2), "eingeloestAm" = now() where id = p_id;
  end if;
  return kg_beizli(p_schluessel);
end $$;
do $$ declare f text; begin
  foreach f in array array['kg_heute()', 'kg_saison(date)', 'kg_sieht(text)', 'kg_schreibt(text)', 'kg_code()', 'kg_code_fuer(text)'] loop execute 'revoke all on function ' || f || ' from public, anon, authenticated'; end loop;
  foreach f in array array['kg_stand(text)', 'kg_team(text, text)', 'kg_freigeben(text, date, text, text, text[])', 'kg_mail(text, text, text)', 'kg_einstellen(numeric, boolean)'] loop
    execute 'revoke all on function ' || f || ' from public, anon'; execute 'grant execute on function ' || f || ' to authenticated'; end loop;
  foreach f in array array['kg_beizli(uuid)', 'kg_einloesen(uuid, uuid, numeric)'] loop
    execute 'revoke all on function ' || f || ' from public'; execute 'grant execute on function ' || f || ' to anon, authenticated'; end loop;
end $$;
