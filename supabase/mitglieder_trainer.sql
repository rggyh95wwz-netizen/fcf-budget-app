-- Etappe 2 Mitglieder (Fotos für Trainer und Sportchef), nur additiv. Voraussetzung: mitglieder.sql.
-- Trainer lesen nur Mitglieder ihrer Teams: App-Teams aus der Club-Corner-Team-Zuordnung ("appTeams",
-- nachgeführt von der App beim Club-Corner-Import) oder Spieler ihres Teams in der Spielerbewertung (spieler.id = PersonID).
-- Leitung (Admin, Geschäftsstelle, Sportchef) liest alle. Schreiben bleibt Admin/Geschäftsstelle (admin_alles).

alter table public.mitglieder add column if not exists "appTeams" text[] not null default '{}';
create index if not exists mitglieder_appteams on public.mitglieder using gin ("appTeams");

drop policy if exists leitung_lesen on public.mitglieder;
create policy leitung_lesen on public.mitglieder for select to authenticated
  using ((select ist_leitung()));

drop policy if exists trainer_lesen on public.mitglieder;
create policy trainer_lesen on public.mitglieder for select to authenticated
  using ((select app_rolle()) = 'trainer'
    and ("appTeams" && array(select app_teams()) or "ccId" in (select team_spieler())));

-- Fotos: lesen (signierte Links) darf, wer die Zeile in mitglieder sehen darf.
alter policy fotos_lesen on storage.objects
  using (bucket_id = 'fotos' and ((select ist_leitung())
    or exists (select 1 from public.mitglieder m where m.foto = storage.objects.name)));

-- Ausgeführt am 21.12.2026 mit OK der Person (Migration mitglieder_trainer).
