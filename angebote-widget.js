/* FCF Angebote für die Vereins-Webseite (Holdsport): Kurse und Anlässe mit freien Plätzen, Anmeldung mit Startcode. Gepflegt in FCF Staff (Menü Angebote).
   Einbinden:
   <div class="fcf-angebote"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/angebote-widget.js"></script>
   Ablauf: Angebot wählen, Startcode und Name des Kindes eingeben. Stimmt der Code, geht es weiter zur Anmeldung in Sportmember.
   Der Link dorthin steht nirgends im Widget, er kommt erst mit einem gültigen Code (Funktion startcode_einloesen in supabase/angebote.sql).
   Links auf der gedruckten Karte: …/angebote.html#a=<Angebot>&code=<Code> füllt den Code schon aus. */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN', RED = '#d0312d';
  var MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function dat(s, jahr) { var p = s.split('-'); return +p[2] + '. ' + MON[p[1] - 1] + (jahr ? ' ' + p[0] : ''); }
  function wann(a) { return a.von === a.bis ? dat(a.von, true) : dat(a.von, a.von.slice(0, 4) !== a.bis.slice(0, 4)) + ' bis ' + dat(a.bis, true); }
  function preis(n) { n = +n; return n ? 'CHF ' + (n % 1 ? n.toFixed(2) : n) : 'gratis'; }
  function plaetze(a) { return a.zu ? 'Anmeldung geschlossen' : a.frei < 1 ? 'ausgebucht' : a.frei === 1 ? 'noch 1 Platz frei' : (a.frei <= 5 ? 'noch ' : '') + a.frei + ' Plätze frei'; }
  /* Mailadresse erst im Browser zusammensetzen (weniger Spam durch Sammler) */
  function mail(m) { return /@/.test(m) ? '<a href="mai' + 'lto:' + esc(m) + '">' + esc(m) + '</a>' : esc(m); }
  function rpc(name, d) {
    return fetch(SB + '/rest/v1/rpc/' + name, {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(d || {})})
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  if (!document.getElementById('fcf-ang-css')) {
    var st = document.createElement('style'); st.id = 'fcf-ang-css';
    st.textContent = '.fcf-angebote{font-family:Lato,Arial,sans-serif;color:#222;max-width:1100px;font-size:16px;line-height:1.5}.fcf-angebote *{box-sizing:border-box}' +
      '.fcf-ang-l{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:16px;align-items:start}' +
      '.fcf-ang-k{background:#fff;border-radius:8px;border-top:4px solid ' + RED + ';box-shadow:0 2px 8px rgba(0,0,0,.12);padding:18px}.fcf-ang-k.auf{grid-column:1/-1}' +
      '.fcf-angebote h3{margin:0 0 8px;font-size:20px;line-height:1.25;color:#222;outline:0}.fcf-ang-d{margin:0 0 12px;color:#444}.fcf-ang-d div{margin:2px 0}' +
      '.fcf-ang-p{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 14px}.fcf-ang-p b{font-size:20px}.fcf-ang-p span{font-size:15px;color:#17693a;font-weight:bold}.fcf-ang-p span.voll{color:#8e1e1b}' +
      '.fcf-angebote button,.fcf-ang-btn{font:inherit;font-weight:bold;cursor:pointer;background:' + RED + ';color:#fff;border:2px solid ' + RED + ';border-radius:6px;padding:11px 18px;min-height:46px;text-decoration:none;display:inline-block}' +
      '.fcf-angebote button.leer{background:#fff;color:' + RED + '}.fcf-angebote button:disabled{opacity:.55;cursor:default}.fcf-angebote button:focus-visible,.fcf-ang-btn:focus-visible{outline:3px solid #222;outline-offset:2px}' +
      '.fcf-ang-t{white-space:pre-line;margin:0 0 16px;max-width:70ch}.fcf-ang-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px;margin:0 0 14px}.fcf-ang-2>*{background:#f6f6f6;border-radius:8px;padding:16px;min-width:0}.fcf-ang-2 h4{margin:0 0 8px;font-size:17px}.fcf-ang-2 p{margin:0 0 10px}.fcf-ang-2 a{color:' + RED + '}.fcf-ang-2 a.fcf-ang-btn{color:#fff}' +
      '.fcf-angebote label{display:block;margin:0 0 12px;font-weight:bold;font-size:15px}.fcf-angebote input{display:block;width:100%;font:inherit;font-weight:normal;font-size:17px;padding:11px 12px;margin-top:4px;border:1px solid #999;border-radius:6px;background:#fff;color:#222}.fcf-angebote input[name=code]{text-transform:uppercase;letter-spacing:1px}.fcf-angebote input:focus{outline:2px solid ' + RED + ';outline-offset:0}' +
      '.fcf-ang-f{color:#8e1e1b;font-weight:bold;margin:0 0 12px}.fcf-ang-f:empty{display:none}.fcf-ang-h{font-size:14px;color:#555}.fcf-ang-leer{background:#f6f6f6;border-radius:8px;padding:16px}';
    document.head.appendChild(st);
  }
  function daten(a) { return '<div class="fcf-ang-d"><div>' + wann(a) + '</div>' + [a.zeit, a.ort, a.fuer].filter(Boolean).map(function (x) { return '<div>' + esc(x) + '</div>'; }).join('') + '</div>'; }
  function geld(a) { return '<div class="fcf-ang-p"><b>' + preis(a.preis) + '</b><span' + (a.zu || a.frei < 1 ? ' class="voll"' : '') + '>' + plaetze(a) + '</span></div>'; }
  function karte(a) { return '<div class="fcf-ang-k"><h3>' + esc(a.titel) + '</h3>' + daten(a) + geld(a) + '<button type="button" data-auf="' + esc(a.id) + '">Ansehen und anmelden</button></div>'; }
  function offen(a, code) {
    var kauf = a.zu ? '<p>Die Anmeldefrist ist vorbei. Einen gekauften Startcode kannst du noch einlösen.</p>' : a.frei < 1 ? '<p>Alle Plätze sind vergeben. Einen gekauften Startcode kannst du noch einlösen.</p>'
      : '<p>Den Startcode für ' + preis(a.preis) + ' bekommst du ' + esc(a.verkaufText || 'im Sportshop und im Beizli') + '. Mit dem Kauf ist der Platz reserviert.</p>';
    return '<div class="fcf-ang-k auf"><h3 tabindex="-1">' + esc(a.titel) + '</h3>' + daten(a) + geld(a) + (a.beschreibung ? '<div class="fcf-ang-t">' + esc(a.beschreibung) + '</div>' : '') +
      '<div class="fcf-ang-2"><form novalidate><h4>Startcode einlösen</h4><label>Startcode<input name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="FCF-XXXX-XXXX" maxlength="20" value="' + esc(code || '') + '"></label>' +
      '<label>Vorname und Nachname des Kindes<input name="kind" autocomplete="off" autocapitalize="words" maxlength="80"></label><div class="fcf-ang-f" role="alert"></div><button type="submit">Weiter zur Anmeldung</button></form>' +
      '<div><h4>Noch keinen Startcode?</h4>' + kauf + (a.anmeldeschluss && !a.zu ? '<p>Anmeldeschluss: ' + dat(a.anmeldeschluss, true) + '</p>' : '') + (a.kontakt ? '<p>Fragen: ' + mail(a.kontakt) + '</p>' : '') + '</div></div>' +
      '<button type="button" class="leer" data-zu>Alle Angebote</button></div>';
  }
  function fertig(a, link, kind) {
    return '<div class="fcf-ang-k auf"><h3 tabindex="-1">Der Startcode stimmt</h3><p>Jetzt fehlt noch die Anmeldung von <b>' + esc(kind) + '</b> für «' + esc(a.titel) + '». Fülle das Formular bis zum Schluss aus, erst dann ist die Anmeldung fertig.</p>' +
      '<p><a class="fcf-ang-btn" rel="noreferrer" href="' + esc(link) + '">Formular öffnen</a></p><p class="fcf-ang-h">Das Formular öffnet sich gleich von selbst. Seite verloren? Gib den gleichen Code und den gleichen Namen nochmals ein.</p></div>';
  }
  function start(el) {
    var l = [], h = {}; location.hash.slice(1).split('&').forEach(function (x) { var p = x.split('='); try { h[p[0]] = decodeURIComponent(p[1] || ''); } catch (e) {} });
    function liste() { el.innerHTML = l.length ? '<div class="fcf-ang-l">' + l.map(karte).join('') + '</div>' : '<div class="fcf-ang-leer">Im Moment gibt es keine offenen Angebote.</div>'; }
    function zeige(html) { el.innerHTML = html; var t = el.querySelector('h3'); if (t) t.focus({preventScroll: true}); if (el.getBoundingClientRect().top < 0) el.scrollIntoView(); }
    function auf(id, code) {
      var a = l.filter(function (x) { return x.id === id; })[0]; if (!a) return liste();
      zeige(offen(a, code)); var f = el.querySelector('form'), fehler = f.querySelector('.fcf-ang-f'), k = f.querySelector('button');
      f.onsubmit = function (e) {
        e.preventDefault(); var kind = f.kind.value.trim(); fehler.textContent = '';
        if (!f.code.value.trim()) { fehler.textContent = 'Bitte den Startcode eingeben.'; f.code.focus(); return; }
        if (!/\S+\s+\S+/.test(kind)) { fehler.textContent = 'Bitte Vorname und Nachname des Kindes angeben.'; f.kind.focus(); return; }
        k.disabled = true;
        rpc('startcode_einloesen', {aid: a.id, p_code: f.code.value, p_kind: kind}).then(function (r) {
          if (!r.ok || !/^https:\/\//.test(r.link || '')) { k.disabled = false; fehler.textContent = r.text || 'Das hat nicht geklappt. Bitte nochmals versuchen.'; return; }
          zeige(fertig(a, r.link, kind)); setTimeout(function () { if (el.querySelector('.fcf-ang-btn')) location.href = r.link; }, 4000);
        }).catch(function () { k.disabled = false; fehler.textContent = 'Keine Verbindung. Bitte nochmals versuchen.'; });
      };
    }
    el.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-auf')) auf(b.getAttribute('data-auf')); if (b.hasAttribute('data-zu')) laden(); };
    function laden() { return rpc('angebote_web').then(function (r) { l = r || []; liste(); }).catch(function () { el.innerHTML = '<div class="fcf-ang-leer">Die Angebote können gerade nicht geladen werden. Bitte versuche es später nochmals.</div>'; }); }
    el.innerHTML = '<div class="fcf-ang-leer">Lade …</div>';
    laden().then(function () { if (h.a && l.length) auf(h.a, h.code); });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.fcf-angebote:not([data-ok])'), function (el) { el.setAttribute('data-ok', '1'); start(el); });
})();
