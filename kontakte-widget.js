/* FCF Kontakte-Widget für die Vereins-Webseite (Holdsport). Zeigt Vorstand, Funktionäre, Schiedsrichter oder Trainer live aus FCF Staff (Menü Kontakte Webseite).
   Einbinden:
   <div class="fcf-kontakte" data-ansicht="vorstand"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/kontakte-widget.js"></script>
   data-ansicht = vorstand | funktionaere | schiedsrichter | trainer (alle Teams mit Matchcenter-Link). data-team = Team-ID in FCF Staff (z. B. DAMEN1) zeigt nur dieses Team.
   data-kontakt = Ersatzadresse für Personen ohne veröffentlichte Angaben (Standard geschaeftsstelle@fcf.ch, «nein» = keine).
   Öffentlich sind nur Name, Titel und Telefon/E-Mail, die in FCF Staff freigegeben sind (Funktion kontakte_web). */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', RED = '#d0312d';
  var MC = 'https://matchcenter.ofv.swiss/default.aspx?v=1784&oid=9&lng=1&a=trr&t=';
  var MC_ANDERE = {70240: 'https://matchcenter.fvrz.ch/default.aspx?oid=11&lng=1&v=1472&a=trr&t='};   // Gruppierung, läuft beim Verband unter dem Partnerverein
  var KLUB = 'https://www.holdsport.net/klub/fc-frauenfeld--2/';
  var SEITEN = {DAMEN1: 'hold/gr-frauen-2-liga', FF17: 'hold/fcf-ff17', FF14: 'hold/fcf-ff14', FF11: 'hold/fcf-ff11', FRAUEN4: 'hold/gr-frauen-4-liga', H1: 'sider/herren-1-mannschaft',
    H2: 'sider/herren-4-liga-a2', H3: 'sider/herren-4-liga-b2', S30: 'sider/senioren-30', S40: 'sider/senioren-40', S50: 'sider/senioren-50', 'A-Prom': 'sider/youth-league-a', YLB: 'sider/youth-league-b', YLC: 'sider/youth-league-c',
    B1: 'sider/junioren-bb', C1: 'sider/junioren-cb', 'D-Prom': 'sider/junioren-da', D9b: 'sider/junioren-db', D7: 'sider/junioren-d-7er', E: 'sider/junioren-e', F: 'sider/junioren-f', G: 'sider/junioren-g'};
  var KAT = {'Herren': 'Aktive Herren', 'Juniorinnen und Frauen': 'Frauen und Juniorinnen'}, KAT_ORD = ['Herren', 'Juniorinnen und Frauen', 'Junioren', 'Kinderfussball', 'Senioren'];
  function rang(k) { var i = KAT_ORD.indexOf(k); return i < 0 ? 99 : i; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function telLink(t) { var n = String(t || '').replace(/[^\d+]/g, ''); if (/^0\d{9}$/.test(n)) n = '+41' + n.slice(1); return n; }
  function telText(t) { var n = telLink(t), m = n.match(/^\+41(\d{2})(\d{3})(\d{2})(\d{2})$/); return m ? '+41 ' + m[1] + ' ' + m[2] + ' ' + m[3] + ' ' + m[4] : t; }
  /* Mailadresse erst im Browser zusammensetzen (weniger Spam durch Sammler) */
  function mail(m) { var t = String(m || '').split('@'); if (t.length !== 2) return ''; var a = t[0] + '@' + t[1]; return '<a href="mai' + 'lto:' + esc(a) + '">' + esc(a) + '</a>'; }
  if (!document.getElementById('fcf-kon-css')) {
    var st = document.createElement('style'); st.id = 'fcf-kon-css';
    st.textContent = '.fcf-kontakte{font-family:Lato,Arial,sans-serif;color:#222}' +
      '.fcf-kon-h{margin:22px 0 10px;border-bottom:3px solid ' + RED + ';padding-bottom:6px;font-size:20px;font-weight:800}' +
      '.fcf-kon-grid{display:flex;flex-wrap:wrap;gap:16px;margin:0 0 22px}' +
      '.fcf-kon-k{flex:1 1 220px;max-width:340px;background:#fff;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.12);padding:14px 16px;border-top:4px solid ' + RED + ';box-sizing:border-box}' +
      '.fcf-kon-k.team{flex-basis:260px;max-width:360px}' +
      '.fcf-kon-t{font-size:13px;color:#777;margin-bottom:4px}.fcf-kon-n{font-weight:bold;font-size:17px}' +
      '.fcf-kon-d{font-size:14px;margin-top:3px}.fcf-kon-d a{color:#333;text-decoration:none}.fcf-kon-d a[href^="mai"]{color:' + RED + '}' +
      '.fcf-kon-tn{font-weight:bold;font-size:18px}.fcf-kon-p{margin:6px 0 0;font-size:14px}.fcf-kon-p span{color:#777}.fcf-kon-p small{font-size:13px;display:block}.fcf-kon-p small a{color:#333;text-decoration:none}.fcf-kon-p small a[href^="mai"]{color:' + RED + '}' +
      '.fcf-kon-btn{display:inline-block;border:2px solid ' + RED + ';color:' + RED + '!important;padding:6px 12px;border-radius:6px;text-decoration:none;font-weight:bold;margin:10px 6px 0 0;font-size:14px}.fcf-kon-btn:hover{background:' + RED + ';color:#fff!important}' +
      '.fcf-kon-hint{font-size:14px;color:#555;margin:0 0 16px}.fcf-kon-hint a{color:' + RED + '}';
    document.head.appendChild(st);
  }
  function holen(ansicht, team) {
    return fetch(SB + '/rest/v1/rpc/kontakte_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({ansicht: ansicht || 'vorstand', team: team || null})})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function daten(k) {
    return (k.tel ? '<div class="fcf-kon-d">📞 <a href="tel:' + esc(telLink(k.tel)) + '">' + esc(telText(k.tel)) + '</a></div>' : '') +
      (k.mail ? '<div class="fcf-kon-d">✉️ ' + mail(k.mail) + '</div>' : '');
  }
  function karte(k) {
    var d = daten(k);
    return '<div class="fcf-kon-k"><div class="fcf-kon-t">' + esc(k.titel) + '</div><div class="fcf-kon-n">' + esc(k.name) + '</div>' + (d ? '<div style="margin-top:8px">' + d + '</div>' : '') + '</div>';
  }
  function gruppen(l, feld) {
    var g = [], m = {};
    l.forEach(function (k) { var key = k[feld] || ''; if (!m[key]) { m[key] = {name: key, l: []}; g.push(m[key]); } m[key].l.push(k); });
    return g;
  }
  function teamKarte(t) {
    var ids = String(t.l[0].sfv || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean), seite = SEITEN[t.l[0].team_id];
    return '<div class="fcf-kon-k team"><div class="fcf-kon-tn">' + esc(t.l[0].team_name) + '</div>' +
      t.l.map(function (k) {
        var tel = k.tel ? '<a href="tel:' + esc(telLink(k.tel)) + '">' + esc(telText(k.tel)) + '</a>' : '', m = k.mail ? mail(k.mail) : '';
        return '<div class="fcf-kon-p"><span>' + esc(k.titel) + '</span> <strong>' + esc(k.name) + '</strong>' + (tel || m ? '<small>' + [tel, m].filter(Boolean).join(' · ') + '</small>' : '') + '</div>';
      }).join('') +
      '<div>' + (seite ? '<a class="fcf-kon-btn" href="' + KLUB + seite + '">Zur Teamseite</a>' : '') +
      ids.map(function (id, i) { return '<a class="fcf-kon-btn" href="' + (MC_ANDERE[id] || MC) + encodeURIComponent(id) + '" target="_blank" rel="noopener">' + (ids.length > 1 ? 'Gruppe ' + String.fromCharCode(97 + i) : 'Resultate & Rangliste') + '</a>'; }).join('') +
      '</div></div>';
  }
  function laden(box) {
    box.setAttribute('data-fertig', '1');
    var ansicht = box.getAttribute('data-ansicht') || 'vorstand', team = box.getAttribute('data-team') || '', ersatz = box.getAttribute('data-kontakt') || 'geschaeftsstelle@fcf.ch';
    holen(ansicht, team).then(function (l) {
      if (!l.length) { box.style.display = 'none'; return; }
      var html = '';
      if (team) html = '<div class="fcf-kon-grid">' + l.map(karte).join('') + '</div>';
      else if (ansicht === 'trainer') html = gruppen(l, 'kategorie').sort(function (a, b) { return rang(a.name) - rang(b.name); }).map(function (g) {
        return '<h3 class="fcf-kon-h">' + esc(KAT[g.name] || g.name) + '</h3><div class="fcf-kon-grid">' + gruppen(g.l, 'team_id').map(teamKarte).join('') + '</div>';
      }).join('');
      else {
        var gr = gruppen(l, 'team_name');
        html = gr.map(function (g) { return (gr.length > 1 ? '<h3 class="fcf-kon-h">' + esc(g.name) + '</h3>' : '') + '<div class="fcf-kon-grid">' + g.l.map(karte).join('') + '</div>'; }).join('');
      }
      var ohne = l.some(function (k) { return !k.tel && !k.mail; });
      if (ohne && ersatz !== 'nein') html += '<p class="fcf-kon-hint">Kontakt zu Personen ohne Angaben: ' + mail(ersatz) + '</p>';
      box.innerHTML = html;
    }).catch(function () { box.style.display = 'none'; });
  }
  var boxen = document.querySelectorAll('.fcf-kontakte:not([data-fertig])');
  for (var i = 0; i < boxen.length; i++) laden(boxen[i]);
})();
