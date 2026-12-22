/* FCF Team-Widget für die Teamseiten der Vereins-Webseite (Holdsport): nächstes Spiel mit Bild für den WhatsApp-Status, Resultate und Rangliste.
   Einbinden, auf jeder Teamseite genau gleich:
   <div class="fcf-team"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/team-widget.js"></script>
   Das Team wird am Namen der Seite erkannt (Titel «FCF FF17», «Frauen 2. Liga», «Herren 1. Mannschaft» …). Eine kopierte Teamseite muss also nur umbenannt werden.
   data-team = Team in Worten, falls der Name der Seite nicht passt, z. B. data-team="Juniorinnen FF-17".
   data-zeigt = Auswahl aus «spiel resultate rangliste» (Standard: alle drei).
   Spiele: Edge Function heimspiele (Feld naechste). Resultate und Rangliste: offizielle Widgets von football.ch, Teamnummern aus FCF Staff (Kontakte Webseite), sonst aus TEAMS. */
(function () {
  if (window.fcfTeamWidget) return window.fcfTeamWidget();
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', VEREIN = 1784, RED = '#d9232e';
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  /* [Muster für den Seitennamen, Team in FCF Staff, Name im Vereinsspielplan, Teamnummern football.ch, Vereinsnummer]. Das erste passende Muster gilt. */
  var TEAMS = [
    [/\bff ?17\b/, 'FF17', 'Juniorinnen FF-17', '57961'], [/\bff ?14\b/, 'FF14', 'Juniorinnen FF-14', '74757'], [/\bff ?11\b/, 'FF11', 'Juniorinnen FF-11', '51477'], [/\bff ?9\b/, '', '', '73814'], [/\binklusion/, '', '', '78279'],
    [/\bfrauen\b.*\b4 liga\b/, '', '', '70240', 1472],   // Gruppierung, läuft beim Verband unter dem Partnerverein
    [/\bfrauen\b.*\b(2 liga|1 mannschaft)\b|\b1 mannschaft frauen\b/, 'DAMEN1', 'Frauen 1. Mannschaft', '51475'],
    [/\bsenioren 30\b/, 'S30', 'Senioren 30+', '40516'], [/\bsenioren 40\b/, 'S40', 'Senioren 40+', '40517'], [/\bsenioren 50\b/, 'S50', 'Senioren 50+', '55320'],
    [/\b(yl ?a|youth league a|junioren a)\b/, 'A-Prom', 'Youth League A', '72451,78195'], [/\b(yl ?b|youth league b)\b/, 'YLB', 'Youth League B', '40519'], [/\b(yl ?c|youth league c)\b/, 'YLC', 'Youth League C', '40522'],
    [/\bjunioren bb?\b/, 'B1', 'Junioren Bb', '62752'], [/\bjunioren cb?\b/, 'C1', 'Junioren Cb', '40524'],
    [/\bjunioren (da|d promotion|d 9 a)\b/, 'D-Prom', 'Junioren Da', '40527'], [/\bjunioren (db|d 9( ?er)?)\b/, 'D9b', 'Junioren Db', '40528,74756'], [/\bjunioren d 7( ?er)?\b/, 'D7', '', '40526,74898,42164'],
    [/\bjunioren e\b/, 'E', '', '40529,40531,40532,40530'], [/\bjunioren f\b/, 'F', '', '71636,40533,40534,43770,57959'], [/\bjunioren g\b/, 'G', '', '60520,71431,71432'],
    [/\bherren\b.*\b(2a|4 liga a|2 mannschaft)\b/, 'H2', 'Herren 2a', '40515'], [/\bherren\b.*\b(2b|4 liga b|3 mannschaft)\b/, 'H3', 'Herren 2b', '40514'],
    [/\bherren\b.*\b1 mannschaft\b|\b1 mannschaft\b/, 'H1', 'Herren 1. Mannschaft', '40509']];
  /* Verbandsseite und Höhe des Kopfs im Widget (Banner des Verbands) je Breite, gleich wie im bisherigen Einbau vom 14.12.2026, gültig für 320 bis 575 px */
  var KLUBS = {1784: {mc: 'https://matchcenter.ofv.swiss/default.aspx?oid=9&lng=1&v=1784', kopf: function (w) { return .44 * w - 4; }}, 1472: {mc: 'https://matchcenter.fvrz.ch/default.aspx?oid=11&lng=1&v=1472', kopf: function (w) { return .334 * w + 20.5; }}};
  var NAMEN = {40509: 'Herren 1. Mannschaft', 40515: 'Herren 2a', 40514: 'Herren 2b', 51475: 'Frauen 2. Liga', 70240: 'Frauen 4. Liga', 72451: 'Youth League A', 78195: 'Youth League A Futsal', 40519: 'Youth League B', 40522: 'Youth League C', 62752: 'Junioren Bb', 40524: 'Junioren Cb', 40527: 'Junioren Da', 40528: 'Junioren Db', 74756: 'Junioren Dc', 40526: 'Junioren D-7 a', 42164: 'Junioren D-7 b', 74898: 'Junioren D-7 c',
    57961: 'Juniorinnen FF-17', 74757: 'Juniorinnen FF-14', 51477: 'Juniorinnen FF-11', 73814: 'Juniorinnen FF-9', 40529: 'Junioren E a', 40531: 'Junioren E b', 40532: 'Junioren E c', 40530: 'Junioren E d', 40533: 'Junioren F a', 40534: 'Junioren F b', 43770: 'Junioren F c', 57959: 'Junioren F d', 60520: 'Junioren G a', 71431: 'Junioren G b', 71432: 'Junioren G c', 40516: 'Senioren 30+', 40517: 'Senioren 40+', 55320: 'Senioren 50+', 78279: 'Inklusionsteam'};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function norm(s) { return String(s || '').toLowerCase().replace(/frauenfeld/g, ' ').replace(/[^a-z0-9äöü]+/g, ' ').trim(); }
  function finde(name) { var n = norm(name); for (var i = 0; n && i < TEAMS.length; i++) if (TEAMS[i][0].test(n)) return {name: n, id: TEAMS[i][1], plan: TEAMS[i][2], nr: TEAMS[i][3], verein: TEAMS[i][4] || VEREIN}; return null; }
  /* data-team gilt vor dem Namen der Seite: zuerst Überschriften, dann Titel, dann Adresse */
  function erkennen(box) {
    var fest = box.getAttribute('data-team'); if (fest) return finde(fest);
    var l = Array.prototype.map.call(document.querySelectorAll('h1'), function (h) { return h.textContent; }).filter(function (t) { return t.length < 60; }).concat(document.title, decodeURIComponent(location.pathname).split('/').pop());
    for (var i = 0; i < l.length; i++) { var t = finde(l[i]); if (t) return t; }
    return null;
  }
  if (!document.getElementById('fcf-tm-css')) {
    var st = document.createElement('style'); st.id = 'fcf-tm-css';
    st.textContent = '.fcf-team{font-family:Lato,Arial,sans-serif;color:#1c1f23;font-size:16px;line-height:1.45;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:24px;align-items:start}.fcf-team *{box-sizing:border-box}' +
      '.fcf-tm-k{background:#fff;border-radius:10px;border-top:5px solid ' + RED + ';box-shadow:0 3px 12px rgba(0,0,0,.12);overflow:hidden}.fcf-tm-h{padding:14px 20px;border-bottom:1px solid #eceef1}.fcf-tm-h small{display:block;font-size:13px;letter-spacing:1px;color:#5f6670}.fcf-tm-h b{font-size:20px;line-height:1.25}' +
      '.fcf-tm-c{padding:18px 20px 20px}.fcf-tm-s{display:flex;gap:16px;align-items:flex-start}.fcf-tm-s img{width:124px;height:auto;flex:none;border-radius:8px;margin:0}.fcf-tm-s b{display:block;font-size:18px}.fcf-tm-s span{display:block;color:#4a5058;margin-top:6px}' +
      '.fcf-team button{font:inherit;cursor:pointer}.fcf-tm-t{display:block;width:100%;margin-top:16px;border:0;border-radius:8px;padding:13px 16px;background:#1a7340;color:#fff;font-weight:bold!important}.fcf-tm-t:hover{background:#145c33}.fcf-team button:focus-visible{outline:3px solid #1c1f23;outline-offset:2px}.fcf-tm-p{font-size:14px;color:#4a5058;margin:8px 0 0}' +
      '.fcf-tm-g[hidden]{display:none}.fcf-tm-g:not([hidden]){display:flex;flex-wrap:wrap;gap:6px;margin:0 0 -10px}.fcf-tm-g button{border:1.5px solid ' + RED + ';background:#fff;color:#a81a17;border-radius:6px;padding:7px 12px;font-weight:bold}.fcf-tm-g button[aria-pressed=true]{background:' + RED + ';color:#fff}' +
      '.fcf-tm-g{grid-column:1/-1}.fcf-tm-k{max-width:560px;width:100%}.fcf-tm-k[hidden]{display:none}.fcf-tm-v{display:flex;justify-content:space-between;align-items:center;gap:8px}.fcf-tm-v a{font-size:14px;color:#c01c26;text-decoration:none;white-space:nowrap}.fcf-tm-v a:hover{text-decoration:underline}.fcf-tm-z{overflow:hidden}.fcf-tm-z iframe{display:block;width:100%;border:0}.fcf-tm-l{padding:16px 20px;color:#4a5058;margin:0}';
    document.head.appendChild(st);
  }
  function lade(datei, da) { return new Promise(function (ok, err) { if (da()) return ok(); var s = document.createElement('script'); s.src = BASIS + datei; s.onload = ok; s.onerror = err; document.head.appendChild(s); }); }
  /* Nächstes Spiel des Teams, daheim oder auswärts. Ohne Spiel fehlt die Karte. */
  function spiel(el, t) {
    if (!t.plan) return Promise.resolve();
    return fetch(SB + '/functions/v1/heimspiele').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      var s = (d.naechste || []).filter(function (x) { return x.team === t.plan; })[0]; if (!s) return;
      return lade('heimspiele-widget.js', function () { return window.fcfHeimspiele; }).then(function () { return window.fcfHeimspiele.bilder([s]); }).then(function (b) {
        var H = window.fcfHeimspiele, teilen = H.kannTeilen(b), tag = new Date(s.datum + 'T12:00:00').toLocaleDateString('de-CH', {weekday: 'long', day: 'numeric', month: 'long'});
        el.innerHTML = '<div class="fcf-tm-h"><small>NÄCHSTES SPIEL</small><b>' + esc(s.team) + '</b></div><div class="fcf-tm-c"><div class="fcf-tm-s"><img src="' + b[0].url + '" width="1080" height="1920" alt=""><div><b>' + esc(tag) + '</b><b>' + (s.anstoss === 'offen' ? 'Zeit noch offen' : esc(s.anstoss) + ' Uhr') + '</b><span>' + esc(H.gegner(s)) + '</span><span>' + (s.heim ? 'Heimspiel' : 'Auswärtsspiel') + '<br>' + esc(H.ort(s)) + '</span></div></div>' +
          '<button type="button" class="fcf-tm-t">' + (teilen ? 'Im WhatsApp-Status teilen' : 'Bild für den WhatsApp-Status speichern') + '</button>' + (teilen ? '<p class="fcf-tm-p">Im Menü «Mein Status» wählen und senden.</p>' : '') + '</div>';
        el.querySelector('button').onclick = function () { if (teilen) H.teile(b); else H.laden(b); }; el.hidden = false;
      });
    }).catch(function () {});
  }
  /* Offizielles Widget von football.ch. Es meldet seine Höhe per Nachricht. Namen und Ablauf (_fcfLayout, _fcfFull, _fcfGot) sind gleich wie im bisherigen Einbau, damit beide auf derselben Seite laufen. */
  function rahmen() { return Array.prototype.slice.call(document.querySelectorAll('iframe[src*="widget.football.ch"]')); }
  function ordnen() { rahmen().forEach(function (f) { if (f._fcfLayout) f._fcfLayout(); }); }
  function verband(el, t, nr, art, titel, beide) {
    var klub = KLUBS[t.verein];
    el.innerHTML = '<div class="fcf-tm-h fcf-tm-v"><div><small>' + titel.toUpperCase() + '</small><b>' + esc(NAMEN[nr] || 'Team ' + nr) + '</b></div><a target="_blank" rel="noopener" href="' + esc(klub.mc + '&t=' + nr + '&a=' + art) + '">Matchcenter ↗</a></div><div class="fcf-tm-z"></div><p class="fcf-tm-l" hidden>Zurzeit keine Spiele oder Ranglisten erfasst. Details im Matchcenter.</p>';
    var z = el.querySelector('.fcf-tm-z'), leer = el.querySelector('.fcf-tm-l'), f = document.createElement('iframe');
    f.title = titel + ' ' + (NAMEN[nr] || ''); f.setAttribute('scrolling', 'no'); f._fcfFull = 1550;
    f._fcfLayout = function () {
      var w = z.clientWidth, ab = w >= 320 && w < 576 ? Math.max(0, Math.round(klub.kopf(w))) : 0, rest = f._fcfFull - ab;
      /* Das Resultate-Widget zeigt unten auch die Rangliste: so weit abschneiden, wie das reine Ranglisten-Widget hoch ist */
      if (art === 'trr' && beide) { var p = rahmen().filter(function (x) { return x.src.indexOf('/t-' + nr + '/a-tra/') > 0; })[0]; if (p && p._fcfGot && f._fcfGot) rest = Math.max(0, f._fcfFull - p._fcfFull + 25); }
      leer.hidden = !(ab > 0 && rest < 160); f.style.height = f._fcfFull + 'px'; f.style.marginTop = -ab + 'px'; z.style.height = (leer.hidden ? rest : 0) + 'px';
    };
    f.src = 'https://widget.football.ch/Widgets.aspx/v-' + t.verein + '/t-' + nr + '/a-' + art + '/'; el.hidden = false; f.className = 'sfvFullHeight'; z.appendChild(f); f._fcfLayout();
    /* Standard-Skript des Verbands wie im bisherigen Einbau. Die Höhe setzt danach nur noch _fcfLayout. */
    var sk = document.createElement('script'); sk.src = 'https://widget.football.ch/portaldata/30/scripts/sfvVereinWidget.js'; sk.onload = sk.onerror = function () { f.classList.remove('sfvFullHeight'); f._fcfLayout(); }; document.head.appendChild(sk);
    if (window.ResizeObserver) { var alt = 0; new ResizeObserver(function () { if (z.clientWidth !== alt) { alt = z.clientWidth; f._fcfLayout(); } }).observe(z); }   // die Karte wird schmaler, sobald das nächste Spiel dazukommt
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
  function tabellen(box, t, res, rang) {
    var nr = t.nr.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return /^\d+$/.test(x); }), genau = nr.filter(function (n) { return NAMEN[n] && (' ' + t.name + ' ').indexOf(' ' + norm(NAMEN[n]) + ' ') >= 0; });
    if (genau.length === 1) nr = genau;
    if (!nr.length || !(res || rang)) return; hoehen();
    var g = box.querySelector('.fcf-tm-g');
    function malen(n) {
      if (nr.length > 1) { g.hidden = false; g.innerHTML = nr.map(function (x) { return '<button type="button" aria-pressed="' + (x === n) + '" data-nr="' + x + '">' + esc(NAMEN[x] || 'Team ' + x) + '</button>'; }).join(''); }
      if (res) verband(res, t, n, 'trr', 'Resultate', !!rang); if (rang) verband(rang, t, n, 'tra', 'Rangliste');
    }
    g.onclick = function (e) { var b = e.target.closest('[data-nr]'); if (b) malen(b.getAttribute('data-nr')); }; malen(nr[0]);
  }
  function nummern(t) {
    if (!t.id) return Promise.resolve();
    return fetch(SB + '/rest/v1/rpc/kontakte_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({ansicht: 'trainer', team: t.id})})
      .then(function (r) { return r.ok ? r.json() : []; }).then(function (l) { if (l[0] && l[0].sfv) t.nr = l[0].sfv; }).catch(function () {});
  }
  function start(box) {
    if (box.getAttribute('data-fertig')) return; box.setAttribute('data-fertig', '1');
    var t = erkennen(box), zeigt = (box.getAttribute('data-zeigt') || 'spiel resultate rangliste').split(/[\s,]+/);
    if (!t) { box.innerHTML = '<p>Team nicht erkannt. Bitte der Seite den Namen des Teams geben oder im Einbau-Text das Team nennen, zum Beispiel data-team="Juniorinnen FF-17".</p>'; return; }
    box.innerHTML = '<div class="fcf-tm-g" role="group" aria-label="Mannschaft wählen" hidden></div><div class="fcf-tm-k" hidden></div><div class="fcf-tm-k" hidden></div><div class="fcf-tm-k" hidden></div>';
    var k = box.querySelectorAll('.fcf-tm-k'), hat = function (x) { return zeigt.indexOf(x) >= 0; };
    if (hat('spiel')) spiel(k[0], t);
    if (hat('resultate') || hat('rangliste')) nummern(t).then(function () { tabellen(box, t, hat('resultate') && k[1], hat('rangliste') && k[2]); });
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-team'), start); }
  window.fcfTeamWidget = alle;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
