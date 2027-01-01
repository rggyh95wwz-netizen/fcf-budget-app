#!/usr/bin/env python3
"""Baut die Kapitel «So ist es umgesetzt» und den Anhang im Entwickler-Handbuch (docs/technik.html).

Aufruf im Repo:  python3 docs/bauen.py
Ersetzt nur den Teil zwischen <!--HANDBUCH--> und <!--/HANDBUCH--> sowie zwischen <!--ANHANG--> und <!--/ANHANG-->.
Alles andere in technik.html wird direkt dort geändert. Jede section.tdoc beginnt im PDF auf einer neuen Seite.
Der Anhang entsteht aus supabase/*.sql: nach jeder Änderung am SQL neu bauen.
Das Repo ist öffentlich: keine Geheimnisse, keine Personendaten, keine offenen Schwachstellen beschreiben."""
import glob, html, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZIEL = os.path.join(ROOT, 'docs', 'technik.html')
ROT, GRAU, BLAU, GRUEN, GELB = ('#fdf1f2', '#c8102e'), ('#f3f4f6', '#999'), ('#eff4ff', '#1d4ed8'), ('#effaf3', '#15803d'), ('#fff8e6', '#b45309')
e = html.escape

# ---------- Teile des Codes (app/), in der Reihenfolge von index.html ----------
TEILE = {
    'grundlagen': 'Version, Formatierung, Index, Berechnung',
    'datenbank': 'Laden und Speichern, Supabase, Anmeldung, zweiter Faktor',
    'github': 'Frühere Varianten: lokaler Ordner, GitHub-Schlüssel',
    'oberflaeche': 'Tabellen, Eingabefelder, Symbole',
    'menue': 'Menü je Rolle, Links, Ansicht und Team wechseln',
    'teamseite': 'Team-Seite der Leitung',
    'budget': 'Budget-Matrix, Freigabe, Budget-Protokoll',
    'teamspesen': 'Teamspesen, Status, Entschädigung als Schritte, Spesenblatt',
    'material': 'Materiallager, Quittung, Gutschein-Ausstattung, Mailversand',
    'meldungen': 'Defekte, Training abmelden, Empfänger der Mails',
    'patronate': 'Spieler-Patronate',
    'plaetze': 'Platzplan, Tagesplan, Garderoben, Hallen',
    'kontakte': 'Kontakte für die Webseite',
    'sponsoring': 'Sponsoren, Verträge, Pakete, Kinder-Patronate',
    'hinweise': 'Rückmeldung, rote Balken, Stand der Importe',
    'gutscheine': 'Ausstattung, Schuhgeld, Konsumation, Einlösen im Shop',
    'angebote': 'Angebote mit Startcode',
    'nummern': 'Feste Nummern der Mädchenteams FF09, FF11 und FF14',
    'fussball': 'Fussball für Alle (FCF Flex und FCF Play)',
    'hilfe': 'Texte und Bilder der Hilfe, Ablauf, PDF',
    'trainer': 'Mein Bereich, Profil',
    'buchungen': 'Testspiele und Vereinsbus mit Logbuch',
    'spiele': 'Start (Trainer und Leitung), Spiele, Spieler, Budget Personen',
    'training': 'Wer kommt ins Training: Anmeldungen aus Sportmember',
    'entschaedigung': 'Vergleich, Halbjahresabschluss, «Zu tun»',
    'zahlungen': 'Zahlungslauf, Nachtrag früherer Auszahlungen',
    'belege': 'Belege als ZIP, Lohnausweis, pain.001, bexio-Journal',
    'auswertungen': 'Auswertungen und Vergleich',
    'neuanmeldung': 'Formular und Prüfung der Neuanmeldungen, Dialoge',
    'bewertung': 'Spielerbewertung G bis D, Warteliste',
    'clubcorner': 'Import und Abgleich der Personen',
    'teamzuordnung': 'Teams in allen Systemen, WhatsApp-Versand, Funktionskatalog',
    'vereinbarungen': 'Funktionsvereinbarungen',
    'nds': 'NDS-Import, Anwesenheit',
    'pdf': 'Beleg, PDF, Exporte',
    'mitglieder': 'Mitglieder, Fotos, Sportmember, Aufstellung im Rahmen',
    'beitraege': 'Mitgliederbeiträge: Beträge, Liste und Datei für Club Corner',
    'namen': 'Namen lernen',
    'start': 'Seite «Mitglieder», Klicks (`acts`), `render()`, Start der App. Immer der letzte Teil',
}

# ---------- Zeichnen ----------
def umbruch(text, breite, gr):
    zeilen, z = [], ''
    for w in text.split(' '):
        if z and len(z + ' ' + w) * gr * .54 > breite: zeilen.append(z); z = w
        else: z = (z + ' ' + w).strip()
    return zeilen + [z] if z else zeilen

def text(x, y, zeilen, gr=9, fett=False, farbe='#111', anker='middle', mono=False):
    return ''.join(f'<text x="{x:g}" y="{y + i * gr * 1.28:.1f}" text-anchor="{anker}" font-size="{gr}"{" font-weight=\"700\"" if fett else ""}{" font-family=\"Menlo,Consolas,monospace\"" if mono else ""} fill="{farbe}">{e(z)}</text>' for i, z in enumerate(zeilen))

def kasten(x, y, b, h, titel, sub='', farbe=GRAU):
    t, s = umbruch(titel, b - 10, 10.5), [z for teil in sub.split('\n') for z in umbruch(teil, b - 10, 8.6)] if sub else []
    hoehe = len(t) * 13.4 + len(s) * 11; oben = y + (h - hoehe) / 2 + 10
    return (f'<rect x="{x}" y="{y}" width="{b}" height="{h}" rx="7" fill="{farbe[0]}" stroke="{farbe[1]}" stroke-width="1.2"/>'
            + text(x + b / 2, oben, t, 10.5, True) + text(x + b / 2, oben + len(t) * 13.4 - 1, s, 8.6, farbe='#444'))

def pfeil(punkte, label='', dx=0, dy=-4, strich=False, anker='middle'):
    d = 'M' + ' L'.join(f'{x:g},{y:g}' for x, y in punkte); m = len(punkte) // 2; (x1, y1), (x2, y2) = punkte[m - 1], punkte[m]
    l = text((x1 + x2) / 2 + dx, (y1 + y2) / 2 + dy, label.split('\n'), 8.4, farbe='#333', anker=anker) if label else ''
    return f'<path d="{d}" fill="none" stroke="#555" stroke-width="1.2"{" stroke-dasharray=\"4 3\"" if strich else ""} marker-end="url(#hp)"/>' + l

def svg(h, inhalt, titel):
    return (f'<div class="bild pdfstelle"><svg viewBox="0 0 700 {h}" width="100%" role="img" aria-label="{e(titel)}" xmlns="http://www.w3.org/2000/svg" font-family="Inter,system-ui,sans-serif">'
            f'<defs><marker id="hp" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#555"/></marker></defs>{inhalt}</svg></div>')

def ablauf(titel, wer, schritte):
    """Sequenz: wer = [(Name, Unterzeile, Farbe)], schritte = [(von, nach, Text)]. von == nach: Arbeit an Ort. Text mit ~ am Anfang: Antwort (gestrichelt)."""
    n = len(wer); b = min(140, 690 / n - 10); xs = [5 + (690 / n) * (i + .5) for i in range(n)]; kopf = 40; y = kopf + 20; o = ''
    zeilen = []
    for a, z, t in schritte:
        strich = t.startswith('~'); t = t.lstrip('~')
        platz = abs(xs[a] - xs[z]) - 14 if a != z else (690 / n) * 1.0 - 18
        tz = umbruch(t, platz, 8.6); zeilen.append((a, z, tz, strich))
    for a, z, tz, strich in zeilen:
        if a == z:
            hh = len(tz) * 11 + 9; w = 690 / n - 12
            o += f'<rect x="{xs[a] - w / 2:.1f}" y="{y - 7}" width="{w:.1f}" height="{hh}" rx="4" fill="#fff" stroke="#bbb"/>' + text(xs[a], y + 5, tz, 8.6, farbe='#333'); y += hh + 10
        else:
            y += (len(tz) - 1) * 11 + 5; r = 1 if z > a else -1
            o += text((xs[a] + xs[z]) / 2, y - (len(tz) - 1) * 11 - 4, tz, 8.6, farbe='#222') + pfeil([(xs[a] + 2 * r, y), (xs[z] - 2 * r, y)], strich=strich); y += 17
    linien = ''.join(f'<line x1="{x:.1f}" y1="{kopf}" x2="{x:.1f}" y2="{y}" stroke="#ccc" stroke-dasharray="3 3"/>' for x in xs)
    koepfe = ''.join(kasten(x - b / 2, 2, b, kopf - 2, w[0], w[1], w[2]) for x, w in zip(xs, wer))
    return svg(round(y + 4), linien + koepfe + o, titel)

def zustaende(titel, liste, farben=None, h=50):
    """Statuskette: [(Status, wer/was)] mit Pfeilen dazwischen."""
    n = len(liste); b = (700 - 2 - (n - 1) * 34) / n; o = ''
    for i, (t, s) in enumerate(liste):
        x = 1 + i * (b + 34); o += kasten(x, 4, b, h, t, s, (farben or [GRAU] * n)[i])
        if i < n - 1: o += pfeil([(x + b + 3, 4 + h / 2), (x + b + 31, 4 + h / 2)])
    return svg(h + 8, o, titel)

# ---------- Text ----------
def fmt(t):
    """`Code` und **fett**. Kurzer Code bricht nicht um: html2canvas zeichnet umgebrochenen Code im PDF falsch."""
    code = lambda x: f'<code{" style=\"white-space:nowrap\"" if len(x) < 48 else ""}>{e(x)}</code>'
    s = ''.join(code(x) if i % 2 else re.sub(r'<(?!/?(?:b|a|br)\b)', '&lt;', x) for i, x in enumerate(re.split(r'`([^`]+)`', t)))
    return re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
p = lambda t: f'<p class="pdfstelle" style="margin:4px 0 6px">{fmt(t)}</p>'
ul = lambda *l: '<ul>' + ''.join(f'<li class="pdfstelle">{fmt(x)}</li>' for x in l) + '</ul>'
ol = lambda *l: '<ol style="margin:0;padding-left:20px">' + ''.join(f'<li class="pdfstelle">{fmt(x)}</li>' for x in l) + '</ol>'
h2 = lambda t: f'<h2>{e(t)}</h2>'
h3 = lambda t: f'<h3>{e(t)}</h3>'
def tab(kopf, zeilen, breiten):
    return ('<table><colgroup>' + ''.join(f'<col style="width:{b}mm">' if b else '<col>' for b in breiten) + '</colgroup><thead><tr>' + ''.join(f'<th>{e(k)}</th>' for k in kopf) + '</tr></thead><tbody>'
            + ''.join('<tr>' + ''.join(f'<td>{fmt(z)}</td>' for z in r) + '</tr>' for r in zeilen) + '</tbody></table>')
