-- Sportchef-Kontakt für den Hinweis «Fehler melden» auf dem Beleg.
-- Trainer dürfen personen_privat nicht lesen. Diese Funktion gibt nur Name und E-Mail des zuständigen Sportchefs
-- (Einstellungen › Zuständigkeit) für die eigenen Teams zurück, Leitung/Vorstand/GS für alle Teams. Idempotent.
create or replace function sportchef_kontakt() returns table ("teamId" text, "personId" text, vorname text, nachname text, email text)
language sql stable security definer set search_path = public as $$
  select z.key, z.value, p.vorname, p.nachname, nullif(trim(pp.email), '')
  from einstellungen e
  cross join lateral json_each_text(coalesce(e.data -> 'einstellungen' -> 'zustaendig', '{}'::json)) z
  join personen p on p.id = z.value
  left join personen_privat pp on pp.id = z.value
  where e.id = 1 and (select ist_benutzer())
    and ((select ist_leitung()) or (select app_rolle()) in ('vorstand', 'geschaeftsstelle') or z.key in (select app_teams()))
$$;
revoke execute on function public.sportchef_kontakt() from public, anon;
grant execute on function public.sportchef_kontakt() to authenticated;
