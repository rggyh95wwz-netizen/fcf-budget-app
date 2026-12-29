"use strict";
/* ---------- Detail-Dialoge ---------- */

/* Eigene Bestätigungs- und Hinweisdialoge statt Browser-Popups (funktionieren auch in der installierten App) */
/* ---------- Mitglieder-Anmeldung ----------
   Öffentlich: ?anmeldung (bzw. ?anmeldung=TEAMID vom QR-Code) zeigt nur das Formular, ohne Login. Absenden über die Edge Function «anmeldung».
   Intern (nur Admin): Ansicht «Neuanmeldungen» mit Checkliste. Ausweis und Foto liegen im privaten Bucket «anmeldungen» und werden nach Erledigung
   gelöscht, spätestens nach 90 Tagen (täglich auf dem Server, Edge Function «anmeldung» Aktion «aufraeumen», bei abgelehnten nach 14 Tagen).
   Erledigte und abgelehnte Anmeldungen löscht der Server 90 Tage nach Abschluss ganz (datenschutz_aufraeumen). Felder wie Club Corner «Ich bin Mitglied». */
const ANM = (() => { const q = new URLSearchParams(location.search); return q.has('anmeldung') ? (q.get('anmeldung') || '') : null; })();
const ANM_ROLLEN = {mitglied: 'Mitglied (Spieler/in)', funktionaer: 'Funktionär/in', trainer: 'Trainer/in'};
const ANM_ROLLEN_ALLE = {...ANM_ROLLEN, sponsoring: 'Sponsoring', assistent2: '2. Assistent/in', assistent: 'Assistent/in'}; /* alte Werte nur zur Anzeige */
const anmSp = a => a?.rolle === 'sponsoring';   /* Sponsoring-Anfrage aus sponsoring-formular.js (Vereinswebseite) */
const ANM_STAFF = ['funktionaer', 'trainer', 'assistent2', 'assistent'];
const ANM_STATUS = {neu: ['Neu', 'red'], in_arbeit: ['In Arbeit', 'eins'], rueckfrage: ['Rückfrage offen', 'eins'], erledigt: ['Erledigt', 'pau'], abgelehnt: ['Abgelehnt', '']};
const ANM_CHECK = [
  ['geprueft', 'Angaben und Ausweis geprüft', a => !anmSp(a)],
  ['cc', 'In Club Corner erfasst', a => !anmSp(a)],
  ['transfer', 'Transfer mit dem alten Verein geklärt', a => a.rolle === 'mitglied' && a.daten?.transfer === 'ja'],
  ['pass', 'Spielerpass beantragt', a => a.rolle === 'mitglied'],
  ['sm', 'In Sportmember im Team (Mitgliedsnummer)', a => anmSmTeam(a)],
  ['nds', 'In NDS-Kurs aufgenommen (J+S)', a => a.rolle === 'mitglied' && anmAlter(a.daten?.geburtsdatum || a.geburtsdatum) >= 0 && anmAlter(a.daten?.geburtsdatum || a.geburtsdatum) < 18],
  ['team', 'Trainer bzw. Bereich informiert', a => !anmSp(a)],
  ['beitrag', 'Mitgliederbeitrag verrechnet', a => a.rolle === 'mitglied'],
  ['app', 'In FCF Staff als Person übernommen', a => ANM_STAFF.includes(a.rolle)],
  ['willkommen', 'Begrüssungsmail gesendet', a => !anmSp(a)],
  ['geloescht', 'Ausweis und Foto gelöscht', a => !anmSp(a)],
  /* Sponsoring */
  ['kontakt', 'Kontakt aufgenommen, Details besprochen', anmSp],
  ['sponsor', 'In FCF Staff als Sponsor mit Vertrag erfasst', anmSp],
  ['vertrag', 'Vereinbarung bzw. Vertrag abgeschlossen', anmSp],
  ['rechnung', 'Rechnung gestellt', anmSp],
  ['bezahlt', 'Bezahlt', anmSp],
  ['webseite', 'Logo auf der Webseite (Patronat übernommen)', a => anmSp(a) && (a.daten?.pakete || []).includes('spieler')],
  ['willkommen', 'Dankesmail gesendet', anmSp],
  ['geloescht', 'Logo-Datei der Anfrage gelöscht', a => anmSp(a) && ((a.dateien || []).length > 0 || !!a.dateienGeloescht)],
];
const ANM_DATEI = {ausweisVorne: ['Ausweis Vorderseite', true, 'Pass oder ID-Karte, gut lesbar'], ausweisHinten: ['Ausweis Rückseite', false, 'nur bei ID-Karte'], foto: ['Profilfoto', true, 'Porträt, Gesicht gut erkennbar (für Spielerpass)']};
const ANM_DS = [
  'Verantwortlich: FC Frauenfeld, Neuhofstrasse 19, 8500 Frauenfeld, mitglieder@fcf.ch',
  'Wofür: Wir brauchen deine Angaben für die Mitgliedschaft: Aufnahme ins Team, Spielerpass, Kontakt durch Trainer und Vorstand, Mitgliederbeitrag und J+S-Meldungen. Bei Trainer/innen und Funktionär/innen zusätzlich die IBAN für Entschädigungen.',
  'Wer sie erhält: Der Schweizerische Fussballverband und der Ostschweizer Fussballverband (Club Corner, Spielerpass), für J+S das Bundesamt für Sport. Trainer sehen nur, was sie für ihr Team brauchen. IBAN und AHV-Nummer sehen nur die Geschäftsstelle und wenige Administratoren. Wir verkaufen keine Daten und machen keine Werbung damit.',
  'Wo: Die Daten liegen auf Servern in der Schweiz (Zürich). Bestätigungsmails versenden wir über Google (Gmail), dabei können Name und E-Mail-Adresse in die USA gelangen.',
  'Wie lange: Ausweis und Foto löschen wir nach der Prüfung, spätestens nach 90 Tagen, das Anmeldeformular 90 Tage nach Abschluss. Mitgliederdaten behalten wir, solange du Mitglied bist. IBAN und AHV-Nummer löschen wir 6 Monate nach dem Austritt. Buchhaltungsbelege bewahren wir 10 Jahre auf, wie es das Gesetz verlangt.',
  'Deine Rechte: Du kannst jederzeit Auskunft verlangen und deine Daten berichtigen oder löschen lassen: mitglieder@fcf.ch',
  'Kinder: Bei Kindern unter 16 Jahren füllt ein Elternteil oder eine erziehungsberechtigte Person das Formular aus.'].join('\n');
