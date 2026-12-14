-- Sponsoring-Pakete: in FCF Staff gepflegt (Sponsoren › Pakete), öffentlich als Prospekt (sponsoring.html), im Sponsoring-Formular und als WhatsApp-Post.
-- Optionen als JSON-Liste: {id, name, betrag, preisText, aufteilung, hinweis, rhythmus, unbegrenzt, anzahl}. Option-IDs sind vereinsweit eindeutig
-- (das Formular schickt sie als «pakete»). Begrenzte Optionen verschwinden öffentlich, sobald so viele laufende/künftige Verträge mit dieser Option bestehen.
-- Verträge merken sich Paket und Option (paketId, paket = Option-ID). Idempotent.
create table if not exists sponsor_pakete (
  id text primary key,
  titel text not null,
  untertitel text,
  gruppe text,
  beschreibung text,
  leistungen text,
  bilder text[] not null default '{}',
  "waBild" text,
  optionen jsonb not null default '[]',
  rhythmus text not null default 'saison' check (rhythmus in ('jahr', 'saison', 'halbjahr', 'einmalig')),
  laufzeit text,
  beginn date,
  ende date,
  teams text[] not null default '{}',
  "teamWahl" boolean not null default false,
  spieler boolean not null default false,
  status text not null default 'entwurf' check (status in ('entwurf', 'aktiv', 'archiv')),
  pos int,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text
);
alter table sponsor_vertraege add column if not exists "paketId" text;
alter table sponsor_pakete enable row level security;
drop policy if exists alles on sponsor_pakete;
create policy alles on sponsor_pakete for all to authenticated using ((select ist_leitung()) or (select ist_sponsoring()) or (select app_rolle()) = 'geschaeftsstelle')
  with check ((select ist_leitung()) or (select ist_sponsoring()) or (select app_rolle()) = 'geschaeftsstelle');
revoke all on sponsor_pakete from anon;
grant select, insert, update, delete on sponsor_pakete to authenticated;
grant all on sponsor_pakete to service_role;
drop trigger if exists protokoll_trg on sponsor_pakete;
create trigger protokoll_trg after insert or update or delete on sponsor_pakete for each row execute function protokolliere();

-- Öffentlich: aktive Pakete mit den noch verfügbaren Optionen (ohne Sponsorennamen). Pakete ohne freie Option fallen weg.
create or replace function sponsor_pakete_web()
returns jsonb language sql stable security definer set search_path = public as $$
  with o as (
    select p.id pid, e.ord, e.opt
    from sponsor_pakete p, jsonb_array_elements(p.optionen) with ordinality e(opt, ord)
    where p.status = 'aktiv'
      and (coalesce((e.opt ->> 'unbegrenzt')::boolean, true)
        or coalesce((e.opt ->> 'anzahl')::int, 1) > (select count(*) from sponsor_vertraege v
          where v.paket = e.opt ->> 'id' and (v.ende is null or v.ende >= current_date)))
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'titel', p.titel, 'untertitel', p.untertitel, 'gruppe', p.gruppe, 'beschreibung', p.beschreibung,
      'leistungen', p.leistungen, 'bilder', p.bilder, 'waBild', p."waBild", 'rhythmus', p.rhythmus, 'laufzeit', p.laufzeit, 'beginn', p.beginn, 'ende', p.ende,
      'teams', p.teams, 'teamWahl', p."teamWahl", 'spieler', p.spieler,
      'optionen', (select jsonb_agg(o.opt order by o.ord) from o where o.pid = p.id)) order by p.pos nulls last, p.titel), '[]'::jsonb)
  from sponsor_pakete p where p.status = 'aktiv' and exists (select 1 from o where o.pid = p.id)
$$;
revoke all on function sponsor_pakete_web() from public;
grant execute on function sponsor_pakete_web() to anon, authenticated;

