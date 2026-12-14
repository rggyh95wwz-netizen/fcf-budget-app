-- Sponsoren: Sponsoren mit Kontakt, Verträge mit Laufzeit, Rechnungsliste pro Periode (Rechnung selbst in Bexio).
-- Lesen/Schreiben: Leitung (Admin, Geschäftsstelle, Sportchef) oder Person im Team SPONSORING. Keine Kontaktdaten öffentlich.
-- Webseite: nur Name, Webseite und Logo von Sponsoren mit laufendem Vertrag über die Funktion sponsoren_web(team).
-- Logos im öffentlichen Bucket «patronate» unter sponsoren/<datei>. Idempotent.
create table if not exists sponsoren (
  id text primary key,
  firma text not null,
  "logoText" text,
  kontakt text,
  adresse text,
  plz text,
  ort text,
  email text,
  telefon text,
  webseite text,
  logo text,
  notiz text,
  "bexioNr" text,
  aktiv boolean not null default true,
  "anmeldungId" text,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text
);
create table if not exists sponsor_vertraege (
  id text primary key,
  "sponsorId" text not null references sponsoren(id) on delete cascade,
  leistung text not null,
  paket text,
  teams text[] not null default '{}',
  betrag numeric(10,2),
  rhythmus text not null default 'saison' check (rhythmus in ('jahr', 'saison', 'halbjahr', 'einmalig')),
  beginn date,
  ende date,
  "aufWebseite" boolean not null default true,
  notiz text,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text
);
create table if not exists sponsor_rechnungen (
  id text primary key,
  "vertragId" text references sponsor_vertraege(id) on delete set null,
  "sponsorId" text not null references sponsoren(id) on delete cascade,
  periode text not null,
  text text,
  betrag numeric(10,2),
  status text not null default 'offen' check (status in ('offen', 'bexio', 'bezahlt', 'storniert')),
  "bexioNr" text,
  "erstelltAm" timestamptz default now(),
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text,
  unique ("vertragId", periode)
);
create index if not exists sponsor_vertraege_sponsor on sponsor_vertraege ("sponsorId");
create index if not exists sponsor_rechnungen_sponsor on sponsor_rechnungen ("sponsorId");
do $$ declare t text; begin
  foreach t in array array['sponsoren', 'sponsor_vertraege', 'sponsor_rechnungen'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists alles on %I', t);
    execute format('create policy alles on %I for all to authenticated using ((select ist_leitung()) or (select ist_sponsoring())) with check ((select ist_leitung()) or (select ist_sponsoring()))', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('drop trigger if exists protokoll_trg on %I', t);
    execute format('create trigger protokoll_trg after insert or update or delete on %I for each row execute function protokolliere()', t);
  end loop;
end $$;
-- Öffentliche Logos für die Webseite: laufende Verträge mit «auf Webseite». Ohne Team = alle laufenden Vereinssponsoren (Vertrag ohne Team).
create or replace function sponsoren_web(team text default null)
returns table (firma text, webseite text, logo text, leistung text)
language sql stable security definer set search_path = public as $$
  select distinct on (s.id) coalesce(nullif(s."logoText", ''), s.firma), s.webseite, s.logo, v.leistung
  from sponsoren s join sponsor_vertraege v on v."sponsorId" = s.id
  where s.aktiv and v."aufWebseite"
    and (v.beginn is null or v.beginn <= current_date) and (v.ende is null or v.ende >= current_date)
    and (case when coalesce(team, '') = '' then cardinality(v.teams) = 0 else team = any(v.teams) end)
  order by s.id, v.betrag desc nulls last
$$;
revoke all on function sponsoren_web(text) from public;
grant execute on function sponsoren_web(text) to anon, authenticated;
