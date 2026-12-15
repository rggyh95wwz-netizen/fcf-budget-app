-- Infoscreen Platzplanung (2026-12-15): öffentliche Abfrage pp_infoscreen(datum) für das Widget infoscreen-widget.js.
-- Liefert nur Teamnamen, Zeiten, Plätze, Platzteile und Garderoben (keine Personen). Trainings erscheinen erst, wenn der Tag bestätigt ist;
-- Heimspiele und gesperrte Plätze immer. Idempotent.
drop function if exists pp_infoscreen(date);
create or replace function pp_infoscreen(datum date default null)
returns json language sql stable security definer set search_path = public as $$
  with d as (select coalesce(pp_infoscreen.datum, (now() at time zone 'Europe/Zurich')::date) as tag),
  st as (select s.status from pp_tag_status s, d where s.datum = d.tag),
  wt as (select extract(isodow from tag)::int as w, tag from d),
  per as (select p.id from pp_perioden p, d where d.tag between p.von and p.bis order by p.von desc limit 1),
  slots as (select unnest(array['S1','S2','S3']) as slot)
  select json_build_object(
    'datum', (select tag from d),
    'status', coalesce((select status from st), 'offen'),
    'plaetze', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'belag', p.belag,
        'stufen', (select json_object_agg(s.slot, coalesce(
            (select a.stufe from pp_ausnahmen a, d where a.datum = d.tag and a."platzId" = p.id and (a.slot is null or a.slot = s.slot) order by a.slot nulls last, a.erstellt desc limit 1),
            (select f.stufe from pp_freigabe f, wt where f."periodeId" = (select id from per) and f."platzId" = p.id and f.wochentag = wt.w and f.slot = s.slot), 'voll')) from slots s))
        order by p.pos), '[]') from pp_plaetze p where p.aktiv),
    'training', (select coalesce(json_agg(json_build_object('slot', t.slot, 'team', tm.name, 'teamId', t."teamId", 'platz', t."platzId", 'teil', t.teil, 'garderoben', t.garderoben)
        order by t.slot, tm.pos), '[]')
      from pp_tagesplan t join teams tm on tm.id = t."teamId", d
      where t.datum = d.tag and t."platzId" is not null and coalesce((select status from st), '') in ('bestaetigt', 'geaendert')),
    'spiele', (select coalesce(json_agg(json_build_object('anstoss', to_char(h.anstoss, 'HH24:MI'), 'team', tm.name, 'teamId', h."teamId", 'gegner', h.gegner,
        'platz', h."platzId", 'garderoben', h.garderoben, 'vorher', h.vorher, 'dauer', h.dauer, 'nachher', h.nachher) order by h.anstoss), '[]')
      from pp_heimspiele h join teams tm on tm.id = h."teamId", d where h.datum = d.tag)
  )
$$;
revoke all on function pp_infoscreen(date) from public;
grant execute on function pp_infoscreen(date) to anon, authenticated;
