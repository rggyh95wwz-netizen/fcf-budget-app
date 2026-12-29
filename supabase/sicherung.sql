-- Vollsicherung und Wiederherstellung (Skripte im privaten Repo fcf-budget, scripts/vollsicherung.py). Mehrfach ausführbar.

-- Die nächtliche Sicherung liest mit dem service_role key. Ohne dieses Recht fehlen Tabellen. Gilt auch für künftige Tabellen.
grant select on all tables in schema public to service_role;
alter default privileges for role postgres in schema public grant select on tables to service_role;

-- Spalten und Funktion, die in Supabase schon bestehen, hier aber gefehlt haben. Ohne sie lässt sich ein leeres Projekt nicht aufbauen.
alter table teams add column if not exists "ccTeamId" text;      -- Teamnummer auf football.ch
alter table personen add column if not exists "ccTeams" text;    -- Teams laut Club Corner
alter table belege add column if not exists gutschein numeric;   -- Ausrüstungsgutschein statt Lohn

create or replace function lohn_gutschein_waehlen(p_saison text, p_halbjahr text, p_betrag numeric) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  v_pid text := app_person();
  v_e json := (select data->'einstellungen' from einstellungen limit 1);
  v_max numeric := coalesce(nullif(v_e->>'lgMax', '')::numeric, 0);
  v_b numeric := round(coalesce(p_betrag, 0) * 20) / 20;
  v_status text;
begin
  if v_max <= 0 then v_max := 500; end if;
  if v_pid is null then raise exception 'Dein Zugang ist mit keiner Person verknüpft'; end if;
  if coalesce(v_e->>'lgAktiv', '') in ('', '0', 'false') then raise exception 'Der Ausrüstungsgutschein ist nicht eingeschaltet'; end if;
  if p_halbjahr not in ('H1', 'H2') then raise exception 'Ungültiges Halbjahr'; end if;
  if v_b < 0 or v_b > v_max then raise exception 'Betrag muss zwischen 0 und % liegen', v_max; end if;
  if not exists (select 1 from zuordnungen where "saisonId" = p_saison and "personId" = v_pid) then
    raise exception 'Du hast in dieser Saison keine Funktion';
  end if;
  select status into v_status from belege where "saisonId" = p_saison and halbjahr = p_halbjahr and "personId" = v_pid;
  if v_status = 'ausbezahlt' then raise exception 'Dieses Halbjahr ist bereits ausbezahlt'; end if;
  if exists (select 1 from gutscheine where "saisonId" = p_saison and "personId" = v_pid and "setId" = 'lohn'
             and notiz like 'Lohnanteil ' || p_halbjahr || '%' and coalesce(status, '') <> 'storniert') then
    raise exception 'Der Gutschein für dieses Halbjahr ist schon erstellt';
  end if;
  insert into belege ("saisonId", halbjahr, "personId", gutschein)
  values (p_saison, p_halbjahr, v_pid, nullif(v_b, 0))
  on conflict ("saisonId", halbjahr, "personId") do update set gutschein = excluded.gutschein;
  return v_b;
end $$;
revoke all on function lohn_gutschein_waehlen(text, text, numeric) from public, anon;
grant execute on function lohn_gutschein_waehlen(text, text, numeric) to authenticated;
