-- Zugang der privaten Trainer-App zu den Anmeldungen im Training (2027-01-01). Im Supabase SQL Editor einmal ausführen, kann mehrmals laufen.
-- Eine Person holt in FCF Staff einen Code und fügt ihn in der Trainer-App ein. Die Function «trainerapp» gibt damit nur die Anmeldungen
-- der Teams dieser Person heraus, mit Vornamen statt ganzen Namen. Gespeichert ist nur der Hash des Codes. Zurzeit nur für Admins.
create table if not exists training_zugang (
  "personId" text primary key references personen(id) on delete cascade,
  hash text not null unique, erstellt timestamptz not null default now(), genutzt timestamptz);
alter table training_zugang enable row level security;
revoke all on training_zugang from public, anon, authenticated;
grant select, insert, update, delete on training_zugang to service_role;

-- Nur die echte Person, nicht in der Ansicht als jemand anderes
create or replace function training_zugang_person() returns text language plpgsql stable security definer set search_path = public as $$
begin
  if not ist_admin() or app_person() is null or lower(app_email()) is distinct from lower(auth.jwt() ->> 'email') then raise exception 'Nur für Admins, nicht in der Vorschau' using errcode = '42501'; end if;
  return app_person();
end $$;
-- Neuer Code, der alte gilt sofort nicht mehr. Der Code ist nur hier einmal lesbar.
create or replace function training_zugang_neu() returns text language plpgsql security definer set search_path = public as $$
declare v_pid text := training_zugang_person(); v_code text := 'fcf_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into training_zugang ("personId", hash) values (v_pid, encode(sha256(convert_to(v_code, 'UTF8')), 'hex'))
    on conflict ("personId") do update set hash = excluded.hash, erstellt = now(), genutzt = null;
  return v_code;
end $$;
create or replace function training_zugang_weg() returns void language sql security definer set search_path = public as $$
  delete from training_zugang where "personId" = training_zugang_person()
$$;
create or replace function training_zugang_stand() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('erstellt', erstellt, 'genutzt', genutzt) from training_zugang where "personId" = training_zugang_person()
$$;
revoke all on function training_zugang_person(), training_zugang_neu(), training_zugang_weg(), training_zugang_stand() from public, anon, authenticated;
grant execute on function training_zugang_neu(), training_zugang_weg(), training_zugang_stand() to authenticated;
