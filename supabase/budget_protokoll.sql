-- ---------- Budget-Protokoll, Freigabe und Begründung (4.12.2026) ----------
-- Jede Änderung am Budget (Teambudget, Team-Eckdaten/Parameter, Zuordnungen = Budget Personen) wird pro Feld protokolliert: alt → neu, wer, wann.
-- Ist das Budget einer Saison freigegeben, braucht jede weitere Änderung eine Begründung (budget_anpassung). Die Zeilen sind dann als «nach Freigabe» markiert.

create table if not exists budget_freigabe ("saisonId" text primary key references saisons(id) on delete cascade, am timestamptz not null default now(), von text default (auth.jwt() ->> 'email'), "personId" text default app_person());
create table if not exists budget_anpassung (
  id bigserial primary key, "saisonId" text not null references saisons(id) on delete cascade,
  am timestamptz not null default now(), von text not null default (auth.jwt() ->> 'email'), "personId" text default app_person(),
  grund text not null check (length(trim(grund)) >= 3), offen boolean not null default true, "abgeschlossenAm" timestamptz
);
create table if not exists budget_log (
  id bigserial primary key, zeit timestamptz not null default now(), von text, "personId" text, "saisonId" text,
  tabelle text, "teamId" text, schluessel text, feld text, alt text, neu text,
  "nachFreigabe" boolean not null default false, "anpassungId" bigint references budget_anpassung(id) on delete set null
);
create index if not exists budget_log_saison on budget_log ("saisonId", id desc);

alter table budget_freigabe enable row level security;
alter table budget_anpassung enable row level security;
alter table budget_log enable row level security;
drop policy if exists lesen on budget_freigabe; drop policy if exists setzen on budget_freigabe; drop policy if exists aendern on budget_freigabe; drop policy if exists aufheben on budget_freigabe;
create policy lesen on budget_freigabe for select to authenticated using ((select ist_benutzer()));
create policy setzen on budget_freigabe for insert to authenticated with check ((select ist_leitung()));
create policy aendern on budget_freigabe for update to authenticated using ((select ist_leitung())) with check ((select ist_leitung()));
create policy aufheben on budget_freigabe for delete to authenticated using ((select ist_admin()));
drop policy if exists lesen on budget_anpassung; drop policy if exists anlegen on budget_anpassung; drop policy if exists abschliessen on budget_anpassung;
create policy lesen on budget_anpassung for select to authenticated using ((select app_rolle()) in ('admin', 'sportchef', 'vorstand', 'geschaeftsstelle'));
create policy anlegen on budget_anpassung for insert to authenticated with check ((select ist_leitung()) and lower(von) = lower(auth.jwt() ->> 'email'));
create policy abschliessen on budget_anpassung for update to authenticated using ((select ist_leitung()) and lower(von) = lower(auth.jwt() ->> 'email')) with check (lower(von) = lower(auth.jwt() ->> 'email'));
drop policy if exists lesen on budget_log;
create policy lesen on budget_log for select to authenticated using ((select app_rolle()) in ('admin', 'sportchef', 'vorstand', 'geschaeftsstelle'));
grant select, insert, update, delete on budget_freigabe to authenticated;
grant select, insert, update on budget_anpassung to authenticated;
grant usage, select on sequence budget_anpassung_id_seq to authenticated;
grant select on budget_log to authenticated;
-- budget_log wird nur vom Trigger geschrieben (security definer), nie direkt von der App

create or replace function budget_protokolliere() returns trigger language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o); sid text := r ->> 'saisonId'; wer text := auth.jwt() ->> 'email';
  pid text; fr boolean; anp bigint; schl text; felder text[]; k text;
begin
  if tg_table_name = 'team_eckdaten' and ((r ->> 'feld') like 'm:%' or (r ->> 'feld') like 'nds:%') then return null; end if;   -- «manuell übersteuert» und J+S-Ist aus dem NDS-Import sind kein Budget
  felder := case tg_table_name when 'teambudget' then array['betrag'] when 'team_eckdaten' then array['wert']
    else array(select jsonb_object_keys(r) except select unnest(array['saisonId', 'id', 'notiz'])) end;
  schl := case tg_table_name when 'teambudget' then r ->> 'positionId' when 'team_eckdaten' then r ->> 'feld' else r ->> 'id' end;
  select exists (select 1 from budget_freigabe f where f."saisonId" = sid) into fr;
  if wer is not null then
    select b."personId" into pid from benutzer b where lower(b.email) = lower(wer);
    select a.id into anp from budget_anpassung a where a."saisonId" = sid and lower(a.von) = lower(wer) and a.offen and a.am > now() - interval '12 hours' order by a.id desc limit 1;
  end if;
  foreach k in array felder loop
    if (o -> k) is distinct from (n -> k) and not (coalesce(o ->> k, '') = '' and coalesce(n ->> k, '') = '') then
      insert into budget_log (von, "personId", "saisonId", tabelle, "teamId", schluessel, feld, alt, neu, "nachFreigabe", "anpassungId")
      values (coalesce(wer, 'System'), pid, sid, tg_table_name, coalesce(n ->> 'teamId', o ->> 'teamId'), schl, k, o ->> k, n ->> k, fr, anp);
    end if;
  end loop;
  return null;
end $$;

drop trigger if exists budget_log_trg on teambudget;
create trigger budget_log_trg after insert or update or delete on teambudget for each row execute function budget_protokolliere();
drop trigger if exists budget_log_trg on team_eckdaten;
create trigger budget_log_trg after insert or update or delete on team_eckdaten for each row execute function budget_protokolliere();
drop trigger if exists budget_log_trg on zuordnungen;
create trigger budget_log_trg after insert or update or delete on zuordnungen for each row execute function budget_protokolliere();

-- Freigabe und Aufhebung erscheinen ebenfalls im Protokoll
create or replace function budget_freigabe_log() returns trigger language plpgsql security definer set search_path = public as $$
declare r budget_freigabe; wer text := coalesce(auth.jwt() ->> 'email', 'System');
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  insert into budget_log (von, "personId", "saisonId", tabelle, feld, neu, "nachFreigabe")
  values (wer, (select b."personId" from benutzer b where lower(b.email) = lower(wer)), r."saisonId", 'freigabe', case when tg_op = 'DELETE' then 'aufgehoben' else 'freigegeben' end, to_char(r.am at time zone 'Europe/Zurich', 'DD.MM.YYYY HH24:MI'), tg_op <> 'DELETE');
  return null;
end $$;
drop trigger if exists budget_freigabe_log on budget_freigabe;
create trigger budget_freigabe_log after insert or update or delete on budget_freigabe for each row execute function budget_freigabe_log();
