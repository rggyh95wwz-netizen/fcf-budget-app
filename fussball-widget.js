/* FCF «Fussball für Alle» für die Vereins-Webseite (Holdsport): nächste Nachmittage mit freien Plätzen. Gepflegt in FCF Staff (Verein › Angebote).
   Einbinden:
   <div class="fcf-fussball"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/fussball-widget.js"></script>
   Zeigt nur an. Anmelden, Karte einlösen und Mitteilungen laufen auf der eigenen Seite (fussball/). Bei neuer Adresse nur SEITE anpassen.
   Aussehen wie das Team-Widget: rotes Band, der Junge aus dem Logo (fussball/junge.webp) spielt über den Rand hinaus, darunter eine Kachel pro Nachmittag. Gibt es mehrere Kurse, wählt man zuerst den Jahrgang, ganze Kurse stehen mit Preis darunter. FCF Flex = pro Nachmittag, FCF Play = ganzer Kurs. Bei mehreren Orten nach Ort gruppiert (Halle im Winter, Kleine Allmend im Sommer). */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', SEITE = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/fussball/';
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'], KURZ = ['Jan.', 'Feb.', 'März', 'April', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'], TAG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function tag(s) { var p = s.split('-'); return TAG[new Date(+p[0], p[1] - 1, +p[2]).getDay()]; }
  function dat(s) { return +s.slice(8) + '. ' + MON[s.slice(5, 7) - 1]; }
  function zeit1(s) { return s.replace(/^0/, '').replace(':', '.'); }
  function uhr(t) { return zeit1(t.von) + ' bis ' + zeit1(t.bis) + ' Uhr'; }
  function link(u, k, t) { return '<a class="' + k + '" href="' + esc(u) + '" target="_blank" rel="noopener">' + t + '</a>'; }
  if (!document.getElementById('fcf-ff-css')) {
    var st = document.createElement('style'); st.id = 'fcf-ff-css';
    st.textContent = [600, 700, 800].map(function (w) { return '@font-face{font-family:"FCF Alle";font-weight:' + w + ';font-display:swap;src:url(' + BASIS + 'fonts/montserrat-latin-' + w + '-normal.woff2) format("woff2")}'; }).join('') +
      '.fcf-fussball{container-type:inline-size;font:600 16px/1.4 "FCF Alle",Lato,Arial,sans-serif;color:#1c1f23;max-width:1140px;margin:0 auto}.fcf-fussball *{box-sizing:border-box}.fcf-fussball.fcf-fussball *{font-family:inherit}.fcf-fussball [hidden]{display:none!important}.fcf-fussball a{text-decoration:none}.fcf-fussball a:focus-visible,.fcf-fussball button:focus-visible{outline:3px solid #1c1f23;outline-offset:2px;box-shadow:0 0 0 2px #fff}' +
      '.fcf-ff-r{position:relative;margin-top:36px;min-height:300px;padding:34px 38px;border-radius:16px 16px 0 0;color:#fff;background:linear-gradient(90deg,rgba(196,10,14,.72),rgba(196,10,14,.25)),#d30d0e url(' + BASIS + 'heimspiele/hintergrund.jpg) 50% 42%/cover;display:flex;align-items:center}.fcf-ff-x{width:calc(52cqw - 38px);max-width:540px;min-width:0}' +
      '.fcf-ff-x small{display:block;font-size:14px;font-weight:700;letter-spacing:.5px;text-transform:uppercase}.fcf-fussball h3{font:800 46px/1.12 "FCF Alle",Lato,Arial,sans-serif;font-size:min(46px,4.6cqw);color:#fff;margin:6px 0 14px;padding:0;overflow-wrap:break-word;text-transform:none}.fcf-ff-x p{margin:0 0 20px;font-size:18px;color:#fff;white-space:pre-line}.fcf-fussball .fcf-ff-j{position:absolute;right:40px;bottom:-20px;width:min(496px,43cqw);max-width:none;height:auto;margin:0;pointer-events:none}' +
      '.fcf-ff-b{display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;font-size:17px;font-weight:700}.fcf-fussball a.fcf-ff-a{display:inline-block;background:#111;color:#fff;border:2px solid #111;border-radius:10px;padding:12px 24px;font-weight:700;font-size:17px;line-height:1.4}.fcf-fussball a.fcf-ff-a:hover{background:#333;border-color:#333}.fcf-fussball a.fcf-ff-a.leer{background:none;border-color:#fff}.fcf-fussball a.fcf-ff-a.leer:hover{background:#fff;color:#b00d10}' +
      '.fcf-ff-z{background:#fff;border:1px solid #e1e4e8;border-top:0;border-radius:0 0 16px 16px;padding:28px 28px 24px}.fcf-ff-z p{margin:12px 0 0;color:#4a5058;font-size:15px}.fcf-ff-z p:first-child{margin:0}.fcf-fussball h4{font-weight:800;font-size:19px;line-height:1.3;color:#1c1f23;margin:0 0 12px;padding:0;text-transform:none}.fcf-fussball h4 span{display:inline-block;margin-left:10px;font-weight:600;font-size:15px;color:#4a5058}.fcf-ff-l+h4{margin-top:26px}.fcf-ff-l{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:8px;margin:0;padding:0;list-style:none}.fcf-ff-l li{margin:0;padding:0;display:grid}.fcf-ff-l li:before{content:none}' +
      '.fcf-ff-l li>*{display:block;border:1.5px solid #dfe2e6;border-radius:12px;padding:9px 2px;text-align:center;color:#4a5058;background:#f3f4f5;font-size:12px;font-weight:700}.fcf-fussball .fcf-ff-l a{background:#fff;color:#4a5058}.fcf-ff-l a:hover{border-color:#c50c0d}.fcf-ff-l b{display:block;font-size:25px;line-height:1.1;font-weight:800}.fcf-ff-l a b{color:#c50c0d}.fcf-ff-l .ab b{text-decoration:line-through}.fcf-ff-l em{display:block;margin-top:5px;font-style:normal;font-size:13px}.fcf-ff-l a em{color:#17693a}.fcf-ff-l .ab em{color:#a81a17}' +
      '.fcf-ff-w{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 18px;font-weight:800}.fcf-ff-w span{margin-right:6px}.fcf-fussball .fcf-ff-w button{font:700 15px/1.3 "FCF Alle",Lato,Arial,sans-serif;background:#fff;color:#1c1f23;border:1.5px solid #8d949d;border-radius:24px;padding:10px 18px;margin:0;cursor:pointer;text-transform:none;letter-spacing:0;box-shadow:none;width:auto;height:auto}.fcf-fussball .fcf-ff-w button[aria-pressed=true]{background:#111;border-color:#111;color:#fff}' +
      '.fcf-fussball .fcf-ff-n{font-size:20px;margin-bottom:12px}.fcf-ff-n+.fcf-ff-t{margin-top:-6px!important}.fcf-ff-z p.fcf-ff-t{margin:0 0 14px;white-space:pre-line}.fcf-ff-z p.fcf-ff-t a{color:#a81a17;text-decoration:underline}.fcf-ff-g{display:flex;align-items:center;gap:12px 24px;border-top:1px solid #dfe2e6;margin-top:24px;padding-top:20px}.fcf-ff-g:first-child{border:0;margin:0;padding:0}.fcf-ff-g>div{flex:1;min-width:0}.fcf-ff-g h4{margin:0 0 4px}.fcf-ff-g p{margin:0;white-space:pre-line}.fcf-ff-g p a{color:#a81a17;text-decoration:underline}.fcf-ff-g b{white-space:nowrap}.fcf-ff-g .frei{color:#17693a}.fcf-ff-g .voll{color:#a81a17}' +
      '.fcf-fussball .fcf-ff-m{font-size:26px;margin:0 0 16px}.fcf-fussball .fcf-ff-m.zwei{border-top:1px solid #dfe2e6;margin-top:28px;padding-top:24px}.fcf-ff-m+.fcf-ff-g{border:0;margin-top:0;padding-top:0}.fcf-ff-f{border-radius:16px}' +
      '@container (max-width:860px){.fcf-ff-l{grid-template-columns:repeat(auto-fill,minmax(80px,1fr))}}' +
      '@container (max-width:680px){.fcf-ff-g{flex-wrap:wrap}.fcf-ff-g>div{flex-basis:100%}.fcf-ff-w span{flex-basis:100%}.fcf-fussball h4{font-size:18px}.fcf-fussball h4 span{display:block;margin:2px 0 0}.fcf-ff-r{display:block;margin-top:0;padding:24px 20px 0}.fcf-ff-x{width:auto;max-width:none}.fcf-fussball h3{font-size:min(34px,9.4cqw)}.fcf-ff-x p{font-size:16px}.fcf-fussball .fcf-ff-j{position:relative;display:block;right:auto;bottom:-12px;width:min(330px,88%);margin:16px auto 0}.fcf-ff-r.fcf-ff-f{padding-bottom:24px}.fcf-ff-z{padding:26px 16px 18px}.fcf-ff-l{grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:6px}.fcf-ff-l b{font-size:21px}.fcf-ff-l em{font-size:12px}}';
    document.head.appendChild(st);
  }
  /* «folgt» = noch keine Zusage eines Trainers, darum noch keine Plätze */
  function kachel(t, uhrzeit) {
    var ab = t.status === 'abgesagt', frei = !ab && t.frei > 0, stand = ab ? 'abgesagt' : !t.plaetze ? 'folgt' : frei ? t.frei + ' frei' : 'voll';
    var h = '<span>' + tag(t.datum).slice(0, 2) + '</span><b>' + +t.datum.slice(8) + '.</b><span>' + KURZ[t.datum.slice(5, 7) - 1] + '</span>' + (uhrzeit ? '<span><br>' + zeit1(t.von) + '</span>' : '') + '<em>' + stand + '</em>';
    return '<li>' + (frei ? '<a href="' + SEITE + '" target="_blank" rel="noopener" aria-label="' + esc(tag(t.datum) + ', ' + dat(t.datum) + ', ' + stand + ', anmelden') + '">' + h + '</a>' : '<div' + (ab ? ' class="ab"' : '') + '>' + h + '</div>') + '</li>';
  }
  /* Orte in der Reihenfolge der Termine, zum Beispiel zuerst Halle, dann Kleine Allmend. Zwei Orte: «Rügerholzhalle und Kleine Allmend, Frauenfeld» */
  function gruppen(t) { var o = [], g = {}; t.forEach(function (x) { var k = x.ort || ''; if (!g[k]) { g[k] = []; o.push(k); } g[k].push(x); }); return o.map(function (k) { return {ort: k, termine: g[k]}; }); }
  function orte(g) {
    if (g.length === 1) return g[0].ort; if (g.length !== 2 || !g[0].ort || !g[1].ort) return '';
    var k = g.map(function (x) { return x.ort.split(/[,(]/)[0].trim(); }), e = g.map(function (x) { return (/,\s*([^,]+)$/.exec(x.ort) || [])[1] || ''; });
    return k.join(' und ') + (e[0] && e[0] === e[1] ? ', ' + e[0] : '');
  }
  function jg(k) { return k.jgVon && k.jgBis ? (k.jgVon === k.jgBis ? 'Jahrgang ' + k.jgVon : 'Jahrgang ' + k.jgVon + ' bis ' + k.jgBis) : k.jgVon ? 'Jahrgang ' + k.jgVon + ' und jünger' : k.jgBis ? 'Jahrgang ' + k.jgBis + ' und älter' : 'Alle Jahrgänge'; }
  function kanal(k) { return k.whatsapp ? link(k.whatsapp, '', 'WhatsApp-Kanal') : ''; }
  /* Ganzer Kurs: eine Zeile mit Terminen, Preis, freien Plätzen und Knopf */
  function ganz(k, alle) {
    var l = alle.filter(function (x) { return x.kursId === k.id && x.status !== 'abgesagt'; }), a = l[0], b = l[l.length - 1], gleich = a && l.every(function (x) { return uhr(x) === uhr(a) && tag(x.datum) === tag(a.datum); });
    var zeile = [jg(k), a ? l.length + (l.length === 1 ? ' Termin' : ' Termine') + ', ' + dat(a.datum) + (a === b ? '' : ' bis ' + dat(b.datum)) + (gleich ? ', ' + tag(a.datum) + ' ' + uhr(a) : '') + (a.ort ? ', ' + a.ort : '') : ''].filter(Boolean).join('\n');
    var tage = l.filter(function (x) { return x.gast > 0; }).map(function (x) { return dat(x.datum); });
    return '<div class="fcf-ff-g"><div><h4>' + esc(k.name) + '</h4><p>' + esc(zeile) + (k.helfer ? '\nEltern helfen an einem Tag mit' : '') + (tage.length ? '\nEinzelne Tage frei: ' + esc(tage.slice(0, 4).join(', ')) + (tage.length > 4 ? ' und weitere' : '') : '') + (k.text ? '\n' + esc(k.text) : '') + (k.whatsapp ? '\n' + kanal(k) : '') + '</p></div><b>CHF ' + esc(k.preis) + '</b><b class="' + (k.frei ? 'frei' : 'voll') + '">' + (k.frei ? k.frei + (k.frei === 1 ? ' Platz' : ' Plätze') + ' frei' : 'ausgebucht') + '</b>' + link(SEITE + '#kurs=' + k.id, 'fcf-ff-a', k.frei || tage.length ? 'Zum Kurs' : 'Zur Warteliste') + '</div>';
  }
  /* Die Zeit der meisten Termine steht oben, abweichende Zeiten einzeln unter den Kacheln. wahl = gewählter Kurs, wenn es mehrere gibt. */
  function bau(w, wahl) {
    var alle = w.termine || [], kurse = w.kurse || [], ganze = kurse.filter(function (k) { return k.art === 'ganz'; }), einzeln = kurse.filter(function (k) { return k.art !== 'ganz'; }), viele = einzeln.length > 1;
    var ist = {}; ganze.forEach(function (k) { ist[k.id] = 1; }); var offen = alle.filter(function (x) { return !ist[x.kursId]; }), kurs = einzeln.filter(function (k) { return k.id === wahl; })[0] || einzeln[0];
    var t = viele ? offen.filter(function (x) { return x.kursId === kurs.id; }) : offen, wt = t.length && t.every(function (x) { return tag(x.datum) === tag(t[0].datum); });
    function meist(f) { var n = {}, l = t.map(f); l.forEach(function (v) { n[v] = (n[v] || 0) + 1; }); return l.sort(function (x, y) { return n[y] - n[x]; })[0]; }
    var g = gruppen(t), zeit = meist(uhr), ort = orte(g), gross = Math.max.apply(null, g.map(function (x) { return x.termine.length; })), anders = t.some(function (x) { return uhr(x) !== zeit; });
    var einzel = (w.pakete || []).filter(function (p) { return p.anzahl === 1; })[0], oben = [wt ? tag(t[0].datum) : '', zeit].filter(Boolean).join(', ');
    var info = [w.text || 'Einfach und flexibel tschutte im FCF', viele && (kurs.jgVon || kurs.jgBis) ? jg(kurs) : w.fuer, ort].filter(Boolean).map(esc).join('\n');
    var notiz = t.map(function (x) { var l = [uhr(x) === zeit ? '' : uhr(x), x.status === 'abgesagt' ? 'abgesagt' + (x.grund ? ', ' + x.grund : '') + (x.ersatz ? ', Ersatz am ' + dat(x.ersatz) : '') : x.hinweis].filter(Boolean); return l.length ? '<p><b>' + dat(x.datum) + ':</b> ' + esc(l.join(', ')) + '</p>' : ''; }).join('');
    return '<div class="fcf-ff-r"><div class="fcf-ff-x">' + (oben ? '<small>' + oben + '</small>' : '') + '<h3>' + esc(w.titel) + '</h3><p>' + info + '</p><div class="fcf-ff-b">' + link(SEITE, 'fcf-ff-a', 'Jetzt anmelden') +
      (w.whatsapp ? link(w.whatsapp, 'fcf-ff-a leer', 'WhatsApp-Kanal') : '') + (einzel ? '<span>CHF ' + esc(einzel.preis) + ' pro Nachmittag</span>' : '') + '</div></div><img class="fcf-ff-j" src="' + BASIS + 'fussball/junge.webp" width="1000" height="705" alt=""></div>' +
      '<div class="fcf-ff-z">' + (einzeln.length ? '<h4 class="fcf-ff-m">FCF Flex<span>Einzelne Nachmittage buchen (ehemals «Fussball für Alle»)</span></h4>' : '') + (viele ? '<div class="fcf-ff-w" role="group" aria-label="Jahrgang wählen"><span>Jahrgang</span>' + einzeln.map(function (k) { return '<button type="button" data-kurs="' + esc(k.id) + '" aria-pressed="' + (k === kurs) + '">' + esc(k.jgVon || k.jgBis ? jg(k).replace('Jahrgang ', '') : 'Alle Jahrgänge') + '</button>'; }).join('') + '</div><h4 class="fcf-ff-n">' + esc(kurs.name) + '</h4>' : '') +
      (kurs && (kurs.text || kurs.whatsapp) ? '<p class="fcf-ff-t">' + [esc(kurs.text), kanal(kurs)].filter(Boolean).join('\n') + '</p>' : '') + (t.length ? g.map(function (x) {
        var a = x.termine[0].datum, b = x.termine[x.termine.length - 1].datum;
        return (g.length > 1 ? '<h4>' + (esc(x.ort) || 'Weitere Termine') + '<span>' + dat(a) + (a === b ? '' : ' bis ' + dat(b)) + '</span></h4>' : '') + '<ul class="fcf-ff-l" style="--n:' + (gross > 12 ? 10 : Math.max(8, gross)) + '">' + x.termine.map(function (y) { return kachel(y, anders); }).join('') + '</ul>';
      }).join('') + (t.some(function (x) { return x.status !== 'abgesagt' && x.frei < 1 && new Date(x.frist) > new Date(); }) ? '<p>Kein Platz frei? ' + link(SEITE, '', 'Setze dein Kind auf die Warteliste.') + '</p>' : '') + notiz : ganze.length ? '' : '<p>Im Moment sind keine Nachmittage geplant. Im Winter macht FCF Flex Pause.</p>') + (ganze.length ? '<h4 class="fcf-ff-m' + (einzeln.length ? ' zwei' : '') + '">FCF Play<span>Dein fixer Platz zum Spielen (ehemals «Rookies»)</span></h4>' : '') + ganze.map(function (k) { return ganz(k, alle); }).join('') + '</div>';
  }
  function start() {
    var daten = null, l = document.querySelectorAll('.fcf-fussball:not([data-an])'); if (!l.length) return;
    [].forEach.call(l, function (el) { el.setAttribute('data-an', ''); });
    fetch(SB + '/rest/v1/rpc/ff_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: '{}'}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (w) { daten = w; return w.aktiv ? bau(w) : ''; }).catch(function () { return '<div class="fcf-ff-r fcf-ff-f"><div class="fcf-ff-x"><h3>Fussball für Alle</h3><p>Die Termine sind im Moment nicht erreichbar.</p><div class="fcf-ff-b">' + link(SEITE, 'fcf-ff-a', 'Zur Anmeldung') + '</div></div></div>'; })
      .then(function (h) { [].forEach.call(l, function (el) { el.innerHTML = h;
        el.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-kurs]'); if (!b || !daten) return; var id = b.getAttribute('data-kurs'); el.innerHTML = bau(daten, id); el.querySelector('[data-kurs="' + id + '"]').focus({preventScroll: true}); }); }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
