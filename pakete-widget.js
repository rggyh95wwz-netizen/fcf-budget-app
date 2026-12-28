/* FCF Sponsoring-Pakete als Block auf der Vereins-Webseite (Holdsport). Daten live aus FCF Staff (Sponsoren › Pakete, Funktion sponsor_pakete_web):
   nur aktive Pakete, vergebene begrenzte Optionen erscheinen nicht.
   Einbinden (Einbettungs-Block):
   <div class="fcf-pakete"></div>                     alle aktiven Pakete
   <div class="fcf-pakete" data-paket="maedchen"></div> nur ein Paket (mehrere mit Komma)
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/pakete-widget.js"></script>
   «Buchen» kreuzt die Option im Sponsoring-Formular auf derselben Seite an (sonst Link auf die Seite «Sponsoring»). */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', RED = '#d0312d';
  var BASIS = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/', PROSPEKT = BASIS + 'sponsoring.html';
  var FORM = 'https://www.holdsport.net/klub/fc-frauenfeld--2/sider/sponsoring';
  var RH = {jahr: 'pro Jahr', saison: 'pro Saison', halbjahr: 'pro Halbjahr'};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function bild(p) { return /^https:\/\//i.test(p || '') ? p : p ? SB + '/storage/v1/object/public/patronate/' + String(p).split('/').map(encodeURIComponent).join('/') : ''; }
  // Absätze; Zeilen mit «+ Titel: Text» werden Kacheln, eine Zeile direkt darüber ihre Überschrift
  function absaetze(t) {
    return String(t || '').split(/\n\s*\n/).filter(function (x) { return x.trim(); }).map(function (x) {
      var z = x.trim().split('\n'), k = z.filter(function (l) { return /^\s*\+\s/.test(l); }), r = z.filter(function (l) { return !/^\s*\+\s/.test(l); });
      if (!k.length) return '<p>' + esc(x.trim()).replace(/\n/g, '<br>') + '</p>';
      return (r.length ? '<div class="fcf-pk-kt">' + esc(r.join(' ').trim().replace(/:$/, '')) + '</div>' : '') + '<div class="fcf-pk-kacheln">' + k.map(function (l) {
        var m = l.replace(/^\s*\+\s+/, '').match(/^([^:]{1,60}):\s*(.*)$/); return '<div>' + (m ? '<b>' + esc(m[1]) + '</b>' + esc(m[2]) : esc(l.replace(/^\s*\+\s+/, ''))) + '</div>'; }).join('') + '</div>';
    }).join('');
  }
  var daten = null;
  function laden() {
    return daten || (daten = fetch(SB + '/rest/v1/rpc/sponsor_pakete_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: '{}'})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }));
  }
  function stil() {
    if (document.getElementById('fcf-pk-stil')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,300;1,800&display=swap'; document.head.appendChild(l);
    var s = document.createElement('style'); s.id = 'fcf-pk-stil';
    s.textContent = '.fcf-pk{font-family:inherit;color:#1d1d1f}.fcf-pk *{box-sizing:border-box}' +
      '.fcf-pk-karte{background:#f7f7f7;background-image:repeating-linear-gradient(45deg,rgba(0,0,0,.022) 0 2px,transparent 2px 5px),repeating-linear-gradient(-45deg,rgba(0,0,0,.022) 0 2px,transparent 2px 5px);border-top:5px solid ' + RED + ';border-radius:6px;padding:22px 24px;margin:0 0 22px;box-shadow:0 2px 10px rgba(0,0,0,.08)}' +
      '.fcf-pk h3{margin:0 0 10px;line-height:.95;text-transform:uppercase;font-family:"Barlow Condensed","Arial Narrow",sans-serif}' +
      '.fcf-pk h3 .d{display:block;font-weight:300;font-style:italic;font-size:22px;letter-spacing:.04em;color:#333}.fcf-pk h3 .f{display:block;font-weight:800;font-style:italic;font-size:34px;color:' + RED + ';margin-left:.3em}' +
      '.fcf-pk-unter{font-weight:700;margin:0 0 12px}.fcf-pk-oben{display:flex;gap:22px;align-items:flex-start;flex-wrap:wrap}.fcf-pk-text{flex:1 1 320px}.fcf-pk-text p{margin:0 0 10px;line-height:1.5}' +
      '.fcf-pk-bilder{flex:0 1 320px;display:flex;flex-direction:column;gap:8px}.fcf-pk-bilder img{width:100%;border-radius:4px;background:#fff}' +
      '.fcf-pk-kt{font-weight:700;text-transform:uppercase;font-size:12.5px;letter-spacing:.04em;margin:14px 0 8px}.fcf-pk-kacheln{display:grid;grid-template-columns:repeat(auto-fit,minmax(max(210px,34%),1fr));gap:10px;margin:0 0 12px}' +
      '.fcf-pk-kacheln div{background:#fff;border-left:4px solid ' + RED + ';border-radius:4px;padding:10px 12px;font-size:14px;line-height:1.4}.fcf-pk-kacheln b{display:block;font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-style:italic;font-weight:800;font-size:20px;line-height:1.1;text-transform:uppercase;color:' + RED + ';margin-bottom:3px}' +
      '.fcf-pk-tab{width:100%;border-collapse:collapse;margin:14px 0 6px;font-size:15px}.fcf-pk-tab td{padding:10px 8px;border-top:1px solid #ddd;vertical-align:top}' +
      '.fcf-pk-tab .n{font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-style:italic;font-weight:800;text-transform:uppercase;color:' + RED + ';font-size:20px;width:30%}' +
      '.fcf-pk-tab .p{font-weight:700;white-space:nowrap}.fcf-pk-tab small{display:block;color:#555;font-size:13px;margin-top:2px}.fcf-pk-tab .b{text-align:right;width:1%}' +
      '.fcf-pk-tab .i{width:300px;padding:14px 16px 14px 0}.fcf-pk-tab .i img{display:block;width:100%;border-radius:6px}.fcf-pk-tab.mit .n{width:22%}.fcf-pk-tab.mit td{padding-top:14px}' +
      '.fcf-pk-btn{display:inline-block;background:' + RED + ';color:#fff!important;border:0;border-radius:3px;padding:7px 14px;font-weight:700;font-size:14px;cursor:pointer;text-decoration:none;white-space:nowrap}.fcf-pk-btn:hover{background:#b4231f}' +
      '.fcf-pk-info{font-size:14px;margin:8px 0 0;line-height:1.5}.fcf-pk-info b{text-transform:uppercase;font-size:12.5px;letter-spacing:.03em}' +
      '.fcf-pk-box{background:#f3c9cc;padding:10px 14px;margin:12px 0 0;font-size:14px;line-height:1.5}.fcf-pk-box b{display:block;text-transform:uppercase;font-size:12px;letter-spacing:.06em}' +
      '.fcf-pk-dank{border-top:1px solid #ddd;margin-top:18px;padding-top:18px}.fcf-pk-dank h3 .f{font-size:28px}.fcf-pk-dank p{margin:10px 0 0;line-height:1.6}.fcf-pk-logos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-top:14px}.fcf-pk-logos a,.fcf-pk-logos span{display:flex;align-items:center;justify-content:center;height:84px;background:#fff;border:1px solid #e2e2e2;border-radius:6px;padding:10px}.fcf-pk-logos img{max-width:100%;max-height:100%;object-fit:contain}' +
      '.fcf-pk-fuss{margin:4px 0 0;font-size:15px}.fcf-pk-fuss a{color:' + RED + ';font-weight:700}' +
      '@media(max-width:600px){.fcf-pk-karte{padding:16px}.fcf-pk-tab td{display:block;border:0;padding:2px 0}.fcf-pk-tab tr{display:block;border-top:1px solid #ddd;padding:10px 0}.fcf-pk-tab .b{text-align:left;width:auto;padding-top:6px}.fcf-pk-tab .i,.fcf-pk-tab.mit .n{width:auto}.fcf-pk-tab.mit td{padding-top:2px}.fcf-pk-tab .i{padding:4px 0 8px}}';
    document.head.appendChild(s);
  }
  // Kinder-Patronat: Dank an alle, die genannt sein möchten (Funktion kinder_dank_web, nur bezahlte Patronate)
  function dank(box) {
    var ziel = box.querySelector('[data-kinderdank]'); if (!ziel) return;
    fetch(SB + '/rest/v1/rpc/kinder_dank_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: '{}'}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      var logos = d.logos || [], namen = (d.namen || []).map(esc); if (!logos.length && !namen.length) return;
      if (d.weitere) namen.push('und weitere, die nicht genannt sein möchten');
      ziel.innerHTML = '<div class="fcf-pk-dank"><h3><span class="d">Saison ' + esc(d.saison) + '</span><span class="f">Sie ermöglichen Kindern Fussball</span></h3>' +
        (logos.length ? '<div class="fcf-pk-logos">' + logos.map(function (l) { var i = '<img src="' + esc(bild(l.logo)) + '" alt="' + esc(l.name) + '" title="' + esc(l.name) + '" loading="lazy">'; return /^https?:\/\//i.test(l.webseite || '') ? '<a href="' + esc(l.webseite) + '" target="_blank" rel="noopener">' + i + '</a>' : '<span>' + i + '</span>'; }).join('') + '</div>' : '') +
        (namen.length ? '<p>' + namen.join(' · ') + '</p>' : '') + '</div>';
    }).catch(function () {});
  }
  function karte(p) {
    var mit = (p.optionen || []).some(function (o) { return o.bild; });
    var os = (p.optionen || []).map(function (o) {
      var rh = o.rhythmus && RH[o.rhythmus] && !/(pro|einmalig)/.test(o.preisText || '') ? ' ' + RH[o.rhythmus] : '';
      var zus = [o.aufteilung, o.hinweis].filter(Boolean).map(esc).join('<br>');
      return '<tr>' + (mit ? '<td class="i">' + (o.bild ? '<img src="' + esc(bild(o.bild)) + '" alt="" loading="lazy">' : '') + '</td>' : '') + '<td class="n">' + esc(o.name) + '</td><td><span class="p">' + esc(o.preisText || (o.betrag ? 'CHF ' + o.betrag : '')) + rh + '</span>' + (zus ? '<small>' + zus + '</small>' : '') + '</td>' +
        '<td class="b"><a class="fcf-pk-btn" data-buchen="' + esc(o.id) + '" href="' + FORM + '?paket=' + encodeURIComponent(o.id) + '#sponsoring">' + (o.id === 'kind' ? 'Patronat übernehmen' : 'Buchen') + '</a></td></tr>';
    }).join('');
    var bilder = (p.bilder || []).map(function (b) { return '<img src="' + esc(bild(b)) + '" alt="" loading="lazy">'; }).join('');
    return '<div class="fcf-pk-karte" id="paket-' + esc(p.id) + '"><h3><span class="d">' + esc(p.gruppe || 'Sponsoring') + '</span><span class="f">' + esc(p.titel) + '</span></h3>' +
      (p.untertitel ? '<p class="fcf-pk-unter">' + esc(p.untertitel) + '</p>' : '') +
      '<div class="fcf-pk-oben"><div class="fcf-pk-text">' + absaetze(p.beschreibung) + '</div>' + (bilder ? '<div class="fcf-pk-bilder">' + bilder + '</div>' : '') + '</div>' +
      '<table class="fcf-pk-tab' + (mit ? ' mit' : '') + '"><tbody>' + os + '</tbody></table>' +
      (p.laufzeit ? '<p class="fcf-pk-info"><b>Laufzeit:</b> ' + esc(p.laufzeit) + '</p>' : '') +
      (p.leistungen ? '<div class="fcf-pk-box"><b>Das erhalten Sie</b>' + esc(p.leistungen).replace(/\n/g, '<br>') + '</div>' : '') +
      '<p class="fcf-pk-fuss" style="margin-top:12px"><a href="' + PROSPEKT + '#' + encodeURIComponent(p.id) + '" target="_blank" rel="noopener">Im Prospekt ansehen ›</a></p>' + (p.id === 'kind' ? '<div data-kinderdank></div>' : '') + '</div>';
  }
  // «Buchen»: Option im Formular derselben Seite ankreuzen und hinscrollen; ohne Formular normaler Link
  function buchen(e) {
    var a = e.target.closest && e.target.closest('[data-buchen]'); if (!a) return;
    var cb = document.querySelector('.fcf-sponsoring input[name=paket][value="' + a.getAttribute('data-buchen').replace(/"/g, '') + '"]');
    if (!cb) return;
    e.preventDefault();
    if (!cb.checked) { cb.checked = true; cb.dispatchEvent(new Event('change', {bubbles: true})); }
    (cb.closest('label') || cb).scrollIntoView({behavior: 'smooth', block: 'center'});
  }
  function init() {
    var boxen = document.querySelectorAll('.fcf-pakete:not([data-fertig])'); if (!boxen.length) return;
    stil();
    [].forEach.call(boxen, function (box) {
      box.setAttribute('data-fertig', '1'); box.className += ' fcf-pk'; box.innerHTML = '<p style="color:#6b7280">Pakete werden geladen …</p>';
      var nur = (box.getAttribute('data-paket') || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      laden().then(function (l) {
        var w = nur.length ? nur.map(function (id) { return l.filter(function (p) { return p.id === id; })[0]; }).filter(Boolean) : l;
        box.innerHTML = w.length ? w.map(karte).join('') + '<p class="fcf-pk-fuss">Alle Pakete zum Durchblättern: <a href="' + PROSPEKT + '" target="_blank" rel="noopener">Sponsoring-Prospekt ›</a></p>'
          : '<p>Zurzeit sind keine Pakete ausgeschrieben. Kontakt: <a href="mailto:sponsoring@fcf.ch">sponsoring@fcf.ch</a></p>';
        dank(box);
      }).catch(function () { box.innerHTML = '<p>Die Pakete konnten nicht geladen werden. Kontakt: <a href="mailto:sponsoring@fcf.ch">sponsoring@fcf.ch</a></p>'; });
    });
    if (!window.__fcfPkKlick) { window.__fcfPkKlick = 1; document.addEventListener('click', buchen); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
