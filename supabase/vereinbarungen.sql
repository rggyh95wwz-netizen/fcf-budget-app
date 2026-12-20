-- FCF Staff: Funktionsvereinbarungen (Dezember 2026, ab Saison 2027/28)
-- Einmal im Supabase SQL Editor ausführen. Kann mehrfach laufen, ohne Schaden. Braucht funktion_beschrieb.sql nicht zwingend.
--
-- Eine Vereinbarung gilt pro Person und Saison und kann mehrere Funktionen enthalten (positionen = Abzug der Zuordnungen
-- beim Erstellen, mit Beträgen und Version des Funktionsbeschriebs). Nummer: FV-<saison>-<personId>, dazu eine Version.
--
-- Ablauf (status):
--   entwurf      Bereich (Sportchef, Ressort) erstellt aus den Zuordnungen, kann ändern oder löschen
--   freigabe     Bereich hat bestätigt, wartet auf den Vorstand
--   freigegeben  ein Vorstandsmitglied hat freigegeben (nicht die eigene Vereinbarung)
--   versandt     Mail an die Person ist raus
--   angenommen   Person hat in der App «Einverstanden» getippt, oder der Bereich hat das unterschriebene Papier hochgeladen
--   frage        Person hat «Frage melden» getippt; der Bereich klärt und erstellt eine neue Version
--   ersetzt      ältere Version, gilt nicht mehr
--
-- Rechte:
--   Admin, Geschäftsstelle: alles
--   Sportchef, Vorstand:     erstellen, bearbeiten (nur Entwürfe), zur Freigabe, versenden, Papier hochladen; freigeben nur der Vorstand
--   Person:                  liest die eigene ab «versandt» und setzt nur «angenommen» oder «frage»

create table if not exists vereinbarungen (
  id text primary key,
  nr text not null,
  "saisonId" text not null,
  "personId" text not null,
  version int not null default 1,
  status text not null default 'entwurf' check (status in ('entwurf', 'freigabe', 'freigegeben', 'versandt', 'angenommen', 'frage', 'ersetzt')),
  positionen jsonb not null default '[]'::jsonb,
  total numeric,
  notiz text,
  "erstelltAm" timestamptz default now(),
  "erstelltVon" text default (auth.jwt() ->> 'email'),
  "bestaetigtAm" timestamptz, "bestaetigtVon" text, "bestaetigtName" text,
  "freigabeAm" timestamptz, "freigabeVon" text, "freigabeName" text,
  "versandtAm" timestamptz,
  "antwortAm" timestamptz, "antwortVon" text,
  frage text, antwort text,
  papier text, "papierAm" timestamptz,
  unique ("saisonId", "personId", version)
);
alter table vereinbarungen add column if not exists "bestaetigtName" text;
alter table vereinbarungen add column if not exists "freigabeName" text;
create index if not exists vereinbarungen_person on vereinbarungen ("personId");

alter table vereinbarungen enable row level security;
create or replace function vb_leitung() returns boolean language sql stable as $$
  select coalesce((select app_rolle()) in ('admin', 'geschaeftsstelle', 'sportchef', 'vorstand'), false)
$$;
drop policy if exists lesen on vereinbarungen;
create policy lesen on vereinbarungen for select to authenticated
  using ((select vb_leitung()) or ("personId" = (select app_person()) and status in ('versandt', 'angenommen', 'frage')));
drop policy if exists erstellen on vereinbarungen;
create policy erstellen on vereinbarungen for insert to authenticated with check ((select vb_leitung()));
drop policy if exists aendern on vereinbarungen;
create policy aendern on vereinbarungen for update to authenticated using ((select vb_leitung())) with check ((select vb_leitung()));
drop policy if exists antworten on vereinbarungen;
create policy antworten on vereinbarungen for update to authenticated
  using ("personId" = (select app_person()) and status = 'versandt') with check ("personId" = (select app_person()));
drop policy if exists loeschen on vereinbarungen;
create policy loeschen on vereinbarungen for delete to authenticated using ((select vb_leitung()) and status = 'entwurf');
grant select, insert, update, delete on vereinbarungen to authenticated;

create or replace function vb_schutz() returns trigger language plpgsql security definer set search_path = public as $$
declare
  r text := app_rolle();
  ich text := app_person();
  st text; fr text;
  name text := (select trim(coalesce(vorname, '') || ' ' || coalesce(nachname, '')) from personen where id = app_person());
