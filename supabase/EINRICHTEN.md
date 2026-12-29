# Supabase einrichten (einmalig, ca. 30 Minuten)

Danach melden sich alle mit E-Mail und Code an. Was jemand sieht und ändern darf, bestimmt die Rolle:

| Rolle | Sieht | Darf ändern |
|---|---|---|
| **Admin** | alles | alles, inkl. Auszahlung, Einstellungen, Benutzer |
| **Geschäftsstelle** | wie Admin, kürzeres Menü | wie Admin |
| **Sportchef** | alles ausser Adresse/IBAN/AHV-Nr. | Budgets, Zuordnungen, Erfassung, Stammdaten, Saisons |
| **Vorstand** | wie Sportchef, ohne Spielerbewertung | wie Sportchef, gibt zusätzlich Entschädigungen frei |
| **Trainer** | eigene Teams (Teambudget, wer im Team ist), eigene Ansätze, eigene Belege | eigene Einheiten/Einsätze (bis zur Auszahlung), eigene Adresse/IBAN |
| **Shop** | eigene Verkäufe, Gutschein per Code, keine Kinder | Gutscheine einlösen, Karten und Startcodes verkaufen |
| Eltern (ohne Rolle) | auf der Seite `fussball/` nur die eigene Familie | Anmeldungen und Angaben der eigenen Familie |

Die Regeln setzt die Datenbank durch, nicht nur die App.

## 1. Projekt anlegen
1. https://supabase.com → **Start your project** (Anmeldung mit GitHub geht).
2. **New project**: Name `fcf-budget`, Region **Zurich** (falls angeboten, sonst Frankfurt), Datenbank-Passwort generieren und sicher ablegen. Plan **Free**.