KAPITEL = []
def kapitel(nr, titel, *teile, kurz=''):
    if nr: KAPITEL.append((nr, titel, kurz))
    return ('<section class="tdoc"' + (f' id="k{nr}"' if nr else '') + '><div class="tk"><img src="logo.png" alt=""><div><b>FC Frauenfeld · FCF Staff</b><br><span>Entwickler-Handbuch</span></div><div class="r">Stand Dezember 2026</div></div>'
            + f'<h1 style="font-size:15pt">{(str(nr) + ". ") if nr else ""}{e(titel)}</h1>' + ''.join(teile) + '</section>')

# ---------- SQL lesen ----------
def sql_lesen():
    tab_, fn = {}, {}
    dateien = sorted(glob.glob(os.path.join(ROOT, 'supabase', '*.sql')), key=lambda f: (not f.endswith('/schema.sql'), f))
    for f in dateien:
        s = re.sub(r"'(?:[^']|'')*'", "''", re.sub(r'--[^\n]*', '', open(f, encoding='utf-8').read())); b = os.path.basename(f)   # Texte leeren, sonst stören Kommas darin
        for m in re.finditer(r'create table if not exists (?:public\.)?"?(\w+)"?\s*\(', s):
            i, t = m.end(), 1
            while t: t += {'(': 1, ')': -1}.get(s[i], 0); i += 1
            teile, d, c = [], 0, ''
            for z in s[m.end():i - 1]:
                d += {'(': 1, ')': -1}.get(z, 0)
                if z == ',' and not d: teile.append(c); c = ''
                else: c += z
            sp = [x.split()[0].strip('"') for x in teile + [c] if x.strip()]
            tab_.setdefault(m[1], (b, []))[1].extend(x for x in sp if x not in ('primary', 'unique', 'check', 'constraint', 'foreign', 'exclude') and x not in tab_[m[1]][1])
        for m in re.finditer(r'alter table (?:if exists )?(?:public\.)?(\w+)\s+(add column if not exists [^;]+)', s):
            for c in re.findall(r'add column if not exists "?(\w+)"?', m[2]):
                if m[1] in tab_ and c not in tab_[m[1]][1]: tab_[m[1]][1].append(c)
        for x in re.findall(r'create or replace function (?:public\.)?(\w+)\s*\(', s):
            if x not in fn.setdefault(b, []): fn[b].append(x)
    return tab_, fn
TAB, FN = sql_lesen()

BR, AP, DB, EF, EX = ('Browser', 'index.html', GRAU), ('App', 'index.html', GRAU), ('Postgres', 'RLS und Funktionen', BLAU), ('Edge Function', 'Deno', GRUEN), ('Extern', '', GELB)

