/* FCF Startseiten-Widget für die Vereins-Webseite (Holdsport): Herren 1 und Frauen 1 gross im roten Band, zuoberst auf der Seite mit deren Namen als Titel, darunter alle Spiele am nächsten Wochenende.
   Einbinden:
   <div class="fcf-start"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/startseite-widget.js"></script>
   Für das Bild im WhatsApp-Status steht darunter weiterhin das Heimspiele-Widget (class="fcf-heimspiele"). Fehlt es auf der Seite, steht hier am Ende der Liste ein Link dafür.
   Soll zwischen Band und Wochenende etwas anderes stehen (News), das Widget zweimal einbauen: data-zeigt="spiele" zeigt nur das rote Band, data-zeigt="wochenende" nur die Liste.
   Matchballsponsor: bei Heimspielen steht unter dem Spiel eine weisse Leiste mit dem Logo aus FCF Staff (Sponsoren, Vertrag «Matchball», SQL-Funktion sponsoren_matchball). Ohne Sponsor keine Leiste.
   Spiele: Edge Function heimspiele, Felder naechste (erste Mannschaften) und alle (Wochenende, Freitag bis Sonntag).
   Unter dem Band stehen als «News» die neusten Matchberichte aus FCF Staff (bericht/ansicht.js), ausser die Seite hat dafür das eigene News-Widget (news-widget.js).
   Hat der Trainer die Elternseite eingeschaltet und das Programm veröffentlicht, steht beim Spiel der Link «Matchprogramm», am Spieltag mit Live-Stand, nie mit Namen (Datenbank: au_widget, Minute: eltern/ansicht.js). */
