-- Kinder-Patronat: Firmen und Private übernehmen den Mitgliederbeitrag für ein Kind. Alle Beiträge gehen in einen gemeinsamen Topf.
-- Patron = Sponsor + Vertrag mit paket = 'kind' (Betrag, Wahl zum Dank) + Rechnung. Erst bezahlte Rechnungen zählen für den Topf.
-- Einsätze stehen in kinder_beitraege, ohne Namen, nur mit der Rechnungsnummer aus bexio. Lesen und schreiben nur Admin und Geschäftsstelle.
-- Saison eines Patronats = Saison des Vertragsbeginns. Ein Überschuss geht von selbst in die nächste Saison (laufende Summe)
-- oder wird bewusst für das Fussballcamp eingesetzt (art = 'camp', ohne Rechnungsnummer). Idempotent.
alter table sponsor_vertraege add column if not exists dank text not null default 'anonym';
alter table sponsor_vertraege drop constraint if exists sponsor_vertraege_dank;
alter table sponsor_vertraege add constraint sponsor_vertraege_dank check (dank in ('anonym', 'name', 'logo'));
-- Ein Kinder-Patronat erscheint nie bei den normalen Sponsoren, sonst wäre «anonym» nicht sicher
alter table sponsor_vertraege drop constraint if exists sponsor_vertraege_kind_web;
alter table sponsor_vertraege add constraint sponsor_vertraege_kind_web check (paket is distinct from 'kind' or (not "aufWebseite" and beginn is not null));

create table if not exists kinder_beitraege (
  id text primary key,
  saison text not null check (saison ~ '^\d{4}/\d{2}$'),
  datum date not null default current_date,
  betrag numeric(10,2) not null check (betrag > 0),
  art text not null default 'beitrag' check (art in ('beitrag', 'camp')),
  "bexioNr" text unique,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text,
  constraint kinder_beitraege_nr check (art = 'camp' or btrim(coalesce("bexioNr", '')) <> '')
);
alter table kinder_beitraege enable row level security;
drop policy if exists alles on kinder_beitraege;
create policy alles on kinder_beitraege for all to authenticated using ((select app_rolle()) = 'admin') with check ((select app_rolle()) = 'admin');
revoke all on kinder_beitraege from anon;
grant select, insert, update, delete on kinder_beitraege to authenticated;
grant all on kinder_beitraege to service_role;
drop trigger if exists protokoll_trg on kinder_beitraege;
create trigger protokoll_trg after insert or update or delete on kinder_beitraege for each row execute function protokolliere();

create or replace function saison_von(d date) returns text language sql immutable set search_path = public as $$
  select case when extract(month from d) >= 7 then extract(year from d)::int || '/' || lpad(((extract(year from d)::int + 1) % 100)::text, 2, '0')
    else (extract(year from d)::int - 1) || '/' || lpad((extract(year from d)::int % 100)::text, 2, '0') end $$;

-- Intern: bezahlt und eingesetzt pro Saison
create or replace function kinder_topf_saisons()
returns table (saison text, bezahlt numeric, eingesetzt numeric, camp numeric, anzahl bigint)
language sql stable security definer set search_path = public as $$
  with b as (select saison_von(v.beginn) s, sum(r.betrag) b from sponsor_rechnungen r join sponsor_vertraege v on v.id = r."vertragId" where v.paket = 'kind' and r.status = 'bezahlt' group by 1),
    e as (select k.saison s, sum(k.betrag) e, sum(k.betrag) filter (where k.art = 'camp') c, count(*) filter (where k.art = 'beitrag') n from kinder_beitraege k group by 1)
  select coalesce(b.s, e.s), coalesce(b.b, 0), coalesce(e.e, 0), coalesce(e.c, 0), coalesce(e.n, 0) from b full join e on e.s = b.s order by 1
$$;
revoke all on function kinder_topf_saisons() from public, anon, authenticated;

-- Für die App: nur Summen, für alle, die Sponsoren sehen
create or replace function kinder_topf() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (coalesce(ist_leitung(), false) or coalesce(ist_sponsoring(), false)) then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('saison', t.saison, 'bezahlt', t.bezahlt, 'eingesetzt', t.eingesetzt, 'camp', t.camp, 'anzahl', t.anzahl) order by t.saison) from kinder_topf_saisons() t), '[]'::jsonb);
end $$;
revoke all on function kinder_topf() from public, anon;
grant execute on function kinder_topf() to authenticated;

-- Es kann nie mehr übernommen werden, als bezahlt ist (auch nicht zulasten einer späteren Saison)
create or replace function kinder_topf_pruefen() returns trigger language plpgsql security definer set search_path = public as $$
declare frei numeric;
begin
  perform pg_advisory_xact_lock(hashtext('kinder_topf'));
  select min(x.f) into frei from (select t.saison, sum(t.bezahlt - t.eingesetzt) over (order by t.saison) f from kinder_topf_saisons() t) x where x.saison >= new.saison;
  if coalesce(frei, 0) < 0 then raise exception 'Der Topf reicht nicht: es fehlen CHF %', -frei using errcode = 'P0001'; end if;
  return null;
