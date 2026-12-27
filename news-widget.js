/* FCF News-Widget für die Vereins-Webseite (Holdsport): drei News oder Matchberichte aus FCF Staff nebeneinander, auf der Startseite zuerst die angepinnten, am Handy zum Wischen, darunter der Sponsor.
   Einbinden, auf der Startseite und auf jeder Teamseite genau gleich:
   <div class="fcf-news"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/news-widget.js"></script>
   Auf einer Teamseite erscheinen nur die News dieses Teams, auf allen anderen Seiten jene der Startseite. Das Team wird wie im Team-Widget am Namen der Seite erkannt (team-widget.js).
   data-team = Team in Worten, falls der Name der Seite nicht passt, z. B. data-team="Frauen 2. Liga". data-team="alle" zeigt überall alle Teams.
   Ohne News bleibt das Widget leer. Startseiten- und Team-Widget lassen ihre eigenen News weg, sobald dieses Widget auf der Seite steht. Darstellung: bericht/ansicht.js. */
(function () {
  if (window.fcfNewsWidget) return window.fcfNewsWidget();
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  function lade(datei, da) { return new Promise(function (ok, err) { if (da()) return ok(); var s = document.createElement('script'); s.charset = 'utf-8'; s.src = BASIS + datei; s.onload = ok; s.onerror = err; document.head.appendChild(s); }); }
  /* Kürzel des Teams oder leer für alle. Auf der Startseite (Adresse ohne Unterseite) wird nicht gesucht. */
  function team(box) {
    var fest = box.getAttribute('data-team');
    if (fest === 'alle' || !fest && !/^\/klub\/[^/]+\/(hold|sider)\//.test(location.pathname)) return Promise.resolve('');
    return lade('team-widget.js', function () { return window.fcfTeamWidget; }).then(function () { return fcfTeamWidget.team(box); });
  }
  function start(box) {
    if (box.getAttribute('data-fertig')) return; box.setAttribute('data-fertig', '1');
    /* Stand der Abschnitt eines anderen Widgets schon da, bevor dieses geladen war */
    if (!document.getElementById('fcf-news-css')) { var st = document.createElement('style'); st.id = 'fcf-news-css'; st.textContent = '.fcf-start [data-news],.fcf-team [data-berichte]{display:none!important}.fcf-news{max-width:1140px;margin:0 auto}.fcf-news>.fcf-mb{margin-top:0!important}'; document.head.appendChild(st); }
    var el = document.createElement('div'); box.innerHTML = ''; box.appendChild(el);
    Promise.all([team(box), lade('bericht/ansicht.js', function () { return window.FCFB; })]).then(function (x) { return FCFB.news(el, x[0]); }).catch(function () {});
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-news'), start); }
  window.fcfNewsWidget = alle;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
