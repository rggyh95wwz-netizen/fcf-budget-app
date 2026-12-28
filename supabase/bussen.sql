-- Verbandsbussen bezahlt immer der Verein. Hier steht, wie viel davon er weiterverrechnet und an wen (Teamspesen, Karte «Verbandsbussen»).
-- Jede Änderung an ausgaben steht über den bestehenden Trigger im Protokoll. Kann mehrmals ausgeführt werden.
alter table ausgaben add column if not exists weiter numeric;      -- weiterverrechneter Betrag, leer = der Verein trägt alles
alter table ausgaben add column if not exists "weiterAn" text;     -- an wen, zum Beispiel Mannschaftskasse
notify pgrst, 'reload schema';
