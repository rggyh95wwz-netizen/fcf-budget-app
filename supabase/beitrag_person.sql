-- Mitgliederbeiträge: Ausnahmen pro Person und Saison (Mitglieder › Beiträge). Mehrfach ausführbar.
-- Die Beträge und die Einstellung pro Team stehen in einstellungen.beitraege. Was eine einzelne Person betrifft, steht nur hier.
-- Lesen und schreiben nur Admin und Geschäftsstelle, mit Zwei-Faktor wie bei den Neuanmeldungen. Bewusst ohne Protokoll, das lesen mehr Rollen.
create table if not exists public.beitrag_person (
  "saisonId" text not null,
  "ccId" text not null,
  art text not null default '' check (art in ('', 'verletzt', 'leistung', 'eigen')),   -- verletzt und leistung: nur Grundbetrag
  trainings smallint check (trainings between 1 and 3),                                -- nur bei art = 'eigen'
  spiele text check (spiele in ('mit', 'ohne')),                                       -- nur bei art = 'eigen'
  tenue boolean,                                                                       -- eigenes Tenü (Abzug), leer = wie Team
  eintritt date,                                                                       -- von Hand, geht der Neuanmeldung vor
  zahler text not null default '' check (zahler in ('', 'selber', 'spieler', 'spieler_ok', 'gemeinde', 'patronat', 'andere')),
    -- leer: Sponsor, wenn die Spielerkarte einen Patron hat, sonst die Person selber. selber trotz Patron: der Sponsor zahlt nicht. spieler_ok: Sponsor hat bezahlt
  rechnung jsonb,                                                                      -- andere Rechnungsadresse: name, zusatz, adresse, plz, ort, email, referenz
  weg boolean not null default false,                                                  -- nicht auf die Liste
  "geaendertAm" timestamptz not null default now(),
  "geaendertVon" text,
  primary key ("saisonId", "ccId")
);
alter table public.beitrag_person enable row level security;
drop policy if exists admin_alles on public.beitrag_person;
create policy admin_alles on public.beitrag_person for all to authenticated using ((select ist_admin())) with check ((select ist_admin()));
drop policy if exists mfa_beitrag_person on public.beitrag_person;
create policy mfa_beitrag_person on public.beitrag_person as restrictive for all to authenticated using ((select aal_ok())) with check ((select aal_ok()));
revoke all on public.beitrag_person from anon, authenticated;
grant select, insert, update, delete on public.beitrag_person to authenticated;
grant all on public.beitrag_person to service_role;
