-- Feste Nummern der Mädchenteams (Ansicht «Nummern Mädchen» in FCF Staff). Neu und idempotent, ändert nichts an bestehenden Tabellen.
-- Im Pool sind aktive Spielerinnen in FF11 (samt FF09) und FF14. Die Nummer entsteht automatisch: die kleinste freie von 2 bis 99, die 1 bleibt frei.
-- Die gleiche Nummer gibt es zweimal nur, wenn die Jahrgänge mindestens 4 Jahre auseinanderliegen. Im gleichen Team dürfen laut Verband bis zu 3 Jahre Unterschied vorkommen.
-- Wer den Pool verlässt, gibt die Nummer sofort frei. Die Zeile bleibt mit freiSeit stehen: Kommt die Spielerin zurück und ist die Nummer noch frei, bekommt sie sie wieder.
-- Leitung und Trainerteam von FF11 und FF14 verschieben. Leitung und Shop sperren nach dem Druck. Zugriff nur über die Funktionen tn_*.
-- Dieses Repo ist öffentlich: hier keine Personendaten eintragen.
create table if not exists public.tenue_nummern (
  "spielerId" text primary key references public.spieler(id) on delete cascade,
  nr smallint not null check (nr between 2 and 99),
  "gedrucktAm" timestamptz, "gedrucktVon" text,   -- gesetzt = gesperrt
  "freiSeit" timestamptz,                         -- gesetzt = nicht mehr im Pool, zählt nicht
  "geaendertAm" timestamptz not null default now(), "geaendertVon" text
);
alter table public.tenue_nummern enable row level security;
revoke all on public.tenue_nummern from anon, authenticated;
grant select, insert, update, delete on public.tenue_nummern to service_role;

create or replace function tn_darf() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(ist_leitung() or (app_rolle() in ('trainer', 'funktionaer') and exists (select 1 from app_teams() t where t in ('FF11', 'FF14'))), false)
$$;
create or replace function tn_vorschau() returns boolean language sql stable security definer set search_path = public as $$
  select lower(app_email()) is distinct from lower(auth.jwt() ->> 'email')
$$;
-- Pool. Einträge mit einem Jahrgang, der nicht in diese Teams passt, zählen nicht (zum Beispiel erfasste Trainerinnen)
create or replace function tn_pool() returns table (id text, vorname text, nachname text, jahr int, team text) language sql stable security definer set search_path = public as $$
  select s.id, s.vorname, s.nachname, left(s.geb, 4)::int, case when s."teamId" = 'FF11' and s."ccTeam" ~* 'FF-?0?9' then 'FF09' else s."teamId" end
  from spieler s where s.aktiv and s."teamId" in ('FF11', 'FF14') and s.geb ~ '^\d{4}'
    and extract(year from now() at time zone 'Europe/Zurich')::int - left(s.geb, 4)::int between 4 and 15
$$;
-- Ist die Nummer für diesen Jahrgang belegt?
create or replace function tn_belegt(k int, j int, ohne text[]) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from tenue_nummern n join tn_pool() p on p.id = n."spielerId" where n.nr = k and n."freiSeit" is null and abs(p.jahr - j) < 4 and not p.id = any(ohne))
$$;
-- Kader nachführen: Abgänge freigeben, Zugänge versorgen. Ältere Jahrgänge zuerst
create or replace function tn_abgleich() returns void language plpgsql security definer set search_path = public as $$
declare p record; k int;
begin
  perform pg_advisory_xact_lock(hashtext('tenue_nummern'));
  update tenue_nummern n set "freiSeit" = now() where n."freiSeit" is null and not exists (select 1 from tn_pool() x where x.id = n."spielerId");
  for p in select x.*, n.nr from tn_pool() x left join tenue_nummern n on n."spielerId" = x.id where n.nr is null or n."freiSeit" is not null order by n.nr is null, x.jahr, x.nachname, x.vorname, x.id loop
    if p.nr is not null and not tn_belegt(p.nr, p.jahr, array[p.id]) then update tenue_nummern set "freiSeit" = null where "spielerId" = p.id; continue; end if;
    select g into k from generate_series(2, 99) g where not tn_belegt(g, p.jahr, array[p.id]) order by g limit 1;
    if k is null then raise exception 'Keine freie Nummer mehr'; end if;
    insert into tenue_nummern ("spielerId", nr) values (p.id, k)
      on conflict ("spielerId") do update set nr = excluded.nr, "freiSeit" = null, "gedrucktAm" = null, "gedrucktVon" = null, "geaendertAm" = now(), "geaendertVon" = null;
  end loop;
end $$;

