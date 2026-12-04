-- ---------- Status pro Einsatz und pro Spese (4.12.2026) ----------
-- Entschädigung: Status pro Erfassung (Zuordnung): leer = erfasst, 'bestaetigt' (Person/Trainer: stimmt), 'freigegeben' (Sportchef). Ausbezahlt steht weiterhin in belege.
alter table erfassung add column if not exists status text;
alter table erfassung add column if not exists "statusAm" text;
alter table erfassung add column if not exists "statusVon" text;
alter table erfassung drop constraint if exists erfassung_status_chk;
alter table erfassung add constraint erfassung_status_chk check (status is null or status in ('bestaetigt', 'freigegeben'));
-- Teamspesen: Prüfung pro Beleg durch den Sportchef: leer, 'ok' (geprüft) oder 'frage' (Rückfrage)
alter table ausgaben add column if not exists pruefung text;
alter table ausgaben add column if not exists "pruefNotiz" text;
alter table ausgaben drop constraint if exists ausgaben_pruefung_chk;
alter table ausgaben add constraint ausgaben_pruefung_chk check (pruefung is null or pruefung in ('ok', 'frage'));

-- Trainer dürfen bei der Erfassung nur Einheiten/Einsätze/Bemerkung und «bestätigt» setzen, nicht freigeben; freigegebene Zeilen nicht mehr ändern
create or replace function erfassung_schutz() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.jwt() ->> 'email' is not null and not ist_leitung() then
    if tg_op = 'UPDATE' and old.status = 'freigegeben' then raise exception 'Schon vom Sportchef freigegeben, bitte beim Sportchef melden'; end if;
    if tg_op = 'INSERT' then new.ok := null; new.manuell := null; new.korrektur := null;
    else new.ok := old.ok; new.manuell := old.manuell; new.korrektur := old.korrektur; end if;
    if new.status = 'freigegeben' then new.status := case when tg_op = 'UPDATE' then old.status else null end; end if;
  end if;
  return new;
end $$;

-- Nur Leitung (Sportchef, Admin) setzt die Prüfung eines Belegs
create or replace function ausgaben_pruefung_schutz() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.jwt() ->> 'email' is not null and not ist_leitung() then
    if tg_op = 'INSERT' then new.pruefung := null; new."pruefNotiz" := null;
    else new.pruefung := old.pruefung; new."pruefNotiz" := old."pruefNotiz"; end if;
  end if;
  return new;
end $$;
drop trigger if exists ausgaben_pruefung_schutz on ausgaben;
create trigger ausgaben_pruefung_schutz before insert or update on ausgaben for each row execute function ausgaben_pruefung_schutz();
