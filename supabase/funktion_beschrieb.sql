-- FCF Staff: Funktionskatalog (Funktionsbeschriebe pro Funktion, Dezember 2026)
-- Einmal im Supabase SQL Editor ausführen. Kann mehrfach laufen, ohne Schaden.
--
-- Ein Beschrieb gilt ab einer Saison ("saisonAb", z. B. '2027-28') und hat eine Version.
-- Änderungen nach einer angenommenen Funktionsvereinbarung gibt es nur als neue Version,
-- damit die Vereinbarung immer auf den Text zeigt, der damals galt.
-- Beschriebe nennen keine Beträge: die Entschädigung steht pro Person in der Funktionsvereinbarung.
-- Lesen: alle angemeldeten Benutzer. Schreiben: Admin und Geschäftsstelle.

create table if not exists funktion_beschrieb (
  "funktionId" text not null references funktionen(id) on update cascade on delete cascade,
  version int not null default 1,
  "saisonAb" text not null,
  zweck text, aufgaben text, erwartungen text, voraussetzungen text, kompetenzen text,
  bestaetigt text, stellvertretung text, umfang text, nachweis text, arbeitsmittel text,
  "geaendertAm" timestamptz default now(),
  "geaendertVon" text default (auth.jwt() ->> 'email'),
  primary key ("funktionId", version)
);
alter table funktion_beschrieb enable row level security;
drop policy if exists lesen on funktion_beschrieb;
create policy lesen on funktion_beschrieb for select to authenticated using ((select ist_benutzer()));
drop policy if exists schreiben on funktion_beschrieb;
create policy schreiben on funktion_beschrieb for all to authenticated
  using ((select app_rolle()) in ('admin', 'geschaeftsstelle'))
  with check ((select app_rolle()) in ('admin', 'geschaeftsstelle'));
grant select, insert, update, delete on funktion_beschrieb to authenticated;
drop trigger if exists protokoll_trg on funktion_beschrieb;
create trigger protokoll_trg after insert or update or delete on funktion_beschrieb for each row execute function protokolliere();

