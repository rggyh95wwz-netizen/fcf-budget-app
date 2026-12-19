-- FCF Staff: Aushilfe auf der Team-Seite erfassen (Dezember 2026)
-- Einmal im Supabase SQL Editor ausführen. Kann mehrfach laufen, ohne Schaden.
--
-- Trainer dürfen Zuordnungen nicht schreiben und sehen nur die eigenen. Darum gibt es zwei Funktionen:
-- 1. aushilfe_personen(saison): Namen aller Personen, die in der Saison eine Funktion haben (für die Auswahl).
--    Nur Name und Teams, keine Beträge.
-- 2. aushilfe_erfassen(saison, team, halbjahr, person, einheiten, bemerkung):
--    legt im Team eine Zuordnung «Aushilfe» mit Budget 0 an (Ansatz wie in der bisherigen Trainer-Zuordnung der Person)
--    oder zählt die Einheiten zu einer schon bestehenden Aushilfe im Team dazu.
--    Der Status der Erfassung geht zurück auf «erfasst»: der Sportchef prüft und bestätigt, der Vorstand gibt frei.
--    Trainer nur in einem eigenen Team der Saison; Sportchef und Admin überall.

create or replace function public.aushilfe_personen(p_saison text)
returns table (id text, vorname text, nachname text, teams text)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.vorname, p.nachname, string_agg(distinct z."teamId", ', ') as teams
  from personen p join zuordnungen z on z."personId" = p.id and z."saisonId" = p_saison
  where app_rolle() in ('admin', 'sportchef', 'trainer', 'funktionaer', 'geschaeftsstelle')
    and coalesce(p.aktiv, true)
  group by p.id, p.vorname, p.nachname
$$;
revoke all on function public.aushilfe_personen(text) from public, anon;
grant execute on function public.aushilfe_personen(text) to authenticated;

create or replace function public.aushilfe_erfassen(p_saison text, p_team text, p_halbjahr text, p_person text, p_einheiten numeric, p_bemerkung text default null)
returns text
language plpgsql security definer set search_path to 'public' as $$
declare
  v_rolle text := app_rolle();
  v_ich text := app_person();
  v_e json := (select data->'einstellungen' from einstellungen limit 1);
  v_vor zuordnungen;
  v_zid text;
  v_alt erfassung;
  v_bem text := nullif(trim(coalesce(p_bemerkung, '')), '');
begin
  if v_rolle is null then raise exception 'Kein Zugang'; end if;
  if p_halbjahr not in ('H1', 'H2') then raise exception 'Ungültiges Halbjahr'; end if;
  if coalesce(p_einheiten, 0) <= 0 or p_einheiten > 200 then raise exception 'Einheiten müssen zwischen 1 und 200 liegen'; end if;
  if not exists (select 1 from saisons where id = p_saison) then raise exception 'Saison nicht gefunden'; end if;
  if not exists (select 1 from teams where id = p_team) then raise exception 'Team nicht gefunden'; end if;
  if not exists (select 1 from personen where id = p_person) then raise exception 'Person nicht gefunden'; end if;
  if v_rolle not in ('admin', 'sportchef') then
    if v_rolle not in ('trainer', 'funktionaer') or v_ich is null
       or not exists (select 1 from zuordnungen where "saisonId" = p_saison and "teamId" = p_team and "personId" = v_ich) then
      raise exception 'Aushilfen erfassen kannst du nur in deinem eigenen Team';
    end if;
  end if;
  if exists (select 1 from belege where "saisonId" = p_saison and halbjahr = p_halbjahr and "personId" = p_person and status = 'ausbezahlt') then
    raise exception 'Diese Person ist für dieses Halbjahr schon ausbezahlt. Bitte beim Sportchef melden.';
  end if;

  -- Hat die Person schon eine Funktion im Team? Aushilfe: Einheiten dazuzählen. Andere Funktion: dort erfassen.
  select z.id into v_zid from zuordnungen z where z."saisonId" = p_saison and z."teamId" = p_team and z."personId" = p_person and z.rolle = 'Aushilfe' limit 1;
  if v_zid is null and exists (select 1 from zuordnungen z where z."saisonId" = p_saison and z."teamId" = p_team and z."personId" = p_person) then
    raise exception 'Diese Person hat schon eine Funktion in diesem Team. Die Einheiten bitte dort erfassen.';
  end if;

  if v_zid is null then
    -- Ansatz aus der bisherigen Trainer-Zuordnung (die mit dem grössten Budget), sonst Standard
    select z.* into v_vor from zuordnungen z join funktionen f on f.id = z."funktionId" and f.abrechnung = 'einheiten'
      where z."saisonId" = p_saison and z."personId" = p_person order by coalesce(z."einheitenBudget", 0) desc limit 1;
    v_zid := 'z' || substr(md5(random()::text || clock_timestamp()::text), 1, 10);
    insert into zuordnungen ("saisonId", id, "personId", "teamId", "funktionId", rolle, trainings, spiele, "einheitenBudget",
      grund, js, treue, faktor, "pauschaleH1", "pauschaleH2", "ansatzEinsatz", "budgetEinsaetze", "budgetManuell", notiz)
    values (p_saison, v_zid, p_person, p_team, coalesce(v_vor."funktionId", 'TR'), 'Aushilfe', 0, 0, 0,
      coalesce(v_vor.grund, nullif(v_e->>'ansatzGrund', '')::numeric, 10), coalesce(v_vor.js, 0), coalesce(v_vor.treue, 0), coalesce(nullif(v_vor.faktor, 0), 1),
      0, 0, 0, 0, null, 'Aushilfe, erfasst auf der Team-Seite von ' || coalesce(auth.jwt() ->> 'email', 'System'));
  end if;

  select * into v_alt from erfassung where "saisonId" = p_saison and halbjahr = p_halbjahr and "zuordnungId" = v_zid;
  if found then
    if v_alt.status = 'freigegeben' and v_rolle not in ('admin', 'sportchef') then
      raise exception 'Diese Aushilfe ist schon vom Vorstand freigegeben. Bitte beim Sportchef melden.';
    end if;
    update erfassung set einheiten = coalesce(einheiten, 0) + p_einheiten,
      bemerkung = case when v_bem is null then bemerkung else concat_ws(' · ', nullif(bemerkung, ''), v_bem) end,
      status = null, "statusAm" = null, "statusVon" = null, stimmt = null
    where "saisonId" = p_saison and halbjahr = p_halbjahr and "zuordnungId" = v_zid;
  else
    insert into erfassung ("saisonId", halbjahr, "zuordnungId", einheiten, bemerkung)
    values (p_saison, p_halbjahr, v_zid, p_einheiten, coalesce(v_bem, 'Aushilfe'));
  end if;
  return v_zid;
end $$;
revoke all on function public.aushilfe_erfassen(text, text, text, text, numeric, text) from public, anon;
grant execute on function public.aushilfe_erfassen(text, text, text, text, numeric, text) to authenticated;

notify pgrst, 'reload schema';
