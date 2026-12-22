/* FCF Sportanlage-Widget für die Vereins-Webseite (Holdsport): Info zur Sportanlage Kleine Allmend mit Platzplan und Belegung des Kunstrasens.
   Einbinden:
   <div class="fcf-sportanlage"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/sportanlage-widget.js"></script>
   Die Belegung kommt aus belegung-widget.js (live aus FCF Staff › Buchungen, ohne Personen). Texte und Zahlen stehen unten in INFO und PLAETZE. */
(function () {
  var RED = '#d0312d', skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var KARTE = 'https://www.google.com/maps/search/?api=1&query=Neuhofstrasse+22,+8500+Frauenfeld';
  var STADT = 'https://www.frauenfeld.ch/kultur-freizeit/freizeit/freizeitanlagen-sport/sportanlage-kleine-allmend.html/266';
  /* Schema Kleine Allmend: x, y, Breite, Höhe (Meter), v = Tore oben/unten, h = links/rechts. Gleich wie in FCF Staff und im Infoscreen. */
  var PLAETZE = [['1', 'Hauptplatz', 'Naturrasen, Grossfeld', [125, 15, 65, 100, 'v']], ['2', 'Platz 2', 'Naturrasen, Grossfeld', [230, 58, 65, 100, 'v']], ['3', 'Platz 3', 'Naturrasen, Grossfeld', [310, 103, 65, 100, 'v']],
    ['4', 'Platz 4', 'Naturrasen, Grossfeld (leicht verkürzt)', [310, 0, 65, 90, 'v']], ['5', 'Platz 5', 'Naturrasen, 9er-Feld', [232, 0, 60, 45, 'h']], ['6', 'Platz 6', 'Naturrasen, Grossfeld', [0, 15, 65, 100, 'v']], ['7', 'Kunstrasen', 'Kunstrasen, Grossfeld mit Beleuchtung', [108, 150, 100, 65, 'h']]];
  var ZAHLEN = [['7', 'Fussballplätze'], ['1', 'Kunstrasen'], ['390', 'Sitzplätze auf der Tribüne'], ['50', 'Sitzplätze im Beizli']];
  var INFO = [
    ['Adresse', 'Sportanlage Kleine Allmend<br>Neuhofstrasse 22, 8500 Frauenfeld', 'Karte öffnen', KARTE],
    ['Garderoben', 'Garderoben 1 bis 10 sind im Hauptgebäude, zwei weitere bei Bedarf in der Eishalle.'],
    ['Parkplätze und ganze Anlage', 'Lageplan der Parkplätze, Leichtathletik, Theorieraum und Kontakt der Anlage findest du bei der Stadt Frauenfeld.', 'Zur Stadt Frauenfeld', STADT]];
  if (!document.getElementById('fcf-san-css')) {
    var st = document.createElement('style'); st.id = 'fcf-san-css';
    st.textContent = '.fcf-sportanlage{font-family:Lato,Arial,sans-serif;color:#222;max-width:1100px;font-size:16px;line-height:1.5}.fcf-sportanlage *{box-sizing:border-box}.fcf-san-ein{font-size:18px;margin:0 0 18px;max-width:760px}' +
      '.fcf-san-h{margin:34px 0 14px;border-bottom:3px solid ' + RED + ';padding-bottom:6px;font-size:22px;font-weight:800;line-height:1.25}' +
      '.fcf-san-z{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.fcf-san-z div{background:#f6f6f6;border-radius:8px;padding:14px 16px;font-size:14px;color:#555;line-height:1.3}.fcf-san-z b{display:block;font-size:30px;line-height:1.1;color:' + RED + ';margin-bottom:4px}' +
      '.fcf-san-p{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:26px;align-items:center}.fcf-san-p svg{width:100%;height:auto;display:block}.fcf-san-l{list-style:none;margin:0;padding:0}.fcf-san-l li{display:grid;grid-template-columns:32px minmax(0,1fr);gap:12px;align-items:center;padding:7px 0;border-bottom:1px solid #e6e6e6;line-height:1.3}.fcf-san-l li:last-child{border-bottom:0}' +
      '.fcf-san-l i{font-style:normal;font-weight:bold;width:32px;height:32px;border-radius:6px;background:#2f7d46;color:#fff;display:flex;align-items:center;justify-content:center}.fcf-san-l .k i{background:#1f4e8c}.fcf-san-l small{display:block;color:#555;font-size:14px}' +
      '.fcf-san-i{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.fcf-san-i>div{background:#fff;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.1);padding:16px 18px;font-size:15px}.fcf-san-i b{display:block;font-size:17px;margin-bottom:4px}.fcf-san-i a{display:inline-block;margin-top:8px;color:' + RED + ';font-weight:bold}' +
      '@media (max-width:820px){.fcf-san-z{grid-template-columns:repeat(2,minmax(0,1fr))}.fcf-san-p,.fcf-san-i{grid-template-columns:minmax(0,1fr)}}';
    document.head.appendChild(st);
  }
  /* Ein Platz im Plan: Feld, Mittellinie, Mittelkreis, Strafräume und Nummer */
  function feld(p) {
    var g = p[3], x = g[0], y = g[1], b = g[2], h = g[3], v = g[4] === 'v', mx = x + b / 2, my = y + h / 2, s = 'fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.1"', t = 13, w = (v ? b : h) * .5;
    return '<g><rect x="' + x + '" y="' + y + '" width="' + b + '" height="' + h + '" rx="1.5" fill="' + (p[0] === '7' ? '#1f4e8c' : '#2f7d46') + '"/><rect x="' + (x + 2.5) + '" y="' + (y + 2.5) + '" width="' + (b - 5) + '" height="' + (h - 5) + '" ' + s + '/>' +
      '<path d="' + (v ? 'M' + (x + 2.5) + ' ' + my + 'h' + (b - 5) : 'M' + mx + ' ' + (y + 2.5) + 'v' + (h - 5)) + '" ' + s + '/>' +
      (v ? '<rect x="' + (mx - w / 2) + '" y="' + (y + 2.5) + '" width="' + w + '" height="' + t + '" ' + s + '/><rect x="' + (mx - w / 2) + '" y="' + (y + h - 2.5 - t) + '" width="' + w + '" height="' + t + '" ' + s + '/>'
        : '<rect x="' + (x + 2.5) + '" y="' + (my - w / 2) + '" width="' + t + '" height="' + w + '" ' + s + '/><rect x="' + (x + b - 2.5 - t) + '" y="' + (my - w / 2) + '" width="' + t + '" height="' + w + '" ' + s + '/>') +
      '<circle cx="' + mx + '" cy="' + my + '" r="11" fill="#fff"/><text x="' + mx + '" y="' + (my + 5.3) + '" text-anchor="middle" font-size="15" font-weight="bold" font-family="Lato,Arial,sans-serif" fill="#222">' + p[0] + '</text></g>';
  }
  function start(el) {
    if (el.getAttribute('data-fertig')) return; el.setAttribute('data-fertig', '1');
    el.innerHTML = '<p class="fcf-san-ein">Die Kleine Allmend ist das Zuhause des FC Frauenfeld. Hier trainieren und spielen unsere Teams, von den Kleinsten bis zu den Senioren.</p>' +
      '<div class="fcf-san-z">' + ZAHLEN.map(function (z) { return '<div><b>' + z[0] + '</b>' + z[1] + '</div>'; }).join('') + '</div>' +
      '<div class="fcf-san-h">Unsere Plätze</div><div class="fcf-san-p"><svg viewBox="-2 -2 379 219" role="img" aria-label="Schematischer Plan der sieben Plätze">' + PLAETZE.map(feld).join('') + '</svg>' +
      '<ul class="fcf-san-l">' + PLAETZE.map(function (p) { return '<li' + (p[0] === '7' ? ' class="k"' : '') + '><i>' + p[0] + '</i><span><b>' + p[1] + '</b><small>' + p[2] + '</small></span></li>'; }).join('') + '</ul></div>' +
      '<div class="fcf-san-h">Belegung Kunstrasen</div><div class="fcf-belegung" data-ansicht="kunstrasen"></div>' +
      '<div class="fcf-san-h">Gut zu wissen</div><div class="fcf-san-i">' + INFO.map(function (i) { return '<div><b>' + i[0] + '</b>' + i[1] + (i[3] ? '<br><a href="' + i[3] + '" target="_blank" rel="noopener">' + i[2] + '</a>' : '') + '</div>'; }).join('') + '</div>';
    var s = document.createElement('script'); s.src = BASIS + 'belegung-widget.js'; document.body.appendChild(s);
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-sportanlage'), start); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