end $$;
revoke all on function kinder_topf_pruefen() from public, anon, authenticated;
drop trigger if exists topf_trg on kinder_beitraege;
create trigger topf_trg after insert or update on kinder_beitraege for each row execute function kinder_topf_pruefen();

-- Bezahlte Patronate nicht löschen, sonst stimmt der Topf nicht mehr
create or replace function kinder_patronat_schutz() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'sponsor_vertraege' then
    if old.paket = 'kind' and exists (select 1 from sponsor_rechnungen r where r."vertragId" = old.id and r.status = 'bezahlt') then raise exception 'Bezahltes Kinder-Patronat kann nicht gelöscht werden'; end if;
  elsif old.status = 'bezahlt' and exists (select 1 from sponsor_vertraege v where v.id = old."vertragId" and v.paket = 'kind') then raise exception 'Bezahltes Kinder-Patronat kann nicht gelöscht werden';
  end if;
  return old;
end $$;
revoke all on function kinder_patronat_schutz() from public, anon, authenticated;
drop trigger if exists kinder_schutz_trg on sponsor_vertraege;
create trigger kinder_schutz_trg before delete on sponsor_vertraege for each row execute function kinder_patronat_schutz();
drop trigger if exists kinder_schutz_trg on sponsor_rechnungen;
create trigger kinder_schutz_trg before delete on sponsor_rechnungen for each row execute function kinder_patronat_schutz();

-- Öffentlich: Dank für die laufende (sonst die nächste) Saison. Nur bezahlte Patronate mit der Wahl «name» oder «logo», ohne Beträge und ohne Anzahl.
create or replace function kinder_dank_web() returns jsonb language sql stable security definer set search_path = public as $$
  with a as (select s.id, coalesce(nullif(s."logoText", ''), s.firma) n, s.webseite w, s.logo l, v.dank, saison_von(v.beginn) sa
      from sponsor_vertraege v join sponsoren s on s.id = v."sponsorId"
      where v.paket = 'kind' and s.aktiv and saison_von(v.beginn) >= saison_von(current_date)
        and exists (select 1 from sponsor_rechnungen r where r."vertragId" = v.id and r.status = 'bezahlt')),
    x as (select * from a where sa = (select min(sa) from a)),
    g as (select distinct on (id) * from x where dank <> 'anonym' order by id, dank)
  select jsonb_build_object('saison', (select min(sa) from x),
    'logos', coalesce((select jsonb_agg(jsonb_build_object('name', n, 'webseite', w, 'logo', l) order by lower(n)) from g where dank = 'logo' and l is not null), '[]'::jsonb),
    'namen', coalesce((select jsonb_agg(n order by lower(n)) from g where dank = 'name' or l is null), '[]'::jsonb),
    'weitere', exists (select 1 from x where dank = 'anonym'))
$$;
revoke all on function kinder_dank_web() from public;
grant execute on function kinder_dank_web() to anon, authenticated;

-- Paket als Entwurf (erscheint erst, wenn es in FCF Staff auf «aktiv» steht)
insert into sponsor_pakete (id, titel, untertitel, gruppe, beschreibung, leistungen, rhythmus, laufzeit, beginn, status, pos, optionen) values
('kind', 'Kinder-Patronat', 'Schenken Sie einem Kind ein Jahr Fussball', 'Patronate',
 E'Nicht jede Familie kann sich den Mitgliederbeitrag leisten. Mit einem Patronat übernehmen Sie ihn für ein Kind im FC Frauenfeld, ein Jahr lang.\n\nDas Kind und seine Familie bleiben anonym, auch Ihnen gegenüber.\n\nBleibt am Ende der Saison etwas übrig, kommt es trotzdem Kindern zugute: Wir nehmen es in die nächste Saison mit oder senken damit die Kosten des Fussballcamps für alle Teilnehmenden.',
 E'Eine persönliche Bestätigung, sobald Ihr Beitrag eingesetzt ist.\nEine Einladung an ein Heimspiel.\nAuf Wunsch ein öffentlicher Dank mit Namen oder Logo auf dieser Seite.',
 'einmalig', 'eine Saison, keine automatische Verlängerung', '2027-07-01', 'entwurf', 22,
 '[{"id":"kind","name":"Kinder-Patronat","betrag":450,"preisText":"CHF 450 pro Kind und Jahr","hinweis":"Auch für mehrere Kinder oder mit einem kleineren Betrag ab CHF 50","kurz":"Ein Jahr Fussball für ein Kind, dessen Familie sich den Beitrag nicht leisten kann","unbegrenzt":true}]')
on conflict (id) do nothing;