-- Erstbefüllung: bisherige Pakete aus dem Formular und Mädchenfussball (nur wenn noch nicht vorhanden)
insert into sponsor_pakete (id, titel, untertitel, gruppe, beschreibung, leistungen, rhythmus, laufzeit, beginn, ende, teams, "teamWahl", spieler, status, pos, bilder, "waBild", optionen) values
('aktive', 'Sponsoring Aktive', 'Herren, Frauen und Senioren', 'Vereinssponsoring', null, null, 'jahr', 'Vertrag 3 Jahre', null, null, '{}', false, false, 'aktiv', 10, '{}', null,
 '[{"id":"platin","name":"Platin-Sponsor","betrag":15000,"preisText":"CHF 15''000 pro Jahr","unbegrenzt":true},{"id":"gold","name":"Gold-Sponsor","betrag":5000,"preisText":"CHF 5''000 pro Jahr","unbegrenzt":true},{"id":"silber","name":"Silber-Sponsor","betrag":3000,"preisText":"CHF 3''000 pro Jahr","unbegrenzt":true}]'),
('maedchen', 'Werde Sponsor des Mädchenfussballs', 'Ein Sponsoring für alle Mädchen im FCF bis zum 11er-Fussball', 'Frauen und Juniorinnen',
 E'Es werden keine einzelnen Teams gesponsert, sondern es gibt ein fixes, durchgängiges Sponsoring der Mädchen im FCF bis zum 11er-Fussball.\n\nAlle Mädchen kaufen sich jeweils zwei Tenüs (in unterschiedlichen Farben). Je nach Konstellation und Gegner wird das eine als Einlauf-, das andere als Matchtenü eingesetzt.\n\nDie Sponsoringbeiträge finanzieren bewusst nicht die Tenüs selbst, sondern fliessen in die Beschaffung von Trainingsmaterial für die Mädchenteams und in den FCF als Verein.',
 E'1 Teamfoto pro Jahr, je nach Wunsch mit Story für Social Media.\nNennung als Sponsor auf der Webseite.', 'einmalig', 'Fixe Laufzeit, solange das Trikotmodell erhältlich ist (aktuell 5 Jahre, 2026–2030)', '2026-07-01', '2030-06-30', '{FF11,FF14,FF17}', false, false, 'aktiv', 5,
 '{https://rggyh95wwz-netizen.github.io/fcf-budget-app/pakete/maedchen-tenues.jpg}', 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/pakete/maedchen.jpg',
 '[{"id":"m-tenue1-front","name":"Tenü 1 Front","betrag":2000,"preisText":"CHF 2''000","aufteilung":"500.– Logodruck / 1000.– an FCF / 500.– an Ausstattung (Bälle/Überzieher)","hinweis":"Auf dem offiziellen Teamfoto auf der FCF-Webseite: FF09 und FF11","unbegrenzt":false,"anzahl":1},
   {"id":"m-tenue1-ruecken","name":"Tenü 1 Rücken","betrag":1000,"preisText":"CHF 1''000","aufteilung":"500.– Logodruck / 500.– an FCF","unbegrenzt":false,"anzahl":1},
   {"id":"m-tenue2-front","name":"Tenü 2 Front","betrag":2000,"preisText":"CHF 2''000","aufteilung":"500.– Logodruck / 1000.– an FCF / 500.– an Ausstattung (Bälle/Überzieher)","hinweis":"Auf dem offiziellen Teamfoto auf der FCF-Webseite: FF14","unbegrenzt":false,"anzahl":1},
   {"id":"m-tenue2-ruecken","name":"Tenü 2 Rücken","betrag":1000,"preisText":"CHF 1''000","aufteilung":"500.– Logodruck / 500.– an FCF","unbegrenzt":false,"anzahl":1},
   {"id":"m-jacken","name":"Jacken & T-Shirts","betrag":2000,"preisText":"CHF 2''000","aufteilung":"1000.– an FCF / 1000.– Beteiligung an der Trainerinnenausstattung","hinweis":"Bezug von FC-Jacken und -Shirts mit FC-Logo im Shop während der Laufzeit durch Teamspielerinnen und Staff (Druckkosten zulasten der Bezüger)","unbegrenzt":false,"anzahl":1}]'),
