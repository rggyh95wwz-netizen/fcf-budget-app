/* FCF Trainings-Widget für die Vereins-Webseite (Holdsport): Trainingsbetrieb, wer trainiert wann und wo.
   Einbinden:
   <div class="fcf-training"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/trainings-widget.js"></script>
   Zwei Ansichten: «Nach Team» (Wochenplan) und «Nach Tag» (startet mit heute). Steht das Widget zuoberst auf der Seite, kommt der Name der Seite ins rote Band.
   Daten: SQL-Funktion training_web(), ohne Personen. Winterplan aus FCF Staff › Hallenplan, sobald er freigegeben ist, sonst Sommerplan aus der Platzplanung. Es gilt der Plan von heute, sonst der nächste.
   team-widget.js zeichnet damit die Zeile «Training» auf jeder Teamseite (window.fcfTraining.zeile). */
(function () {
  if (window.fcfTraining) return window.fcfTraining.alle();
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN';
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var WEB = '/klub/fc-frauenfeld--2/', SEITE = WEB + 'sider/trainingsbetrieb';
  /* Reihenfolge, Name auf der Webseite und Teamseite. Ein Team, das hier fehlt, steht unter «Weitere Teams» mit dem Namen aus FCF Staff. */
  var GRUPPEN = [
    ['Frauen und Juniorinnen', [['DAMEN1', 'Frauen 2. Liga', 'hold/gr-frauen-2-liga'], ['FRAUEN4', 'Frauen 4. Liga', 'hold/gr-frauen-4-liga'], ['FF17', 'FF17', 'hold/fcf-ff17'], ['FF14', 'FF14', 'hold/fcf-ff14'], ['FF11', 'FF11 & FF9', 'hold/fcf-ff11']]],
    ['Herren und Senioren', [['H1', 'Herren 1. Mannschaft', 'sider/herren-1-mannschaft'], ['H2', 'Herren 4. Liga a', 'sider/herren-4-liga-a2'], ['H3', 'Herren 4. Liga b', 'sider/herren-4-liga-b2'], ['S30', 'Senioren 30+', 'sider/senioren-30'], ['S40', 'Senioren 40+', 'sider/senioren-40'], ['S50', 'Senioren 50+', 'sider/senioren-50']]],
    ['Junioren', [['A-Prom', 'Youth League A', 'sider/youth-league-a'], ['YLB', 'Youth League B', 'sider/youth-league-b'], ['YLC', 'Youth League C', 'sider/youth-league-c'], ['B1', 'Junioren Bb', 'sider/junioren-bb'], ['C1', 'Junioren Cb', 'sider/junioren-cb'], ['D-Prom', 'Junioren Da', 'sider/junioren-da'], ['D9b', 'Junioren Db', 'sider/junioren-db'], ['D9c', 'Junioren Dc'], ['D7', 'Junioren D 7er', 'sider/junioren-d-7er']]],
    ['Kinderfussball', [['E', 'Junioren E', 'sider/junioren-e'], ['F', 'Junioren F', 'sider/junioren-f'], ['G', 'Junioren G', 'sider/junioren-g']]]];
  var TAGE = ['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'], TEAM = {};
  GRUPPEN.forEach(function (g) { g[1].forEach(function (t) { TEAM[t[0]] = t; }); });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function datum(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('de-CH', {day: 'numeric', month: 'long'}).replace(' ', '\u00a0'); }
  if (!document.getElementById('fcf-tr-css')) {
    var st = document.createElement('style'), F = '"FCF Training",Lato,Arial,sans-serif'; st.id = 'fcf-tr-css';
    st.textContent = [600, 700, 800].map(function (w) { return '@font-face{font-family:"FCF Training";font-weight:' + w + ';font-display:swap;src:url(' + BASIS + 'fonts/montserrat-latin-' + w + '-normal.woff2) format("woff2")}'; }).join('') +
      '.fcf-training,.fcf-tr-z{container-type:inline-size;font-family:Lato,Arial,sans-serif;color:#1c1f23;font-size:16px;line-height:1.4}.fcf-training{max-width:1140px;margin:0 auto}.fcf-training *,.fcf-tr-z *{box-sizing:border-box}.fcf-training [hidden]{display:none!important}' +
      '.fcf-tr-r{background:linear-gradient(90deg,rgba(196,10,14,.72),rgba(196,10,14,.25)),#d30d0e url(' + BASIS + 'heimspiele/hintergrund.jpg) 50% 42%/cover;border-radius:16px;color:#fff;padding:28px 32px}.fcf-tr-r .fcf-tr-h{font:800 46px/1.1 ' + F + ';letter-spacing:-.6px;color:#fff;margin:0;padding:0;text-align:left;overflow-wrap:anywhere}' +
      '.fcf-tr-r p{font:700 17px/1.4 ' + F + ';color:#fff;margin:8px 0 0}.fcf-tr-r div{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.fcf-tr-r span{background:#fff;color:#111;border-radius:8px;padding:8px 14px;font:700 15px/1.3 ' + F + '}.fcf-tr-r .p{color:#c50c0d}' +
      '.fcf-tr-w{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.fcf-tr-w button{border:1.5px solid #c50c0d;background:#fff;color:#a81a17;border-radius:8px;padding:10px 16px;font:700 15px/1.2 ' + F + ';cursor:pointer;margin:0}.fcf-tr-w button:hover{background:#fdeaea}.fcf-tr-w button[aria-pressed=true]{background:#c50c0d;color:#fff}.fcf-training button:focus-visible,.fcf-training a:focus-visible,.fcf-tr-z a:focus-visible{outline:3px solid #1c1f23;outline-offset:2px}' +
      '.fcf-training h2{font:800 24px/1.2 ' + F + ';color:#1c1f23;margin:32px 0 12px;padding:0;text-align:left}.fcf-training a{font:inherit;letter-spacing:inherit;color:inherit;text-decoration:none}.fcf-training a:hover{text-decoration:underline}' +
      '.fcf-tr-t{border:1px solid #dfe2e6;border-radius:16px;overflow:hidden}.fcf-tr-t>div{display:grid;grid-template-columns:minmax(0,1.3fr) repeat(var(--n),minmax(0,1fr));gap:0 14px;padding:12px 18px;border-top:1px solid #e8eaed}.fcf-tr-t>div:first-child{border-top:0;background:#f3f4f5;font:700 14px/1.3 ' + F + ';color:#4a5058}' +
      '.fcf-tr-t b,.fcf-tr-l b{font:700 16px/1.3 ' + F + ';overflow-wrap:anywhere}.fcf-tr-t span:empty{display:block}.fcf-tr-x{display:block}.fcf-tr-x+.fcf-tr-x{margin-top:8px}.fcf-tr-x i{display:none;font-style:normal}.fcf-tr-x strong{display:block;font:800 15px/1.4 ' + F + ';color:#c50c0d;white-space:nowrap}.fcf-tr-x em{display:block;font-style:normal;font-size:14.5px;line-height:1.3;color:#4a5058}' +
      '.fcf-tr-l{display:grid;grid-template-columns:120px minmax(0,1fr);gap:18px;border-top:1px solid #dfe2e6;padding:18px 0}.fcf-tr-l>div:first-child{font:800 22px/1.2 ' + F + ';color:#c50c0d}.fcf-tr-l small{display:block;font:400 14.5px/1.4 Lato,Arial,sans-serif;color:#4a5058}.fcf-tr-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:10px}.fcf-tr-g>div{border:1px solid #dfe2e6;border-radius:12px;padding:12px 16px}.fcf-tr-g b,.fcf-tr-g em{display:block}.fcf-tr-g em{font-style:normal;font-size:14.5px;color:#4a5058}.fcf-tr-n{color:#4a5058;margin:20px 0 0}' +
      '.fcf-tr-z{border:1px solid #dfe2e6;border-radius:16px;margin-top:16px;background:#fff}.fcf-tr-z>div{padding:16px 24px;display:flex;flex-wrap:wrap;align-items:center;gap:12px 28px}.fcf-tr-z b{font:700 19px/1.3 ' + F + '}.fcf-tr-z .e{display:flex;align-items:center;gap:12px}.fcf-tr-z i{background:#c50c0d;color:#fff;border-radius:8px;font:800 16px/1 ' + F + ';width:42px;padding:12px 0;text-align:center}.fcf-tr-z strong{display:block;font:700 16px/1.3 ' + F + '}.fcf-tr-z em{display:block;font-style:normal;font-size:14.5px;color:#4a5058}.fcf-tr-z a{margin-left:auto;font:700 15px/1.3 ' + F + ';color:#b00d10;text-decoration:none}.fcf-tr-z a:hover{text-decoration:underline}.fcf-tr-z p{flex:1 0 100%;margin:0;font-size:14.5px;color:#4a5058}' +
      /* Handy: aus jeder Tabellenzeile wird eine Karte */
      '@container (max-width:720px){.fcf-tr-r{padding:24px 20px}.fcf-tr-r .fcf-tr-h{font-size:32px}.fcf-training h2{font-size:21px;margin-top:26px}.fcf-tr-t{border:0;border-radius:0;display:grid;gap:10px}.fcf-tr-t>div:first-child{display:none}.fcf-tr-t>div,.fcf-tr-t>div:nth-child(2){display:block;border:1px solid #dfe2e6;border-radius:12px;padding:12px 16px}.fcf-tr-t span:empty{display:none}.fcf-tr-x,.fcf-tr-x+.fcf-tr-x{display:grid;grid-template-columns:28px 104px minmax(0,1fr);gap:8px;align-items:baseline;margin-top:6px}.fcf-tr-x i{display:block;font:800 15px/1.4 ' + F + '}.fcf-tr-x em{font-size:15px}' +
      '.fcf-tr-l{grid-template-columns:minmax(0,1fr);gap:10px}.fcf-tr-l small{display:inline;margin-left:8px}.fcf-tr-z>div{padding:16px 20px;flex-direction:column;align-items:flex-start;gap:12px}.fcf-tr-z a{margin-left:0}}';
    document.head.appendChild(st);
  }
  /* Titelband der Webseite ausblenden, wenn der Name der Seite im Band des Widgets steht. Nur CSS, weil die Webseite Änderungen am HTML wieder überschreibt. */
  function seitenTitel(box) {
    var h = document.querySelector('.hero_section h1'), a = box.closest('.page_section');
    if (!h || !a || a !== document.querySelector('.page_sections>.page_section')) return '';
    if (!document.getElementById('fcf-tr-seite')) { var s = document.createElement('style'); s.id = 'fcf-tr-seite'; s.textContent = '.page_wrapper:has(.fcf-tr-h) .hero_section{display:none!important}.page_section:has(.fcf-tr-h) .inner_page_section_wrapper{padding-top:28px!important}.page_section:has(.fcf-tr-h):not(:has(.editing)) .content_type_element_wrapper:has(h1>br:only-child),.page_section:has(.fcf-tr-h):not(:has(.editing)) .content_type_element_wrapper:has(h1:empty){display:none}.page_section:has(.fcf-tr-h) .content_type_wrapper,.page_section:has(.fcf-tr-h) .content_type_element_wrapper{padding-top:0!important;margin-top:0!important}'; document.head.appendChild(s); }
    return h.textContent.replace(/\s+/g, ' ').trim();
  }
  var geholt;
  function hole() {
    return geholt = geholt || fetch(SB + '/rest/v1/rpc/training_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: '{}'})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { return {heute: d.heute, plan: d.plaene.filter(function (p) { return p.von <= d.heute && p.bis >= d.heute && p.trainings.length; })[0] || d.plaene.filter(function (p) { return p.von > d.heute && p.trainings.length; })[0] || null}; });
  }
  /* «Halle Reutenen oben», «Festhalle», «Kunstrasen». Nummern von Räumen und Feldern nur mit genau = true. */
  function ort(s, genau) {
    if (!s.ort) return '';
    var r = s.raum || '', alt = !s.platz && !/halle/i.test(s.ort) ? 'Halle ' : '';
    if (s.platz) return s.ort.replace(/^Platz 7 /, '') + (genau && r && r !== '1+2+3+4' ? ', Feld ' + r : '');
    return alt + s.ort + (/^(oben|unten)$/.test(r) ? ' ' + r : '');
  }
  /* Gleiche Einträge zusammenfassen (ein Team in zwei Räumen derselben Halle) */
  function einmal(l, genau) { var da = {}; return l.filter(function (s) { var k = [s.team || s.name, s.tag, s.von, s.bis, ort(s, genau)].join('|'); return !da[k] && (da[k] = true); }); }
  function wo(s, d, genau) { return [ort(s, genau), s.ab && s.ab > d.heute ? 'ab ' + datum(s.ab) : ''].filter(Boolean).join(', '); }
  /* Gültigkeit und Pausen: laufende Pause, sonst eine, die in den nächsten drei Wochen beginnt */
  function hinweise(d) {
    var p = d.plan, l = [], name = p.art === 'winter' ? 'Winterplan' : 'Sommerplan', bald = new Date(d.heute + 'T12:00:00'); bald.setDate(bald.getDate() + 21); bald = bald.toLocaleDateString('sv-SE');
    l.push([p.von > d.heute ? name + ' ab ' + datum(p.von) : name + ' bis ' + datum(p.bis)]);
    p.pausen.forEach(function (x) { if (x.von <= d.heute && x.bis >= d.heute) l.push([(x.grund || 'Pause') + ' bis ' + datum(x.bis), 1]); else if (x.von > d.heute && x.von <= bald) l.push([(x.grund || 'Pause') + ' vom ' + datum(x.von) + ' bis ' + datum(x.bis), 1]); });
    return l;
  }
  function teamName(id, name) { var t = TEAM[id]; return t && t[2] ? '<a href="' + WEB + t[2] + '">' + esc(t[1]) + '</a>' : esc(t ? t[1] : name); }
  function nachTeam(d) {
    var l = einmal(d.plan.trainings.filter(function (s) { return s.team; })), n = l.some(function (s) { return s.tag > 5; }) ? 7 : 5, tage = TAGE.slice(1, n + 1), weitere = {};
    l.forEach(function (s) { if (!TEAM[s.team]) weitere[s.team] = [s.team, s.name]; });
    return GRUPPEN.concat([['Weitere Teams', Object.keys(weitere).map(function (k) { return weitere[k]; })]]).map(function (g) {
      var z = g[1].map(function (t) {
        var m = l.filter(function (s) { return s.team === t[0]; }); if (!m.length) return '';
        return '<div role="row"><b role="rowheader">' + teamName(t[0], t[1]) + '</b>' + tage.map(function (x, i) { return '<span role="cell">' + m.filter(function (s) { return s.tag === i + 1; }).map(function (s) { return '<span class="fcf-tr-x"><i>' + x.slice(0, 2) + '</i><strong>' + s.von + '–' + s.bis + '</strong><em>' + esc(wo(s, d)) + '</em></span>'; }).join('') + '</span>'; }).join('') + '</div>';
      }).join('');
      return z ? '<h2>' + g[0] + '</h2><div class="fcf-tr-t" role="table" aria-label="' + g[0] + '" style="--n:' + n + '"><div role="row"><span role="columnheader">Team</span>' + tage.map(function (x) { return '<span role="columnheader">' + x + '</span>'; }).join('') + '</div>' + z + '</div>' : '';
    }).join('');
  }
  function nachTag(d, tag) {
    var l = einmal(d.plan.trainings.filter(function (s) { return s.tag === tag; }), true), zeiten = l.map(function (s) { return s.von + '|' + s.bis; }).filter(function (z, i, a) { return a.indexOf(z) === i; }).sort();
    return '<h2>' + TAGE[tag] + '</h2>' + (zeiten.map(function (z) {
      z = z.split('|');
      return '<div class="fcf-tr-l"><div>' + z[0] + '<small>bis ' + z[1] + '</small></div><div class="fcf-tr-g">' + l.filter(function (s) { return s.von === z[0] && s.bis === z[1]; }).map(function (s) { return '<div><b>' + teamName(s.team, s.name) + '</b><em>' + esc(wo(s, d, true)) + '</em></div>'; }).join('') + '</div></div>';
    }).join('') || '<p class="fcf-tr-n">An diesem Tag ist kein Training eingetragen.</p>');
  }
  function zeigen(box, d) {
    var titel = seitenTitel(box), kopf = '<div class="fcf-tr-r">' + (titel ? '<h1 class="fcf-tr-h">' + esc(titel) + '</h1>' : '') + '<p>Wer trainiert wann und wo?</p>';
    if (!d.plan) { box.innerHTML = kopf + '</div><p class="fcf-tr-n">Zurzeit ist kein Trainingsplan veröffentlicht.</p>'; return; }
    var heute = new Date(d.heute + 'T12:00:00').getDay() || 7, tage = [1, 2, 3, 4, 5, 6, 7].filter(function (t) { return t < 6 || d.plan.trainings.some(function (s) { return s.tag === t; }); }), tag = tage.indexOf(heute) >= 0 ? heute : 1, sicht = 'team';
    box.innerHTML = kopf + '<div>' + hinweise(d).map(function (h) { return '<span' + (h[1] ? ' class="p"' : '') + '>' + esc(h[0]) + '</span>'; }).join('') + '</div></div>' +
      '<div class="fcf-tr-w" role="group" aria-label="Ansicht"><button type="button" data-s="team">Nach Team</button><button type="button" data-s="tag">Nach Tag</button></div>' +
      '<div class="fcf-tr-w" role="group" aria-label="Tag">' + tage.map(function (t) { return '<button type="button" data-t="' + t + '" aria-label="' + TAGE[t] + '">' + TAGE[t].slice(0, 2) + '</button>'; }).join('') + '</div><div></div>';
    var w = box.querySelectorAll('.fcf-tr-w'), inhalt = box.lastChild;
    function malen() {
      Array.prototype.forEach.call(box.querySelectorAll('[data-s]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-s') === sicht); });
      Array.prototype.forEach.call(box.querySelectorAll('[data-t]'), function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-t') === tag); });
      w[1].hidden = sicht !== 'tag'; inhalt.innerHTML = sicht === 'tag' ? nachTag(d, tag) : nachTeam(d);
    }
    box.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.getAttribute('data-s')) sicht = b.getAttribute('data-s'); else tag = +b.getAttribute('data-t'); malen(); };
    malen();
  }
  /* Zeile «Training» auf der Teamseite. Ohne Plan oder ohne Trainings des Teams bleibt sie weg. */
  function zeile(el, team) {
    return hole().then(function (d) {
      var l = d.plan ? einmal(d.plan.trainings.filter(function (s) { return s.team === team; })) : []; if (!l.length) return;
      el.className = 'fcf-tr-z'; el.innerHTML = '<div><b>Training</b>' + l.map(function (s) { return '<div class="e"><i>' + TAGE[s.tag].slice(0, 2) + '</i><div><strong>' + s.von + '–' + s.bis + '</strong><em>' + esc(wo(s, d)) + '</em></div></div>'; }).join('') + '<a href="' + SEITE + '">Alle Trainings ›</a><p>' + hinweise(d).map(function (h) { return esc(h[0]) + '.'; }).join(' ') + '</p></div>'; el.hidden = false;
    }).catch(function () {});
  }
  function start(box) {
    if (box.getAttribute('data-fertig')) return; box.setAttribute('data-fertig', '1');
    hole().then(function (d) { zeigen(box, d); }).catch(function () { box.innerHTML = '<p>Die Trainingszeiten können gerade nicht geladen werden. Bitte später nochmals versuchen.</p>'; });
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-training'), start); }
  window.fcfTraining = {alle: alle, zeile: zeile};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
