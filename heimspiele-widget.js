/* FCF Heimspiele-Widget für die Vereins-Webseite (Holdsport): Heimspiele am nächsten Wochenende als fertiges Bild für den WhatsApp-Status.
   Einbinden:
   <div class="fcf-heimspiele"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/heimspiele-widget.js"></script>
   Daten live aus FCF Staff › Platzplanung › Heimspiele (Funktion heimspiele_web, supabase/heimspiele_web.sql), ohne Personen.
   Das Bild (1080 x 1920) entsteht im Browser. Am Handy öffnet der Knopf das Teilen-Menü mit dem Bild, dort «Mein Status» wählen. Am Computer wird es heruntergeladen. */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', ROT = '#c5221f';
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
  function teamName(n) { return String(n || '').replace(/^1\. Mannschaft Herren.*$/, 'Herren 1. Mannschaft').replace(/\s*\(.*\)$/, '').replace(/\s*\d+\. Stärkeklasse$/, ''); }
  function gegner(s) { return s.gegner ? (s.test ? 'Testspiel gegen ' : 'gegen ') + s.gegner : s.test ? 'Testspiel' : 'Gegner noch offen'; }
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
  /* Schrift und Logo für das Bild. Fehlt etwas, entsteht das Bild trotzdem (Ersatzschrift, ohne Logo). */
  function schrift() {
    if (!window.FontFace) return Promise.resolve();
    return Promise.all([500, 700].map(function (w) { return new FontFace('FCF Roboto', 'url(' + BASIS + 'fonts/roboto-latin-' + w + '-normal.woff2)', {weight: String(w)}).load().then(function (f) { document.fonts.add(f); }); })).catch(function () {});
  }
  function logo() {
    return new Promise(function (ok) { var i = new Image(); i.crossOrigin = 'anonymous'; i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = BASIS + 'logo.png?bild=1'; });
  }
  function kuerzen(c, t, b) { if (c.measureText(t).width <= b) return t; while (t && c.measureText(t + '…').width > b) t = t.slice(0, -1); return t.trim() + '…'; }
  function rund(c, x, y, b, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + b, y, x + b, y + h, r); c.arcTo(x + b, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + b, y, r); c.closePath(); c.fill(); }
  /* Oben 230 und unten 270 Pixel bleiben frei: dort liegen in WhatsApp Name und Antwortfeld */
  function zeichnen(g, lg) {
    var k = document.createElement('canvas'); k.width = 1080; k.height = 1920; var c = k.getContext('2d');
    function f(w, px) { c.font = w + ' ' + Math.round(px) + 'px "FCF Roboto", Lato, Arial, sans-serif'; }
    c.fillStyle = ROT; c.fillRect(0, 0, 1080, 1920);
    c.strokeStyle = 'rgba(255,255,255,.1)'; c.lineWidth = 6; c.strokeRect(48, 48, 984, 1824); c.beginPath(); c.moveTo(48, 960); c.lineTo(1032, 960); c.stroke(); c.beginPath(); c.arc(540, 960, 210, 0, 7); c.stroke(); c.strokeRect(270, 48, 540, 190); c.strokeRect(270, 1682, 540, 190);
    var x = 80, n = g.reduce(function (m, t) { return m + t.spiele.length; }, 0);
    if (lg) { var lb = 170 * lg.naturalWidth / lg.naturalHeight; c.drawImage(lg, 80, 235, lb, 170); x += lb + 36; }
    c.fillStyle = '#fff'; f(700, 104); c.fillText(n === 1 ? 'Heimspiel' : 'Heimspiele', x, 325); f(500, 46); c.fillText(zeitraum(g.map(function (t) { return t.datum; })), x + 4, 392);
    var frei = 1590 - 470, h = Math.min(150, (frei - g.length * 74 - n * 14) / n), y = 470 + Math.max(0, (frei - g.length * 74 - n * (h + 14)) / 3), tz = Math.min(58, h * .44), tt = Math.min(48, h * .37);
    g.forEach(function (t) {
      c.fillStyle = '#fff'; f(700, 44); c.fillText(tagText(t.datum), 80, y + 46); y += 74;
      t.spiele.forEach(function (s) {
        c.fillStyle = '#fff'; rund(c, 80, y, 920, h, 20); var m = y + h / 2;
        c.fillStyle = '#a81a17'; f(700, tz); c.fillText(s.anstoss, 112, m + tz * .36);
        c.fillStyle = '#1c1f23'; f(700, tt); c.fillText(kuerzen(c, teamName(s.team), 670), 300, m - h * .05);
        c.fillStyle = '#4a5058'; f(500, tt * .86); c.fillText(kuerzen(c, gegner(s), 670), 300, m + h * .33); y += h + 14;
      });
    });
    c.fillStyle = '#fff'; c.textAlign = 'center'; f(700, 42); c.fillText('Sportanlage Kleine Allmend, Frauenfeld', 540, 1650);
    return k;
  }
  function datei(k, name) {
    return new Promise(function (ok) { k.toBlob(function (b) { var d = {blob: b, name: name, url: URL.createObjectURL(b)}; try { d.file = new File([b], name, {type: 'image/png'}); } catch (e) {} ok(d); }, 'image/png'); });
  }
  function laden(l) { l.forEach(function (d, i) { setTimeout(function () { var a = document.createElement('a'); a.href = d.url; a.download = d.name; document.body.appendChild(a); a.click(); a.remove(); }, i * 400); }); }
  function zeigen(el, l) {
    var g = gruppen(l), sn = seiten(l);
    return Promise.all([schrift(), logo()]).then(function (r) {
      return Promise.all(sn.map(function (s, i) { return datei(zeichnen(s, r[1]), 'fcf-heimspiele-' + s[0].datum + (sn.length > 1 ? '-' + (i + 1) : '') + '.png'); }));
    }).then(function (b) {
      var files = b.map(function (d) { return d.file; }), hand = window.matchMedia && matchMedia('(pointer: coarse)').matches, teilen = false;
      try { teilen = hand && files.every(Boolean) && !!navigator.canShare && navigator.canShare({files: files}); } catch (e) {}
      var viele = b.length > 1, sichern = viele ? 'Bilder speichern' : 'Bild speichern';
      el.innerHTML = '<div class="fcf-hs-k"><div class="fcf-hs-b' + (viele ? ' mehr' : '') + '">' + b.map(function (d, i) { return '<img src="' + d.url + '" width="1080" height="1920" alt="Statusbild ' + (viele ? (i + 1) + ' von ' + b.length + ' ' : '') + 'mit den Heimspielen, gleicher Inhalt wie die Liste">'; }).join('') + '</div>' +
        '<div><div class="fcf-hs-t" role="heading" aria-level="2">Nächste Heimspiele</div><p class="fcf-hs-d">' + zeitraum(g.map(function (t) { return t.datum; })) + ', Kleine Allmend</p>' +
        '<div class="fcf-hs-a">' + (teilen ? '<button type="button" data-t>Im WhatsApp-Status teilen</button><button type="button" class="zwei" data-s>' + sichern + '</button><p class="fcf-hs-h">Im Menü «Mein Status» wählen und senden. Fehlt das, wähle WhatsApp und dann «Mein Status».</p>'
          : '<button type="button" data-s>' + sichern + '</button><p class="fcf-hs-h">' + (hand ? 'Danach in WhatsApp unter «Aktuelles» als Status hinzufügen. Klappt das Speichern nicht, halte das Bild gedrückt.' : 'Am Handy geht es direkt: Öffne diese Seite dort und teile das Bild im WhatsApp-Status.') + '</p>') + '</div>' +
        g.map(function (t) { return '<div class="fcf-hs-tag">' + tagText(t.datum) + '</div><ul class="fcf-hs-l">' + t.spiele.map(function (s) { return '<li><i>' + esc(s.anstoss) + '</i><div><b>' + esc(teamName(s.team)) + '</b><span>' + esc(gegner(s)) + '</span></div></li>'; }).join('') + '</ul>'; }).join('') + '</div></div>';
      var t = el.querySelector('[data-t]'); el.querySelector('[data-s]').onclick = function () { laden(b); };
      /* Nur die Bilder teilen: mit Text oder Link bietet WhatsApp den Status teils nicht an */
      if (t) t.onclick = function () { navigator.share({files: files}).catch(function (e) { if (e && e.name !== 'AbortError') laden(b); }); };
    });
  }
  function start(el) {
    if (el.getAttribute('data-fertig')) return; el.setAttribute('data-fertig', '1'); el.innerHTML = '<p>Heimspiele werden geladen …</p>';
    fetch(SB + '/rest/v1/rpc/heimspiele_web', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: '{}'})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { if (!d.spiele.length) { el.innerHTML = '<div class="fcf-hs-t" role="heading" aria-level="2">Nächste Heimspiele</div><p class="fcf-hs-d">Zurzeit sind keine Heimspiele eingetragen.</p>'; return; } return zeigen(el, d.spiele); })
      .catch(function () { el.innerHTML = '<p>Die Heimspiele können gerade nicht geladen werden. Bitte später nochmals versuchen.</p>'; });
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-heimspiele'), start); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