begin
  if auth.jwt() ->> 'email' is null or r in ('admin', 'geschaeftsstelle') then return new; end if;   -- SQL Editor, Admin, Geschäftsstelle

  -- Person (jede Rolle, auch Sportchef oder Vorstand mit eigener Vereinbarung): nur die eigene, nur aus «versandt», nur annehmen oder Frage melden. Alle anderen Werte bleiben.
  if tg_op = 'UPDATE' and old."personId" = ich and old.status = 'versandt' and new.status in ('angenommen', 'frage') then
    st := new.status; fr := left(trim(coalesce(new.frage, '')), 2000);
    if st = 'frage' and fr = '' then raise exception 'Bitte die Frage kurz beschreiben'; end if;
    new := old; new.status := st; new."antwortAm" := now(); new."antwortVon" := app_email();
    if st = 'frage' then new.frage := fr; end if;
    return new;
  end if;

  if r in ('sportchef', 'vorstand') then
    if tg_op = 'INSERT' then
      if new.status not in ('entwurf', 'freigabe') then raise exception 'Neue Vereinbarungen beginnen als Entwurf' using errcode = '42501'; end if;
      if new.status = 'freigabe' then new."bestaetigtAm" := now(); new."bestaetigtVon" := app_email(); new."bestaetigtName" := coalesce(nullif(name, ''), app_email()); end if;
      return new;
    end if;
    if old.status <> 'entwurf' and (new.positionen is distinct from old.positionen or new.total is distinct from old.total or new."personId" is distinct from old."personId" or new."saisonId" is distinct from old."saisonId") then
      raise exception 'Nur Entwürfe können geändert werden. Für Änderungen eine neue Version erstellen.' using errcode = '42501';
    end if;
    if new.status is distinct from old.status then
      if new.status = 'freigegeben' then
        if r <> 'vorstand' then raise exception 'Freigeben kann nur der Vorstand' using errcode = '42501'; end if;
        if old.status <> 'freigabe' then raise exception 'Nur bestätigte Vereinbarungen können freigegeben werden' using errcode = '42501'; end if;
        if old."personId" = ich then raise exception 'Die eigene Vereinbarung gibt ein anderes Vorstandsmitglied frei' using errcode = '42501'; end if;
        new."freigabeAm" := now(); new."freigabeVon" := app_email(); new."freigabeName" := coalesce(nullif(name, ''), app_email());
      elsif new.status = 'freigabe' then
        new."bestaetigtAm" := now(); new."bestaetigtVon" := app_email(); new."bestaetigtName" := coalesce(nullif(name, ''), app_email());
      elsif new.status = 'angenommen' then
        if new.papier is null or old.status not in ('freigegeben', 'versandt', 'frage') then
          raise exception 'Annehmen kann nur die Person selbst, oder der Bereich mit dem unterschriebenen Papier' using errcode = '42501';
        end if;
        new."papierAm" := coalesce(new."papierAm", now());
      elsif new.status = 'versandt' then
        if old.status not in ('freigegeben', 'versandt', 'frage') then raise exception 'Versenden geht erst nach der Freigabe' using errcode = '42501'; end if;
      elsif old.status = 'freigegeben' and new.status in ('entwurf', 'freigabe') and r <> 'vorstand' then
        raise exception 'Eine Freigabe zurücknehmen kann nur der Vorstand' using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  raise exception 'Keine Berechtigung für diese Änderung' using errcode = '42501';
end $$;
drop trigger if exists vb_schutz on vereinbarungen;
create trigger vb_schutz before insert or update on vereinbarungen for each row execute function vb_schutz();
drop trigger if exists protokoll_trg on vereinbarungen;
create trigger protokoll_trg after insert or update or delete on vereinbarungen for each row execute function protokolliere();

-- Unterschriebene Papiere (Personen ohne Login, Minderjährige mit Unterschrift der Eltern). Pfad: <saisonId>/<personId>/<datei>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('vereinbarungen', 'vereinbarungen', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp'])
  on conflict (id) do nothing;
drop policy if exists vb_dateien_lesen on storage.objects;
create policy vb_dateien_lesen on storage.objects for select to authenticated
  using (bucket_id = 'vereinbarungen' and ((select public.vb_leitung()) or (storage.foldername(name))[2] = (select public.app_person())));
drop policy if exists vb_dateien_hochladen on storage.objects;
create policy vb_dateien_hochladen on storage.objects for insert to authenticated
  with check (bucket_id = 'vereinbarungen' and (select public.vb_leitung()));
drop policy if exists vb_dateien_ersetzen on storage.objects;
create policy vb_dateien_ersetzen on storage.objects for update to authenticated
  using (bucket_id = 'vereinbarungen' and (select public.vb_leitung())) with check (bucket_id = 'vereinbarungen' and (select public.vb_leitung()));
