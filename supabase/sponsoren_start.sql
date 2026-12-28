-- Sponsoren auf der Startseite: Stufe (Hauptsponsor, Gold, Partner) und Reihenfolge pro Sponsor, gesteuert in FCF Staff (Sponsoren › Startseite).
-- Stufe leer = automatisch aus dem laufenden Vertrag (Platin → haupt, Gold → gold, Silber → partner). 'aus' = nie auf der Startseite.
-- Sponsor ohne jeden Vertrag (z. B. Donatoren) erscheint, sobald eine Stufe gesetzt ist. Sponsor mit nur abgelaufenen Verträgen erscheint nicht. Idempotent.
alter table sponsoren add column if not exists "startStufe" text;
alter table sponsoren add column if not exists "startPos" int;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'sponsoren_startstufe_chk') then
    alter table sponsoren add constraint sponsoren_startstufe_chk check ("startStufe" is null or "startStufe" in ('haupt', 'gold', 'partner', 'aus'));
  end if;
end $$;
create or replace function sponsoren_start()
returns table (firma text, webseite text, logo text, stufe text, pos int)
language sql stable security definer set search_path = public as $$
  with lv as (
    select v."sponsorId" sid, max(case when v.paket = 'platin' or v.leistung ilike 'platin%' then 3 when v.paket = 'gold' or v.leistung ilike 'gold%' then 2 when v.paket = 'silber' or v.leistung ilike 'silber%' then 1 else 0 end) rang
    from sponsor_vertraege v
    where v."aufWebseite" and (v.beginn is null or v.beginn <= current_date) and (v.ende is null or v.ende >= current_date)
    group by 1),
  -- Matchball zählt nicht: ein Vertrag für ein einzelnes Spiel darf einen Sponsor mit gesetzter Stufe weder vor noch nach dem Spiel von der Startseite nehmen
  hv as (select distinct "sponsorId" sid from sponsor_vertraege where leistung not ilike 'matchball%' and paket is distinct from 'kind'),
  x as (
    select s.*, coalesce(s."startStufe", case lv.rang when 3 then 'haupt' when 2 then 'gold' when 1 then 'partner' end, 'aus') st
    from sponsoren s left join lv on lv.sid = s.id left join hv on hv.sid = s.id
    where s.aktiv and (lv.sid is not null or hv.sid is null))
  select coalesce(nullif(x."logoText", ''), x.firma), x.webseite, x.logo, x.st, x."startPos"
  from x where x.st <> 'aus'
  order by case x.st when 'haupt' then 1 when 'gold' then 2 else 3 end, x."startPos" nulls last, x.firma
$$;
revoke all on function sponsoren_start() from public;
grant execute on function sponsoren_start() to anon, authenticated;
