-- Zentrale Mitgliederliste (Etappe 1, 21.12.2026)
-- Eine Zeile pro Mensch, Schlüssel ist die Club-Corner-PersonID. Wird bei jedem Club-Corner-Import
-- (Mitgliederverzeichnis) nachgeführt; wer nicht mehr im Export steht, wird inaktiv (nicht gelöscht).
-- Foto genau einmal pro PersonID im privaten Bucket «fotos» (<ccId>.jpg).
-- ccFotoV = Zeitstempel (v=…) des Fotos in Club Corner, gelesen mit dem Lesezeichen «FCF: Fotos prüfen».
-- fotoV = Zeitstempel des Club-Corner-Fotos, das in FCF Staff gespeichert ist. Unterschied = neues Foto holen.
-- Nur Admins und Geschäftsstelle (ist_admin() gilt für beide). Keine Kontaktdaten.
create table if not exists public.mitglieder (
  "ccId" text primary key,
  nachname text not null default '',
  vorname text not null default '',
  geburtstag text not null default '',
  teams text[] not null default '{}',
  spieler boolean not null default false,
  trainer boolean not null default false,
  funktionaer boolean not null default false,
  schiri boolean not null default false,
  aktiv boolean not null default true,
  "erstImport" timestamptz not null default now(),
  "zuletztImport" timestamptz,
  "spielerSeit" timestamptz,
  foto text,
  "fotoV" bigint,
  "fotoAm" timestamptz,
  "fotoVon" text,
  "ccFoto" text,
  "ccFotoV" bigint,
  "ccFotoAm" timestamptz,
  geaendert timestamptz not null default now()
);
alter table public.mitglieder enable row level security;
drop policy if exists admin_alles on public.mitglieder;
create policy admin_alles on public.mitglieder for all to authenticated using ((select ist_admin())) with check ((select ist_admin()));
revoke all on public.mitglieder from anon;
grant select, insert, update, delete on public.mitglieder to authenticated;
grant select on public.mitglieder to service_role;

-- Fotos: privat, nur Bilder, max. 2 MB (die App verkleinert vor dem Hochladen auf max. 800 px)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('fotos', 'fotos', false, 2097152, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
drop policy if exists fotos_lesen on storage.objects;
drop policy if exists fotos_schreiben on storage.objects;
drop policy if exists fotos_aendern on storage.objects;
drop policy if exists fotos_loeschen on storage.objects;
create policy fotos_lesen on storage.objects for select to authenticated using (bucket_id = 'fotos' and (select public.ist_admin()));
create policy fotos_schreiben on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and (select public.ist_admin()));
create policy fotos_aendern on storage.objects for update to authenticated using (bucket_id = 'fotos' and (select public.ist_admin()));
create policy fotos_loeschen on storage.objects for delete to authenticated using (bucket_id = 'fotos' and (select public.ist_admin()));

-- Startbestand aus der letzten schlanken Club-Corner-Liste übernehmen (Spieler-Status kommt mit dem nächsten Import)
-- zuletztImport bleibt leer: so markiert der erste Import nicht alle Spieler als «neu Spieler aktiv».
insert into public.mitglieder ("ccId", nachname, vorname, geburtstag, teams, trainer, funktionaer, schiri, "erstImport")
  select "ccId", nachname, vorname, geburtstag, teams, trainer, funktionaer, schiri, importiert from public.cc_mitglieder
  on conflict ("ccId") do nothing;
