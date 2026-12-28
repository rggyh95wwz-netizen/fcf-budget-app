-- Schuhgeld als Gutschein für Spieler, ab Saison 2027/28 (Reiter «Schuhgeld» neben Trainer-Ausstattung).
-- Spieler sind keine Personen im Staff. Der Gutschein merkt sich darum Mitglied (Club-Corner-ID), Name und E-Mail. Rechte wie bisher: schreiben nur Leitung.
-- Kann mehrmals ausgeführt werden.
alter table gutscheine add column if not exists "mitgliedId" text;
alter table gutscheine add column if not exists empfaenger text;
alter table gutscheine add column if not exists mail text;
insert into ausstattung_sets (id, name, inhalt, betrag, link, aktiv, pos)
  values ('schuh', 'Schuhgeld', 'Fussballschuhe nach Wahl, kein Bargeld', 0, '', false, 998) on conflict (id) do nothing;
-- Prüfen im Shop: Name aus dem Staff, sonst der Name auf dem Gutschein
create or replace function gutschein_pruefen(p_code text) returns json language plpgsql stable security definer set search_path = public as $$
declare g gutscheine; r json;
begin
  if coalesce(app_rolle(), '') not in ('shop', 'admin', 'sportchef') then raise exception 'Keine Berechtigung' using errcode = '42501'; end if;
  select * into g from gutscheine where upper(code) = upper(trim(p_code));
  if not found then return json_build_object('gefunden', false); end if;
  select json_build_object('gefunden', true, 'code', g.code, 'status', case when g.status = 'versendet' and g."gueltigBis" < to_char(current_date, 'YYYY-MM-DD') then 'abgelaufen' else g.status end,
    'betrag', g.betrag, 'betragEff', g."betragEff", 'gueltigBis', g."gueltigBis", 'eingeloestAm', g."eingeloestAm",
    'trainer', coalesce((select trim(coalesce(vorname, '') || ' ' || coalesce(nachname, '')) from personen where id = g."personId"), g.empfaenger),
    'team', (select name from teams where id = g."teamId"),
    'set', (select name from ausstattung_sets where id = g."setId"), 'inhalt', (select inhalt from ausstattung_sets where id = g."setId")) into r;
  return r;
end $$;
