-- Matchballsponsoren eines Heimspiels für startseite-widget.js: Name, Webseite und Logo, sonst nichts. Idempotent, ändert keine Tabellen.
-- Quelle: Verträge mit Leistung «Matchball …», «Logo auf der Webseite» und Laufzeit am Spieltag. Einmalig ohne Ende gilt nur am Tag des Beginns (= Spieldatum), einmalig ohne Beginn noch gar nicht.
-- Vertrag ohne Team = Herren 1. Mannschaft (H1), wie im Paket «Matchball». Für ein anderes Team (z. B. DAMEN1) das Team im Vertrag wählen.
create or replace function sponsoren_matchball(tag date, team text default 'H1')
returns table (firma text, webseite text, logo text)
language sql stable security definer set search_path = public as $$
  select x.firma, x.webseite, x.logo from (
    select distinct on (s.id) coalesce(nullif(s."logoText", ''), s.firma) firma, s.webseite, s.logo, v.rhythmus = 'einmalig' einzeln
    from sponsoren s join sponsor_vertraege v on v."sponsorId" = s.id
    where s.aktiv and v."aufWebseite" and v.leistung ilike 'matchball%'
      and (v.beginn <= tag or (v.beginn is null and v.rhythmus <> 'einmalig'))
      and coalesce(v.ende, case when v.rhythmus = 'einmalig' then v.beginn end, tag) >= tag
      and (case when cardinality(v.teams) = 0 then team = 'H1' else team = any(v.teams) end)
    order by s.id, v.rhythmus = 'einmalig' desc) x
  order by x.einzeln desc, x.firma limit 3
$$;
revoke all on function sponsoren_matchball(date, text) from public;
grant execute on function sponsoren_matchball(date, text) to anon, authenticated;
