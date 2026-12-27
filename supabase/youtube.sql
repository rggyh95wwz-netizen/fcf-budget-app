-- Verbindung zum YouTube-Kanal des FCF für die Highlight-Videos in den Matchberichten (Function youtube). Idempotent.
-- Genau eine Zeile. token = Refresh-Token von Google, damit lädt die Function Videos auf den Kanal. Niemand ausser der Function (service_role) darf die Tabelle lesen oder ändern.
create table if not exists public.yt_konto (
  id smallint primary key default 1 check (id = 1),
  token text,
  kanal text not null default '',
  "kanalId" text not null default '',
  von text not null default '',
  seit timestamptz,
  zustand text,
  "zustandBis" timestamptz
);
alter table public.yt_konto enable row level security;
revoke all on public.yt_konto from public, anon, authenticated;
grant select, insert, update on public.yt_konto to service_role;
insert into public.yt_konto (id) values (1) on conflict (id) do nothing;