def kapitel_liste():
    l = []
    l.append(kapitel(1, 'Wie die App im Browser arbeitet',
        p('`index.html` enthält CSS, HTML-Gerüst und die Liste der Teile. Der Code liegt in `app/`, nach Themen getrennt (Anhang C). Die Teile werden als normale Scripts in fester Reihenfolge geladen: Beim Laden darf ein Teil nur brauchen, was vor ihm steht. Es gibt keinen Build, keine Module und kein Framework. Alle Funktionen liegen im selben Scope, darum findest du alles mit der Suche nach dem Namen. Nach jeder Änderung in `app/` läuft `python3 docs/bauen.py`: es prüft Reihenfolge und doppelte Namen (`docs/pruefen.js`, braucht Node) und trägt die Prüfsumme in `index.html` ein, sonst zeigen Browser kurz den alten Stand. Ein neuer Teil braucht eine Zeile in `index.html` und eine in `TEILE` in `docs/bauen.py`.'),
        h2('Vom Öffnen bis zur ersten Seite'),
        ablauf('Laden der App', [BR, ('Auth', 'Supabase', BLAU), DB], [
            (0, 0, 'URL lesen: ?v, tab, saison, hilfe, anmeldung'), (0, 1, 'Token erneuern (nur ein Tab, navigator.locks)'), (0, 2, 'rpc app_info: Rolle, Person, Version'),
            (0, 2, 'sbAll(): alle Tabellen in Blöcken zu 1000 Zeilen'), (2, 0, '~nur Zeilen, die RLS erlaubt'), (0, 0, 'CSV in src.cache, readAll() baut D, migrate(), reindex(), render()')]),
        h2('Vom Klick zur neuen Ansicht'),
        svg(74, kasten(2, 12, 120, 50, 'Klick', '<button data-act="x" data-id="7">'.replace('<', '‹').replace('>', '›')) + pfeil([(125, 37), (151, 37)]) + kasten(154, 12, 122, 50, 'Aktionstabelle', 'acts und *_ACTS', ROT) + pfeil([(279, 37), (305, 37)])
            + kasten(308, 12, 118, 50, 'Daten ändern', 'D.… oder rpc') + pfeil([(429, 37), (455, 37)]) + kasten(458, 12, 104, 50, 'render()', 'ruft V[ui.view]()', ROT) + pfeil([(565, 37), (591, 37)]) + kasten(594, 12, 104, 50, '#main', 'HTML wird ersetzt'), 'Vom Klick zur Ansicht'),
        tab(['Baustein', 'Aufgabe'], [
            ['`D`', 'Alle geladenen Daten. Stammdaten direkt (`D.personen`, `D.teams`), pro Saison unter `D.saisons[i]` (zuordnungen, erfassung, belege, teamBudget).'],
            ['`idx`, `S()`', 'Nachschlagen nach ID (`idx.p`, `idx.t`, `idx.f`), aufgebaut von `reindex()`. `S()` gibt die gewählte Saison.'],
            ['`ui`', 'Zustand der Oberfläche: Ansicht, Saison, Halbjahr, Filter, offene Karten. Ein Teil steht in localStorage.'],
            ['`src`', 'Verbindung und Rolle: `src.rolle`, `src.personId`, `src.vorschau`, `src.mfaSperre`, dazu Merker, welche neuen Spalten es live schon gibt.'],
            ['`V.<name>()`', 'Eine Ansicht. Gibt nur HTML als Text zurück und ändert nichts. Nachgeladenes füllt eine eigene Funktion danach ein, zum Beispiel `anmLaden()`.'],
            ['`navListe()`, `trNav()`', 'Menü für Leitung und Trainer. `TRAINER_VIEWS` und `TRAINER_EDIT` legen fest, was Trainer öffnen und ändern dürfen, `APP_TABS` die Leiste am Handy.'],
            ['`dialog()`, `frage()`, `toast()`', 'Fenster, Ja/Nein-Frage und kurze Meldung. Text von Personen immer mit `esc()` einsetzen.'],
            ['Module mit Präfix', 'bu (Buchungen), bl (Bus), pp und hp (Plätze, Hallen), ff und tw (Fussball für Alle, Team-Warteliste), so (Sponsoring), anm (Anmeldungen), gs und lg (Gutscheine), mg und sm (Mitglieder, Sportmember). Sie laden selber und umgehen `D`.'],
        ], [42, 0]), kurz='Start, Zustand, Ansichten, Klicks'))

    l.append(kapitel(2, 'Laden und Speichern im Detail',
        p('Die Stammdaten und Löhne laufen über einen Abgleich: Die App ändert `D` im Speicher, vergleicht mit dem letzten Stand und schickt nur die Unterschiede. Der Umweg über CSV ist gewachsen (früher lagen die Daten als Dateien vor) und dient heute als **Vergleichsformat**.'),
        svg(150, kasten(2, 8, 104, 48, 'D ändern', 'im Speicher') + pfeil([(108, 32), (132, 32)]) + kasten(134, 8, 112, 48, 'persist()', 'wartet 800 ms', ROT) + pfeil([(248, 32), (272, 32)]) + kasten(274, 8, 122, 48, 'serialize()', 'SCHEMA, toCSV') + pfeil([(398, 32), (422, 32)])
            + kasten(424, 8, 126, 48, 'sbSave()', 'Vergleich pro Zeile und Schlüssel', ROT) + pfeil([(552, 32), (576, 32)]) + kasten(578, 8, 120, 48, 'REST', 'Upsert, Delete', BLAU)
            + pfeil([(638, 58), (638, 92)], 'Trigger', 22, 3) + kasten(578, 94, 120, 48, 'protokolliere()', 'protokoll, meta.version + 1', BLAU) + pfeil([(576, 118), (400, 118)], 'data_version alle 60 s und bei Fokus') + kasten(246, 94, 152, 48, 'sbCheckRemote()', 'andere Geräte laden neu', ROT), 'Speichern'),
        ul('`SCHEMA` nennt pro Datei die Spalten, `SB_TABLES` ordnet Datei, Tabelle und Schlüssel zu. Personen gehen in zwei Tabellen: `personen` und `personen_privat` (IBAN, AHV-Nummer, Adresse).',
           'Der Upsert schickt nur geänderte Zeilen (`Prefer: resolution=merge-duplicates`). Zwei Personen können darum gleichzeitig an verschiedenen Zeilen arbeiten. Bei derselben Zeile gilt die letzte Speicherung.',
           'Lehnt die Datenbank ab, zeigt die App den Fehler und lädt neu. Im Browser bleibt nie etwas stehen, was nicht gespeichert ist.',
           'Neuere Module speichern nicht über `D`, sondern rufen sofort eine Funktion auf: `sbRpc(\'bu_anfragen\', {…})`. Für neue Module ist das der richtige Weg.'),
        h2('Wann D, wann eine Funktion?'),
        tab(['', 'Über D und persist()', 'Über sbRpc() oder sb()'], [
            ['Gut für', 'Tabellen, die alle sehen und die Leitung pflegt: Personen, Teams, Zuordnungen, Budget', 'Alles mit Regeln, mehreren Beteiligten oder grossen Listen: Buchungen, Spiele, Eltern'],
            ['Rechte', 'RLS-Policy pro Tabelle', 'Prüfung in der Funktion (`security definer`), Tabelle ist gesperrt'],
            ['Gleichzeitig', 'letzte Speicherung gilt', 'Funktion prüft den Stand und meldet einen Konflikt'],
            ['Laden', 'beim Start', 'erst beim Öffnen der Ansicht']], [22, 0, 0]),
        h2('Warum ist meine Spalte leer?'),
        p('Beim Laden prüft die App, ob neue Spalten live schon da sind (Merker wie `src.bnOk`). Fehlt eine, lässt sie die Spalte beim Speichern weg, statt einen Fehler zu machen. So darf der Code vor dem SQL live gehen. Leere Zahlenfelder werden zu 0, ausser sie stehen in `fromCSV()` in der Ausnahmeliste.'), kurz='Abgleich, Versionen, zwei Wege'))

    l.append(kapitel(3, 'Login, Rechte und zweiter Faktor',
        ablauf('Login', [('Person', '', GRAU), AP, ('Auth', 'Supabase', BLAU), DB], [
            (0, 1, 'E-Mail eingeben'), (1, 2, 'POST /auth/v1/otp'), (2, 0, '~Mail mit 6-stelligem Code'), (0, 1, 'Code eingeben'), (1, 2, 'POST /auth/v1/verify'), (2, 1, '~JWT und Refresh-Token'),
            (1, 3, 'jede Abfrage mit dem JWT'), (3, 3, 'app_email(), app_rolle(), app_teams()'), (3, 1, '~nur erlaubte Zeilen')]),
        ul('**Wer bin ich?** `app_email()` liest die Adresse aus dem JWT, `app_rolle()` die Rolle aus `benutzer`, `app_person()` und `app_teams()` die eigenen Zuordnungen der laufenden Saison. Darauf bauen `ist_admin()`, `ist_leitung()`, `ist_vorstand()`, `ist_material()`, `ist_spiko()` und weitere auf.',
           '**Policies** rufen diese Funktionen als `(select ist_leitung())` auf. Ohne das `select` rechnet Postgres sie für jede Zeile neu, und grosse Tabellen werden langsam.',
           '**Ansehen als** (Admin): `ansicht_setzen()` schreibt `ansicht_als`, höchstens zwei Stunden. `app_email()` gibt dann die andere Adresse zurück. In der Vorschau ist Schreiben gesperrt.',
           '**Ansicht wechseln** (Trainer, Sportchef, Admin) ist nur Anzeige im Browser. Die Rechte bleiben die der echten Rolle.'),
        h2('Zweiter Faktor nur für heikle Daten'),
        svg(66, kasten(2, 8, 150, 50, 'Sitzung aal1', 'normaler Login') + pfeil([(155, 33), (195, 33)]) + kasten(198, 8, 180, 50, 'mfaStart(), mfaVerify()', 'TOTP aus der Authenticator-App', ROT) + pfeil([(381, 33), (421, 33)]) + kasten(424, 8, 274, 50, 'Sitzung aal2', 'personen_privat, anmeldungen, benutzer sind offen', GRUEN), 'Zweiter Faktor'),
        p('`aal_ok()` steckt in restriktiven Policies (`mfa_*`), die zusätzlich zu den normalen gelten. Pflicht ist der zweite Faktor für Admin und Geschäftsstelle, bei anderen über `benutzer.mfa`. Fehlt er, antwortet die Datenbank mit Code 42501, und die App zeigt 🔒 mit «Freischalten».'),
        h2('Zwei Muster für neue Tabellen'),
        tab(['Muster', 'So geht es', 'Beispiele'], [
            ['Policy pro Rolle', '`enable row level security`, dann Policies für lesen und schreiben, `grant` an `authenticated`', '`personen`, `erfassung`, `sponsoren`, `pp_*`'],
            ['Gesperrt, nur Funktionen', '`revoke all … from anon, authenticated`. Zugriff nur über Funktionen mit `security definer`, `set search_path = public` und eigener Prüfung', '`ff_*`, `buchungen`, `au_*`, `tw_kinder`, `tr_anfragen`'],
        ], [38, 0, 48]),
        p('Nach jeder Funktion gehören `revoke execute … from public, anon` und ein gezieltes `grant execute` dazu. Öffentlich sind nur Funktionen, deren Name auf `_web` endet, und einzelne für Widgets und Elternseite. Sie geben keine Kontaktdaten zurück.'), kurz='OTP, JWT, RLS, TOTP, Muster'))

    l.append(kapitel(4, 'Vom Einsatz zum Lohn',
        p('Der wichtigste Ablauf der App. Eine Zeile in `zuordnungen` sagt, wer in welchem Team welche Funktion hat. Pro Zeile und Halbjahr gibt es höchstens eine Zeile in `erfassung`, pro Person und Halbjahr eine in `belege`.'),
        zustaende('Status der Entschädigung', [('erfasst', 'NDS-Import, Leitung oder Trainer'), ('bestätigt', 'Bereich (Sportchef)'), ('freigegeben', 'Vorstand'), ('ausbezahlt', 'Geschäftsstelle, steht in belege')], [GRAU, BLAU, GELB, GRUEN]),
        ul('Die Regeln stehen im Trigger `erfassung_schutz()`, gültig ist die Fassung aus `vorstand_bearbeiten.sql`. Trainer ändern nur Einheiten und Bemerkung ihrer Teams, der Sportchef kann nicht freigeben.',
           'Wer nach der Bestätigung einen Wert ändert, setzt den Status zurück auf «erfasst».', 'Der Status `ausbezahlt` steht nicht in `erfassung`, sondern im Beleg der Person. Er kommt nur aus dem Zahlungslauf.'),
        h2('So rechnet die App'),
        svg(212, kasten(2, 6, 170, 44, 'ansatz(z)', '(grund + js + treue) × faktor') + kasten(2, 60, 170, 44, 'Einheiten', 'erfassung.einheiten') + kasten(2, 114, 170, 44, 'Pauschale, Einsätze', 'je nach funktionen.abrechnung')
            + pfeil([(174, 28), (206, 60)]) + pfeil([(174, 82), (206, 82)]) + pfeil([(174, 136), (206, 104)]) + kasten(208, 56, 132, 52, 'ist(z)', 'Betrag pro Funktion', ROT) + pfeil([(342, 82), (374, 82)], '') + kasten(376, 50, 150, 64, 'abrechnung(s, pid, hj)', 'Summe pro Person und Halbjahr', ROT)
            + pfeil([(528, 66), (556, 30)]) + pfeil([(528, 76), (556, 82)]) + pfeil([(528, 96), (556, 134)]) + pfeil([(451, 116), (451, 160)])
            + kasten(558, 6, 140, 44, 'Beleg', 'PDF pro Person', GRUEN) + kasten(558, 60, 140, 44, 'painXml()', 'pain.001.001.09 für TKB', GRUEN) + kasten(558, 114, 140, 44, 'Buchungen', 'CSV für bexio', GRUEN) + kasten(376, 162, 150, 44, 'Lohnausweis', 'Kalenderjahr, zwei Halbjahre', GRUEN), 'Rechenweg'),
        ul('**Brutto** teilt sich in Lohn und Spesenanteil (`funktionen.spesenanteil` in Prozent). Der AHV-Abzug gilt ab der Freigrenze, Satz und Grenze stehen in `einstellungen`.',
           '**Kalenderjahr:** 2. Halbjahr der Vorsaison plus 1. Halbjahr der laufenden Saison. Massgebend ist das Auszahlungsdatum.',
           '**Nachtrag:** Belege mit `nachtrag = true` haben feste Beträge. Sie zählen im Lohnausweis, aber nicht in Bankdatei und Buchhaltung.',
           'Alle Ausgaben bauen auf `abrechnung()`. Ändere die Rechnung nie nur an einer Stelle, und vergleiche vorher und nachher die Summe einer ganzen Saison.'),
        h2('Teamspesen'),
        zustaende('Status der Teamspesen', [('offen', 'Trainer erfasst Quittungen'), ('eingereicht', 'Trainer, ab jetzt gesperrt'), ('geprüft', 'Bereich, Rückfrage pro Quittung'), ('ausbezahlt', 'Geschäftsstelle, mit dem Zahlungslauf')], [GRAU, BLAU, GELB, GRUEN]),
        p('`ausgaben` sind die einzelnen Quittungen (Foto im Bucket `belege`), `spesen_abr` ist die Abrechnung pro Team und Halbjahr. `spesen_offen()` erlaubt Trainern das Ändern nur, solange die Abrechnung offen ist. `ausgaben.pruefung` hält «ok» oder «frage» fest. Verbandsbussen (`art` busse, ab 2026/27) haben immer `zahlweg` verein, `weiter` und `weiterAn` halten die Weiterverrechnung fest.'),
        h2('Mitgliederbeiträge'),
        p('Alles in `app/beitraege.js`, sichtbar für Admin und Geschäftsstelle. `btZeilen(s)` baut die Liste einer Saison: eine Zeile pro Person, bei mehreren Teams zählt das Team mit dem höchsten Beitrag. Alle Dateien kommen aus dieser Liste.'),
        ul('**Beitrag:** `btRechnen()` zählt Grundbetrag, Trainings und Spiele zusammen und zieht das eigene Tenü ab. Standard ab 2027/28 ist `BT_STD`, vorher `BT_ALT`. Teams mit `btFrueh()` rechnen schon vorher mit `BT_STD`. Geänderte Werte stehen in `einstellungen.beitraege[saison]`.',
           '**Anteilig:** `btAnteil()` rechnet nach Tagen vom Eintritt bis 31. Juli, auf ganze Franken gerundet.',
           '**Person:** Abweichungen stehen in `beitrag_person` (Schlüssel Saison und PersonID). «Spielt anderswo: U-Team» ergibt von selbst nur den Grundbetrag (`btUAuto()`).',
           '**Rechnung an:** `zahler` sagt, wer zahlt, `rechnung` enthält Adresse und Anhänge (Bucket `beitraege`). `btDrauf()` lässt nur Personen in die Datei für Club Corner, die selber zahlen, `btCsvAndere()` gibt die anderen Adressen aus.',
           '**Nicht verbunden:** Das Anmeldeformular hat eigene feste Beträge (`ANM_BEITRAG_TXT` und Function `anmeldung`). Ändert der Verein die Beiträge, beide Orte anpassen. Von bezahlten Rechnungen weiss die App nichts.'), kurz='Status, Rechenweg, Teamspesen, Mitgliederbeiträge'))

    l.append(kapitel(5, 'Mails, Mitteilungen und Zeitpläne',
        p('Alle Mails entstehen auf dem Server. Der Browser schickt nur die **Art** und eine ID, nie einen Empfänger.'),
        ablauf('Mail aus der App', [AP, ('mail', 'Edge Function', GRUEN), DB, ('Gmail', 'SMTP', GELB)], [
            (0, 1, 'typ und id, mit JWT'), (1, 2, 'Rolle der Person prüfen (TYPEN[typ].rollen)'), (1, 2, 'Empfänger und Inhalt lesen'), (1, 3, 'senden'), (1, 2, 'mail_log: Art, Empfänger, Fehler'), (1, 0, '~ok oder Fehlertext')]),
        tab(['Funktion', 'Mailarten'], [
            ['mail', 'test, gutschein, konsumation, einladung, spesen_status, spesen_erinnerung, beleg_info, feedback, material_abgabe, defekt, defekt_erledigt, training_abmeldung, buchung, anmeldung, vereinbarung, vereinbarung_frage'],
            ['anmeldung', 'Bestätigung an die Familie, Meldung an die Geschäftsstelle, Sponsoring-Anfrage, Team-Warteliste, Erinnerung an den Club-Corner-Import'], ['abgleich', 'neue Unterschiede zwischen Club Corner, FCF Staff und Sportmember, nur Zahlen'],
            ['bus', 'Erinnerung vor der Fahrt, Rückgabe, Mängel, Führerausweis'], ['fussball', 'Helfereinsatz mit Kalendereintrag, Nachrücken, Entscheide zu Wartelisten']], [26, 0]),
        h2('Mitteilungen aufs Handy (Web Push)'),
        p('Drei Service Worker: `sw.js` (Staff), `fussball/sw.js` (Eltern, Kurse) und `eltern/sw.js` (Spiele). Sie zeigen nur Mitteilungen an und speichern nichts zwischen. Die Adressen der Geräte liegen in `push_abos`, `ff_push` und `au_abos`. Das VAPID-Schlüsselpaar liegt im Vault, `push_schluessel()` erzeugt es beim ersten Gebrauch. Auf dem iPhone geht Push erst, wenn die Seite auf dem Startbildschirm liegt.'),
        h2('Zeitpläne'),
        ablauf('Zeitplan', [('pg_cron', 'Postgres', BLAU), ('bl_tick(), ff_helfer_tick()', '', BLAU), ('Vault', 'aufraeumen_token', BLAU), EF, ('Empfänger', 'Push, sonst Mail', GELB)], [
            (0, 1, 'alle 10 Min.'), (1, 1, 'Ist etwas fällig?'), (1, 2, 'Token lesen'), (1, 3, 'pg_net: POST mit Token'), (3, 1, 'holen: reserviert, höchstens 3 Versuche'), (3, 4, 'senden'), (3, 1, '~erledigt')]),
        ul('Edge Functions ohne `verify_jwt` prüfen bei solchen Aufrufen das Token mit `aufraeumen_ok()`. Nur `service_role` darf das.',
           'Ein Lauf ohne Fälliges ruft keine Edge Function auf. Alle Zeitpläne stehen im Kapitel «Secrets und Zeitpläne», angelegt werden sie mit `cron.schedule` in der SQL-Datei des Moduls.'), kurz='Mailarten, Push, pg_cron'))

    l.append(kapitel(6, 'Spiele, Aufstellung und Elternseite',
        p('Neu seit dem 24. Dezember 2026. Die Aufstellung ist eine eigene Seite (`aufstellung/`) in einem iframe, damit Ziehen und Uhr unabhängig vom Neuzeichnen der App laufen. Die Elternseite (`eltern/`) ist öffentlich und kennt keine Anmeldung.'),
        svg(196, kasten(2, 6, 150, 52, 'index.html', 'V.spiele(), V.aufstellung(), window.fcfAuf') + pfeil([(154, 32), (196, 32)], 'Brücke') + kasten(198, 6, 150, 52, 'aufstellung/', 'Planung, Spiel, Nachbereitung', ROT) + pfeil([(350, 32), (420, 32)], 'speichern') + kasten(422, 6, 276, 52, 'au_spiele', 's = Planung (Trainer), u = Uhr, e = Auszug für Eltern', BLAU)
            + pfeil([(560, 60), (560, 88)], 'au_auszug(), au_seite()', 58, 3) + kasten(422, 90, 276, 44, 'Freigabe au_team.sicht', '0 = aus, 1 = mit PIN, 2 = öffentlich', BLAU) + pfeil([(420, 112), (350, 112)], '') + kasten(198, 90, 150, 44, 'eltern/', 'Matchprogramm, Live, Fotos', ROT)
            + pfeil([(196, 112), (154, 112)], '') + kasten(2, 90, 150, 44, 'Eltern', 'Link, PIN, Mitteilungen', GELB) + kasten(422, 148, 276, 40, 'team-, startseite-, matchprogramm-widget.js', 'au_widget: nur, was öffentlich ist', GRAU) + pfeil([(560, 136), (560, 146)]), 'Aufstellung und Elternseite'),
        ul('**Speichern mit Konfliktprüfung:** Der Browser schickt den Zeitpunkt des Stands mit, auf dem er arbeitet (`basis`). Hat jemand anders inzwischen gespeichert, meldet `au_spiel_speichern()` einen Konflikt, statt zu überschreiben.',
           '**Uhr:** Gespeichert werden nur läuft, Basis und Startzeit. Jedes Gerät rechnet die Minute selber aus, darum braucht es keinen Takt auf dem Server.',
           '**Eltern sehen einen Auszug:** `au_auszug()` baut aus der Planung nur das, was der Trainer freigegeben hat. Die Elternseite fragt `au_seite()`, während dem Spiel alle 15 Sekunden, und bekommt nur Daten, wenn sich der Stand (`stand`, ein md5) geändert hat.',
           '**PIN:** `au_pin()` tauscht die PIN gegen einen Zugang. Die Zahl der Versuche ist begrenzt, eine neue PIN macht alte Zugänge ungültig.',
           '**Fotos** liegen im privaten Bucket `spielfotos`. Die Edge Function `eltern` gibt Links für eine Stunde aus, `eltern-aufraeumen` löscht nach 30 Tagen.',
           '**Gäste** gelten nur für ein Spiel und stehen in der Planung, nicht in der Mitgliederliste. Rückennummern sind pro Team gespeichert (`au_team.nummern`).',
           '**Spielplan:** `heimspiele` liest den Kalender des Vereins bei football.ch (15 Minuten Zwischenspeicher, keine Personen). Mit `?alles=1` kommen alle künftigen Spiele. Vergangene Spiele kommen aus `au_spiele`.'),
        h2('Regeln pro Spielform'),
        tab(['Form', 'Spielzeit', 'Wechsel', 'Im Code'], [['11er', 'zwei Hälften', 'einzelne Wechsel mit Minute', 'Phasen `S.ph`'], ['9er, 7er', '4 × 20 Minuten', 'nur in der Pause, alle mindestens zwei Viertel', 'Viertel `S.V`'], ['6er, 4er', '10 bis 12 Minuten', 'im Block, alle 10 % der Spielzeit, mit Ton', 'Blöcke `S.B`']], [22, 34, 0, 34]), kurz='iframe, Uhr, Freigabe, PIN, Fotos'))

    l.append(kapitel(7, 'Buchungen und Vereinsbus',
        zustaende('Status der Buchung', [('angefragt', 'Trainer, Zeit ist reserviert'), ('bestätigt', 'Spiko oder Geschäftsstelle'), ('Fahrt', 'nur Bus: Abfahrt und Rückgabe'), ('erledigt', 'Logbuch, Mängel offen bis behoben')], [GELB, BLAU, ROT, GRUEN]),
        ul('Weitere Status: `abgelehnt` und `abgesagt`, immer mit Grund. Sperren sind Buchungen ohne Team.',
           '**Keine Doppelbuchung:** Die Bedingung `buchungen_frei` (exclusion constraint über Objekt und Zeitraum) verhindert Überschneidungen in der Datenbank, auch wenn zwei Personen gleichzeitig tippen.',
           'Schreiben geht nur über `bu_anfragen()`, `bu_aendern()`, `bu_entscheiden()`, `bu_absagen()` und `bu_sperren()`. `bu_tarif()` rechnet die Kosten für den Bus.',
           '`belegung_web()` gibt die Belegung ohne Personen an die Webseite, `kalender_web()` an die Edge Function `kalender` (WebCal pro Team, öffentlich und ohne Personen).'),
        h2('Fahrt mit dem Bus'),
        ablauf('Busfahrt', [('Fahrer/in', '', GRAU), AP, DB, ('bus', 'Edge Function', GRUEN), ('Geschäftsstelle', '', GELB)], [
            (3, 0, 'Erinnerung vor der Fahrt (Push oder Mail)'), (0, 1, 'Foto vom Kilometerstand'), (1, 2, 'bl_eintragen: Abfahrt'), (0, 1, 'Rückgabe: Stand, Tank, Mangel'), (1, 2, 'bl_eintragen: Rückgabe'), (1, 3, 'Mangel melden'), (3, 4, 'Mail mit Foto')]),
        ul('**Führerausweis:** Fotos im Bucket `bus`, nur für Admin, Geschäftsstelle und die Person selber (`aw_darf()`). Nicht mehr gebrauchte Fotos löscht `bus-aufraeumen`, eigene kann die Person jederzeit selber entfernen.',
           '`bl_km()` und `bl_mangel()` sind für die Leitung: Kilometerstand korrigieren und einen Mangel als erledigt abhaken.'), kurz='Status, Sperre, Logbuch'))

    l.append(kapitel(8, 'Fussball für Alle und Online-Kauf',
        p('Eltern haben ein Login, aber **keine Rolle**. `app_rolle()` ist leer, darum erreichen sie keine einzige Tabelle, nur die Funktionen `ff_*` für die eigene Familie (`ff_familie()` aus der Mailadresse im JWT).'),
        svg(150, kasten(2, 8, 130, 46, 'ff_kurse', 'einzeln oder ganz', BLAU) + pfeil([(134, 31), (168, 31)]) + kasten(170, 8, 130, 46, 'ff_termine', 'Tag, Zeit, Ort', BLAU) + pfeil([(364, 56), (300, 40)]) + kasten(338, 58, 130, 46, 'ff_anmeldungen', 'angemeldet, wartet', BLAU) + pfeil([(170, 98), (134, 98)], '')
            + kasten(2, 76, 130, 46, 'ff_familien', 'eine Mailadresse', BLAU) + kasten(170, 76, 130, 46, 'ff_kinder', 'Vorname, Jahrgang', BLAU) + pfeil([(302, 94), (336, 84)]) + kasten(338, 4, 130, 42, 'ff_zusagen', 'Trainer × Kinder = Plätze', BLAU) + pfeil([(336, 22), (302, 26)])
            + kasten(508, 58, 190, 46, 'ff_karten', 'Bälle, Rest, Code, Ablauf', BLAU) + pfeil([(470, 81), (506, 81)], '') + kasten(508, 4, 190, 42, 'ff_zahlungen', 'Stripe, ein Kauf = eine Karte', BLAU) + pfeil([(603, 48), (603, 56)]) + text(350, 142, ['Jede Anmeldung merkt sich ihre Karte, damit eine Rückgabe am richtigen Ort landet.'], 8.8, farbe='#444'), 'Tabellen Fussball für Alle'),
        ul('**Plätze** rechnet `ff_plaetze()`: zugesagte Trainer mal Kinder pro Trainer (FCF Flex) oder eine feste Zahl (FCF Play).',
           '**Nachrücken:** Trigger auf Zusagen und Anmeldungen rufen `ff_nachruecken()` auf. Bei FCF Play ist ein Platz drei Tage reserviert (`ff_kurs_nachruecken()`).',
           '**Mails** landen zuerst in `ff_post` oder `ff_helfer_mails` und gehen mit dem nächsten Zeitplan raus. So scheitert keine Buchung an einem Mailfehler.'),
        h2('Bezahlen mit Stripe'),
        ablauf('Online-Kauf', [('Elternseite', 'fussball/', GRAU), ('zahlung', 'Edge Function', GRUEN), DB, ('Stripe', 'Checkout', GELB)], [
            (0, 1, 'kauf: nur die Anzahl'), (1, 2, 'ff_kauf_start: Preis und Familie aus der Datenbank'), (1, 3, 'Checkout-Sitzung, mit Idempotency-Key'), (3, 0, '~Bezahlseite (Twint, Apple Pay, Karte)'), (3, 1, 'Webhook, Signatur wird geprüft'), (1, 2, 'ff_kauf_ok: schreibt genau einmal gut'),
            (0, 1, 'pruefen: falls der Webhook fehlt'), (1, 3, 'Stand nachfragen'), (3, 1, '~charge.refunded'), (1, 2, 'ff_kauf_zurueck: Karte ungültig')]),
        p('Schalter `ff_einstellung.onlineKauf`: aus, test, an. Heute steht er auf **test**. Vor «an» braucht es die echten Schlüssel, den Webhook, Impressum und Verkaufsbedingungen.'),
        h2('Team-Warteliste'),
        p('`tw_kinder` kommt aus dem Anmeldeformular und aus FCF Play. Für die Bewertung stehen die Kinder in `spieler` mit `teamId = FFA`. «Ins Team» schickt den Link zum ganzen Formular. Nach einem Jahr fragt `tw_aufraeumen()` die Eltern, ohne Antwort innert 30 Tagen löscht es.'),
        h2('Transferanfragen'),
        p('`mitmachen-widget.js` schickt die Anfrage an die Function `anmeldung` (Aktion `transfer`), sie landet in `tr_anfragen`. `tr_team()` bestimmt das passende Team nach Jahrgang, `einstellungen.zustaendig` den Sportchef für die Mail. Beim Entscheid (`transfer_entscheid`) speichert `tr_entscheid()` zuerst, dann geht die Mail raus. Scheitert sie, nimmt `tr_zurueck()` den Entscheid zurück. Die Adressen der Teams in Sportmember stehen doppelt: im Widget und in `SM_TEAM` der Function.'),
        h2('Von der Webseite zum Mitglied'),
        p('Der ganze Weg mit Zeitachse steht in der Hilfe der App (`ABLAUF` in `app/hilfe.js`). Technisch läuft er so:'),
        ablauf('Von der Webseite zum Mitglied', [('Widget', 'mitmachen-widget.js', ROT), ('Sportmember', 'Einladungslink pro Team', GELB), ('abgleich', '03:40 UTC, Edge Function', GRUEN), ('FCF Staff', 'Importe, Neuanmeldungen', ROT), ('Club Corner', 'CSV und Lesezeichen', GELB)], [
            (0, 1, 'team_invitation (EINLADUNG)'), (2, 1, 'Mitglieder der zugeordneten Teams lesen'), (2, 2, 'vergleiche(): neu ist «zuviel»'), (2, 3, 'Tabelle abgleich, Mail nur bei Neuem'), (3, 3, 'smSchnuppert: SCHNUPPER_TAGE = 30'), (3, 3, 'smEinladen(): Link ?anmeldung, offen nach EINLADUNG_TAGE = 14'),
            (3, 3, 'Function anmeldung: Tabelle anmeldungen, zwei Mails'), (3, 4, 'von Hand erfassen'), (4, 3, 'Import: anmPersonId() setzt die PersonID'), (3, 1, 'smLesezeichenLauf(): Nummer nachtragen')]),
        p('Das Sportmember-Team «Warteliste» erkennt `twSmTeam()` am Namen. Es ist keinem Team der App zugeordnet, darum lässt `abgleich` es aus.'), kurz='ff_*, Nachrücken, Stripe, Warteliste'))

    l.append(kapitel(9, 'Webseite, Widgets und fremde Systeme',
        p('Die Vereins-Webseite läuft im **Sportmember-CMS (Holdsport)**. Dort steht nur ein leeres `div` und ein Script-Tag. Das Widget holt seine Daten beim Öffnen der Seite, das CMS speichert nichts.'),
        svg(112, kasten(2, 30, 150, 50, 'Sportmember-CMS (Holdsport)', 'div und script', GELB) + pfeil([(154, 55), (200, 55)]) + kasten(202, 30, 150, 50, '*-widget.js', 'GitHub Pages, eigenes CSS', ROT) + pfeil([(354, 44), (420, 24)]) + pfeil([(354, 66), (420, 88)]) + kasten(422, 2, 276, 44, 'Funktionen mit _web', 'anon-Schlüssel, nur öffentliche Angaben', BLAU) + kasten(422, 64, 276, 44, 'Edge Function heimspiele', 'Kalender football.ch', GRUEN), 'Widgets'),
        tab(['Widget', 'Quelle', 'Steht auf'], [
            ['startseite', 'heimspiele, `au_widget`, `sponsoren_matchball`', 'Startseite: Spiele, Matchprogramm'], ['team', 'heimspiele, `au_widget`, `kontakte_web`, `sponsoren_web`', 'Teamseiten'], ['matchprogramm', '`au_widget`', 'einzeln, wenn kein Team-Widget da ist'], ['heimspiele', 'heimspiele, `sponsoren_web`', 'Bild für WhatsApp'],
            ['sponsoren, patronate, pakete', '`sponsoren_web`, `sponsoren_start`, Tabelle `patronate`, `sponsor_pakete_web`, `kinder_dank_web`', 'Sponsoring'], ['kontakte', '`kontakte_web`', 'Kontaktseiten'], ['trainings', '`training_web`', 'Trainingsbetrieb, Zeile auf den Teamseiten'], ['belegung', '`belegung_web`', 'Kunstrasen und Busse'],
            ['news, bericht/seite', '`matchberichte_web`, `matchbericht_web`', 'Startseite, Teamseiten, Seite «News»'], ['fussball, angebote', '`ff_web`, `angebote_web`', 'Fussball für Alle, Kurse'], ['infoscreen', '`pp_infoscreen`', 'Bildschirm vor Ort'], ['app, sportanlage', 'keine Daten', 'Werbung, Info']], [44, 0, 50]),
        p('Widgets laufen auf einer fremden Seite. Alle CSS-Klassen beginnen mit `fcf-`, globale Namen beginnen mit `fcf`, und ein Fehler lässt den Platz leer, statt die Seite zu stören. Einbau-Texte stehen in der Liste `WIDGETS` in `app/hilfe.js`.'),
        h2('News, Matchberichte und Video'),
        ablauf('Matchbericht mit Highlight-Video', [('Medien', 'matchberichte.js', ROT), ('bericht/video.js', 'im Browser', ROT), ('youtube', 'Edge Function', GRUEN), ('YouTube', 'Data API v3', GELB), DB], [
            (0, 4, 'mb_speichern: Entwurf, mit basis gegen Überschreiben'), (0, 1, 'Datei von Veo und Logo des Sponsors'), (1, 1, 'Logos einsetzen, Schlussbild anhängen (WebCodecs)'), (0, 2, 'sitzung: Titel, Grösse, Sponsor'), (2, 4, 'Token aus yt_konto lesen'), (2, 3, 'Sitzung zum Hochladen öffnen'), (1, 3, 'Video in Stücken, mit Fortsetzen'), (0, 4, 'mb_status: öffentlich')]),
        ul('**Rechte:** `mb_teams()` liest `benutzer.medienTeams`. Für die Rolle `medien` ist `app_rolle()` leer, damit bleibt alles ausser News zu. `{*}` heisst ganzer Verein (`mb_verein()`), sonst stehen dort die Teams. Gewählt wird in `benMb()` in `app/datenbank.js`.',
           '**Darstellung:** `bericht/ansicht.js` zeichnet Karte und Bericht für Vorschau, Widgets und Seite. Nur Text, nie HTML aus der Datenbank.',
           '**Logo im Video:** football.ch gibt Bilder nicht zum Bearbeiten frei. Darum liegt eine Kopie unter `patronate/video-logos/`, hinterlegt von Admin oder Geschäftsstelle.',
           '**Zeitstempel:** Dateien von Veo haben an den Szenenwechseln doppelte Zeiten. `bearbeiten()` lässt solche Bilder weg.',
           '**YouTube-Kanal wechseln:** Der Client bei Google läuft im Modus «Personal», freigeben kann nur das Konto, das ihn angelegt hat. Gehört der Kanal einem anderen Konto, dort die YouTube Data API v3 aktivieren, einen Client (Web application, Redirect auf die Function `youtube`) anlegen, die beiden Secrets in Supabase ersetzen und in FCF Staff neu verbinden.'),
        h2('Fremde Systeme'),
        tab(['System', 'Weg', 'Richtung'], [
            ['Club Corner', 'Lesezeichen holt CSV-Exporte und Fotos als ZIP, Hochladen unter Importe. Hinaus geht die Liste der Mitgliederbeiträge als CSV (`btCsv()`), der Import dort ist noch nicht geprüft. Keine Schnittstelle', 'beide'], ['NDS (J+S)', 'Excel der Anwesenheitslisten, im Browser gelesen', 'herein'],
            ['Sportmember', 'Edge Function `sportmember` liest Teams und Mitglieder (nur Admin mit aal2, speichert nichts). `abgleich` vergleicht jede Nacht ohne Browser und speichert die Liste in der Tabelle `abgleich` (Regeln in `vergleich.ts`, gleich wie `tsAbgleich()` und `tsTrainer()` in der App: immer beide ändern). `training` liest die Anmeldungen zu den nächsten Trainings, nur für das Trainerteam des Teams, speichert nichts (Regeln in `auswerten.ts`). `trainerapp` gibt dasselbe mit kurzen Namen an die private Trainer-App. Eine Absage des ganzen Trainings liefert die Schnittstelle nicht als solche. Änderungen über Excel-Dateien pro Team. Das Lesezeichen `smLesezeichenLauf()` lädt sie mit dem Login der Person über das normale Formular von Sportmember hoch', 'beide'], ['football.ch', 'nur der öffentliche Kalender des Vereins und das offizielle Widget. Seiten automatisch auslesen ist dort nicht erlaubt', 'herein'],
            ['TKB', 'Zahlungsdatei pain.001.001.09, Hochladen im E-Banking', 'hinaus'], ['bexio', 'CSV für Buchungen und Rechnungsliste', 'hinaus'], ['Stripe', 'Checkout und Webhook', 'beide'], ['Veo', 'keine Schnittstelle, das Highlight-Video wird von Hand heruntergeladen', 'herein'], ['YouTube', 'Data API v3, nur Hochladen', 'hinaus']], [30, 0, 22]), kurz='CMS, Widgets, Schnittstellen'))

    l.append(kapitel(10, 'Rezepte',
        p('Die häufigsten Änderungen, Schritt für Schritt. Reihenfolge bei Datenbank und App: zuerst SQL (nur ergänzen, nie umbenennen), dann Edge Function, dann App.'),
        h2('Neue Spalte in einer bestehenden Tabelle'),
        ol('In der SQL-Datei des Moduls `alter table … add column if not exists "neuesFeld" …` anhängen.', 'In `SCHEMA` bei der passenden Datei ergänzen. Bei leeren Zahlen zusätzlich die Ausnahme in `fromCSV()`.', 'In `sbLoad()` einen Merker setzen, ob die Spalte live da ist, und sie beim Speichern sonst weglassen.', 'Policies prüfen: Darf die Rolle das Feld wirklich ändern? Wenn nicht, gehört die Regel in einen Trigger.'),
        h2('Neue Ansicht'),
        ol('`V.meine = () => …` schreiben, Text mit `esc()`.', 'In `navListe()` eintragen, für Trainer zusätzlich in `trNav()` und `TRAINER_VIEWS` (Schreiben: `TRAINER_EDIT`).', 'Klicks mit `data-act` und einem Eintrag in der Aktionstabelle.', 'Hilfe ergänzen: `HILFE` oder `HILFE_TR`, `HILFE_ZWECK`, bei einem ganzen Ablauf auch `BLICK` und `FUNKTIONEN`.'),
        h2('Neue Tabelle mit eigenen Regeln'),
        ol('Eigene Datei in `supabase/`, alles mehrmals ausführbar. `enable row level security`, `revoke all … from anon, authenticated`.', '`grant select … to service_role`, sonst scheitern Edge Functions und Sicherung.', 'Funktionen mit `security definer`, `set search_path = public`, Prüfung am Anfang, danach `revoke` und `grant execute`.', 'Trigger `protokoll_trg`, wenn Änderungen nachvollziehbar sein sollen. Löschfrist als Zeitplan, sobald Personendaten drin sind.', 'Name in `scripts/tabellen.txt` im Repo fcf-budget eintragen (Sicherung) und `python3 docs/bauen.py` laufen lassen.'),
        h2('Neue Mailart'),
        ol('Eintrag in `TYPEN` in `supabase/functions/mail/index.ts`: Rollen und `bauen()`. Empfänger immer aus der Datenbank.', 'Function deployen, dann in der App aufrufen. Ohne neue Function antwortet sie «Unbekannte Mailart».'),
        h2('Neues Widget'),
        ol('`create or replace function xyz_web()` mit nur öffentlichen Angaben, `grant execute … to anon`.', '`xyz-widget.js` im Root, Klassen mit `fcf-`, Fehler still abfangen.', 'In `WIDGETS` eintragen, damit der Einbau-Text in der Hilfe steht.'),
        h2('Hilfe und Bilder'),
        p('`BLICK` ist die Quelle für «Auf einen Blick» in der Hilfe und für das PDF «Funktionen im Bild». Pro Schritt: Titel, wer, Bild aus `hilfe/`, Ausschnitt als Anteil `[links, oben, Breite]`, Text. Bilder nur mit erfundenen Daten. Die Themen zu News und Video stehen einmal in `HILFE_NEWS` und gelten für alle Rollen.'), kurz='Spalte, Ansicht, Tabelle, Mail, Widget'))

    l.append(kapitel(11, 'Fallen und was wir daraus gelernt haben',
        tab(['Falle', 'Was passiert', 'So geht es richtig'], [
            ['Rechte nur in der App', 'Ein ausgeblendeter Knopf schützt nichts', 'Regel in Policy, Trigger oder Funktion, die App zeigt sie nur an'],
            ['Policy ohne `(select …)`', 'Laden dauert Sekunden', 'Hilfsfunktionen immer in ein `select` einpacken'],
            ['Neue Tabelle ohne Rechte für `service_role`', 'Edge Function meldet «permission denied»', 'Beim `revoke` für `service_role` mindestens `select` lassen'],
            ['Trigger mehrfach definiert', 'Eine alte SQL-Datei setzt eine alte Fassung zurück, zum Beispiel `erfassung_schutz()`', 'Nur die neueste Datei ausführen. Gültig ist `vorstand_bearbeiten.sql`'],
            ['Refresh-Token in mehreren Tabs', 'Supabase sperrt die Sitzung', 'Erneuern nur unter `navigator.locks`, die anderen Tabs übernehmen'],
            ['PDF in Safari', 'html2canvas zeichnet Schriften falsch', '`pdfZeigen()` nimmt dort den Druckdialog. Beide Wege testen'],
            ['Lange PDF-Seiten', 'Umbruch mitten im Text', 'Klasse `pdfstelle` für erlaubte Stellen, eine `section.tdoc` oder `.fib` pro Seite'],
            ['Auswahlfelder am iPhone', 'Text läuft über, Seite zoomt', 'Schrift in Feldern mindestens 16 px, Breite begrenzen'],
            ['Zeitzone', 'Datum springt um einen Tag', 'In SQL `Europe/Zurich` (`ff_heute()`), im Browser Datumstexte nie als UTC lesen'],
            ['GitHub Pages', 'Änderung ist noch nicht da', 'Bis 10 Minuten Zwischenspeicher. Die Version steht unten im Menü (`APP_VERSION` = PR-Nummer)'],
            ['Öffentliches Repo', 'Namen von Kindern im Netz', 'Nur erfundene Namen, auch in Bildern, Tests, Commits und PRs'],
        ], [44, 50, 0]),
        h2('Prüfen vor dem Merge'),
        ul('Syntax aller Script-Blöcke, dann die App als Admin, Vorstand, Sportchef, Trainer und Shop öffnen. Konsole ohne Fehler.', 'Handybreite 390 px und Computer, hell und dunkel. Nichts darf seitlich scrollen.', 'SQL zuerst auf einem Testprojekt oder lokalem Postgres, zweimal hintereinander. Jede Funktion als falsche Rolle aufrufen und eine Ablehnung erwarten.', 'Summen einer Saison vorher und nachher vergleichen, wenn die Berechnung betroffen ist.', 'Hilfe und dieses Handbuch nachführen.'),
        kurz='Fehler und Prüfliste'))

    l.append(kapitel(12, 'Zuletzt geändert (20. bis 29. Dezember 2026)',
        p('Was in diesen Tagen dazugekommen ist und wo es im Code steht. Die Einzelheiten stehen in der Beschreibung des PRs auf GitHub.'),
        tab(['PR', 'Was', 'Wo im Code'], [
            ['75 bis 78', 'Funktionskatalog, Funktionsvereinbarungen, Menü und Start pro Rolle, Person-Seite', '`funktion_beschrieb.sql`, `vereinbarungen.sql`, `navListe()`, `V.person()`'],
            ['80 bis 98', 'Mitgliederliste mit Fotos, Abgleich mit Club Corner, Sportmember und NDS, Namen lernen', '`mitglieder*.sql`, Bucket `fotos`, Function `sportmember`, `V.mitglieder()`'],
            ['100 bis 109', 'Winterplan und Hallen, Testspiele, Vereinsbus mit Logbuch und Push', '`hallenplanung.sql`, `buchungen.sql`, `bus_logbuch.sql`, Function `bus`, `sw.js`'],
            ['110', 'Ansicht wechseln: Trainer, Sportchef, Admin', '`src.modus`, `ansRahmen()`, nur Anzeige'],
            ['111 bis 129', 'Widgets für Spiele, Teamseiten, Belegung, App-Werbung und WhatsApp-Bild', '`*-widget.js`, Function `heimspiele`'],
            ['132 bis 156', 'Startcodes, Fussball für Alle mit Elternseite, Wartelisten, Online-Kauf (Test), Team-Warteliste', '`angebote.sql`, `fussball.sql`, `teamwarteliste.sql`, `fussball/`, Functions `fussball`, `zahlung`'],
            ['158 bis 161', 'Demo-Tag für den Infoscreen, Hilfe in vier Themen, Foto ändern', '`infoscreen.html?demo`, `HILFE`'],
            ['162 bis 166', 'Aufstellung, Elternseite, Matchprogramm, Rückennummern, Gäste', '`aufstellung.sql`, `aufstellung/`, `eltern/`, Function `eltern`'],
            ['167 bis 169', 'Trainer-Ansicht mit fest gewähltem Team, Seite «Spiele», Matchprogramm auf der Startseite, ein Team-Filter in der Bewertung', '`trNav()`, `V.spiele()`, `heimspiele?alles=1`, `startseite-widget.js`'],
            ['170', 'Hilfe «Auf einen Blick», PDF «Funktionen im Bild», dieses Handbuch', '`BLICK`, `FUNKTIONEN`, `funktionenHTML()`, `docs/bauen.py`'],
            ['171', 'Lesezeichen: alle Sportmember-Teams auf einmal importieren, Spieler und Trainer der Saison', '`smLesezeichenLauf()`, `smAlleZip()`, `tsTrainer()`'],
            ['172', 'Neuanmeldung: Paket für Sportmember, Haken und PersonID kommen selber zurück', '`anmUebertragen()`, `anmPaket()`, `anmSmPruefen()`, `anmPersonId()`'],
            ['173', 'Neuanmeldung: Personen erkennen, die schon in Sportmember sind, und nur die Nummer nachtragen', '`anmSmFund()`, `anmPaket()`'],
            ['174', 'Neuanmeldung: Foto von selber übernehmen, vor dem Löschen sichern, Foto bei der Person', '`anmFotoAuto()`, `mgFotoSichern()`, `psFoto()`'],
            ['175', 'Abgleich mit Sportmember jede Nacht, Liste «Zu tun», Sportmember-ID pro Mitglied', '`abgleich.sql`, Function `abgleich`, `nachtHTML()`'],
            ['176', 'Sportmember: gleiche Person trotz anderem Namen vorschlagen und bestätigen, AHV-Nummern nie speichern', '`smZuordnung()`, `smGleichSetzen()`, `vermute()`'],
            ['177', 'Schnuppern 30 Tage markieren, Einladung zur Anmeldung per E-Mail oder WhatsApp, Text vor dem Senden anpassbar', '`smSchnupperZeile()`, `smEinladen()`, `smSchnupperText()`, `extra()` in `vergleich.ts`'],
            ['178', 'Knöpfe «Schnuppert» und «Einladen» blau, im dunklen Design gut sichtbar', '`.btn.blau`'],
            ['179', 'Wartet auf Transfer: markieren, Transferfenster mit Datum, Erinnerung auf dem Start und per Mail. «Einladen» direkt bei jeder Person, Status «Anmeldung erhalten» mit Link. Markierungen «Gruppierung» (Partnerverein) und «Spielt anderswo» (U-Team)', '`smAnmeldung()`, `smTransferHTML()`, `smFenster()`, `transferTermin()` in `vergleich.ts`, `transferMail()` in der Function `abgleich`'],
            ['180', 'Knopf «U-Team / Gruppierung» mit Auswahl, Aushilfen müssen nicht in Sportmember sein', '`smGruppeSetzen()`, `smAushilfe()`, `tsTrainer()`, Function `abgleich`'],
            ['181', 'Trainer-Abgleich nutzt die gemerkte Sportmember-ID, wenn der Name anders geschrieben ist', '`tsTrainer()`'],
            ['182', 'Markierung «Pause», Knopf «Sportmember jetzt neu laden» blau, Alter des Abgleichs in Stunden, ab 24 rot, Filter «Zu entscheiden / Läuft / Keine Massnahme»', '`smCard()`, `smAlterHTML()`, `smExtraHTML()`, `smStufe()`'],
            ['183', 'Team-Zuordnung: Team läuft in Club Corner über einen anderen Verein (Gruppierung)', '`tmVerein()`, `ohneCc()`, Function `abgleich`'],
            ['184', 'Team-Zuordnung: «Alle Vorschläge übernehmen» wirkt auch direkt nach einer Änderung von Hand', '`tmVorschlaege`, `mgSystemeNachfuehren()`, `foLaden()`'],
            ['185', 'Team-Zuordnung gilt nach Datum statt nach Status der Saison, Warteliste zählt nicht als offen', '`tmSid()`, `saisonHeute()`, `smTeamsOffen()`, Function `abgleich` (`zuordnungsSaison()`)'],
            ['186', 'Widget «Mitmachen beim FCF» mit eigener Seite, Transferanfragen an den zuständigen Sportchef mit Zusage und Absage', '`mitmachen-widget.js`, `mitmachen.html`, `transfer_anfragen.sql`, Function `anmeldung` (`transfer()`, `transferEntscheid()`), `trListeHTML()`'],
            ['187', 'Widget «Mitmachen beim FCF» öffnet die normale Anmeldung von Sportmember, das Team ist über den Einladungslink hinterlegt', '`EINLADUNG` in `mitmachen-widget.js`, `SM_TEAM` in der Function `anmeldung`'],
            ['188', 'Hilfe «Vom Interesse zum Mitglied»: Schema mit Zeitachse für alle Wege, Kurzfassung für Trainer', '`ABLAUF`, `ablaufHTML()`'],
            ['189', 'Teamseiten: Name im Spielband, weniger Leerraum, gleiche Abschnittstitel, ein Einbau-Text für jedes Team, neue Teams über den Namen in FCF Staff. Seite «Mitmachen» ohne doppelten Titel', '`seite()`, `suchen()`, `abschnitt()` in `team-widget.js`, `mitmachen-widget.js`'],
            ['190', 'Teamseite: Das Widget bricht nicht mehr ab, wenn eine Teamnummer keinen Namen hat (Junioren F). «Alle Teams & Trainer» verlinkt alle Teamseiten', '`benannt()` in `team-widget.js`, `SEITEN` in `kontakte-widget.js`'],
            ['191', 'Teamseiten Frauen 2. und 4. Liga: Band mit den drei Vereinen der Gruppierung. Die Spiele der 4. Liga kommen aus dem Spielplan des Partnervereins', '`GRUPPEN` in `team-widget.js`, `PARTNER` in `supabase/functions/heimspiele`'],
            ['192', 'Webseite: Seite «Trainingsbetrieb» nach Team und nach Tag, Zeile «Training» auf jeder Teamseite. Startseite mit einem roten Band für Titel und beide Spiele', '`trainings-widget.js`, `zeile()` in `team-widget.js`, SQL `training_web`, `seitenTitel()` in `startseite-widget.js`'],
            ['193', 'Neuanmeldungen: Das Fenster bleibt breit und zeigt alle Angaben, auch nach «Paket laden». Hauptsponsoren in der Fusszeile der Webseite', '`dialog`, `.anmcols`, `fuss-sponsoren.html`, `fuss-motto.png`'],
            ['194', 'Webseite: ein zentrales Aussehen für alle Seiten (Titelband, Zwischentitel, Karten, Knöpfe, Tabellen). Texte bleiben im Editor der Webseite änderbar', '`web.css`, geladen über das style im Fusstext der Webseite'],
            ['195', 'Webseite: weniger Leerraum zwischen den Abschnitten. Leere Bausteine (News, Bild) sieht nur noch, wer die Seite bearbeitet', '`web.css`'],
            ['196', 'Webseite: Logo der Donatoren im roten Titelband der Seite «Donatoren». Ein Bild im Titeltext steht neu auf jeder Seite rechts neben dem Titel', '`web.css`, `vereine/donatoren-weiss.svg`'],
            ['197', 'Teamseiten: Die Zeile «Training» zeigt nur noch das Team, ohne Link auf den Trainingsbetrieb des ganzen Vereins', '`zeile()` in `trainings-widget.js`'],
            ['198', 'Matchberichte: schreiben in FCF Staff, veröffentlichen auf Team- und Startseite. Neue Rolle «Medien & Matchberichte»', '`matchberichte.sql`, `matchberichte.js`, `bericht/ansicht.js`'],
            ['199, 200', 'Matchberichte: Video von YouTube im Bericht, wichtigste Stelle im Bild antippen', '`video`, `mb_fokus()`, `bildDialog()` in `matchberichte.js`'],
            ['201, 202', 'Webseite: News mit drei Spalten, auf der Startseite alle Teams, auf Teamseiten nur das eigene', '`news-widget.js`, `news()` in `bericht/ansicht.js`'],
            ['203', 'News ohne Spiel, für Startseite und Teams, mit Enddatum. Bis zu drei News anpinnen', '`mb_pin()`, `mb_sichtbar()`, `dauer()` in `matchberichte.js`'],
            ['204, 205', 'News öffnen in der Vereins-Webseite, Filter nach Team, Sponsor in der Karte seines Berichts', '`bericht/seite.js`, Seite /sider/news'],
            ['206', 'Stift auf der Webseite öffnet die News in FCF Staff, nur auf Geräten der Redaktion', '`redaktion()` und `stift()` in `bericht/ansicht.js`, `zielOeffnen()`'],
            ['207', 'Matchbericht: Matchballsponsor bei Heimspielen neben dem Berichtsponsor', '`matchball()` in `bericht/ansicht.js`, `sponsoren_matchball`'],
            ['208, 209', 'Highlight-Video mit Sponsor direkt auf YouTube laden. Links zur Webseite, Sponsorlogo ersetzen, Löschen in einem Schritt', '`bericht/video.js`, `youtube.sql`, Function `youtube`'],
            ['210', 'Hilfe: eigene Themen für Medien, News, Highlight-Video und deren Einrichtung, mit Bildern', '`HILFE_NEWS`, `HILFE_MEDIEN`, `BLICK`'],
            ['211', 'News schreiben für den ganzen Verein oder für mehrere Teams, pro Person einstellbar unter «Benutzer»', '`mb_verein()` in `matchberichte.sql`, `benMb()` in `app/datenbank.js`'],
            ['212, 213', 'Webseite: Seite zum Label «Quality Club», Busreglement als PDF', '`web.css`, `busreglement.pdf`'],
            ['214', 'Ab Saison 2027/28: Teamkasse mit Obergrenze, Maximum für die Wäsche, Zweck der Busfahrt mit Kilometerpauschale, Anhang «Teambudget» in der Vereinbarung. Frühere Saisons rechnen unverändert', '`tkNeu()`, `tkStand()`, `bkTeam()`, `vbTeambudget()`, SQL `bus_kosten`'],
            ['215', 'Hilfe zur Teamkasse und zum Zweck der Busfahrt: Texte, Bilder, Ablauf in Bildern', '`HILFE`, `HILFE_TR`, `BLICK`'],
            ['216', 'Budget-Matrix: Schalter «Wäsche als Pauschale» entfernt, kein Team nutzt ihn. Ab Saison 2027/28 fünf Aufwandgruppen, Beträge unverändert', '`bmFlags()`, `bPos()`, `BG_NEU`'],
            ['217', 'Schuhgeld für Spieler als Gutschein (ab Saison 2027/28): Betrag pro Spieler durch den Sportchef, Mail mit PDF, Einlösen im Shop. Teamspesen mit «Rechnung geht an den Verein» (ab 2027/28). Gutschein für eine Konsumation im Beizli, gebunden an Spieler und Heimspieltag', '`V.schuhgeld`, `V.konsum`, `spVerein()`, `beizli.html`, `schuhgeld.sql`, `konsumation.sql`, Function `mail`'],
            ['218', 'Hilfe zu Schuhgeld, Gutschein Beizli und Rechnungen an den Verein: Abläufe in Bildern, neue Bilder, Überblick. Verbandsbussen pro Team ab 2026/27 mit Weiterverrechnung', '`HILFE`, `HILFE_TR`, `BLICK`, `ueberblickHTML()`, `spBussen()`, `spWeiter()`, `supabase/bussen.sql`'],
            ['219', 'Startseite der Trainer: Zeile «Teamkasse» mit dem freien Betrag, ab 2027/28', '`V.mein`, `tkStand()`'],
            ['220', 'Reglemente als PDF verlinkt (Busreglement live, neue Fassungen erst nach Genehmigung mit `frei`). Schiedsrichter in Spesen und Anhang «Teambudget» erst ab Junioren C, ab 2027/28', '`REGLEMENTE`, `regl()`, `srVerein()`'],
            ['221', 'Trainerreglement und neues Busreglement ab 2027/28 als Entwurf verlinkt', '`REGLEMENTE` (`entwurf`)'],
            ['222', 'Sponsoring-Pakete: Bild pro Option, Kacheln in der Beschreibung. Speichern eines Pakets geht wieder', '`pkOptZeile()`, `absaetze()` in `pakete-widget.js` und `sponsoring.html`'],
            ['226', 'Sponsoring-Pakete: Hochkantbild pro Element für WhatsApp, zwei Darstellungen, Text mit Link', '`pkWhatsapp()`, Bild und Text seit PR 229 in `pakete-bild.js`'],
            ['227', 'Mädchen-Plakat ohne FF17 (dort gelten die normalen Teamsponsoren)', '`pakete/maedchen.jpg`'],
            ['228', 'Kinder-Patronate: Formular für Private und Firmen, Topf pro Saison, Dank auf Wunsch. Mädchen-Plakat ohne Jacken und T-Shirts', '`kpListe()`, `kpDialog()`, `kpEinsatz()`, `supabase/kinder_patronat.sql`, Function `anmeldung`'],
            ['229', 'Knopf «Weitersagen» auf Sponsorenseite und Prospekt: Hochkantbild mit Link für WhatsApp. Kinder-Patronat mit eigenem Wortlaut', '`pakete-bild.js` (Bild und Text, auch für die App), `weitersagen()` in `pakete-widget.js`'],
            ['230', 'WhatsApp am Computer: Text im Link, Bild liegt in der Zwischenablage und wird im Chat eingefügt', '`senden()` in `pakete-bild.js`'],
            ['231', 'Hilfe zu den Sponsoring-Paketen mit neuen Bildern', '`HILFE`, `hilfe/pakete_*`'],
            ['232', 'Demo mit erfundenen Daten: ganze App ohne Anmeldung, Rolle wählbar, ohne Verbindung zur Datenbank', '`index.html?demo`, `demo/demo.js` (nachgestellte Datenbank), `demo/daten.js`'],
            ['233', 'Demo fragt nach einem einfachen Passwort (kein echter Schutz, die Daten sind erfunden)', '`PASS` in `demo/demo.js`'],
            ['234', 'Gruppe «Links» im Menü: Webseite, Club Corner, Sportmember, Matchcenter, je nach Rolle J+S (NDS), bexio und Nextcloud', '`NAV_LINKS`, `navLinks()` in `app/menue.js`'],
            ['235', 'Code aufteilen, Schritt 1: Hilfe in eigener Datei, Hinweis, wenn ein Teil nicht lädt', '`app/hilfe.js`, `fcfFehlt()` in `index.html`, `teile()` in `docs/bauen.py`'],
            ['236', 'Code aufteilen, Schritt 2: der ganze Code in 36 Teilen nach Themen, Prüfung für Reihenfolge und doppelte Namen', '`app/`, `docs/pruefen.js`, Anhang C'],
            ['237', 'Vollständige Sicherung: Leserecht für die Sicherung, zwei Spalten im Schema ergänzt', '`supabase/sicherung.sql`, `scripts/vollsicherung.py` im Repo fcf-budget'],
            ['238', 'Handbuch und Hilfe nachgeführt: Sicherung, Schlüssel, Fundstellen nach dem Aufteilen, Liste aller Funktionen', '`docs/`, `FUNKTIONEN` in `app/hilfe.js`'],
            ['239', 'Prüfung bei jedem PR: Handbuch, Hilfe und Sicherung müssen zum Code passen. Überblick für den Vorstand ergänzt (Sicherung, Kinder-Patronate)', '`docs/stand.js`, `.github/workflows/pruefen.yml`, `CLAUDE.md`'],
            ['251', 'Zugang für die private Trainer-App: liest mit einem Code die Anmeldungen zu den eigenen Trainings, mit Vornamen statt ganzen Namen. Nur für Admins', 'Function `trainerapp`, SQL `training_zugang.sql`, `taZugang()` in `app/training.js`, Einstellungen › Daten'],
            ['250', 'Trainer sehen, wer ins Training kommt: Anmeldungen aus Sportmember auf dem Start und unter «Trainings», Trainer-Staff separat. Nur lesen, nichts wird gespeichert', '`app/training.js`, Function `training`, `taDaten()`, `V.training()`'],
            ['249', 'Hilfe für den Vorstand: Themen zu Mitgliederbeiträgen, Sponsoring, News, Nummern, Aufstellung und Bewertung zum Lesen, ohne Zugriff auf die Daten. Menüpunkt «Aufstellung» nur noch für Rollen, die ihn nutzen können. Bilder der Sponsoring-Pakete mit den heutigen Namen', '`app/hilfe.js` (`HILFE_LESEN_VS`), `app/menue.js`, `hilfe/pakete_*`'],
            ['248', 'Sponsoring-Pakete: eigenes Ende pro Option; Mädchen-Plakat mit neuer Laufzeit (Rot bis Dezember 2031, Mint bis Dezember 2030), Logo nur auf neu ausgegebenen Tenüs. Vorstandsmitglieder mit Zuordnung im Team SPONSORING sehen und bearbeiten «Sponsoring»', '`app/sponsoring.js`, `app/patronate.js` (`ptDarf`), `pakete/maedchen.jpg`'],
            ['247', 'Mädchen-Sponsoring: neue Bilder, eines pro Option mit dem Platz des Logos und eines vom ganzen Set mit Bag', '`pakete/maedchen-*.jpg`, `pakete/maedchen.jpg`'],
            ['246', 'Mädchen-Sponsoring: Plakat mit neuem Text, Tenüs heissen nach der Farbe', '`pakete/maedchen.jpg`'],
            ['245', 'Feste Nummern der Mädchenteams FF09, FF11 und FF14: automatisch vergeben, verschieben, nach dem Druck sperren. Menüpunkt für Shop, Leitung und Trainerteam', '`app/nummern.js`, `supabase/tenue_nummern.sql`, `tn_liste()`, `tn_setzen()`, `tn_gedruckt()`'],
            ['244', 'Hilfe und Handbuch: Ablauf «Mitgliederbeiträge und Rechnungen» mit Bildern, Rechenweg im Handbuch', '`app/hilfe.js`, `docs/bauen.py`'],
            ['243', 'Mitgliederbeiträge: Suchfeld in der Liste', '`app/beitraege.js`'],
            ['242', 'Mitgliederbeiträge: Anhänge bei «Rechnung an», privat, nur Admin und Geschäftsstelle', '`app/beitraege.js`, `supabase/beitrag_anhaenge.sql`, Bucket `beitraege`'],
            ['241', 'Mitgliederbeiträge: einzelne Teams rechnen schon vor 2027/28 nach dem neuen Aufbau (FF11 und FF14), ab 2027/28 alle Teams, Beiträge pro Team bleiben gleich', '`app/beitraege.js`'],
            ['240', 'Mitgliederbeiträge: Beträge pro Saison, Beitrag pro Team, anteilig ab Eintritt, Ausnahmen pro Person, Rechnung an andere, Liste mit Betrag als CSV und Excel', '`app/beitraege.js`, `supabase/beitrag_person.sql`, `einstellungen.beitraege`, `anmeldungen.daten.eintritt`'],
        ], [22, 0, 66]), kurz='alle Änderungen mit PR und Ort im Code'))
    return l

