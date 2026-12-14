/* FCF Patronate-Widget für die Vereins-Webseite (Holdsport). Lädt die sichtbaren Patronate eines Teams live aus FCF Staff (Supabase, nur lesen).
   Einbinden:
   <div class="fcf-patronate" data-team="H1" data-kontakt="sponsoring@fcf.ch" data-intro="Text über den Karten"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/patronate-widget.js"></script>
   data-team = Team-ID in FCF Staff (z. B. DAMEN1, H1). data-kontakt: Mail für «Patronat übernehmen» (leer = kein Button).
   «Patronat übernehmen» öffnet das Sponsoring-Formular (sponsoring-formular.js) mit der Person vorgewählt; der Mail-Link bleibt als Ersatz. */
(function () {
  var BASIS = (document.currentScript && document.currentScript.src || 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/patronate-widget.js').replace(/[^/]*$/, '');
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', RED = '#dc2626';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function ini(s) { return String(s || '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); }
  function bild(p) { return p ? SB + '/storage/v1/object/public/patronate/' + String(p).split('/').map(encodeURIComponent).join('/') : ''; }
  function sicher(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  if (!document.getElementById('fcf-pat-css')) {
    var st = document.createElement('style'); st.id = 'fcf-pat-css';
    st.textContent = '.fcf-patronate{font-family:Lato,sans-serif}' +
      '.fcf-pat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:18px}' +
      '.fcf-pat-card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.07);display:flex;flex-direction:column;transition:transform .15s,box-shadow .15s}' +
      '.fcf-pat-card:hover{transform:translateY(-3px);box-shadow:0 8px 22px rgba(0,0,0,.12)}' +
      '.fcf-pat-foto{position:relative;aspect-ratio:4/4.5;background:linear-gradient(160deg,#fde2e2,#f87171);overflow:hidden}' +
      '.fcf-pat-foto img{width:100%;height:100%;object-fit:cover;object-position:top center;display:block}' +
      '.fcf-pat-ini{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:44px;font-weight:900;color:#fff;opacity:.9}' +
      '.fcf-pat-badge{position:absolute;left:10px;top:10px;background:' + RED + ';color:#fff;font-weight:900;font-size:20px;min-width:38px;height:38px;border-radius:8px;display:flex;align-items:center;justify-content:center;padding:0 6px;box-shadow:0 2px 6px rgba(0,0,0,.25)}' +
      '.fcf-pat-head{background:' + RED + ';color:#fff;padding:10px 14px}.fcf-pat-name{font-size:16px;font-weight:700;line-height:1.2}.fcf-pat-pos{font-size:12px;opacity:.85;margin-top:2px}' +
      '.fcf-pat-body{padding:12px 14px 14px;display:flex;flex-direction:column;align-items:center;gap:6px;flex:1}' +
      '.fcf-pat-label{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6b7280}' +
      '.fcf-pat-logo{height:70px;width:100%;display:flex;align-items:center;justify-content:center}.fcf-pat-logo a{display:flex;align-items:center;justify-content:center;height:100%;width:100%}' +
      '.fcf-pat-logo img{max-height:70px;max-width:100%;object-fit:contain}' +
      '.fcf-pat-mono{width:60px;height:60px;border-radius:50%;background:#fef2f2;color:' + RED + ';display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:900}' +
      '.fcf-pat-patron{font-size:13px;font-weight:700;color:#111;text-align:center}.fcf-pat-patron a{color:#111;text-decoration:none}.fcf-pat-patron a:hover{color:' + RED + '}' +
      '.fcf-pat-frei .fcf-pat-body{background:repeating-linear-gradient(45deg,#fff,#fff 10px,#fafafa 10px,#fafafa 20px)}' +
      '.fcf-pat-cta{font-size:13px;color:' + RED + ';text-decoration:none;font-weight:700;border:1px solid ' + RED + ';border-radius:999px;padding:5px 12px}.fcf-pat-cta:hover{background:' + RED + ';color:#fff}';
    document.head.appendChild(st);
  }
  function karte(p, kontakt) {
    var frei = !p.patron, h = '<div class="fcf-pat-card' + (frei ? ' fcf-pat-frei' : '') + '"><div class="fcf-pat-foto">' +
      (p.foto ? '<img src="' + esc(bild(p.foto)) + '" alt="' + esc(p.name) + '" loading="lazy">' : '<div class="fcf-pat-ini">' + esc(ini(p.name)) + '</div>') +
      (p.nummer ? '<div class="fcf-pat-badge">' + esc(p.nummer) + '</div>' : '') + '</div>' +
      '<div class="fcf-pat-head"><div class="fcf-pat-name">' + esc(p.name) + '</div>' + (p.position ? '<div class="fcf-pat-pos">' + esc(p.position) + '</div>' : '') + '</div>' +
      '<div class="fcf-pat-body"><div class="fcf-pat-label">Patronat</div>';
    if (frei) h += '<div class="fcf-pat-patron" style="color:#6b7280">Noch frei</div>' + (kontakt ? '<a class="fcf-pat-cta" data-patronat="' + esc(p.id) + '" href="mailto:' + esc(kontakt) + '?subject=' + encodeURIComponent('Patronat für ' + p.name) + '">Patronat übernehmen</a>' : '');
    else {
      var link = sicher(p.link), logo = p.logo ? '<img src="' + esc(bild(p.logo)) + '" alt="' + esc(p.patron) + '" loading="lazy">' : '<div class="fcf-pat-mono">' + esc(ini(p.patron)) + '</div>';
      var a = function (x) { return link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + x + '</a>' : x; };
      h += '<div class="fcf-pat-logo">' + a(logo) + '</div><div class="fcf-pat-patron">' + a(esc(p.patron)) + '</div>';
    }
    return h + '</div></div>';
  }
  // Klick auf «Patronat übernehmen»: Formular laden und als Fenster öffnen (klappt das nicht, geht der Mail-Link auf)
  function formular(id, a) {
    if (window.FCFSponsoring) return window.FCFSponsoring.oeffnen({patronatId: id, paket: 'spieler'});
    var s = document.createElement('script'); s.src = BASIS + 'sponsoring-formular.js';
    s.onload = function () { window.FCFSponsoring ? window.FCFSponsoring.oeffnen({patronatId: id, paket: 'spieler'}) : (location.href = a.href); };
    s.onerror = function () { location.href = a.href; };
    document.head.appendChild(s);
  }
  if (!window.__fcfPatKlick) {
    window.__fcfPatKlick = true;
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('.fcf-pat-cta[data-patronat]');
      if (!a || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); formular(a.getAttribute('data-patronat'), a);
    });
  }
  function laden(box) {
    box.setAttribute('data-fertig', '1');
    var team = box.getAttribute('data-team') || '', kontakt = box.getAttribute('data-kontakt') || '', intro = box.getAttribute('data-intro') || '';
    box.innerHTML = '<p style="color:#6b7280">Patronate werden geladen …</p>';
    fetch(SB + '/rest/v1/patronate?select=id,name,nummer,position,patron,link,foto,logo&teamId=eq.' + encodeURIComponent(team) + '&order=pos.asc.nullslast,name.asc', {headers: {apikey: KEY}})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (l) {
        box.innerHTML = (intro ? '<p style="margin:0 0 14px;color:#6b7280">' + esc(intro) + '</p>' : '') +
          (l.length ? '<div class="fcf-pat-grid">' + l.map(function (p) { return karte(p, kontakt); }).join('') + '</div>' : '<p style="color:#6b7280">Noch keine Patronate erfasst.</p>');
      })
      .catch(function () { box.innerHTML = '<p style="color:#6b7280">Patronate konnten nicht geladen werden.</p>'; });
  }
  var boxen = document.querySelectorAll('.fcf-patronate:not([data-fertig])');
  for (var i = 0; i < boxen.length; i++) laden(boxen[i]);
})();
