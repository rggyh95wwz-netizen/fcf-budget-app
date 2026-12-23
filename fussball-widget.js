/* FCF «Fussball für Alle» für die Vereins-Webseite (Holdsport): nächste Nachmittage mit freien Plätzen. Gepflegt in FCF Staff (Verein › Angebote).
   Einbinden:
   <div class="fcf-fussball"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/fussball-widget.js"></script>
   Zeigt nur an. Anmelden, Karte einlösen und Mitteilungen laufen auf der eigenen Seite (fussball/). Bei neuer Adresse nur SEITE anpassen. */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', SEITE = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/fussball/', RED = '#d0312d';
  var MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'], TAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function dat(s) { var p = s.split('-'); return TAG[new Date(+p[0], p[1] - 1, +p[2]).getDay()] + ', ' + +p[2] + '. ' + MON[p[1] - 1]; }
  function uhr(t) { return t.von.replace(':', '.') + ' bis ' + t.bis.replace(':', '.') + ' Uhr'; }
  function stand(t) { return t.status === 'abgesagt' ? '<b class="no">Abgesagt</b>' : !t.plaetze ? '<small>Noch keine Plätze</small>' : t.frei < 1 ? '<b class="no">Ausgebucht</b>' : '<b class="ok">' + t.frei + ' frei</b>'; }
  if (!document.getElementById('fcf-ff-css')) {
    var st = document.createElement('style'); st.id = 'fcf-ff-css';
    st.textContent = '.fcf-fussball{font-family:Lato,Arial,sans-serif;color:#222;max-width:1100px;font-size:16px;line-height:1.5}.fcf-fussball *{box-sizing:border-box}' +
      '.fcf-ff-k{background:#fff;border-radius:8px;border-top:4px solid ' + RED + ';box-shadow:0 2px 8px rgba(0,0,0,.12);padding:18px}.fcf-ff-k h3{margin:0 0 6px;font-size:22px;line-height:1.25;color:#222}.fcf-ff-k p{margin:0 0 12px;white-space:pre-line;max-width:70ch}' +
      '.fcf-ff-l{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:10px;margin:0 0 16px;padding:0;list-style:none}.fcf-ff-l li{margin:0;padding:12px 14px;border:1px solid #ddd;border-radius:8px;display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.fcf-ff-l li:before{content:none}.fcf-ff-l small{display:block;color:#555;font-size:14px}.fcf-ff-l b{white-space:nowrap}.fcf-ff-k .ok{color:#17693a}.fcf-ff-k .no{color:#8e1e1b}' +
      '.fcf-ff-b{display:flex;flex-wrap:wrap;gap:10px}.fcf-fussball a.fcf-ff-a{font-weight:bold;background:' + RED + ';color:#fff;border:2px solid ' + RED + ';border-radius:6px;padding:11px 22px;min-height:46px;text-decoration:none}.fcf-fussball a.fcf-ff-a.leer{background:#fff;color:' + RED + '}.fcf-ff-a:focus-visible{outline:3px solid #222;outline-offset:2px}';
    document.head.appendChild(st);
  }
  /* Zeit und Ort nur dann bei jedem Termin wiederholen, wenn sie nicht überall gleich sind */
  function bau(w) {
    var t = w.termine, gleich = t.length && t.every(function (x) { return x.von === t[0].von && x.bis === t[0].bis && x.ort === t[0].ort; });
    return '<div class="fcf-ff-k"><h3>' + esc(w.titel) + '</h3>' + (w.text ? '<p>' + esc(w.text) + '</p>' : '') + (w.fuer ? '<p>' + esc(w.fuer) + '</p>' : '') + (gleich ? '<p>' + uhr(t[0]) + (t[0].ort ? ', ' + esc(t[0].ort) : '') + '</p>' : '') +
      (t.length ? '<ul class="fcf-ff-l">' + t.map(function (x) {
        var z = [gleich ? '' : uhr(x) + (x.ort ? ', ' + esc(x.ort) : ''), esc(x.hinweis), x.status === 'abgesagt' ? esc(x.grund) : ''].filter(Boolean).join('<br>');
        return '<li><span><b>' + dat(x.datum) + '</b>' + (z ? '<small>' + z + '</small>' : '') + '</span>' + stand(x) + '</li>'; }).join('') + '</ul>' : '<p>Im Moment sind keine Nachmittage geplant.</p>') +
      '<div class="fcf-ff-b"><a class="fcf-ff-a" href="' + SEITE + '" target="_blank" rel="noopener">Anmelden</a>' + (w.whatsapp ? '<a class="fcf-ff-a leer" href="' + esc(w.whatsapp) + '" target="_blank" rel="noopener">WhatsApp-Kanal</a>' : '') + '</div></div>';
  }
  function start() {
    var l = document.querySelectorAll('.fcf-fussball:not([data-an])'); if (!l.length) return;
    [].forEach.call(l, function (el) { el.setAttribute('data-an', ''); });
    fetch(SB + '/rest/v1/rpc/ff_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: '{}'}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (w) { return w.aktiv ? bau(w) : ''; }).catch(function () { return '<div class="fcf-ff-k"><p>Die Termine sind im Moment nicht erreichbar.</p><a class="fcf-ff-a" href="' + SEITE + '" target="_blank" rel="noopener">Zur Anmeldung</a></div>'; })
      .then(function (h) { [].forEach.call(l, function (el) { el.innerHTML = h; }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
