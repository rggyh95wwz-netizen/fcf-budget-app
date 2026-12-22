/* FCF App-Widget für die Vereins-Webseite (Holdsport): Werbung für FCF Staff mit Vorschau auf Mac und iPhone und Link zur App.
   Einbinden:
   <div class="fcf-app"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/app-widget.js"></script>
   Texte stehen unten in TEXT. Die Bilder in app-werbung/ sind echte Ansichten der App mit erfundenen Beispieldaten: nie Bilder mit echten Personen oder Beträgen einsetzen, sie sind öffentlich. */
(function () {
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var APP = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var TEXT = {
    name: 'FCF Staff', titel: 'Dein Team.<br>Deine App.',
    text: 'Platz und Garderobe, Testspiele, Vereinsbus und Spesen: Unsere Trainerinnen, Trainer und Funktionäre haben alles an einem Ort, am Handy und am Computer.',
    knopf: 'App öffnen', klein: 'Nur für den Staff des FC Frauenfeld. Du meldest dich mit deiner E-Mail-Adresse an, ohne Passwort.'};
  /* Grössen in cqw (Prozent der Widget-Breite), damit das Widget in jede Spalte passt */
  if (!document.getElementById('fcf-app-css')) {
    var st = document.createElement('style'); st.id = 'fcf-app-css';
    st.textContent = '.fcf-app{container-type:inline-size;font-family:Lato,Arial,sans-serif;max-width:1100px;line-height:1.5}.fcf-app *{box-sizing:border-box}' +
      '.fcf-app-k{display:grid;grid-template-columns:minmax(0,1fr) 60%;align-items:center;gap:3.5cqw;background:#c5221f;color:#fff;border-radius:16px;padding:4.5cqw 0 4.5cqw 4.5cqw;overflow:hidden}' +
      '.fcf-app-n{display:flex;align-items:center;gap:10px;font-weight:bold;font-size:17px}.fcf-app-n img{width:40px;height:40px;border-radius:9px;display:block;margin:0}' +
      '.fcf-app-t{font-size:clamp(28px,3.9cqw,42px);line-height:1.1;font-weight:900;margin:18px 0 12px;color:#fff}.fcf-app-x{font-size:16px;margin:0 0 22px;color:#fff}' +
      '.fcf-app a.fcf-app-b{display:inline-block;background:#fff;color:#a81a17;font-weight:bold;font-size:17px;line-height:1.2;text-decoration:none;border-radius:8px;padding:14px 26px}.fcf-app a.fcf-app-b:hover{background:#ffe9e8}.fcf-app a:focus-visible{outline:3px solid #fff;outline-offset:3px}' +
      '.fcf-app-s{font-size:14px;margin:16px 0 0;color:#fff}' +
      '.fcf-app a.fcf-app-g{display:block;position:relative;--b:60cqw;padding:0 calc(var(--b)*.07) calc(var(--b)*.035) 0;text-decoration:none}.fcf-app-g img{display:block;width:100%;height:auto;margin:0;border:0}' +
      '.fcf-app-m{width:88%;margin:0 auto;background:#111;border-radius:calc(var(--b)*.02) calc(var(--b)*.02) 0 0;padding:calc(var(--b)*.013) calc(var(--b)*.013) calc(var(--b)*.016)}.fcf-app-m img{border-radius:calc(var(--b)*.008) calc(var(--b)*.008) 0 0}' +
      '.fcf-app-f{position:relative;height:calc(var(--b)*.02);background:linear-gradient(#e9ebee,#b4b8be 55%,#8d9197);border-radius:2px 2px calc(var(--b)*.02) calc(var(--b)*.02)}.fcf-app-f:after{content:"";position:absolute;left:43%;width:14%;top:0;height:40%;background:#9a9ea4;border-radius:0 0 6px 6px}' +
      '.fcf-app-i{position:absolute;right:calc(var(--b)*.045);bottom:0;width:22%;background:#111;border-radius:calc(var(--b)*.036);padding:calc(var(--b)*.0065);box-shadow:0 0 0 calc(var(--b)*.0022) #8d9197,0 calc(var(--b)*.012) calc(var(--b)*.04) rgba(0,0,0,.4)}.fcf-app-i img{border-radius:calc(var(--b)*.03)}' +
      '@container (max-width:760px){.fcf-app-k{grid-template-columns:minmax(0,1fr);gap:28px;padding:28px 0 28px}.fcf-app-w{padding:0 24px}.fcf-app a.fcf-app-g{--b:100cqw;padding-right:0}.fcf-app-m{width:92%;margin-left:-6%}.fcf-app-f{width:98%;margin-left:-9%}.fcf-app-i{width:29%;right:5%}.fcf-app a.fcf-app-b{display:block;text-align:center}}';
    document.head.appendChild(st);
  }
  function start(el) {
    if (el.getAttribute('data-fertig')) return; el.setAttribute('data-fertig', '1');
    var link = ' href="' + APP + '" target="_blank" rel="noopener"';
    el.innerHTML = '<div class="fcf-app-k"><div class="fcf-app-w"><div class="fcf-app-n"><img src="' + BASIS + 'app-192.png" alt="" width="40" height="40">' + TEXT.name + '</div>' +
      '<div class="fcf-app-t" role="heading" aria-level="2">' + TEXT.titel + '</div><p class="fcf-app-x">' + TEXT.text + '</p><a class="fcf-app-b"' + link + '>' + TEXT.knopf + '</a><p class="fcf-app-s">' + TEXT.klein + '</p></div>' +
      '<a class="fcf-app-g"' + link + ' tabindex="-1" aria-hidden="true"><div class="fcf-app-m"><img src="' + BASIS + 'app-werbung/mac.webp" alt="" width="1440" height="900"></div><div class="fcf-app-f"></div>' +
      '<div class="fcf-app-i"><img src="' + BASIS + 'app-werbung/iphone.webp" alt="" width="640" height="1387"></div></a></div>';
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-app'), start); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
