-- Patronate: Spieler/innen-Patronate für die Vereins-Webseite (Holdsport-Widget liest öffentlich mit dem publishable key).
-- Öffentlich lesbar sind nur sichtbare Einträge. Schreiben: Leitung (Admin, Sportchef) oder Person im Team SPONSORING.
-- Bilder im öffentlichen Bucket «patronate», Pfad <teamId>/<datei>. Idempotent, kann mehrfach ausgeführt werden.
insert into teams (id, name, kategorie, aktiv, pos)
  select 'SPONSORING', 'Sponsoring', 'Funktionäre', true, coalesce(max(pos), 0) + 1 from teams
  on conflict (id) do nothing;
create or replace function ist_sponsoring() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce('SPONSORING' in (select app_teams()), false)
$$;
create table if not exists patronate (
  id text primary key,
  "teamId" text not null references teams(id),
  name text not null,
  nummer text,
  position text,
  patron text,
  link text,
  foto text,
  logo text,
  sichtbar boolean not null default true,
  pos int,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text
);
alter table patronate enable row level security;
drop policy if exists oeffentlich_lesen on patronate;
create policy oeffentlich_lesen on patronate for select to anon using (sichtbar);
drop policy if exists lesen on patronate;
create policy lesen on patronate for select to authenticated using (true);
drop policy if exists schreiben on patronate;
create policy schreiben on patronate for all to authenticated using ((select ist_leitung()) or (select ist_sponsoring())) with check ((select ist_leitung()) or (select ist_sponsoring()));
grant select on patronate to anon;
grant select on patronate to service_role;   -- Edge Function anmeldung (Sponsoring-Formular: freie Spieler-Patronate)
grant select, insert, update, delete on patronate to authenticated;
drop trigger if exists protokoll_trg on patronate;
create trigger protokoll_trg after insert or update or delete on patronate for each row execute function protokolliere();
-- Öffentlicher Bucket: Bilder sind über die öffentliche URL abrufbar; hochladen/ersetzen/löschen nur Leitung oder SPONSORING.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('patronate', 'patronate', true, 2097152, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
drop policy if exists patronate_hochladen on storage.objects;
create policy patronate_hochladen on storage.objects for insert to authenticated with check (bucket_id = 'patronate' and ((select public.ist_leitung()) or (select public.ist_sponsoring())));
drop policy if exists patronate_ersetzen on storage.objects;
create policy patronate_ersetzen on storage.objects for update to authenticated using (bucket_id = 'patronate' and ((select public.ist_leitung()) or (select public.ist_sponsoring())));
drop policy if exists patronate_loeschen on storage.objects;
create policy patronate_loeschen on storage.objects for delete to authenticated using (bucket_id = 'patronate' and ((select public.ist_leitung()) or (select public.ist_sponsoring())));
drop policy if exists patronate_lesen on storage.objects;
create policy patronate_lesen on storage.objects for select to authenticated using (bucket_id = 'patronate');
