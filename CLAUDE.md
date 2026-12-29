# FCF Staff App: Regeln für jede Änderung

Gilt für alle, die am Code arbeiten, ob Mensch oder Claude. Übersicht: `docs/technik.html` (Entwickler-Handbuch).

- Dieses Repo ist öffentlich: keine Personendaten, keine Geheimnisse, keine offenen Schwachstellen beschreiben.
- Änderungen nur per Pull Request. Gemergt wird nur, wenn der Verein es ausdrücklich sagt und die Prüfung auf GitHub grün ist.
- Texte auf Deutsch, Schweizer Schreibweise (ss), kurze Sätze.
- Nach jeder Änderung `python3 docs/bauen.py` und `node docs/stand.js` ausführen.

## Vor jedem Pull Request: Hilfe, Handbuch, Sicherung

Die Prüfung auf GitHub (`docs/stand.js`) findet, was ganz fehlt. Ob ein Text noch stimmt, muss man selber lesen.

**Hilfe** (`app/hilfe.js`)
- Suche im Text nach der geänderten Funktion. Stimmen Schritte, Namen der Knöpfe und Bilder noch, auch in der Fassung für Trainer (`HILFE_TR`)?
- Neue Funktion: Thema in `HILFE` oder `HILFE_TR`, Ablauf in `BLICK`, Zeile in `FUNKTIONEN`. Bilder nur mit erfundenen Daten.
- «FCF Staff auf einen Blick» (`ueberblickHTML()`, zwei Seiten für den Vorstand) und «Funktionen im Bild»: Datum, Saison und Zahlen kommen von selbst, die Texte nicht. Neuer Bereich, neue Rolle, neues fremdes System: dort ergänzen.
- Steht irgendwo «noch nicht aktiv», «im Test» oder «ab Saison …», das nicht mehr stimmt?

**Handbuch** (`docs/bauen.py` für die Kapitel 1 bis 12, sonst direkt in `docs/technik.html`)
- Kapitel 12: eine Zeile pro PR.
- Neue oder geänderte Edge Function, Mailart, Zeitplan, Storage-Bucket, Secret, Rolle oder fremdes System: Text im passenden Kapitel.
- Verschobener Code: Fundstellen im Handbuch nachführen.

**Sicherung** (privates Repo `fcf-budget`)
- Neue Tabelle: Name in `scripts/tabellen.txt` ergänzen. `service_role` muss sie lesen dürfen (`supabase/sicherung.sql`).
- Neue Spalte mit IBAN, AHV-Nummer, Token oder Passwort: in `scripts/vollsicherung.py` ausschliessen (`HEIKEL`, `GEHEIM`).
- Neue Tabelle mit Daten von Kindern oder Eltern: nicht als CSV in Git, nur verschlüsselt.
- Neuer Bucket: entscheiden, ob seine Dateien gesichert werden dürfen.

**Demo** (`demo/demo.js`): neue Tabellen und Funktionen der Datenbank dort nachstellen.

Das Ergebnis steht im Text des PRs in den Zeilen «Hilfe:», «Handbuch:» und «Sicherung:».
