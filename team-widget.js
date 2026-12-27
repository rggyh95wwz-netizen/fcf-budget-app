/* FCF Team-Widget für die Teamseiten der Vereins-Webseite (Holdsport): nächstes Spiel mit Bild für den WhatsApp-Status, Resultate und Rangliste.
   Einbinden, auf jeder Teamseite genau gleich:
   <div class="fcf-team"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/team-widget.js"></script>
   Das Team wird am Namen der Seite erkannt (Titel «FCF FF17», «Frauen 2. Liga», «Herren 1. Mannschaft» …). Eine kopierte Teamseite muss also nur umbenannt werden.
   data-team = Team in Worten, falls der Name der Seite nicht passt, z. B. data-team="Juniorinnen FF-17".
   Startet kompakt: rotes Band mit dem nächsten Spiel, darunter eine weisse Zeile mit bis zu zwei Teamsponsoren (aus FCF Staff) und «Weitere Spiele». Das zeigt die Spiele danach und das Bild für WhatsApp, Resultate und Rangliste klappen beim Antippen auf. data-ansicht="gross" zeigt alles sofort offen.
   data-zeigt = Auswahl aus «spiel resultate rangliste» (Standard: alle drei).
   Spiele: Edge Function heimspiele (Feld naechste). Resultate und Rangliste: offizielle Widgets von football.ch, Teamnummern aus FCF Staff (Kontakte Webseite), sonst aus TEAMS.
   Hat der Trainer die Elternseite eingeschaltet (FCF Staff, Aufstellung › Programm), kommen im gleichen Band der Knopf «Matchprogramm» und am Spieltag der Live-Stand dazu (Datenbank: au_widget, Minute: eltern/ansicht.js).
   Auf der Vereins-Webseite ordnet das Widget auch die Seite rundherum (SEITE): weniger Leerraum, gleiche Abschnittstitel, leere Bausteine ausgeblendet. Steht es zuoberst, kommt der Name der Seite ins rote Band und das Titelband der Webseite fällt weg.
   Unter dem Band steht die Zeile «Training» mit Tag, Zeit und Ort aus FCF Staff (trainings-widget.js).
   Unter Resultaten und Rangliste die News des Teams (Matchberichte aus FCF Staff, bericht/ansicht.js), ausser die Seite hat dafür das eigene News-Widget (news-widget.js).
   data-zeigt = was erscheint: spiel resultate rangliste staff patronate (Standard die ersten drei).
   Das Aufräumen ist aus mit data-seite="nein". Nur CSS, weil die Webseite (Phoenix LiveView) Änderungen am HTML wieder überschreibt. */
