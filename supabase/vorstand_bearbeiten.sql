-- Vorstand darf bearbeiten (Entscheid 2026-12-19, PR 72)
-- Rolle «vorstand» bekommt die gleichen Schreibrechte wie Sportchefs auf Budget/Entschädigung,
-- aber KEINEN Zugriff auf spieler, bewertungen, anwesenheit, personen_privat.
-- ist_leitung() bleibt unverändert (admin, sportchef).

do $$
declare t text;
begin
  foreach t in array array['zuordnungen','teambudget','team_eckdaten','erfassung','spesen_abr','ausgaben',
                           'personen','teams','funktionen','budgetpositionen','gutscheine'] loop
    execute format('drop policy if exists vorstand_schreiben on public.%I', t);
    execute format('create policy vorstand_schreiben on public.%I for all to authenticated using ((select ist_vorstand())) with check ((select ist_vorstand()))', t);
  end loop;
end $$;

drop policy if exists vorstand_setzen on public.budget_freigabe;
create policy vorstand_setzen on public.budget_freigabe for insert to authenticated with check ((select ist_vorstand()));
drop policy if exists vorstand_aendern on public.budget_freigabe;
create policy vorstand_aendern on public.budget_freigabe for update to authenticated using ((select ist_vorstand())) with check ((select ist_vorstand()));

drop policy if exists vorstand_anlegen on public.budget_anpassung;
create policy vorstand_anlegen on public.budget_anpassung for insert to authenticated
  with check ((select ist_vorstand()) and lower(von) = lower(auth.jwt() ->> 'email'));
drop policy if exists vorstand_abschliessen on public.budget_anpassung;
create policy vorstand_abschliessen on public.budget_anpassung for update to authenticated
  using ((select ist_vorstand()) and lower(von) = lower(auth.jwt() ->> 'email'))
  with check (lower(von) = lower(auth.jwt() ->> 'email'));

drop policy if exists belege_vorstand_hochladen on storage.objects;
create policy belege_vorstand_hochladen on storage.objects for insert to authenticated
  with check (bucket_id = 'belege' and (select ist_vorstand()));
drop policy if exists belege_vorstand_loeschen on storage.objects;
create policy belege_vorstand_loeschen on storage.objects for delete to authenticated
  using (bucket_id = 'belege' and (select ist_vorstand()));

-- Trigger: Vorstand darf wie Admin alles (bestätigen + freigeben, auch eigener Bereich, ohne 4 Augen)
create or replace function public.erfassung_schutz()
 returns trigger language plpgsql set search_path to 'public'
as $function$
declare
  r text := app_rolle();
  alt erfassung;
begin
  if auth.jwt() ->> 'email' is null or r in ('admin', 'vorstand') then return new; end if;

  if tg_op = 'INSERT' then
    select * into alt from erfassung where "saisonId" = new."saisonId" and halbjahr = new.halbjahr and "zuordnungId" = new."zuordnungId";
    if found then return new; end if;
  end if;

  if r = 'sportchef' then
    if new.status = 'freigegeben' and (tg_op = 'INSERT' or old.status is distinct from 'freigegeben') then
      raise exception 'Freigeben kann nur der Vorstand' using errcode = '42501'; end if;
    if tg_op = 'UPDATE' and old.status = 'freigegeben' and new.status = 'bestaetigt' then
      raise exception 'Zurück auf «bestätigt» kann nur der Vorstand' using errcode = '42501'; end if;
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status = 'freigegeben' then raise exception 'Schon vom Vorstand freigegeben, bitte beim Sportchef melden'; end if;
  if tg_op = 'INSERT' then
    new.ok := null; new.manuell := null; new.korrektur := null; new.status := null; new."statusAm" := null; new."statusVon" := null;
  else
    new.ok := old.ok; new.manuell := old.manuell; new.korrektur := old.korrektur;
    if new.status is not null and new.status is distinct from old.status then
      new.status := old.status; new."statusAm" := old."statusAm"; new."statusVon" := old."statusVon";
    end if;
  end if;
  return new;
end $function$;

-- Aushilfe: Vorstand wie Sportchef
create or replace function public.aushilfe_personen(p_saison text)
 returns table(id text, vorname text, nachname text, teams text)
 language sql stable security definer set search_path to 'public'
as $function$
  select p.id, p.vorname, p.nachname, string_agg(distinct z."teamId", ', ') as teams
  from personen p join zuordnungen z on z."personId" = p.id and z."saisonId" = p_saison
  where app_rolle() in ('admin', 'sportchef', 'vorstand', 'trainer', 'funktionaer', 'geschaeftsstelle')
    and coalesce(p.aktiv, true)
  group by p.id, p.vorname, p.nachname
$function$;

-- aushilfe_erfassen: 'vorstand' bei den beiden Rollen-Prüfungen ergänzen (Rest unverändert)
do $$
declare d text;
begin
  select pg_get_functiondef('public.aushilfe_erfassen(text,text,text,text,numeric,text)'::regprocedure) into d;
  d := replace(d, $q$v_rolle not in ('admin', 'sportchef')$q$, $q$v_rolle not in ('admin', 'sportchef', 'vorstand')$q$);
  execute d;
end $$;
