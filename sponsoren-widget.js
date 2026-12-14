/* FCF Sponsoren-Widget für die Vereins-Webseite (Holdsport). Zeigt die Logos der Sponsoren mit laufendem Vertrag, live aus FCF Staff (Menü Sponsoren).
   Einbinden:
   <div class="fcf-sponsoren" data-team="DAMEN1" data-titel="Unsere Sponsoren"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/sponsoren-widget.js"></script>
   data-team = Team-ID in FCF Staff (leer = Vereinssponsoren, also Verträge ohne Team). data-verein="ja" zeigt zusätzlich die Vereinssponsoren.
   data-link = Ziel für «Sponsor werden», erscheint nur solange keine Sponsoren hinterlegt sind (leer = kein Link). Logo darf ein Speicherpfad oder eine volle https-URL sein. Öffentlich sind nur Name, Webseite und Logo (Funktion sponsoren_web). */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', RED = '#dc2626';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function bild(p) { if (/^https:\/\//i.test(p || '')) return p; return p ? SB + '/storage/v1/object/public/patronate/' + String(p).split('/').map(encodeURIComponent).join('/') : ''; }
  function sicher(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  function ini(s) { return String(s || '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); }
  if (!document.getElementById('fcf-spo-css')) {
    var st = document.createElement('style'); st.id = 'fcf-spo-css';
    st.textContent = '.fcf-sponsoren{font-family:Lato,Arial,sans-serif}' +
      '.fcf-spo-titel{font-size:20px;font-weight:900;margin:0 0 12px;color:#111}' +
      '.fcf-spo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px}' +
      '.fcf-spo-k{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:14px 12px 10px;display:flex;flex-direction:column;align-items:center;gap:8px;text-decoration:none;color:#111;transition:transform .15s,box-shadow .15s}' +
      'a.fcf-spo-k:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(0,0,0,.1)}' +
      '.fcf-spo-logo{height:70px;width:100%;display:flex;align-items:center;justify-content:center}.fcf-spo-logo img{max-height:70px;max-width:100%;object-fit:contain}' +
      '.fcf-spo-mono{width:60px;height:60px;border-radius:50%;background:#fef2f2;color:' + RED + ';display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:900}' +
      '.fcf-spo-name{font-size:13px;font-weight:700;text-align:center;line-height:1.25}' +
      '.fcf-spo-werden{display:inline-block;margin-top:14px;font-size:14px;color:' + RED + ';font-weight:700;text-decoration:none;border:1px solid ' + RED + ';border-radius:999px;padding:6px 14px}.fcf-spo-werden:hover{background:' + RED + ';color:#fff}';
    document.head.appendChild(st);
  }
  function holen(team) {
    return fetch(SB + '/rest/v1/rpc/sponsoren_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({team: team || null})})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function laden(box) {
    box.setAttribute('data-fertig', '1');
    var team = box.getAttribute('data-team') || '', titel = box.getAttribute('data-titel') || '', link = box.getAttribute('data-link') || '', verein = box.getAttribute('data-verein') === 'ja' && team;
    Promise.all([holen(team), verein ? holen('') : Promise.resolve([])]).then(function (r) {
      var gesehen = {}, l = r[0].concat(r[1]).filter(function (s) { var k = s.firma; if (gesehen[k]) return false; gesehen[k] = 1; return true; });
      l.sort(function (a, b) { return String(a.firma).localeCompare(String(b.firma), 'de'); });
      if (!l.length && !link) { box.style.display = 'none'; return; }
      box.innerHTML = (titel ? '<p class="fcf-spo-titel">' + esc(titel) + '</p>' : '') +
        (l.length ? '<div class="fcf-spo-grid">' + l.map(function (s) {
          var u = sicher(s.webseite), tag = u ? 'a' : 'div';
          return '<' + tag + ' class="fcf-spo-k"' + (u ? ' href="' + esc(u) + '" target="_blank" rel="noopener"' : '') + ' title="' + esc(s.firma) + '"><div class="fcf-spo-logo">' +
            (s.logo ? '<img src="' + esc(bild(s.logo)) + '" alt="' + esc(s.firma) + '" loading="lazy">' : '<div class="fcf-spo-mono">' + esc(ini(s.firma)) + '</div>') +
            '</div><div class="fcf-spo-name">' + esc(s.firma) + '</div></' + tag + '>';
        }).join('') + '</div>' : '') +
        (link && !l.length ? '<a class="fcf-spo-werden" href="' + esc(link) + '">Sponsor werden</a>' : '');
    }).catch(function () { box.style.display = 'none'; });
  }
  var boxen = document.querySelectorAll('.fcf-sponsoren:not([data-fertig])');
  for (var i = 0; i < boxen.length; i++) laden(boxen[i]);
})();
