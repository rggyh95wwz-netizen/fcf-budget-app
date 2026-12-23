/* FCF App-Widget für die Vereins-Webseite (Holdsport): Werbung für FCF Staff (Trainer, Funktionäre), Sportmember (Spieler, Eltern), NDS/J+S (Trainer) und die Eltern-App «Fussball für Alle» mit Vorschau auf Mac und iPhone.
   Einbinden:
   <div class="fcf-app"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/app-widget.js"></script>
   Einzelne Widgets mit dem gleichen Script: ohne Zusatz FCF Staff, sonst <div class="fcf-app" data-app="sportmember"></div> data-app="nds" oder data-app="fussball".
   Texte und Links stehen unten in BLOECKE. Bilder in app-werbung/: FCF Staff und Fussball für Alle sind echte Ansichten mit erfundenen Beispieldaten, Sportmember und NDS sind eigene, vereinfachte Darstellungen. Nie Bilder mit echten Personen oder Beträgen einsetzen, sie sind öffentlich. */
(function () {
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var APP = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var BLOECKE = {
    staff: {name: 'FCF Staff', titel: 'Dein Team.<br>Deine App.', mac: 'mac.webp', iphone: 'iphone.webp',
      text: 'Platz und Garderobe, Testspiele, Vereinsbus und Spesen: Unsere Trainerinnen, Trainer und Funktionäre haben alles an einem Ort, am Handy und am Computer.',
      knoepfe: [['App öffnen', APP]], klein: 'Nur für den Staff des FC Frauenfeld. Du meldest dich mit deiner E-Mail-Adresse an, ohne Passwort.'},
    sportmember: {name: 'Sportmember', titel: 'Bist du dabei?<br>Ein Tipp genügt.', mac: 'sportmember-mac.webp', iphone: 'sportmember-iphone.webp',
      text: 'Trainings, Spiele und Anlässe im Kalender, zusagen oder absagen und Chat mit dem Team: Sportmember ist die App für Spielerinnen, Spieler und Eltern.',
      knoepfe: [['Für iPhone', 'https://apps.apple.com/app/id1105341798'], ['Für Android', 'https://play.google.com/store/apps/details?id=com.sportmember']], klein: 'Kostenlos laden. Den Zugang bekommst du von deinem Team. Bilder vereinfacht dargestellt.'},
    nds: {name: 'NDS und J+S', titel: 'Training vorbei?<br>Anwesenheit rein.', mac: 'nds-mac.webp', iphone: 'nds-iphone.webp',
      text: 'In der Nationalen Datenbank Sport (NDS) erfassen unsere Trainerinnen und Trainer, wer im Training und am Spiel war. So unterstützt Jugend+Sport unseren Nachwuchs.',
      knoepfe: [['NDS öffnen', 'https://www.nds.baspo.admin.ch/'], ['Handy-App', 'https://www.jugendundsport.ch/de/app-mobile-nds']], klein: 'Für Leiterinnen und Leiter mit J+S-Anerkennung. Bilder vereinfacht dargestellt.'},
    fussball: {name: 'Fussball für Alle', titel: 'Tschutte im FCF.<br>Einfach buchen.', mac: 'fussball-mac.webp', iphone: 'fussball-iphone.webp',
      text: 'Freie Plätze sehen, dein Kind anmelden und den Überblick behalten: In unserer Eltern-App buchst du FCF Flex und FCF Play, am Handy und am Computer.',
      knoepfe: [['App öffnen', APP + 'fussball/'], ['So geht es', APP + 'fussball/#hilfe']], klein: 'Die App ist kostenlos und braucht keinen App Store. Du meldest dich mit deiner E-Mail-Adresse an, ohne Passwort. Die Plätze sind begrenzt.'}};
  /* Grössen in cqw (Prozent der Widget-Breite), damit das Widget in jede Spalte passt */
  if (!document.getElementById('fcf-app-css')) {
    var st = document.createElement('style'); st.id = 'fcf-app-css';
    st.textContent = '.fcf-app{container-type:inline-size;font-family:Lato,Arial,sans-serif;max-width:1100px;margin-bottom:24px;line-height:1.5}.fcf-app *{box-sizing:border-box}' +
      '.fcf-app-k{display:grid;grid-template-columns:minmax(0,1fr) 60%;align-items:center;gap:3.5cqw;background:var(--h);color:var(--t);border-radius:16px;padding:4.5cqw 0 4.5cqw 4.5cqw;overflow:hidden}' +
      '.fcf-app-k{--h:#c5221f;--t:#fff;--kh:#fff;--kt:#a81a17;--ko:#ffe9e8}.fcf-app-k.sportmember{--h:#eceef1;--t:#1c1f23;--kh:#c5221f;--kt:#fff;--ko:#a81a17}.fcf-app-k.nds{--h:#262b33;--t:#fff;--kh:#fff;--kt:#262b33;--ko:#dfe3e8}.fcf-app-k.fussball{--h:#7a1012;--t:#fff;--kh:#fff;--kt:#7a1012;--ko:#ffe9e8}.nds .fcf-app-m{box-shadow:0 0 0 1px #6b727c}' +
      '.fcf-app-n{display:flex;align-items:center;gap:10px;font-weight:bold;font-size:17px}.fcf-app-n img{width:40px;height:40px;border-radius:9px;display:block;margin:0}' +
      '.fcf-app-t{font-size:clamp(28px,3.9cqw,42px);line-height:1.1;font-weight:900;margin:18px 0 12px;color:inherit}.fcf-app-x{font-size:16px;margin:0 0 22px;color:inherit}.fcf-app-l{display:flex;flex-wrap:wrap;gap:12px}' +
      '.fcf-app a.fcf-app-b{display:inline-block;background:var(--kh);color:var(--kt);font-weight:bold;font-size:17px;line-height:1.2;text-decoration:none;border-radius:8px;padding:14px 26px}.fcf-app a.fcf-app-b:hover{background:var(--ko)}.fcf-app a:focus-visible{outline:3px solid var(--t);outline-offset:3px}' +
      '.fcf-app-s{font-size:14px;margin:16px 0 0;color:inherit}' +
      '.fcf-app .fcf-app-g{display:block;position:relative;--b:60cqw;padding:0 calc(var(--b)*.07) calc(var(--b)*.035) 0;text-decoration:none}.fcf-app-g img{display:block;width:100%;height:auto;margin:0;border:0}' +
      '.fcf-app-m{width:88%;margin:0 auto;background:#111;border-radius:calc(var(--b)*.02) calc(var(--b)*.02) 0 0;padding:calc(var(--b)*.013) calc(var(--b)*.013) calc(var(--b)*.016)}.fcf-app-m img{border-radius:calc(var(--b)*.008) calc(var(--b)*.008) 0 0}' +
      '.fcf-app-f{position:relative;height:calc(var(--b)*.02);background:linear-gradient(#e9ebee,#b4b8be 55%,#8d9197);border-radius:2px 2px calc(var(--b)*.02) calc(var(--b)*.02)}.fcf-app-f:after{content:"";position:absolute;left:43%;width:14%;top:0;height:40%;background:#9a9ea4;border-radius:0 0 6px 6px}' +
      '.fcf-app-i{position:absolute;right:calc(var(--b)*.045);bottom:0;width:22%;background:#111;border-radius:calc(var(--b)*.036);padding:calc(var(--b)*.0065);box-shadow:0 0 0 calc(var(--b)*.0022) #8d9197,0 calc(var(--b)*.012) calc(var(--b)*.04) rgba(0,0,0,.4)}.fcf-app-i img{border-radius:calc(var(--b)*.03)}' +
      '@container (max-width:760px){.fcf-app-k{grid-template-columns:minmax(0,1fr);gap:28px;padding:28px 0 28px}.fcf-app-w{padding:0 24px}.fcf-app .fcf-app-g{--b:100cqw;padding-right:0}.fcf-app-m{width:92%;margin-left:-6%}.fcf-app-f{width:98%;margin-left:-9%}.fcf-app-i{width:29%;right:5%}.fcf-app a.fcf-app-b{flex:1;text-align:center;padding:14px 10px;white-space:nowrap}}';
    document.head.appendChild(st);
  }
  function block(id) {
    var b = BLOECKE[id], ziel = '" target="_blank" rel="noopener"';
    return '<div class="fcf-app-k ' + id + '"><div class="fcf-app-w"><div class="fcf-app-n">' + (id === 'staff' || id === 'fussball' ? '<img src="' + BASIS + 'app-192.png" alt="" width="40" height="40">' : '') + b.name + '</div>' +
      '<div class="fcf-app-t" role="heading" aria-level="2">' + b.titel + '</div><p class="fcf-app-x">' + b.text + '</p>' +
      '<div class="fcf-app-l">' + b.knoepfe.map(function (k) { return '<a class="fcf-app-b" href="' + k[1] + ziel + ' aria-label="' + b.name + ': ' + k[0] + '">' + k[0] + '</a>'; }).join('') + '</div><p class="fcf-app-s">' + b.klein + '</p></div>' +
      (id === 'staff' ? '<a class="fcf-app-g" href="' + APP + ziel + ' tabindex="-1" aria-hidden="true">' : '<div class="fcf-app-g" aria-hidden="true">') + '<div class="fcf-app-m"><img src="' + BASIS + 'app-werbung/' + b.mac + '" alt="" width="1440" height="900"></div><div class="fcf-app-f"></div>' +
      '<div class="fcf-app-i"><img src="' + BASIS + 'app-werbung/' + b.iphone + '" alt="" width="640" height="1387"></div>' + (id === 'staff' ? '</a>' : '</div>') + '</div>';
  }
  function start(el) {
    if (el.getAttribute('data-fertig')) return; el.setAttribute('data-fertig', '1');
    var id = el.getAttribute('data-app');
    el.innerHTML = block(BLOECKE[id] ? id : 'staff');
  }
  function alle() { Array.prototype.forEach.call(document.querySelectorAll('.fcf-app'), start); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', alle); else alle();
})();
