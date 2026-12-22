-- Heimspiele am Wochenende (2026-12-22): öffentliche Abfrage heimspiele_web() für das Widget heimspiele-widget.js (Bild für den WhatsApp-Status).
-- Liefert das nächste Wochenende (Freitag bis Sonntag) mit Heimspielen aus pp_heimspiele: Datum, Anstoss, Team, Gegner, Platz und ob es ein Testspiel ist. Keine Personen, keine Notizen.
-- Ein Spiel zählt bis 2 Stunden nach Anstoss als offen, danach springt die Anzeige zum nächsten Wochenende, sobald alle vorbei sind. Vergangene Tage fallen weg. Idempotent.
create or replace function heimspiele_web() returns json language sql stable security definer set search_path = public as $$
  with j as (select now() at time zone 'Europe/Zurich' as t),
  sp as (select h.datum, h.anstoss, h."teamId", t.name as team, h.gegner, p.name as platz, coalesce(h.notiz, '') ilike 'Testspiel%' as test, t.pos,
      h.datum - (extract(isodow from h.datum)::int - 5) as freitag
    from pp_heimspiele h join teams t on t.id = h."teamId" left join pp_plaetze p on p.id = h."platzId", j
    where h.datum >= j.t::date and extract(isodow from h.datum) >= 5),
  w as (select min(freitag) as f from sp, j where sp.datum + sp.anstoss > j.t - interval '2 hours')
  select json_build_object('stand', now(), 'spiele', coalesce(json_agg(json_build_object('datum', sp.datum, 'anstoss', to_char(sp.anstoss, 'HH24:MI'), 'teamId', sp."teamId", 'team', sp.team,
      'gegner', sp.gegner, 'platz', sp.platz, 'test', sp.test) order by sp.datum, sp.anstoss, sp.pos), '[]'::json)) from sp, w where sp.freitag = w.f
$$;
revoke all on function heimspiele_web() from public;
grant execute on function heimspiele_web() to anon, authenticated;
