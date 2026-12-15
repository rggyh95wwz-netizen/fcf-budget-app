/* FCF Sponsoren-Widget für die Vereins-Webseite (Holdsport). Zeigt die Logos der Sponsoren mit laufendem Vertrag, live aus FCF Staff (Menü Sponsoren).
   Einbinden:
   <div class="fcf-sponsoren" data-team="DAMEN1" data-titel="Unsere Sponsoren"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/sponsoren-widget.js"></script>
   data-team = Team-ID in FCF Staff (leer = Vereinssponsoren, also Verträge ohne Team). data-verein="ja" zeigt zusätzlich die Vereinssponsoren.
   Startseite: <div class="fcf-sponsoren" data-ansicht="start" data-link="…/sider/sponsoring"></div> zeigt Hauptsponsoren (gross), Goldpartner (mittel) und Partner (Band),
   gesteuert in FCF Staff unter Sponsoren › Startseite (Funktion sponsoren_start).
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
    st.textContent += '.fcf-st{font-family:Lato,Arial,sans-serif;text-align:center}' +
      '.fcf-st-h{font-size:13px;color:#888;letter-spacing:.08em;text-transform:uppercase;border-bottom:1px dotted #bbb;padding-bottom:4px;margin:0 0 12px}' +
      '.fcf-st-reihe{display:grid;gap:24px 28px;margin:0 0 26px;align-items:center}' +
      '.fcf-st-haupt{grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}.fcf-st-gold{grid-template-columns:repeat(auto-fit,minmax(170px,1fr))}' +
      '.fcf-st a,.fcf-st div.fcf-st-l{display:flex;align-items:center;justify-content:center;text-decoration:none;color:#111}' +
      '.fcf-st img{max-width:100%;object-fit:contain;transition:transform .15s}.fcf-st a:hover img{transform:scale(1.04)}' +
      '.fcf-st-haupt .fcf-st-l{height:150px}.fcf-st-haupt img{max-height:150px}.fcf-st-gold .fcf-st-l{height:90px}.fcf-st-gold img{max-height:90px}' +
      '.fcf-st-band{overflow:hidden;margin:0 0 20px;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}' +
      '.fcf-st-zug{display:flex;gap:44px;width:max-content;align-items:center}.fcf-st-band.lauf .fcf-st-zug{animation:fcfStLauf var(--d,40s) linear infinite}.fcf-st-band.lauf:hover .fcf-st-zug{animation-play-state:paused}' +
      '.fcf-st-band:not(.lauf) .fcf-st-zug{margin:0 auto;flex-wrap:wrap;justify-content:center;width:auto}' +
      '.fcf-st-band .fcf-st-l{height:60px;min-width:110px}.fcf-st-band img{max-height:60px;max-width:170px}' +
      '@keyframes fcfStLauf{from{transform:translateX(0)}to{transform:translateX(-50%)}}@media (prefers-reduced-motion:reduce){.fcf-st-band.lauf .fcf-st-zug{animation:none}}' +
      '.fcf-st-mono{font-weight:900;color:' + RED + ';font-size:18px}.fcf-st a.fcf-spo-werden{display:inline-block;width:auto;color:' + RED + '}.fcf-st a.fcf-spo-werden:hover{color:#fff}';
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
  /* Startseite: drei Stufen aus sponsoren_start (haupt, gold, partner), Reihenfolge wie in FCF Staff */
  function logo(s) {
    var u = sicher(s.webseite), inner = s.logo ? '<img src="' + esc(bild(s.logo)) + '" alt="' + esc(s.firma) + '" referrerpolicy="no-referrer" loading="lazy">' : '<span class="fcf-st-mono">' + esc(s.firma) + '</span>';
    return u ? '<a class="fcf-st-l" href="' + esc(u) + '" target="_blank" rel="noopener" title="' + esc(s.firma) + '">' + inner + '</a>' : '<div class="fcf-st-l" title="' + esc(s.firma) + '">' + inner + '</div>';
  }
  function start(box) {
    box.setAttribute('data-fertig', '1');
    var link = box.getAttribute('data-link') || '';
    fetch(SB + '/rest/v1/rpc/sponsoren_start', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: '{}'})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (l) {
        var g = function (k) { return l.filter(function (s) { return s.stufe === k; }); }, h = g('haupt'), go = g('gold'), p = g('partner');
        if (!l.length) { box.style.display = 'none'; return; }
        var html = '<div class="fcf-st">';
        if (h.length) html += '<div class="fcf-st-reihe fcf-st-haupt">' + h.map(function (s) { return '<div><p class="fcf-st-h">Hauptsponsor</p>' + logo(s) + '</div>'; }).join('') + '</div>';
        if (go.length) html += '<p class="fcf-st-h">Goldpartner</p><div class="fcf-st-reihe fcf-st-gold">' + go.map(logo).join('') + '</div>';
        if (p.length) html += '<p class="fcf-st-h">Partner</p><div class="fcf-st-band"><div class="fcf-st-zug">' + p.map(logo).join('') + '</div></div>';
        if (link) html += '<a class="fcf-spo-werden" href="' + esc(link) + '">Sponsor werden →</a>';
        box.innerHTML = html + '</div>';
        var band = box.querySelector('.fcf-st-band');
        if (band) setTimeout(function () { var z = band.firstChild; z.style.cssText = 'flex-wrap:nowrap;width:max-content'; var w = z.scrollWidth; z.style.cssText = ''; if (w > band.clientWidth + 10) { z.innerHTML += z.innerHTML; band.classList.add('lauf'); z.style.setProperty('--d', Math.max(20, p.length * 5) + 's'); } }, 300);
      }).catch(function () { box.style.display = 'none'; });
  }
  var boxen = document.querySelectorAll('.fcf-sponsoren:not([data-fertig])');
  for (var i = 0; i < boxen.length; i++) (boxen[i].getAttribute('data-ansicht') === 'start' ? start : laden)(boxen[i]);
})();
