-- Mitgliederbeiträge: Anhänge zu einer anderen Rechnungsadresse (Mitglieder › Beiträge › «Rechnung an»). Mehrfach ausführbar.
-- Die Liste der Dateien steht in beitrag_person.rechnung.dateien = [{pfad, name}]. Im Pfad steht kein Name.
-- Privat. Lesen, hochladen und löschen nur Admin und Geschäftsstelle mit Zwei-Faktor, gleich wie beitrag_person.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('beitraege', 'beitraege', false, 8388608, array['image/jpeg', 'application/pdf', 'message/rfc822', 'application/vnd.ms-outlook']) on conflict (id) do nothing;
drop policy if exists beitraege_lesen on storage.objects;
create policy beitraege_lesen on storage.objects for select to authenticated using (bucket_id = 'beitraege' and (select public.ist_admin()) and (select public.aal_ok()));
drop policy if exists beitraege_hochladen on storage.objects;
create policy beitraege_hochladen on storage.objects for insert to authenticated with check (bucket_id = 'beitraege' and (select public.ist_admin()) and (select public.aal_ok()));
drop policy if exists beitraege_loeschen on storage.objects;
create policy beitraege_loeschen on storage.objects for delete to authenticated using (bucket_id = 'beitraege' and (select public.ist_admin()) and (select public.aal_ok()));