(function () {
  if (window.fcfTeamWidget) return window.fcfTeamWidget();
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', VEREIN = 1784, RED = '#d9232e';
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  /* [Muster für den Seitennamen, Team in FCF Staff, Name im Vereinsspielplan, Teamnummern football.ch, Vereinsnummer]. Das erste passende Muster gilt. */
  var TEAMS = [
    [/\bff ?17\b/, 'FF17', 'Juniorinnen FF-17', '57961'], [/\bff ?14\b/, 'FF14', 'Juniorinnen FF-14', '74757'], [/\bff ?11\b/, 'FF11', 'Juniorinnen FF-11', '51477'], [/\bff ?9\b/, '', '', '73814'], [/\binklusion/, '', '', '78279'],
    [/\bfrauen\b.*\b4 liga\b/, 'FRAUEN4', 'Frauen 4. Liga', '70240', 1472],   // Gruppierung, läuft beim Verband unter dem Partnerverein (Spiele: PARTNER in der Edge Function heimspiele)
    [/\bfrauen\b.*\b(2 liga|1 mannschaft)\b|\b1 mannschaft frauen\b/, 'DAMEN1', 'Frauen 1. Mannschaft', '51475'],
    [/\bsenioren 30\b/, 'S30', 'Senioren 30+', '40516'], [/\bsenioren 40\b/, 'S40', 'Senioren 40+', '40517'], [/\bsenioren 50\b/, 'S50', 'Senioren 50+', '55320'],
    [/\b(yl ?a|youth league a|junioren a)\b/, 'A-Prom', 'Youth League A', '72451,78195'], [/\b(yl ?b|youth league b)\b/, 'YLB', 'Youth League B', '40519'], [/\b(yl ?c|youth league c)\b/, 'YLC', 'Youth League C', '40522'],
    [/\bjunioren bb?\b/, 'B1', 'Junioren Bb', '62752'], [/\bjunioren cb?\b/, 'C1', 'Junioren Cb', '40524'],
    [/\bjunioren (da|d promotion|d 9 a)\b/, 'D-Prom', 'Junioren Da', '40527'], [/\bjunioren (db|d 9( ?er)?)\b/, 'D9b', 'Junioren Db', '40528,74756'], [/\bjunioren d 7( ?er)?\b/, 'D7', '', '40526,74898,42164'],
    [/\bjunioren e\b/, 'E', '', '40529,40531,40532,40530'], [/\bjunioren f\b/, 'F', '', '71636,40533,40534,43770,57959'], [/\bjunioren g\b/, 'G', '', '60520,71431,71432'],
    [/\bherren\b.*\b(2a|4 liga a|2 mannschaft)\b/, 'H2', 'Herren 2a', '40515'], [/\bherren\b.*\b(2b|4 liga b|3 mannschaft)\b/, 'H3', 'Herren 2b', '40514'],
    [/\bherren\b.*\b1 mannschaft\b|\b1 mannschaft\b/, 'H1', 'Herren 1. Mannschaft', '40509']];
  /* Gruppierungen: Vereine mit Logo fürs Band, je Team in FCF Staff */
  var GRUPPE = [['FC Frauenfeld', 'logo.png'], ['FC Elgg', 'vereine/elgg.png'], ['FC Wiesendangen', 'vereine/wiesendangen.png']], GRUPPEN = {FRAUEN4: GRUPPE, DAMEN1: GRUPPE};
  /* Verbandsseite und Höhe des Kopfs im Widget (Banner des Verbands) je Breite, gleich wie im bisherigen Einbau vom 14.12.2026, gültig für 320 bis 575 px */
  var KLUBS = {1784: {mc: 'https://matchcenter.ofv.swiss/default.aspx?oid=9&lng=1&v=1784', kopf: function (w) { return .44 * w - 4; }}, 1472: {mc: 'https://matchcenter.fvrz.ch/default.aspx?oid=11&lng=1&v=1472', kopf: function (w) { return .334 * w + 20.5; }}};
  var NAMEN = {40509: 'Herren 1. Mannschaft', 40515: 'Herren 2a', 40514: 'Herren 2b', 51475: 'Frauen 2. Liga', 70240: 'Frauen 4. Liga', 72451: 'Youth League A', 78195: 'Youth League A Futsal', 40519: 'Youth League B', 40522: 'Youth League C', 62752: 'Junioren Bb', 40524: 'Junioren Cb', 40527: 'Junioren Da', 40528: 'Junioren Db', 74756: 'Junioren Dc', 40526: 'Junioren D-7 a', 42164: 'Junioren D-7 b', 74898: 'Junioren D-7 c',
    57961: 'Juniorinnen FF-17', 74757: 'Juniorinnen FF-14', 51477: 'Juniorinnen FF-11', 73814: 'Juniorinnen FF-9', 40529: 'Junioren E a', 40531: 'Junioren E b', 40532: 'Junioren E c', 40530: 'Junioren E d', 40533: 'Junioren F a', 40534: 'Junioren F b', 43770: 'Junioren F c', 57959: 'Junioren F d', 60520: 'Junioren G a', 71431: 'Junioren G b', 71432: 'Junioren G c', 40516: 'Senioren 30+', 40517: 'Senioren 40+', 55320: 'Senioren 50+', 78279: 'Inklusionsteam'};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function norm(s) { return String(s || '').toLowerCase().replace(/frauenfeld/g, ' ').replace(/[^a-z0-9äöü]+/g, ' ').trim(); }
  function finde(name) { var n = norm(name); for (var i = 0; n && i < TEAMS.length; i++) if (TEAMS[i][0].test(n)) return {name: n, id: TEAMS[i][1], plan: TEAMS[i][2], nr: TEAMS[i][3], verein: TEAMS[i][4] || VEREIN}; return null; }
  function namen() { return Array.prototype.map.call(document.querySelectorAll('h1'), function (h) { return h.textContent; }).filter(function (t) { return t.length < 60; }).concat(document.title, decodeURIComponent(location.pathname).split('/').pop()); }
  /* data-team gilt vor dem Namen der Seite: zuerst Überschriften, dann Titel, dann Adresse */
  function erkennen(box) {
    var fest = box.getAttribute('data-team'); if (fest) return finde(fest);
    var l = namen();
    for (var i = 0; i < l.length; i++) { var t = finde(l[i]); if (t) return t; }
    return null;
  }
  if (!document.getElementById('fcf-tm-css')) {
    var st = document.createElement('style'); st.id = 'fcf-tm-css';
    st.textContent = [600, 700, 800].map(function (w) { return '@font-face{font-family:"FCF Team";font-weight:' + w + ';font-display:swap;src:url(' + BASIS + 'fonts/montserrat-latin-' + w + '-normal.woff2) format("woff2")}'; }).join('') +
      '.fcf-team{container-type:inline-size;font-family:Lato,Arial,sans-serif;color:#1c1f23;font-size:16px;line-height:1.4;max-width:1140px;margin:0 auto}.fcf-team *{box-sizing:border-box}.fcf-team [hidden]{display:none!important}.fcf-team button{font:inherit;cursor:pointer;margin:0}' +
      '.fcf-tm-r{background:linear-gradient(90deg,rgba(196,10,14,.72),rgba(196,10,14,.25)),#d30d0e url(' + BASIS + 'heimspiele/hintergrund.jpg) 50% 42%/cover;border-radius:16px;overflow:hidden;color:#fff;font-family:"FCF Team",Lato,Arial,sans-serif;padding:22px 28px;display:flex;flex-wrap:wrap;align-items:center;gap:16px 24px}' +
      '.fcf-tm-l{display:flex;align-items:center;gap:20px;flex:1 1 300px;min-width:0}.fcf-tm-l img{height:74px;width:auto;margin:0;flex:none}.fcf-tm-r small{display:block;font-size:14px;font-weight:700;letter-spacing:.5px;color:#fff}.fcf-tm-n{display:block;font-weight:800;font-size:34px;line-height:1.15;margin-top:6px}.fcf-tm-x{display:block;font-weight:800;font-size:23px;line-height:1.2;margin-top:3px;overflow-wrap:break-word;text-wrap:balance}' +
      '.fcf-tm-r.mit{border-radius:16px 16px 0 0}.fcf-tm-s{background:#fff;border:1px solid #e1e4e8;border-top:0;border-radius:0 0 16px 16px;padding:8px 28px;min-height:58px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 22px;font:700 14px "FCF Team",Lato,Arial,sans-serif;color:#4a5058}.fcf-tm-s.ohne{min-height:50px;padding:2px 28px;justify-content:center}.fcf-tm-s a{display:flex;color:inherit;text-decoration:none;min-width:0}.fcf-tm-s img{display:block;height:40px;width:auto;max-width:150px;object-fit:contain;margin:0}.fcf-tm-s b{color:#1c1f23;font-size:15px;overflow-wrap:anywhere}.fcf-tm-s a:hover b{text-decoration:underline}' +
      '.fcf-tm-s button{margin-left:auto;border:0;background:none;color:#b00d10;font:inherit;font-size:15px;padding:10px 0;display:flex;align-items:center;gap:8px;white-space:nowrap}.fcf-tm-s.ohne button{margin:0;padding:10px 16px}.fcf-tm-s button:hover{text-decoration:underline}.fcf-tm-s button[aria-expanded=true] svg{transform:rotate(180deg)}' +
      '.fcf-tm-c{display:flex;flex-wrap:wrap;gap:10px}.fcf-tm-c b{background:#fff;color:#c50c0d;border-radius:8px;padding:9px 15px;font-size:18px;font-weight:800}.fcf-tm-c .ort{color:#111;font-size:15px;font-weight:700;display:flex;align-items:center}.fcf-tm-b{display:flex;flex-wrap:wrap;gap:10px}' +
      '.fcf-tm-r button{display:inline-flex;align-items:center;gap:8px;border:0;background:none;color:#fff;padding:11px 0;font-weight:700;font-size:15px}.fcf-tm-r button:hover{text-decoration:underline}.fcf-team button:focus-visible{outline:3px solid #1c1f23;outline-offset:2px;box-shadow:0 0 0 2px #fff}' +
      '.fcf-tm-c .st{background:#111;color:#fff;font-size:34px;line-height:1.1;padding:6px 18px;font-variant-numeric:tabular-nums}.fcf-tm-c a{display:flex;align-items:center;border-radius:8px;border:2px solid #fff;color:#fff;font-weight:700;font-size:16px;padding:7px 14px;text-decoration:none}.fcf-tm-c a:hover{background:#fff;color:#b00d10}.fcf-tm-c a:focus-visible{outline:3px solid #1c1f23;outline-offset:2px;box-shadow:0 0 0 2px #fff}.fcf-tm-r .li{display:inline-block;background:#111;border-radius:6px;padding:4px 10px}' +
      '.fcf-tm-r:not(.auf) .fcf-tm-n,.fcf-tm-r:not(.auf) .ort,.fcf-tm-r:not(.auf) .fcf-tm-b,.fcf-tm-r:not(.auf) .fcf-tm-d{display:none}' +
      '.fcf-tm-r.auf{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px 40px;padding:34px 38px;align-items:start}.fcf-tm-r.auf.allein{grid-template-columns:minmax(0,1fr)}.fcf-tm-r.auf .fcf-tm-l img{display:none}.fcf-tm-r.auf .fcf-tm-l,.fcf-tm-r.auf .fcf-tm-c,.fcf-tm-r.auf .fcf-tm-b{grid-column:1}.fcf-tm-r.auf .fcf-tm-x{font-weight:600}.fcf-tm-r.auf .fcf-tm-d{grid-column:2;grid-row:1/span 4}.fcf-tm-r.auf:has(.fcf-tm-h) .fcf-tm-d{grid-row:2/span 4}' +
      '.fcf-tm-d{display:grid;gap:10px}.fcf-tm-d div{background:#fff;color:#111;border-radius:10px;padding:10px 16px;display:grid;grid-template-columns:74px minmax(0,1fr);align-items:center;font-size:15px}.fcf-tm-d i{font-style:normal;font-weight:800;font-size:16px;color:#c50c0d}.fcf-tm-d b{font-weight:700;overflow-wrap:anywhere}.fcf-tm-d em{display:block;font-style:normal;font-weight:600;font-size:13px;color:#4a5058}' +
      '.fcf-tm-g{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.fcf-tm-g button{border:1.5px solid #c50c0d;background:#fff;color:#a81a17;border-radius:8px;padding:7px 12px;font-weight:bold}.fcf-tm-g button[aria-pressed=true]{background:#c50c0d;color:#fff}' +
      '.fcf-tm-t{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,322px),1fr));gap:16px;align-items:start;margin-top:16px}.fcf-tm-k{border:1px solid #dfe2e6;border-radius:16px;overflow:hidden;background:#fff}.fcf-tm-k>button{width:100%;border:0;background:#fff;color:#1c1f23;padding:18px 24px;display:flex;justify-content:space-between;align-items:center;font:700 19px "FCF Team",Lato,Arial,sans-serif}.fcf-tm-k>button:hover{background:#f6f7f8}.fcf-tm-k>button:focus-visible{outline-offset:-4px}.fcf-tm-k>button i{font-style:normal;color:#c50c0d;font-size:24px;line-height:1}' +
      '.fcf-tm-p{height:0;overflow:hidden;visibility:hidden;max-width:560px;margin:0 auto}.fcf-tm-k.auf .fcf-tm-p{height:auto;visibility:visible}.fcf-tm-z{overflow:hidden;position:relative}.fcf-tm-z iframe{display:block;width:100%;border:0;filter:grayscale(1)}.fcf-tm-z.kurz:after{content:"";position:absolute;left:0;right:0;bottom:0;height:70px;background:linear-gradient(rgba(255,255,255,0),#fff);pointer-events:none}.fcf-tm-q{padding:14px 24px;margin:0;color:#4a5058}' +
      '.fcf-tm-u{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding:12px 24px 16px}.fcf-tm-u button,.fcf-tm-u a{border:0;background:none;padding:4px 0;color:#b00d10;font:700 15px "FCF Team",Lato,Arial,sans-serif;text-decoration:none}.fcf-tm-u a{color:#4a5058;margin-left:auto}.fcf-tm-u button:hover,.fcf-tm-u a:hover{text-decoration:underline}' +
      '.fcf-tm-a{display:none;margin-top:44px}.fcf-tm-a:has(.fcf-kon-k,.fcf-pat-grid){display:block}.fcf-tm-r[hidden]~.fcf-tm-a:first-of-type{margin-top:0}.fcf-tm-a h2{font:800 30px/1.2 "FCF Team",Lato,Arial,sans-serif;letter-spacing:-.2px;color:#1c1f23;margin:0 0 12px}.fcf-tm-a .fcf-kon-grid{margin-bottom:0}' +
      '.fcf-tm-r .fcf-tm-h{flex:1 0 100%;grid-column:1/-1;margin:2px 0 0;padding:0;font:800 46px/1.1 "FCF Team",Lato,Arial,sans-serif;letter-spacing:-.6px;color:#fff;text-align:left;text-transform:none;overflow-wrap:anywhere}.fcf-tm-r:has(.fcf-tm-h){padding-top:28px;padding-bottom:26px}.fcf-tm-r.fcf-tm-r:has(.fcf-tm-h) .fcf-tm-n{display:none}' +
      '.fcf-tm-v{flex:1 0 100%;grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px 24px}.fcf-tm-v>div{min-width:0}.fcf-tm-v p{margin:8px 0 0;font:700 16px/1.4 "FCF Team",Lato,Arial,sans-serif;color:#fff}.fcf-tm-v ul{list-style:none;display:flex;gap:10px;margin:0;padding:0}.fcf-tm-v li{width:92px;height:92px;margin:0;padding:0;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center}.fcf-tm-v li img{width:78%;height:78%;margin:0;object-fit:contain}.fcf-tm-r:has(.fcf-tm-v) .fcf-tm-l img{display:none}.fcf-tm-r.fcf-tm-r:has(.fcf-tm-v) .ort{display:flex}' +
      '@container (max-width:720px){.fcf-tm-v li{width:78px;height:78px}.fcf-tm-v p{font-size:14px}.fcf-tm-a h2{font-size:25px}.fcf-tm-a .fcf-kon-k{max-width:none}.fcf-tm-r .fcf-tm-h{font-size:32px}.fcf-tm-r{padding:22px 20px}.fcf-tm-l img{height:60px}.fcf-tm-l{gap:14px;flex-basis:100%}.fcf-tm-r.auf{grid-template-columns:minmax(0,1fr);padding:24px 20px}.fcf-tm-r.auf .fcf-tm-d{grid-column:1;grid-row:auto!important;margin-top:6px}.fcf-tm-n{font-size:28px}.fcf-tm-x{font-size:20px}.fcf-tm-s{padding:10px 20px;gap:4px 14px}.fcf-tm-s.ohne{padding:2px 20px}.fcf-tm-s>span{flex:1 1 100%;font-size:12px}.fcf-tm-s img{height:34px;max-width:96px}.fcf-tm-s button{font-size:13px;gap:4px}}';
    document.head.appendChild(st);
  }
  /* Aufräumen der Teamseite. Jede Regel gilt nur auf Seiten mit diesem Widget. Der Abstand liegt auf den Spalten, damit ein Abschnitt ohne sichtbare Spalte keine Höhe hat. */
  function seite() {
    if (document.getElementById('fcf-tm-seite') || !/^\/klub\/[^/]+\/(hold|sider)\/[^/]+\/?$/.test(location.pathname)) return;
    var st = document.createElement('style'), W = '.page_wrapper:has(.fcf-team:not([data-seite=nein])) ', A = W + '.page_section:not(footer) ', K = A + '.content_header ';
    var titel = [K + 'h1', K + 'h2', K + 'h3', K + 'p:first-child:has(+hr)', A + '.team_welcome_message_headline'].join(), innen = [K + 'h1 *', K + 'h2 *', K + 'h3 *', K + 'p:first-child:has(+hr) *'].join();
    st.id = 'fcf-tm-seite';
    st.textContent = W + '.page_section:not(footer){background:#fff!important}' +
      A + '.inner_page_section_wrapper{padding:0!important}' + A + '.row.content>[data-content-id]{padding-top:22px;padding-bottom:22px}' + W + '.page_section:first-child .row.content>[data-content-id]{padding-top:28px}' + W + '.page_section:last-child .row.content>[data-content-id]{padding-bottom:56px}' +
      A + '.content_type_wrapper{padding-top:0!important;padding-bottom:0!important}' + A + '.content_type_element_wrapper{margin-top:0!important}' + A + '.fcf-kon-grid{margin-bottom:0}' +
      titel + '{font:800 30px/1.2 "FCF Team",Lato,Arial,sans-serif!important;letter-spacing:-.2px;color:#1c1f23!important;margin:0 0 12px!important;text-align:left!important}' + innen + '{font:inherit!important;color:inherit!important}' +
      /* leeres Titelfeld, Linie unter dem Titel */
      A + '.content_header[data-fcf=leer],' + K + 'p:first-child:has(+hr) br,' + K + 'p:first-child+hr{display:none!important}' +
      /* Platzhalter der Webseite («Derzeit ist kein Bild verfügbar», beim Bearbeiten bleiben sie sichtbar) und Sponsoren ohne Titel und ohne Logo */
      A + '[data-content-id]:has(.placeholder_wrapper):not(:has([class^=fcf-],.editing)),' + A + '[data-content-id]:has(.fcf-sponsoren):not(:has(.fcf-sponsoren img)):has(.content_header[data-fcf=leer]){display:none!important}' +
      /* Titel der Seite: im Band, sonst ruhig auf Weiss */
      W + '.hero_section{background:#fff!important}' + W + '.hero_section .content_type_wrapper{padding:22px 10px 0!important}' + W + '.hero_section h1{font:800 46px/1.1 "FCF Team",Lato,Arial,sans-serif!important;letter-spacing:-.6px;text-align:left!important}' + W + '.hero_section h1,' + W + '.hero_section h1 *{color:#1c1f23!important;font:inherit;text-align:left!important}' +
      '.page_wrapper:has(.fcf-tm-h) .hero_section{display:none!important}' +
      '@media (max-width:640px){' + A + '.row.content>[data-content-id]{padding-top:16px;padding-bottom:16px}' + A + '.fcf-kon-k{max-width:none}' + titel + '{font-size:25px!important}' + W + '.hero_section h1{font-size:32px!important}}';
    document.head.appendChild(st);
    /* Ein leeres Titelfeld enthält oft nur einen Umbruch, das erkennt CSS nicht. Mehrmals, weil die Webseite nach dem Laden nochmals zeichnet. */
    function leere() { Array.prototype.forEach.call(document.querySelectorAll('.page_section .content_header'), function (h) { if (h.textContent.trim() || h.querySelector('img')) h.removeAttribute('data-fcf'); else h.setAttribute('data-fcf', 'leer'); }); }
    leere(); [500, 1500, 4000].forEach(function (z) { setTimeout(leere, z); });
  }
  /* Name der Seite fürs Band, nur wenn das Widget im ersten Abschnitt steht */
  function seitenTitel(box) {
    var h = document.querySelector('.hero_section h1'), a = box.closest('.page_section');
    if (!document.getElementById('fcf-tm-seite') || box.getAttribute('data-seite') === 'nein' || !h || !a || a !== document.querySelector('.page_sections>.page_section')) return '';
    var n = h.textContent.replace(/\s+/g, ' ').trim().replace(/^FCF (?=\S)/, ''); return n ? '<h1 class="fcf-tm-h">' + esc(n) + '</h1>' : '';
  }
  /* Band einer Gruppierung: unter dem Titel die Vereine, rechts ihre Logos */
  function vereine(t, titel) {
    var l = GRUPPEN[t.id]; if (!l) return titel;
    var n = l.map(function (v) { return esc(v[0]).replace(/ /g, '\u00a0'); });
    return '<div class="fcf-tm-v"><div>' + titel + '<p>' + n.slice(0, -1).join(', ') + ' und ' + n[n.length - 1] + '</p></div><ul aria-hidden="true">' + l.map(function (v) { return '<li><img src="' + BASIS + v[1] + '" alt=""></li>'; }).join('') + '</ul></div>';
  }
  function lade(datei, da) { return new Promise(function (ok, err) { if (da()) return ok(); var s = document.createElement('script'); s.charset = 'utf-8'; s.src = BASIS + datei; s.onload = ok; s.onerror = err; document.head.appendChild(s); }); }
  /* Mannschaft, die der Name der Seite genau nennt («Junioren E b») */
  function benannt(nr) { return nr.filter(function (n) { return NAMEN[n.trim()]; }); }
  function genaue(t, nr) { return nr.filter(function (n) { return NAMEN[n] && (' ' + t.name + ' ').indexOf(' ' + norm(NAMEN[n]) + ' ') >= 0; }); }
  function klein(iso, monat) { var d = new Date(iso + 'T12:00:00'); return monat ? d.toLocaleDateString('de-CH', {weekday: 'short'}).replace('.', '') + ' ' + d.toLocaleDateString('de-CH', {day: 'numeric', month: 'long'}) : iso.slice(8) + '.' + iso.slice(5, 7) + '.'; }
  function zeit(s) { return s.anstoss === 'offen' ? 'Zeit offen' : s.anstoss; }
  function sicher(u) { u = String(u || '').trim(); if (u && !/^https?:\/\//i.test(u)) u = /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(u) ? 'https://' + u : ''; return u; }
  function sponsor(s) {
    var u = sicher(s.webseite), src = /^https:/i.test(s.logo || '') ? s.logo : s.bild ? s.bild.src : '', name = esc(s.firma);
    return '<a' + (u ? ' href="' + esc(u) + '" target="_blank" rel="noopener"' : '') + '>' + (src ? '<img src="' + esc(src) + '" alt="' + name + '" referrerpolicy="no-referrer">' : '<b>' + name + '</b>') + '</a>';
  }
  /* Weisse Zeile unter dem Band: links die Teamsponsoren, rechts der Knopf für die weiteren Spiele. Ohne beides keine Zeile. */
  function zeile(el, sp, knopf) {
    if (!sp.length && !knopf) return null;
    var z = document.createElement('div'); z.className = 'fcf-tm-s' + (sp.length ? '' : ' ohne');
    z.innerHTML = (sp.length ? '<span>' + (sp.length > 1 ? 'Teamsponsoren' : 'Teamsponsor') + '</span>' + sp.map(sponsor).join('') : '') +
      (knopf ? '<button type="button"><span></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg></button>' : '');
    Array.prototype.forEach.call(z.querySelectorAll('img'), function (i) { i.onerror = function () { var b = document.createElement('b'); b.textContent = i.alt; i.parentNode.replaceChild(b, i); }; });
    el.classList.add('mit'); el.parentNode.insertBefore(z, el.nextSibling); return z.querySelector('button');
  }
  /* Spiel vom Trainer für die nächsten 7 Tage, nur wenn die Elternseite eingeschaltet ist. Fehlt es oder antwortet die Datenbank nicht, bleibt das Band wie ohne. Vergangene Spiele nur mit Resultat. */
  function holeProgramm(t) {
    var t0 = Date.now();
    return fetch(SB + '/rest/v1/rpc/au_widget', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({team: t.id})}).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return d && d.spiele[0] ? {spiel: d.spiele[0].spiel, ab: d.jetzt - (t0 + Date.now()) / 2} : null; });
  }
  function programm(t) {
    if (!t.id) return Promise.resolve(null);
    return holeProgramm(t).then(function (m) { return m && lade('eltern/ansicht.js', function () { return window.FCFE; }).then(function () { return m.spiel.datum < heute(m) && !(m.spiel.tore && FCFE.lage(m.spiel, m.ab)) ? null : m; }); }).catch(function () { return null; });
  }
  function heute(m) { return new Date(Date.now() + m.ab).toLocaleDateString('sv-SE', {timeZone: 'Europe/Zurich'}); }
  /* Zeile über dem Namen und die weissen Felder. Am Spieltag läuft hier der Stand mit, solange die Seite offen ist. */
  function kopf(el, t, m, titel, wann, ort) {
    var small = el.querySelector('small'), c = el.querySelector('.fcf-tm-c'), alt;
    function male() {
      var s = m && m.spiel, l = s && s.tore && FCFE.lage(s, m.ab), an = l && FCFE.laeuft(s, m.ab), st = l && FCFE.stand(s);
      var a = l ? (s.datum < heute(m) ? 'LETZTES SPIEL' : '<span class="li">' + (an ? '● LIVE, ' : '') + esc(l) + '</span>') : esc(titel);
      var b = (l ? '<b class="st">' + st[0] + ':' + st[1] + '</b>' : wann) + ort + (s && (s.raus || l) ? '<a href="' + BASIS + 'eltern/?t=' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">' + (an ? 'Live verfolgen' : 'Matchprogramm') + ' ›</a>' : '');
      if (alt !== a + b) { alt = a + b; small.innerHTML = a; c.innerHTML = b; }
    }
    male(); if (!m || m.spiel.datum !== heute(m)) return;
    setInterval(male, 1000);
    (function nochmals() { setTimeout(function () { holeProgramm(t).then(function (n) { if (n && n.spiel.id === m.spiel.id) m = n; }).catch(function () {}).then(nochmals); }, document.hidden ? 600000 : FCFE.laeuft(m.spiel, m.ab) ? 30000 : 120000); })();
  }
  /* Rotes Band mit dem nächsten Spiel, daheim oder auswärts. «Weitere Spiele» klappt es auf, mit Ort und den Spielen danach. */
  function spiel(el, t, gross, oben) {
    var name = t.plan || (genaue(t, t.nr.split(','))[0] ? NAMEN[genaue(t, t.nr.split(','))[0]] : (benannt(t.nr.split(','))[0] ? NAMEN[benannt(t.nr.split(','))[0]].replace(/ a$/, '') : 'FC Frauenfeld')), logo = '<img src="' + BASIS + 'logo.png" alt="">';
    function leer(text) { el.innerHTML = oben + '<div class="fcf-tm-l">' + logo + '<div>' + (oben ? '' : '<small>' + esc(name) + '</small>') + '<span class="fcf-tm-x">' + text + '</span></div></div>'; el.hidden = false; }
    function helfer() { return lade('heimspiele-widget.js', function () { return window.fcfHeimspiele; }); }
    function sponsoren() { var H = window.fcfHeimspiele; return t.id && H.sponsoren ? H.sponsoren([t.id]) : Promise.resolve([]); }
    var plan = t.plan ? fetch(SB + '/functions/v1/heimspiele').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }) : Promise.resolve({});
    Promise.all([plan, programm(t)]).then(function (y) {
      var l = (y[0].naechste || []).filter(function (x) { return x.team === t.plan || kern(x.team) === kern(t.plan || '-'); }), s = l[0], m = y[1], eigen = false;
      /* Spiel vom Trainer: am gleichen Tag ist es das Spiel aus dem Spielplan, früher kommt es davor (Testspiel, Turnier, Spiel von gestern) */
      if (m && s && m.spiel.datum > s.datum) m = null;
      if (m && !(s && s.datum === m.spiel.datum)) { eigen = true; s = {team: name, datum: m.spiel.datum, anstoss: m.spiel.zeit || 'offen', gegner: m.spiel.gegner, ort: m.spiel.ort}; l = [s].concat(l); }
      if (!s && !t.plan) return leer('Alle Spiele im Matchcenter'); if (!s) { leer('Zurzeit kein Spiel eingetragen'); return helfer().then(sponsoren).then(function (sp) { zeile(el, sp); }).catch(function () {}); }
      return helfer().then(function () { return Promise.all([eigen ? null : window.fcfHeimspiele.bilder([s], [t.id]), sponsoren()]); }).then(function (z) {
        var b = z[0], H = window.fcfHeimspiele, teilen = b && H.kannTeilen(b), wo = eigen ? s.ort : H.ort(s), dann = l.slice(1, 4);
        el.innerHTML = oben + '<div class="fcf-tm-l">' + logo + '<div><small></small><b class="fcf-tm-n">' + esc(s.team) + '</b><span class="fcf-tm-x">' + esc(H.gegner(s).replace(/ (\S{1,3})$/, '\u00a0$1')) + '</span></div></div>' +
          '<div class="fcf-tm-c"></div>' +
          (eigen ? '' : '<div class="fcf-tm-b"><button type="button" class="wa" title="' + (teilen ? 'Im WhatsApp-Status teilen' : 'Bild speichern') + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7.5 7 12 2.8 16.5 7M5 12v8h14v-8"/></svg>Bild für WhatsApp</button></div>') +
          (dann.length ? '<div class="fcf-tm-d"><small>DANACH</small>' + dann.map(function (x) { return '<div><i>' + klein(x.datum) + '</i><span><b>' + esc(H.gegner(x)) + '</b><em>' + esc(zeit(x) + ', ' + (x.heim ? 'Heimspiel' + (x.partner ? ', ' + H.ort(x) : '') : 'auswärts, ' + H.ort(x))) + '</em></span></div>'; }).join('') + '</div>' : '');
        kopf(el, t, m, eigen ? 'NÄCHSTES SPIEL' : s.heim ? 'NÄCHSTES HEIMSPIEL' : 'NÄCHSTES AUSWÄRTSSPIEL', '<b>' + esc(klein(s.datum, true)) + '</b><b>' + esc(zeit(s)) + '</b>', wo ? '<b class="ort">' + esc(wo) + '</b>' : '');
        var wa = el.querySelector('.wa'), k = zeile(el, z[1], true);
        function stelle(auf) { el.className = 'fcf-tm-r mit' + (auf ? ' auf' : '') + (dann.length ? '' : ' allein'); k.firstChild.textContent = auf ? 'Weniger' : dann.length ? 'Weitere Spiele' : 'Details'; k.setAttribute('aria-expanded', auf); }
        if (wa) wa.onclick = function () { if (teilen) H.teile(b); else H.laden(b); }; k.onclick = function () { stelle(!el.classList.contains('auf')); }; stelle(gross); el.hidden = false;
      });
    }).catch(function () { leer('Alle Spiele im Matchcenter'); });
  }
  /* Offizielles Widget von football.ch. Es meldet seine Höhe per Nachricht. Namen und Ablauf (_fcfLayout, _fcfFull, _fcfGot) sind gleich wie im bisherigen Einbau, damit beide auf derselben Seite laufen. */
  function rahmen() { return Array.prototype.slice.call(document.querySelectorAll('iframe[src*="widget.football.ch"]')); }
  function ordnen() { rahmen().forEach(function (f) { if (f._fcfLayout) f._fcfLayout(); }); }
  var KURZ = 430;   // Höhe in px, bis «Alles anzeigen» getippt wird
  function verband(el, t, nr, art, titel, beide) {
    var klub = KLUBS[t.verein], ganz = false;
    el.innerHTML = '<div class="fcf-tm-z"></div><p class="fcf-tm-q" hidden>Zurzeit keine Spiele oder Ranglisten erfasst.</p><div class="fcf-tm-u"><button type="button">Alles anzeigen</button><a target="_blank" rel="noopener" href="' + esc(klub.mc + '&t=' + nr + '&a=' + art) + '">Matchcenter ↗</a></div>';
    var z = el.querySelector('.fcf-tm-z'), leer = el.querySelector('.fcf-tm-q'), mehr = el.querySelector('button'), f = document.createElement('iframe');
    f.title = titel + ' ' + (NAMEN[nr] || ''); f.setAttribute('scrolling', 'no'); f._fcfFull = 1550;
    f._fcfLayout = function () {
      var w = z.clientWidth, ab = w >= 320 && w < 576 ? Math.max(0, Math.round(klub.kopf(w))) : 0, rest = f._fcfFull - ab;
      /* Das Resultate-Widget zeigt unten auch die Rangliste: so weit abschneiden, wie das reine Ranglisten-Widget hoch ist */
      if (art === 'trr' && beide) { var p = rahmen().filter(function (x) { return x.src.indexOf('/t-' + nr + '/a-tra/') > 0; })[0]; if (p && p._fcfGot && f._fcfGot) rest = Math.max(0, f._fcfFull - p._fcfFull + 25); }
      var nichts = ab > 0 && rest < 160, lang = !nichts && rest > KURZ + 60;
      leer.hidden = !nichts; mehr.hidden = !lang; z.className = 'fcf-tm-z' + (lang && !ganz ? ' kurz' : '');
      f.style.height = f._fcfFull + 'px'; f.style.marginTop = -ab + 'px'; z.style.height = (nichts ? 0 : lang && !ganz ? KURZ : rest) + 'px';
    };
    mehr.onclick = function () { ganz = !ganz; mehr.textContent = ganz ? 'Weniger anzeigen' : 'Alles anzeigen'; f._fcfLayout(); if (!ganz) el.parentNode.scrollIntoView({block: 'nearest'}); };
    f.src = 'https://widget.football.ch/Widgets.aspx/v-' + t.verein + '/t-' + nr + '/a-' + art + '/'; f.className = 'sfvFullHeight'; z.appendChild(f); f._fcfLayout();
    /* Standard-Skript des Verbands wie im bisherigen Einbau. Die Höhe setzt danach nur noch _fcfLayout. */
    var sk = document.createElement('script'); sk.src = 'https://widget.football.ch/portaldata/30/scripts/sfvVereinWidget.js'; sk.onload = sk.onerror = function () { f.classList.remove('sfvFullHeight'); f._fcfLayout(); }; document.head.appendChild(sk);
    if (window.ResizeObserver) { var alt = 0; new ResizeObserver(function () { if (z.clientWidth !== alt) { alt = z.clientWidth; f._fcfLayout(); } }).observe(z); }
  }
  function hoehen() {
    if (window._fcfSfvListener) return; window._fcfSfvListener = true;
    window.addEventListener('message', function (e) {
      if (!e.data || !(Number(e.data.height) > 0)) return;
      rahmen().forEach(function (f) { if (f.contentWindow === e.source && f._fcfLayout) { f._fcfFull = Number(e.data.height); f._fcfGot = true; } }); ordnen();
    });
    window.addEventListener('resize', ordnen);
  }
  /* Resultate und Rangliste. Hat das Team mehrere Mannschaften (z. B. Junioren E), wählt man oben die Mannschaft, ausser der Name der Seite nennt sie schon («Junioren E b»). */
  function tabellen(box, t, res, rang, gross) {
    var nr = t.nr.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return /^\d+$/.test(x); }), genau = genaue(t, nr);
    if (genau.length === 1) nr = genau;
    nr = benannt(nr).concat(nr.filter(function (x) { return !NAMEN[x]; }));   // Nummern ohne Namen zuletzt, sie heissen «Mannschaft 5»
    if (!nr.length || !(res || rang)) return; hoehen();
    var g = box.querySelector('.fcf-tm-g'), jetzt = nr[0], da = false, l = [[res, 'trr', 'Resultate'], [rang, 'tra', 'Rangliste']].filter(function (x) { return x[0]; });
    /* Beide zusammen laden, auch wenn nur eine Tabelle offen ist: die Höhe der Resultate hängt von der Rangliste ab */
    function malen() {
      da = true; l.forEach(function (x) { verband(x[0].querySelector('.fcf-tm-p'), t, jetzt, x[1], x[2], l.length > 1); });
      if (nr.length > 1) { g.hidden = false; g.innerHTML = nr.map(function (x, i) { return '<button type="button" aria-pressed="' + (x === jetzt) + '" data-nr="' + x + '">' + esc(NAMEN[x] || 'Mannschaft ' + (i + 1)) + '</button>'; }).join(''); }
    }
    g.onclick = function (e) { var b = e.target.closest('[data-nr]'); if (b) { jetzt = b.getAttribute('data-nr'); malen(); } };
    l.forEach(function (x) {
      x[0].innerHTML = '<button type="button">' + x[2] + '<i aria-hidden="true"></i></button><div class="fcf-tm-p"></div>'; x[0].hidden = false; var b = x[0].firstChild;
      function stelle(auf) { x[0].className = 'fcf-tm-k' + (auf ? ' auf' : ''); b.setAttribute('aria-expanded', auf); b.lastChild.textContent = auf ? '−' : '+'; if (auf && !da) malen(); }
      b.onclick = function () { stelle(!x[0].classList.contains('auf')); }; stelle(false); x.push(stelle);
    });
    if (gross) l.forEach(function (x) { x[3](true); });
  }
  function kontakte(team) {
    return fetch(SB + '/rest/v1/rpc/kontakte_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({ansicht: 'trainer', team: team})}).then(function (r) { return r.ok ? r.json() : []; });
  }
  function nummern(t) {
    if (!t.id) return Promise.resolve();
    return kontakte(t.id).then(function (l) { if (l[0] && l[0].sfv) t.nr = l[0].sfv; }).catch(function () {});
  }
  /* Neues Team, das oben in TEAMS noch nicht steht: am Namen in FCF Staff suchen. Verglichen wird ohne «FCF», «Gr.» und Leerzeichen («FCF FF20» = «Juniorinnen FF20»). Nur bei genau einem Treffer. */
  function kern(s) { return norm(s).replace(/\b(fcf|fc|gr|juniorinnen|junioren)\b/g, '').replace(/ /g, ''); }
  function suchen(box) {
    var fest = box.getAttribute('data-team'), n = (fest ? [fest] : namen()).map(kern).filter(Boolean);
    return kontakte('').then(function (l) {
      for (var i = 0; i < n.length; i++) {
        var treffer = {}; l.forEach(function (k) { if (kern(k.team_name) === n[i]) treffer[k.team_id] = k; });
        var ids = Object.keys(treffer); if (ids.length === 1) { var k = treffer[ids[0]]; return {name: norm(k.team_name), id: k.team_id, plan: k.team_name, nr: k.sfv || '', verein: VEREIN}; }
      }
      return null;
    }).catch(function () { return null; });
  }
  /* Staff und Patronate des Teams (data-zeigt="staff patronate"), ohne dass man im Einbau-Text ein Kürzel ändern muss. Ohne Einträge bleibt der Abschnitt weg. */
  function abschnitt(box, titel, klasse, datei, attribute) {
    var d = document.createElement('div'), e = document.createElement('div'); d.className = 'fcf-tm-a'; d.innerHTML = '<h2>' + titel + '</h2>';
    e.className = klasse; Object.keys(attribute).forEach(function (a) { e.setAttribute(a, attribute[a]); }); d.appendChild(e); box.appendChild(d);
    lade(datei, function () { return false; }).catch(function () {});
  }
  function start(box) {
    if (box.getAttribute('data-fertig')) return; box.setAttribute('data-fertig', '1');
    var t = erkennen(box); if (t) zeigen(box, t); else suchen(box).then(function (x) { zeigen(box, x); });
  }
  function zeigen(box, t) {
    var zeigt = (box.getAttribute('data-zeigt') || 'spiel resultate rangliste').split(/[\s,]+/);
    if (!t) { box.innerHTML = '<p>Team nicht erkannt. Bitte der Seite den Namen des Teams geben oder im Einbau-Text das Team nennen, zum Beispiel data-team="Juniorinnen FF-17".</p>'; return; }
    seite(); var gross = box.getAttribute('data-ansicht') === 'gross', hat = function (x) { return zeigt.indexOf(x) >= 0; };
    box.innerHTML = '<div class="fcf-tm-r" hidden></div><div data-training hidden></div><div class="fcf-tm-g" role="group" aria-label="Mannschaft wählen" hidden></div><div class="fcf-tm-t"><div class="fcf-tm-k" hidden></div><div class="fcf-tm-k" hidden></div></div><div data-berichte hidden></div>';
    var k = box.querySelectorAll('.fcf-tm-k');
    if (hat('spiel')) {
      var oben = vereine(t, seitenTitel(box)); if (oben) { box.firstChild.innerHTML = oben; box.firstChild.hidden = false; }
      spiel(box.firstChild, t, gross, oben);
      if (t.id) lade('trainings-widget.js', function () { return window.fcfTraining; }).then(function () { fcfTraining.zeile(box.querySelector('[data-training]'), t.id); }).catch(function () {});
      if (t.id && !document.querySelector('.fcf-news')) lade('bericht/ansicht.js', function () { return window.FCFB; }).then(function () { return FCFB.news(box.querySelector('[data-berichte]'), t.id); }).catch(function () {});
    }
    if (hat('resultate') || hat('rangliste')) nummern(t).then(function () { tabellen(box, t, hat('resultate') && k[0], hat('rangliste') && k[1], gross); });
    if (hat('staff') && t.id) abschnitt(box, 'Staff', 'fcf-kontakte', 'kontakte-widget.js', {'data-team': t.id, 'data-kontakt': 'nein'});
    if (hat('patronate') && t.id) abschnitt(box, 'Patronate', 'fcf-patronate', 'patronate-widget.js', {'data-team': t.id, 'data-kontakt': 'sponsoring@fcf.ch', 'data-intro': 'Herzlichen Dank an alle, die unser Team mit einem Patronat unterstützen.'});
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-team'), start); }
  window.fcfTeamWidget = alle;
  /* Für news-widget.js: Kürzel des Teams dieser Seite, leer wenn es keine Teamseite ist */
  alle.team = function (box) { var t = erkennen(box); return (t ? Promise.resolve(t) : suchen(box)).then(function (x) { return x && x.id || ''; }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
