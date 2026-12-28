/* FCF Sponsoring-Formular für die Vereins-Webseite (Holdsport). Anfragen landen in FCF Staff unter «Neuanmeldungen» (Typ Sponsoring).
   Einbinden als eigener Block:
   <div class="fcf-sponsoring"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/sponsoring-formular.js"></script>
   Als Fenster (z. B. aus dem Patronate-Widget): FCFSponsoring.oeffnen({patronatId: 'pt…', paket: 'spieler'}).
   Pakete, Preise und freie Spieler-Patronate kommen aus FCF Staff (Edge Function «anmeldung», Aktion sponsoring_info). Das Logo ist Pflicht, ausser beim Kinder-Patronat (Option «kind»): Dort gehen auch Private ohne Firma und Logo.
   Vorauswahl per Link: …/sider/sponsoring?paket=<Options-ID> (aus dem Prospekt sponsoring.html, Knopf «Jetzt buchen»). */
(function () {
  if (window.FCFSponsoring) { window.FCFSponsoring.init(); return; }
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', RED = '#dc2626', PROSPEKT = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/sponsoring.html';
  var MAXB64 = 3900000, MAXPX = 1600;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function api(body) {
    return fetch(SB + '/functions/v1/anmeldung', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(body)})
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || 'Verbindung fehlgeschlagen. Bitte nochmals versuchen.'); e.feld = j.feld; throw e; } return j; }); });
  }
  var infoP = null;
  function info() { if (!infoP) infoP = api({aktion: 'sponsoring_info'}).catch(function (e) { infoP = null; throw e; }); return infoP; }

  if (!document.getElementById('fcf-sp-css')) {
    var st = document.createElement('style'); st.id = 'fcf-sp-css';
    st.textContent = '.fcf-sp{font-family:Lato,Arial,sans-serif;color:#111;max-width:760px}' +
      '.fcf-sp *{box-sizing:border-box}.fcf-sp h3{font-size:17px;margin:22px 0 10px;color:' + RED + '}.fcf-sp h3:first-child{margin-top:0}' +
      '.fcf-sp-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.fcf-sp-voll{grid-column:1/-1}' +
      '@media(max-width:600px){.fcf-sp-grid{grid-template-columns:1fr}}' +
      '.fcf-sp label.fcf-sp-f{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:700}' +
      '.fcf-sp input[type=text],.fcf-sp input[type=email],.fcf-sp input[type=tel],.fcf-sp select,.fcf-sp textarea{font:inherit;font-weight:400;font-size:15px;padding:9px 11px;border:1px solid #d1d5db;border-radius:8px;background:#fff;width:100%}' +
      '.fcf-sp input:focus,.fcf-sp select:focus,.fcf-sp textarea:focus{outline:2px solid ' + RED + ';outline-offset:0;border-color:transparent}' +
      '.fcf-sp .req{color:' + RED + '}.fcf-sp small{font-weight:400;color:#6b7280;font-size:12px}' +
      '.fcf-sp-gruppe{margin:10px 0 4px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#6b7280}' +
      '.fcf-sp-paket{display:flex;gap:10px;align-items:flex-start;padding:9px 12px;border:1px solid #e5e7eb;border-radius:8px;margin:5px 0;cursor:pointer;font-size:14px;font-weight:400}' +
      '.fcf-sp-paket:hover{border-color:' + RED + '}.fcf-sp-paket input{margin-top:3px;accent-color:' + RED + '}.fcf-sp-paket b{display:block}.fcf-sp-paket span.p{color:#6b7280;font-size:13px}' +
      '.fcf-sp-paket.an{border-color:' + RED + ';background:#fef2f2}' +
      '.fcf-sp-logo{display:flex;gap:14px;align-items:center;border:2px dashed #d1d5db;border-radius:10px;padding:14px;cursor:pointer;font-weight:400}' +
      '.fcf-sp-logo:hover{border-color:' + RED + '}.fcf-sp-logo input{display:none}' +
      '.fcf-sp-vor{width:120px;height:70px;flex:none;display:flex;align-items:center;justify-content:center;background:repeating-conic-gradient(#f3f4f6 0 25%,#fff 0 50%) 0 0/16px 16px;border-radius:6px;font-size:26px}' +
      '.fcf-sp-vor img{max-width:100%;max-height:100%;object-fit:contain}' +
      '.fcf-sp-ok{display:flex;gap:10px;align-items:flex-start;font-size:13px;font-weight:400;margin-top:6px}.fcf-sp-ok input{margin-top:2px;accent-color:' + RED + '}' +
      '.fcf-sp-btn{background:' + RED + ';color:#fff;border:0;border-radius:999px;padding:12px 26px;font:inherit;font-weight:700;font-size:16px;cursor:pointer;margin-top:16px}.fcf-sp-btn:disabled{opacity:.6;cursor:wait}' +
      '.fcf-sp-fehler{color:' + RED + ';font-weight:700;margin-top:12px;min-height:1em}.fcf-sp .falsch{border-color:' + RED + ' !important;box-shadow:0 0 0 1px ' + RED + '}' +
      '.fcf-sp-seg{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 14px}.fcf-sp-seg label{border:1px solid #d1d5db;border-radius:8px;padding:8px 14px;cursor:pointer;font-size:14px;font-weight:400}.fcf-sp-seg input{position:absolute;opacity:0;width:0}.fcf-sp-seg label.an{background:' + RED + ';border-color:' + RED + ';color:#fff;font-weight:700}.fcf-sp-seg label:focus-within{outline:2px solid ' + RED + ';outline-offset:2px}' +
      '.fcf-sp-kind{background:#fef7f7;border:1px solid #f3c9cc;border-radius:10px;padding:14px 16px 6px;margin-top:12px}.fcf-sp-kind>b{font-size:14px}' +
      '.fcf-sp-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}' +
      '.fcf-sp-danke{background:#f0fdf4;border:1px solid #86efac;border-radius:12px;padding:20px}' +
      '.fcf-sp-modal{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99999;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:30px 12px}' +
      '.fcf-sp-fenster{font-family:Lato,Arial,sans-serif;color:#111;background:#fff;border-radius:14px;padding:22px 22px 26px;width:100%;max-width:780px;position:relative;box-shadow:0 20px 50px rgba(0,0,0,.3)}' +
      '.fcf-sp-zu{position:absolute;right:12px;top:8px;border:0;background:none;font-size:30px;line-height:1;cursor:pointer;color:#6b7280}' +
      '.fcf-sp-titel{font-size:22px;font-weight:900;margin:0 30px 6px 0}';
    document.head.appendChild(st);
  }

  // Logo vorbereiten: PNG/JPG/WebP bis 1600 px bleiben, SVG und grosse Bilder werden als PNG (transparent) neu gezeichnet
  function logoLesen(file) {
    return new Promise(function (ok, nein) {
      if (!file) return nein(new Error('Keine Datei'));
      var svg = /svg/i.test(file.type) || /\.svg$/i.test(file.name);
      if (!svg && !/^image\/(png|jpeg|webp)$/.test(file.type)) return nein(new Error('Bitte ein Logo als PNG, JPG oder SVG wählen'));
      if (file.size > 15e6) return nein(new Error('Datei ist zu gross (max. 15 MB)'));
      var fr = new FileReader();
      fr.onerror = function () { nein(new Error('Datei nicht lesbar')); };
      fr.onload = function () {
        var url = fr.result, img = new Image();
        img.onerror = function () { nein(new Error('Logo konnte nicht gelesen werden')); };
        img.onload = function () {
          var w = img.naturalWidth, h = img.naturalHeight;
          if (svg && (!w || !h)) { w = 1200; h = 600; }
          if (!svg && w <= MAXPX && h <= MAXPX && url.length <= MAXB64) return ok(url);
          var f = Math.min(1, MAXPX / Math.max(w, h)); if (svg) f = Math.max(f, Math.min(4, 1000 / Math.max(w, h)));
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * f)); c.height = Math.max(1, Math.round(h * f));
          var g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
          var out = c.toDataURL('image/png');
          if (out.length > MAXB64) { var c2 = document.createElement('canvas'); c2.width = c.width; c2.height = c.height; var g2 = c2.getContext('2d'); g2.fillStyle = '#fff'; g2.fillRect(0, 0, c2.width, c2.height); g2.drawImage(c, 0, 0); out = c2.toDataURL('image/jpeg', 0.9); }
          if (out.length > MAXB64) return nein(new Error('Logo ist zu gross'));
          ok(out);
        };
        img.src = url;
      };
      fr.readAsDataURL(file);
    });
  }

  // Kinder-Patronat: Privat oder Firma, Betrag, öffentlicher Dank nur auf Wunsch
  function kindHTML() {
    var seg = function (n, l, an) { return '<div class="fcf-sp-seg">' + l.map(function (x) { return '<label data-wert="' + x[0] + '"><input type="radio" name="' + n + '" value="' + x[0] + '"' + (x[0] === an ? ' checked' : '') + '>' + x[1] + '</label>'; }).join('') + '</div>'; };
    var wahl = function (w, t, s, an) { return '<label class="fcf-sp-paket" data-dank="' + w + '"><input type="radio" name="dank" value="' + w + '"' + (an ? ' checked' : '') + '><span><b>' + t + '</b><span class="p">' + s + '</span></span></label>'; };
    return '<div class="fcf-sp-kind" data-zeige="kind" style="display:none"><div data-zeige="art"><b>Ich übernehme das Kinder-Patronat als</b>' + seg('kArt', [['privat', 'Privatperson'], ['firma', 'Firma']], 'privat') + '</div>' +
      '<b>Für wie viele Kinder?</b>' + seg('kAnz', [['1', '1 Kind'], ['2', '2 Kinder'], ['3', '3 Kinder'], ['frei', 'anderer Betrag']], '1') +
      '<label class="fcf-sp-f" data-zeige="kBetrag" style="display:none;margin-bottom:14px">Betrag in CHF (ab 50)<input type="text" inputmode="numeric" name="kBetrag" data-feld="kinderBetrag"></label>' +
      '<p style="margin:0 0 14px;font-size:14px">Ihr Beitrag: <b data-summe>CHF 450</b></p>' +
      '<b>Dürfen wir Ihnen auf der Webseite danken?</b><div data-feld="dank">' + wahl('anonym', 'Nein, ich möchte anonym bleiben', 'Ihr Name erscheint nirgends.', true) + wahl('name', 'Ja, mit Namen', 'Zum Beispiel «Familie Muster»', false) + wahl('logo', 'Ja, mit unserem Logo', 'Nur für Firmen', false) + '</div>' +
      '<p style="margin:8px 0;font-size:13px;color:#6b7280">Sie können diese Wahl jederzeit ändern: sponsoring@fcf.ch</p></div>';
  }
  function formHTML(I, vor) {
    var gruppen = [], g = {};
    I.pakete.forEach(function (p) { if (!g[p.gruppe]) { g[p.gruppe] = []; gruppen.push(p.gruppe); } g[p.gruppe].push(p); });
    var feld = function (n, l, req, typ, extra) { return '<label class="fcf-sp-f' + (extra || '') + '"><span>' + esc(l) + (req ? ' <span class="req">*</span>' : '') + '</span><input type="' + (typ || 'text') + '" name="' + n + '" data-feld="' + n + '"' + (n === 'email' ? ' autocomplete="email"' : '') + '></label>'; };
    var teams = {}, tl = [];
    I.karten.forEach(function (k) { if (!teams[k.teamId]) { teams[k.teamId] = []; tl.push(k.teamId); } teams[k.teamId].push(k); });
    return '<form class="fcf-sp" novalidate>' +
      '<h3>Sponsoring-Paket</h3><p style="margin:0 0 6px;font-size:14px;color:#6b7280">Mehrere Pakete möglich. Wir melden uns persönlich und besprechen die Details.</p>' +
      '<div data-feld="pakete">' + gruppen.map(function (gr) {
        var pid = g[gr][0].paketId;
        return '<div class="fcf-sp-gruppe">' + esc(gr) + (pid ? ' <a href="' + PROSPEKT + '#' + encodeURIComponent(pid) + '" target="_blank" rel="noopener" style="color:' + RED + ';text-transform:none;letter-spacing:0;font-size:13px;margin-left:6px">Details ansehen ›</a>' : '') + '</div>' + g[gr].map(function (p) {
          return '<label class="fcf-sp-paket"><input type="checkbox" name="paket" value="' + esc(p.id) + '"' + (vor.paket === p.id ? ' checked' : '') + '><span><b>' + esc(p.label) + '</b>' + (p.preis ? '<span class="p">' + esc(p.preis) + '</span>' : '') +
            (p.aufteilung || p.hinweis ? '<span class="p" style="display:block;font-size:12px">' + esc([p.aufteilung, p.hinweis].filter(Boolean).join(' · ')) + '</span>' : '') + '</span></label>';
        }).join('');
      }).join('') + '</div>' +
      '<div class="fcf-sp-grid" style="margin-top:12px">' +
      '<label class="fcf-sp-f fcf-sp-voll" data-zeige="spieler" style="display:none">Spielerin oder Spieler<select name="patronatId" data-feld="patronatId"><option value="">Der Verein soll jemanden vorschlagen</option>' +
        tl.map(function (t) { return '<optgroup label="' + esc(teams[t][0].team) + '">' + teams[t].map(function (k) { return '<option value="' + esc(k.id) + '"' + (vor.patronatId === k.id ? ' selected' : '') + '>' + esc(k.name + (k.nummer ? ' #' + k.nummer : '') + (k.position ? ' (' + k.position + ')' : '')) + '</option>'; }).join('') + '</optgroup>'; }).join('') +
        '</select><small>Hier stehen nur Spielerinnen und Spieler, die noch kein Patronat haben.</small></label>' +
      '<label class="fcf-sp-f fcf-sp-voll" data-zeige="team" style="display:none">Team<select name="teamId"><option value="">Noch offen</option>' +
        I.teams.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>'; }).join('') + '</select></label>' +
      '</div>' + (I.pakete.some(function (p) { return p.id === 'kind'; }) ? kindHTML() : '') +
      '<h3 data-titel="firma">Firma und Kontaktperson</h3><div class="fcf-sp-grid">' +
      feld('firma', 'Firma bzw. Name', true, 'text', ' fcf-sp-voll') + feld('vorname', 'Vorname', true) + feld('nachname', 'Nachname', true) +
      feld('email', 'E-Mail', true, 'email') + feld('telefon', 'Telefon', true, 'tel') + feld('adresse', 'Adresse', true, 'text', ' fcf-sp-voll') +
      feld('plz', 'PLZ', true) + feld('ort', 'Ort', true) + feld('webseite', 'Webseite (wird mit dem Logo verlinkt)', false, 'text', ' fcf-sp-voll') +
      '</div>' +
      '<div data-zeige="logo" style="margin-top:20px"><h3>Logo <span class="req">*</span></h3>' +
      '<label class="fcf-sp-logo" data-feld="f_logo"><input type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"><span class="fcf-sp-vor">🖼️</span><span><b>Logo hochladen</b><br><small>PNG oder SVG mit transparentem Hintergrund ist ideal, JPG geht auch. Es erscheint so auf der Webseite.</small></span></label></div>' +
      '<div class="fcf-sp-grid" style="margin-top:12px">' +
      '<label class="fcf-sp-f fcf-sp-voll" data-zeige="logoText"><span data-titel="logoText">Name unter dem Logo (falls anders als Firma)</span><input type="text" name="logoText"></label>' +
      '<label class="fcf-sp-f fcf-sp-voll">Bemerkung<textarea name="bemerkung" rows="3"></textarea></label></div>' +
      '<div class="fcf-sp-hp" aria-hidden="true"><input type="text" name="hp" tabindex="-1" autocomplete="off"></div>' +
      '<label class="fcf-sp-ok" data-feld="zustimmung"><input type="checkbox" name="zustimmung"><span>' + esc(I.datenschutz) + ' <span class="req">*</span></span></label>' +
      '<button class="fcf-sp-btn" type="submit">Anfrage senden</button><div class="fcf-sp-fehler" role="alert"></div></form>';
  }

  function aufbauen(box, vor, quelle) {
    vor = vor || {};
    box.innerHTML = '<p style="color:#6b7280">Formular wird geladen …</p>';
    info().then(function (I) {
      var sp = I.pakete.filter(function (p) { return p.spieler; }).map(function (p) { return p.id; });
      if (vor.patronatId && !vor.paket) vor.paket = sp[0] || 'spieler';
      var mitSpieler = function (an) { return an.some(function (x) { return sp.indexOf(x) >= 0; }); };
      box.innerHTML = formHTML(I, vor);
      var f = box.querySelector('form'), t0 = Date.now(), logo = '', fehlerEl = f.querySelector('.fcf-sp-fehler');
      var wert = function (n) { var x = f.querySelector('input[name=' + n + ']:checked'); return x ? x.value : ''; }, zeig = function (n, an) { var x = f.querySelector('[data-zeige=' + n + ']'); if (x) x.style.display = an ? '' : 'none'; };
      // Stand des Kinder-Patronats: null, wenn nicht gewählt
      function kinder() {
        var an = [].slice.call(f.querySelectorAll('input[name=paket]:checked')).map(function (x) { return x.value; });
        if (an.indexOf('kind') < 0) return null;
        var nur = an.length === 1, privat = nur && wert('kArt') !== 'firma', anz = wert('kAnz');
        return {nur: nur, art: privat ? 'privat' : 'firma', betrag: anz === 'frei' ? +f.elements.kBetrag.value.replace(/chf|['’\s]|\.(-|–|—|00)?$/gi, '') : 450 * anz, dank: privat && wert('dank') === 'logo' ? 'anonym' : wert('dank') || 'anonym'};
      }
      function sicht() {
        var an = [].slice.call(f.querySelectorAll('input[name=paket]:checked')).map(function (x) { return x.value; });
        [].forEach.call(f.querySelectorAll('.fcf-sp-paket'), function (l) { l.classList.toggle('an', l.querySelector('input').checked); });
        var team = I.pakete.some(function (p) { return p.team && an.indexOf(p.id) >= 0; });
        f.querySelector('[data-zeige=spieler]').style.display = mitSpieler(an) ? '' : 'none';
        f.querySelector('[data-zeige=team]').style.display = team ? '' : 'none';
        var k = kinder(), privat = !!k && k.art === 'privat', logoNoetig = !k || !k.nur || k.dank === 'logo';
        if (privat && wert('dank') === 'logo') f.querySelector('input[name=dank][value=anonym]').checked = true;
        zeig('kind', !!k); zeig('art', !!k && k.nur); zeig('kBetrag', !!k && wert('kAnz') === 'frei'); zeig('logo', logoNoetig); zeig('logoText', logoNoetig || k.dank === 'name');
        [].forEach.call(f.querySelectorAll('.fcf-sp-seg label'), function (l) { l.classList.toggle('an', l.querySelector('input').checked); });
        var dl = f.querySelector('[data-dank=logo]'); if (dl) dl.style.display = privat ? 'none' : '';
        ['firma', 'webseite'].forEach(function (n) { f.elements[n].closest('label').style.display = privat ? 'none' : ''; });
        f.querySelector('[data-titel=firma]').textContent = privat ? 'Ihre Angaben' : 'Firma und Kontaktperson';
        f.querySelector('[data-titel=logoText]').textContent = k && k.nur && k.dank === 'name' ? 'So soll der Name auf der Webseite stehen' : 'Name unter dem Logo (falls anders als Firma)';
        if (k) f.querySelector('[data-summe]').textContent = k.betrag >= 50 ? 'CHF ' + String(k.betrag).replace(/\B(?=(\d{3})+$)/g, "'") : 'noch offen';
      }
      function fehler(msg, feld) {
        fehlerEl.textContent = msg || '';
        [].forEach.call(f.querySelectorAll('.falsch'), function (x) { x.classList.remove('falsch'); });
        var el = feld && f.querySelector('[data-feld="' + feld + '"]');
        if (el) { el.classList.add('falsch'); el.scrollIntoView({behavior: 'smooth', block: 'center'}); if (el.focus && el.tagName !== 'DIV' && el.tagName !== 'LABEL') el.focus(); }
      }
      sicht();
      if (vor.paket && vor.scroll) { var gew = f.querySelector('input[name=paket]:checked'); if (gew) setTimeout(function () { gew.closest('label').scrollIntoView({behavior: 'smooth', block: 'center'}); }, 300); }
      f.addEventListener('change', function (e) {
        if (/^(paket|kArt|kAnz|dank|kBetrag)$/.test(e.target.name)) sicht();
        if (e.target.name === 'logo') {
          var vorEl = f.querySelector('.fcf-sp-vor'); logo = ''; vorEl.textContent = '⏳';
          logoLesen(e.target.files[0]).then(function (u) { logo = u; vorEl.innerHTML = '<img src="' + esc(u) + '" alt="Logo">'; fehler(''); })
            .catch(function (er) { vorEl.textContent = '⚠️'; e.target.value = ''; fehler(er.message, 'f_logo'); });
        }
      });
      f.addEventListener('input', function (e) { if (e.target.name === 'kBetrag') sicht(); });
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = function (n) { var x = f.elements[n]; return x ? String(x.value || '').trim() : ''; };
        var pakete = [].slice.call(f.querySelectorAll('input[name=paket]:checked')).map(function (x) { return x.value; });
        var d = {firma: v('firma'), vorname: v('vorname'), nachname: v('nachname'), email: v('email'), telefon: v('telefon'), adresse: v('adresse'), plz: v('plz'), ort: v('ort'),
          webseite: v('webseite'), logoText: v('logoText'), bemerkung: v('bemerkung'), pakete: pakete, patronatId: mitSpieler(pakete) ? v('patronatId') : '', teamId: v('teamId'), zustimmung: f.elements.zustimmung.checked};
        if (!pakete.length) return fehler('Bitte mindestens ein Sponsoring-Paket wählen', 'pakete');
        var k = kinder(), ohneLogo = !!k && k.nur && k.dank !== 'logo';
        if (k) {
          if (!(k.betrag >= 50 && k.betrag <= 20000 && k.betrag % 1 === 0)) return fehler('Bitte einen Betrag ab CHF 50 in ganzen Franken angeben', 'kinderBetrag');
          d.kinder = {art: k.art, betrag: k.betrag, dank: k.dank};
          if (k.art === 'privat') { d.firma = (d.vorname + ' ' + d.nachname).trim(); d.webseite = ''; }
          if (ohneLogo && k.dank !== 'name') d.logoText = '';
        }
        var pflicht = [['firma', 'Firma bzw. Name'], ['vorname', 'Vorname'], ['nachname', 'Nachname'], ['email', 'E-Mail'], ['telefon', 'Telefon'], ['adresse', 'Adresse'], ['plz', 'PLZ'], ['ort', 'Ort']];
        if (k && k.art === 'privat') pflicht.shift();
        for (var i = 0; i < pflicht.length; i++) if (!d[pflicht[i][0]]) return fehler('Bitte ' + pflicht[i][1] + ' angeben', pflicht[i][0]);
        if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(d.email)) return fehler('Bitte eine gültige E-Mail angeben', 'email');
        if (!ohneLogo && !logo) return fehler('Bitte das Logo hochladen', 'f_logo');
        if (!d.zustimmung) return fehler('Bitte den Datenschutz-Hinweis bestätigen', 'zustimmung');
        var b = f.querySelector('.fcf-sp-btn'); b.disabled = true; b.textContent = 'Wird gesendet …'; fehler('');
        api({aktion: 'sponsoring', daten: d, dateien: ohneLogo ? {} : {logo: logo}, hp: v('hp'), ms: Date.now() - t0, quelle: quelle || 'webseite'})
          .then(function () {
            infoP = null;
            box.innerHTML = '<div class="fcf-sp fcf-sp-danke"><h3 style="margin-top:0">Herzlichen Dank!</h3><p>Ihre Anfrage ist bei uns eingegangen. Sie erhalten gleich eine Bestätigung per E-Mail, und wir melden uns in den nächsten Tagen persönlich bei Ihnen.</p><p>Sportliche Grüsse<br>' + esc(I.verein) + '</p></div>';
            box.scrollIntoView({behavior: 'smooth', block: 'start'});
          })
          .catch(function (er) { b.disabled = false; b.textContent = 'Anfrage senden'; fehler(er.message, er.feld); });
      });
    }).catch(function () { box.innerHTML = '<p style="color:#6b7280">Das Formular konnte nicht geladen werden. Bitte melden Sie sich direkt bei <a href="mailto:sponsoring@fcf.ch">sponsoring@fcf.ch</a>.</p>'; });
  }

  function oeffnen(vor) {
    var m = document.createElement('div'); m.className = 'fcf-sp-modal';
    m.innerHTML = '<div class="fcf-sp-fenster" role="dialog" aria-modal="true"><button type="button" class="fcf-sp-zu" aria-label="Schliessen">×</button><p class="fcf-sp-titel">Patronat und Sponsoring</p><div></div></div>';
    var zu = function () { m.remove(); document.removeEventListener('keydown', taste); document.body.style.overflow = ''; };
    var taste = function (e) { if (e.key === 'Escape') zu(); };
    m.addEventListener('click', function (e) { if (e.target === m || e.target.classList.contains('fcf-sp-zu')) zu(); });
    document.addEventListener('keydown', taste); document.body.style.overflow = 'hidden';
    document.body.appendChild(m);
    aufbauen(m.querySelector('.fcf-sp-fenster > div'), vor, vor && vor.patronatId ? 'patronat' : 'webseite');
  }
  function init() {
    var s = location.search + '&' + location.hash.slice(1), q = s.match(/[?&#]patronat=([\w-]+)/), pk = s.match(/[?&#]paket=([\w-]+)/), boxen = document.querySelectorAll('.fcf-sponsoring:not([data-fertig])');
    for (var i = 0; i < boxen.length; i++) { boxen[i].setAttribute('data-fertig', '1'); aufbauen(boxen[i], {patronatId: q ? q[1] : '', paket: (pk && pk[1]) || boxen[i].getAttribute('data-paket') || '', scroll: !!pk}, pk ? 'prospekt' : 'webseite'); }
  }
  window.FCFSponsoring = {oeffnen: oeffnen, init: init};
  init();
})();
