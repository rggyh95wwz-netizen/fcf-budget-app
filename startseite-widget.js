/* FCF Startseiten-Widget für die Vereins-Webseite (Holdsport): Herren 1 und Frauen 1 gross, darunter alle Spiele am nächsten Wochenende.
   Einbinden:
   <div class="fcf-start"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/startseite-widget.js"></script>
   Für das Bild im WhatsApp-Status steht darunter weiterhin das Heimspiele-Widget (class="fcf-heimspiele"). Fehlt es auf der Seite, zeigt dieses Widget selber einen Knopf dafür.
   Spiele: Edge Function heimspiele, Felder naechste (erste Mannschaften) und alle (Wochenende, Freitag bis Sonntag). */
(function () {
  if (window.fcfStartWidget) return window.fcfStartWidget();
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', ERSTE = ['Herren 1. Mannschaft', 'Frauen 1. Mannschaft'];
  var KURZ = 10, PRO_TAG = 4;   // mehr als 10 Spiele: zuerst nur 4 pro Tag, der Rest beim Antippen
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var FILTER = [['Alle Spiele', function () { return true; }], ['Heim', function (s) { return s.heim; }], ['Auswärts', function (s) { return !s.heim; }],
    ['Herren und Senioren', function (s) { return /^(Herren|Senioren)/.test(s.team); }], ['Frauen und Juniorinnen', function (s) { return /^(Frauen|Juniorinnen)/.test(s.team); }], ['Junioren', function (s) { return /^(Junioren|Youth League)/.test(s.team); }]];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function tag(iso, kurz) { var d = new Date(iso + 'T12:00:00'); return d.toLocaleDateString('de-CH', {weekday: kurz ? 'short' : 'long'}).replace('.', '') + (kurz ? ' ' : ', ') + d.toLocaleDateString('de-CH', {day: 'numeric', month: 'long'}); }
  function zeit(s) { return s.anstoss === 'offen' ? 'Zeit offen' : s.anstoss; }
  if (!document.getElementById('fcf-st-css')) {
    var st = document.createElement('style'); st.id = 'fcf-st-css';
    st.textContent = [600, 700, 800].map(function (w) { return '@font-face{font-family:"FCF Start";font-weight:' + w + ';font-display:swap;src:url(' + BASIS + 'fonts/montserrat-latin-' + w + '-normal.woff2) format("woff2")}'; }).join('') +
      '.fcf-start{container-type:inline-size;font-family:Lato,Arial,sans-serif;color:#1c1f23;font-size:16px;line-height:1.4;max-width:1140px;margin:0 auto}.fcf-start *{box-sizing:border-box}.fcf-start [hidden]{display:none!important}.fcf-start button{font:700 15px "FCF Start",Lato,Arial,sans-serif;cursor:pointer;margin:0}.fcf-start button:focus-visible{outline:3px solid #1c1f23;outline-offset:2px}' +
      '.fcf-st-e{display:grid;grid-template-columns:1fr 1fr;gap:18px}.fcf-st-m{background:linear-gradient(90deg,rgba(196,10,14,.72),rgba(196,10,14,.25)),#d30d0e url(' + BASIS + 'heimspiele/hintergrund.jpg) 50% 42%/cover;border-radius:16px;color:#fff;font-family:"FCF Start",Lato,Arial,sans-serif;padding:28px 32px;display:flex;flex-direction:column;min-width:0}' +
      '.fcf-st-m small{font-size:15px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#fff}.fcf-st-m strong{font-weight:800;font-size:26px;line-height:1.2;margin:8px 0 18px;overflow-wrap:anywhere}.fcf-st-c{display:flex;flex-wrap:wrap;gap:10px;margin-top:auto}.fcf-st-c b{background:#fff;color:#c50c0d;border-radius:8px;padding:9px 15px;font-size:18px;font-weight:800}.fcf-st-c b.wo{color:#111;font-size:15px;font-weight:700;padding-top:12px}' +
      '.fcf-st-o{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 24px;margin:28px 0 14px}.fcf-st-t{font:800 24px/1.2 "FCF Start",Lato,Arial,sans-serif}.fcf-st-t span{display:block;font-size:16px;font-weight:600;color:#4a5058;margin-top:4px}.fcf-start .fcf-st-w{border:2px solid #111;background:#111;color:#fff;border-radius:8px;padding:12px 18px;font-size:16px}.fcf-start .fcf-st-w:hover{background:#333}' +
      '.fcf-st-f{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.fcf-st-f button{border:1px solid #c4c9cf;background:#fff;color:#1c1f23;border-radius:22px;padding:10px 16px;font-size:14px}.fcf-st-f button:hover{background:#f1f2f4}.fcf-st-f button[aria-pressed=true]{background:#111;border-color:#111;color:#fff}' +
      '.fcf-st-l{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:1px;background:#e1e4e8;border:1px solid #e1e4e8;border-radius:16px;overflow:hidden}.fcf-st-l>div{background:#fff;min-width:0}.fcf-st-d{font:800 15px "FCF Start",Lato,Arial,sans-serif;background:#f3f4f5;padding:12px 20px}.fcf-st-l ul{list-style:none;margin:0;padding:0}' +
      '.fcf-st-l li{display:grid;grid-template-columns:60px minmax(0,1fr) auto;gap:12px;align-items:center;margin:0;padding:12px 20px;border-bottom:1px solid #ececec}.fcf-st-l li:last-child{border-bottom:0}.fcf-st-l i{font:800 17px/1.2 "FCF Start",Lato,Arial,sans-serif;color:#c50c0d;font-variant-numeric:tabular-nums}.fcf-st-l i.offen{font-size:13px}.fcf-st-l b{display:block;overflow-wrap:anywhere}.fcf-st-l em{display:block;font-style:normal;font-size:14px;color:#4a5058;overflow-wrap:anywhere}' +
      '.fcf-st-h{font:700 12px "FCF Start",Lato,Arial,sans-serif;border-radius:20px;padding:5px 11px;background:#fdeaea;color:#b00d10}.fcf-st-h.a{background:#eceef1;color:#444}.fcf-start .fcf-st-a{display:block;width:100%;border:0;background:none;color:#b00d10;padding:16px}.fcf-start .fcf-st-a:hover{text-decoration:underline}' +
      '@container (max-width:720px){.fcf-st-e{grid-template-columns:minmax(0,1fr);gap:14px}.fcf-st-m{padding:22px 20px}.fcf-st-m strong{font-size:23px;margin-bottom:16px}.fcf-st-c{gap:8px}.fcf-st-c b{padding:9px 12px;font-size:17px}.fcf-start .fcf-st-w{width:100%;font-size:15px;padding:13px 6px}.fcf-st-f button{padding:10px 13px}.fcf-st-l li{padding:12px 16px}.fcf-st-d{padding:12px 16px}}' +
      '@container (max-width:340px){.fcf-st-l li{grid-template-columns:56px minmax(0,1fr)}.fcf-st-l li i{grid-row:1/span 2}.fcf-st-h{grid-column:2;justify-self:start;margin-top:-6px}}';
    document.head.appendChild(st);
  }
  function lade() { return new Promise(function (ok, err) { if (window.fcfHeimspiele) return ok(); var s = document.createElement('script'); s.src = BASIS + 'heimspiele-widget.js'; s.onload = ok; s.onerror = err; document.head.appendChild(s); }); }
  function gross(name, s) {
    return '<div class="fcf-st-m"><small>' + esc(name) + '</small><strong>' + (s ? esc(window.fcfHeimspiele.gegner(s)) : 'Zurzeit kein Spiel eingetragen') + '</strong>' +
      (s ? '<div class="fcf-st-c"><b>' + esc(tag(s.datum, true)) + '</b><b>' + esc(zeit(s)) + '</b><b class="wo">' + (s.heim ? 'Heim' : 'Auswärts') + '</b></div>' : '') + '</div>';
  }
  function zeile(s) {
    return '<li><i' + (s.anstoss === 'offen' ? ' class="offen"' : '') + '>' + esc(zeit(s)) + '</i><div><b>' + esc(s.team) + '</b><em>' + esc(window.fcfHeimspiele.gegner(s)) + '</em>' + (s.heim ? '' : '<em>' + esc(window.fcfHeimspiele.ort(s)) + '</em>') + '</div><span class="fcf-st-h' + (s.heim ? '' : ' a') + '">' + (s.heim ? 'Heim' : 'Auswärts') + '</span></li>';
  }
  function zeigen(el, d) {
    var H = window.fcfHeimspiele, l = d.alle || [], tage = l.map(function (s) { return s.datum; }).filter(function (t, i, a) { return a.indexOf(t) === i; });
    el.innerHTML = '<div class="fcf-st-e">' + ERSTE.map(function (n) { return gross(n, (d.naechste || []).filter(function (s) { return s.team === n; })[0]); }).join('') + '</div>' +
      '<div class="fcf-st-o"><div class="fcf-st-t" role="heading" aria-level="2">Spiele am Wochenende<span>' + (l.length ? esc(H.zeitraum(tage)) : 'Zurzeit sind keine Spiele eingetragen.') + '</span></div><button type="button" class="fcf-st-w" hidden></button></div>' +
      '<div class="fcf-st-f" role="group" aria-label="Spiele filtern" hidden></div><div class="fcf-st-l" hidden></div><button type="button" class="fcf-st-a" hidden></button>';
    if (!l.length) return;
    var f = el.querySelector('.fcf-st-f'), liste = el.querySelector('.fcf-st-l'), mehr = el.querySelector('.fcf-st-a'), wa = el.querySelector('.fcf-st-w'), wahl = 0, ganz = false;
    /* Nur Filter anbieten, die etwas ändern. Bei wenigen Spielen braucht es keine. */
    var da = FILTER.map(function (x, i) { return i; }).filter(function (i) { var n = l.filter(FILTER[i][1]).length; return !i || (n && n < l.length); });
    f.hidden = l.length < 5 || da.length < 2;
    f.innerHTML = da.map(function (i) { return '<button type="button" data-f="' + i + '">' + FILTER[i][0] + '</button>'; }).join('');
    function malen() {
      var x = l.filter(FILTER[wahl][1]), lang = x.length > KURZ;
      Array.prototype.forEach.call(f.children, function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-f') === wahl); });
      liste.innerHTML = tage.map(function (t) { var y = x.filter(function (s) { return s.datum === t; }); return y.length ? '<div><div class="fcf-st-d">' + esc(tag(t)) + '</div><ul>' + (lang && !ganz ? y.slice(0, PRO_TAG) : y).map(zeile).join('') + '</ul></div>' : ''; }).join('');
      liste.hidden = false; mehr.hidden = !lang; mehr.textContent = ganz ? 'Weniger anzeigen' : 'Alle ' + x.length + ' Spiele anzeigen'; mehr.setAttribute('aria-expanded', ganz);
    }
    f.onclick = function (e) { var b = e.target.closest('[data-f]'); if (b) { wahl = +b.getAttribute('data-f'); ganz = false; malen(); } };
    mehr.onclick = function () { ganz = !ganz; malen(); if (!ganz) el.querySelector('.fcf-st-o').scrollIntoView({block: 'nearest'}); };
    malen();
    /* Bild nur mit den Heimspielen auf der Kleinen Allmend. Es muss vor dem Antippen fertig sein, sonst öffnet das iPhone das Teilen-Menü nicht. */
    var heim = l.filter(function (s) { return s.heim && s.ort.indexOf('Kleine Allmend') >= 0; });
    if (heim.length && !document.querySelector('.fcf-heimspiele')) H.bilder(heim).then(function (b) {
      var teilen = H.kannTeilen(b); wa.textContent = teilen ? 'Heimspiele im WhatsApp-Status teilen' : 'Heimspiele als Bild speichern'; wa.hidden = false;
      wa.onclick = function () { if (teilen) H.teile(b); else H.laden(b); };
    }).catch(function () {});
  }
  function start(el) {
    if (el.getAttribute('data-fertig')) return; el.setAttribute('data-fertig', '1'); el.innerHTML = '<p>Spiele werden geladen …</p>';
    Promise.all([fetch(SB + '/functions/v1/heimspiele').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }), lade()])
      .then(function (r) { zeigen(el, r[0]); })
      .catch(function () { el.innerHTML = '<p>Die Spiele können gerade nicht geladen werden. Bitte später nochmals versuchen.</p>'; });
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-start'), start); }
  window.fcfStartWidget = alle;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
