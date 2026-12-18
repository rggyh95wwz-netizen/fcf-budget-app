-- FCF Staff: Entschädigung – Sportchef bestätigt, Vorstand gibt frei (18.12.2026)
-- Einmal im Supabase SQL Editor ausführen. Kann mehrfach laufen, ohne Schaden.
--
-- Ablauf pro Funktion einer Person (erfassung.status):
--   leer = erfasst → 'bestaetigt' (Sportchef) → 'freigegeben' (Vorstand) → ausbezahlt (Beleg, Zahlungslauf)
-- Die Person selbst sagt nur noch «Stimmt» (erfassung.stimmt = Zeitpunkt). Das ändert den Status nicht.
--
-- Rechte:
--   Trainer/Funktionär: erfassen, «Stimmt», Status nur zurücksetzen (durch Ändern eines Werts), nie bestätigen/freigeben
--   Sportchef:          bestätigen und zurück auf erfasst, nie freigeben
--   Vorstand:           nur den Status ändern: freigeben, zurück auf bestätigt, zurück an den Sportchef (erfasst)
--   Admin (und Geschäftsstelle, die in der DB als Admin gilt): alles

alter table public.erfassung add column if not exists stimmt text;

-- Vorstand darf Zeilen der Erfassung ändern (der Trigger unten lässt nur den Status durch)
drop policy if exists vorstand_freigeben on public.erfassung;
create policy vorstand_freigeben on public.erfassung for update to authenticated
  using ((select public.ist_vorstand())) with check ((select public.ist_vorstand()));

create or replace function public.erfassung_schutz() returns trigger language plpgsql set search_path = public as $$
declare
  r text := app_rolle();
  alt erfassung;
  st text; am text; von text;
begin
  if auth.jwt() ->> 'email' is null or r = 'admin' then return new; end if;   -- SQL Editor, Admin, Geschäftsstelle

  -- Speichern geht per Upsert: das INSERT einer bestehenden Zeile wird zum UPDATE, dort wird geprüft
  if tg_op = 'INSERT' then
    select * into alt from erfassung where "saisonId" = new."saisonId" and halbjahr = new.halbjahr and "zuordnungId" = new."zuordnungId";
    if found then return new; end if;
  end if;

  if r = 'vorstand' then
    if tg_op <> 'UPDATE' then raise exception 'Der Vorstand kann nur freigeben' using errcode = '42501'; end if;
    if not coalesce((coalesce(old.status, case when old.ok then 'bestaetigt' end) = 'bestaetigt' and new.status = 'freigegeben')
         or (old.status = 'freigegeben' and new.status = 'bestaetigt')
         or (old.status = 'bestaetigt' and new.status is null), false) then
      raise exception 'Der Vorstand kann nur vom Sportchef bestätigte Einsätze freigeben oder zurückgeben' using errcode = '42501';
    end if;
    st := new.status; am := new."statusAm"; von := new."statusVon";
    new := old; new.status := st; new."statusAm" := am; new."statusVon" := von;   -- alle Werte bleiben, nur der Status ändert
    return new;
  end if;

  if r = 'sportchef' then
    if new.status = 'freigegeben' and (tg_op = 'INSERT' or old.status is distinct from 'freigegeben') then
      raise exception 'Freigeben kann nur der Vorstand' using errcode = '42501'; end if;
    if tg_op = 'UPDATE' and old.status = 'freigegeben' and new.status = 'bestaetigt' then
      raise exception 'Zurück auf «bestätigt» kann nur der Vorstand' using errcode = '42501'; end if;
    return new;
  end if;

  -- Trainer, Funktionär
  if tg_op = 'UPDATE' and old.status = 'freigegeben' then raise exception 'Schon vom Vorstand freigegeben, bitte beim Sportchef melden'; end if;
  if tg_op = 'INSERT' then
    new.ok := null; new.manuell := null; new.korrektur := null; new.status := null; new."statusAm" := null; new."statusVon" := null;
  else
    new.ok := old.ok; new.manuell := old.manuell; new.korrektur := old.korrektur;
    if new.status is not null and new.status is distinct from old.status then   -- nur zurücksetzen, nie hinauf
      new.status := old.status; new."statusAm" := old."statusAm"; new."statusVon" := old."statusVon";
    end if;
  end if;
  return new;
end $$;
drop trigger if exists erfassung_schutz on public.erfassung;
create trigger erfassung_schutz before insert or update on public.erfassung for each row execute function public.erfassung_schutz();

-- Bisherige «Stimmt» der Personen (Status 'bestaetigt' von einem Trainer gesetzt) werden zu erfassung.stimmt.
-- Sie warten damit auf die Bestätigung durch den Sportchef. Was ein Sportchef/Admin bestätigt hat, bleibt bestätigt.
update public.erfassung e set stimmt = coalesce(e."statusAm", now()::text), status = null, "statusAm" = null, "statusVon" = null
where e.status = 'bestaetigt' and coalesce(e."statusVon", '') <> '' and not coalesce(e.ok, false)
  and not exists (select 1 from public.benutzer b where lower(b.email) = lower(e."statusVon") and b.rolle in ('admin', 'geschaeftsstelle', 'sportchef'));
