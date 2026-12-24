/* FCF Widget «Matchprogramm» für die Vereins-Webseite: Banner mit Gegner, Zeit und Ort, am Spieltag mit Live-Stand. Antippen öffnet die Elternseite.
   Alle Teams, die heute oder in den nächsten 7 Tagen spielen:
   <div class="fcf-match"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/matchprogramm-widget.js"></script>
   Nur ein Team: <div class="fcf-match" data-team="FF14"></div>, Kürzel wie in FCF Staff.
   Es erscheinen nur Teams, bei denen der Trainer die Elternseite eingeschaltet hat. Ohne Spiel bleibt das Widget unsichtbar. Namen von Kindern stehen hier nie (Datenbank: au_widget in supabase/aufstellung.sql).
   Aussehen: eltern/ansicht.js. */
(function () {
  if (window.fcfMatch) return window.fcfMatch();
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN';
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var CSS = '.fcf-match{font:16px/1.4 Roboto,-apple-system,"Segoe UI",Arial,sans-serif;display:grid;gap:14px;max-width:620px;margin:0 auto}.fcf-match[hidden]{display:none}.fcf-match *{box-sizing:border-box}.fcf-match a{display:block;border-radius:14px;overflow:hidden;color:inherit;text-decoration:none;border:1px solid #d5dae2;background:#fff}.fcf-match a:focus-visible{outline:3px solid #1f6fe0;outline-offset:2px}.fcf-match .fm-u{display:flex;justify-content:space-between;gap:10px;padding:11px 16px;font-weight:600;color:#1c2230}.fcf-match .fm-u span+span{color:#b00d10;white-space:nowrap}';
  var ansicht = null;
  function lib() { return ansicht = ansicht || new Promise(function (ok, no) { if (window.FCFE) return ok(); var s = document.createElement('script'); s.charset = 'utf-8'; s.src = BASIS + 'eltern/ansicht.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }).then(function () { var c = document.createElement('style'); c.textContent = FCFE.CSS + CSS; document.head.appendChild(c); }); }
  function start(box) {
    if (box.fcfMatch) return; box.fcfMatch = 1; box.hidden = true; var team = box.getAttribute('data-team') || null, d = null, ab = 0;
    function zeichne() {
      if (!d) return; var h = d.spiele.map(function (x) { var l = FCFE.lage(x.spiel, ab); return '<a href="' + BASIS + 'eltern/?t=' + encodeURIComponent(x.team) + '" target="_blank" rel="noopener">' + FCFE.banner(x, ab) + '<div class="fm-u"><span>' + FCFE.esc(x.name) + '</span><span>' + (l && l !== 'Spielende' && x.spiel.tore ? 'Live verfolgen' : 'Zum Matchprogramm') + ' \u203a</span></div></a>'; }).join('');
      if (box.fcfHtml !== h) { box.fcfHtml = h; box.innerHTML = h; } box.hidden = !h;
    }
    function lade() {
      var t0 = Date.now();
      Promise.all([fetch(SB + '/rest/v1/rpc/au_widget', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({team: team})}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }), lib()])
        .then(function (r) { d = r[0]; ab = d.jetzt - (t0 + Date.now()) / 2; zeichne(); }).catch(function () {})
        .then(function () { var live = d && d.spiele.some(function (x) { return FCFE.laeuft(x.spiel, ab); }); setTimeout(lade, document.hidden ? 600000 : live ? 30000 : 300000); });
    }
    lade(); setInterval(function () { if (d && d.spiele.some(function (x) { return x.spiel.u; })) zeichne(); }, 1000);
  }
  window.fcfMatch = function () { Array.prototype.forEach.call(document.querySelectorAll('.fcf-match'), start); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', window.fcfMatch); else window.fcfMatch();
})();