create or replace function tn_liste() returns jsonb language plpgsql security definer set search_path = public as $$
declare shop boolean := coalesce(app_rolle() = 'shop', false);
begin
  if not (tn_darf() or shop) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if not tn_vorschau() then perform tn_abgleich(); end if;
  return jsonb_build_object('schieben', tn_darf() and not tn_vorschau(), 'drucken', (shop or ist_leitung()) and not tn_vorschau(), 'entsperren', ist_leitung() and not tn_vorschau(),
    'spieler', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'vorname', p.vorname, 'nachname', p.nachname, 'jahr', p.jahr, 'team', p.team, 'nr', n.nr, 'gedruckt', n."gedrucktAm") order by p.jahr, n.nr)
      from tn_pool() p join tenue_nummern n on n."spielerId" = p.id and n."freiSeit" is null), '[]'));
end $$;

-- Verschieben. alt = Nummer, die auf dem Bildschirm stand. Wer die neue Nummer trägt und im Weg ist, bekommt dafür die alte
create or replace function tn_setzen(sid text, alt int, neu int) returns void language plpgsql security definer set search_path = public as $$
declare ich record; weg text[]; w record;
begin
  if not tn_darf() then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if tn_vorschau() then raise exception 'In der Vorschau wird nichts gespeichert' using errcode = '42501'; end if;
  if neu is null or neu not between 2 and 99 then raise exception 'Es gehen Nummern von 2 bis 99'; end if;
  perform tn_abgleich();
  select p.jahr, n.nr, n."gedrucktAm" into ich from tn_pool() p join tenue_nummern n on n."spielerId" = p.id where p.id = sid;
  if not found then raise exception 'Die Spielerin ist nicht mehr im Kader'; end if;
  if ich.nr is distinct from alt then raise exception 'Die Nummer wurde inzwischen geändert, bitte neu laden'; end if;
  if ich."gedrucktAm" is not null then raise exception 'Die Nummer ist gedruckt und gesperrt'; end if;
  if neu = alt then return; end if;
  select coalesce(array_agg(p.id), '{}') into weg from tn_pool() p join tenue_nummern n on n."spielerId" = p.id where n.nr = neu and n."freiSeit" is null and abs(p.jahr - ich.jahr) < 4;
  for w in select p.jahr, n."gedrucktAm" from tn_pool() p join tenue_nummern n on n."spielerId" = p.id where p.id = any(weg) loop
    if w."gedrucktAm" is not null then raise exception 'Die Nummer % ist schon gedruckt', neu; end if;
    if tn_belegt(alt, w.jahr, weg || sid) then raise exception 'Der Tausch geht nicht, die Nummer % ist dort besetzt', alt; end if;
  end loop;
  update tenue_nummern set nr = case when "spielerId" = sid then neu else alt end, "geaendertAm" = now(), "geaendertVon" = lower(app_email()) where "spielerId" = sid or "spielerId" = any(weg);
end $$;

-- Nach dem Druck sperren. Aufheben kann die Leitung, der Shop nur am gleichen Tag und nur, was er selber gesperrt hat
create or replace function tn_gedruckt(sid text, k int, an boolean) returns void language plpgsql security definer set search_path = public as $$
declare r tenue_nummern; ich text := lower(app_email());
begin
  if not coalesce(ist_leitung() or app_rolle() = 'shop', false) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  if tn_vorschau() then raise exception 'In der Vorschau wird nichts gespeichert' using errcode = '42501'; end if;
  perform tn_abgleich();
  select * into r from tenue_nummern where "spielerId" = sid and "freiSeit" is null;
  if not found then raise exception 'Die Spielerin ist nicht mehr im Kader'; end if;
  if r.nr is distinct from k then raise exception 'Die Nummer wurde inzwischen geändert, bitte neu laden'; end if;
  if an is null or an = (r."gedrucktAm" is not null) then return; end if;
  if not an and not ist_leitung() and not (r."gedrucktVon" is not distinct from ich and (r."gedrucktAm" at time zone 'Europe/Zurich')::date = (now() at time zone 'Europe/Zurich')::date) then
    raise exception 'Die Sperre kann nur der Sportchef oder der Admin aufheben' using errcode = '42501'; end if;
  update tenue_nummern set "gedrucktAm" = case when an then now() end, "gedrucktVon" = case when an then ich end, "geaendertAm" = now(), "geaendertVon" = ich where "spielerId" = sid;
end $$;

revoke all on function tn_darf(), tn_vorschau(), tn_pool(), tn_belegt(int, int, text[]), tn_abgleich(), tn_liste(), tn_setzen(text, int, int), tn_gedruckt(text, int, boolean) from public, anon, authenticated;
grant execute on function tn_liste(), tn_setzen(text, int, int), tn_gedruckt(text, int, boolean) to authenticated;