def anhang():
    pro = {}
    for t, (d, sp) in TAB.items(): pro.setdefault(d, []).append((t, sp))
    zeilen = []
    for d, l in pro.items():
        for i, (t, sp) in enumerate(sorted(l)): zeilen.append([f'`{t}`', (', '.join(sp)), f'`{d}`' if not i else ''])
    fz = [[f'`{d}`', ', '.join(f)] for d, f in FN.items() if f]
    n = sum(len(set(f)) for f in FN.values())
    return (kapitel(0, f'Anhang A: Alle {len(TAB)} Tabellen', p('Automatisch aus den SQL-Dateien gelesen. Rechte und Prüfungen stehen in derselben Datei wie die Tabelle.'), tab(['Tabelle', 'Spalten', 'Datei'], zeilen, [40, 0, 38]))
          + kapitel(0, 'Anhang B: Alle Funktionen der Datenbank', p('Steht eine Funktion in mehreren Dateien, gilt die zuletzt ausgeführte.'), tab(['Datei', 'Funktionen'], fz, [40, 0]))
          + kapitel(0, f'Anhang C: Die {len(TEILE)} Teile des Codes', p('In der Reihenfolge, in der die App sie lädt. Grenzen folgen dem früheren Aufbau der Datei, einzelne Helfer stehen darum noch bei einem Nachbarthema.'), tab(['Teil', 'Inhalt'], [[f'`app/{k}.js`', v] for k, v in TEILE.items()], [40, 0])))

