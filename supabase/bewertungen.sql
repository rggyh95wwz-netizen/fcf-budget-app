-- Spielerbewertung: eine Zeile pro Trainerin oder Trainer (von), die Note ist der Schnitt.
-- Bringt eine ältere Datenbank auf den Stand von schema.sql. Ohne diesen Schritt lassen sich Bewertungen nicht speichern. Darf mehrfach laufen, bestehende Bewertungen bleiben.
alter table bewertungen add column if not exists "vonName" text;
update bewertungen set von = 'unbekannt' where von is null;
alter table bewertungen alter column von set not null;
do $$ begin
  if not exists (select 1 from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey) where c.conrelid = 'bewertungen'::regclass and c.contype = 'p' and a.attname = 'von') then
    alter table bewertungen drop constraint if exists bewertungen_pkey;
    alter table bewertungen add constraint bewertungen_pkey primary key ("spielerId", "saisonId", halbjahr, von);
  end if;
end $$;
notify pgrst, 'reload schema';
-- Kontrolle: sollte 4 zeigen
select cardinality(conkey) as "Spalten im Schlüssel" from pg_constraint where conrelid = 'bewertungen'::regclass and contype = 'p';
