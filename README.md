# FCF Budget & Löhne – App

Web-App FCF Staff des FC Frauenfeld: Budget und Auszahlungen der Trainer/innen und Funktionär/innen, Mitglieder, Platzplanung, Buchungen, Sponsoring und «Fussball für Alle».

**App öffnen:** https://rggyh95wwz-netizen.github.io/fcf-budget-app/  
**Seite für Eltern («Fussball für Alle»):** https://rggyh95wwz-netizen.github.io/fcf-budget-app/fussball/

Dieses Repo enthält **nur die App, keine Daten**. Die Daten liegen in einer Supabase-Datenbank.
Man meldet sich mit E-Mail und einem Code per Mail an. Was jemand sieht und ändern darf, bestimmt die Rolle (Admin, Geschäftsstelle, Vorstand, Sportchef, Trainer, Funktionär, Shop). Eltern haben keine Rolle und sehen auf ihrer Seite nur die eigene Familie.
Die Regeln setzt die Datenbank durch (Row Level Security), siehe [`supabase/schema.sql`](supabase/schema.sql).

- **Entwickler-Handbuch** (Schemas zu allen Abläufen, Datenmodell, Rezepte, Zugänge): [`docs/technik.html`](https://rggyh95wwz-netizen.github.io/fcf-budget-app/docs/technik.html), in der App als Admin unter Hilfe auch als PDF. Nach Änderungen am SQL: `python3 docs/bauen.py`
- Einrichtung: [`supabase/EINRICHTEN.md`](supabase/EINRICHTEN.md)
- Sicherung: jede Nacht alle Tabellen, verschlüsselt, über das private Repo `fcf-budget`
- Regeln für jede Änderung (Hilfe, Handbuch, Sicherung): [`CLAUDE.md`](CLAUDE.md)

## Entwicklung

`index.html` enthält Gerüst und CSS der App, der Code liegt nach Themen getrennt in `app/` (JavaScript ohne Framework, kein Build). Nach jeder Änderung `python3 docs/bauen.py` ausführen: prüft die Teile und trägt ihre Prüfsummen ein. Änderungen auf `main` werden über GitHub Pages veröffentlicht.
Die Seite für Eltern liegt in `fussball/`, die Bausteine für die Vereins-Webseite in den Dateien `*-widget.js`, die Hilfebilder in `hilfe/` (nur Beispieldaten).
Die früheren Varianten (GitHub-Schlüssel, lokaler Ordner) funktionieren nur, solange in der App kein Supabase-Projekt eingetragen ist.