def wegweiser():
    nach = [('Komponenten im Detail', 'was wo läuft, Storage'), ('Secrets und Zeitpläne', 'Schlüssel, pg_cron'), ('Datenmodell und Datenfluss', 'Tabellen und ihre Beziehungen'), ('Weitere Tabellen, Fussball für Alle', 'nach Bereich'), ('Rollen, Zugänge, Betrieb', 'veröffentlichen, Regeln, Grenzen'), ('Anhang A und B', 'alle Tabellen und Funktionen, aus dem SQL gelesen')]
    z = lambda t, k: f'<div class="pdfstelle" style="display:flex;gap:10px;border-bottom:1px solid #e6e6e6;padding:4px 0"><b>{t}</b><span style="margin-left:auto;color:#666;text-align:right">{e(k)}</span></div>'
    t = kapitel(0, 'Wegweiser',
        p('Das Handbuch hat drei Teile: Überblick (vorne), «So ist es umgesetzt» mit Schemas zu jedem Ablauf, und Nachschlagen. Für den Einstieg reichen die Kapitel 1 bis 3.'),
        h2('So ist es umgesetzt'), ''.join(z(f'<a href="docs/technik.html#k{n}">{n}. {e(t)}</a>', k) for n, t, k in KAPITEL),
        h2('Nachschlagen'), ''.join(z(e(a), b) for a, b in nach),
        h2('Wo finde ich was?'),
        tab(['Ich suche', 'Dort'], [
            ['Eine Seite der App', 'Ordner `app/` (Anhang C), Suche nach `V.name`. Der Name steht in der Adresse: `?v=name`'], ['Was ein Knopf macht', '`data-act` im HTML ansehen, dann in `app/` nach diesem Namen suchen'], ['Wer etwas darf', 'SQL-Datei des Moduls: Policy, Trigger oder Prüfung am Anfang der Funktion'],
            ['Warum eine Mail nicht kam', 'Tabelle `mail_log`, bei Eltern `ff_post`, sonst Supabase › Logs › Edge Functions'], ['Wer etwas geändert hat', 'Tabelle `protokoll`, beim Budget `budget_log`'], ['Warum etwas so ist', '`docs/UEBERGABE.md` im privaten Repo fcf-budget und die Beschreibung des PRs']], [52, 0]))
    return t

