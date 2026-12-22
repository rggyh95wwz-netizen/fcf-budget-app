/* FCF Belegungs-Widget für die Vereins-Webseite (Holdsport): Kunstrasen und Vereinsbusse, live aus FCF Staff (Menü Buchungen).
   Einbinden:
   <div class="fcf-belegung"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/belegung-widget.js"></script>
   data-ansicht = kunstrasen | busse zeigt nur einen Teil. data-kontakt = Adresse für Externe (Standard geschaeftsstelle@fcf.ch).
   Öffentlich sind beim Kunstrasen Zeiten, Teamnamen der Spiele und Titel von Sperren, bei den Bussen nur frei, teilweise belegt oder belegt, nie Personen (Funktion belegung_web in supabase/buchungen.sql). */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', RED = '#d0312d';
  var APP = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/?v=buchungen';
  var TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var BUSSE = [['ford', 'Ford', '14 Plätze'], ['vw', 'VW', '15 Plätze, 2,75 m hoch']];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function z2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + z2(d.getMonth() + 1) + '-' + z2(d.getDate()); }
  function dat(s) { var p = s.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function plus(s, n) { var d = dat(s); d.setDate(d.getDate() + n); return iso(d); }
  function montag(s) { return plus(s, -((dat(s).getDay() + 6) % 7)); }
  function min(t) { return +t.slice(0, 2) * 60 + +t.slice(3, 5); }
  function uhr(m) { return z2(Math.floor(m / 60)) + ':' + z2(m % 60); }
  /* Mailadresse erst im Browser zusammensetzen (weniger Spam durch Sammler) */
  function mail(m) { return '<a href="mai' + 'lto:' + esc(m) + '">' + esc(m) + '</a>'; }
  if (!document.getElementById('fcf-bel-css')) {
    var st = document.createElement('style'); st.id = 'fcf-bel-css';
    st.textContent = '.fcf-belegung{font-family:Lato,Arial,sans-serif;color:#222;max-width:1100px}.fcf-belegung *{box-sizing:border-box}' +
      '.fcf-bel-tabs{display:flex;gap:8px;margin:0 0 14px}.fcf-belegung button{font:inherit;cursor:pointer}.fcf-bel-tabs button{border:2px solid ' + RED + ';background:#fff;color:' + RED + ';border-radius:6px;padding:8px 16px;font-weight:bold}.fcf-bel-tabs button.on{background:' + RED + ';color:#fff}' +
      '.fcf-bel-nav{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px}.fcf-bel-nav b{font-size:18px;text-align:center}.fcf-bel-nav button{width:44px;height:44px;border:1px solid #ccc;border-radius:6px;background:#fff;color:#222;font-size:22px;line-height:1}.fcf-bel-nav button:disabled{opacity:.3;cursor:default}' +
      '.fcf-belegung .fcf-bel-nav .fcf-bel-d{width:auto;padding:0 16px;display:inline-flex;align-items:center;gap:10px;font-size:18px;min-width:0}.fcf-bel-d svg{flex:none}.fcf-bel-d:hover{border-color:' + RED + '}' +
      '.fcf-bel-k{max-width:380px;margin:0 auto 16px;background:#fff;border:1px solid #ddd;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.14);padding:12px}.fcf-bel-kn{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}.fcf-bel-kn button{width:44px;height:44px;border:0;background:none;color:#222;font-size:22px}.fcf-bel-kn button:disabled{opacity:.25;cursor:default}' +
      '.fcf-bel-kt{display:grid;grid-template-columns:repeat(7,1fr);gap:4px 0;text-align:center}.fcf-bel-kt i{font-style:normal;font-size:12px;color:#777;padding:4px 0}.fcf-bel-kt button{height:42px;border:0;background:none;padding:2px 3px;color:#222;font-size:15px;position:relative}.fcf-bel-kt button.wo{background:#eceff2}.fcf-bel-kt button:disabled{color:#bbb;cursor:default}.fcf-bel-kt button.heute{font-weight:bold;color:' + RED + '}.fcf-bel-kt button:not(:disabled):hover{background:#dfe5ea}' +
      '.fcf-bel-kt button.frei:after,.fcf-bel-kt button.fix:after{content:"";position:absolute;left:50%;bottom:4px;width:16px;height:4px;margin-left:-8px;border-radius:2px;background:#1f8a4c}.fcf-bel-kt button.fix:after{background:#1f4e8c}.fcf-bel-kt button:disabled:after{opacity:.3}' +
      '.fcf-bel-kf{display:flex;align-items:center;gap:6px 14px;font-size:13px;color:#555;margin-top:10px;flex-wrap:wrap}.fcf-bel-kf i{display:inline-block;width:16px;height:4px;border-radius:2px;background:#1f8a4c;margin-right:6px;vertical-align:3px}.fcf-bel-kf i.fix{background:#1f4e8c}.fcf-bel-kf button{margin-left:auto;border:1px solid #ccc;background:#fff;border-radius:6px;padding:8px 14px;color:#222}.fcf-bel-t.ziel{outline:2px solid ' + RED + '}' +
      '.fcf-bel-w{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}.fcf-bel-t{background:#fff;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.1);padding:10px;border-top:4px solid #ccc;min-width:0}.fcf-bel-t.heute{border-top-color:' + RED + '}.fcf-bel-t h4{margin:0 0 8px;font-size:15px}' +
      '.fcf-bel-e{border-radius:6px;padding:6px 8px;margin:0 0 6px;font-size:13px;line-height:1.3;border:1px solid transparent;overflow-wrap:anywhere}.fcf-bel-e b{display:block}.fcf-bel-e.fix{background:#1f4e8c;color:#fff}.fcf-bel-e.anfr{background:#fff4e0;border-color:#b26a00;color:#7a4900}.fcf-bel-e.tr{background:#eceff2;color:#333}.fcf-bel-e.frei{border:1px dashed #1f8a4c;color:#17693a}.fcf-bel-leer{font-size:13px;color:#777}' +
      '.fcf-bel-b{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:16px}.fcf-bel-bus{background:#fff;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.1);padding:14px;border-top:4px solid ' + RED + '}.fcf-bel-bus h4{margin:0 0 10px;font-size:17px}.fcf-bel-bus h4 small{font-weight:normal;color:#666;font-size:13px;margin-left:6px}' +
      '.fcf-bel-m{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font-size:14px}.fcf-bel-m i{font-style:normal;color:#777;font-size:12px;padding:2px 0}.fcf-bel-m span{padding:8px 0;border-radius:6px;border:1px solid transparent}.fcf-bel-m .frei{border:1px dashed #1f8a4c;color:#17693a}.fcf-bel-m .fix{background:#1f4e8c;color:#fff}.fcf-bel-m .teil{background:linear-gradient(135deg,#1f4e8c 50%,#dfe8f4 50%);color:#222;font-weight:bold;text-shadow:0 0 3px #fff,0 0 3px #fff}.fcf-bel-m .weg{color:#aaa}' +
      '.fcf-bel-leg{display:flex;flex-wrap:wrap;gap:6px 16px;margin:12px 0;font-size:13px;color:#555}.fcf-bel-leg i{display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:-2px;margin-right:5px;border:1px solid transparent}' +
      '.fcf-bel-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin:16px 0 0}.fcf-bel-info>div{background:#f6f6f6;border-radius:8px;padding:14px 16px;font-size:15px;line-height:1.45}.fcf-bel-info b{display:block;margin-bottom:4px}.fcf-bel-info a{color:' + RED + '}.fcf-bel-info a.btn{display:inline-block;background:' + RED + ';color:#fff;padding:9px 16px;border-radius:6px;text-decoration:none;font-weight:bold;margin-top:10px}' +
      '@media (max-width:820px){.fcf-belegung .fcf-bel-nav .fcf-bel-d{padding:0 10px;gap:8px}.fcf-bel-nav .fcf-bel-d b{font-size:16px;white-space:nowrap}.fcf-bel-w{grid-template-columns:1fr}.fcf-bel-t{display:grid;grid-template-columns:78px minmax(0,1fr);gap:8px;align-items:start;border-top:0;border-left:4px solid #ccc}.fcf-bel-t.heute{border-left-color:' + RED + '}.fcf-bel-t h4{margin:4px 0 0}.fcf-bel-e{font-size:14px}}';
    document.head.appendChild(st);
  }
  function holen(von, bis) {
    return fetch(SB + '/rest/v1/rpc/belegung_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({von: von, bis: bis})})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  /* Ein Tag Kunstrasen: Spiele und Sperren, Trainings zusammengefasst, freie Testspiel-Slots */
  function liste(d, t) {
    var l = [], wt = dat(t).getDay(), tr = d.training.filter(function (x) { return x.tag === t; }).map(function (x) { return [min(x.von), min(x.bis)]; }).sort(function (a, b) { return a[0] - b[0]; }), zus = [];
    tr.forEach(function (x) { var e = zus[zus.length - 1]; if (e && x[0] <= e[1]) e[1] = Math.max(e[1], x[1]); else zus.push(x); });
    zus.forEach(function (x) { l.push({a: x[0], b: x[1], k: 'tr', t: 'Training FCF'}); });
    d.kunstrasen.forEach(function (x) { if (x.von.slice(0, 10) > t || x.bis.slice(0, 10) < t) return;
      l.push({a: x.von.slice(0, 10) < t ? 0 : min(x.von.slice(11)), b: x.bis.slice(0, 10) > t ? 1440 : min(x.bis.slice(11)), k: x.status === 'angefragt' ? 'anfr' : 'fix', t: x.titel}); });
    var s = d.slots; if (s && (wt === 0 || wt === 6) && t >= s.von && t <= s.bis && t >= d.heute) s.zeiten.forEach(function (z) { var a = min(z), b = a + s.dauer;
      if (!l.some(function (x) { return x.a < b && x.b > a; })) l.push({a: a, b: b, k: 'frei', t: 'frei'}); });
    return l.sort(function (a, b) { return a.a - b.a; });
  }
  function tag(d, t, ziel) {
    var l = liste(d, t), wt = dat(t).getDay();
    return '<div class="fcf-bel-t' + (t === d.heute ? ' heute' : '') + (t === ziel ? ' ziel' : '') + '"><h4>' + TAGE[wt] + ' ' + dat(t).getDate() + '.' + (dat(t).getMonth() + 1) + '.</h4><div>' +
      (l.map(function (x) { return '<div class="fcf-bel-e ' + x.k + '"><b>' + uhr(x.a) + ' bis ' + (x.b === 1440 ? '24:00' : uhr(x.b)) + '</b>' + esc(x.t) + '</div>'; }).join('') || '<div class="fcf-bel-leer">keine Einträge</div>') + '</div></div>';
  }
  /* Ein Monat für einen Bus: pro Tag nur frei, teilweise belegt oder belegt. Zeiten und Teams sieht man nur in der App. */
  function monat(d, o, erster) {
    var h = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(function (x) { return '<i>' + x + '</i>'; }).join(''), leer = (dat(erster).getDay() + 6) % 7, t = erster, m = erster.slice(0, 7);
    while (leer--) h += '<i></i>';
    for (; t.slice(0, 7) === m; t = plus(t, 1)) {
      var x = d.busse.filter(function (b) { return b.bus === o && b.von <= t && b.bis >= t; }), k = t < d.heute ? 'weg' : !x.length ? 'frei' : x[0].teil ? 'teil' : 'fix';
      h += '<span class="' + k + '" title="' + ({weg: 'vorbei', frei: 'frei', teil: 'teilweise belegt', fix: 'belegt'})[k] + '">' + dat(t).getDate() + '</span>';
    }
    return '<div class="fcf-bel-m">' + h + '</div>';
  }
  /* Monatskalender zum Springen: grün = freier Testspiel-Slot, blau = Spiel, Kurs oder Reservation, Rahmen = angezeigte Woche */
  function kalender(d, erster, woche, heute) {
    var h = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(function (x) { return '<i>' + x + '</i>'; }).join(''), leer = (dat(erster).getDay() + 6) % 7, t = erster, m = erster.slice(0, 7), ab = montag(heute);
    while (leer--) h += '<i></i>';
    for (; t.slice(0, 7) === m; t = plus(t, 1)) {
      var l = d ? liste(d, t) : [], frei = l.some(function (x) { return x.k === 'frei'; }), voll = !frei && l.some(function (x) { return x.k !== 'tr'; });
      h += '<button type="button" data-d="' + t + '"' + (t < ab ? ' disabled' : '') + ' class="' + (frei ? 'frei' : voll ? 'fix' : '') + (montag(t) === woche ? ' wo' : '') + (t === heute ? ' heute' : '') + '" aria-label="' + dat(t).getDate() + '. ' + MON[dat(t).getMonth()] + (frei ? ', Testspiel möglich' : voll ? ', belegt' : '') + '">' + dat(t).getDate() + '</button>';
    }
    return '<div class="fcf-bel-k"><div class="fcf-bel-kn"><button type="button" data-m="-1" aria-label="Vorheriger Monat"' + (m <= heute.slice(0, 7) ? ' disabled' : '') + '>‹</button><b>' + MON[dat(erster).getMonth()] + ' ' + erster.slice(0, 4) + '</b><button type="button" data-m="1" aria-label="Nächster Monat">›</button></div><div class="fcf-bel-kt">' + h + '</div>' +
      '<div class="fcf-bel-kf"><span><i class="frei"></i>Testspiel möglich</span><span><i class="fix"></i>belegt</span><button type="button" data-d="' + heute + '">Heute</button></div></div>';
  }
  function leg(l) { return '<div class="fcf-bel-leg">' + l.map(function (x) { return '<span><i style="' + x[1] + '"></i>' + x[0] + '</span>'; }).join('') + '</div>'; }
  function start(el) {
    if (el.getAttribute('data-fertig')) return; el.setAttribute('data-fertig', '1');
    var nur = el.getAttribute('data-ansicht'), kontakt = el.getAttribute('data-kontakt') || 'geschaeftsstelle@fcf.ch', an = nur === 'busse' ? 'busse' : 'kunstrasen', heute = iso(new Date()), pos = {kunstrasen: montag(heute), busse: heute.slice(0, 7) + '-01'}, lauf = 0, kal = null, kd = null, ziel = '', letzter = '';
    function info() {
      return '<div class="fcf-bel-info"><div><b>Trainerinnen und Trainer FCF</b>' + (an === 'busse' ? 'Zeiten sehen und den Bus für dein Team reservieren: alles in der App.' : 'Testspiel am Wochenende in der App anfragen.') + '<br><a class="btn" href="' + APP + '" target="_blank" rel="noopener">In der App buchen</a></div>' +
        '<div><b>' + (an === 'busse' ? 'Externe' : 'Externe Vereine und Gruppen') + '</b>' + (an === 'busse' ? 'Unsere Teams haben Vorrang. Anfragen mit Datum und Zweck bitte per E-Mail an die Geschäftsstelle: ' : 'Anfragen für den Kunstrasen bitte per E-Mail an die Geschäftsstelle: ') + mail(kontakt) + '</div></div>';
    }
    function zeichnen(inhalt) {
      letzter = inhalt;
      var p = pos[an], ende = an === 'busse' ? '' : plus(p, 6), jetzt = an === 'busse' ? heute.slice(0, 7) + '-01' : montag(heute), titel = an === 'busse' ? MON[dat(p).getMonth()] + ' ' + p.slice(0, 4) :
        dat(p).getDate() + '.' + (dat(p).getMonth() + 1) + '. bis ' + dat(ende).getDate() + '. ' + MON[dat(ende).getMonth()] + ' ' + ende.slice(0, 4);
      el.innerHTML = (nur ? '' : '<div class="fcf-bel-tabs"><button type="button" data-t="kunstrasen" class="' + (an === 'kunstrasen' ? 'on' : '') + '">Kunstrasen</button><button type="button" data-t="busse" class="' + (an === 'busse' ? 'on' : '') + '">Vereinsbusse</button></div>') +
        '<div class="fcf-bel-nav"><button type="button" data-g="-1" aria-label="Zurück"' + (p <= jetzt ? ' disabled' : '') + '>‹</button>' + (an === 'busse' ? '<b>' + titel + '</b>' : '<button type="button" class="fcf-bel-d" data-k="1" aria-expanded="' + !!kal + '" title="Datum wählen"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="' + RED + '" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2v5M16 2v5"/></svg><b>' + titel + '</b></button>') + '<button type="button" data-g="1" aria-label="Weiter">›</button></div>' +
        (kal && an === 'kunstrasen' ? kalender(kd, kal, pos.kunstrasen, heute) : '') + inhalt + info();
    }
    function laden() {
      var n = ++lauf, p = pos[an], bis = an === 'busse' ? plus(iso(new Date(dat(p).getFullYear(), dat(p).getMonth() + 1, 1)), -1) : plus(p, 6);
      zeichnen('<p class="fcf-bel-leer">Belegung wird geladen …</p>');
      holen(p, bis).then(function (d) {
        if (n !== lauf) return;
        if (an === 'busse') return zeichnen('<div class="fcf-bel-b">' + BUSSE.map(function (b) { return '<div class="fcf-bel-bus"><h4>' + b[1] + '<small>' + b[2] + '</small></h4>' + monat(d, b[0], p) + '</div>'; }).join('') + '</div>' + leg([['frei', 'border:1px dashed #1f8a4c'], ['teilweise belegt', 'background:linear-gradient(135deg,#1f4e8c 50%,#dfe8f4 50%)'], ['belegt', 'background:#1f4e8c']]));
        var h = ''; for (var i = 0; i < 7; i++) h += tag(d, plus(p, i), ziel);
        zeichnen('<div class="fcf-bel-w">' + h + '</div>' + leg([['frei für Testspiele', 'border:1px dashed #1f8a4c'], ['reserviert', 'background:#fff4e0;border-color:#b26a00'], ['belegt', 'background:#1f4e8c'], ['Training im Winter', 'background:#eceff2']]));
        var z = ziel && window.innerWidth <= 820 && el.querySelector('.ziel'); if (z) z.scrollIntoView({block: 'center', behavior: 'smooth'});
      }).catch(function () { if (n === lauf) zeichnen('<p class="fcf-bel-leer">Die Belegung ist gerade nicht erreichbar. Bitte später nochmals versuchen.</p>'); });
    }
    function monatLaden() {
      var m = kal; kd = null; zeichnen(letzter);
      holen(m, plus(iso(new Date(dat(m).getFullYear(), dat(m).getMonth() + 1, 1)), -1)).then(function (d) { if (kal === m) { kd = d; zeichnen(letzter); } }).catch(function () {});
    }
    el.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button'); if (!b) return;
      if (b.getAttribute('data-k')) { if (kal) { kal = null; return zeichnen(letzter); } kal = (pos.kunstrasen < heute ? heute : pos.kunstrasen).slice(0, 7) + '-01'; return monatLaden(); }
      if (b.getAttribute('data-m')) { var k = dat(kal); kal = iso(new Date(k.getFullYear(), k.getMonth() + +b.getAttribute('data-m'), 1)); return monatLaden(); }
      ziel = b.getAttribute('data-d') || ''; kal = null;
      if (ziel) pos.kunstrasen = montag(ziel);
      else if (b.getAttribute('data-t')) an = b.getAttribute('data-t');
      else if (b.getAttribute('data-g')) { var r = +b.getAttribute('data-g'), d = dat(pos[an]); pos[an] = an === 'busse' ? iso(new Date(d.getFullYear(), d.getMonth() + r, 1)) : plus(pos[an], 7 * r); }
      else return;
      laden();
    });
    laden();
  }
  function alle() { [].forEach.call(document.querySelectorAll('.fcf-belegung'), start); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