## 2. Datenbank und Daten
1. Links **SQL Editor** → **New query**.
2. Den ganzen Inhalt von [`schema.sql`](https://raw.githubusercontent.com/rggyh95wwz-netizen/fcf-budget-app/main/supabase/schema.sql) einfügen → **Run**.
3. Neue Query: den ganzen Inhalt von `supabase/import.sql` aus dem **privaten** Repo fcf-budget einfügen (auf GitHub öffnen → Button "Raw" bzw. "Copy raw file") → **Run**.
   Das übernimmt alle Personen, Teams, Saisons und Budgets. Alle 74 Personen mit E-Mail werden als **Trainer** eingetragen, Joel Ruh als **Admin** (mit seiner E-Mail aus den Personendaten).

## 3. Anmeldung per Code
1. **Authentication → Sign In / Providers → Email**: aktiv lassen.
2. **Authentication → Emails → Templates**: in den Vorlagen **Magic Link** und **Confirm signup** den Text ersetzen, z. B.:
   Betreff: `Dein Anmeldecode für FCF Staff: {{ .Token }}`
   ```
   <div style="font-family:Arial,sans-serif;font-size:15px;color:#111;max-width:520px">
     <h2 style="color:#c8102e;margin:0 0 12px">FCF Staff</h2>
     <p>Hallo</p>
     <p>Hier ist dein Code für die Anmeldung in der App FCF Staff vom FC Frauenfeld:</p>
     <p style="font-size:30px;font-weight:bold;letter-spacing:4px;margin:16px 0">{{ .Token }}</p>
     <p>Gib den Code in der App ein. Er ist eine Stunde gültig.</p>
     <p style="color:#666;font-size:13px">Du hast keinen Code angefordert? Dann kannst du diese Mail einfach ignorieren.</p>
     <p>Sportliche Grüsse<br>FC Frauenfeld</p>
   </div>
   ```
   Wichtig ist `{{ .Token }}`, sonst kommt ein Link statt eines Codes.
3. **Mailversand**: Der eingebaute Versand reicht zum Testen, schafft aber nur wenige Mails pro Stunde.
   Für alle Trainer unter **Authentication → Emails → SMTP Settings** einen eigenen Versand eintragen, z. B. ein Gmail- oder Vereins-Mailkonto
   (Gmail: Host `smtp.gmail.com`, Port `465`, Benutzer = Gmail-Adresse, Passwort = ein "App-Passwort" aus dem Google-Konto).

4. **Fussball für Alle**: Eltern bekommen den Code aus den gleichen Vorlagen. Darum dort neutral schreiben, zum Beispiel Betreff `Dein Code vom FC Frauenfeld: {{ .Token }}` und im Text «Hier ist dein Code für die Anmeldung beim FC Frauenfeld» statt «in der App FCF Staff».
   Unter **Authentication → Rate Limits** die Anzahl Mails pro Stunde prüfen und vor dem Start genügend hoch setzen.

## 4. App verbinden
**Project Settings → API Keys** (bzw. "Data API"): **Project URL** und den **anon / publishable key** kopieren.
Diese beiden Werte sind öffentlich (kein Geheimnis) und kommen fest in die App. Bis dahin: in der App "Erweitert" aufklappen und einfügen.

Nicht weitergeben: den **service_role / secret key**. Der gehört nur in Schritt 5.

## 5. Nächtliche Sicherung ins Git-Repo
0. SQL Editor: `sicherung.sql` ausführen, immer als letzte SQL-Datei.
1. Supabase: **Project Settings → API Keys**, Tab «Publishable and secret API keys» → neuen Secret Key mit dem Namen `sicherung` anlegen und kopieren. Der alte `service_role` key wird 2027 abgeschaltet.
2. GitHub, Repo **fcf-budget** → **Settings → Secrets and variables → Actions → New repository secret**:
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_SERVICE_KEY` = der neue Secret Key
   - `SICHERUNG_PASSWORT` = langes Passwort (mindestens 20 Zeichen), zusätzlich im Passwortmanager ablegen
3. **Actions → Nächtliche Sicherung aus Supabase → Run workflow** zum Testen.
   Danach läuft sie jede Nacht und schreibt die Kerndaten als CSV nach `daten/` und legt alle Tabellen verschlüsselt ab, sonntags mit allen Dateien. Wiederherstellen: README in fcf-budget. Das hält auch das Gratis-Projekt aktiv.

## 6. Rollen vergeben
In der App als Admin: **Einstellungen & Daten → Benutzer & Rollen**. Sportchefs auf "Sportchef" stellen, weitere Zugänge mit "+ Zugang".
Trainer sehen automatisch die Teams, in denen sie eine Zuordnung haben.

## 7. Weitere Module
Jedes neuere Modul hat eine eigene SQL-Datei in `supabase/`. Alle lassen sich mehrmals ausführen. Zuerst die Grunddatei, dann die Ergänzungen, zum Beispiel `sponsoren.sql` vor `sponsoren_start.sql`, `mitglieder.sql` vor `mitglieder_systeme.sql`, `mitglieder_trainer.sql` und `abgleich.sql`, `fussball.sql` und `bewertungen.sql` vor `teamwarteliste.sql`, `fussball.sql` vor `transfer_anfragen.sql`.

Edge Functions liegen in `supabase/functions/`. **verify_jwt** bleibt an bei `mail` und `sportmember`, aus bei `abgleich`, `anmeldung`, `heimspiele`, `kalender`, `bus`, `eltern`, `fussball` und `zahlung`.

Secrets unter **Edge Functions → Secrets**, nur dort eintragen, nie im Code oder im Chat:

| Name | Wofür |
|---|---|
| `SMTP_USER`, `SMTP_PASS` | Mails aus der App |
| `SM_USER`, `SM_PASS` | Abgleich mit Sportmember |
| `STRIPE_KEY_TEST`, `STRIPE_WEBHOOK_TEST` | Online-Kauf im Test |
| `STRIPE_KEY`, `STRIPE_WEBHOOK` | Online-Kauf mit echtem Geld |

**Online-Kauf (Stripe):** Der Webhook zeigt auf `<Project URL>/functions/v1/zahlung` und braucht `checkout.session.completed`, `checkout.session.async_payment_succeeded` und `charge.refunded`. Danach in der App unter **Angebote → Einstellungen** zuerst «Test» wählen. «An» geht erst mit Impressum und Verkaufsbedingungen.

Ab jetzt ist Supabase die einzige Quelle. Die CSV-Dateien im Repo sind nur noch die Sicherung und werden nicht mehr direkt bearbeitet.
