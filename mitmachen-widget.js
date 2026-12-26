/* FCF «Mitmachen beim FCF» für die Vereins-Webseite (Holdsport): Eltern wählen Mädchen oder Junge, den Jahrgang und ob das Kind schon in einem anderen Verein spielt. Das Widget zeigt den Weg ins Team und öffnet die normale Anmeldung von Sportmember mit dem passenden Team.
   Einbinden:
   <div class="fcf-mitmachen"></div>
   <script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/mitmachen-widget.js"></script>
   Die Links in EINLADUNG sind die festen Einladungslinks der Teams (Sportmember › Team › Mitglieder › Mehr › Mitglied einladen). Die gleichen stehen in supabase/functions/anmeldung (SM_TEAM), immer beide ändern.
   Bei einem Wechsel von einem anderen Verein geht die Anfrage an die Function «anmeldung» (Aktion transfer) und von dort an den zuständigen Sportchef.
   Die Jahrgänge rücken jede Saison von selber nach (Saison beginnt am 1. Juli). */
(function () {
  var SB = 'https://sudpqpimuisvokekmdoz.supabase.co', KEY = 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN';
  var EINLADUNG = {FF11: '867780/7cfb4a7f40fe1a7706894e22714f8746bf16e745', FF14: '867781/c424bc3a12325deddf022de79c397737d783b351', FF17: '878931/bb3fc45e1f6d4e75af9562de20c9f5600ca5df8f', DAMEN1: '867602/8af62c94afca10419634d12c337a1b2d532225cb', FRAUEN4: '225989/6ef0ba2c1852aacbb1a9226a9847531771889d9c', WARTE: '979799/7a837f164cb39ced7f1837c378c9468323fb3822'};
  var SPIELEN = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/fussball/', MAIL = ['geschaeftsstelle', 'fcf.ch'].join('@');
  var skript = document.currentScript && document.currentScript.src, BASIS = skript ? skript.replace(/[^/]*$/, '') : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  var heute = new Date(), S = heute.getFullYear() - (heute.getMonth() < 6 ? 1 : 0), JUNG = S - 5, ALT = S - 18, F = '"FCF Mitmachen",Lato,Arial,sans-serif';
  function form(team) { return 'https://www.sportmember.ch/team_invitation/' + EINLADUNG[team]; }
  function a(u, k, t) { return '<a class="' + k + '" href="' + u + '" target="_blank" rel="noopener">' + t + '</a>'; }
  if (!document.getElementById('fcf-mm-css')) {
    var st = document.createElement('style'); st.id = 'fcf-mm-css';
    st.textContent = [600, 700, 800].map(function (w) { return '@font-face{font-family:"FCF Mitmachen";font-weight:' + w + ';font-display:swap;src:url(' + BASIS + 'fonts/montserrat-latin-' + w + '-normal.woff2) format("woff2")}'; }).join('') +
      '.fcf-mitmachen{container-type:inline-size;font:600 16px/1.5 ' + F + ';color:#1c1f23;max-width:1140px;margin:0 auto}.fcf-mitmachen *{box-sizing:border-box}.fcf-mitmachen.fcf-mitmachen *{font-family:inherit}.fcf-mitmachen a:focus-visible,.fcf-mitmachen button:focus-visible,.fcf-mitmachen summary:focus-visible{outline:3px solid #1c1f23;outline-offset:2px}.fcf-mitmachen p{margin:0}' +
      '.fcf-mm-r{position:relative;margin-top:36px;min-height:270px;padding:34px 38px;border-radius:16px 16px 0 0;color:#fff;background:linear-gradient(90deg,rgba(196,10,14,.72),rgba(196,10,14,.25)),#d30d0e url(' + BASIS + 'heimspiele/hintergrund.jpg) 50% 42%/cover;display:flex;align-items:center}.fcf-mm-r>div{width:calc(54cqw - 38px);max-width:560px}.fcf-mitmachen h3{font:800 46px/1.12 ' + F + ';font-size:min(46px,4.6cqw);color:#fff;margin:0 0 14px;padding:0;text-transform:none}.fcf-mm-r p{font-size:18px;color:#fff}.fcf-mitmachen .fcf-mm-j{position:absolute;right:40px;bottom:-20px;width:min(450px,40cqw);max-width:none;height:auto;margin:0;pointer-events:none}' +
      '.fcf-mm-z{background:#fff;border:1px solid #e1e4e8;border-top:0;border-radius:0 0 16px 16px;padding:32px 28px 28px}.fcf-mitmachen h4{font-weight:800;font-size:20px;line-height:1.3;color:#1c1f23;margin:0 0 12px;padding:0;text-transform:none}.fcf-mm-w{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 24px}' +
      '.fcf-mitmachen .fcf-mm-w button{font:700 16px/1.3 ' + F + ';background:#fff;color:#1c1f23;border:1.5px solid #8d949d;border-radius:24px;padding:11px 18px;margin:0;cursor:pointer;text-transform:none;letter-spacing:0;box-shadow:none;width:auto;height:auto}.fcf-mitmachen .fcf-mm-w button:hover{border-color:#c50c0d}.fcf-mitmachen .fcf-mm-w button[aria-pressed=true]{background:#111;border-color:#111;color:#fff}' +
      '.fcf-mm-e{border-top:1px solid #dfe2e6;padding-top:26px}.fcf-mitmachen .fcf-mm-e h4{font-size:28px;line-height:1.2;margin:0 0 8px}.fcf-mm-e>p{max-width:68ch;color:#3b4149;font-size:17px}' +
      '.fcf-mm-s{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px;margin:26px 0 0;padding:0;list-style:none}.fcf-mm-s li{margin:0;padding:0;display:flex;flex-direction:column;align-items:flex-start}.fcf-mm-s li:before{content:none}.fcf-mm-s i{font:800 40px/1 ' + F + ';color:#c50c0d;margin:0 0 8px}.fcf-mm-s b{font-weight:800;font-size:19px;line-height:1.3;margin:0 0 6px}.fcf-mm-s p{color:#3b4149;font-size:16px;margin:0 0 16px}' +
      '.fcf-mitmachen a.fcf-mm-a{display:inline-block;background:#111;color:#fff;border:2px solid #111;border-radius:10px;padding:12px 22px;font-weight:700;font-size:17px;line-height:1.35;text-decoration:none;margin:0 0 8px}.fcf-mitmachen a.fcf-mm-a.rot{background:#c50c0d;border-color:#c50c0d}.fcf-mitmachen a.fcf-mm-a.rot:hover{background:#a00a0b;border-color:#a00a0b}.fcf-mitmachen a.fcf-mm-a:hover{background:#333;border-color:#333}' +
      '.fcf-mitmachen button.fcf-mm-k{font:700 17px/1.35 ' + F + ';background:#c50c0d;color:#fff;border:2px solid #c50c0d;border-radius:10px;padding:12px 22px;margin:0 0 8px;cursor:pointer;text-transform:none;letter-spacing:0;box-shadow:none;width:auto;height:auto}.fcf-mitmachen button.fcf-mm-k:hover{background:#a00a0b;border-color:#a00a0b}.fcf-mm-o{background:#f3f4f5;border-radius:14px;padding:24px;margin-top:24px}.fcf-mitmachen .fcf-mm-o h4{font-size:21px;margin:0 0 14px}.fcf-mm-o>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 18px;margin-bottom:14px}.fcf-mm-o label{display:block;font-weight:700;font-size:15px;margin:0}.fcf-mm-o input,.fcf-mm-o textarea{display:block;width:100%;font:600 16px/1.4 ' + F + ';color:#1c1f23;background:#fff;border:1.5px solid #8d949d;border-radius:8px;padding:11px 12px;margin:5px 0 0;height:auto;box-shadow:none}.fcf-mm-o label.fcf-mm-c{display:flex;gap:10px;align-items:flex-start;font-weight:600;margin-top:14px}.fcf-mm-o .fcf-mm-c input{flex:none;width:20px;height:20px;margin:1px 0 0;padding:0}.fcf-mm-o .fcf-mm-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}.fcf-mitmachen button.fcf-mm-k:disabled{opacity:.6;cursor:default}.fcf-mm-o .fcf-mm-x{color:#a81a17;font-weight:700;margin:12px 0}' +
      '.fcf-mm-f{margin-top:30px;border-top:1px solid #dfe2e6;padding-top:24px}.fcf-mm-f details{border-bottom:1px solid #dfe2e6}.fcf-mm-f summary{cursor:pointer;font-weight:700;font-size:17px;padding:14px 0}.fcf-mm-f p{color:#3b4149;max-width:72ch;padding:0 0 16px}.fcf-mm-f p a{color:#a81a17;text-decoration:underline}' +
      '@container (max-width:680px){.fcf-mm-o{padding:18px 14px}.fcf-mm-o>div{grid-template-columns:1fr}.fcf-mm-r{display:block;margin-top:0;padding:24px 20px 0}.fcf-mm-r>div{width:auto}.fcf-mitmachen h3{font-size:min(34px,9.4cqw)}.fcf-mm-r p{font-size:16px}.fcf-mitmachen .fcf-mm-j{position:relative;display:block;right:auto;bottom:-12px;width:min(300px,80%);margin:12px auto 0}.fcf-mm-z{padding:28px 16px 18px}.fcf-mitmachen .fcf-mm-e h4{font-size:23px}.fcf-mm-s{grid-template-columns:1fr;gap:14px}.fcf-mm-s li{display:grid;grid-template-columns:40px minmax(0,1fr)}.fcf-mm-s i{grid-row:1/9;font-size:34px}.fcf-mm-s li>:not(i){grid-column:2}.fcf-mitmachen .fcf-mm-w.jg button{padding:10px 13px}.fcf-mitmachen a.fcf-mm-a{text-align:center}}';
    /* Vereins-Webseite: Der Titel steht schon im Bild, darum fällt ihr Titelband weg, dazu weniger Leerraum. Nur wenn das Widget im ersten Abschnitt steht. */
    if (/^\/klub\/[^/]+\/(hold|sider)\/[^/]+\/?$/.test(location.pathname)) {
      var W = '.page_wrapper:has(.page_section:first-child .fcf-mitmachen) ';
      st.textContent += W + '.hero_section{display:none!important}' + W + '.page_section:not(footer) .inner_page_section_wrapper{padding:28px 0 56px!important}' + W + '.page_section:not(footer) .content_type_wrapper{padding-top:0!important;padding-bottom:0!important}' + W + '.page_section:not(footer) .content_type_element_wrapper{margin-top:0!important}' + W + '.page_section:not(footer) .content_header:not(:has(.redactor_output>*:not(:empty))){display:none}@media (max-width:640px){' + W + '.page_section:not(footer) .inner_page_section_wrapper{padding:16px 0 40px!important}}';
    }
    document.head.appendChild(st);
  }
  /* Weg je nach Wahl: titel, text, teams = [Name, Team in EINLADUNG], s2 und s3 = zweiter und dritter Schritt */
  var DEFINITIV = ['Mitglied werden', 'Gefällt es, bekommst du von uns den Link zur definitiven Anmeldung. Halte Ausweis, Foto und AHV-Nummer bereit. Die Rechnung für den Beitrag kommt erst danach.'];
  /* Transfer: zuerst Sportchef und Probetraining. Erst nach der Zusage kommen Sportmember, Anmeldung und die Liste fürs Transferfenster. */
  function transfer() {
    return {titel: 'Wechsel zum FCF', text: 'Bei einem Wechsel von einem anderen Verein schauen wir zuerst zusammen, ob es passt. Melde dich darum beim Sportchef, noch nicht in Sportmember.',
      s1: ['Anfrage an den Sportchef', 'Schreib uns kurz, wer wechseln möchte und wo bisher gespielt wird. Der zuständige Sportchef meldet sich bei dir.', '<button type="button" class="fcf-mm-k" data-anfrage>Anfrage schreiben</button>'],
      s2: ['Probetraining', 'Der Sportchef vereinbart ein Probetraining mit dem passenden Team. Danach bekommst du eine Zusage oder eine Absage.'],
      s3: ['Anmelden und wechseln', 'Bei einer Zusage schicken wir dir zwei Links: Sportmember und die Anmeldung mit Ausweis, Foto und AHV-Nummer. Den Transfer erledigen wir, sobald das nächste Transferfenster offen ist.']};
  }
  function formular(jg) {
    var erw = jg <= ALT;
    function f(n, t, art, mehr) { return '<label>' + t + '<input name="' + n + '" type="' + (art || 'text') + '" ' + (mehr || '') + ' required></label>'; }
    return '<form class="fcf-mm-o" novalidate><h4>Anfrage an den Sportchef</h4><div>' + f('name', 'Vorname und Name', '', 'autocomplete="' + (erw ? 'name' : 'off') + '"') + f('verein', 'Bisheriger Verein') + f('team', 'Bisheriges Team, zum Beispiel Da') + (erw ? '' : f('kontakt', 'Name eines Elternteils', '', 'autocomplete="name"')) + f('email', 'E-Mail', 'email', 'autocomplete="email"') + f('handy', 'Handynummer', 'tel', 'autocomplete="tel"') +
      '</div><label>Warum möchtest du zum FCF? (freiwillig)<textarea name="text" rows="3" maxlength="1000"></textarea></label><label class="fcf-mm-c"><input type="checkbox" name="zustimmung" required><span>Der FC Frauenfeld darf diese Angaben für die Anfrage verwenden. Wir löschen sie spätestens 90 Tage nach dem Entscheid.</span></label><div class="fcf-mm-hp" aria-hidden="true"><input type="text" name="hp" tabindex="-1" autocomplete="off"></div><p class="fcf-mm-x" role="alert"></p><button type="submit" class="fcf-mm-k">Anfrage senden</button></form>';
  }
  function weg(m, jg, andere) {
    var alter = S - jg, w = {s3: DEFINITIV};
    if (m && alter < 6) return {frueh: true, titel: 'Bald ist es so weit', text: 'Im Moment nehmen wir Mädchen ab Jahrgang ' + (S - 6) + ' in die FF9 auf. Mit Jahrgang ' + jg + ' geht es im Sommer ' + (jg + 6) + ' los. Schau dann wieder hier vorbei, wir freuen uns auf dich.'};
    if (andere) return transfer();
    if (m) {
      var t = alter <= 10 ? 'FF11' : alter <= 13 ? 'FF14' : alter <= 17 ? 'FF17' : '';
      w.titel = t ? 'Das Team: ' + (alter < 8 ? 'FF9' : t) : 'Frauen 2. Liga und 4. Liga';
      w.text = alter < 8 ? 'Hier spielen Mädchen mit Jahrgang ' + (S - 7) + ' und ' + (S - 6) + '. Die FF9 gehört zur FF11, darum läuft die Anmeldung über dieses Team. Schnuppern ist jederzeit möglich, eine Warteliste gibt es nicht.' : t ? 'Hier spielen Mädchen mit Jahrgang ' + (t === 'FF11' ? (S - 10) + ' bis ' + (S - 8) : t === 'FF14' ? (S - 13) + ' bis ' + (S - 11) : (S - 17) + ' bis ' + (S - 14)) + '. Schnuppern ist jederzeit möglich, eine Warteliste gibt es nicht.' : 'Schnuppern ist jederzeit möglich. Wähle das Team, das besser zu dir passt.';
      w.teams = t ? [['Jetzt anmelden', t]] : [['Anmelden, 2. Liga', 'DAMEN1'], ['Anmelden, 4. Liga', 'FRAUEN4']];
      w.s2 = ['30 Tage schnuppern', 'Nach der Anmeldung siehst du in Sportmember, wann und wo trainiert wird. ' + (alter > 17 ? 'Komm einfach vorbei.' : 'Kommt einfach vorbei.') + ''];
    } else {
      w.teams = [['Jetzt anmelden', 'WARTE']];
      if (alter <= 13) {
        w.titel = 'Warteliste, und bis dahin mitspielen';
        w.text = 'Pro Jahrgang haben wir rund 22 Plätze in den Teams, darum gibt es eine Warteliste. Jedes halbe Jahr schauen wir, wer nachrücken kann. Bis dahin spielt dein Kind bei FCF Flex oder FCF Play mit.';
        w.s2 = ['Schon jetzt spielen', 'Bei FCF Flex buchst du einzelne Nachmittage, bei FCF Play einen fixen Platz für den ganzen Kurs. So lernen wir dein Kind kennen.', a(SPIELEN, 'fcf-mm-a', 'Angebote ansehen')];
        w.s3 = ['Platz im Team', 'Wird ein Platz frei, melden wir uns. Dein Kind schnuppert 30 Tage im Team. Danach bekommst du von uns den Link zur definitiven Anmeldung mit Ausweis, Foto und AHV-Nummer.'];
      } else {
        w.titel = 'Probetraining im Team';
        w.text = 'In diesem Alter entscheidet ein Probetraining, welches Team passt. Melde dich an, der Trainer nimmt Kontakt mit dir auf.';
        w.s2 = ['Probetraining und schnuppern', 'Der Trainer lädt zu einem Training ein. Passt es, folgen 30 Tage Schnuppern im Team.'];
      }
    }
    return w;
  }
  function schritt(n, s, mehr) { return '<li><i>' + n + '</i><b>' + s[0] + '</b><p>' + s[1] + '</p>' + (s[2] || '') + (mehr || '') + '</li>'; }
  function knopf(art, wert, text, an) { return '<button type="button" data-' + art + '="' + wert + '" aria-pressed="' + !!an + '">' + text + '</button>'; }
  function bau(z) {
    var j = '', e = ''; for (var y = JUNG; y > ALT; y--) j += knopf('jg', y, y, z.jg === y); j += knopf('jg', ALT, ALT + ' und älter', z.jg === ALT);
    if (z.g && z.jg && z.v) {
      var w = weg(z.g === 'm', z.jg, z.v === 'ja'), erw = z.jg <= ALT;
      e = '<div class="fcf-mm-e" role="status"><h4>' + w.titel + '</h4><p>' + w.text + '</p>' + (w.frueh ? '</div>' : '<ol class="fcf-mm-s">' +
        schritt(1, w.s1 || ['In Sportmember anmelden', erw ? 'Sportmember ist die App unseres Vereins. Erstelle ein Konto mit deinen Angaben, das Team ist schon hinterlegt. Hast du schon ein Login, melde dich damit an.' : 'Sportmember ist die App unseres Vereins. Erstelle ein Konto mit Name und Geburtsdatum <u>vom Kind</u>, dazu E-Mail und Handynummer <u>von dir</u>. Das Team ist schon hinterlegt.'], (w.teams || []).map(function (t) { return a(form(t[1]), 'fcf-mm-a rot', t[0]); }).join('')) + schritt(2, w.s2) + schritt(3, w.s3) + '</ol>' + (z.anfrage && w.s1 ? formular(z.jg) : '') + '</div>');
    }
    return '<div class="fcf-mm-r"><div><h3>Mitmachen beim FCF</h3><p>Sag uns, für wen du dich interessierst. Wir zeigen dir den Weg ins Team, in drei Schritten.</p></div><img class="fcf-mm-j" src="' + BASIS + 'fussball/junge.webp" width="1000" height="705" alt=""></div><div class="fcf-mm-z">' +
      '<h4>Wer möchte spielen?</h4><div class="fcf-mm-w">' + knopf('g', 'm', 'Mädchen / Frau', z.g === 'm') + knopf('g', 'j', 'Junge / Mann', z.g === 'j') + '</div><h4>Welcher Jahrgang?</h4><div class="fcf-mm-w jg">' + j + '</div><h4>Schon in einem anderen Verein?</h4><div class="fcf-mm-w">' + knopf('v', 'nein', 'Nein', z.v === 'nein') + knopf('v', 'ja', 'Ja, Wechsel zum FCF', z.v === 'ja') + '</div>' + e +
      '<div class="fcf-mm-f"><h4>Gut zu wissen</h4>' + [
        ['Was ist Sportmember?', 'Sportmember ist die App, mit der unsere Teams organisiert sind. Du siehst dort Trainings und Spiele, meldest dein Kind an oder ab und bekommst Nachrichten vom Trainer.'],
        ['Wann ist ein Wechsel von einem anderen Verein möglich?', 'Anfragen kannst du jederzeit. Der Wechsel selber geht nur im Transferfenster. Wir merken uns das und erledigen ihn, sobald das Fenster offen ist.'],
        ['Ist die Anmeldung in Sportmember schon verbindlich?', 'Nein. Damit wissen wir, dass dein Kind mitspielen möchte. Mitglied wird es erst mit der definitiven Anmeldung nach dem Schnuppern.'],
        ['Wessen Angaben braucht es in Sportmember?', 'Name und Geburtsdatum vom Kind, E-Mail und Handynummer von dir. Benutzername und Passwort wählst du selber. Jedes Kind braucht ein eigenes Profil.'],
        ['Ich habe schon ein Login für Sportmember. Was mache ich?', 'Melde dich nach dem Klick mit deinem Login an. Dort kannst du ein Profil für dein Kind anlegen oder ein bestehendes wählen. Nimm nicht dein eigenes Profil, sonst stehst du selber im Team.'],
        ['Die Anmeldung klappt nicht. Was nun?', 'Hast du schon ein Konto und das Passwort vergessen, kannst du es in Sportmember zurücksetzen. Sonst hilft die Geschäftsstelle: <a href="mailto:' + MAIL + '">' + MAIL + '</a>']
      ].map(function (f) { return '<details><summary>' + f[0] + '</summary><p>' + f[1] + '</p></details>'; }).join('') + '</div></div>';
  }
  function start() {
    [].forEach.call(document.querySelectorAll('.fcf-mitmachen:not([data-an])'), function (el) {
      var z = {g: '', jg: 0, v: '', anfrage: false}; el.setAttribute('data-an', ''); el.innerHTML = bau(z);
      el.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-anfrage]')) { z.anfrage = true; z.seit = Date.now(); el.innerHTML = bau(z); return el.querySelector('.fcf-mm-o input').focus(); }
        var b = ev.target.closest('[data-g],[data-jg],[data-v]'); if (!b) return; var art = ['g', 'jg', 'v'].filter(function (k) { return b.hasAttribute('data-' + k); })[0], wert = b.getAttribute('data-' + art);
        z[art] = art === 'jg' ? +wert : wert; z.anfrage = false; el.innerHTML = bau(z); el.querySelector('[data-' + art + '="' + wert + '"]').focus({preventScroll: true});
      });
      el.addEventListener('submit', function (ev) {
        ev.preventDefault(); var f = ev.target, x = f.querySelector('.fcf-mm-x'), k = f.querySelector('[type=submit]'), leer = [].filter.call(f.elements, function (e) { return e.required && (!e.checkValidity() || !e.value.trim()); })[0], d = {geschlecht: z.g === 'm' ? 'w' : 'm', jahrgang: z.jg, zustimmung: f.elements.zustimmung.checked};
        if (leer) { x.textContent = leer.name === 'zustimmung' ? 'Bitte setze den Haken, dass wir die Angaben verwenden dürfen.' : 'Bitte prüfe das Feld «' + leer.parentNode.firstChild.textContent + '».'; return leer.focus(); }
        ['name', 'verein', 'team', 'kontakt', 'email', 'handy', 'text'].forEach(function (n) { if (f.elements[n]) d[n] = f.elements[n].value; });
        x.textContent = ''; k.disabled = true; k.textContent = 'Wird gesendet …';
        fetch(SB + '/functions/v1/anmeldung', {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({aktion: 'transfer', daten: d, hp: f.elements.hp.value, ms: Date.now() - z.seit})})
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ''); }); })
          .then(function () { f.outerHTML = '<div class="fcf-mm-o" role="status" tabindex="-1"><h4>Danke, deine Anfrage ist beim Sportchef</h4><p>Der Sportchef meldet sich bei dir für ein Probetraining. Du bekommst gleich eine Bestätigung per E-Mail. Bitte melde dich bis dahin noch nicht in Sportmember an.</p></div>'; })
          .catch(function (e) { k.disabled = false; k.textContent = 'Anfrage senden'; x.textContent = e.message && !/fetch|load|network/i.test(e.message) ? e.message : 'Keine Verbindung. Bitte versuche es nochmals oder schreib an ' + MAIL + '.'; });
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
