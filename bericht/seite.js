/* FCF News-Seite für die Vereins-Webseite (Holdsport): zeigt News und Matchberichte mitten in der Webseite, mit Titelband, Menü und Fusszeile.
   Einbinden auf der Seite «News» (Adresse …/sider/news):
   <div class="fcf-news-seite"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/bericht/seite.js"></script>
   Ohne Zusatz in der Adresse alle News der Startseite, ?t=<Team> nur dieses Team, ?b=<Bericht> eine einzelne News. Darstellung: ansicht.js, Datenbank: supabase/matchberichte.sql.
   Die Adresse der Seite steht in ansicht.js (SEITE). bericht/index.html leitet alte Links hierher weiter. */
(function () {
  if (window.fcfNewsSeite) return window.fcfNewsSeite();
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/bericht/';
  var FEHLER = '<p>Die News lassen sich gerade nicht laden. Bitte später nochmals versuchen.</p>';
  var CSS = '.fcf-news-seite{max-width:1140px;margin:0 auto;font:16px/1.5 Lato,Roboto,Arial,sans-serif;color:#1c1f23;text-align:left}.fcf-news-seite *{box-sizing:border-box}.fcf-news-seite [hidden]{display:none!important}' +
    '.fcf-ns-e{max-width:820px;margin:0 auto}.fcf-ns-e .fcf-mb-b{border:1px solid #dfe2e6}.fcf-ns-z{display:inline-block;padding:10px 0;margin:0 0 6px;font:700 15px "FCF Bericht",Lato,Arial,sans-serif;color:#b00d10;text-decoration:none}.fcf-ns-o{display:flex;justify-content:space-between;align-items:center;margin:0 0 6px}.fcf-ns-o .fcf-ns-z{margin:0}.fcf-ns-e a.fcf-ns-s{display:inline-flex;align-items:center;gap:5px;padding:10px 0;font:400 14px Lato,Arial,sans-serif;color:#6b7280;text-decoration:none}.fcf-ns-e a.fcf-ns-s:hover{color:#1c1f23;text-decoration:underline}.fcf-ns-s svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.fcf-ns-r{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;background:#f1f2f4;border-radius:12px;padding:8px 16px;margin:0 0 18px}.fcf-ns-r button{border:0;background:none;padding:10px 0;font:inherit;color:#1c1f23;text-decoration:underline;cursor:pointer}.fcf-ns-z:hover{color:#b00d10;text-decoration:underline}' +
    '.fcf-ns-n{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.fcf-ns-n a,.fcf-ns-n button{flex:1 1 220px;text-align:center;font:700 16px/1.3 "FCF Bericht",Lato,Arial,sans-serif;border-radius:10px;padding:14px;border:1px solid #c4c9cf;background:#fff;color:#1c1f23;text-decoration:none;cursor:pointer}.fcf-ns-n button{background:#c50c0d;border-color:#c50c0d;color:#fff}' +
    '.fcf-ns-l{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:16px}.fcf-ns-l .fcf-mb{display:flex}.fcf-ns-l .fcf-mb-k{flex:1}.fcf-ns-f{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}.fcf-ns-f button{border:1px solid #c4c9cf;background:#fff;color:#1c1f23;border-radius:22px;padding:10px 16px;font:700 14px/1.3 "FCF Bericht",Lato,Arial,sans-serif;cursor:pointer}.fcf-ns-f button[aria-pressed=true]{background:#c50c0d;border-color:#c50c0d;color:#fff}.fcf-ns-l p.leer{margin:0}' +
    '.fcf-ns-g{border:0;padding:0;margin:0;background:#000;max-width:100vw;max-height:100dvh;width:100vw;height:100dvh}.fcf-ns-g img{width:100%;height:100%;object-fit:contain;margin:0}.fcf-ns-g button{position:absolute;min-width:46px;min-height:46px;border:0;border-radius:23px;background:#fff;color:#1c1f23;font:700 16px Lato,Arial,sans-serif;padding:0 14px;cursor:pointer}.fcf-ns-g .zu{right:12px;top:calc(12px + env(safe-area-inset-top))}.fcf-ns-g .vor,.fcf-ns-g .nach{top:calc(50% - 23px);font-size:24px}.fcf-ns-g .vor{left:10px}.fcf-ns-g .nach{right:10px}' +
    '.fcf-news-seite :focus-visible,.fcf-ns-g :focus-visible{outline:3px solid #1f6fe0;outline-offset:2px}';
  /* Bilder gross, mit Pfeilen, Tasten und Wischen */
  function galerie(d) {
    var g = document.createElement('dialog'), i = 0, l = d.alle, x0 = null; g.className = 'fcf-ns-g'; g.setAttribute('aria-label', 'Bild');
    g.innerHTML = '<img alt=""><button type="button" class="vor" aria-label="Voriges Bild">‹</button><button type="button" class="nach" aria-label="Nächstes Bild">›</button><button type="button" class="zu">Schliessen</button>';
    var img = g.querySelector('img'), vor = g.querySelector('.vor'), nach = g.querySelector('.nach');
    function zeige(n) { i = (n + l.length) % l.length; img.src = FCFB.bild(d, l[i]); img.alt = 'Bild ' + (i + 1) + ' von ' + l.length; vor.hidden = nach.hidden = l.length < 2; vor.style.display = nach.style.display = l.length < 2 ? 'none' : ''; if (!g.open) g.showModal(); }
    vor.onclick = function () { zeige(i - 1); }; nach.onclick = function () { zeige(i + 1); }; g.querySelector('.zu').onclick = function () { g.close(); };
    g.onclick = function (e) { if (e.target === g) g.close(); };
    g.onkeydown = function (e) { if (e.key === 'ArrowLeft') zeige(i - 1); if (e.key === 'ArrowRight') zeige(i + 1); };
    g.addEventListener('touchstart', function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, {passive: true});
    g.addEventListener('touchend', function (e) { if (x0 === null || l.length < 2) return; var w = e.changedTouches[0].clientX - x0; if (Math.abs(w) > 60) zeige(i + (w < 0 ? 1 : -1)); }, {passive: true});
    document.body.appendChild(g); return zeige;
  }
  function teilen(d, b) {
    var url = FCFB.link(d);
    if (navigator.share) return navigator.share({title: d.titel, text: d.titel + '. ' + d.kurz, url: url}).catch(function () {});
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { b.textContent = 'Link kopiert'; }, function () { b.textContent = url; });
  }
  function einzeln(el, id) {
    return FCFB.rpc('matchbericht_web', {bid: id}).then(function (d) {
      return !d || !FCFB.matchball ? d : FCFB.matchball(d).then(function (m) { d.matchball = m; return d; });
    }).then(function (d) {
      if (!d) { el.innerHTML = '<div class="fcf-ns-e"><p>Diese News ist nicht mehr online.</p><a class="fcf-ns-z" href="' + FCFB.liste() + '">Alle News ›</a></div>'; return; }
      var ein = (d.teams || [d.team]).length === 1 && (d.teams || [d.team])[0]; document.title = d.titel + ', FC Frauenfeld';
      el.innerHTML = '<div class="fcf-ns-e"><div class="fcf-ns-o"><a class="fcf-ns-z" href="' + FCFB.liste() + '">‹ Alle News</a>' + FCFB.stift(d, 'fcf-ns-s', 'Bearbeiten') + '</div>' + FCFB.seite(d) + '<div class="fcf-ns-n"><button type="button">' + (d.news ? 'News' : 'Bericht') + ' teilen</button>' + (ein ? '<a href="' + FCFB.liste(ein) + '">Alle News ' + FCFB.esc(d.teamName) + '</a>' : '') + '</div></div>';
      var zeige; el.querySelector('.fcf-mb-b').onclick = function (e) { var b = e.target.closest('[data-bild]'); if (b) (zeige = zeige || galerie(d))(+b.dataset.bild); };
      el.querySelector('.fcf-ns-n button').onclick = function (e) { teilen(d, e.target); };
    });
  }
  /* Alle News mit Filter nach Team. «verein» sind die News, die nicht zu genau einem Team gehören. Der Filter steht in der Adresse, damit man ihn teilen kann. */
  function liste(el, t) {
    var geladen = {};
    function hole(id) { return geladen[id] = geladen[id] || FCFB.rpc('matchberichte_web', {team: id && id !== 'verein' ? id : null, anzahl: 60}); }
    function ein(x) { var l = x.teams || [x.team]; return l.length === 1 ? l[0] : 'verein'; }
    function zeige() {
      var gefragt = t;
      return Promise.all([hole(''), hole(t || '')]).then(function (e) {
        if (gefragt !== t) return;
        var l = e[1].slice().sort(function (a, b) { return a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0; }), namen = {};
        if (t === 'verein') l = l.filter(function (x) { return ein(x) === 'verein'; });
        e[0].concat(l).forEach(function (x) { namen[ein(x)] = ein(x) === 'verein' ? 'Verein' : x.teamName; });
        var ids = Object.keys(namen).sort(function (a, b) { return a === 'verein' ? 1 : b === 'verein' ? -1 : namen[a].localeCompare(namen[b], 'de'); });
        el.innerHTML = (/[?&]redaktion=1/.test(location.search) && FCFB.redaktion() ? '<div class="fcf-ns-r" role="status"><span>Auf diesem Gerät siehst du jetzt bei jeder News den Stift zum Bearbeiten.</span><button type="button" data-aus>Ausschalten</button></div>' : '') + (ids.length > 1 ? '<div class="fcf-ns-f" role="group" aria-label="Nach Team filtern">' + [''].concat(ids).map(function (id) { return '<button type="button" data-t="' + FCFB.esc(id) + '" aria-pressed="' + (id === t) + '">' + (id ? FCFB.esc(namen[id]) : 'Alle') + '</button>'; }).join('') + '</div>' : '') +
          '<div class="fcf-ns-l">' + (l.map(function (x) { return '<div class="fcf-mb">' + FCFB.karte(x, x.teamName, true) + '</div>'; }).join('') || '<p class="leer">Im Moment gibt es keine News.</p>') + '</div>';
      });
    }
    el.onclick = function (e) {
      if (e.target.closest('[data-aus]')) { FCFB.redaktion(false); location.href = FCFB.liste(); return; }
      var b = e.target.closest('[data-t]'); if (!b) return; t = b.getAttribute('data-t');
      history.replaceState(history.state, '', location.pathname + (t ? '?t=' + encodeURIComponent(t) : ''));
      zeige().then(function () { var n = el.querySelector('[data-t="' + t + '"]'); if (n) n.focus({preventScroll: true}); }).catch(function () { el.innerHTML = FEHLER; });
    };
    return zeige();
  }
  function start(el) {
    if (el.getAttribute('data-fertig')) return; el.setAttribute('data-fertig', '1'); el.innerHTML = '<p>Wird geladen …</p>';
    if (!document.getElementById('fcf-ns-css')) { var st = document.createElement('style'); st.id = 'fcf-ns-css'; st.textContent = CSS; document.head.appendChild(st); }
    var q = new URLSearchParams(location.search);
    (window.FCFB ? Promise.resolve() : new Promise(function (ok, err) { var s = document.createElement('script'); s.charset = 'utf-8'; s.src = BASIS + 'ansicht.js'; s.onload = ok; s.onerror = err; document.head.appendChild(s); }))
      .then(function () { FCFB.css(); return q.get('b') ? einzeln(el, q.get('b')) : liste(el, q.get('t') || ''); }).catch(function () { el.innerHTML = FEHLER; });
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-news-seite'), start); }
  window.fcfNewsSeite = alle;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