('spieler', 'Spieler-Patronat', 'Herren und Frauen', 'Patronate', 'Ihr Logo neben dem Bild einer Spielerin oder eines Spielers auf der Teamseite der Webseite.', 'Logo auf der Spielerkarte, Link auf Ihre Webseite.', 'saison', 'pro Saison', null, null, '{}', false, true, 'aktiv', 20, '{}', null,
 '[{"id":"spieler","name":"Spieler-Patronat: Logo neben dem Bild einer Spielerin oder eines Spielers","betrag":500,"preisText":"CHF 500 pro Saison","unbegrenzt":true}]'),
('nachwuchs', 'Nachwuchs und Teamsponsoring', 'Junior*innen, Kinderfussball und Tenüs', 'Teamsponsoring', null, null, 'einmalig', 'Vertrag 2 Jahre', null, null, '{}', true, false, 'aktiv', 30, '{}', null,
 '[{"id":"junioren","name":"Teampatronat Junior*innen (Junioren A–C, FF15/FF19)","betrag":2200,"preisText":"ab CHF 2''200 einmalig","unbegrenzt":true},{"id":"kinderfussball","name":"Teampatronat Kinderfussball (G–D, FF12)","betrag":null,"preisText":"CHF 1''300–1''900 einmalig","unbegrenzt":true},{"id":"tenue","name":"Tenuesponsor Aktive, Frauen oder Senioren","betrag":2600,"preisText":"ab CHF 2''600 einmalig","unbegrenzt":true}]'),
('erste', '1. Mannschaft', 'Trainingslager', 'Teamsponsoring', null, null, 'einmalig', null, null, null, '{H1}', false, false, 'aktiv', 40, '{}', null,
 '[{"id":"trainingslager","name":"Trainingslager","betrag":1000,"preisText":"ab CHF 1''000","unbegrenzt":true}]'),
('matchball', 'Matchball', 'Nennung durch den Speaker an einem Heimspiel der 1. Mannschaft', 'Heimspiele', null, null, 'einmalig', null, null, null, '{}', false, false, 'aktiv', 50, '{}', null,
 '[{"id":"matchball1","name":"Matchball für ein Heimspiel","betrag":150,"preisText":"CHF 150","rhythmus":"einmalig","unbegrenzt":true},{"id":"matchballRunde","name":"Matchball Hin- oder Rückrunde inkl. Cup","betrag":500,"preisText":"CHF 500","rhythmus":"halbjahr","unbegrenzt":true},{"id":"matchballSaison","name":"Matchball ganze Saison","betrag":800,"preisText":"CHF 800","rhythmus":"saison","unbegrenzt":true}]'),
('matchprogramm', 'Matchprogramm', null, 'Heimspiele', null, null, 'saison', null, null, null, '{}', false, false, 'aktiv', 60, '{}', null,
 '[{"id":"programmRunde","name":"Matchprogramm-Sponsor Hin- oder Rückrunde","betrag":700,"preisText":"CHF 700","rhythmus":"halbjahr","unbegrenzt":true},{"id":"programmSaison","name":"Matchprogramm-Sponsor ganze Saison","betrag":1200,"preisText":"CHF 1''200","rhythmus":"saison","unbegrenzt":true}]'),
('turnier', 'Nachwuchsturnier im Juni', null, 'Anlässe', null, null, 'einmalig', null, null, null, '{}', false, false, 'aktiv', 70, '{}', null,
 '[{"id":"turnierSach","name":"Sachpreis, Inserat oder Werbeauftritt","betrag":100,"preisText":"ab CHF 100","unbegrenzt":true},{"id":"turnierName","name":"Namensgebung des Turniers","betrag":3000,"preisText":"ab CHF 3''000","unbegrenzt":true}]'),
('weitere', 'Weitere Möglichkeiten', null, 'Weitere', null, null, 'einmalig', null, null, null, '{}', false, false, 'aktiv', 80, '{}', null,
 '[{"id":"screen","name":"Sponsoring-Screen im FCF-Beizli","betrag":200,"preisText":"ab CHF 200","unbegrenzt":true},{"id":"beratung","name":"Anderes oder persönliche Beratung gewünscht","preisText":"","unbegrenzt":true}]')
on conflict (id) do nothing;
