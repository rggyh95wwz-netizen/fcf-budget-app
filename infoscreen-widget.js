/* FCF Infoscreen-Widget (16:9): Trainings- und Platzeinteilung von heute live aus FCF Staff › Platzplanung.
   Einbinden (SportMember-Infoscreen, Holdsport oder eigene Seite):
   <div class="fcf-infoscreen"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/infoscreen-widget.js"></script>
   Optionen am div:
   data-ansicht = wechsel (Standard: Tabelle, dazwischen Schema) | tabelle | schema
   data-wechsel = Sekunden Tabelle,Schema (Standard 40,15)
   data-datum   = JJJJ-MM-TT (nur zum Testen, sonst heute)
   data-demo    = 1 zeigt einen erfundenen Beispieltag statt der echten Daten (infoscreen.html?demo)
   data-vollbild = 1 füllt das ganze Fenster (für infoscreen.html)
   Gezeigt werden nur Teamnamen, Zeiten, Plätze und Garderoben. Trainings erscheinen, sobald der Platzwart den Tag bestätigt hat;
   Heimspiele und gesperrte Plätze immer. Daten: Funktion pp_infoscreen (supabase/infoscreen.sql). Aktualisiert sich alle 2 Minuten. */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', RED = '#d0312d';
  var BASIS = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var SLOTS = [['S1', '17:30', '19:00'], ['S2', '19:00', '20:30'], ['S3', '20:30', '22:00']];
  var TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var TEIL = {ganz: 'ganzer Platz', H1: 'Hälfte 1', H2: 'Hälfte 2', V1: 'Viertel 1', V2: 'Viertel 2', V3: 'Viertel 3', V4: 'Viertel 4'};
  var TEIL_K = {ganz: [1, 2, 3, 4], H1: [1, 2], H2: [3, 4], V1: [1], V2: [2], V3: [3], V4: [4]};
  /* Schema Kleine Allmend: x, y, Breite, Höhe (Meter), v = Tore oben/unten, h = links/rechts. Gleich wie in FCF Staff. */
  var GEO = {P6: [0, 15, 65, 100, 'v'], P1: [125, 15, 65, 100, 'v'], P5: [232, 0, 60, 45, 'h'], P4: [310, 0, 65, 90, 'v'], P2: [230, 58, 65, 100, 'v'], P3: [310, 103, 65, 100, 'v'], P7: [108, 150, 100, 65, 'h']};
  /* Beispieltag für Vorführungen: Teams und Zeiten wie im Sommerplan, Plätze und Spiel erfunden. Die Uhr beginnt um 17:45 und startet nach 75 Minuten neu. */
  var DEMO = {datum: '2027-04-28', status: 'bestaetigt',
    plaetze: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'].map(function (id) {
      var st = id === 'P4' ? 'gesperrt' : 'voll';
      return {id: id, belag: id === 'P7' ? 'Kunstrasen' : 'Naturrasen', stufen: {S1: st, S2: st, S3: st}};
    }),
    training: [
      ['S1', 'Junioren G', 'P5', 'ganz', []], ['S1', 'Junioren D 7er', 'P6', 'H1', ['G8']], ['S1', 'Junioren Db 9er', 'P3', 'H1', ['G8']],
      ['S1', 'Junioren Dc 9er', 'P3', 'H2', ['G4']], ['S1', 'Junioren Da Promotion', 'P2', 'H1', ['G3']], ['S1', 'Junioren YLC', 'P7', 'ganz', ['G7']],
      ['S2', 'Junioren YLB', 'P7', 'ganz', ['G4']], ['S2', 'Herren 2. Liga', 'P2', 'ganz', ['G5']], ['S2', 'Herren 4. Liga b', 'P3', 'ganz', ['G6']],
      ['S3', 'Senioren 30+', 'P7', 'H1', ['G8']], ['S3', 'Senioren 40+', 'P7', 'H2', ['G7']], ['S3', 'Senioren 50+', 'P3', 'ganz', ['G1', 'G2']]
    ].map(function (t) { return {slot: t[0], team: t[1], platz: t[2], teil: t[3], garderoben: t[4]}; }),
    spiele: [{anstoss: '20:00', team: 'Frauen 2. Liga', gegner: 'FC Beispiel', platz: 'P1', garderoben: ['G9', 'G10']}]};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function min(t) { var a = String(t).split(':'); return +a[0] * 60 + +a[1]; }
  function kurz(id) { return String(id || '').replace(/^P/, ''); }
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  if (!document.getElementById('fcf-is-css')) {
    var st = document.createElement('style'); st.id = 'fcf-is-css';
    st.textContent = '.fcf-infoscreen{container-type:inline-size;font-family:Lato,Arial,sans-serif;color:#fff;background:#14181f;aspect-ratio:16/9;width:100%;overflow:hidden;position:relative;box-sizing:border-box}' +
      '.fcf-infoscreen[data-vollbild="1"]{position:fixed;inset:0;width:100vw;height:100vh;aspect-ratio:auto}' +
      '.fcf-infoscreen *{box-sizing:border-box}' +
      '.fcf-is{position:absolute;inset:0;display:flex;flex-direction:column;padding:2.2cqw 2.6cqw}' +
      '.fcf-is-kopf{display:flex;align-items:center;gap:1.6cqw;border-bottom:.35cqw solid ' + RED + ';padding-bottom:1.1cqw;margin-bottom:1.4cqw}' +
      '.fcf-is-kopf img{height:4.6cqw;width:auto}.fcf-is-titel{font-size:3cqw;font-weight:900;line-height:1}.fcf-is-titel small{display:block;font-size:1.6cqw;font-weight:600;color:#aab3c0;margin-top:.5cqw}' +
      '.fcf-is-demo{display:inline-block;background:#f2c94c;color:#14181f;border-radius:.4cqw;padding:.1cqw .7cqw;margin-left:.9cqw;font-size:1.25cqw;font-weight:800}' +
      '.fcf-is-uhr{margin-left:auto;font-size:3.6cqw;font-weight:900;font-variant-numeric:tabular-nums}' +
      '.fcf-is-spiele{display:flex;gap:1cqw;flex-wrap:wrap;margin-bottom:1.2cqw}.fcf-is-spiel{background:#2b3240;border-left:.5cqw solid #f2c94c;border-radius:.6cqw;padding:.6cqw 1.1cqw;font-size:1.55cqw;font-weight:700}.fcf-is-spiel span{color:#f2c94c}' +
      '.fcf-is-slots{flex:1;display:flex;gap:1.4cqw;min-height:0}' +
      '.fcf-is-slot{flex:1;background:#1f252f;border-radius:1cqw;padding:1.2cqw 1.3cqw;display:flex;flex-direction:column;min-width:0;opacity:.55}' +
      '.fcf-is-slot.jetzt{opacity:1;background:#262d39;box-shadow:0 0 0 .3cqw ' + RED + ' inset}.fcf-is-slot.naechst{opacity:.9}' +
      '.fcf-is-sh{display:flex;align-items:baseline;gap:1cqw;margin-bottom:.9cqw}.fcf-is-sh b{font-size:2.3cqw;font-variant-numeric:tabular-nums}.fcf-is-sh i{font-style:normal;font-size:1.25cqw;font-weight:800;background:' + RED + ';border-radius:.4cqw;padding:.15cqw .6cqw;text-transform:uppercase}' +
      '.fcf-is-rows{flex:1;display:flex;flex-direction:column;gap:.55cqw;min-height:0}' +
      '.fcf-is-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:.9cqw;background:rgba(255,255,255,.06);border-radius:.55cqw;padding:.55em .8em;font-size:var(--fs,1.7cqw);line-height:1.1}' +
      '.fcf-is-team{font-weight:800;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}' +
      '.fcf-is-platz{font-weight:900;text-align:right;white-space:nowrap}.fcf-is-platz small{display:block;font-weight:600;font-size:.62em;color:#aab3c0}' +
      '.fcf-is-gard{background:#fff;color:#14181f;border-radius:.4em;padding:.25em .5em;font-weight:900;white-space:nowrap;min-width:2.6em;text-align:center}' +
      '.fcf-is-row.spiel{background:rgba(242,201,76,.16)}' +
      '.fcf-is-leer{color:#8a94a3;font-size:1.6cqw;margin:auto;text-align:center}' +
      '.fcf-is-schema{flex:1;display:flex;gap:2cqw;min-height:0;align-items:stretch}.fcf-is-schema svg{flex:1;min-width:0;height:100%}' +
      '.fcf-is-leg{width:24cqw;display:flex;flex-direction:column;gap:.7cqw;font-size:1.45cqw}.fcf-is-leg b{font-size:2.1cqw}.fcf-is-leg span{display:inline-block;width:1.4cqw;height:1.4cqw;border-radius:.3cqw;vertical-align:-.15cqw;margin-right:.6cqw}' +
      '.fcf-is-fuss{display:flex;justify-content:space-between;margin-top:1cqw;font-size:1.15cqw;color:#7d8796}.fcf-is-dots i{display:inline-block;width:.8cqw;height:.8cqw;border-radius:50%;background:#465063;margin-left:.5cqw}.fcf-is-dots i.on{background:#fff}';
    document.head.appendChild(st);
  }
  function holen(datum) {
    return fetch(SB + '/rest/v1/rpc/pp_infoscreen', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({datum: datum || null})})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  /* Welche Slots ein Heimspiel belegt (Aufwärmen vorher, Auslaufen nachher) */
  function spielSlots(s) {
    var a = min(s.anstoss) - (s.vorher == null ? 60 : s.vorher), e = min(s.anstoss) + (s.dauer == null ? 90 : s.dauer) + (s.nachher == null ? 30 : s.nachher);
    return SLOTS.filter(function (x) { return a < min(x[2]) && e > min(x[1]); }).map(function (x) { return x[0]; });
  }
  function belegung(d, slot) {
    var l = d.spiele.filter(function (s) { return s.platz && spielSlots(s).indexOf(slot) >= 0; })
      .map(function (s) { return {team: s.team, platz: s.platz, teil: 'ganz', garderoben: s.garderoben || [], spiel: s}; });
    return l.concat(d.training.filter(function (t) { return t.slot === slot; }));
  }
  function slotLage(jetzt) { // index des laufenden bzw. nächsten Slots, -1 = alles vorbei
    for (var i = 0; i < SLOTS.length; i++) if (jetzt < min(SLOTS[i][2])) return i;
    return -1;
  }
  function tabelle(d, jetzt, istHeute) {
    var lauf = istHeute ? slotLage(jetzt) : 0, bestaetigt = d.status === 'bestaetigt' || d.status === 'geaendert';
    var zeig = SLOTS.filter(function (s, i) { return !istHeute || lauf < 0 || i >= lauf; });
    if (!zeig.length) zeig = SLOTS.slice(-1);
    return '<div class="fcf-is-slots">' + zeig.map(function (s) {
      var i = SLOTS.indexOf(s), l = belegung(d, s[0]).filter(function (e) { return !e.spiel; }), aktiv = istHeute && i === lauf && jetzt >= min(s[1]);
      var cls = aktiv ? 'jetzt' : (istHeute && i === lauf) || !istHeute ? 'naechst' : '';
      var platz = d.spiele.length ? 25 : 29, fs = Math.max(.9, Math.min(1.9, (platz / Math.max(l.length, 1) - .55) / 2.9)).toFixed(2) + 'cqw';
      var rows = l.map(function (e) {
        var g = (e.garderoben || []).join(' + ');
        return '<div class="fcf-is-row' + (e.spiel ? ' spiel' : '') + '" style="--fs:' + fs + '"><div class="fcf-is-team">' + (e.spiel ? '⚽ ' : '') + esc(e.team) + '</div>' +
          '<div class="fcf-is-platz">Platz ' + esc(kurz(e.platz)) + (e.teil && e.teil !== 'ganz' ? '<small>' + esc(TEIL[e.teil]) + '</small>' : e.spiel ? '<small>Spiel ' + esc(e.spiel.anstoss) + '</small>' : '') + '</div>' +
          '<div class="fcf-is-gard">' + (g ? esc(g) : '–') + '</div></div>';
      }).join('');
      return '<div class="fcf-is-slot ' + cls + '"><div class="fcf-is-sh"><b>' + s[1] + '–' + s[2] + '</b>' + (aktiv ? '<i>Jetzt</i>' : '') + '</div><div class="fcf-is-rows">' +
        (rows || '<div class="fcf-is-leer">' + (bestaetigt ? 'Keine Trainings' : 'Einteilung folgt') + '</div>') + '</div></div>';
    }).join('') + '</div>';
  }
  function schema(d, jetzt, istHeute) {
    var lauf = istHeute ? slotLage(jetzt) : 0; if (lauf < 0) lauf = SLOTS.length - 1;
    var s = SLOTS[lauf], bel = belegung(d, s[0]), S = 2.75, O = 8, R = function (v) { return v * S; }, W = R(375) + 16, H = R(215) + 16;
    var stufe = function (p) { var x = (d.plaetze.filter(function (q) { return q.id === p; })[0] || {}).stufen; return (x && x[s[0]]) || 'voll'; };
    var box = function (x, y, w, h, o, t) {
      var k = TEIL_K[t] || TEIL_K.ganz; if (k.length === 4) return [x, y, w, h];
      if (k.length === 2) return o === 'v' ? [x, y + (k[0] === 1 ? 0 : h / 2), w, h / 2] : [x + (k[0] === 1 ? 0 : w / 2), y, w / 2, h];
      var i = k[0] - 1; return [x + (i % 2) * w / 2, y + Math.floor(i / 2) * h / 2, w / 2, h / 2];
    };
    var g = '<rect x="' + (O + R(113)) + '" y="' + (O + R(3)) + '" width="' + R(89) + '" height="' + R(124) + '" rx="' + R(44) + '" fill="#6b3b33"/>';
    Object.keys(GEO).forEach(function (id) {
      var p = d.plaetze.filter(function (q) { return q.id === id; })[0]; if (!p) return;
      var q = GEO[id], x = O + R(q[0]), y = O + R(q[1]), w = R(q[2]), h = R(q[3]), o = q[4], st = stufe(id);
      g += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="4" fill="' + (st === 'gesperrt' ? '#4a505a' : p.belag === 'Kunstrasen' ? '#1f6b52' : '#2f6e35') + '"/>' +
        '<rect x="' + (x + 4) + '" y="' + (y + 4) + '" width="' + (w - 8) + '" height="' + (h - 8) + '" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2"/>' +
        (o === 'v' ? '<line x1="' + (x + 4) + '" y1="' + (y + h / 2) + '" x2="' + (x + w - 4) + '" y2="' + (y + h / 2) + '" stroke="rgba(255,255,255,.55)" stroke-width="2"/>'
          : '<line x1="' + (x + w / 2) + '" y1="' + (y + 4) + '" x2="' + (x + w / 2) + '" y2="' + (y + h - 4) + '" stroke="rgba(255,255,255,.55)" stroke-width="2"/>');
      bel.filter(function (e) { return e.platz === id; }).forEach(function (e) {
        var b = box(x, y, w, h, o, e.teil), fs = b[2] > 120 ? 28 : b[2] > 100 ? 21 : 16, max = b[2] > 200 ? 22 : b[2] > 120 ? 12 : 8, name = ((e.spiel ? '⚽ ' : '') + e.team);
        /* Lange Namen: zuerst «Junioren» weglassen, dann kleiner schreiben */
        if (name.length > max) name = name.replace(/^Junior(en|innen) /, '');
        fs = Math.max(14, Math.min(fs, Math.floor((b[2] - 16) / (.58 * Math.min(name.length, max)))));
        g += '<rect x="' + (b[0] + 4) + '" y="' + (b[1] + 4) + '" width="' + (b[2] - 8) + '" height="' + (b[3] - 8) + '" rx="6" fill="' + (e.spiel ? '#b8860b' : RED) + '"/>' +
          '<text x="' + (b[0] + b[2] / 2) + '" y="' + (b[1] + b[3] / 2 + 4) + '" text-anchor="middle" font-size="' + fs + '" font-weight="800" fill="#fff">' + esc(name.length > max ? name.slice(0, max - 1) + '…' : name) + '</text>' +
          ((e.garderoben || []).length ? '<text x="' + (b[0] + b[2] / 2) + '" y="' + (b[1] + b[3] / 2 + 30) + '" text-anchor="middle" font-size="19" fill="#fff">' + esc(e.garderoben.join('+')) + '</text>' : '');
      });
      g += '<circle cx="' + (x + 24) + '" cy="' + (y + 24) + '" r="18" fill="#fff"/><text x="' + (x + 24) + '" y="' + (y + 32) + '" text-anchor="middle" font-size="23" font-weight="900" fill="#14181f">' + esc(kurz(id)) + '</text>';
      if (st === 'gesperrt') g += '<text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 8) + '" text-anchor="middle" font-size="22" font-weight="800" fill="#cfd5dd">gesperrt</text>';
    });
    var bestaetigt = d.status === 'bestaetigt' || d.status === 'geaendert';
    return '<div class="fcf-is-schema"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" font-family="Lato,Arial,sans-serif">' + g + '</svg>' +
      '<div class="fcf-is-leg"><b>' + s[1] + '–' + s[2] + '</b>' + (istHeute && jetzt >= min(s[1]) ? '<div>läuft jetzt</div>' : '<div>als Nächstes</div>') +
      '<div><span style="background:' + RED + '"></span>Training</div><div><span style="background:#b8860b"></span>Heimspiel</div><div><span style="background:#4a505a"></span>gesperrt</div>' +
      '<div style="color:#aab3c0">Hälfte 1 = oben bzw. links. Viertel 1–4 = oben links, oben rechts, unten links, unten rechts.</div>' +
      (bestaetigt ? '' : '<div style="color:#f2c94c">Trainings-Einteilung folgt</div>') + '</div></div>';
  }
  function start(box) {
    box.setAttribute('data-fertig', '1');
    var ansicht = box.getAttribute('data-ansicht') || 'wechsel', fest = box.getAttribute('data-datum') || '', demo = box.getAttribute('data-demo') === '1', beginn = Date.now();
    var w = (box.getAttribute('data-wechsel') || (demo ? '20,15' : '40,15')).split(',').map(Number), daten = null, fehler = false, seite = 0, seitSeit = Date.now();
    function uhrzeit() { return demo ? new Date(new Date(DEMO.datum + 'T17:45:00').getTime() + (Date.now() - beginn) % (75 * 60000)) : new Date(); }
    function zeichnen() {
      var n = uhrzeit(), heute = iso(n), jetzt = n.getHours() * 60 + n.getMinutes();
      if (Date.now() - seitSeit > (seite ? w[1] || 15 : w[0] || 40) * 1000) { seite = seite ? 0 : 1; seitSeit = Date.now(); }
      var zeigSchema = ansicht === 'schema' || (ansicht === 'wechsel' && seite === 1);
      var dt = daten ? new Date(daten.datum + 'T12:00:00') : n, istHeute = !daten || daten.datum === heute;
      var kopf = '<div class="fcf-is-kopf"><img src="' + BASIS + 'logo.png" alt=""><div class="fcf-is-titel">Trainings heute<small>' + TAGE[dt.getDay()] + ', ' + dt.toLocaleDateString('de-CH', {day: 'numeric', month: 'long', year: 'numeric'}) + ' · Kleine Allmend' + (demo ? '<span class="fcf-is-demo">Demo</span>' : '') + '</small></div>' +
        '<div class="fcf-is-uhr">' + ('0' + n.getHours()).slice(-2) + ':' + ('0' + n.getMinutes()).slice(-2) + '</div></div>';
      var inhalt = !daten ? '<div class="fcf-is-leer">' + (fehler ? 'Einteilung zurzeit nicht verfügbar' : 'Lade Einteilung …') + '</div>' :
        (daten.spiele.length ? '<div class="fcf-is-spiele">' + daten.spiele.map(function (s) { return '<div class="fcf-is-spiel"><span>⚽ ' + esc(s.anstoss) + '</span> ' + esc(s.team) + (s.gegner ? ' – ' + esc(s.gegner) : '') + (s.platz ? ' · Platz ' + esc(kurz(s.platz)) : '') + ((s.garderoben || []).length ? ' · Garderobe ' + esc(s.garderoben.join(' + ')) : '') + '</div>'; }).join('') + '</div>' : '') +
        (zeigSchema ? schema(daten, jetzt, istHeute) : tabelle(daten, jetzt, istHeute));
      box.innerHTML = '<div class="fcf-is">' + kopf + inhalt + '<div class="fcf-is-fuss"><span>FC Frauenfeld · Platz- und Garderobeneinteilung' + (demo ? ' · Beispieldaten' : '') + '</span>' +
        (ansicht === 'wechsel' ? '<span class="fcf-is-dots"><i class="' + (seite ? '' : 'on') + '"></i><i class="' + (seite ? 'on' : '') + '"></i></span>' : '<span></span>') + '</div></div>';
    }
    function laden() {
      if (demo) { daten = DEMO; zeichnen(); return; }
      holen(fest).then(function (d) { daten = d; fehler = false; zeichnen(); }).catch(function () { fehler = true; zeichnen(); });
    }
    zeichnen(); laden();
    setInterval(laden, 120000); setInterval(zeichnen, 5000);
  }
  var boxen = document.querySelectorAll('.fcf-infoscreen:not([data-fertig])');
  for (var i = 0; i < boxen.length; i++) start(boxen[i]);
})();