const anmLink = (team, platz) => `${location.origin}${location.pathname}?anmeldung${team ? '=' + encodeURIComponent(team) : ''}${platz ? '&platz=1' : ''}`;
const anmAhvOk = s => { const d = String(s).replace(/\D/g, ''); if (!/^756\d{10}$/.test(d)) return false; const sum = [...d.slice(0, 12)].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0); return (10 - sum % 10) % 10 === +d[12]; };
const anmAhvFmt = s => { const d = String(s).replace(/\D/g, ''); return d.length === 13 ? `${d.slice(0, 3)}.${d.slice(3, 7)}.${d.slice(7, 11)}.${d.slice(11)}` : s; };
const anmIbanOk = s => { const i = String(s).replace(/\s/g, '').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(i)) return false; let m = 0; for (const c of (i.slice(4) + i.slice(0, 4)).replace(/[A-Z]/g, c => c.charCodeAt(0) - 55)) m = (m * 10 + +c) % 97; return m === 1; };
const anmIbanFmt = s => String(s).replace(/\s/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
const anmAlter = geb => { const m = String(geb).match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return -1; const h = new Date(); return h.getFullYear() - +m[1] - ((h.getMonth() + 1 < +m[2] || (h.getMonth() + 1 === +m[2] && h.getDate() < +m[3])) ? 1 : 0); };
const anmDatum = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}.${m[2]}.${m[1]}` : String(d || ''); };

/* --- öffentliches Formular --- */
/* Jungs der Junioren G bis D kommen mit einem kurzen Formular auf die Team-Warteliste. Wer schon einen Platz hat, bekommt den Link mit «platz=1» zum ganzen Formular. */
const ANM_PLATZ = new URLSearchParams(location.search).has('platz'), ANM_LISTE = new URLSearchParams(location.search).get('liste');
const TW_DS = ['Wer: FC Frauenfeld. Fragen an mitglieder@fcf.ch', 'Was: Name und Geburtstag des Kindes, der frühere Verein und dein Kontakt.', 'Wofür: Wir laden dein Kind zu Trainings ein und bewerten es für die Vergabe der Plätze, nach den gleichen Kriterien wie alle anderen Kinder.',
  'Wer sieht es: die Sportleitung und die Geschäftsstelle. Die Trainer, die dein Kind beurteilen, sehen Name, Geburtsmonat und Bewertung. Für Einladungen erfassen wir euch in Sportmember, der Team-App des Vereins.', 'Wo: auf Servern in der Schweiz (Zürich). E-Mails versenden wir über Google (Gmail).',
  'Wie lange: bis dein Kind einen Platz hat oder du es von der Liste nimmst. Nach einem Jahr fragen wir nach. Hören wir nichts, löschen wir die Angaben.'].join('\n');
const anmDsHTML = t => `<p class="anmds">${esc(t).replace(/^([^:\n]{2,24}):/gm, '<b>$1:</b>').replace(/\n+/g, '</p><p class="anmds" style="margin-top:-4px">')}</p>`;
const anmS = {info: null, fehler: '', fertig: null, t0: Date.now(), files: {}, vorlage: null};
async function anmFetch(body){
  const c = sbCfg(); if (!c) throw new Error('Formular ist nicht eingerichtet');
  const r = await fetch(`${c.url}/functions/v1/anmeldung`, {method: 'POST', headers: {apikey: c.key, 'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Verbindung fehlgeschlagen. Bitte nochmals versuchen.'); e.feld = j.feld; throw e; }
  return j;
}
async function anmStart(){
  document.documentElement.classList.add('public'); document.title = 'Anmeldung FC Frauenfeld';
  anmRender();
  if (ANM_LISTE) return anmListeLink();
  try { anmS.info = await anmFetch({aktion: 'info'}); } catch(e){ anmS.fehler = e.message; }
  anmRender();
}
function anmRender(){
  const m = $('#main');
  if (anmS.fertig) { m.innerHTML = anmDankeHTML(); window.scrollTo(0, 0); return; }
  if (!anmS.info) { m.innerHTML = `<div class="anm"><div class="anmkopf"><img src="logo.png" alt=""><div><h1>Anmeldung</h1><p>FC Frauenfeld</p></div></div><div class="card">${anmS.fehler ? `<p class="neg">${esc(anmS.fehler)}</p><button class="btn pri" onclick="location.reload()">Nochmals laden</button>` : '<p class="muted">Formular wird geladen …</p>'}</div></div>`; return; }
  if (!anmS.info.offen) { m.innerHTML = `<div class="anm"><div class="anmkopf"><img src="logo.png" alt=""><div><h1>Anmeldung</h1><p>${esc(anmS.info.verein)}</p></div></div><div class="card"><p>Die Online-Anmeldung ist zurzeit geschlossen. Bitte melde dich direkt beim Trainer oder beim Verein.</p></div></div>`; return; }
  m.innerHTML = anmFormHTML(); anmS.t0 = Date.now(); anmS.files = {}; anmUpdate();
}
/* Link aus der E-Mail: auf der Warteliste bleiben oder austragen */
async function anmListeLink(was){
  const m = $('#main'), rahmen = h => `<div class="anm"><div class="anmkopf"><img src="logo.png" alt=""><div><h1>Warteliste</h1><p>FC Frauenfeld</p></div></div><div class="card">${h}</div></div>`;
  let r; try { r = await anmFetch({aktion: 'warteliste_link', schluessel: ANM_LISTE, was: was || ''}); } catch(e){ m.innerHTML = rahmen(`<p class="neg">${esc(e.message)}</p>`); return; }
  if (!r?.da) { m.innerHTML = rahmen('<p>Dieser Link gilt nicht mehr. Dein Kind ist nicht oder nicht mehr auf der Warteliste.</p><p class="hint">Fragen? mitglieder@fcf.ch</p>'); return; }
  const v = esc(r.vorname);
  if (was) { m.innerHTML = rahmen(was === 'weg' ? `<h2>${v} ist nicht mehr auf der Warteliste</h2><p>Wir haben die Angaben gelöscht. Du kannst dein Kind jederzeit wieder melden.</p>` : `<h2>${v} bleibt auf der Warteliste</h2><p>Danke für die Antwort. Wir melden uns, wenn ihr zu einem Training eingeladen seid.</p>`); return; }
  m.innerHTML = rahmen(`<h2>${v} ist auf der Warteliste für ein Team</h2><p>Dabei seit ${esc(new Date(r.seit).toLocaleDateString('de-CH'))}.</p><button type="button" class="btn pri anmsenden" data-wl="bleiben">Auf der Liste bleiben</button><button type="button" class="btn" style="width:100%;margin-top:10px" data-wl="weg">Von der Liste nehmen</button>`);
}
function anmFormHTML(){
  const I = anmS.info, v = anmS.vorlage || {}, k = v.kontakt || {}, eltern = v.ausgefuelltVon ? v.ausgefuelltVon === 'eltern' : true;
  const f = (name, label, opt = {}) => `<label class="${opt.cls || ''}" ${opt.show ? `data-show="${opt.show}"` : ''}><span>${esc(label)}${opt.req ? ' <b class="req">*</b>' : ''}${opt.reqJung ? ' <b class="req" data-show="jung">*</b>' : ''}</span><input name="${name}" type="${opt.type || 'text'}" ${opt.ac ? `autocomplete="${opt.ac}"` : ''} ${opt.im ? `inputmode="${opt.im}"` : ''} placeholder="${esc(opt.ph || '')}" value="${esc(opt.val ?? '')}">${opt.hint ? `<small>${esc(opt.hint)}</small>` : ''}</label>`;
  I.teams = I.teams.filter(t => t.kategorie !== OFFEN_KAT);
  const kats = [...new Set((I.kategorien || []).concat(I.teams.map(t => t.kategorie || 'Weitere')))].filter(x => I.teams.some(t => (t.kategorie || 'Weitere') === x));
  const teamWahl = ANM && I.teams.some(t => t.id === ANM) ? ANM : (v.teamId || '');
  return `<form id="anmForm" class="anm" novalidate onsubmit="return false">
    <div class="anmkopf"><img src="logo.png" alt=""><div><h1>Anmeldung</h1><p>${esc(I.verein)}</p></div></div>
    ${ANM_PLATZ ? '<div class="card anmhinweis">Dieses Formular ist für Kinder, die einen Platz in einem Team haben.</div>' : ''}
    ${I.hinweis ? `<div class="card anmhinweis">${esc(I.hinweis).replace(/\n/g, '<br>')}</div>` : ''}
    <section class="card"><h2>Wer füllt das Formular aus?</h2>
      <div class="anmwahl"><label><input type="radio" name="ausgefuelltVon" value="eltern" ${eltern ? 'checked' : ''}><span>Ich melde <b>mein Kind</b> an</span></label><label><input type="radio" name="ausgefuelltVon" value="selbst" ${eltern ? '' : 'checked'}><span>Ich melde <b>mich selbst</b> an</span></label></div></section>
    <section class="card" data-show="selbst"><h2>Rolle im Verein</h2>
      <div class="anmwahl">${Object.entries(ANM_ROLLEN).map(([kk, l]) => `<label><input type="radio" name="rolle" value="${kk}" ${(v.rolle || 'mitglied') === kk ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></section>
    <section class="card"><h2><span data-show="eltern">Angaben zum Kind</span><span data-show="selbst">Persönliche Informationen</span></h2><div class="anmgrid">
      ${f('vorname', 'Vorname', {req: true, ac: 'given-name', ph: 'Vorname(n)', val: ''})}${f('nachname', 'Nachname', {req: true, ac: 'family-name', val: v.nachname})}
      ${f('geburtsdatum', 'Geburtstag', {req: true, type: 'date', ac: 'bday'})}
      <label data-show="voll"><span>Team</span><select name="teamId"><option value="">Weiss ich nicht / Probetraining</option>${kats.map(kt => `<optgroup label="${esc(kt)}">${I.teams.filter(t => (t.kategorie || 'Weitere') === kt).map(t => `<option value="${esc(t.id)}" ${t.id === teamWahl ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    </div>
      <div class="anmwahl" data-show="fragtG" data-feld="geschlecht" style="margin-top:12px" role="radiogroup" aria-label="Junge oder Mädchen"><label><input type="radio" name="geschlecht" value="m"><span>Junge</span></label><label><input type="radio" name="geschlecht" value="w"><span>Mädchen</span></label></div>
      <p class="hint" data-show="wartetG" style="margin-bottom:0">Danach geht es weiter.</p></section>
    <div data-show="wl">
      <section class="card" style="border:2px solid var(--accent)"><h2>Warteliste für ein Team</h2><p class="anmds" style="font-size:15px">Pro Jahrgang haben wir rund 22 Plätze. Dein Kind kommt zuerst auf die Warteliste. Jedes halbe Jahr schauen wir uns alle Kinder an und entscheiden neu.</p><p class="anmds" style="font-size:15px;margin-bottom:0">Nicht jedes Kind bekommt einen Platz. Bis dahin kann es bei <a href="fussball/#angebote" target="_blank" rel="noopener">FCF Flex oder FCF Play</a> mitspielen.</p></section>
      <section class="card"><h2>Kontakt der Eltern</h2><div class="anmgrid">${f('w_eltern', 'Vorname und Name', {req: true, ac: 'name', cls: 'full', val: k.name})}${f('w_email', 'E-Mail', {req: true, type: 'email', ac: 'email', val: k.email || v.email})}${f('w_handy', 'Handynummer', {req: true, type: 'tel', ac: 'tel', val: k.handy || v.handy})}</div></section>
      <section class="card" data-feld="w_transfer"><h2>Früherer Verein</h2><div class="anmwahl"><label><input type="radio" name="w_transfer" value="nein"><span><b>Nein</b>, noch nie in einem Verein</span></label><label><input type="radio" name="w_transfer" value="ja"><span><b>Ja</b>, Wechsel von einem anderen Verein</span></label></div>
        <div class="anmgrid" data-show="wTransferJa" style="margin-top:12px">${f('w_vorVerein', 'Letzter Verein', {req: true, cls: 'full', ph: 'z. B. FC Weinfelden'})}</div></section>
      <section class="card"><details><summary style="cursor:pointer;margin-bottom:10px">Datenschutz lesen</summary>${anmDsHTML(TW_DS)}</details>
        <label class="anmcheck" data-feld="w_zustimmung"><input type="checkbox" name="w_zustimmung"> Ich habe den Datenschutz gelesen und bin einverstanden. <b class="req">*</b></label>
        <p class="neg" id="wlFehler" role="alert"></p><button class="btn pri anmsenden" id="anmWl" type="button">Auf die Warteliste setzen</button>
        <p class="hint" style="text-align:center">Kostet nichts. Ausweis, AHV-Nummer und Beitrag brauchen wir erst, wenn dein Kind einen Platz hat.</p></section></div>
    <div data-show="voll">
    <section class="card"><h2>Kontaktdaten</h2><p class="hint" data-show="eltern">Hat dein Kind keine eigene E-Mail oder kein Handy, trage deine ein.</p><div class="anmgrid">
      ${f('email', 'E-Mail', {req: true, type: 'email', ac: 'email', cls: 'full', val: v.email})}${f('email2', 'Zusätzliche E-Mail-Adresse', {type: 'email', cls: 'full', val: v.email2})}
      ${f('telefon', 'Telefonnummer', {type: 'tel', ac: 'tel', val: v.telefon})}${f('handy', 'Handynummer', {req: true, type: 'tel', ac: 'tel', val: v.handy})}
      ${f('adresse', 'Adresse (Strasse und Nr.)', {req: true, ac: 'street-address', cls: 'full', val: v.adresse})}
      ${f('plz', 'Postleitzahl', {req: true, im: 'numeric', ac: 'postal-code', val: v.plz})}${f('ort', 'Ort', {req: true, ac: 'address-level2', val: v.ort})}
    </div></section>
    <section class="card"><h2><span data-show="jung">Erziehungsberechtigte Person</span><span data-show="alt">Zusätzliche Kontaktperson</span></h2>
      <p class="hint" data-show="jung">Bei Kindern und Jugendlichen unter 18 Jahren: Mutter, Vater oder eine andere erziehungsberechtigte Person.</p>
      <label class="anmcheck"><input type="checkbox" id="anmGleich"> Gleiche Adresse wie oben</label><div class="anmgrid">
      ${f('k_name', 'Vorname und Nachname', {reqJung: true, cls: 'full', val: k.name})}${f('k_email', 'E-Mail', {type: 'email', cls: 'full', val: k.email})}${f('k_email2', 'Zusätzliche E-Mail-Adresse', {type: 'email', cls: 'full', val: k.email2})}
      ${f('k_telefon', 'Telefonnummer', {type: 'tel', val: k.telefon})}${f('k_handy', 'Handynummer', {reqJung: true, type: 'tel', val: k.handy})}
      ${f('k_adresse', 'Adresse', {cls: 'full', val: k.adresse})}${f('k_plz', 'Postleitzahl', {im: 'numeric', val: k.plz})}${f('k_ort', 'Ort', {val: k.ort})}
    </div></section>
    <section class="card"><h2>Informationen zum Verein</h2><div class="anmgrid">
      ${f('jsNr', 'J+S-Nummer', {im: 'numeric', hint: 'Falls vorhanden (z. B. von einem J+S-Kurs)'})}
      ${f('ahvNr', 'AHV-Nummer', {im: 'numeric', ph: '756.____.____.__', hint: 'Braucht es für Jugend und Sport. Steht auf der Krankenkassenkarte.'})}
      ${f('iban', 'IBAN für die Entschädigung', {cls: 'full', show: 'staff', ph: 'CH.. .... .... .... .... .', hint: 'Für Trainer und Funktionäre, auf dein eigenes Konto'})}
    </div></section>
    <section class="card" data-show="spieler" data-feld="transfer"><h2>Früherer Verein</h2>
      <p class="anmds">Wichtig für den Spielerpass: War die Spielerin oder der Spieler schon einmal bei einem Fussballverein in der Schweiz oder im Ausland aktiv (mit Spielerpass oder Lizenz)? Ohne korrekte Angabe drohen dem Verein Bussen.</p>
      <div class="anmwahl"><label><input type="radio" name="transfer" value="nein"><span><b>Nein</b>, noch nie in einem Verein</span></label><label><input type="radio" name="transfer" value="ja"><span><b>Ja</b>, Wechsel von einem anderen Verein</span></label></div>
      <div class="anmgrid" data-show="transferJa" style="margin-top:12px">
        ${f('vorVerein', 'Letzter Verein', {req: true, cls: 'full', ph: 'z. B. FC Weinfelden'})}${f('vorLand', 'Land', {req: true, val: 'Schweiz'})}${f('vorBis', 'Bis wann (Monat/Jahr)', {ph: 'z. B. 06/2026'})}
      </div>
      <label class="anmcheck" data-show="transferNein" data-feld="keinVerein" style="margin-top:12px"><input type="checkbox" name="keinVerein"> Ich bestätige, dass die Spielerin oder der Spieler bisher bei keinem Fussballverein in der Schweiz oder im Ausland aktiv war. <b class="req">*</b></label>
    </section>
    <section class="card"><h2>Ausweis und Foto</h2><p class="hint">Mit dem Handy direkt fotografieren oder ein Bild auswählen. Pass oder ID-Karte gehen beide.</p><div class="anmdateien">
      ${Object.entries(ANM_DATEI).map(([kk, [l, req, h]]) => `<label class="anmdatei" data-feld="f_${kk}"><input type="file" data-datei="${kk}" accept="${kk === 'foto' ? 'image/*' : 'image/*,application/pdf'}"><span class="anmvor" id="vor_${kk}">${kk === 'foto' ? '🙂' : '🪪'}</span><b>${esc(l)}${req ? ' <span class="req">*</span>' : ''}</b><small>${esc(h)}</small></label>`).join('')}
    </div></section>
    <section class="card" data-show="spieler"><h2>Mitgliederbeitrag</h2><p class="anmds" id="anmBeitrag"></p>
      <label class="anmcheck" data-feld="beitragOk"><input type="checkbox" name="beitragOk"> Ich habe den Mitgliederbeitrag zur Kenntnis genommen. Die Rechnung kommt nach der Aufnahme. <b class="req">*</b></label></section>
    <section class="card"><h2>Beitrittserklärung</h2><p class="anmds">Mit der Anmeldung wirst du Mitglied des FC Frauenfeld. Dafür gilt unser Ehrenkodex.</p>
      <p><a class="btn" href="ehrenkodex.pdf" target="_blank" rel="noopener" style="text-decoration:none;color:var(--text)">📄 Ehrenkodex lesen (PDF)</a></p>
      <label class="anmcheck" data-feld="kodex"><input type="checkbox" name="kodex"> Ich akzeptiere den Ehrenkodex des FC Frauenfeld. <b class="req">*</b></label>
      <div data-show="spieler" style="margin-top:12px"><p class="anmds"><b>Mitarbeit im Verein:</b> Jedes Mitglied des FCF ist bereit, mindestens 4 Stunden pro Jahr aktiv im Verein mitzuhelfen. Bei Kindern hilft die Familie mit.</p>
      <label class="anmcheck" data-feld="mitarbeit"><input type="checkbox" name="mitarbeit"> Ich bin bereit, aktiv im Verein mitzuhelfen. <b class="req">*</b></label></div></section>
    <section class="card"><h2>Bemerkungen</h2><label class="anmfull"><textarea name="bemerkung" rows="3" maxlength="1500" placeholder="z. B. früherer Verein, Geschwister im Verein, Fragen"></textarea></label></section>
    <section class="card"><h2>Datenschutz</h2>${anmDsHTML(I.datenschutz || ANM_DS)}
      <label class="anmcheck" data-feld="zustimmung"><input type="checkbox" name="zustimmung"> Ich habe das gelesen und bin einverstanden. <b class="req">*</b></label>
      <label class="anmhp" aria-hidden="true">Firma<input name="firma" tabindex="-1" autocomplete="off"></label>
      <p class="neg" id="anmFehler" role="alert"></p>
      <button class="btn pri anmsenden" id="anmSenden" type="button">Anmeldung absenden</button>
      <p class="hint" style="text-align:center">Mit <b class="req">*</b> markierte Felder sind Pflicht.</p></section></div>
  </form>`;
}
function anmWerte(){
  const F = $('#anmForm'), g = n => (F.querySelector(`[name=${n}]`)?.value || '').trim(), r = n => F.querySelector(`[name=${n}]:checked`)?.value || '';
  const von = r('ausgefuelltVon') || 'eltern';
  return {ausgefuelltVon: von, rolle: von === 'eltern' ? 'mitglied' : r('rolle') || 'mitglied', vorname: g('vorname'), nachname: g('nachname'), geburtsdatum: g('geburtsdatum'), geschlecht: r('geschlecht'), teamId: g('teamId'),
    email: g('email'), email2: g('email2'), telefon: g('telefon'), handy: g('handy'), adresse: g('adresse'), plz: g('plz'), ort: g('ort'),
    kontakt: {name: g('k_name'), email: g('k_email'), email2: g('k_email2'), telefon: g('k_telefon'), handy: g('k_handy'), adresse: g('k_adresse'), plz: g('k_plz'), ort: g('k_ort')},
    jsNr: g('jsNr'), ahvNr: g('ahvNr'), iban: g('iban'), bemerkung: g('bemerkung'), zustimmung: !!F.querySelector('[name=zustimmung]')?.checked,
    kodex: !!F.querySelector('[name=kodex]')?.checked, mitarbeit: !!F.querySelector('[name=mitarbeit]')?.checked,
    beitragOk: !!F.querySelector('[name=beitragOk]')?.checked, transfer: r('transfer'), vorVerein: g('vorVerein'), vorLand: g('vorLand'), vorBis: g('vorBis'), keinVerein: !!F.querySelector('[name=keinVerein]')?.checked};
}
function anmUpdate(){
  const F = $('#anmForm'); if (!F) return;
  const d = anmWerte(), a = anmAlter(d.geburtsdatum), jung = d.ausgefuelltVon === 'eltern' || (a >= 0 && a < 18);
  const an = {eltern: d.ausgefuelltVon === 'eltern', selbst: d.ausgefuelltVon !== 'eltern', staff: ANM_STAFF.includes(d.rolle), spieler: d.rolle === 'mitglied', transferJa: d.transfer === 'ja', transferNein: d.transfer === 'nein', jung, alt: !jung};
  // Weiche: Jungs mit Jahrgang G bis D auf die Warteliste, alle anderen und Kinder mit Platz ins ganze Formular
  const ab = !ANM_PLATZ && d.rolle === 'mitglied' ? anmS.info?.wartelisteAb : 0, gut = a >= 3 && a <= 99, inG = !!ab && gut && +d.geburtsdatum.slice(0, 4) >= ab;
  an.fragtG = inG; an.wl = inG && d.geschlecht === 'm'; an.wartetG = !!ab && (gut ? inG && !d.geschlecht : d.ausgefuelltVon === 'eltern'); an.voll = !an.wl && !an.wartetG; an.wTransferJa = F.querySelector('[name=w_transfer]:checked')?.value === 'ja';
  F.querySelectorAll('[data-show]').forEach(el => { el.hidden = !an[el.dataset.show]; });
  const b = $('#anmBeitrag'); if (b) b.innerHTML = anmBeitragText(d.teamId);
}
/* Jahresbeitrag (feste Ansätze, kommen vom Server pro Team): mit Team genau, sonst die Übersicht */
const ANM_BEITRAG_TXT = 'Junioren G: CHF 300<br>Ab Junioren F, alle Junioren und Juniorinnen: CHF 450<br>Aktive (Frauen und Herren): CHF 500<br>Senioren: CHF 400';
function anmBeitragText(teamId){
  const t = ((anmS.info || {}).teams || []).find(x => x.id === teamId && x.beitrag > 0);
  if (t) return `Jahresbeitrag für ${esc(t.name)}: <b style="white-space:nowrap;color:var(--text)">CHF ${esc(t.beitrag)}</b>.`;
  return 'Der Jahresbeitrag richtet sich nach dem Team:<br>' + ANM_BEITRAG_TXT;
}
function anmFehler(msg, feld){
  const wl = !$('#wlFehler').closest('[data-show]').hidden, fe = $(wl ? '#wlFehler' : '#anmFehler'); fe.textContent = msg || '';
  $('#anmForm').querySelectorAll('.anmerr').forEach(el => el.classList.remove('anmerr'));
  if (!feld) return;
  const el = $('#anmForm').querySelector(`[name=${feld}]`)?.closest('label') || $('#anmForm').querySelector(`[data-feld=${feld}]`);
  if (el) { el.classList.add('anmerr'); el.scrollIntoView({behavior: 'smooth', block: 'center'}); setTimeout(() => el.querySelector('input,select,textarea')?.focus({preventScroll: true}), 400); }
  if (!el || !['zustimmung', 'kodex', 'mitarbeit', 'keinVerein', 'transfer', 'beitragOk'].includes(feld)) setTimeout(() => { if (el) return; fe.scrollIntoView({block: 'center'}); }, 0);
}
function anmPruefen(d){
  const a = anmAlter(d.geburtsdatum), jung = d.ausgefuelltVon === 'eltern' || (a >= 0 && a < 18), mail = s => /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(s);
  if (!d.vorname) return ['Bitte den Vornamen angeben', 'vorname'];
  if (!d.nachname) return ['Bitte den Nachnamen angeben', 'nachname'];
  if (a < 3 || a > 99) return ['Bitte den Geburtstag prüfen', 'geburtsdatum'];
  if (!mail(d.email)) return ['Bitte eine gültige E-Mail angeben', 'email'];
  if (d.email2 && !mail(d.email2)) return ['Zusätzliche E-Mail ist ungültig', 'email2'];
  if (!d.handy) return ['Bitte die Handynummer angeben', 'handy'];
  if (!d.adresse) return ['Bitte die Adresse angeben', 'adresse'];
  if (!d.plz) return ['Bitte die Postleitzahl angeben', 'plz'];
  if (!d.ort) return ['Bitte den Ort angeben', 'ort'];
  if (jung && !d.kontakt.name) return ['Bitte Vor- und Nachname der erziehungsberechtigten Person angeben', 'k_name'];
  if (jung && !d.kontakt.handy && !d.kontakt.telefon) return ['Bitte die Handynummer der erziehungsberechtigten Person angeben', 'k_handy'];
  if (d.kontakt.email && !mail(d.kontakt.email)) return ['E-Mail der Kontaktperson ist ungültig', 'k_email'];
  if (d.kontakt.email2 && !mail(d.kontakt.email2)) return ['Zusätzliche E-Mail der Kontaktperson ist ungültig', 'k_email2'];
  if (d.ahvNr && !anmAhvOk(d.ahvNr)) return ['Die AHV-Nummer stimmt nicht. Sie beginnt mit 756 und hat 13 Ziffern.', 'ahvNr'];
  if (ANM_STAFF.includes(d.rolle) && d.iban && !anmIbanOk(d.iban)) return ['Die IBAN stimmt nicht. Bitte prüfen.', 'iban'];
  if (d.rolle === 'mitglied') {
    if (!d.transfer) return ['Bitte angeben, ob schon einmal in einem anderen Fussballverein gespielt wurde', 'transfer'];
    if (d.transfer === 'ja' && !d.vorVerein) return ['Bitte den letzten Verein angeben', 'vorVerein'];
    if (d.transfer === 'ja' && !d.vorLand) return ['Bitte das Land des letzten Vereins angeben', 'vorLand'];
    if (d.transfer === 'nein' && !d.keinVerein) return ['Bitte bestätigen, dass bisher kein Verein im In- oder Ausland', 'keinVerein'];
  }
  for (const [k, [l, req]] of Object.entries(ANM_DATEI)) if (req && !anmS.files[k]) return [`Bitte ${l} hochladen`, 'f_' + k];
  if (d.rolle === 'mitglied' && !d.beitragOk) return ['Bitte den Mitgliederbeitrag bestätigen', 'beitragOk'];
  if (!d.kodex) return ['Bitte den Ehrenkodex akzeptieren', 'kodex'];
  if (d.rolle === 'mitglied' && !d.mitarbeit) return ['Bitte die Mitarbeit im Verein bestätigen', 'mitarbeit'];
  if (!d.zustimmung) return ['Bitte den Datenschutz-Hinweis bestätigen', 'zustimmung'];
  return null;
}
async function anmDatei(inp){
  const typ = inp.dataset.datei, f = inp.files[0], vor = $('#vor_' + typ), box = inp.closest('.anmdatei');
  if (!f) return;
  box.classList.remove('anmerr', 'ok'); vor.innerHTML = '⏳';
  try {
    let url;
    if (f.type === 'application/pdf') {
      if (f.size > 6e6) throw new Error('PDF ist zu gross (max. 6 MB)');
      url = await new Promise((ok, err) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => err(new Error('Datei nicht lesbar')); r.readAsDataURL(f); });
      vor.innerHTML = '📄';
    } else {
      url = await bildVerkleinern(f, typ === 'foto' ? 1200 : 2000).catch(() => { throw new Error('Dieses Bildformat geht nicht. Bitte ein Foto (JPG/PNG) oder PDF wählen.'); });
      vor.innerHTML = `<img src="${url}" alt="">`;
    }
    anmS.files[typ] = url; box.classList.add('ok'); box.querySelector('small').textContent = `${f.name.slice(0, 40)} ✓`;
    if ($('#anmFehler').textContent.includes(ANM_DATEI[typ][0])) anmFehler('');
  } catch(e){ delete anmS.files[typ]; vor.innerHTML = '⚠️'; box.classList.add('anmerr'); box.querySelector('small').textContent = e.message; inp.value = ''; }
}
/* Kurzes Formular: Junge auf die Team-Warteliste */
async function anmWlSenden(){
  const F = $('#anmForm'), g = n => (F.querySelector(`[name=${n}]`)?.value || '').trim(), b = $('#anmWl'), w = anmWerte();
  const d = {vorname: w.vorname, nachname: w.nachname, geburtsdatum: w.geburtsdatum, eltern: g('w_eltern'), email: g('w_email'), handy: g('w_handy'), transfer: F.querySelector('[name=w_transfer]:checked')?.value || '', vorVerein: g('w_vorVerein'), zustimmung: F.querySelector('[name=w_zustimmung]').checked};
  const fe = !d.vorname ? ['Bitte den Vornamen angeben', 'vorname'] : !d.nachname ? ['Bitte den Nachnamen angeben', 'nachname'] : !d.eltern ? ['Bitte Vor- und Nachname eines Elternteils angeben', 'w_eltern'] : !/^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(d.email) ? ['Bitte eine gültige E-Mail angeben', 'w_email'] : !d.handy ? ['Bitte die Handynummer angeben', 'w_handy']
    : !d.transfer ? ['Bitte angeben, ob dein Kind schon in einem Verein gespielt hat', 'w_transfer'] : d.transfer === 'ja' && !d.vorVerein ? ['Bitte den letzten Verein angeben', 'w_vorVerein'] : !d.zustimmung ? ['Bitte den Datenschutz-Hinweis bestätigen', 'w_zustimmung'] : null;
  if (fe) return anmFehler(...fe);
  anmFehler(''); b.disabled = true; b.textContent = 'Wird gesendet …';
  try {
    await anmFetch({aktion: 'warteliste', daten: d, hp: F.querySelector('[name=firma]').value, ms: Date.now() - anmS.t0});
    anmS.fertig = {...d, warteliste: true}; anmS.vorlage = {ausgefuelltVon: 'eltern', nachname: d.nachname, kontakt: {name: d.eltern, email: d.email, handy: d.handy}}; anmRender();
  } catch(e){ b.disabled = false; b.textContent = 'Auf die Warteliste setzen'; anmFehler(e.message, e.feld); }
}
async function anmSenden(){
  const d = anmWerte(), b = $('#anmSenden'), fe = anmPruefen(d);
  if (fe) return anmFehler(...fe);
  anmFehler(''); b.disabled = true; b.textContent = 'Wird gesendet …';
  if (d.ahvNr) d.ahvNr = anmAhvFmt(d.ahvNr);
  try {
    await anmFetch({aktion: 'senden', daten: d, dateien: anmS.files, hp: $('#anmForm [name=firma]').value, ms: Date.now() - anmS.t0, quelle: ANM ? 'qr-' + ANM : 'link'});
    anmS.fertig = d; anmS.vorlage = d; anmRender();
  } catch(e){ b.disabled = false; b.textContent = 'Anmeldung absenden'; anmFehler(e.message, e.feld); }
}
function anmDankeHTML(){
  const d = anmS.fertig;
  if (d.warteliste) return `<div class="anm"><div class="anmkopf"><img src="logo.png" alt=""><div><h1>Danke!</h1><p>${esc(anmS.info?.verein || 'FC Frauenfeld')}</p></div></div>
    <div class="card anmdanke"><div style="font-size:44px">✅</div><h2>${esc(d.vorname)} ist auf der Warteliste.</h2><p>Du bekommst gleich eine Bestätigung an <b>${esc(d.email)}</b>. Wir melden uns, wenn ihr zu einem Training eingeladen seid.</p>
    <a class="btn pri" href="fussball/" style="text-decoration:none">Bis dahin mitspielen: FCF Flex und Play</a><button class="btn" id="anmNochmal" type="button" style="margin-top:10px">Weiteres Kind melden</button></div></div>`;
  return `<div class="anm"><div class="anmkopf"><img src="logo.png" alt=""><div><h1>Danke!</h1><p>${esc(anmS.info?.verein || 'FC Frauenfeld')}</p></div></div>
    <div class="card anmdanke"><div style="font-size:44px">✅</div><h2>Die Anmeldung von ${esc(d.vorname)} ${esc(d.nachname)} ist eingegangen.</h2>
    <p>Du bekommst gleich eine Bestätigung an <b>${esc(d.email)}</b>. Wir prüfen die Angaben und melden uns, falls etwas fehlt.</p>
    <button class="btn" id="anmNochmal" type="button">Weitere Person anmelden (z. B. Geschwister)</button>
    <p class="hint">Kontakt und Adresse werden übernommen.</p></div></div>`;
}
document.addEventListener('change', e => {
  if (ANM === null || !e.target.closest('#anmForm')) return;
  const t = e.target;
  if (t.dataset.datei) return anmDatei(t);
  if (t.id === 'anmGleich' && t.checked) { const F = $('#anmForm'); ['adresse', 'plz', 'ort'].forEach(n => { F.querySelector(`[name=k_${n}]`).value = F.querySelector(`[name=${n}]`).value; }); }
  if (t.name === 'ahvNr' && t.value) t.value = anmAhvFmt(t.value);
  if (t.name === 'iban' && t.value) t.value = anmIbanFmt(t.value);
  const err = t.closest('.anmerr'); if (err) { err.classList.remove('anmerr'); $('#anmFehler').textContent = $('#wlFehler').textContent = ''; }
  anmUpdate();
});
document.addEventListener('click', e => {
  if (ANM === null) return;
  if (e.target.closest('#anmSenden')) anmSenden();
  if (e.target.closest('#anmWl')) anmWlSenden();
  const wl = e.target.closest('[data-wl]'); if (wl) { wl.disabled = true; anmListeLink(wl.dataset.wl); }
  if (e.target.closest('#anmNochmal')) { anmS.fertig = null; anmRender(); window.scrollTo(0, 0); }
});

/* --- intern: Neuanmeldungen (nur Admin) --- */
const anmZu = () => { const d = $('#dlg'); if (d.open) d.close('cancel'); };
const anmDarf = () => src?.kind === 'sb' && (istAdmin() || istGS());
const anmCheckListe = a => ANM_CHECK.filter(c => !c[2] || c[2](a));
const anmFortschritt = a => { const l = anmCheckListe(a); return [l.filter(c => a.checkliste?.[c[0]]).length, l.length]; };
const anmOffen = a => !['erledigt', 'abgelehnt'].includes(a.status);
function anmStatusNeu(a){
  if (a.status === 'abgelehnt') return 'abgelehnt';
  const [n, m] = anmFortschritt(a);
  return n === m ? 'erledigt' : a.status === 'rueckfrage' ? 'rueckfrage' : n ? 'in_arbeit' : 'neu';
}
V.anmeldungen = () => anmDarf() && src.mfaSperre ? pageTop('Neuanmeldungen', false) : anmDarf() ? pageTop('Neuanmeldungen', false) + '<div class="card" id="anmCard"><p class="muted">Lade …</p></div>' : pageTop('Neuanmeldungen', false) + '<div class="card empty">Nur für Admins und die Geschäftsstelle.</div>';
async function anmLaden(){
  if (!$('#anmCard')) return;
  try { ui.anmRows = (await sb('anmeldungen?select=*')).sort((a, b) => String(b.erstellt).localeCompare(String(a.erstellt))); }
  catch(e){ $('#anmCard').innerHTML = `<p class="neg">Konnte nicht geladen werden: ${esc(e.message)}</p>`; return; }
  src.anmOffen = ui.anmRows.filter(anmOffen).length; renderNav();
  const alt = ui.anmRows.filter(a => (a.dateien || []).length && Date.now() - new Date(a.erstellt) > 90 * 864e5);
  for (const a of alt) { await mgFotoSichern(a).catch(() => {}); await anmDateienLoeschen(a, true).catch(() => {}); }   // die Frist gilt, auch wenn das Sichern nicht geht
  if (alt.length) toast(`Ausweis und Foto von ${alt.length} Anmeldung(en) nach 90 Tagen gelöscht`);
  anmListe(); anmFotoAuto(ui.anmRows);
}
function anmListe(){
  const el = $('#anmCard'); if (!el) return;
  const rows = ui.anmRows || [], tab = ui.anmTab || 'offen', q = (ui.anmQ || '').toLowerCase();
  const n = {offen: rows.filter(anmOffen).length, erledigt: rows.filter(a => !anmOffen(a)).length, alle: rows.length};
  const liste = rows.filter(a => tab === 'alle' || (tab === 'offen') === anmOffen(a)).filter(a => !q || `${a.vorname} ${a.nachname} ${a.email} ${tname(a.teamId)}`.toLowerCase().includes(q));
  const smO = anmSmOffen();
  el.innerHTML = `<h2>Neuanmeldungen <small>aus dem Online-Formular</small></h2>
    <div class="toolbar"><div class="tabs kattabs" style="margin:0">${[['offen', 'Offen'], ['erledigt', 'Erledigt / abgelehnt'], ['alle', 'Alle']].map(([k, l]) => `<a data-anm="tab" data-k="${k}" class="${tab === k ? 'on' : ''}">${l}<span class="cnt">${n[k]}</span></a>`).join('')}</div>
      <input type="search" id="anmQ" placeholder="Name, E-Mail, Team" value="${esc(ui.anmQ || '')}" style="width:200px">
      <span style="flex:1"></span>${smO.length ? `<button class="btn" data-anm="paket" title="Eine Datei für das Lesezeichen «FCF: Sportmember importieren»">⇩ Paket Sportmember (${smO.length})</button>` : ''}<button class="btn" data-anm="qr">📱 QR-Code &amp; Aushang</button>${istAdmin() ? '<button class="btn" data-anm="setup">⚙ Formular</button>' : ''}</div>
    ${D.einstellungen.anmeldung?.offen === false ? '<div class="notice">Das Formular ist zurzeit geschlossen (⚙ Formular).</div>' : ''}
    ${liste.length ? `<div class="tw"><table><thead><tr><th class="ns">Eingang</th><th class="ns">Name</th><th class="ns">Jahrgang</th><th class="ns">Rolle</th><th class="ns">Team</th><th class="ns">E-Mail</th><th class="ns">Checkliste</th><th class="ns">Status</th></tr></thead><tbody>
      ${liste.map(a => { const [x, y] = anmFortschritt(a), st = ANM_STATUS[a.status] || [a.status, '']; return `<tr data-anm="open" data-id="${esc(a.id)}" style="cursor:pointer">
        <td>${esc(new Date(a.erstellt).toLocaleDateString('de-CH'))}</td><td><span><b>${esc(a.nachname)}</b> ${esc(a.vorname)}${a.daten?.ausgefuelltVon === 'eltern' ? ' <span class="hint">· Eltern</span>' : ''}</span></td><td>${anmSp(a) ? '–' : esc(String(a.geburtsdatum || '').slice(0, 4))}</td>
        <td>${esc(ANM_ROLLEN_ALLE[a.rolle] || a.rolle || '')}${anmSp(a) && a.daten?.spieler ? ` <span class="hint">· ${esc(a.daten.spieler)}</span>` : ''}</td><td>${esc(a.teamId ? tname(a.teamId) : '–')}</td><td>${esc(a.email || '')}</td>
        <td><span class="minibar"><i style="width:${y ? x / y * 100 : 0}%"></i></span>${x}/${y}</td><td><span class="tag ${st[1]}">${esc(st[0])}</span>${(a.dateien || []).length ? (anmSp(a) ? ' <span title="Logo vorhanden">🖼️</span>' : ' <span title="Ausweis/Foto vorhanden">🪪</span>') : ''}</td></tr>`; }).join('')}
      </tbody></table></div>` : `<p class="muted">${rows.length ? 'Keine Anmeldungen in dieser Auswahl.' : 'Noch keine Anmeldungen. Mit «📱 QR-Code & Aushang» kannst du den Link verteilen.'}</p>`}
    <p class="hint">Link zum Formular: <a href="${esc(anmLink())}" target="_blank" rel="noopener">${esc(anmLink())}</a>. Ausweis und Foto werden gelöscht, sobald du sie nicht mehr brauchst, spätestens nach 90 Tagen. Erledigte und abgelehnte Anmeldungen löscht der Server 90 Tage nach Abschluss.</p>`;
  $('#anmQ').oninput = e => { ui.anmQ = e.target.value; const p = e.target.selectionStart; anmListe(); const i = $('#anmQ'); i.focus(); i.setSelectionRange(p, p); };
}
async function anmPatch(a, felder){
  ui.btEin = null;   // Eintritte für «Beiträge» neu laden
  const neu = {...felder, geaendert: new Date().toISOString(), geaendertVon: src.user};
  Object.assign(a, neu); a.status = neu.status = felder.status || anmStatusNeu(a);
  await sb(`anmeldungen?id=eq.${encodeURIComponent(a.id)}`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify(neu)});
  src.anmOffen = (ui.anmRows || []).filter(anmOffen).length; renderNav(); anmListe();
  const el = $(`#dlg[open] [data-fotost="${CSS.escape(a.id)}"]`); anmFotoAuto([a]); if (el) el.innerHTML = anmFotoStand(a);
}
const anmSmOffen = () => (ui.anmRows || []).filter(a => anmOffen(a) && anmSmTeam(a) && a.checkliste?.geprueft && !a.checkliste?.sm);   // nur geprüfte
const anmHaken = (a, key) => ({...(a.checkliste || {}), [key]: {am: new Date().toISOString(), von: src.user}});
async function anmDateiUrl(pfad){ const j = await sbStorage('POST', `object/sign/anmeldungen/${pfad}`, JSON.stringify({expiresIn: 900}), {'Content-Type': 'application/json'}); return sbCfg().url + '/storage/v1' + j.signedURL; }
async function anmDateienLoeschen(a, still){
  const pf = (a.dateien || []).map(d => d.pfad); if (!pf.length) return;
  await sbStorage('DELETE', 'object/anmeldungen', JSON.stringify({prefixes: pf}), {'Content-Type': 'application/json'});
  await anmPatch(a, {dateien: [], dateienGeloescht: new Date().toISOString(), checkliste: anmHaken(a, 'geloescht')});
  if (!still) toast('Ausweis und Foto gelöscht');
}
function anmDetail(id){
  const a = (ui.anmRows || []).find(x => x.id === id); if (!a) return;
  if (anmSp(a)) return anmSpDetail(a);
  anmZu(); const d = a.daten || {}, k = d.kontakt || {}, st = ANM_STATUS[a.status] || [a.status, ''];
  const zeile = (l, v) => v ? `<tr><td class="muted">${esc(l)}</td><td>${esc(v)}</td><td><button type="button" class="btn sm ghost" data-kopie="${esc(v)}" title="Kopieren">📋</button></td></tr>` : '';
  const block = (t, z) => { const h = z.join(''); return h ? `<tr><td colspan="3" class="anmblock">${t}</td></tr>${h}` : ''; };
  const ch = a.checkliste || {};
  dialog(`${a.vorname} ${a.nachname}`, `<div class="anmdetail">
    <p class="hint" style="margin:0 0 10px"><span class="tag ${st[1]}">${esc(st[0])}</span> Eingang ${esc(new Date(a.erstellt).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}))}${d.ausgefuelltVon === 'eltern' ? ' · von den Eltern ausgefüllt' : ''}${a.quelle?.startsWith('qr-') ? ' · über QR-Code ' + esc(tname(a.quelle.slice(3))) : ''}</p>
    <div class="anmcols"><div><h3>Angaben <small class="hint">in der Reihenfolge von Club Corner, 📋 kopiert</small></h3><table class="anmtab"><tbody>
      ${block('Rolle', [zeile('Rolle im Verein', ANM_ROLLEN_ALLE[a.rolle] || a.rolle), zeile('Team', a.teamId ? tname(a.teamId) : 'Weiss nicht / Probetraining')])}
      ${block('Persönliche Informationen', [zeile('Vorname', d.vorname), zeile('Nachname', d.nachname), zeile('Geburtstag', anmDatum(d.geburtsdatum) + (d.alter !== undefined ? ` (${anmAlter(d.geburtsdatum)} J.)` : '')), zeile('Geschlecht', {m: 'männlich', w: 'weiblich'}[d.geschlecht])])}
      ${block('Kontaktdaten', [zeile('E-Mail', d.email), zeile('Zusätzliche E-Mail', d.email2), zeile('Telefonnummer', d.telefon), zeile('Handynummer', d.handy), zeile('Adresszeile 1', d.adresse), zeile('Postleitzahl', d.plz), zeile('Stadt', d.ort)])}
      ${block('Zusätzliche Kontaktperson', [zeile('Name', k.name), zeile('E-Mail', k.email), zeile('Zusätzliche E-Mail', k.email2), zeile('Telefonnummer', k.telefon), zeile('Handynummer', k.handy), zeile('Adresszeile 1', k.adresse), zeile('Postleitzahl', k.plz), zeile('Stadt', k.ort)])}
      ${block('Informationen zum Verein', [zeile('J+S-Nummer', d.jsNr), zeile('AHV-Nummer', d.ahvNr), zeile('IBAN', d.iban ? anmIbanFmt(d.iban) : '')])}
      ${a.rolle === 'mitglied' ? block('Früherer Verein', [zeile('Schon in einem Verein', d.transfer === 'ja' ? 'Ja, Transfer' : d.transfer === 'nein' ? 'Nein' : 'nicht gefragt'), zeile('Letzter Verein', d.vorVerein), zeile('Land', d.vorLand), zeile('Bis', d.vorBis), zeile('Bestätigt', d.keinVerein ? 'kein Verein im In- oder Ausland, ' + new Date(d.keinVerein).toLocaleDateString('de-CH') : '')]) : ''}
      ${a.rolle === 'mitglied' ? block('Mitgliederbeitrag', [zeile('Jahresbeitrag', d.beitrag ? `CHF ${d.beitrag}` : (d.beitragOk ? 'je nach Team, noch offen' : '')), zeile('Zur Kenntnis genommen', d.beitragOk ? new Date(d.beitragOk).toLocaleDateString('de-CH') : '')]) : ''}
      ${block('Beitrittserklärung', [zeile('Ehrenkodex', d.kodex ? 'akzeptiert ' + new Date(d.kodex).toLocaleDateString('de-CH') : ''), zeile('Mitarbeit 4 Std./Jahr', d.mitarbeit ? 'zugesagt ' + new Date(d.mitarbeit).toLocaleDateString('de-CH') : '')])}
      ${block('Bemerkungen', [zeile('Bemerkung', d.bemerkung)])}
    </tbody></table></div>
    <div><div id="anmUeb">${anmUebertragen(a)}</div><h3>Ausweis und Foto</h3><div class="anmbilder" id="anmBilder">${(a.dateien || []).length ? a.dateien.map(f => `<a class="anmbild" data-pfad="${esc(f.pfad)}" target="_blank" rel="noopener"><span>${f.mime === 'application/pdf' ? '📄' : '⏳'}</span><small>${esc(ANM_DATEI[f.typ]?.[0] || f.typ)}</small></a>`).join('') : `<p class="muted">${a.dateienGeloescht ? 'Gelöscht am ' + esc(new Date(a.dateienGeloescht).toLocaleDateString('de-CH')) : 'Keine Dateien'}</p>`}</div><p class="hint" data-fotost="${esc(a.id)}">${anmFotoStand(a)}</p>
      <h3>Checkliste</h3><div class="anmcheckl">${anmCheckListe(a).map(([key, l]) => `<label><input type="checkbox" data-haken="${key}" ${ch[key] ? 'checked' : ''} ${key === 'geloescht' && (a.dateien || []).length ? 'disabled' : ''}><span>${esc(l)}${ch[key] ? `<small class="hint"> · ${esc(new Date(ch[key].am).toLocaleDateString('de-CH'))} ${esc(String(ch[key].von || '').split('@')[0])}</small>` : ''}</span></label>`).join('')}</div>
      ${a.rolle === 'mitglied' ? `<div id="anmBtr">${btAnmBlock(a)}</div>` : ''}
      <div class="form" style="margin-top:12px"><label>Club-Corner-Mitgliedsnummer<input name="ccNr" value="${esc(a.ccNr || '')}" placeholder="nach dem Erfassen"></label>
        ${anmSmTeam(a) ? `<label>Mitgliedsnummer in Sportmember<span style="display:flex;gap:6px;align-items:center"><span class="tag ${a.ccNr ? 'pau' : 'ein'}" id="anmSmNr">${esc(anmSmNr(a))}</span><button type="button" class="btn sm ghost" data-kopie="${esc(anmSmNr(a))}" title="Kopieren">📋</button></span><small class="hint">${a.ccNr ? 'PersonID aus Club Corner.' : 'Vorläufig. Sobald die PersonID eingetragen ist, kommt sie mit dem nächsten Import unter Importe › Sportmember dorthin.'}</small></label>` : ''}
        <label>Status<select name="status">${Object.entries(ANM_STATUS).map(([s2, [l]]) => `<option value="${s2}" ${a.status === s2 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="full">Notiz (intern)<textarea name="notiz" rows="2">${esc(a.notiz || '')}</textarea></label></div>
    </div></div></div>`,
    `<button type="button" class="btn gefahr" data-ab="loeschen" style="margin-right:auto">Anmeldung löschen</button>
     ${(a.dateien || []).length ? '<button type="button" class="btn" data-ab="dateien">🗑 Ausweis &amp; Foto löschen</button>' : ''}
     <button type="button" class="btn" data-ab="rueckfrage">✉ Rückfrage</button><button type="button" class="btn" data-ab="willkommen">✉ Begrüssung</button>
     ${ANM_STAFF.includes(a.rolle) && !a.personId && istAdmin() ? '<button type="button" class="btn" data-ab="person">👤 Als Person übernehmen</button>' : ''}
     ${a.personId && idx.p[a.personId] && istAdmin() ? '<button type="button" class="btn" data-ab="abgleich" title="Angaben der Anmeldung mit der Person vergleichen">⇄ Mit Person abgleichen</button>' : ''}
     <button class="btn pri" value="cancel">Fertig</button>`);
  $('#dlg').classList.add('breit');
  (a.dateien || []).forEach(async f => { const el = $(`#anmBilder [data-pfad="${CSS.escape(f.pfad)}"]`); try { const u = await anmDateiUrl(f.pfad); el.href = u; if (f.mime !== 'application/pdf') el.querySelector('span').innerHTML = `<img src="${esc(u)}" alt="">`; } catch(e){ el.querySelector('span').textContent = '⚠️'; } });
  const B = $('#dlgBody'), fehler = e => toast('Nicht gespeichert: ' + e.message), ueb = () => { const u = $('#anmUeb'); if (u?.isConnected) u.innerHTML = anmUebertragen(a); };
  if (!ui.foRows && foDarf()) foLaden().then(ueb).catch(() => {});
  B.onclick = async e => {
    if (e.target.closest('[data-ab=beitrag]')) return btAnmRechnen(a);
    const w = e.target.closest('[data-ueb]');
    if (w?.dataset.ueb === 'paket') { w.disabled = true; await anmPaket([a]); await anmLaden(); return anmDetail(a.id); }
    if (e.target.closest('[data-ab=mgfoto]')) return mgFotoAusAnm(a);
    if (w?.dataset.ueb === 'nr') { try { await anmPatch(a, {ccNr: w.dataset.nr}); } catch(err){ return fehler(err); } return anmDetail(a.id); }
    if (w?.dataset.ueb === 'pruefen') { w.disabled = true; w.textContent = 'Lade Sportmember …'; await smLaden(); await anmLaden(); const x = (ui.anmRows || []).find(y => y.id === a.id) || a, f = anmSmFund(x); toast(ui.sm?.fehler ? 'Sportmember: ' + ui.sm.fehler : f?.art === 'mehrere' ? 'Name mehrmals vorhanden' : f?.art !== 'da' ? 'Noch nicht in Sportmember' : !f.team ? 'In Sportmember, aber nicht im Team' : f.nrOk ? 'Im Team ✓' : 'Ist im Team, aber die Nummer fehlt oder ist anders'); return anmDetail(a.id); }
    const c = e.target.closest('[data-kopie]'); if (c) { navigator.clipboard?.writeText(c.dataset.kopie).then(() => toast('Kopiert: ' + c.dataset.kopie), () => toast('Kopieren nicht möglich')); } };
  B.onchange = async e => {
    const t = e.target;
    if (t.dataset.haken) { const c = {...(a.checkliste || {})}; if (t.checked) c[t.dataset.haken] = {am: new Date().toISOString(), von: src.user}; else delete c[t.dataset.haken];
      const vorher = a.status; await anmPatch(a, {checkliste: c}).catch(fehler); B.querySelector('[name=status]').value = a.status;
      if (a.status === 'erledigt' && vorher !== 'erledigt') toast('Alles erledigt 🎉'); else toast('Gespeichert'); ueb();
      if (t.dataset.haken === 'cc' && t.checked && !a.ccNr) B.querySelector('[name=ccNr]').focus(); return; }
    if (['ccNr', 'notiz', 'status'].includes(t.name)) { await anmPatch(a, {[t.name]: t.value.trim(), ...(t.name === 'status' ? {status: t.value} : {})}).catch(fehler); toast('Gespeichert');
      const nr = B.querySelector('#anmSmNr'); if (nr && t.name === 'ccNr') { nr.textContent = anmSmNr(a); nr.className = 'tag ' + (a.ccNr ? 'pau' : 'ein'); nr.nextElementSibling.dataset.kopie = anmSmNr(a); } ueb(); }
  };
  $('#dlgFoot').onclick = async e => {
    const ab = e.target.closest('[data-ab]')?.dataset.ab; if (!ab) return;
    if (ab === 'dateien') { anmZu(); const f = anmFoto(a) && a.status !== 'abgelehnt';
      if (!await frage(`Ausweis und Foto dieser Anmeldung endgültig löschen? Das geht nicht rückgängig.${f ? ' Das Foto wird zuerst unter «Mitglieder» gesichert, falls dort noch keines ist.' : ''}`, 'Löschen', true)) return anmDetail(a.id);
      let g = ''; try { g = await mgFotoSichern(a); }
      catch(e2){ if (!await frage(`Das Foto ist nicht gesichert: ${e2.message}. Wenn du trotzdem löschst, ist es in der App weg.`, 'Trotzdem löschen', true)) return anmDetail(a.id); }
      try { await anmDateienLoeschen(a, true); toast(g === 'neu' ? 'Foto unter «Mitglieder» gesichert, Dateien gelöscht' : g === 'da' ? 'Dateien gelöscht, das Foto unter «Mitglieder» bleibt' : 'Ausweis und Foto gelöscht'); } catch(e2){ fehler(e2); }
      return anmDetail(a.id); }
    if (ab === 'loeschen') { anmZu(); if (!await frage(`Anmeldung von ${a.vorname} ${a.nachname} mit allen Dateien endgültig löschen?`, 'Löschen', true)) return anmDetail(a.id);
      try { if ((a.dateien || []).length) await sbStorage('DELETE', 'object/anmeldungen', JSON.stringify({prefixes: a.dateien.map(f => f.pfad)}), {'Content-Type': 'application/json'}); await sbDelete('anmeldungen', ['id'], {id: a.id}); ui.anmRows = ui.anmRows.filter(x => x !== a); src.anmOffen = ui.anmRows.filter(anmOffen).length; renderNav(); anmListe(); toast('Anmeldung gelöscht'); } catch(err){ toast('Nicht gelöscht: ' + err.message); }
      return; }
    if (ab === 'person') return anmPerson(a);
    if (ab === 'abgleich') return anmAbgleich(a);
    if (ab === 'rueckfrage' || ab === 'willkommen') return anmMail(a, ab);
  };
}
/* Sponsoring-Anfrage: eigene Ansicht mit Paketen, Logo und Übernahme ins Patronat */
function anmSpDetail(a){
  anmZu(); const d = a.daten || {}, st = ANM_STATUS[a.status] || [a.status, ''], ch = a.checkliste || {};
  const zeile = (l, v) => v ? `<tr><td class="muted">${esc(l)}</td><td>${esc(v)}</td><td><button type="button" class="btn sm ghost" data-kopie="${esc(v)}" title="Kopieren">📋</button></td></tr>` : '';
  const block = (t, z) => { const h = z.join(''); return h ? `<tr><td colspan="3" class="anmblock">${t}</td></tr>${h}` : ''; };
  const spieler = (d.paketeDetails || []).some(x => x.spieler) || (d.pakete || []).includes('spieler'), karte = d.patronatId && (ui.pt?.l || []).find(p => p.id === d.patronatId);
  dialog(`Sponsoring: ${d.firma || a.nachname}`, `<div class="anmdetail">
    <p class="hint" style="margin:0 0 10px"><span class="tag ${st[1]}">${esc(st[0])}</span> Eingang ${esc(new Date(a.erstellt).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}))}${a.quelle === 'patronat' ? ' · über «Patronat übernehmen» auf einer Spielerkarte' : a.quelle === 'prospekt' ? ' · aus dem Prospekt («Jetzt buchen»)' : ' · Formular Webseite'}</p>
    <div class="anmcols"><div><h3>Anfrage</h3><table class="anmtab"><tbody>
      ${block('Gewünscht', [...(d.paketeDetails || []).length ? d.paketeDetails.map((x, i) => zeile(i ? '' : 'Pakete', `${x.paket} › ${x.option}${x.preis ? ` (${x.preis})` : ''}`).replace('<td class="muted"></td>', '<td></td>')) : (d.paketeText || []).map((t, i) => zeile(i ? '' : 'Pakete', t).replace('<td class="muted"></td>', '<td></td>')),
        ...[...new Set((d.paketeDetails || []).map(x => x.paketId).filter(Boolean))].map(id => `<tr><td></td><td><a href="${PK_PROSPEKT}#${encodeURIComponent(id)}" target="_blank" rel="noopener">📖 Paket im Prospekt ansehen</a></td><td></td></tr>`), zeile('Kinder-Patronat', d.kinder ? `${d.kinder.art === 'privat' ? 'Privatperson' : 'Firma'}, Dank: ${KP_DANK[d.kinder.dank] || 'anonym'}` : ''), zeile('Spieler-Patronat für', d.spieler || (spieler ? 'Verein soll vorschlagen' : '')), zeile('Team', a.teamId ? tname(a.teamId) : '')])}
      ${block(d.kinder?.art === 'privat' ? 'Person' : 'Firma und Kontaktperson', [d.kinder?.art === 'privat' ? '' : zeile('Firma', d.firma), zeile(d.kinder ? 'Name auf der Webseite' : 'Name unter dem Logo', d.logoText), zeile('Vorname', d.vorname), zeile('Nachname', d.nachname), zeile('E-Mail', d.email), zeile('Telefon', d.telefon), zeile('Adresse', d.adresse), zeile('PLZ', d.plz), zeile('Ort', d.ort), zeile('Webseite', d.webseite)])}
      ${block('Bemerkungen', [zeile('Bemerkung', d.bemerkung), zeile('Datenschutz bestätigt', d.zustimmung ? new Date(d.zustimmung).toLocaleDateString('de-CH') : '')])}
    </tbody></table></div>
    <div><h3>Logo</h3><div class="anmbilder" id="anmBilder">${(a.dateien || []).length ? a.dateien.map(f => `<a class="anmbild" data-pfad="${esc(f.pfad)}" target="_blank" rel="noopener" title="In voller Grösse öffnen"><span>⏳</span><small>Logo</small></a>`).join('') : `<p class="muted">${a.dateienGeloescht ? 'Gelöscht am ' + esc(new Date(a.dateienGeloescht).toLocaleDateString('de-CH')) : 'Kein Logo'}</p>`}</div>
      ${karte?.logo ? `<p class="hint">Im Patronat von ${esc(karte.name)} gespeichert, bleibt dort auch nach dem Löschen der Anfrage.</p>` : ''}
      <h3>Checkliste</h3><div class="anmcheckl">${anmCheckListe(a).map(([key, l]) => `<label><input type="checkbox" data-haken="${key}" ${ch[key] ? 'checked' : ''} ${key === 'geloescht' && (a.dateien || []).length ? 'disabled' : ''}><span>${esc(l)}${ch[key] ? `<small class="hint"> · ${esc(new Date(ch[key].am).toLocaleDateString('de-CH'))} ${esc(String(ch[key].von || '').split('@')[0])}</small>` : ''}</span></label>`).join('')}</div>
      <div class="form" style="margin-top:12px"><label>Status<select name="status">${Object.entries(ANM_STATUS).map(([s2, [l]]) => `<option value="${s2}" ${a.status === s2 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="full">Notiz (intern)<textarea name="notiz" rows="2">${esc(a.notiz || '')}</textarea></label></div>
    </div></div></div>`,
    `<button type="button" class="btn gefahr" data-ab="loeschen" style="margin-right:auto">Anfrage löschen</button>
     ${(a.dateien || []).length ? '<button type="button" class="btn" data-ab="dateien">🗑 Logo-Datei löschen</button>' : ''}
     <button type="button" class="btn" data-ab="rueckfrage">✉ Rückfrage</button><button type="button" class="btn" data-ab="willkommen">✉ Danke</button>
     ${soDarf() ? `<button type="button" class="btn" data-ab="sponsor">🏢 ${ch.sponsor ? 'Sponsor öffnen' : 'Als Sponsor übernehmen'}</button>` : ''}
     ${spieler && (a.dateien || []).length && ptDarf() ? `<button type="button" class="btn" data-ab="patronat">🤝 ${ch.webseite ? 'Nochmals ins Patronat' : 'Als Patronat übernehmen'}</button>` : ''}
     <button class="btn pri" value="cancel">Fertig</button>`);
  $('#dlg').classList.add('breit');
  (a.dateien || []).forEach(async f => { const el = $(`#anmBilder [data-pfad="${CSS.escape(f.pfad)}"]`); try { const u = await anmDateiUrl(f.pfad); el.href = u; el.querySelector('span').innerHTML = `<img src="${esc(u)}" alt="" style="object-fit:contain;background:#fff">`; } catch(e){ el.querySelector('span').textContent = '⚠️'; } });
  if (d.patronatId && !ui.pt?.l) ptLaden().then(() => { if ($('#dlg').open && $('#dlgBody .anmdetail')) anmSpDetail(a); });
  const B = $('#dlgBody'), fehler = e => toast('Nicht gespeichert: ' + e.message);
  B.onclick = e => { const c = e.target.closest('[data-kopie]'); if (c) navigator.clipboard?.writeText(c.dataset.kopie).then(() => toast('Kopiert: ' + c.dataset.kopie), () => toast('Kopieren nicht möglich')); };
  B.onchange = async e => {
    const t = e.target;
    if (t.dataset.haken) { const c = {...(a.checkliste || {})}; if (t.checked) c[t.dataset.haken] = {am: new Date().toISOString(), von: src.user}; else delete c[t.dataset.haken];
      const vorher = a.status; await anmPatch(a, {checkliste: c}).catch(fehler); B.querySelector('[name=status]').value = a.status;
      toast(a.status === 'erledigt' && vorher !== 'erledigt' ? 'Alles erledigt 🎉' : 'Gespeichert'); return; }
    if (['notiz', 'status'].includes(t.name)) { await anmPatch(a, {[t.name]: t.value.trim(), ...(t.name === 'status' ? {status: t.value} : {})}).catch(fehler); toast('Gespeichert'); }
  };
  $('#dlgFoot').onclick = async e => {
    const ab = e.target.closest('[data-ab]')?.dataset.ab; if (!ab) return;
    if (ab === 'dateien') { anmZu(); if (!await frage(`Logo-Datei der Anfrage löschen?${ch.webseite ? ' Das Logo im Patronat bleibt.' : ' Sie ist noch nicht im Patronat gespeichert.'}`, 'Löschen', true)) return anmSpDetail(a); await anmDateienLoeschen(a, true).catch(fehler); toast('Logo-Datei gelöscht'); return anmSpDetail(a); }
    if (ab === 'loeschen') { anmZu(); if (!await frage(`Sponsoring-Anfrage von ${d.firma || a.nachname} endgültig löschen?`, 'Löschen', true)) return anmSpDetail(a);
      try { if ((a.dateien || []).length) await sbStorage('DELETE', 'object/anmeldungen', JSON.stringify({prefixes: a.dateien.map(f => f.pfad)}), {'Content-Type': 'application/json'}); await sbDelete('anmeldungen', ['id'], {id: a.id}); ui.anmRows = ui.anmRows.filter(x => x !== a); src.anmOffen = ui.anmRows.filter(anmOffen).length; renderNav(); anmListe(); toast('Anfrage gelöscht'); } catch(err){ toast('Nicht gelöscht: ' + err.message); }
      return; }
    if (ab === 'patronat') return anmPatronat(a);
    if (ab === 'sponsor') return soAusAnfrage(a);
    if (ab === 'rueckfrage' || ab === 'willkommen') return anmMail(a, ab);
  };
}
/* Logo, Name und Webseite der Anfrage auf eine Spielerkarte im Patronat übertragen (Logo wird in den öffentlichen Bucket «patronate» kopiert) */
async function anmPatronat(a){
  const d = a.daten || {};
  anmZu();
  try { (ui.pt ||= {}).l = await sb('patronate?select=*&order=pos.asc.nullslast,name.asc&limit=2000'); } catch(e){ toast('Patronate nicht geladen: ' + e.message); return anmSpDetail(a); }
  const l = ui.pt.l, frei = l.filter(p => !p.patron || p.id === d.patronatId);
  const wahl = await new Promise(res => {
    dialog('Als Patronat übernehmen', `<div class="form"><label class="full">Spielerkarte<select name="karte">${ptTeams().map(t => { const k = frei.filter(p => p.teamId === t); return k.length ? `<optgroup label="${esc(tname(t) || t)}">${k.map(p => `<option value="${esc(p.id)}" ${p.id === d.patronatId ? 'selected' : ''}>${esc(p.name)}${p.nummer ? ' #' + esc(p.nummer) : ''}${p.patron ? ' (Patron: ' + esc(p.patron) + ')' : ''}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
      ${ff('patron', 'Patron (so steht es auf der Webseite)', d.logoText || d.firma)}${ff('link', 'Webseite des Patrons', d.webseite || '', 'url')}
      <p class="hint full">Das Logo der Anfrage wird ins Patronat kopiert und ist sofort auf der Webseite sichtbar.</p></div>`,
      `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Übernehmen</button>`);
    $('#dlgFoot .pri').onclick = e => { e.preventDefault(); const f = formData(); anmZu(); res(f); };
    $('#dlg').addEventListener('close', () => res(null), {once: true});
  });
  if (!wahl?.karte) return anmSpDetail(a);
  const k = l.find(p => p.id === wahl.karte); if (!k) return anmSpDetail(a);
  if (k.patron && k.id !== d.patronatId && !await frage(`${k.name} hat schon ein Patronat (${k.patron}). Ersetzen?`, 'Ersetzen', true)) return anmSpDetail(a);
  try {
    const f = (a.dateien || []).find(x => x.typ === 'logo'); if (!f) throw new Error('Logo-Datei fehlt');
    const blob = await (await fetch(await anmDateiUrl(f.pfad))).blob();
    const logo = await ptHochladen(k, 'logo', blob);
    await ptSpeichern({...k, patron: wahl.patron.trim() || d.firma, link: wahl.link.trim() || null, logo});
    await anmPatch(a, {teamId: k.teamId, daten: {...d, patronatId: k.id, spieler: `${k.name}${k.nummer ? ' #' + k.nummer : ''}`}, checkliste: anmHaken(a, 'webseite')});
    toast(`Patronat für ${k.name} übernommen, auf der Webseite sichtbar`);
  } catch(e){ toast('Nicht übernommen: ' + e.message); }
  anmSpDetail(a);
}
function anmMail(a, art){
  anmZu();
  const d = a.daten || {}, kind = d.ausgefuelltVon === 'eltern' || (d.alter ?? 99) < 18, an = kind && d.kontakt?.name ? d.kontakt.name.split(' ')[0] : a.vorname, name = `${a.vorname} ${a.nachname}`;
  const team = a.teamId ? tname(a.teamId) : '', sp = anmSp(a), verein = D.verein.name || 'FC Frauenfeld';
  const nurKind = sp && (d.pakete || []).length === 1 && d.pakete[0] === 'kind';
  const vorlage = nurKind && art === 'willkommen' ? `Guten Tag ${d.vorname} ${d.nachname}\n\nHerzlichen Dank, dass Sie einem Kind Fussball beim ${verein} ermöglichen!\n\nDie Rechnung erhalten Sie separat. Sobald Ihr Beitrag eingesetzt ist, melden wir uns bei Ihnen. Bei Fragen antworten Sie einfach auf diese Mail.`
    : sp ? (art === 'willkommen'
    ? `Guten Tag ${d.vorname} ${d.nachname}\n\nHerzlichen Dank, dass ${d.firma || 'Sie'} den ${verein} unterstützt${d.spieler ? ` und das Patronat für ${d.spieler} übernimmt` : ''}! ${(d.pakete || []).includes('spieler') ? 'Ihr Logo ist ab sofort auf unserer Webseite zu sehen.' : 'Wir freuen uns auf die Zusammenarbeit.'}\n\nDie Rechnung erhalten Sie separat. Bei Fragen antworten Sie einfach auf diese Mail.`
    : `Guten Tag ${d.vorname} ${d.nachname}\n\nVielen Dank für Ihre Sponsoring-Anfrage. Damit wir alles vorbereiten können, brauchen wir noch:\n\n- \n\nBitte antworten Sie einfach auf diese Mail.`)
    : art === 'willkommen'
    ? `Hallo ${an}\n\nHerzlich willkommen beim ${D.verein.name || 'FC Frauenfeld'}! ${kind ? name : 'Du'} ${kind ? 'ist' : 'bist'} jetzt als Mitglied erfasst${team ? ` (${team})` : ''}${a.ccNr ? `, Mitgliedsnummer ${a.ccNr}` : ''}.\n\n${a.rolle === 'mitglied' ? 'Der Trainer meldet sich mit den Trainingszeiten. Den Mitgliederbeitrag erhältst du separat als Rechnung.' : 'Wir melden uns mit den nächsten Schritten.'}\n\nBei Fragen antworte einfach auf diese Mail.`
    : `Hallo ${an}\n\nVielen Dank für die Anmeldung von ${name}. Damit wir sie abschliessen können, fehlt uns noch:\n\n- \n\nBitte antworte einfach auf diese Mail.`;
  dialog(art === 'willkommen' ? (sp ? 'Dankesmail' : 'Begrüssungsmail') : 'Rückfrage per Mail', `<div class="form"><p class="hint full" style="margin:0">An ${esc([a.email, kind ? d.kontakt?.email : ''].filter(Boolean).join(', '))}. Antworten kommen direkt zu dir.</p>
    <label class="full">Text<textarea id="anmMailText" rows="11" style="font-size:15px">${esc(vorlage)}</textarea></label></div>`,
    `<button type="button" class="btn" data-ab="zurueck">Zurück</button><button type="button" class="btn pri" data-ab="senden">Senden</button>`);
  const ta = $('#anmMailText'); setTimeout(() => { ta.focus(); const p = vorlage.indexOf('- \n'); if (p > 0) ta.setSelectionRange(p + 2, p + 2); }, 50);
  $('#dlgFoot').onclick = async e => {
    const ab = e.target.closest('[data-ab]')?.dataset.ab; if (!ab) return;
    if (ab === 'zurueck') return anmDetail(a.id);
    const b = e.target.closest('button'); b.disabled = true; b.textContent = 'Sende …';
    const betreff = sp ? (art === 'willkommen' ? `Herzlichen Dank für Ihr Sponsoring beim ${verein}` : `Ihre Sponsoring-Anfrage beim ${verein}`) : undefined;
    const j = await mailSenden('anmeldung', {id: a.id, art, text: ta.value, betreff, absender: pname(idx.p[src.personId]) || src.user});
    if (!j.ok) { b.disabled = false; b.textContent = 'Senden'; return toast(j.status === 503 ? 'Mailversand ist noch nicht eingerichtet' : 'Nicht gesendet: ' + j.error); }
    const heute = new Date().toLocaleDateString('de-CH');
    await anmPatch(a, art === 'willkommen' ? {checkliste: anmHaken(a, 'willkommen')} : {status: 'rueckfrage', notiz: [a.notiz, `Rückfrage gesendet ${heute}`].filter(Boolean).join('\n')}).catch(() => {});
    toast(art === 'willkommen' ? (sp ? 'Dankesmail gesendet' : 'Begrüssung gesendet') : 'Rückfrage gesendet'); anmDetail(a.id);
  };
}
async function anmPerson(a){
  const d = a.daten || {}, norm = s => String(s || '').trim().toLowerCase();
  const geb = anmDatum(d.geburtsdatum), felder = {adresse: d.adresse, plz: d.plz, ort: d.ort, email: d.email, telefon: d.handy || d.telefon, iban: d.iban, ahvNr: d.ahvNr, geburtsdatum: geb, ccId: a.ccNr || ''};
  let p = D.personen.find(x => norm(x.vorname) === norm(a.vorname) && norm(x.nachname) === norm(a.nachname));
  if (p) { await anmPatch(a, {personId: p.id, checkliste: anmHaken(a, 'app')}).catch(e => toast('Nicht gespeichert: ' + e.message)); return anmAbgleich(a, `${pname(p)} gibt es schon und ist jetzt verknüpft.`); }
  else { p = {id: uid('p'), anrede: '', vorname: a.vorname, nachname: a.nachname, ...felder, ahvPflicht: 'auto', eintritt: String(new Date().getFullYear()), notiz: `Online-Anmeldung ${new Date(a.erstellt).toLocaleDateString('de-CH')} als ${ANM_ROLLEN_ALLE[a.rolle] || a.rolle}`, aktiv: true}; D.personen.push(p); toast(`${pname(p)} als Person angelegt`); }
  reindex(); persist();
  await anmPatch(a, {personId: p.id, checkliste: anmHaken(a, 'app')}).catch(e => toast('Nicht gespeichert: ' + e.message));
  anmDetail(a.id);
}
/* Anmeldung und Person nebeneinander: unterschiedliche Angaben auswählen und in die Person übernehmen */
const ANM_ABGLEICH = [['email', 'E-Mail'], ['telefon', 'Handynummer'], ['adresse', 'Adresszeile 1'], ['plz', 'Postleitzahl'], ['ort', 'Stadt'], ['geburtsdatum', 'Geburtstag'], ['ccId', 'Club-Corner-ID'], ['ahvNr', 'AHV-Nummer'], ['iban', 'IBAN']];
function anmAbgleich(a, info = ''){
  const p = idx.p[a.personId]; if (!p) return toast('Verknüpfte Person nicht gefunden');
  if (src?.kind === 'sb' && src.mfaSperre) { anmDetail(a.id); return toast('Zuerst mit 🔒 Freischalten entsperren'); }
  const d = a.daten || {}, neu = {email: d.email, telefon: d.handy || d.telefon, adresse: d.adresse, plz: d.plz, ort: d.ort, geburtsdatum: anmDatum(d.geburtsdatum), ccId: a.ccNr, ahvNr: d.ahvNr, iban: d.iban};
  const norm = (k, v) => { const t = String(v || '').trim().toLowerCase();
    if (k === 'telefon') { const z = t.replace(/\D/g, '').replace(/^00/, '').replace(/^41/, ''); return z.replace(/^0?/, '0'); }
    return k === 'iban' || k === 'ahvNr' ? t.replace(/[\s.]/g, '') : t.replace(/\s+/g, ' '); };
  const diff = ANM_ABGLEICH.filter(([k]) => neu[k] && norm(k, neu[k]) !== norm(k, p[k]));
  const zeig = (k, v) => k === 'iban' && v ? anmIbanFmt(v) : v || '';
  anmZu();
  if (!diff.length) { toast((info ? info + ' ' : '') + 'Alle Angaben stimmen mit der Person überein'); return anmDetail(a.id); }
  dialog(`Abgleich mit ${pname(p)}`, `${info ? `<p class="hint">${esc(info)}</p>` : ''}<p class="hint">Diese Angaben sind in der Anmeldung anders. Angehakte Werte werden in die Person übernommen.</p>
    <table class="anmtab"><thead><tr><th></th><th>In FCF Staff</th><th>Aus der Anmeldung</th><th></th></tr></thead><tbody>
    ${diff.map(([k, l]) => `<tr><td class="muted">${esc(l)}</td><td>${esc(zeig(k, p[k])) || '<span class="muted">leer</span>'}</td><td><b>${esc(zeig(k, neu[k]))}</b></td><td><input type="checkbox" name="ab_${k}" checked title="Übernehmen"></td></tr>`).join('')}
    </tbody></table>`,
    `<button class="btn" value="nichts" formnovalidate>Nichts ändern</button><button class="btn pri" value="ok">Übernehmen</button>`,
    (rv, f) => {
      const n = rv !== 'ok' ? 0 : diff.filter(([k]) => f['ab_' + k]).map(([k]) => { p[k] = k === 'iban' ? anmIbanFmt(neu[k]) : neu[k]; return k; }).length;
      if (n) { reindex(); persist(); toast(`${n} Angabe${n > 1 ? 'n' : ''} übernommen`); }
      setTimeout(() => anmDetail(a.id), 0);
    });
}
function anmSetup(){
  const e = D.einstellungen.anmeldung || {};
  dialog('Formular einstellen', `<div class="form">
    <label class="full anmcheck" style="flex-direction:row;gap:8px;align-items:center;font-size:14px;color:var(--text)"><input type="checkbox" name="offen" ${e.offen !== false ? 'checked' : ''}> Online-Anmeldung ist offen</label>
    <label class="full">Hinweis oben im Formular (freiwillig)<textarea name="hinweis" rows="3" placeholder="z. B. Probetrainings sind jederzeit möglich. Fragen an …">${esc(e.hinweis || '')}</textarea></label>
    <label class="full">Datenschutz-Text<textarea name="datenschutz" rows="6" placeholder="${esc(ANM_DS)}">${esc(e.datenschutz || '')}</textarea><small>Leer lassen = Standardtext (grau). Am besten den offiziellen Text des Vereins einfügen.</small></label></div>`,
    undefined, (rv, f) => { D.einstellungen.anmeldung = {offen: !!f.offen, hinweis: f.hinweis.trim(), datenschutz: f.datenschutz.trim()}; persist(); anmListe(); toast('Gespeichert'); });
}
async function anmQRBild(link, px = 10){ await gsQR(link); const q = window.qrcode(0, 'M'); q.addData(link); q.make(); return {q, url: q.createDataURL(px, 4)}; }
function anmQR(){
  const teams = D.teams.filter(t => t.aktiv !== false && !istOffen(t.id)), kats = [...new Set(liste('kategorien').concat(teams.map(t => t.kategorie || 'Ohne Kategorie')))].filter(k => teams.some(t => (t.kategorie || 'Ohne Kategorie') === k));
  dialog('QR-Code & Aushang', `<div class="anmqr"><div><label class="hint">Team vorauswählen (freiwillig)<br><select id="anmQrTeam" style="width:100%;margin-top:4px"><option value="">Kein Team (Eltern wählen selbst)</option><option value="__mm">Einstieg «Mitmachen beim FCF» (empfohlen für Neue)</option>${kats.map(k => `<optgroup label="${esc(k)}">${teams.filter(t => (t.kategorie || 'Ohne Kategorie') === k).map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <p class="hint">Eltern scannen den Code mit der Handy-Kamera und kommen direkt aufs Formular, ohne Login. Mit Team-Vorauswahl ist das Team schon eingetragen (z. B. für den Aushang in der Garderobe oder den Elternabend).</p>
    <label class="anmcheck"><input type="checkbox" id="anmQrPlatz"> Für Kinder, die schon einen Platz im Team haben</label><p class="hint">Ohne Haken kommen Jungs der Junioren G bis D auf die Team-Warteliste. Beim Einstieg «Mitmachen beim FCF» zählt der Haken nicht.</p>
    <input id="anmQrLink" readonly style="width:100%;font-size:12px"></div><div id="anmQrBox" class="anmqrbox">⏳</div></div>`,
    `<button type="button" class="btn" data-ab="kopie">🔗 Link kopieren</button><button type="button" class="btn" data-ab="bild">⬇ QR als Bild</button><button type="button" class="btn pri" data-ab="pdf">📄 Aushang als PDF</button><button class="btn" value="cancel">Schliessen</button>`);
  const ziel = () => $('#anmQrTeam').value === '__mm' ? WEB_BASIS + 'mitmachen.html' : anmLink($('#anmQrTeam').value, $('#anmQrPlatz').checked);
  const zeigen = async () => { const l = ziel(); $('#anmQrLink').value = l; try { $('#anmQrBox').innerHTML = await gsQR(l); } catch(e){ $('#anmQrBox').textContent = e.message; } };
  $('#anmQrTeam').onchange = $('#anmQrPlatz').onchange = zeigen; zeigen();
  $('#dlgFoot').onclick = async e => {
    const ab = e.target.closest('[data-ab]')?.dataset.ab; if (!ab) return;
    const mm = $('#anmQrTeam').value === '__mm', tid = mm ? '' : $('#anmQrTeam').value, l = ziel(), nm = mm ? 'Mitmachen_QR' : 'Anmeldung_QR' + (tid ? '_' + tname(tid) : '');
    if (ab === 'kopie') return navigator.clipboard?.writeText(l).then(() => toast('Link kopiert'), () => toast('Kopieren nicht möglich'));
    if (ab === 'bild') { const {q} = await anmQRBild(l); const n = q.getModuleCount(), s = 12, r = 4 * s, c = document.createElement('canvas'); c.width = c.height = n * s + 2 * r; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(r + x * s, r + y * s, s, s);
      const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = dateiTeil(nm) + '.png'; document.body.appendChild(a); a.click(); a.remove(); return; }
    if (ab === 'pdf') { const {url} = await anmQRBild(l); pdfZeigen(anmAushangHTML(url, tid, l, mm), nm); }
  };
}
function anmAushangHTML(qr, tid, link, mm){
  // Aushang A4: gross lesbar aus 2–3 m, QR zentral, Schritte darunter
  const schritt = (n, x) => `<div style="display:flex;gap:5mm;align-items:baseline;margin:3.5mm 0"><span class="dlab" style="font-size:30pt;line-height:1;width:12mm">${n}</span><span>${x}</span></div>`;
  return `<div class="fcfdoc" style="width:210mm;height:296mm;box-sizing:border-box;padding:0 18mm 12mm;color:#111;display:flex;flex-direction:column;font-family:Roboto,Arial,sans-serif">
    <div class="dkopf" style="margin:0 -18mm;padding:12mm 18mm 10mm"><img class="dlogo" src="logo.png" alt="" style="height:34mm"><div class="dt"><h1 style="font-size:inherit"><span class="dd" style="font-size:30pt">Jetzt</span><span class="df" style="font-size:52pt">${mm ? 'mitmachen' : 'anmelden'}</span></h1>
      <div class="dsub" style="font-size:15pt;margin-top:3mm">${tid ? `<span class="dlab" style="font-size:16pt">${esc(tname(tid))}</span>` : '<span class="dlab" style="font-size:16pt">Spieler/in, Trainer/in, Funktionär/in</span>'}<br>Neu beim FC Frauenfeld? Hier ${mm ? 'zeigen wir dir den Weg ins Team' : 'geht es zur Anmeldung'}.</div></div></div>
    <div style="text-align:center;margin-top:12mm"><img src="${qr}" style="width:105mm;height:105mm;image-rendering:pixelated" alt=""></div>
    <div style="margin:8mm auto 0;font-size:17pt;line-height:1.35">
      ${schritt(1, 'QR-Code mit der Handy-Kamera scannen')}${schritt(2, mm ? 'Mädchen oder Junge und Jahrgang wählen' : 'Formular ausfüllen (Eltern für ihr Kind)')}${schritt(3, mm ? 'Den drei Schritten ins Team folgen' : 'Ausweis und Foto mit dem Handy fotografieren')}</div>
    <div class="dbox" style="margin-top:auto;font-size:13pt;padding:4mm 6mm"><b>Fragen?</b> Das Trainerteam oder die Geschäftsstelle hilft gerne weiter.</div>
    <div style="margin-top:3mm;font-size:8.5pt;color:#777;word-break:break-all">${esc(link)}</div></div>`;
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-anm]'); if (!el || el.closest('dialog')) return;
  const a = el.dataset.anm;
  if (a === 'tab') { ui.anmTab = el.dataset.k; anmListe(); }
  if (a === 'open') anmDetail(el.dataset.id);
  if (a === 'qr') anmQR();
  if (a === 'paket') anmPaket(anmSmOffen());
  if (a === 'setup') anmSetup();
});

function frage(text, ok = 'OK', gefahr = false){
  return new Promise(res => {
    setTimeout(() => {
      dialog('Bitte bestätigen', `<p style="font-size:15px">${esc(text)}</p>`, `<button class="btn" value="cancel">Abbrechen</button><button class="btn ${gefahr ? 'gefahr' : 'pri'}" value="ok">${esc(ok)}</button>`, () => res(true));
      $('#dlg').addEventListener('close', () => res(false), {once: true});
    }, 0);
  });
}
function hinweis(text){ setTimeout(() => dialog('Hinweis', `<p style="font-size:15px">${esc(text)}</p>`, `<button class="btn pri" value="cancel">OK</button>`), 0); }
function dialog(title, body, buttons, onSubmit){
  $('#dlgTitle').textContent = title; $('#dlgBody').innerHTML = body;
  $('#dlgFoot').innerHTML = buttons || `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`;
  const dlg = $('#dlg');
  dlg.onclose = () => { if (dlg.returnValue && dlg.returnValue !== 'cancel' && onSubmit) onSubmit(dlg.returnValue, formData()); };
  /* Breite hier zurücksetzen, nicht beim Schliessen: Das Ereignis «close» kommt erst, wenn das nächste Fenster schon offen ist. Breite Fenster setzen «breit» nach dem Öffnen. */
  dlg.classList.remove('breit'); dlg.returnValue = ''; dlg.showModal();
}
function formData(){ const o = {}; $('#dlgBody').querySelectorAll('[name]').forEach(el => { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; }); return o; }
const ff = (name, label, val, type = 'text', cls = '') => `<label class="${cls}">${esc(label)}<input name="${name}" type="${type}" ${type === 'number' ? 'step="any"' : ''} value="${esc(val ?? '')}"></label>`;
const fs = (name, label, val, opts, cls = '') => `<label class="${cls}">${esc(label)}<select name="${name}">${opts.map(o => Array.isArray(o) ? o : [o, o]).map(([k, l]) => `<option value="${esc(k)}" ${String(val) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;

/* Personen-Suche statt langer Auswahlliste: tippen nach Vor- und/oder Nachname (beliebige Reihenfolge, ohne Akzente), Pfeiltasten + Enter oder antippen */
const psuNorm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fp = (name, label, val, cls = '', leer = '– offen –') => `<label class="${cls} psu">${esc(label)}<div class="psuwrap"><input type="search" class="psuin" data-psu data-leer="${esc(leer)}" placeholder="Vor- oder Nachname tippen …" value="${esc(val && idx.p[val] ? pname(idx.p[val]) : '')}" autocomplete="off" autocapitalize="words" spellcheck="false"><input type="hidden" name="${name}" value="${esc(val || '')}"><div class="psuli" hidden></div></div></label>`;
function psuTreffer(q, liste){
  const tok = psuNorm(q).split(/[\s,]+/).filter(Boolean), s = D.saisons ? S() : null;
  const tm = id => liste ? liste.find(p => p.id === id)?.teams || '' : s ? [...new Set(s.zuordnungen.filter(z => z.personId === id).map(z => idx.t[z.teamId]?.id).filter(Boolean))].join(', ') : '';
  return (liste || D.personen).filter(p => { const v = psuNorm(p.vorname), n = psuNorm(p.nachname), ganz = `${v} ${n}`; return tok.every(t => v.startsWith(t) || n.startsWith(t) || n.split(/[\s-]+/).some(x => x.startsWith(t)) || (t.length > 2 && ganz.includes(t))); })
    .sort((a, b) => (a.aktiv === false) - (b.aktiv === false) || pnameRev(a).localeCompare(pnameRev(b), 'de')).slice(0, 30).map(p => ({p, tm: tm(p.id)}));
}
/* data-psuq="aus": eigene Liste (Aushilfe, Trainer sehen nicht alle Personen) */
const psuListe = inp => inp.dataset.psuq === 'aus' ? ui.ausPers : null;
const psuName = (inp, id) => { const p = (psuListe(inp) || []).find(p => p.id === id) || idx.p[id]; return p ? pname(p) : ''; };
function psuZeigen(inp){
  const li = inp.parentNode.querySelector('.psuli'), q = inp.value.trim(), l = q ? psuTreffer(q, psuListe(inp)) : [], leer = inp.dataset.leer;
  li.innerHTML = (!q && leer ? `<button type="button" tabindex="-1" data-psuid="">${esc(leer)}</button>` : '') + (q ? (l.length ? l.map(({p, tm}, i) => `<button type="button" tabindex="-1" data-psuid="${p.id}" class="${i === 0 ? 'on' : ''}"><b>${esc(p.nachname)}</b> ${esc(p.vorname)}${p.aktiv === false ? ' <span class="muted">(inaktiv)</span>' : ''}${tm ? ` <span class="muted">· ${esc(tm)}</span>` : ''}</button>`).join('') : '<div class="muted" style="padding:8px 10px">Keine Person gefunden</div>') : '<div class="muted" style="padding:8px 10px">Vor- oder Nachname tippen, z. B. «joel r» oder «ruh»</div>');
  li.hidden = false;
}
function psuWahl(inp, id){
  const h = inp.parentNode.querySelector('input[type=hidden]');
  inp.value = id ? psuName(inp, id) : ''; inp.parentNode.querySelector('.psuli').hidden = true;
  if (h.value !== (id || '')) { h.value = id || ''; h.dispatchEvent(new Event('change', {bubbles: true})); }
}
document.addEventListener('input', e => { if (e.target.matches?.('[data-psu]')) psuZeigen(e.target); });
document.addEventListener('focusin', e => { if (e.target.matches?.('[data-psu]')) { e.target.select(); psuZeigen(e.target); } });
document.addEventListener('focusout', e => { const inp = e.target; if (!inp.matches?.('[data-psu]')) return;
  setTimeout(() => { if (inp.parentNode.contains(document.activeElement)) return; const h = inp.parentNode.querySelector('input[type=hidden]');
    if (!inp.value.trim()) psuWahl(inp, ''); else { inp.value = h.value ? psuName(inp, h.value) : ''; inp.parentNode.querySelector('.psuli').hidden = true; } }, 150); });
document.addEventListener('mousedown', e => { if (e.target.closest?.('[data-psuid]')) e.preventDefault(); });
document.addEventListener('click', e => { const b = e.target.closest?.('[data-psuid]'); if (!b) return; e.preventDefault(); e.stopPropagation(); psuWahl(b.closest('.psuwrap').querySelector('[data-psu]'), b.dataset.psuid); }, true);
document.addEventListener('keydown', e => { const inp = e.target; if (!inp.matches?.('[data-psu]')) return;
  const li = inp.parentNode.querySelector('.psuli'), bs = [...li.querySelectorAll('[data-psuid]')], i = bs.findIndex(b => b.classList.contains('on'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (li.hidden) return psuZeigen(inp); const j = Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))); bs.forEach((b, k) => b.classList.toggle('on', k === j)); bs[j]?.scrollIntoView({block: 'nearest'}); }
  else if (e.key === 'Enter') { e.preventDefault(); const b = bs[Math.max(0, i)]; if (b && !li.hidden) psuWahl(inp, b.dataset.psuid); }
  else if (e.key === 'Escape' && !li.hidden) { e.preventDefault(); e.stopPropagation(); li.hidden = true; } });

function personEdit(id){
  const p = id ? idx.p[id] : {id: uid('p'), anrede: '', vorname: '', nachname: '', adresse: '', plz: '', ort: '', email: '', telefon: '', iban: '', ahvNr: '', ahvPflicht: 'auto', eintritt: '', notiz: '', aktiv: true};
  dialog(id ? 'Person bearbeiten' : 'Neue Person', `<div class="form">
    <div class="formsek">Persönliche Informationen</div>
    ${fs('anrede', 'Anrede', p.anrede, ['', 'Herr', 'Frau'])}${ff('vorname', 'Vorname', p.vorname)}${ff('nachname', 'Nachname', p.nachname)}${ff('geburtsdatum', 'Geburtstag (TT.MM.JJJJ)', p.geburtsdatum)}
    <div class="formsek">Kontaktdaten</div>
    ${ff('email', 'E-Mail', p.email)}${ff('telefon', 'Handynummer', p.telefon)}${ff('adresse', 'Adresszeile 1', p.adresse)}${ff('plz', 'Postleitzahl', p.plz)}${ff('ort', 'Stadt', p.ort)}
    <div class="formsek">Informationen zum Verein</div>
    ${ff('ccId', 'Club-Corner-ID', p.ccId)}${ff('ahvNr', 'AHV-Nummer', p.ahvNr)}${ff('iban', 'IBAN', p.iban)}
    ${ff('jsDiplom', 'Diplom / J+S', p.jsDiplom, 'text', 'w2')}${ff('jsBis', 'J+S gültig bis (TT.MM.JJJJ)', p.jsBis)}
    <div class="formsek">Entschädigung und Status</div>
    ${fs('ahvPflicht', 'AHV-Abzug', p.ahvPflicht || 'auto', [['auto', 'automatisch (Freigrenze)'], ['ja', 'immer abziehen'], ['nein', 'nie abziehen']])}
    ${ff('eintritt', 'Im Verein seit (Jahr)', p.eintritt, 'number')}
    <label>Status<select name="aktiv"><option value="1">aktiv</option><option value="" ${p.aktiv === false ? 'selected' : ''}>inaktiv</option></select></label>
    <p class="hint full">Datenschutz: Bei inaktiven Personen werden IBAN und AHV-Nr. 6 Monate nach dem Austritt automatisch gelöscht (genug Zeit für die letzte Auszahlung).</p>
    <label class="full">Notiz<textarea name="notiz">${esc(p.notiz)}</textarea></label>
    ${personRollenHTML(id)}</div>`,
    (id ? `<button class="btn" value="del" formnovalidate style="margin-right:auto">Löschen</button>` : '') + `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`,
    async (rv, f) => {
      const zuWahl = String(rv).match(/^zu:([^:]*):(.*)$/), zuSaison = f._zuSaison;
      Object.keys(f).filter(k => k.startsWith('_')).forEach(k => delete f[k]);
      if (zuWahl) {   // Rolle bearbeiten oder hinzufügen: Person zuerst speichern, danach zurück in diesen Dialog
        Object.assign(p, f, {aktiv: 'aktiv' in f ? !!f.aktiv : p.aktiv !== false}); reindex(); persist(); render();
        setTimeout(() => zuEdit(zuWahl[2] || null, null, p.id, zuWahl[1] || zuSaison, () => personEdit(p.id)), 0);
        return;
      }
      if (rv === 'del') {
        const used = D.saisons.some(s => s.zuordnungen.some(z => z.personId === p.id));
        if (used && !await frage(`${pname(p)} hat Zuordnungen. Person trotzdem löschen? Die Zuordnungen werden auf "offen" gesetzt.`)) return;
        D.saisons.forEach(s => s.zuordnungen.forEach(z => { if (z.personId === p.id) z.personId = null; }));
        D.personen = D.personen.filter(x => x.id !== p.id);
      } else {
        Object.assign(p, f, {aktiv: 'aktiv' in f ? !!f.aktiv : p.aktiv !== false});
        if (!id) D.personen.push(p);
      }
      reindex(); persist(); render();
    });
  if (src?.kind === 'sb') {
    const body = $('#dlgBody');
    if (istTrainer()) { ['ahvPflicht', 'eintritt', 'aktiv'].forEach(n => body.querySelector(`[name=${n}]`)?.closest('label')?.remove()); body.querySelector('p.hint.full')?.remove(); body.querySelectorAll('[name]').forEach(el => { if (!SB_PRIVAT.includes(el.name)) el.disabled = true; }); $('#dlgFoot [value=del]')?.remove(); body.insertAdjacentHTML('afterbegin', '<p class="hint full">Du kannst deine Adresse, Kontaktdaten und IBAN anpassen. Für andere Änderungen bitte beim Admin melden.</p>'); }
    else if (!istAdmin()) { SB_PRIVAT.forEach(n => body.querySelector(`[name=${n}]`)?.closest('label')?.remove()); }
    else if (src.mfaSperre) { SB_PRIVAT.forEach(n => body.querySelector(`[name=${n}]`)?.closest('label')?.remove()); body.querySelector('.form')?.insertAdjacentHTML('afterbegin', `<div class="full">${mfaSchloss('Adresse, Kontakt, IBAN und AHV-Nr. sind gesperrt.')}</div>`); }
    body.querySelectorAll('.formsek:not(.rollen)').forEach(h => { let n = h.nextElementSibling; if (!n || n.classList.contains('formsek') || !n.matches('label')) h.remove(); });
  }
}

/* Rollen einer Person pro Saison (Team und Funktion) im Personen-Dialog, mit Bearbeiten und Hinzufügen */
function personRollenHTML(id){
  if (!id) return '<div class="formsek rollen">Rollen pro Saison</div><p class="hint full">Nach dem Speichern kannst du hier Team und Funktion pro Saison zuteilen.</p>';
  const darf = !readOnly() && !(src?.kind === 'sb' && istTrainer());
  const l = [...D.saisons].reverse().flatMap(s => s.zuordnungen.filter(z => z.personId === id).sort((a, b) => tname(a.teamId).localeCompare(tname(b.teamId), 'de')).map(z => ({s, z})));
  const offen = D.saisons.filter(s => s.status !== 'abgeschlossen'), std = offen.find(s => s.id === ui.saison) || offen[offen.length - 1];
  const zeilen = l.map(({s, z}, i) => `<tr${i && l[i - 1].s === s ? '' : ' class="zsaison"'}><td>${i && l[i - 1].s === s ? '' : `<b>${esc(s.name)}</b>${s.status === 'abgeschlossen' ? ' <span class="tag">abgeschlossen</span>' : ''}`}</td><td>${esc(tname(z.teamId))}</td><td>${esc(fname(z.funktionId))}${z.rolle && z.rolle !== fname(z.funktionId) ? `<br><span class="muted">${esc(z.rolle)}</span>` : ''}</td><td class="n">${chf0(budget(z))}</td>${darf ? `<td class="n"><button class="btn sm" value="zu:${esc(s.id)}:${esc(z.id)}" formnovalidate>Ändern</button></td>` : ''}</tr>`).join('');
  return `<div class="formsek rollen">Rollen pro Saison</div><div class="full">
    ${l.length ? `<div class="tw" style="max-height:260px"><table><thead><tr><th class="ns">Saison</th><th class="ns">Team</th><th class="ns">Funktion</th><th class="ns n">Budget</th>${darf ? '<th class="ns"></th>' : ''}</tr></thead><tbody>${zeilen}</tbody></table></div>` : '<p class="hint" style="margin:0">Noch keine Rolle in einem Team.</p>'}
    ${darf && std ? `<div class="toolbar" style="margin-top:8px"><select name="_zuSaison" aria-label="Saison">${offen.map(s => `<option value="${esc(s.id)}" ${s === std ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select><button class="btn sm" value="zu::" formnovalidate>＋ Rolle hinzufügen</button><span class="hint">Speichert zuerst die Person, danach kommst du hierher zurück.</span></div>` : ''}</div>`;
}

/* 2.0: Person-Seite statt Dialog, wo die Rolle die Seite sehen darf (Suche, Personenlisten, Entschädigung) */
function personDetail(id){
  if (!idx.p[id]) return;
  if (src && navErlaubt('person')) { ui.psId = id; ui.psTab = ui.psTab || 'ueber'; ui.view = 'person'; ui.sheet = false; render(); window.scrollTo(0, 0); return; }
  personDialog(id);
}
/* Foto der Person aus «Mitglieder», über die PersonID */
function psFoto(p){
  if (!p.ccId || !mgDarf()) return '';
  if (!ui.foRows) { if (!ui.foLaedt) foLaden().then(() => { if (ui.view === 'person') render(); }); return ''; }
  const m = foM(p.ccId); if (!m?.foto) return '';
  foUrls([p.ccId]); const u = foUrl(m); return u ? `<img src="${esc(u)}" alt="Foto von ${esc(pname(p))}" style="width:88px;height:88px;object-fit:cover;border-radius:12px;margin:0 0 12px;display:block">` : '';
}
V.person = () => {
  const id = ui.psId, p = idx.p[id], s = S(), hj = ui.hj || 'H1';
  if (!p) return pageTop('Person', false) + `<div class="card empty">Keine Person gewählt. <a data-act="nav" data-v="personen" style="cursor:pointer">Zum Staff</a></div>`;
  const tab = ui.psTab || 'ueber', privat = src?.kind !== 'sb' || istAdmin();
  const zs = s.zuordnungen.filter(z => z.personId === id), bud = zs.reduce((a, z) => a + budget(z), 0);
  const a = abrechnung(s, id, hj), vb = vbBereit() ? vbAktuell(s.id, id) : null;
  const fehlt = [!p.email && 'E-Mail', privat && !p.iban && 'IBAN', !(p.adresse && p.ort) && 'Adresse'].filter(Boolean);
  const kpi = (l, v, sub) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  const kpis = `<div class="kpis">${kpi('Budget Saison', 'CHF ' + chf0(bud), `${zs.length} ${zs.length === 1 ? 'Funktion' : 'Funktionen'} · ${esc(s.name)}`)}${kpi('Entschädigung ' + esc(HJk[hj] || hj), 'CHF ' + chf0(a.netto), esc(s.belege[hj]?.[id]?.status || 'offen'))}${kpi('Vereinbarung', vb ? `<span class="tag ${VB_ST[vb.status]?.[1] || ''}">${VB_ST[vb.status]?.[0] || esc(vb.status)}</span>` : '<span class="muted">keine</span>', vb ? 'Version ' + esc(vb.version) : '')}${kpi('Profil', fehlt.length ? `<span class="tag red">${fehlt.length} fehlt</span>` : '<span class="tag pau">vollständig</span>', esc(fehlt.join(', ')))}</div>`;
  const TABS = [['ueber', 'Übersicht'], ['fkt', 'Funktionen'], ['ent', 'Entschädigung'], ['belege', 'Belege'], ['daten', 'Daten']];
  const tabs = `<div class="seg etabs" style="margin-bottom:12px">${TABS.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="psTab" data-id="${k}">${l}</button>`).join('')}</div>`;
  const hist = D.saisons.flatMap(x => x.zuordnungen.filter(z => z.personId === id).map(z => ({s: x, z})));
  const fktTab = `<div class="card"><h2>Funktionen <small>alle Saisons</small></h2>${table('ps1', [{key: 's', label: 'Saison', v: r => r.s.name}, {key: 't', label: 'Team', v: r => tname(r.z.teamId)}, {key: 'f', label: 'Funktion', v: r => r.z.rolle || fname(r.z.funktionId)},
      {key: 'b', label: 'Budget', n: 1, v: r => budget(r.z), h: r => chf0(budget(r.z))}, {key: 'i', label: 'Ist', n: 1, v: r => istJahr(r.s, r.z), h: r => chf0(istJahr(r.s, r.z))},
      ...(readOnly() ? [] : [{key: 'x', label: '', ns: 1, h: r => r.s.id === s.id ? `<button class="btn sm" data-act="zuEdit" data-id="${r.z.id}">bearbeiten</button>` : ''}])], hist)}</div>`;
  const ezs = s.zuordnungen.filter(z => z.personId === id && z.teamId && entRelevant(s, hj, z));
  const entTab = `<div class="card"><h2>Entschädigung <small>${esc(HJ[hj] || hj)} · ${esc(s.name)}</small></h2>${entStepper(s, hj, ezs, [stKnopf('psEnt', 'In der Entschädigung öffnen', 1, `data-id="${id}"`)], id)}</div>`;
  const belege = D.saisons.flatMap(x => ['H1', 'H2'].map(h => ({s: x, hj: h, a: abrechnung(x, id, h)})).filter(r => r.a.brutto || r.a.gutschein || r.a.vzPos?.length));
  const belTab = `<div class="card"><h2>Belege</h2>${table('ps2', [{key: 's', label: 'Saison', v: r => r.s.name}, {key: 'hj', label: 'Halbjahr', v: r => HJk[r.hj]}, {key: 'b', label: 'Brutto', n: 1, h: r => chf(r.a.brutto)},
      {key: 'n', label: 'Netto', n: 1, h: r => chf(r.a.netto)}, {key: 'st', label: 'Status', v: r => r.s.belege[r.hj]?.[id]?.status || 'offen'},
      {key: 'x', label: '', ns: 1, h: r => `<button class="btn sm" type="button" data-act="beleg" data-id="${id}" data-s="${r.s.id}" data-hj="${r.hj}">Beleg</button>`}], belege)}</div>`;
  const zeile = (l, v) => `<tr><td class="muted" style="width:150px">${l}</td><td>${v || '<span class="muted">–</span>'}</td></tr>`;
  const datTab = `<div class="card"><h2>Daten</h2><table class="kv">${zeile('Name', esc(pname(p)))}${zeile('Adresse', esc([p.adresse, `${p.plz || ''} ${p.ort || ''}`.trim()].filter(Boolean).join(', ')))}${zeile('E-Mail', esc(p.email))}${zeile('Telefon', esc(p.telefon))}
    ${zeile('J+S', p.jsBis || p.jsDiplom ? jsBadge(p, s).replace('class="jsb', 'style="margin-left:0" class="jsb') + ' ' + (dipBadges(p, true) || '') : '')}${zeile('Eintritt', esc(p.eintritt))}${zeile('Club Corner', ccSpalte(p))}
    ${privat ? zeile('IBAN', esc(p.iban ? ibanFormat(p.iban) : '')) + zeile('AHV', esc(({auto: 'auto', ja: 'pflichtig', nein: 'befreit'})[p.ahvPflicht || 'auto'])) : ''}${zeile('Notiz', esc(p.notiz))}</table>
    ${readOnly() ? '' : `<div style="margin-top:10px"><button class="btn pri" data-act="personEdit" data-id="${id}">Bearbeiten</button></div>`}</div>`;
  const ueberTab = `<div><div class="card"><h2>Funktionen <small>${esc(s.name)}</small></h2>${zs.length ? `<table class="kv">${zs.map(z => zeile(esc(tname(z.teamId)), `${esc(z.rolle || fname(z.funktionId))} <span class="muted">· CHF ${chf0(budget(z))}</span>`)).join('')}</table>` : '<p class="muted">Keine Funktion in dieser Saison.</p>'}</div>${entTab}</div>`;
  const inhalt = {ueber: ueberTab, fkt: fktTab, ent: entTab, belege: belTab, daten: datTab}[tab] || ueberTab;
  return pageTop(esc(pname(p)), true, true) + `<p style="margin:-6px 0 12px"><a data-act="nav" data-v="personen" style="cursor:pointer">‹ Staff</a>${p.aktiv === false ? ' <span class="tag">inaktiv</span>' : ''}</p>` + psFoto(p) + kpis + tabs + inhalt;
};
function personDialog(id){
  const p = idx.p[id];
  const hist = D.saisons.flatMap(s => s.zuordnungen.filter(z => z.personId === id).map(z => ({s, z})));
  const belege = D.saisons.flatMap(s => ['H1', 'H2'].map(hj => ({s, hj, a: abrechnung(s, id, hj)})).filter(x => x.a.brutto || x.a.gutschein || x.a.vzPos?.length)), mitGs = belege.some(x => x.a.gutschein), mitVz = belege.some(x => x.a.vzPos?.length);
  dialog(pname(p), `<p class="muted">${esc([p.adresse, `${p.plz} ${p.ort}`.trim(), p.email, p.telefon].filter(Boolean).join(' · '))}${src?.kind !== 'sb' || istAdmin() ? `<br>IBAN: ${esc(p.iban ? ibanFormat(p.iban) : 'fehlt')}${p.ahvNr ? ' · AHV-Nr. ' + esc(p.ahvNr) : ''}` : ''}</p>
    <h4>Funktionen</h4>${table('pd1', [{key: 's', label: 'Saison', v: r => r.s.name}, {key: 't', label: 'Team', v: r => tname(r.z.teamId)}, {key: 'f', label: 'Funktion', v: r => r.z.rolle || fname(r.z.funktionId)},
      {key: 'b', label: 'Budget', n: 1, v: r => budget(r.z), h: r => chf0(budget(r.z))}, {key: 'i', label: 'Ist', n: 1, v: r => istJahr(r.s, r.z), h: r => chf0(istJahr(r.s, r.z))}], hist)}
    <h4>Auszahlungen</h4>${table('pd2', [{key: 's', label: 'Saison', v: r => r.s.name}, {key: 'hj', label: 'Halbjahr', v: r => HJk[r.hj]}, {key: 'b', label: 'Brutto', n: 1, h: r => chf(r.a.brutto)},
      ...(mitGs ? [{key: 'g', label: 'Gutschein', n: 1, h: r => r.a.gutschein ? `<span title="Teil der Entschädigung als Ausrüstungsgutschein statt Lohn${lgGutschein(r.s, id, r.hj) ? ', Code ' + esc(lgGutschein(r.s, id, r.hj).code) : ''}">🎽 ${chf(r.a.gutschein)}</span>` : '<span class="muted">–</span>'}] : []),
      ...(mitVz ? [{key: 'vz', label: 'Verzicht / nicht ausgeübt', n: 1, h: r => r.a.vzPos?.length ? `<span title="${esc(vzListeText(r.a.vzPos).join(' · '))}">${chf(r.a.verzicht + num(r.a.nichtAus))}</span>` : '<span class="muted">–</span>'}] : []),
      {key: 'n', label: 'Netto', n: 1, h: r => chf(r.a.netto)}, {key: 'st', label: 'Status', v: r => r.s.belege[r.hj]?.[id]?.status || 'offen'},
      {key: 'x', label: '', ns: 1, h: r => `<button class="btn sm" type="button" data-act="beleg" data-id="${id}" data-s="${r.s.id}" data-hj="${r.hj}">Beleg</button>`}], belege)}`,
    `<button class="btn" value="edit">Bearbeiten</button><button class="btn pri" value="cancel">Schliessen</button>`,
    rv => { if (rv === 'edit') setTimeout(() => personEdit(id), 0); });
}

function zuEdit(id, preTeam, prePerson, saisonId, zurueck){
  if (budgetGesperrt(saisonId || S().id)) return budgetFrei(() => zuEdit(id, preTeam, prePerson, saisonId, zurueck), saisonId || S().id);
  const s = (saisonId && D.saisons.find(x => x.id === saisonId)) || S();
  const z = id ? s.zuordnungen.find(z => z.id === id) : {id: uid('z'), personId: prePerson || null, teamId: preTeam || D.teams[0]?.id, funktionId: 'TR', rolle: '', trainings: 0, spiele: 0, einheitenBudget: 0, grund: istOffen(preTeam) ? OFFEN_ANSATZ : D.einstellungen.ansatzGrund || 10, js: istOffen(preTeam) ? 0 : 10, treue: 0, faktor: 1, pauschaleH1: 0, pauschaleH2: 0, ansatzEinsatz: 0, budgetEinsaetze: 0, budgetManuell: null, notiz: ''};
  dialog((id ? 'Zuordnung bearbeiten' : 'Neue Zuordnung') + (saisonId ? ' · ' + s.name : ''), `<div class="form" id="zuForm">
    ${fp('personId', 'Person', z.personId || '', 'w2')}${fs('teamId', 'Team', z.teamId, D.teams.map(t => [t.id, t.name]))}
    ${fs('funktionId', 'Funktion', z.funktionId, D.funktionen.map(f => [f.id, `${f.name} (${ART[f.abrechnung]})`]))}${ff('rolle', 'Bezeichnung (z. B. Haupttrainer)', z.rolle)}
    <div class="calc" style="background:none;padding:0;font-weight:600" data-show="einheiten">Pro Einheit</div>
    ${ff('trainings', 'Trainings / Jahr', z.trainings, 'number', 'x-einheiten')}${ff('spiele', 'Spiele / Jahr', z.spiele, 'number', 'x-einheiten')}${ff('einheitenBudget', 'Einheiten Budget', z.einheitenBudget, 'number', 'x-einheiten')}
    ${ff('grund', 'Grundbeitrag', z.grund, 'number', 'x-einheiten')}
    <label class="x-einheiten"><span id="jsLbl" class="lbl-js ${z.personId ? jsStatus(idx.p[z.personId], s).k : ''}">J+S${jsAuto() ? ' (automatisch)' : ''}</span><input name="js" type="number" step="any" value="${esc(jsAuto() ? jsWertT(z, s) : z.js)}" list="jsl" ${jsAuto() ? 'readonly title="aus «J+S gültig bis» der Person"' : ''}><datalist id="jsl">${D.einstellungen.jsWerte.map(j => `<option value="${j.wert}">${esc(j.label)}</option>`).join('')}</datalist><span class="hint" id="jsInfo">${jsInfo(z.personId, s)}</span></label>
    <label class="x-einheiten">Vereinstreue<input name="treue" type="number" step="any" value="${esc(z.treue)}"><button type="button" class="btn sm" data-act="treueCalc" style="margin-top:3px">aus Eintrittsjahr</button></label>
    ${ff('faktor', 'Faktor', z.faktor, 'number', 'x-einheiten')}
    ${ff('pauschaleH1', 'Pauschale 1. HJ', z.pauschaleH1, 'number', 'x-pauschal')}${ff('pauschaleH2', 'Pauschale 2. HJ', z.pauschaleH2, 'number', 'x-pauschal')}
    ${ff('ansatzEinsatz', 'Ansatz pro Einsatz (leer = Standard)', z.ansatzEinsatz || '', 'number', 'x-einsatz')}${ff('budgetEinsaetze', 'Einsätze Budget / Jahr', z.budgetEinsaetze, 'number', 'x-einsatz')}
    ${ff('budgetManuell', 'Budget manuell (überschreibt)', z.budgetManuell ?? '', 'number')}
    <label class="full">Notiz<input name="notiz" value="${esc(z.notiz)}"></label>
    <div class="calc" id="zuCalc"></div></div>`,
    (id ? `<button class="btn" value="del" formnovalidate style="margin-right:auto">Löschen</button><button class="btn" value="copy">Als Kopie speichern</button>` : '') + `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`,
    async (rv, f) => {
      if (rv === 'del') { if (!await frage('Zuordnung löschen?', 'Löschen', true)) return; s.zuordnungen = s.zuordnungen.filter(x => x.id !== z.id); ['H1', 'H2'].forEach(h => delete s.erfassung[h][z.id]); }
      else {
        const t = rv === 'copy' ? {...z, id: uid('z')} : z;
        applyZu(t, f);
        if (!id || rv === 'copy') s.zuordnungen.push(t);
      }
      persist(); render();
    });
  if (zurueck) {   // aus dem Personen-Dialog geöffnet: danach (auch bei Abbrechen) dorthin zurück
    const dlg = $('#dlg'), weiter = dlg.onclose;
    dlg.onclose = () => { weiter(); setTimeout(() => { if (dlg.open) dlg.addEventListener('close', () => setTimeout(zurueck, 0), {once: true}); else zurueck(); }, 0); };
  }
  const upd = () => {
    const f = formData(); const t = applyZu({...z}, f); const a = art(t);
    document.querySelectorAll('#zuForm [class*="x-"]').forEach(el => el.style.display = el.classList.contains('x-' + a) ? '' : 'none');
    document.querySelectorAll('#zuForm [data-show]').forEach(el => el.style.display = el.dataset.show === a ? '' : 'none');
    $('#zuCalc').innerHTML = (a === 'einheiten' ? `Ansatz pro Einheit: (${num(t.grund)} + ${num(t.js)} + ${num(t.treue)}) × ${num(t.faktor)} = <b>CHF ${chf(ansatz(t))}</b><br>${ansatzM(t) ? `Mit Budget manuell: CHF ${chf(t.budgetManuell)} ÷ ${num(t.einheitenBudget)} Einheiten = <b>CHF ${chf(ansatzEff(t))} pro Einheit</b> (gilt für Budget und Abrechnung)<br>` : ''}` : a === 'einsatz' ? `Ansatz pro Einsatz: <b>CHF ${chf(ansatzE(t))}</b><br>` : '') +
      `Budget berechnet: CHF ${chf(budgetCalc(t))}` + (isSet(t.budgetManuell) ? ` · <b>Budget manuell: CHF ${chf(t.budgetManuell)}</b>` : ` · <b>Jahresbudget: CHF ${chf(budget(t))}</b>`);
  };
  const form = $('#zuForm');
  form.addEventListener('input', e => {
    if (e.target.name === 'personId') { $('#jsInfo').innerHTML = jsInfo(e.target.value, s); $('#jsLbl').className = 'lbl-js ' + (e.target.value ? jsStatus(idx.p[e.target.value], s).k : ''); }
    const fw = n => form.querySelector(`[name=${n}]`);
    if (e.target.name === 'teamId' && istOffen(e.target.value)) { fw('grund').value = OFFEN_ANSATZ; fw('treue').value = 0; fw('js').value = 0; }
    if (['personId', 'teamId'].includes(e.target.name) && jsAuto()) fw('js').value = jsWertT({teamId: fw('teamId').value, personId: fw('personId').value}, s);
    if (e.target.name === 'trainings' || e.target.name === 'spiele') form.querySelector('[name=einheitenBudget]').value = num(form.querySelector('[name=trainings]').value) + num(form.querySelector('[name=spiele]').value);
    if (e.target.name === 'funktionId' && !id) { const f = idx.f[e.target.value]; if (f?.abrechnung === 'pauschal') { form.querySelector('[name=pauschaleH1]').value = f.pauschaleHJ; form.querySelector('[name=pauschaleH2]').value = f.pauschaleHJ; } }
    upd();
  });
  form.addEventListener('change', upd);
  upd();
}
function applyZu(z, f){
  ['trainings', 'spiele', 'einheitenBudget', 'grund', 'js', 'treue', 'faktor', 'pauschaleH1', 'pauschaleH2', 'ansatzEinsatz', 'budgetEinsaetze'].forEach(k => z[k] = num(f[k]));
  z.personId = f.personId || null; z.teamId = f.teamId; z.funktionId = f.funktionId; z.rolle = f.rolle; z.notiz = f.notiz;
  z.budgetManuell = isSet(f.budgetManuell) ? num(f.budgetManuell) : null;
  return z;
}
function treueCalc(){
  const form = $('#zuForm'); const p = idx.p[form.querySelector('[name=personId]').value];
  if (!p || !num(p.eintritt)) { toast('Bei der Person ist kein Eintrittsjahr erfasst'); return; }
  const jahre = parseInt(S().id) - num(p.eintritt);
  const st = D.einstellungen.treueStufen.find(x => jahre <= x.bis) || {wert: 0};
  form.querySelector('[name=treue]').value = st.wert; form.dispatchEvent(new Event('input')); toast(`${jahre} Jahre im Verein → ${st.wert}`);
}
