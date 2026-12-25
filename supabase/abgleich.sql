-- Abgleich jede Nacht: Sportmember mit Club Corner und FCF Staff vergleichen (25.12.2026)
-- 1) Sportmember-ID pro Mitglied, damit die Zuordnung nicht mehr am Namen hängt.
-- 2) Tabelle «abgleich»: Ergebnis pro Nacht (Listen mit Namen, darum nur Admin/Geschäftsstelle), wird nach 14 Tagen gelöscht.
-- 3) Zeitplan: jede Nacht 03:40 UTC ruft die Edge Function «abgleich» auf.
-- Reihenfolge: dieses SQL, dann die Function «abgleich» (verify_jwt AUS, prüft das Token aus dem Vault selber).

alter table public.mitglieder add column if not exists "smId" bigint;

create table if not exists public.abgleich (
  id bigint generated always as identity primary key,
  zeit timestamptz not null default now(),
  ok boolean not null default true,
  fehler text not null default '',
  offen integer not null default 0,
  ergebnis jsonb not null default '{}'::jsonb
);
alter table public.abgleich enable row level security;
drop policy if exists abgleich_lesen on public.abgleich;
create policy abgleich_lesen on public.abgleich for select to authenticated using ((select ist_admin()));
revoke all on public.abgleich from anon, authenticated, service_role;
grant select on public.abgleich to authenticated;
grant select, insert, delete on public.abgleich to service_role;

-- Sportmember-ID und Sportmember-Teams nachführen, nur wo sich etwas ändert.
-- Läuft mit den Rechten des Aufrufers: in der App greift RLS (nur Admin/Geschäftsstelle), der Server darf genau diese drei Spalten.
grant update ("smId", "smTeams", geaendert) on public.mitglieder to service_role;
create or replace function public.mitglieder_sm(zeilen jsonb) returns integer language sql security invoker set search_path = public as $$
  with z as (select * from jsonb_to_recordset(zeilen) as x("ccId" text, "smId" bigint, "smTeams" text[])),
  u as (update mitglieder m set "smId" = z."smId", "smTeams" = coalesce(z."smTeams", '{}'), geaendert = now()
    from z where m."ccId" = z."ccId" and (m."smId" is distinct from z."smId" or m."smTeams" is distinct from coalesce(z."smTeams", '{}')) returning 1)
  select count(*)::integer from u;
$$;
revoke all on function public.mitglieder_sm(jsonb) from public, anon;
grant execute on function public.mitglieder_sm(jsonb) to authenticated, service_role;

select cron.schedule('abgleich-nacht', '40 3 * * *', $$select net.http_post(
  url := 'https://sudpqpimuisvokekmdoz.supabase.co/functions/v1/abgleich',
  headers := '{"Content-Type": "application/json"}'::jsonb,
  body := jsonb_build_object('token', (select decrypted_secret from vault.decrypted_secrets where name = 'aufraeumen_token')),
  timeout_milliseconds := 120000)$$);