def teile():
    """Prüfsumme jedes Teils aus app/ in index.html eintragen (?v=...), damit Browser nach einer Änderung nie einen alten Teil verwenden."""
    import hashlib
    pfad = os.path.join(ROOT, 'index.html'); alt = open(pfad, encoding='utf-8', newline='').read()
    neu = re.sub(r'src="(app/[\w-]+\.js)\?v=\w*"', lambda m: f'src="{m[1]}?v={hashlib.sha256(open(os.path.join(ROOT, m[1]), "rb").read()).hexdigest()[:8]}"', alt)
    if neu != alt: open(pfad, 'w', encoding='utf-8', newline='').write(neu)
    da = {f'app/{x}' for x in os.listdir(os.path.join(ROOT, 'app'))}; drin = set(re.findall(r'src="(app/[\w-]+\.js)\?', neu))
    assert da == drin, f'app/ und index.html passen nicht zusammen: {da ^ drin}'
    reihe = re.findall(r'src="app/([\w-]+)\.js\?', neu); assert reihe == list(TEILE), 'TEILE in docs/bauen.py und index.html haben nicht dieselbe Reihenfolge'
    import shutil, subprocess
    if shutil.which('node'): subprocess.run(['node', os.path.join(ROOT, 'docs', 'pruefen.js')], check=True)
    else: print('ACHTUNG: Node fehlt, Reihenfolge und Namen in app/ wurden nicht geprüft')

def main():
    teile()
    s = open(ZIEL, encoding='utf-8').read()
    k = kapitel_liste()
    for marke, neu in (('HANDBUCH', wegweiser() + '\n'.join(k)), ('ANHANG', anhang())):
        s, n = re.subn(rf'<!--{marke}-->.*?<!--/{marke}-->', lambda m: f'<!--{marke}-->\n{neu}\n<!--/{marke}-->', s, flags=re.S)
        assert n == 1, f'Marke {marke} fehlt'
    open(ZIEL, 'w', encoding='utf-8').write(s)
    print(f'{len(KAPITEL)} Kapitel, {len(TAB)} Tabellen, {len({f for l in FN.values() for f in l})} Funktionen')

if __name__ == '__main__': main()
