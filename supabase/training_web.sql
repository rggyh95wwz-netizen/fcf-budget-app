-- Trainingsbetrieb auf der Vereins-Webseite (2026-12-26): wer trainiert wann und wo, für trainings-widget.js und die Zeile «Training» in team-widget.js.
-- Öffentlich, darum nur Team, Tag, Zeit und Ort: keine Kontaktpersonen, keine Telefonnummern, keine Notizen, keine provisorischen Slots.
-- Winterplan aus hp_* (erst wenn er freigegeben ist), Sommerplan aus pp_grundplan und pp_zusatz. Nur Pläne, die laufen oder in den nächsten vier Wochen beginnen.
-- Zeiten der Sommer-Slots gleich wie PP_SLOTS in index.html. Idempotent, kann mehrfach ausgeführt werden. Braucht hallenplanung.sql, platzplanung.sql und sommerplan.sql.
create or replace function training_web() returns json language sql stable security definer set search_path = public as $$
  with heute as (select (now() at time zone 'Europe/Zurich')::date as h),
  winter as (select json_build_object('art', 'winter', 'name', w.name, 'von', w.von, 'bis', w.bis,
      'pausen', coalesce((select json_agg(json_build_object('von', p ->> 'von', 'bis', p ->> 'bis', 'grund', p ->> 'grund')) from jsonb_array_elements(w.pausen) p), '[]'::json),
      'trainings', coalesce((select json_agg(json_build_object('team', t.id, 'name', t.name, 'tag', s.wochentag, 'von', to_char(s.von, 'HH24:MI'), 'bis', to_char(s.bis, 'HH24:MI'), 'ort', h.name, 'raum', s.raum, 'platz', h.art = 'platz', 'ab', s.ab) order by s.wochentag, s.von, h.pos, s.raum)
        from hp_slots s join hp_hallen h on h.id = s."halleId" join teams t on t.id = s."teamId" where s."winterId" = w.id and not s.provisorisch and t.aktiv is not false), '[]'::json)) as plan, w.von
    from hp_winter w, heute where w.freigegeben and w.bis >= h and w.von <= h + 28),
  zeiten (slot, von, bis) as (values ('S1', '17:30', '19:00'), ('S2', '19:00', '20:30'), ('S3', '20:30', '22:00')),
  sommer as (select json_build_object('art', 'sommer', 'name', p.name, 'von', p.von, 'bis', p.bis, 'pausen', '[]'::json,
      'trainings', coalesce((select json_agg(x.j order by x.tag, x.von) from (
        select g.wochentag as tag, z.von, json_build_object('team', t.id, 'name', t.name, 'tag', g.wochentag, 'von', z.von, 'bis', z.bis, 'ort', pl.name, 'platz', true) as j
          from pp_grundplan g join zeiten z on z.slot = g.slot join teams t on t.id = g."teamId" left join pp_plaetze pl on pl.id = g."platzId" where g."periodeId" = p.id and t.aktiv is not false
        union all
        select n.wochentag, to_char(n.von, 'HH24:MI'), json_build_object('name', n.titel, 'tag', n.wochentag, 'von', to_char(n.von, 'HH24:MI'), 'bis', to_char(n.bis, 'HH24:MI'), 'ort', pl.name, 'platz', true)
          from pp_zusatz n left join pp_plaetze pl on pl.id = n."platzId" where n."periodeId" = p.id) x), '[]'::json)) as plan, p.von
    from pp_perioden p, heute where p.bis >= h and p.von <= h + 28)
  select json_build_object('heute', (select h from heute), 'plaene', coalesce((select json_agg(a.plan order by a.von) from (select * from winter union all select * from sommer) a), '[]'::json))
$$;
revoke all on function training_web() from public;
grant execute on function training_web() to anon, authenticated;
-- Kontrolle: laufende und kommende Pläne mit Anzahl Trainings
select p ->> 'name' as plan, p ->> 'von' as von, p ->> 'bis' as bis, json_array_length(p -> 'trainings') as trainings from json_array_elements(training_web() -> 'plaene') p;
