-- Schlanke Mitgliederliste aus dem Club-Corner-Mitgliederverzeichnis (letzter normaler Import).
-- Der Mitglieder-Abgleich nimmt sie, wenn keine Datei gewählt ist.
-- Nur ID, Name, Geburtsdatum, Teams und Rollen. Keine Kontaktdaten. Nur Admins und Geschäftsstelle.
create table if not exists public.cc_mitglieder (
  "ccId" text primary key,
  nachname text not null default '',
  vorname text not null default '',
  geburtstag text not null default '',
  teams text[] not null default '{}',
  trainer boolean not null default false,
  funktionaer boolean not null default false,
  schiri boolean not null default false,
  importiert timestamptz not null default now()
);
alter table public.cc_mitglieder enable row level security;
create policy admin_alles on public.cc_mitglieder for all to authenticated using ((select ist_admin())) with check ((select ist_admin()));
create policy geschaeftsstelle on public.cc_mitglieder for all to authenticated using ((select app_rolle()) = 'geschaeftsstelle') with check ((select app_rolle()) = 'geschaeftsstelle');
revoke all on public.cc_mitglieder from anon;