(function () {
  if (window.fcfStartWidget) return window.fcfStartWidget();
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', ERSTE = [['Herren 1. Mannschaft', 'H1'], ['Frauen 1. Mannschaft', 'DAMEN1']];
  /* Name im Vereinsspielplan zu Team in FCF Staff, gleich wie in team-widget.js */
  var TEAM = {'Herren 1. Mannschaft': 'H1', 'Herren 2a': 'H2', 'Herren 2b': 'H3', 'Frauen 1. Mannschaft': 'DAMEN1', 'Youth League A': 'A-Prom', 'Youth League B': 'YLB', 'Youth League C': 'YLC', 'Junioren Bb': 'B1', 'Junioren Cb': 'C1', 'Junioren Da': 'D-Prom', 'Junioren Db': 'D9b',
    'Juniorinnen FF-17': 'FF17', 'Juniorinnen FF-14': 'FF14', 'Juniorinnen FF-11': 'FF11', 'Senioren 30+': 'S30', 'Senioren 40+': 'S40', 'Senioren 50+': 'S50'};
  var KURZ = 10, PRO_TAG = 4;   // mehr als 10 Spiele: zuerst nur 4 pro Tag, der Rest beim Antippen
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var FILTER = [['Alle Spiele', function () { return true; }], ['Heim', function (s) { return s.heim; }], ['Auswärts', function (s) { return !s.heim; }],
    ['Herren und Senioren', function (s) { return /^(Herren|Senioren)/.test(s.team); }], ['Frauen und Juniorinnen', function (s) { return /^(Frauen|Juniorinnen)/.test(s.team); }], ['Junioren', function (s) { return /^(Junioren|Youth League)/.test(s.team); }]];
  var TEILEN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7.5 7 12 2.8 16.5 7M5 12v8h14v-8"/></svg>';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function tag(iso, kurz) { var d = new Date(iso + 'T12:00:00'); return d.toLocaleDateString('de-CH', {weekday: kurz ? 'short' : 'long'}).replace('.', '') + (kurz ? ' ' : ', ') + d.toLocaleDateString('de-CH', {day: 'numeric', month: 'long'}); }
  function zeit(s) { return s.anstoss === 'offen' ? 'Zeit offen' : s.anstoss; }
  if (!document.getElementById('fcf-sta-css')) {
    var st = document.createElement('style'); st.id = 'fcf-sta-css';
    st.textContent = [600, 700, 800].map(function (w) { return '@font-face{font-family:"FCF Start";font-weight:' + w + ';font-display:swap;src:url(' + BASIS + 'fonts/montserrat-latin-' + w + '-normal.woff2) format("woff2")}'; }).join('') +
      '.fcf-start{container-type:inline-size;font-family:Lato,Arial,sans-serif;color:#1c1f23;font-size:16px;line-height:1.4;max-width:1140px;margin:0 auto}.fcf-start *{box-sizing:border-box}.fcf-start [hidden],.fcf-start.nur-band>:not(.fcf-sta-r),.fcf-start.nur-we>.fcf-sta-r{display:none!important}.fcf-start.nur-we>.fcf-sta-o{margin-top:0}.fcf-start button{font:700 15px "FCF Start",Lato,Arial,sans-serif;cursor:pointer;margin:0}.fcf-start button:focus-visible{outline:3px solid #1c1f23;outline-offset:2px}' +
      '.fcf-sta-e{display:grid;grid-template-columns:1fr 1fr;gap:18px}' +
      /* Rotes Band um beide Spiele, mit dem Namen der Seite, wenn das Widget zuoberst steht */
      '.fcf-sta-r{background:linear-gradient(90deg,rgba(196,10,14,.72),rgba(196,10,14,.25)),#d30d0e url(' + BASIS + 'heimspiele/hintergrund.jpg) 50% 42%/cover;border-radius:16px;padding:30px 32px 32px}.fcf-sta-r .fcf-sta-n{font:800 46px/1.1 "FCF Start",Lato,Arial,sans-serif;letter-spacing:-.6px;color:#fff;margin:0 0 22px;padding:0;text-align:left;overflow-wrap:anywhere}' +
      '.fcf-sta-m{background:#fff;color:#1c1f23;border-radius:14px;font-family:"FCF Start",Lato,Arial,sans-serif;padding:22px 24px;display:flex;flex-direction:column;min-width:0}' +
      '.fcf-sta-m small{font-size:14px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#4a5058}.fcf-sta-m strong{font-weight:800;font-size:24px;line-height:1.2;margin:6px 0 16px;overflow-wrap:break-word;text-wrap:balance}.fcf-sta-c{display:flex;flex-wrap:wrap;gap:10px;margin-top:auto}.fcf-sta-c b{background:#c50c0d;color:#fff;border-radius:8px;padding:9px 15px;font-size:18px;font-weight:800}.fcf-sta-c b.wo{background:#f1f2f4;color:#1c1f23;font-size:15px;font-weight:700;padding-top:12px}' +
      '.fcf-sta-m{overflow:hidden}.fcf-sta-p{flex-wrap:wrap;background:#fff;color:#b00d10;margin:20px -24px -22px;padding:9px 24px;min-height:76px;display:flex;align-items:center;justify-content:space-between;gap:8px 16px;border-top:1px solid #e8eaed;font-size:14px;font-weight:700}.fcf-sta-p>span{display:flex;align-items:center;gap:8px;flex:none}.fcf-sta-p svg{flex:none}.fcf-sta-p>div{display:flex;align-items:center;justify-content:flex-end;gap:18px;min-width:0;flex:1 1 150px}.fcf-sta-p.viele>div{flex-basis:260px}.fcf-sta-p.viele>div>*{flex:0 1 auto;max-width:calc(33.3% - 12px)}.fcf-sta-p.viele img{max-height:50px;height:auto}.fcf-sta-p a{display:flex;min-width:0;color:inherit;text-decoration:none}.fcf-sta-p img{display:block;height:56px;width:auto;max-width:100%;min-width:0;object-fit:contain;object-position:right;margin:0}.fcf-sta-p div b{color:#1c1f23;font-size:16px;text-align:right;overflow-wrap:break-word;min-width:0}.fcf-sta-p a:hover b{text-decoration:underline}' +
      '.fcf-sta-o{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 24px;margin:28px 0 14px}.fcf-sta-t{font:800 24px/1.2 "FCF Start",Lato,Arial,sans-serif}.fcf-sta-t span{display:block;font-size:16px;font-weight:600;color:#4a5058;margin-top:4px}.fcf-sta-w{border-top:1px solid #e1e4e8;padding:6px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:14px;color:#4a5058}.fcf-sta-w button{display:inline-flex;align-items:center;gap:8px;border:0;background:none;color:#b00d10;padding:10px 0;font-size:14px}.fcf-sta-w button:hover{text-decoration:underline}' +
      '.fcf-sta-f{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.fcf-sta-f button{border:1px solid #c4c9cf;background:#fff;color:#1c1f23;border-radius:22px;padding:10px 16px;font-size:14px}.fcf-sta-f button:hover{background:#f1f2f4}.fcf-sta-f button[aria-pressed=true]{background:#111;border-color:#111;color:#fff}' +
      '.fcf-sta-l{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:1px;background:#e1e4e8}.fcf-sta-x{border:1px solid #e1e4e8;border-radius:16px;overflow:hidden}.fcf-sta-l>div{background:#fff;min-width:0}.fcf-sta-d{font:800 15px "FCF Start",Lato,Arial,sans-serif;background:#f3f4f5;padding:12px 20px}.fcf-sta-l ul{list-style:none;margin:0;padding:0}' +
      '.fcf-sta-l li{display:grid;grid-template-columns:60px minmax(0,1fr) auto;gap:12px;align-items:center;margin:0;padding:12px 20px;border-bottom:1px solid #ececec}.fcf-sta-l li:last-child{border-bottom:0}.fcf-sta-l i{font:800 17px/1.2 "FCF Start",Lato,Arial,sans-serif;color:#c50c0d;font-variant-numeric:tabular-nums}.fcf-sta-l i.offen{font-size:13px}.fcf-sta-l b{display:block;overflow-wrap:anywhere}.fcf-sta-l em{display:block;font-style:normal;font-size:14px;color:#4a5058;overflow-wrap:anywhere}' +
      '.fcf-sta-h{font:700 12px "FCF Start",Lato,Arial,sans-serif;border-radius:20px;padding:5px 11px;background:#fdeaea;color:#b00d10}.fcf-sta-h.a{background:#eceef1;color:#444}.fcf-start .fcf-sta-a{display:block;width:100%;border:0;background:none;color:#b00d10;padding:16px;border-top:1px solid #e1e4e8}.fcf-start .fcf-sta-a:hover{text-decoration:underline}' +
      '.fcf-sta-g{display:block}.fcf-sta-g:empty{display:none}.fcf-sta-g a{display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font:700 14px/1.3 "FCF Start",Lato,Arial,sans-serif;text-decoration:none;color:#b00d10;padding:6px 0 4px}.fcf-sta-g a:hover u{text-decoration:underline}.fcf-sta-g a:focus-visible{outline:3px solid #1c1f23;outline-offset:2px}.fcf-sta-g u{text-decoration:none}.fcf-sta-g a>span{color:#4a5058}.fcf-sta-m .fcf-sta-g a>span{color:#fff}.fcf-sta-g s{text-decoration:none;background:#111;color:#fff;border-radius:6px;padding:3px 8px;font-variant-numeric:tabular-nums}.fcf-sta-m .fcf-sta-g a{background:#111;color:#fff;border-radius:8px;padding:10px 15px;font-size:15px}.fcf-sta-m .fcf-sta-g s{background:#fff;color:#c50c0d}' +
      '@container (max-width:720px){.fcf-sta-e{grid-template-columns:minmax(0,1fr);gap:14px}.fcf-sta-r{padding:22px 14px 14px}.fcf-sta-r .fcf-sta-n{font-size:32px;margin:0 6px 16px}.fcf-sta-m{padding:18px}.fcf-sta-m strong{font-size:22px;margin-bottom:14px}.fcf-sta-p{margin:18px -18px -18px;padding:10px 18px;font-size:13px;gap:12px}.fcf-sta-p img{height:50px}.fcf-sta-p>div{gap:12px}.fcf-sta-p.viele>div{justify-content:space-between}.fcf-sta-c{gap:8px}.fcf-sta-c b{padding:9px 12px;font-size:17px}.fcf-sta-w{padding:6px 16px}.fcf-sta-f button{padding:10px 13px}.fcf-sta-l li{padding:12px 16px}.fcf-sta-d{padding:12px 16px}}' +
      '@container (max-width:340px){.fcf-sta-l li{grid-template-columns:56px minmax(0,1fr)}.fcf-sta-l li i{grid-row:1/span 2}.fcf-sta-h{grid-column:2;justify-self:start;margin-top:-6px}}';
    document.head.appendChild(st);
  }
  /* Titelband der Webseite ausblenden, wenn der Name der Seite im roten Band steht. Nur CSS, weil die Webseite Änderungen am HTML wieder überschreibt. */
  function seitenTitel(box) {
    var h = document.querySelector('.hero_section h1'), a = box.closest('.page_section');
    if (!h || !a || a !== document.querySelector('.page_sections>.page_section')) return '';
    if (!document.getElementById('fcf-sta-seite')) { var s = document.createElement('style'); s.id = 'fcf-sta-seite'; s.textContent = '.page_wrapper:has(.fcf-sta-n) .hero_section{display:none!important}.page_section:has(.fcf-sta-n) .inner_page_section_wrapper{padding-top:28px!important}.content_type_wrapper:has(.fcf-sta-n){padding-top:0!important}'; document.head.appendChild(s); }
    return h.textContent.replace(/\s+/g, ' ').trim();
  }
  function lade() { return new Promise(function (ok, err) { if (window.fcfHeimspiele) return ok(); var s = document.createElement('script'); s.src = BASIS + 'heimspiele-widget.js'; s.onload = ok; s.onerror = err; document.head.appendChild(s); }); }
  /* Platz für den Link zum Matchprogramm, gefüllt von programme() */
  function platz(s) { return TEAM[s.team] ? '<span class="fcf-sta-g" data-g="' + TEAM[s.team] + '|' + esc(s.datum) + '"></span>' : ''; }
  function gross(name, s) {
    return '<div class="fcf-sta-m"><small>' + esc(name) + (s && s.art ? ' · ' + (s.art === 'test' ? 'Testspiel' : 'Cup') : '') + '</small><strong>' + (s ? 'gegen ' + esc(zusammen(s.gegner || 'noch offen')) : 'Zurzeit kein Spiel eingetragen') + '</strong>' +
      (s ? '<div class="fcf-sta-c"><b>' + esc(tag(s.datum, true)) + '</b><b>' + esc(zeit(s)) + '</b><b class="wo">' + (s.heim ? 'Heim' : 'Auswärts') + '</b>' + platz(s) + '</div>' : '') + '</div>';
  }
  function matchball(karte, datum, team) {
    fetch(SB + '/rest/v1/rpc/sponsoren_matchball', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({tag: datum, team: team})})
      .then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
        if (!l.length) return;
        var p = document.createElement('div'); p.className = 'fcf-sta-p' + (l.length > 1 ? ' viele' : '');
        p.innerHTML = '<span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m12 7 4.5 3.3-1.7 5.2H9.2l-1.7-5.2zM12 2v5M21.5 9.5l-5 .8M18 20l-3.2-4.5M6 20l3.2-4.5M2.5 9.5l5 .8"/></svg>' + (l.length > 1 ? 'Matchballsponsoren' : 'Matchballsponsor') + '</span><div>' + l.map(function (s) {
          var u = /^https?:\/\//i.test(s.webseite || '') ? s.webseite : '', src = !s.logo ? '' : /^https:\/\//i.test(s.logo) ? s.logo : SB + '/storage/v1/object/public/patronate/' + s.logo.split('/').map(encodeURIComponent).join('/');
          var inhalt = src ? '<img src="' + esc(src) + '" alt="' + esc(s.firma) + '" referrerpolicy="no-referrer">' : '<b>' + esc(s.firma) + '</b>';
          return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener" title="' + esc(s.firma) + '">' + inhalt + '</a>' : inhalt;
        }).join('') + '</div>';
        /* Logo lädt nicht: Name statt Bild */
        Array.prototype.forEach.call(p.querySelectorAll('img'), function (i) { i.onerror = function () { var b = document.createElement('b'); b.textContent = i.alt; i.replaceWith(b); }; });
        karte.appendChild(p);
      }).catch(function () {});
  }
  /* Kurzes Ende («FC Phönix Seen 1») nie allein auf der nächsten Zeile */
  function zusammen(t) { return t.replace(/ (\S{1,3})$/, '\u00a0$1'); }
  function zeile(s) {
    return '<li><i' + (s.anstoss === 'offen' ? ' class="offen"' : '') + '>' + esc(zeit(s)) + '</i><div><b>' + esc(s.team) + '</b><em>' + esc(zusammen(window.fcfHeimspiele.gegner(s))) + '</em>' + (s.heim ? '' : '<em>' + esc(window.fcfHeimspiele.ort(s)) + '</em>') + platz(s) + '</div><span class="fcf-sta-h' + (s.heim ? '' : ' a') + '">' + (s.heim ? 'Heim' : 'Auswärts') + '</span></li>';
  }
  function ansicht() { return new Promise(function (ok, err) { if (window.FCFE) return ok(); var s = document.createElement('script'); s.charset = 'utf-8'; s.src = BASIS + 'eltern/ansicht.js'; s.onload = ok; s.onerror = err; document.head.appendChild(s); }); }
  /* Links zum Matchprogramm. Antwortet die Datenbank nicht, bleibt die Liste wie ohne. Liefert die Funktion, die nach jedem Zeichnen der Liste die Plätze füllt. */
  function programme(el) {
    var spiele = {}, ab = 0;
    function heute() { return new Date(Date.now() + ab).toLocaleDateString('sv-SE', {timeZone: 'Europe/Zurich'}); }
    function link(k) {
      var s = spiele[k], l = s && s.tore && FCFE.lage(s, ab); if (!s || !(s.raus || l)) return '';
      var an = l && FCFE.laeuft(s, ab);
      return '<a href="' + BASIS + 'eltern/?t=' + encodeURIComponent(k.split('|')[0]) + '" target="_blank" rel="noopener">' + (l ? '<s>' + FCFE.stand(s).join(':') + '</s><span>' + esc(l) + '</span>' : '') + '<u>' + (an ? 'Live verfolgen' : 'Matchprogramm') + ' ›</u></a>';
    }
    function fuelle() { Array.prototype.forEach.call(el.querySelectorAll('[data-g]'), function (x) { var h = link(x.getAttribute('data-g')); if ((x.fcfAlt || '') !== h) { x.fcfAlt = h; x.innerHTML = h; } }); }
    function hole() {
      var t0 = Date.now();
      return fetch(SB + '/rest/v1/rpc/au_widget', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: '{"team":null}'}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
        if (!d.spiele.length && !window.FCFE) return;
        var neu = {}, a = d.jetzt - (t0 + Date.now()) / 2; d.spiele.forEach(function (x) { neu[x.team + '|' + x.spiel.datum] = x.spiel; });
        return ansicht().then(function () { spiele = neu; ab = a; fuelle(); });
      });
    }
    function tick() {
      hole().catch(function () {}).then(function () {
        var l = Object.keys(spiele).map(function (k) { return spiele[k]; }), tag = l.some(function (s) { return s.datum === heute(); });
        if (tag) setTimeout(tick, document.hidden ? 600000 : l.some(function (s) { return FCFE.laeuft(s, ab); }) ? 30000 : 120000);
      });
    }
    tick(); setInterval(function () { if (Object.keys(spiele).some(function (k) { return spiele[k].u; })) fuelle(); }, 1000);
    return fuelle;
  }
  /* News: die neusten Matchberichte aller Teams. Ohne Bericht fehlt der Abschnitt. */
  function berichte(el) {
    if (document.querySelector('.fcf-news')) return;
    (window.FCFB ? Promise.resolve() : new Promise(function (ok, err) { var s = document.createElement('script'); s.charset = 'utf-8'; s.src = BASIS + 'bericht/ansicht.js'; s.onload = ok; s.onerror = err; document.head.appendChild(s); })).then(function () { return FCFB.news(el); }).catch(function () {});
  }
  function zeigen(el, d) {
    var H = window.fcfHeimspiele, l = d.alle || [], tage = l.map(function (s) { return s.datum; }).filter(function (t, i, a) { return a.indexOf(t) === i; });
    function spiel(n) { return (d.naechste || []).filter(function (s) { return s.team === n[0]; })[0]; }
    var teil = el.getAttribute('data-zeigt'), titel = teil === 'wochenende' ? '' : seitenTitel(el);
    if (teil) el.classList.add(teil === 'wochenende' ? 'nur-we' : 'nur-band');
    el.innerHTML = '<div class="fcf-sta-r">' + (titel ? '<h1 class="fcf-sta-n">' + esc(titel) + '</h1>' : '') + '<div class="fcf-sta-e">' + ERSTE.map(function (n) { return gross(n[0], spiel(n)); }).join('') + '</div></div><div data-news hidden></div>' +
      '<div class="fcf-sta-o"><div class="fcf-sta-t" role="heading" aria-level="2">Spiele am Wochenende<span>' + (l.length ? esc(H.zeitraum(tage)) : 'Zurzeit sind keine Spiele eingetragen.') + '</span></div></div>' +
      '<div class="fcf-sta-f" role="group" aria-label="Spiele filtern" hidden></div><div class="fcf-sta-x" hidden><div class="fcf-sta-l"></div><button type="button" class="fcf-sta-a" hidden></button><div class="fcf-sta-w" hidden><span>Heimspiele weitersagen</span><button type="button">' + TEILEN + 'Bild für WhatsApp</button></div></div>';
    if (teil !== 'wochenende') ERSTE.forEach(function (n, i) { var s = spiel(n); if (s && s.heim) matchball(el.querySelectorAll('.fcf-sta-m')[i], s.datum, n[1]); });
    if (!teil) berichte(el.querySelector('[data-news]'));
    var fuelle = programme(el);
    if (!l.length || teil === 'spiele') return;
    var f = el.querySelector('.fcf-sta-f'), liste = el.querySelector('.fcf-sta-l'), mehr = el.querySelector('.fcf-sta-a'), wa = el.querySelector('.fcf-sta-w'), wahl = 0, ganz = false;
    /* Nur Filter anbieten, die etwas ändern. Bei wenigen Spielen braucht es keine. */
    var da = FILTER.map(function (x, i) { return i; }).filter(function (i) { var n = l.filter(FILTER[i][1]).length; return !i || (n && n < l.length); });
    f.hidden = l.length < 5 || da.length < 2;
    f.innerHTML = da.map(function (i) { return '<button type="button" data-f="' + i + '">' + FILTER[i][0] + '</button>'; }).join('');
    function malen() {
      var x = l.filter(FILTER[wahl][1]), lang = x.length > KURZ;
      Array.prototype.forEach.call(f.children, function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-f') === wahl); });
      liste.innerHTML = tage.map(function (t) { var y = x.filter(function (s) { return s.datum === t; }); return y.length ? '<div><div class="fcf-sta-d">' + esc(tag(t)) + '</div><ul>' + (lang && !ganz ? y.slice(0, PRO_TAG) : y).map(zeile).join('') + '</ul></div>' : ''; }).join('');
      el.querySelector('.fcf-sta-x').hidden = false; mehr.hidden = !lang; mehr.textContent = ganz ? 'Weniger anzeigen' : 'Alle ' + x.length + ' Spiele anzeigen'; mehr.setAttribute('aria-expanded', ganz); fuelle();
    }
    f.onclick = function (e) { var b = e.target.closest('[data-f]'); if (b) { wahl = +b.getAttribute('data-f'); ganz = false; malen(); } };
    mehr.onclick = function () { ganz = !ganz; malen(); if (!ganz) el.querySelector('.fcf-sta-o').scrollIntoView({block: 'nearest'}); };
    malen();
    /* Bild nur mit den Heimspielen auf der Kleinen Allmend. Es muss vor dem Antippen fertig sein, sonst öffnet das iPhone das Teilen-Menü nicht. */
    var heim = l.filter(function (s) { return s.heim && s.ort.indexOf('Kleine Allmend') >= 0; });
    if (heim.length && !document.querySelector('.fcf-heimspiele')) H.bilder(heim).then(function (b) {
      var teilen = H.kannTeilen(b), k = wa.querySelector('button'); k.title = teilen ? 'Im WhatsApp-Status teilen' : 'Bild speichern'; wa.hidden = false;
      k.onclick = function () { if (teilen) H.teile(b); else H.laden(b); };
    }).catch(function () {});
  }
  var daten;   // einmal laden, auch wenn das Widget aufgeteilt ist
  function start(el) {
    if (el.getAttribute('data-fertig')) return; el.setAttribute('data-fertig', '1'); el.innerHTML = '<p>Spiele werden geladen …</p>';
    daten = daten || Promise.all([fetch(SB + '/functions/v1/heimspiele').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }), lade()]);
    daten.then(function (r) { zeigen(el, r[0]); })
      .catch(function () { el.innerHTML = '<p>Die Spiele können gerade nicht geladen werden. Bitte später nochmals versuchen.</p>'; });
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-start'), start); }
  window.fcfStartWidget = alle;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