-- Startbestand: Katalog vom 20.12.2026 (gemeinsam formuliert), gültig ab Saison 2027/28.
-- Bestehende Beschriebe werden nicht überschrieben.
insert into funktion_beschrieb ("funktionId", "saisonAb", version, zweck, aufgaben, erwartungen, voraussetzungen, kompetenzen, bestaetigt, stellvertretung, umfang, nachweis, arbeitsmittel)
select v.* from (values
  ('TR', '2027-28', 1, 'Kinder, Jugendliche und Erwachsene in einem Team altersgerecht ausbilden und betreuen.', 'Trainings planen und leiten
Spiele und Turniere coachen
Anwesenheit in der NDS von Jugend+Sport erfassen
Eltern und Spieler informieren
Material des Teams verwalten und Defekte melden
Trainertreffen besuchen (2× pro Halbjahr)
Spielerabgänge mit der Koordination absprechen', 'Vorbild nach Ehrenkodex, pünktlich und vorbereitet. Abwesenheit mindestens 24 Stunden vorher melden und Ersatz mitorganisieren.', 'J+S-Leiteranerkennung oder Kurs innert 12 Monaten. Bei Kinder- und Jugendteams Sonderprivatauszug.', null, 'Sportliche Leitung (Sportchef/in des Teams)', null, 'je nach Team 1 bis 3 Trainings pro Woche plus Spiele', 'Anwesenheit laut NDS pro Halbjahr', null),
  ('HT', '2027-28', 1, 'Ein Team sportlich führen und für den ganzen Trainerstaff des Teams verantwortlich sein.', 'Trainings planen und leiten
Spiele und Turniere coachen
Anwesenheit in der NDS von Jugend+Sport erfassen
Eltern und Spieler informieren
Material des Teams verwalten und Defekte melden
Trainertreffen besuchen (2× pro Halbjahr)
Spielerabgänge mit der Koordination absprechen
Verantwortung für Team und Trainerstaff
Kaderplanung mit der Koordination
Spielerverpflichtungen über Clubcorner mit der Geschäftsstelle
Ansprechperson für Eltern und Verein', 'Vorbild nach Ehrenkodex, pünktlich und vorbereitet. Abwesenheit mindestens 24 Stunden vorher melden und Ersatz mitorganisieren.', 'J+S-Leiteranerkennung oder Kurs innert 12 Monaten. Bei Kinder- und Jugendteams Sonderprivatauszug.', null, 'Sportliche Leitung (Sportchef/in des Teams)', null, 'je nach Team 1 bis 3 Trainings pro Woche plus Spiele', 'Anwesenheit laut NDS pro Halbjahr', null),
  ('HTR', '2027-28', 1, 'Haupttrainer/in oder Trainer/in im Teamalltag unterstützen.', 'Im Training unterstützen und Teile davon leiten
Bei Spielen und Turnieren mithelfen
Haupttrainer/in bei Abwesenheit vertreten', 'Vorbild nach Ehrenkodex, pünktlich und vorbereitet. Abwesenheit mindestens 24 Stunden vorher melden und Ersatz mitorganisieren.', 'Keine Pflicht, J+S-Kurs empfohlen. Bei Kinder- und Jugendteams Sonderprivatauszug.', null, 'Sportliche Leitung (Sportchef/in des Teams)', null, null, 'Anwesenheit laut NDS pro Halbjahr', null),
  ('TRP', '2027-28', 1, 'Trainer und Staff im Aktivbereich, die mit einem festen Betrag entschädigt werden. Auch Trainer von Teams ohne J+S.', 'Wie Haupttrainer/in oder Trainer/in, je nach Rolle im Team (Haupttrainer, Assistent, Torhütertraining)', 'Vorbild nach Ehrenkodex, pünktlich und vorbereitet. Abwesenheit mindestens 24 Stunden vorher melden und Ersatz mitorganisieren.', 'J+S nicht Pflicht. Sonderprivatauszug nur, wenn das Team Junioren hat.', null, 'Sportliche Leitung', null, null, 'Keiner. Bei Rücktritt während der Saison wird die Pauschale anteilig bezahlt.', null),
  ('BET', '2027-28', 1, 'Das Team rund um Training und Spiel organisatorisch entlasten.', 'Team an Trainings und Spielen betreuen
Matchblatt und Aufgebot mit dem Trainer
Getränke, Apotheke und Material am Spieltag', null, null, null, 'Sportliche Leitung', null, null, 'keiner', null),
  ('MASS', '2027-28', 1, 'Die Spieler körperlich betreuen und Verletzungen vorbeugen.', 'Spieler vor und nach Spielen massieren und pflegen
Kleine Verletzungen erstversorgen, Apotheke führen
Mit dem Trainer über die Fitness der Spieler absprechen', null, 'Ausbildung als Masseur/in oder Sportmasseur/in', null, 'Sportliche Leitung', null, null, 'keiner', null),
  ('TH', '2027-28', 1, 'Torhüterinnen und Torhüter mehrerer Teams gezielt ausbilden.', 'Torhütertraining planen und leiten
Einsatz und Entwicklung mit den Teamtrainern absprechen
Anwesenheit in der NDS erfassen', 'Vorbild nach Ehrenkodex, pünktlich und vorbereitet. Abwesenheit mindestens 24 Stunden vorher melden und Ersatz mitorganisieren.', 'Erfahrung als Torhüter/in, J+S innert 12 Monaten, Sonderprivatauszug bei Kinder- und Jugendteams', null, 'Sportliche Leitung', null, null, 'NDS', null),
  ('SPEZ', '2027-28', 1, 'Athletik-, Lauf- oder Spezialtraining für ein oder mehrere Teams.', 'Athletik- oder Lauftraining planen und leiten
Mit den Teamtrainern absprechen
Anwesenheit in der NDS erfassen', 'Vorbild nach Ehrenkodex, pünktlich und vorbereitet. Abwesenheit mindestens 24 Stunden vorher melden und Ersatz mitorganisieren.', 'Fachausbildung im Bereich, Sonderprivatauszug bei Kinder- und Jugendteams', null, 'Sportliche Leitung', null, null, 'NDS', null),
  ('TK', '2027-28', 1, 'Den Kinderfussball über alle Stufen (G, F, E, D, FF11) gesamthaft koordinieren.', 'Trainerteams der Stufen G bis D und FF11 gesamthaft koordinieren
Trainings und Turniere organisieren
Einteilung der Kinder und Trainer machen
Sicherstellen, dass die Trainer das Konzept Kinderfussball umsetzen
Koordination mit den Eltern
Ansprechperson für neue Trainer im Kinderfussball', null, null, null, 'Sportliche Leitung', null, null, 'keiner', null),
  ('KOORD', '2027-28', 1, 'Eine Altersstufe sportlich zusammenhalten (ausserhalb des Kinderfussballs: Juniorinnen/Frauen, Rookies, Senioren).', 'Teams und Trainer der Stufe koordinieren
Kaderplanung und Einteilung mit der Sportlichen Leitung
Neueintritte und Probetrainings begleiten
Aushilfen bei Ausfällen vermitteln
Infos der Sportlichen Leitung an die Trainer weitergeben', null, null, null, 'Sportliche Leitung', null, null, 'keiner', null),
  ('SR', '2027-28', 1, 'Der FCF stellt die vom Verband verlangte Anzahl Schiedsrichter.', 'Die geforderte Anzahl Spiele pro Saison leiten
Weiterbildungen des Verbands besuchen', null, 'Schiedsrichterkurs des Verbands, aktive Lizenz', null, 'Spielbetrieb', null, null, 'Bestätigung der Spiele durch den Verband', null),
  ('SRC', '2027-28', 1, 'Junge Schiedsrichter im Verein fördern.', 'Junge Schiedsrichter begleiten und beraten
Ansprechperson für das Schiedsrichterwesen im Verein', null, null, null, 'Spielbetrieb', null, null, 'keiner', null),
  ('MINI', '2027-28', 1, 'Spiele der D-Junioren und FF12/FF15 leiten.', 'Zugeteilte Spiele pünktlich und regelkonform leiten
Verhinderung früh der Leitung Mini-Schiri melden', null, 'Mini-Schiri-Kurs. Bei Minderjährigen unterschreiben die Eltern die Vereinbarung mit.', null, 'Leitung Mini-Schiri', null, null, 'Einsatzliste der Leitung Mini-Schiri', null),
  ('MINIL', '2027-28', 1, 'Genügend ausgebildete Mini-Schiris für alle Spiele bereitstellen.', 'Mini-Schiris suchen und zum Kurs anmelden
Aufgebote erstellen
Einsätze in FCF Staff erfassen
Ansprechperson für Trainer und Mini-Schiris', null, null, null, 'Sportliche Leitung', null, null, 'keiner', null),
  ('SPIKO', '2027-28', 1, 'Alle Spiele des FCF sind korrekt angesetzt und die Plätze belegt.', 'Meisterschaftsspiele mit Verband, Platzwart und Clubcorner ansetzen
Freundschaftsspiele und Turniere ansetzen
Verschiebungen und Absagen von Heimspielen
Platzplanung in FCF Staff aktuell halten
Heimspielplan veröffentlichen', null, null, null, 'Leitung Spielbetrieb', null, null, 'keiner', null),
  ('MAT', '2027-28', 1, 'Teams haben jederzeit das nötige Trainings- und Spielmaterial.', 'Material verwalten, ausgeben und zurücknehmen
Bestand und Buchungen in FCF Staff führen
Defekte melden und Ersatz bestellen
Ausrüstung mit dem Ausrüster koordinieren', null, null, null, 'Ressort Material', null, null, 'keiner', null),
  ('MED', '2027-28', 1, 'Der FCF ist in Medien, Webseite und Social Media sichtbar.', 'Spiele fotografieren
Matchberichte und Matchprogramm schreiben
Kontakt zur Presse
Social Media betreuen', 'Bildrechte und Datenschutz beachten, besonders bei Kindern.', null, null, 'Ressort Medien', null, null, 'keiner', null),
  ('EVT', '2027-28', 1, 'Anlässe des FCF gelingen und bringen Ertrag.', 'Teilbereich eines Anlasses organisieren (Infrastruktur, Verpflegung, Ablauf, Helfer, Finanzen)
Helfer einteilen
Abrechnung des Teilbereichs', null, null, null, 'Leitung Events', null, null, 'keiner', null),
  ('VS', '2027-28', 1, 'Den Verein strategisch und operativ führen, je mit einem eigenen Ressort.', 'Vorstandssitzungen und Mitgliederversammlung
Ressort führen und Entschädigungen im Ressort bestätigen
Budget des Ressorts erstellen und einhalten
Jahresbericht des Ressorts
Nachfolge suchen und Übergabe sicherstellen
Zusatz Präsidium: Vorstand und Versammlung leiten, Verein gegen aussen vertreten, Geschäftsstelle führen, Reglemente bis Ende April prüfen
Zusatz Sportliche Leitung: Teams und Trainer bis Ende Juni festlegen, Kaderplanung, Trainerausbildung J+S, Koordination führen, Kontakt TFV/OFV
Zusatz Spielbetrieb: Spielplan, Schiedsrichterwesen, Ausrüstung, Balljungs, Spielabsagen
Zusatz Events: Anlässe planen und durchführen, OK-Chefs führen, Abrechnung pro Anlass
Zusatz Sponsoring: Sponsoren gewinnen und betreuen, Verträge und Rechnungen in FCF Staff
Zusatz Finanzen: Budget und Jahresrechnung, laufende Kontrolle, Revision, Zahlungsfreigabe
Zusatz Aktuariat: Protokolle, Korrespondenz, Archiv
Zusatz Vereinsentwicklung: SFV Quality Club, Arbeitsgruppe leiten, Vereinskonzept', null, null, 'Kollektivunterschrift zu zweien. Funktionsvereinbarungen zeichnet ein Vorstandsmitglied allein.', 'Mitgliederversammlung', null, null, 'keiner', null),
  ('WAEP', '2027-28', 1, 'Sicherstellen, dass das Material des Teams in Ordnung ist. Keine eigene Vereinbarung, ein Satz in der Vereinbarung des Trainers.', 'Trikots nach jedem Spiel waschen und vollständig zurückgeben', null, null, null, null, null, null, 'keiner', null)
) as v("funktionId", "saisonAb", version, zweck, aufgaben, erwartungen, voraussetzungen, kompetenzen, bestaetigt, stellvertretung, umfang, nachweis, arbeitsmittel)
where exists (select 1 from funktionen f where f.id = v."funktionId")
on conflict ("funktionId", version) do nothing;

