/* FCF Heimspiele-Widget für die Vereins-Webseite (Holdsport): Heimspiele am nächsten Wochenende als fertiges Bild für den WhatsApp-Status.
   Einbinden:
   <div class="fcf-heimspiele"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/heimspiele-widget.js"></script>
   Daten live aus dem Vereinsspielplan von football.ch (Club Corner), geholt über die Edge Function supabase/functions/heimspiele.
   Das Bild (1080 x 1920) entsteht im Browser, Hintergrund: heimspiele/hintergrund.jpg. Am Handy öffnet der Knopf das Teilen-Menü mit dem Bild, dort «Mein Status» wählen. Am Computer wird es heruntergeladen. */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', ROT = '#d30d0e';
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var PRO_BILD = 9;   // mehr Spiele: ein Bild pro Tag
  var TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function dat(iso) { var p = iso.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function tagText(iso) { var d = dat(iso); return TAGE[d.getDay()] + ', ' + d.getDate() + '. ' + MON[d.getMonth()]; }
  /* «13. und 14. Februar 2027», über den Monatswechsel «30. April und 1. Mai 2027» */
  function zeitraum(tage) {
    var l = tage.map(dat), e = l[l.length - 1];
    var t = l.map(function (d, i) { return d.getDate() + '.' + (i < l.length - 1 && d.getMonth() !== l[i + 1].getMonth() ? ' ' + MON[d.getMonth()] : ''); });
    return (t.length > 1 ? t.slice(0, -1).join(', ') + ' und ' : '') + t[t.length - 1] + ' ' + MON[e.getMonth()] + ' ' + e.getFullYear();
  }
  function gegner(s) { return (s.art === 'test' ? 'Testspiel ' : s.art === 'cup' ? 'Cup ' : '') + 'gegen ' + (s.gegner || 'noch offen'); }
  var ALLMEND = 'Kleine Allmend, Frauenfeld';
  function daheim(s) { return s.heim !== false; }
  function ort(s) { return daheim(s) ? ALLMEND : s.ort || 'Ort noch offen'; }
  function gruppen(l) { var g = []; l.forEach(function (s) { var x = g[g.length - 1]; if (!x || x.datum !== s.datum) g.push(x = {datum: s.datum, spiele: []}); x.spiele.push(s); }); return g; }
  /* Aufteilung in Bilder: alles auf eines, sonst eines pro Tag (und bei sehr vielen Spielen mehrere pro Tag) */
  function seiten(l) {
    if (l.length <= PRO_BILD) return [gruppen(l)];
    var out = [];
    gruppen(l).forEach(function (g) { var n = Math.ceil(g.spiele.length / PRO_BILD), je = Math.ceil(g.spiele.length / n); for (var i = 0; i < n; i++) out.push([{datum: g.datum, spiele: g.spiele.slice(i * je, (i + 1) * je)}]); });
    return out;
  }
  if (!document.getElementById('fcf-hs-css')) {
    var st = document.createElement('style'); st.id = 'fcf-hs-css';
    st.textContent = '.fcf-heimspiele{container-type:inline-size;font-family:Lato,Arial,sans-serif;color:#1c1f23;max-width:1100px;font-size:16px;line-height:1.45}.fcf-heimspiele *{box-sizing:border-box}' +
      '.fcf-hs-k{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:36px;align-items:start}.fcf-hs-b{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory}.fcf-hs-b img{display:block;width:100%;flex:0 0 100%;height:auto;margin:0;border-radius:14px;scroll-snap-align:start}.fcf-hs-b.mehr img{flex-basis:88%;width:88%}' +
      '.fcf-hs-t{font-size:28px;line-height:1.2;font-weight:900;margin:0}.fcf-hs-d{font-size:17px;color:#4a5058;margin:4px 0 0}.fcf-hs-tag{font-weight:bold;margin:20px 0 4px}' +
      '.fcf-hs-l{list-style:none;margin:0;padding:0}.fcf-hs-l li{display:grid;grid-template-columns:62px minmax(0,1fr);gap:10px;margin:0;padding:9px 0;border-bottom:1px solid #dfe2e6}.fcf-hs-l li:last-child{border-bottom:0}.fcf-hs-l i{font-style:normal;font-weight:900;color:#a81a17;font-variant-numeric:tabular-nums}.fcf-hs-l span{display:block;color:#4a5058}' +
      '.fcf-heimspiele button{display:inline-block;font:inherit;font-size:17px;font-weight:bold;line-height:1.2;border:0;border-radius:8px;padding:14px 24px;background:#1a7340;color:#fff;cursor:pointer}.fcf-heimspiele button:hover{background:#145c33}.fcf-heimspiele button:focus-visible{outline:3px solid #1c1f23;outline-offset:3px}' +
      '.fcf-heimspiele button.zwei{background:none;color:#145c33;text-decoration:underline;padding:14px 12px}.fcf-heimspiele button.zwei:hover{background:#eceef1}.fcf-hs-a{margin-top:22px}.fcf-hs-h{font-size:15px;color:#4a5058;margin:10px 0 0}' +
      '@container (max-width:640px){.fcf-hs-k{grid-template-columns:minmax(0,1fr);gap:20px}.fcf-hs-b{max-width:340px;width:100%;margin:0 auto}.fcf-hs-a button{width:100%}}';
    document.head.appendChild(st);
  }
  /* Schrift, Logo und Hintergrund für das Bild. Fehlt etwas, entsteht das Bild trotzdem (Ersatzschrift, ohne Logo, einfarbig rot). */
  function schrift() {
    if (!window.FontFace) return Promise.resolve();
    return Promise.all([600, 700, 800].map(function (w) { return new FontFace('FCF Montserrat', 'url(' + BASIS + 'fonts/montserrat-latin-' + w + '-normal.woff2)', {weight: String(w)}).load().then(function (f) { document.fonts.add(f); }); })).catch(function () {});
  }
  function bild(datei) {
    return new Promise(function (ok) { var i = new Image(); i.crossOrigin = 'anonymous'; i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = BASIS + datei + '?bild=1'; });
  }
  function kuerzen(c, t, b) { if (c.measureText(t).width <= b) return t; while (t && c.measureText(t + '…').width > b) t = t.slice(0, -1); return t.trim() + '…'; }
  function rund(c, x, y, b, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + b, y, x + b, y + h, r); c.arcTo(x + b, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + b, y, r); c.closePath(); c.fill(); }
  /* Zeitraum im Bild: «Samstag, 23. Januar» oder «30. April bis 2. Mai» */
  function bereich(tage) {
    if (tage.length < 2) return tagText(tage[0]);
    var a = dat(tage[0]), e = dat(tage[tage.length - 1]);
    return a.getDate() + '.' + (a.getMonth() !== e.getMonth() ? ' ' + MON[a.getMonth()] : '') + (tage.length > 2 || e - a > 1e8 ? ' bis ' : ' und ') + e.getDate() + '. ' + MON[e.getMonth()];
  }
  /* Oben 230 und unten 270 Pixel bleiben frei: dort liegen in WhatsApp Name und Antwortfeld.
     g = 1 grosse Darstellung bei wenigen Spielen, g = 0 kleine bei vielen, dazwischen stufenlos */
  function zeichnen(tage, lg, bg) {
    var k = document.createElement('canvas'); k.width = 1080; k.height = 1920; var c = k.getContext('2d');
    var n = tage.reduce(function (m, t) { return m + t.spiele.length; }, 0), T = tage.length, g = 1.05, UNTEN = 1545, m, hoch;
    function f(w, px) { c.font = w + ' ' + Math.round(px) + 'px "FCF Montserrat", Arial, sans-serif'; }
    /* Auswärtsspiele gibt es nur in FCF Staff («Nur mein Team»). Spielen alle am gleichen Ort, steht er unten, sonst bei jedem Spiel. */
    var alle = tage.reduce(function (l, t) { return l.concat(t.spiele); }, []), orte = alle.map(ort).filter(function (o, i, l) { return l.indexOf(o) === i; }), drei = orte.length > 1;
    var titel = alle.every(daheim) ? (n === 1 ? 'Heimspiel' : 'Heimspiele') : alle.some(daheim) ? 'Unsere Spiele' : n === 1 ? 'Auswärtsspiel' : 'Auswärtsspiele';
    function z(klein, gross) { return klein + (gross - klein) * g; }
    do { g = Math.max(0, g - .05); m = {oben: z(430, 590), schild: z(48, 80), kasten: z(92, 172), luecke: z(10, 32), tag: z(8, 14)}; hoch = T * (m.schild + m.luecke + m.tag) + n * (m.kasten + m.luecke) - m.luecke - m.tag; } while (g > 0 && hoch > UNTEN - m.oben);
    if (hoch > UNTEN - m.oben) { m.kasten -= (hoch - UNTEN + m.oben) / n; hoch = UNTEN - m.oben; }
    c.fillStyle = ROT; c.fillRect(0, 0, 1080, 1920); if (bg) c.drawImage(bg, 0, 0, 1080, 1920);
    var x = 70, lh = z(170, 260), ly = z(230, 245);
    if (lg) { var lb = lh * lg.naturalWidth / lg.naturalHeight; c.drawImage(lg, x, ly, lb, lh); x += lb + 36; }
    c.fillStyle = '#fff'; f(800, z(84, titel.length > 11 ? 88 : 104)); c.fillText(titel, x - 4, ly + lh * .53); f(700, z(44, 54)); c.fillText(kuerzen(c, bereich(tage.map(function (t) { return t.datum; })), 1020 - x), x, ly + lh * .83);
    var y = m.oben + (UNTEN - m.oben - hoch) * z(.2, .5), h = m.kasten, zx = 60 + z(28, 38), tx = zx + z(181, 287), tb = 1020 - z(24, 30) - tx, s0 = Math.min(1, h / 92);
    tage.forEach(function (t, i) {
      if (i) y += m.tag;
      f(800, z(30, 48)); var sb = c.measureText(tagText(t.datum)).width + z(36, 52);
      c.fillStyle = '#fff'; c.fillRect(60, y, sb, m.schild); c.fillStyle = ROT; c.fillText(tagText(t.datum), 60 + z(18, 26), y + m.schild / 2 + z(11, 17)); y += m.schild + m.luecke;
      t.spiele.forEach(function (s) {
        var mi = y + h / 2; c.fillStyle = '#fff'; rund(c, 60, y, 960, h, z(12, 18));
        c.fillStyle = ROT; f(800, z(50, 82) * s0); c.fillText(s.anstoss, zx, mi + z(18, 29) * s0);
        c.fillStyle = '#111'; f(800, z(36, 46) * s0); c.fillText(kuerzen(c, s.team, tb), tx, mi - z(3, 6) * s0 - (drei ? z(14, 20) * s0 : 0));
        c.fillStyle = '#444'; f(600, z(27, 34) * s0); c.fillText(kuerzen(c, gegner(s), tb), tx, mi + (drei ? z(12, 20) : z(31, 42)) * s0);
        if (drei) c.fillText(kuerzen(c, ort(s), tb), tx, mi + z(39, 62) * s0);
        y += h + m.luecke;
      });
    });
    c.fillStyle = '#fff'; c.textAlign = 'center'; f(700, 42); if (!drei) c.fillText(kuerzen(c, orte[0], 960), 540, 1622);
    return k;
  }
  function datei(k, name) {
    return new Promise(function (ok) { k.toBlob(function (b) { var d = {blob: b, name: name, url: URL.createObjectURL(b)}; try { d.file = new File([b], name, {type: 'image/png'}); } catch (e) {} ok(d); }, 'image/png'); });
  }
  function laden(l) { l.forEach(function (d, i) { setTimeout(function () { var a = document.createElement('a'); a.href = d.url; a.download = d.name; document.body.appendChild(a); a.click(); a.remove(); }, i * 400); }); }
  var zutaten;
  /* Fertige Bilder zu einer Liste von Spielen: [{blob, name, url, file}] */
  function bilder(l) {
    var sn = seiten(l);
    zutaten = zutaten || Promise.all([schrift(), bild('logo.png'), bild('heimspiele/hintergrund.jpg')]);
    return zutaten.then(function (r) {
      return Promise.all(sn.map(function (s, i) { return datei(zeichnen(s, r[1], r[2]), (l.every(daheim) ? 'fcf-heimspiele-' : 'fcf-spiele-') + s[0].datum + (sn.length > 1 ? '-' + (i + 1) : '') + '.png'); }));
    });
  }
  function amHandy() { return !!window.matchMedia && matchMedia('(pointer: coarse)').matches; }
  function kannTeilen(b) { try { return amHandy() && b.every(function (d) { return d.file; }) && !!navigator.canShare && navigator.canShare({files: b.map(function (d) { return d.file; })}); } catch (e) { return false; } }
  /* Nur die Bilder teilen: mit Text oder Link bietet WhatsApp den Status teils nicht an */
  function teile(b) { return navigator.share({files: b.map(function (d) { return d.file; })}).catch(function (e) { if (e && e.name !== 'AbortError') laden(b); }); }
  /* Auch FCF Staff (Startseite der Trainer) zeichnet und teilt damit */
  window.fcfHeimspiele = {bilder: bilder, zeitraum: zeitraum, gegner: gegner, ort: ort, amHandy: amHandy, kannTeilen: kannTeilen, teile: teile, laden: laden};
  function zeigen(el, l) {
    var g = gruppen(l);
    return bilder(l).then(function (b) {
      var hand = amHandy(), teilen = kannTeilen(b);
      var viele = b.length > 1, sichern = viele ? 'Bilder speichern' : 'Bild speichern';
      el.innerHTML = '<div class="fcf-hs-k"><div class="fcf-hs-b' + (viele ? ' mehr' : '') + '">' + b.map(function (d, i) { return '<img src="' + d.url + '" width="1080" height="1920" alt="Statusbild ' + (viele ? (i + 1) + ' von ' + b.length + ' ' : '') + 'mit den Heimspielen, gleicher Inhalt wie die Liste">'; }).join('') + '</div>' +
        '<div><div class="fcf-hs-t" role="heading" aria-level="2">Nächste Heimspiele</div><p class="fcf-hs-d">' + zeitraum(g.map(function (t) { return t.datum; })) + ', Kleine Allmend</p>' +
        '<div class="fcf-hs-a">' + (teilen ? '<button type="button" data-t>Im WhatsApp-Status teilen</button><button type="button" class="zwei" data-s>' + sichern + '</button><p class="fcf-hs-h">Im Menü «Mein Status» wählen und senden. Fehlt das, wähle WhatsApp und dann «Mein Status».</p>'
          : '<button type="button" data-s>' + sichern + '</button><p class="fcf-hs-h">' + (hand ? 'Danach in WhatsApp unter «Aktuelles» als Status hinzufügen. Klappt das Speichern nicht, halte das Bild gedrückt.' : 'Am Handy geht es direkt: Öffne diese Seite dort und teile das Bild im WhatsApp-Status.') + '</p>') + '</div>' +
        g.map(function (t) { return '<div class="fcf-hs-tag">' + tagText(t.datum) + '</div><ul class="fcf-hs-l">' + t.spiele.map(function (s) { return '<li><i>' + esc(s.anstoss) + '</i><div><b>' + esc(s.team) + '</b><span>' + esc(gegner(s)) + '</span></div></li>'; }).join('') + '</ul>'; }).join('') + '</div></div>';
      var t = el.querySelector('[data-t]'); el.querySelector('[data-s]').onclick = function () { laden(b); };
      if (t) t.onclick = function () { teile(b); };
    });
  }
  function start(el) {
    if (el.getAttribute('data-fertig')) return; el.setAttribute('data-fertig', '1'); el.innerHTML = '<p>Heimspiele werden geladen …</p>';
    fetch(SB + '/functions/v1/heimspiele')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { if (!d.spiele.length) { el.innerHTML = '<div class="fcf-hs-t" role="heading" aria-level="2">Nächste Heimspiele</div><p class="fcf-hs-d">Zurzeit sind keine Heimspiele eingetragen.</p>'; return; } return zeigen(el, d.spiele); })
      .catch(function () { el.innerHTML = '<p>Die Heimspiele können gerade nicht geladen werden. Bitte später nochmals versuchen.</p>'; });
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-heimspiele'), start); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
