/* Darstellung der News und Matchberichte, gemeinsam für bericht/seite.js, news-widget.js, team-widget.js, startseite-widget.js und die Vorschau in FCF Staff (matchberichte.js).
   Daten: SQL-Funktionen matchberichte_web (Karten) und matchbericht_web (ganzer Bericht), news = true heisst ohne Spiel, siehe supabase/matchberichte.sql. Nur Text, nie HTML aus der Datenbank. */
(function () {
  if (window.FCFB) return;
  var SB = (window.FCF_DEMO ? window.FCF_DEMO.url : 'https://sudpqpimuisvokekmdoz.supabase.co'), KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN';
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/bericht\/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var F = '"FCF Bericht",Lato,Arial,sans-serif';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function tag(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('de-CH', {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'}).replace('.,', ','); }
  function rpc(name, body) { return fetch(SB + '/rest/v1/rpc/' + name, {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(body)}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function bild(d, name, klein) { return SB + '/storage/v1/object/public/matchberichte/' + encodeURIComponent(d.team) + '/' + d.id + '/' + name + (klein ? '-k' : '') + '.jpg'; }
  /* Seite «News» der Vereins-Webseite, dort zeigt seite.js die Liste und die einzelnen News. Bei einer neuen Adresse der Webseite hier und in bericht/index.html ändern. */
  var SEITE = 'https://www.holdsport.net/klub/fc-frauenfeld--2/sider/news';
  function link(d) { return SEITE + '?b=' + encodeURIComponent(d.id); }
  function liste(team) { return SEITE + (team ? '?t=' + encodeURIComponent(team) : ''); }
  /* Stift für die Redaktion: ein Link aus FCF Staff mit ?redaktion=1 merkt sich das Gerät, 0 schaltet wieder aus. Besucher sehen nichts. Das ist kein Schutz, ändern kann nur, wer in FCF Staff angemeldet und berechtigt ist. */
  var merk = 'fcf_redaktion', an = false; try { an = localStorage.getItem(merk) === '1'; } catch (e) {}
  function redaktion(neu) { if (neu !== undefined) { an = neu; try { if (neu) localStorage.setItem(merk, '1'); else localStorage.removeItem(merk); } catch (e) {} } return an; }
  (function () {
    var q = new URLSearchParams(location.search), r = q.get('redaktion'); if (r !== '1' && r !== '0') return; redaktion(r === '1');
    /* Aus der Adresse einer einzelnen News nehmen, damit sie beim Weitergeben sauber ist. Bei der Liste bleibt der Zusatz, so lässt sie sich vom App-Fenster in Safari öffnen. */
    if (q.get('b')) { q.delete('redaktion'); history.replaceState(history.state, '', location.pathname + '?' + q + location.hash); }
  })();
  function stift(d, klasse, text) { return !an ? '' : '<a class="' + klasse + '" rel="nofollow" title="In FCF Staff bearbeiten" aria-label="' + esc(d.titel) + ' bearbeiten" href="' + BASIS + '?v=berichte&amp;b=' + encodeURIComponent(d.id) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>' + (text || '') + '</a>'; }
  function stand(d) { return d.wir == null || d.sie == null ? '– : –' : d.wir + ' : ' + d.sie; }
  /* «FC Musterdorf 1» heisst in der Zeile neben «Frauenfeld» nur «Musterdorf» */
  function kurz(g) { return String(g || '').replace(/^(FC|SC|SV|FFC) (?=\S{4})/, '').replace(/ \d$/, ''); }
  function sponsor(d, text) {
    var l = d.sponsoren || []; if (!l.length) return '';
    return '<div class="fcf-mb-s"><span>' + text + '</span><div>' + l.map(function (s) {
      var u = /^https?:\/\//i.test(s.webseite || '') ? s.webseite : /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s.webseite || '') ? 'https://' + s.webseite : '';
      var src = !s.logo ? '' : /^https:\/\//i.test(s.logo) ? s.logo : SB + '/storage/v1/object/public/patronate/' + s.logo.split('/').map(encodeURIComponent).join('/');
      var i = src ? '<img src="' + esc(src) + '" alt="' + esc(s.firma) + '" referrerpolicy="no-referrer" onerror="this.outerHTML=\'<b>\'+this.alt.replace(/[&<]/g,\'\')+\'</b>\'">' : '<b>' + esc(s.firma) + '</b>';
      return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + i + '</a>' : i;
    }).join('') + '</div></div>';
  }
  /* Matchballsponsoren eines Heimspiels, aus den Verträgen «Matchball» am Spieltag wie auf der Startseite (supabase/sponsoren_matchball.sql). Klappt die Abfrage nicht, fehlt nur die Zeile. */
  function matchball(d) { return d.news || !d.heim || !d.team || !d.datum ? Promise.resolve([]) : rpc('sponsoren_matchball', {tag: d.datum, team: d.team}).catch(function () { return []; }); }
  /* Unter dem Resultat: links der Sponsor des Berichts, rechts der Matchballsponsor (d.matchball). Bei mehreren Logos und am Handy untereinander. */
  function sponsoren(d) {
    var b = d.sponsoren || [], m = d.matchball || [], bericht = sponsor(d, 'Matchbericht präsentiert von');
    if (!m.length) return bericht;
    var ball = sponsor({sponsoren: m}, '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m12 7 4.5 3.3-1.7 5.2H9.2l-1.7-5.2zM12 2v5M21.5 9.5l-5 .8M18 20l-3.2-4.5M6 20l3.2-4.5M2.5 9.5l5 .8"/></svg>' + (m.length > 1 ? 'Matchballsponsoren' : 'Matchballsponsor'));
    return b.length === 1 && m.length === 1 ? '<div class="fcf-mb-2">' + bericht + ball + '</div>' : bericht + ball;
  }
  /* Bildfokus aus der App: die Stelle, die beim Zuschneiden sichtbar bleibt. Ohne Angabe eher oben, dort sind meistens die Gesichter. */
  function fokus(d, n) { var f = (d.fokus || {})[n]; return ' style="object-position:' + (f ? +f[0] + '% ' + +f[1] + '%' : '50% 30%') + '"'; }
  function foto(d, klein) { return d.bild ? '<img src="' + esc(bild(d, d.bild, klein)) + '"' + fokus(d, d.bild) + ' alt="" loading="lazy">' : '<img class="ohne" src="' + BASIS + 'logo.png" alt="">'; }
  /* Karte mit Bild, Resultat und Kurztext. Der Sponsor steht ausserhalb des Links, er hat einen eigenen. In den News steht er meistens einmal unter allen Karten, siehe news. */
  function karte(d, marke, ohneSponsor, text) {
    return '<article class="fcf-mb-k"><a href="' + link(d) + '"><div class="fcf-mb-f">' + foto(d) + (d.news ? '' : '<b>' + stand(d) + '</b>') + '</div><div class="fcf-mb-t"><i>' + esc(marke) + '</i><strong>' + esc(d.titel) + '</strong><small>' + tag(d.datum) + (d.news ? '' : ', gegen ' + esc(d.gegner)) + '</small><p>' + esc(d.kurz) + '</p><u>' + (d.news ? 'Mehr lesen' : d.video ? 'Bericht und Video' : d.bilder > 1 ? 'Bericht und Bilder' : 'Zum Bericht') + ' ›</u></div></a>' + stift(d, 'fcf-mb-r') + (ohneSponsor ? '' : sponsor(d, text || 'Matchbericht präsentiert von')) + '</article>';
  }
  /* News: drei nebeneinander, am Handy zum Wischen. Mit id die neusten dieses Teams, ohne id die Startseite: zuerst die angepinnten, dann die neusten. Der Sponsor steht einmal darunter. Haben die Berichte verschiedene Sponsoren, steht jeder unten in der Karte seines Berichts. Ohne Bericht bleibt der Platz leer. */
  function news(el, id) {
    return rpc('matchberichte_web', {team: id || null, anzahl: 4}).then(function (l) {
      if (!l.length) return; css(); el.className = 'fcf-mb'; el.style.marginTop = '28px'; var drei = l.slice(0, 3), firmen = {}, gruppen = {};
      drei.forEach(function (d) { var l = d.sponsoren || []; l.forEach(function (s) { firmen[s.firma] = s; }); if (l.length) gruppen[l.map(function (s) { return s.firma; }).join('|')] = 1; }); var einzeln = Object.keys(gruppen).length > 1;
      el.innerHTML = '<div class="fcf-mb-o"><h2>News</h2>' + (l.length > 3 ? '<a href="' + liste(id) + '">Alle News ›</a>' : '') + '</div><div class="fcf-mb-w' + (drei.length < 2 ? ' eins' : '') + '">' + drei.map(function (d) { return karte(d, d.teamName, !einzeln, 'Präsentiert von'); }).join('') + '</div>' +
        (einzeln ? '' : sponsor({sponsoren: Object.keys(firmen).map(function (f) { return firmen[f]; })}, 'Matchberichte präsentiert von')); el.hidden = false;
    });
  }
  /* Video: Vorschaubild ist das Hauptbild, YouTube lädt erst beim Antippen. Vorher gehen keine Daten an YouTube. */
  function video(d) {
    if (!/^[\w-]{11}$/.test(d.video || '')) return '';
    return '<button type="button" class="fcf-mb-y" data-video="' + d.video + '" aria-label="Video abspielen">' + (d.bild ? '<img src="' + esc(bild(d, d.bild)) + '"' + fokus(d, d.bild) + ' alt="">' : '') + '<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>' + (d.news ? 'Video' : 'Highlights') + ' ansehen</span></button><p class="klein">Das Video kommt von YouTube und lädt erst beim Antippen.</p>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-video]'); if (!b) return;
    var f = document.createElement('iframe'); f.className = 'fcf-mb-y'; f.title = 'Video'; f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.src = 'https://www.youtube-nocookie.com/embed/' + b.dataset.video + '?autoplay=1&playsinline=1&rel=0'; b.replaceWith(f);
  });
  /* Ganzer Bericht. Auch in der Vorschau liegen die Bilder schon im Speicher. */
  function seite(d) {
    var rest = (d.alle || []).slice(1);
    return '<div class="fcf-mb-b">' + (d.news ? '<header class="news"><small>News · ' + esc(d.teamName) + '</small><em>' + tag(d.datum) + '</em></header>' : '<header><small>' + esc((d.art === 'test' ? 'Testspiel' : d.art === 'cup' ? 'Cup' : 'Matchbericht') + ' · ' + d.teamName) + '</small><div><span>Frauenfeld</span><b>' + stand(d) + '</b><span>' + esc(kurz(d.gegner)) + '</span></div><em>' + tag(d.datum) + ', ' + (d.heim ? 'Heimspiel' : 'auswärts') + '</em></header>') +
      (d.bild ? '<button type="button" class="fcf-mb-g" data-bild="0"><img src="' + esc(bild(d, d.bild)) + '"' + fokus(d, d.bild) + ' alt="Bild 1"></button>' : '') + sponsoren(d) +
      '<div class="fcf-mb-x"><h1>' + esc(d.titel) + '</h1><p class="vor">' + esc(d.kurz) + '</p>' + video(d) + String(d.text || '').split(/\n\s*\n/).filter(function (x) { return x.trim(); }).map(function (x) { return '<p>' + esc(x.trim()).replace(/\n/g, '<br>') + '</p>'; }).join('') +
      (rest.length ? '<h2>Bilder</h2><div class="fcf-mb-v">' + rest.map(function (b, i) { return '<button type="button" data-bild="' + (i + 1) + '"><img src="' + esc(bild(d, b, true)) + '"' + fokus(d, b) + ' alt="Bild ' + (i + 2) + '" loading="lazy"></button>'; }).join('') + '</div>' : '') +
      (d.fotograf && (d.alle || []).length ? '<p class="klein">Fotos: ' + esc(d.fotograf) + '</p>' : '') + '</div></div>';
  }
  function css() {
    if (document.getElementById('fcf-mb-css')) return; var st = document.createElement('style'); st.id = 'fcf-mb-css';
    st.textContent = [600, 700, 800].map(function (w) { return '@font-face{font-family:"FCF Bericht";font-weight:' + w + ';font-display:swap;src:url(' + BASIS + 'fonts/montserrat-latin-' + w + '-normal.woff2) format("woff2")}'; }).join('') +
      '.fcf-mb,.fcf-mb-b{container-type:inline-size;font:16px/1.5 Lato,Roboto,Arial,sans-serif;color:#1c1f23}.fcf-mb *,.fcf-mb-b *{box-sizing:border-box}.fcf-mb img,.fcf-mb-b img{display:block;margin:0}.fcf-mb h2{font:800 24px/1.2 ' + F + ';color:#1c1f23;margin:0 0 14px}' +
      '.fcf-mb-k{position:relative;border:1px solid #dfe2e6;border-radius:16px;overflow:hidden;background:#fff;display:flex;flex-direction:column;min-width:0}.fcf-mb-k>a{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);color:inherit;text-decoration:none;flex:1}.fcf-mb-k>a:focus-visible,.fcf-mb-z:focus-visible{outline:3px solid #1c1f23;outline-offset:-3px}' +
      '.fcf-mb a.fcf-mb-r{position:absolute;right:12px;top:12px;width:42px;height:42px;border-radius:50%;background:#fff;color:#4a5058;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 5px rgba(0,0,0,.28)}.fcf-mb a.fcf-mb-r:hover{color:#b00d10}.fcf-mb a.fcf-mb-r:focus-visible{outline:3px solid #1c1f23;outline-offset:2px}.fcf-mb-r svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
      '.fcf-mb-f{position:relative;background:#f1f2f4;min-height:200px}.fcf-mb-f img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.fcf-mb-f img.ohne{object-fit:contain;padding:36px}.fcf-mb-f b{position:absolute;left:16px;bottom:16px;background:#c50c0d;color:#fff;border-radius:9px;padding:7px 15px;font:800 24px/1.2 ' + F + ';font-variant-numeric:tabular-nums}' +
      '.fcf-mb-b header.news{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 14px;padding-top:18px;padding-bottom:18px}' +
      '.fcf-mb-t{padding:24px 26px;align-self:center;min-width:0}.fcf-mb-t i{display:inline-block;font:700 12px/1.4 ' + F + ';background:#fdeaea;color:#b00d10;border-radius:20px;padding:4px 12px}.fcf-mb-t strong{display:block;font:800 24px/1.25 ' + F + ';margin:10px 0 6px;color:#1c1f23;overflow-wrap:anywhere;text-wrap:balance}.fcf-mb-t small{display:block;font-size:14px;color:#4a5058}.fcf-mb-t p{margin:10px 0 12px;color:#1c1f23;overflow-wrap:anywhere}.fcf-mb-t u{font:700 15px ' + F + ';color:#b00d10;text-decoration:none}.fcf-mb-k>a:hover u{text-decoration:underline}' +
      '.fcf-mb-s{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 18px;border-top:1px solid #e8eaed;padding:10px 24px;min-height:64px;font-size:14px;color:#4a5058;background:#fff}.fcf-mb-s>div{display:flex;align-items:center;gap:18px;margin-left:auto}.fcf-mb-s a{color:inherit;text-decoration:none}.fcf-mb-s img{height:42px;width:auto;max-width:150px;object-fit:contain}.fcf-mb-s b{color:#1c1f23;font-size:16px}' +
      '.fcf-mb-o{display:flex;align-items:baseline;justify-content:space-between;gap:14px;margin-bottom:14px}.fcf-mb .fcf-mb-o h2{margin:0}.fcf-mb-o a{font:700 15px ' + F + ';color:#b00d10;text-decoration:none;white-space:nowrap;padding:6px 0}.fcf-mb-o a:hover{text-decoration:underline}.fcf-mb-o a:focus-visible{outline:3px solid #1c1f23;outline-offset:2px}' +
      '.fcf-mb-w{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.fcf-mb-w .fcf-mb-k>a{display:flex;flex-direction:column}.fcf-mb-w .fcf-mb-f{min-height:0;aspect-ratio:16/10}.fcf-mb-w .fcf-mb-f b{left:12px;bottom:12px;font-size:21px;padding:6px 13px}.fcf-mb-w .fcf-mb-t{padding:16px 18px;align-self:stretch;flex:1;display:flex;flex-direction:column;align-items:flex-start}.fcf-mb-w .fcf-mb-t strong{font-size:19px}.fcf-mb-w .fcf-mb-t p{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.fcf-mb-w .fcf-mb-t u{margin-top:auto}.fcf-mb-w .fcf-mb-k .fcf-mb-s{padding:8px 18px;min-height:58px}.fcf-mb-w .fcf-mb-k .fcf-mb-s img{height:38px;max-width:110px}.fcf-mb-w+.fcf-mb-s{border:1px solid #dfe2e6;border-radius:12px;margin-top:14px;padding:8px 20px}' +
      '.fcf-mb-b{background:#fff;border-radius:16px;overflow:hidden}.fcf-mb-b header{background:linear-gradient(90deg,rgba(196,10,14,.72),rgba(196,10,14,.25)),#d30d0e url(' + BASIS + 'heimspiele/hintergrund.jpg) 50% 42%/cover;color:#fff;padding:22px 26px;font-family:' + F + '}.fcf-mb-b header small{font-size:13px;font-weight:700;letter-spacing:.5px;text-transform:uppercase}.fcf-mb-b header div{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:14px;margin:12px 0 10px;font-size:21px;font-weight:700;line-height:1.2}.fcf-mb-b header span{overflow-wrap:anywhere}.fcf-mb-b header span:last-child{text-align:right}.fcf-mb-b header b{background:#fff;color:#c50c0d;border-radius:9px;padding:6px 16px;font-size:28px;font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}.fcf-mb-b header em{font-style:normal;font-size:14px;font-weight:600}' +
      '.fcf-mb-b button{display:block;border:0;padding:0;margin:0;background:#f1f2f4;cursor:zoom-in;width:100%;overflow:hidden}.fcf-mb-b button:focus-visible{outline:3px solid #1c1f23;outline-offset:-3px}.fcf-mb-g img{width:100%;max-height:560px;object-fit:cover}.fcf-mb-b .fcf-mb-s{border-top:0;border-bottom:1px solid #e8eaed}.fcf-mb-b .fcf-mb-s>div{flex-wrap:wrap;justify-content:flex-end}.fcf-mb-b .fcf-mb-s>span{display:flex;align-items:center;gap:7px}.fcf-mb-s>span svg{width:20px;height:20px;flex:none;fill:none;stroke:#b00d10;stroke-width:2}.fcf-mb-2{display:grid;grid-template-columns:1fr 1fr}.fcf-mb-2>:last-child{border-left:1px solid #e8eaed}' +
      '@container (max-width:760px){.fcf-mb-2{grid-template-columns:minmax(0,1fr)}.fcf-mb-2>:last-child{border-left:0}}' +
      '.fcf-mb-x{padding:24px 26px 28px;font-size:17px;line-height:1.6}.fcf-mb-x h1{font:800 32px/1.2 ' + F + ';letter-spacing:-.3px;margin:0 0 12px;color:#1c1f23;overflow-wrap:anywhere;text-wrap:balance}.fcf-mb-x h2{font:800 22px ' + F + ';margin:26px 0 12px;color:#1c1f23}.fcf-mb-x p{margin:0 0 14px;overflow-wrap:anywhere}.fcf-mb-x .vor{font-weight:700}.fcf-mb-x .klein{font-size:14px;color:#4a5058;margin:12px 0 0}.fcf-mb-v{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.fcf-mb-v button{border-radius:10px;aspect-ratio:4/3}.fcf-mb-v img{width:100%;height:100%;object-fit:cover}' +
      '.fcf-mb-b .fcf-mb-y{position:relative;display:block;width:100%;aspect-ratio:16/9;border:0;border-radius:12px;overflow:hidden;background:#1c1f23;cursor:pointer;margin:4px 0 0}.fcf-mb-y+.klein{margin:6px 0 18px}.fcf-mb-y img{width:100%;height:100%;object-fit:cover;opacity:.72}.fcf-mb-y span{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:8px;background:#c50c0d;color:#fff;border-radius:30px;padding:12px 22px 12px 16px;font:700 17px ' + F + ';white-space:nowrap}.fcf-mb-y svg{width:24px;height:24px;fill:currentColor}' +
      '@container (max-width:720px){.fcf-mb-w{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:6px}.fcf-mb-w>*{flex:0 0 min(84%,340px);scroll-snap-align:start}.fcf-mb-w.eins>*{flex-basis:100%}.fcf-mb-w+.fcf-mb-s{padding:8px 16px;font-size:13px;gap:8px 12px}.fcf-mb-w+.fcf-mb-s img{height:36px;max-width:120px}}' +
      '@container (max-width:640px){.fcf-mb-k>a{display:flex;flex-direction:column}.fcf-mb-f{min-height:0;aspect-ratio:16/10}.fcf-mb-t{padding:16px 18px;align-self:stretch}.fcf-mb-t strong{font-size:21px}.fcf-mb-s{padding:8px 18px}.fcf-mb-b header{padding:18px}.fcf-mb-b header div{font-size:16px;gap:10px}.fcf-mb-b header b{font-size:23px;padding:5px 12px}.fcf-mb-x{padding:18px 18px 22px;font-size:16px}.fcf-mb-x h1{font-size:25px}.fcf-mb-v{grid-template-columns:repeat(3,minmax(0,1fr))}}' +
      '@container (max-width:400px){.fcf-mb-b header div{font-size:14px;gap:8px}.fcf-mb-b .fcf-mb-s{font-size:13px;gap:8px 12px}.fcf-mb-b .fcf-mb-s img{height:34px;max-width:120px}}';
    document.head.appendChild(st);
  }
  window.FCFB = {esc: esc, rpc: rpc, bild: bild, link: link, liste: liste, tag: tag, css: css, karte: karte, seite: seite, matchball: matchball, news: news, stift: stift, redaktion: redaktion, BASIS: BASIS};
})();
