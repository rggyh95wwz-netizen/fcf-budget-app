/* Matchberichte in FCF Staff (Ansicht «berichte»), geladen von index.html beim ersten Öffnen. Nutzt deren Helfer (sbRpc, sbStorage, dialog, frage, toast, esc …).
   Datenbank: supabase/matchberichte.sql. Darstellung des Berichts: bericht/ansicht.js, gleich wie auf der Webseite.
   Entwürfe speichern sich beim Tippen. Ist der Bericht schon öffentlich, gehen Änderungen erst mit «Änderungen veröffentlichen» raus.
   Bilder: {n: Name, q: 'handy' oder 'foto' (Fotograf), h: Hauptbild, p: Presse, x und y: Bildfokus in Prozent, fehlt er, gilt 50/30}. Bilder vom Fotografen ersetzen auf der Webseite jene vom Handy (mb_bilder). */
(function(){
const B = {team: '', sicht: 'liste', d: null, zeit: 0, f: null, stand: '', timer: 0, laeuft: null, nochmals: false, laden: false, ja: false};
const teams = () => src?.mb?.teams || [], team = () => teams().find(t => t.id === B.team) || (trAn() && teams().find(t => t.id === trTeam()?.id)) || teams()[0];
const nurLesen = () => !!src?.vorschau, zufall = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => (x % 36).toString(36)).join('');
const heute = () => ppIso(new Date()), tagKurz = iso => { const d = ppDat(iso); return `${PP_TAGE[ppWt(iso)]} ${d.getDate()}.${d.getMonth() + 1}.`; };
const ort = x => x.art === 'test' ? `Testspiel, ${x.heim ? 'daheim' : 'auswärts'}` : x.art === 'cup' ? `Cup, ${x.heim ? 'daheim' : 'auswärts'}` : x.heim ? 'Heimspiel' : 'auswärts';
const FELDER = ['id', 'teamId', 'datum', 'zeit', 'gegner', 'heim', 'art', 'torWir', 'torGegner', 'titel', 'kurz', 'text', 'bilder', 'fotograf', 'video'];
const ytId = v => String(v || '').match(/(?:youtu\.be\/|[?&]v=|youtube(?:-nocookie)?\.com\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/)?.[1] || '';
const kopie = r => ({...Object.fromEntries(FELDER.map(k => [k, r[k]])), bilder: r.bilder.map(b => ({...b})), torWir: r.torWir ?? '', torGegner: r.torGegner ?? '', video: r.video ? 'https://youtu.be/' + r.video : '', status: r.status, geaendert: r.geaendert, sponsoren: r.sponsoren || B.d?.sponsoren || [], alt: r.bilder.map(b => b.n), geladen: []});
const oeffentlich = () => B.f?.status === 'oeffentlich';
const pfade = (f, n) => [`${f.teamId}/${f.id}/${n}.jpg`, `${f.teamId}/${f.id}/${n}-k.jpg`];
const bildUrl = (f, n) => FCFB.bild({team: f.teamId, id: f.id}, n, true);
const dateienWeg = (f, namen) => namen.length ? sbStorage('DELETE', 'object/matchberichte', JSON.stringify({prefixes: namen.flatMap(n => pfade(f, n))}), {'Content-Type': 'application/json'}).catch(() => {}) : null;
const zeige = sicht => { B.sicht = sicht; if (ui.view === 'berichte') { render(); window.scrollTo(0, 0); } };

async function laden(){
  const t = team(); if (!t || B.laden) return; B.laden = true;
  try {
    if (!nurLesen()) await planMerken(t.id);
    B.d = {team: t.id, ...await sbRpc('mb_liste', {tid: t.id})}; B.fehler = '';
  } catch(e){ B.fehler = e.message; B.d ||= {team: t.id, berichte: [], spiele: []}; }
  B.laden = false; B.zeit = Date.now(); if (ui.view === 'berichte' && B.sicht === 'liste') render();
}
/* football.ch liefert nur kommende Spiele. Einmal pro Tag und Gerät merken, damit das Spiel nach dem Schlusspfiff noch in der Liste steht. */
async function planMerken(tid){
  const k = 'fcf_mb_plan_' + tid; try { if (localStorage.getItem(k) === heute()) return; } catch(e){}
  const l = (await fcfAuf.spielplan(tid)).map(x => ({datum: x.d, zeit: x.z, gegner: x.g, heim: x.heim, art: x.art})); if (!l.length) return;
  try { await sbRpc('mb_plan', {tid, l}); localStorage.setItem(k, heute()); } catch(e){}
}

/* ---------- Liste ---------- */
function liste(){
  const t = team(); if (!t) return pageTop('Matchberichte', false) + '<div class="card empty">Für dich ist noch kein Team freigeschaltet. Bitte melde dich beim Admin.</div>';
  if (B.d?.team !== t.id) B.d = null;
  if (!B.laden && (!B.d || Date.now() - B.zeit > 60e3)) setTimeout(laden, 0);
  const neu = nurLesen() ? '' : '<button class="btn" data-act="mbNeu">+ Bericht</button>', top = pageTop(src.mb.nur ? `Hallo ${esc(src.mb.name || '')}` : 'Matchberichte', false, false, neu);
  if (!B.d) return top + '<div class="card"><p class="muted">Lade …</p></div>';
  const wahl = teams().length > 1 ? `<div class="seg etabs" style="margin-bottom:14px">${teams().map(x => `<button class="${x.id === t.id ? 'on' : ''}" data-act="mbTeam" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>` : '';
  const offen = B.d.spiele.filter(x => x.datum <= heute()), bald = B.d.spiele.filter(x => x.datum > heute()).reverse(), l = B.d.berichte, von = s => l.filter(r => s.includes(r.status));
  const spiel = (x, knopf) => `<div class="trz">${mhTag(x.datum)}<span><b>${esc(x.gegner)}</b><small>${esc([x.zeit, ort(x)].filter(Boolean).join(', '))}</small></span>${knopf ? `<button class="btn sm" data-act="mbSpiel" data-id="${esc(x.datum)}">Schreiben</button>` : ''}</div>`;
  const bericht = r => `<button type="button" class="trz" data-act="mbOeffnen" data-id="${esc(r.id)}">${mhTag(r.datum)}<span><b>${esc(r.gegner)}</b><small>${esc(r.status === 'oeffentlich' ? r.titel : `${r.status === 'zurueck' ? 'Zurückgezogen. ' : ''}Zuletzt bearbeitet von ${r.geaendertVon || '–'}`)}${r.status === 'oeffentlich' && r.datum < B.d.saisonAb ? '<br>Letzte Saison, nicht mehr auf der Webseite' : ''}</small></span>${r.torWir != null && r.torGegner != null ? `<span class="trr ${r.torWir > r.torGegner ? 'ja' : r.torWir < r.torGegner ? 'nein' : ''}">${r.torWir}:${r.torGegner}</span>` : '<span class="muted">›</span>'}</button>`;
  const e = offen[0], entwurf = von(['entwurf', 'zurueck']), raus = von(['oeffentlich']);
  return top + wahl + `${B.fehler ? `<div class="notice warn">Die Berichte konnten nicht geladen werden: ${esc(B.fehler)}</div>` : ''}<div class="mbg">
    ${e ? `<div class="card" style="border:2px solid var(--accent)"><span class="tag eins">Bericht fehlt</span><div class="trs" style="margin-top:8px">${esc(e.gegner)}</div><div class="muted">${esc([tagKurz(e.datum), ort(e)].join(', '))}</div>${nurLesen() ? '' : `<button class="btn pri" style="margin-top:12px;padding:10px 16px" data-act="mbSpiel" data-id="${esc(e.datum)}">Bericht schreiben</button>`}</div>` : ''}
    ${offen.length > 1 ? `<div class="card mhk"><h2>Ohne Bericht</h2>${offen.slice(1, 5).map(x => spiel(x, !nurLesen())).join('')}</div>` : ''}
    ${entwurf.length ? `<div class="card mhk"><h2>Entwürfe</h2>${entwurf.map(bericht).join('')}</div>` : ''}
    <div class="card mhk"><h2>Veröffentlicht</h2>${raus.map(bericht).join('') || '<p class="muted" style="margin:0">Noch kein Bericht veröffentlicht.</p>'}</div>
    ${bald.length ? `<div class="card mhk"><h2>Nächste Spiele</h2>${bald.slice(0, 3).map(x => spiel(x)).join('')}</div>` : ''}
    <p class="hint">Nach der Saison verschwinden die Berichte von der Webseite. Hier bleiben sie gespeichert.</p></div>`;
}

/* ---------- Schreiben ---------- */
const videoText = f => !f.video.trim() ? 'Lade das Highlight-Video auf den YouTube-Kanal des FCF, tippe dort auf «Teilen» und füge den Link hier ein. «Nicht gelistet» geht auch, «Privat» nicht.' : ytId(f.video) ? '✓ Video erkannt. In der Vorschau kannst du sehen, wo es steht.' : 'Das ist kein Link zu einem Video auf YouTube.';
function formular(){
  const f = B.f, pub = oeffentlich(), ro = nurLesen() ? 'disabled' : '', t = teams().find(x => x.id === f.teamId);
  const feld = (k, l, typ = 'text', extra = '') => `<label>${l}<input data-mb="${k}" type="${typ}" value="${esc(f[k] ?? '')}" ${extra} ${ro}></label>`;
  const profi = f.bilder.some(b => b.q === 'foto');
  const bilder = q => { const l = f.bilder.filter(b => b.q === q); return `<div class="mbq"><b>${q === 'foto' ? 'Vom Fotografen' : 'Vom Handy'}</b><small>${q === 'foto' ? 'Ersetzen die Handyfotos auf der Webseite, sobald welche da sind.' : profi ? 'Nur hier gespeichert, auf der Webseite stehen die Bilder vom Fotografen.' : 'Vorläufig, bis Bilder vom Fotografen kommen.'}</small></div>
    <div class="mbb${q === 'handy' && profi ? ' blass' : ''}">${l.map(b => `<button type="button" data-act="mbBild" data-id="${esc(b.n)}" class="${b.h ? 'haupt' : ''}" aria-label="Bild bearbeiten"><img src="${esc(bildUrl(f, b.n))}" alt="" style="object-position:${b.x ?? 50}% ${b.y ?? 30}%">${b.h || b.p ? `<span>${[b.h && 'Hauptbild', b.p && 'Presse'].filter(Boolean).join(', ')}</span>` : ''}</button>`).join('')}${ro || f.bilder.length >= 30 ? '' : `<label class="plus" aria-label="${q === 'foto' ? 'Bilder vom Fotografen' : 'Bilder vom Handy'} hinzufügen">+<input type="file" accept="image/*" multiple data-mbfoto="${q}"></label>`}</div>`; };
  return `<div class="top"><h1><button class="btn" data-act="mbZurueck" aria-label="Zurück">‹</button> ${esc(f.gegner || 'Neuer Bericht')}</h1><div class="sel"><span class="tag" id="mbStand">${esc(B.stand)}</span></div></div>
    <div class="mbg mbf">${pub ? '<div class="notice">Dieser Bericht ist öffentlich. Deine Änderungen erscheinen erst mit «Änderungen veröffentlichen».</div>' : ''}
    <div class="card"><div class="mbt"><b>Frauenfeld</b><input data-mb="torWir" inputmode="numeric" maxlength="2" value="${esc(f.torWir)}" aria-label="Tore Frauenfeld" ${ro}><span>:</span><input data-mb="torGegner" inputmode="numeric" maxlength="2" value="${esc(f.torGegner)}" aria-label="Tore Gegner" ${ro}><b>${esc(f.gegner || 'Gegner')}</b></div>
      <details ${f.gegner ? '' : 'open'}><summary>Gegner, Datum und Ort${f.gegner ? `: ${esc(tagKurz(f.datum))}, ${esc(ort(f))}` : ''}</summary><div class="form" style="margin-top:10px">${feld('gegner', 'Gegner', 'text', 'maxlength="60"')}${feld('datum', 'Datum', 'date', `max="${heute()}"`)}
        <label>Ort<select data-mb="heim" ${ro}><option value="1" ${f.heim ? 'selected' : ''}>daheim</option><option value="" ${f.heim ? '' : 'selected'}>auswärts</option></select></label><label>Art<select data-mb="art" ${ro}>${[['', 'Meisterschaft'], ['cup', 'Cup'], ['test', 'Testspiel']].map(([k, l]) => `<option value="${k}" ${f.art === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></details>
      ${feld('titel', 'Titel', 'text', 'maxlength="100" placeholder="Sieg im ersten Heimspiel"')}
      <label><span class="mbl">Kurztext für News und WhatsApp <i id="mbZahl">${(f.kurz || '').length} von 300</i></span><textarea data-mb="kurz" rows="3" maxlength="300" ${ro}>${esc(f.kurz)}</textarea></label>
      <label>Bericht<textarea data-mb="text" rows="8" maxlength="12000" placeholder="Schreiben oder ins Mikrofon der Tastatur sprechen. Eine leere Zeile macht einen neuen Absatz." ${ro}>${esc(f.text)}</textarea></label></div>
    <div class="card"><h2>Bilder <small>${f.bilder.length} von 30</small></h2>${bilder('handy')}${bilder('foto')}${feld('fotograf', 'Name des Fotografen (erscheint unter den Bildern)', 'text', 'maxlength="80"')}<p class="hint" style="margin-bottom:0">Tippe auf ein Bild, um den Ausschnitt anzupassen, es als Hauptbild oder für die Presse zu wählen oder zu löschen.</p></div>
    ${B.d?.mitVideo ? `<div class="card"><h2>Video</h2>${feld('video', 'Link zum Video auf YouTube', 'url', 'maxlength="200" placeholder="https://youtu.be/…"')}<p class="hint" id="mbVideo" style="margin-bottom:0">${videoText(f)}</p></div>` : ''}
    <div class="card mbsp"><b>Sponsor</b><span class="muted">${f.sponsoren.length ? esc(f.sponsoren.map(s => s.firma).join(', ')) + ', kommt automatisch aus dem Vertrag' : 'Kein Vertrag für den Matchbericht, die Sponsorleiste fehlt.'}</span></div>
    ${pub || !f.geaendert || nurLesen() ? '' : `<button class="btn" data-act="mbLoeschen">Entwurf löschen</button>`}
    <div class="mbfuss">${pub ? '<button class="btn" data-act="mbVerwerfen">Verwerfen</button>' : '<button class="btn" data-act="mbZurueck">Später weiter</button>'}<button class="btn pri" data-act="mbVorschau">Vorschau</button></div></div>`;
}
const web = f => { const p = f.bilder.some(b => b.q === 'foto'), l = f.bilder.filter(b => !p || b.q === 'foto'), alle = [...l.filter(b => b.h), ...l.filter(b => !b.h)].map(b => b.n);
  return {id: f.id, team: f.teamId, teamName: teams().find(t => t.id === f.teamId)?.name || '', datum: f.datum, gegner: f.gegner, heim: f.heim, art: f.art, wir: f.torWir === '' ? null : f.torWir, sie: f.torGegner === '' ? null : f.torGegner, titel: f.titel, kurz: f.kurz, text: f.text, bild: alle[0], alle, fotograf: f.fotograf, fokus: Object.fromEntries(l.filter(b => b.x != null).map(b => [b.n, [b.x, b.y]])), video: ytId(f.video), sponsoren: f.sponsoren}; };
const fehlt = f => !f.gegner ? 'Der Gegner fehlt' : f.torWir === '' || f.torGegner === '' ? 'Das Resultat fehlt' : !f.titel.trim() ? 'Der Titel fehlt' : !f.kurz.trim() ? 'Der Kurztext fehlt' : f.video.trim() && !ytId(f.video) ? 'Der Link zum Video ist kein Link von YouTube' : '';
const fragtBild = f => f.bilder.length > 0 && (!oeffentlich() || f.bilder.some(b => !f.alt.includes(b.n)));
function vorschau(){
  const f = B.f, m = fehlt(f); FCFB.css();
  return `<div class="top"><h1><button class="btn" data-act="mbForm" aria-label="Zurück">‹</button> Vorschau</h1><div class="sel"><span class="tag eins">${oeffentlich() ? 'Änderungen noch nicht öffentlich' : 'Noch nicht öffentlich'}</span></div></div>
    <div class="mbg"><div class="mbvor">${FCFB.seite(web(f))}</div>
    ${m ? `<div class="notice warn"><b>${esc(m)}.</b> Danach kannst du veröffentlichen.</div>` : fragtBild(f) ? `<div class="card"><h2>Vor dem Veröffentlichen</h2><label class="mbja"><input type="checkbox" id="mbJa" ${B.ja ? 'checked' : ''}> Alle auf den Bildern sind einverstanden, bei Minderjährigen die Eltern.</label></div>` : ''}
    <div class="mbfuss"><button class="btn" data-act="mbForm">Ändern</button><button class="btn pri" data-act="mbRaus" ${m || nurLesen() ? 'disabled' : ''}>${oeffentlich() ? 'Änderungen veröffentlichen' : 'Veröffentlichen'}</button></div></div>`;
}
function fertig(){
  const f = B.f, alt = B.d && f.datum < B.d.saisonAb, url = FCFB.link(f);
  return `<div class="top"><h1><button class="btn" data-act="mbListe" aria-label="Zurück">‹</button> ${esc(`${f.torWir}:${f.torGegner} gegen ${f.gegner}`)}</h1><div class="sel"><span class="tag ${alt ? '' : 'pau'}">${alt ? 'Letzte Saison' : 'Öffentlich'}</span></div></div>
    <div class="mbg"><div class="card"><h2>Auf der Webseite</h2>${alt ? '<p style="margin:0">Dieser Bericht ist aus einer früheren Saison und erscheint nicht mehr auf der Webseite.</p>' : `<div class="mbz"><span>Teamseite ${esc(web(f).teamName)}</span><span class="tag pau">sichtbar</span></div><div class="mbz"><span>Startseite, News</span><span class="tag pau">sichtbar</span></div>
      <div class="trb"><a class="btn" style="text-decoration:none" href="${esc(url)}" target="_blank" rel="noopener">Ansehen</a><button class="btn" data-act="mbLink">Link kopieren</button></div>`}</div>
    ${nurLesen() ? '' : `<div class="trb"><button class="btn" data-act="mbForm">Bearbeiten</button><button class="btn" style="color:var(--accent)" data-act="mbWeg">Zurückziehen</button></div>
    <p class="hint">Neue Bilder, zum Beispiel vom Fotografen, fügst du mit «Bearbeiten» hinzu.</p>`}</div>`;
}

/* ---------- Speichern ---------- */
function stand(t){ B.stand = t; const e = $('#mbStand'); if (e) e.textContent = t; }
/* Immer nur ein Speichern aufs Mal. Kommt während dem Speichern eine Änderung dazu, folgt gleich das nächste. */
function sichern(einverstanden = false){
  clearTimeout(B.timer); B.timer = 0;
  if (B.laeuft) { B.nochmals = true; return B.laeuft; }
  return B.laeuft = (async () => { try { let ok; do { B.nochmals = false; ok = await einmal(einverstanden); } while (ok && B.nochmals); return ok; } finally { B.laeuft = null; } })();
}
async function einmal(einverstanden){
  const f = B.f; if (!f || nurLesen()) return false; if (!f.gegner.trim() || !f.datum) { stand('Gegner fehlt'); return false; }
  const roh = JSON.stringify(Object.fromEntries(FELDER.map(k => [k, f[k]]))); if (roh === f.roh) return true;
  stand('Speichere …');
  try {
    const r = await sbRpc('mb_speichern', {d: {...JSON.parse(roh), video: ytId(f.video)}, basis: f.geaendert || null, einverstanden});
    if (r.konflikt) { konflikt(f, r.zeile); return false; }
    const weg = f.alt.filter(n => !r.zeile.bilder.some(b => b.n === n)); f.geaendert = r.zeile.geaendert; f.status = r.zeile.status; f.roh = roh; f.alt = r.zeile.bilder.map(b => b.n); dateienWeg(f, weg);
    B.zeit = 0; stand('Gespeichert'); return true;
  } catch(e){ stand('Nicht gespeichert'); toast('Nicht gespeichert: ' + e.message); return false; }
}
function konflikt(f, zeile){
  stand('Nicht gespeichert');
  dialog('Zwei Änderungen gleichzeitig', `<p>${esc(zeile.geaendertVon || 'Jemand anders')} hat diesen Bericht inzwischen auch bearbeitet. Welche Fassung soll gelten?</p>`, '<button class="btn" value="andere">Die andere Fassung</button><button class="btn pri" value="meine">Meine Fassung</button>', v => {
    if (v === 'andere') { B.f = {...kopie(zeile), sponsoren: f.sponsoren}; merkeRoh(); stand('Gespeichert'); render(); } else { f.geaendert = zeile.geaendert; f.status = zeile.status; f.alt = [...new Set([...f.alt, ...zeile.bilder.map(b => b.n)])]; f.status === 'oeffentlich' ? stand('Geändert') : sichern(); } });
}
const merkeRoh = () => { B.f.roh = JSON.stringify(Object.fromEntries(FELDER.map(k => [k, B.f[k]]))); };
const geaendert = () => B.f && B.f.roh !== JSON.stringify(Object.fromEntries(FELDER.map(k => [k, B.f[k]])));
function spaeter(){ if (oeffentlich()) return stand('Geändert'); stand('Speichere …'); clearTimeout(B.timer); B.timer = setTimeout(() => sichern(), 1200); }
document.addEventListener('input', e => {
  const k = e.target.dataset?.mb; if (!k || !B.f) return; let v = e.target.value;
  if (k === 'torWir' || k === 'torGegner') { v = v.replace(/\D/g, ''); if (v !== e.target.value) e.target.value = v; if (v !== '') v = +v; }
  B.f[k] = k === 'heim' ? !!v : v; if (k === 'kurz') $('#mbZahl').textContent = `${v.length} von 300`; if (k === 'video') $('#mbVideo').textContent = videoText(B.f); spaeter();
});
document.addEventListener('change', e => {
  if (e.target.id === 'mbJa') B.ja = e.target.checked;
  if (e.target.dataset?.mbfoto) { const l = [...e.target.files]; e.target.value = ''; hochladen(l, e.target.dataset.mbfoto); }
});
window.addEventListener('beforeunload', e => { if (B.timer || B.laeuft || B.hoch || oeffentlich() && geaendert()) e.preventDefault(); });

/* ---------- Bilder ---------- */
async function hochladen(l, q){
  const f = B.f; if (!l.length || !f) return; if (B.hoch) return toast('Bitte warten, bis die Bilder oben sind');
  if (!f.gegner.trim()) return toast('Bitte zuerst den Gegner eintragen');
  const frei = 30 - f.bilder.length; if (l.length > frei) { toast(`Höchstens 30 Bilder, ${frei} haben noch Platz`); l = l.slice(0, frei); }
  B.hoch = true; let schlecht = 0;
  try {
    if (!f.geaendert && !await sichern()) return;   // die Ablage nimmt Bilder erst an, wenn es den Bericht gibt
    for (const [i, datei] of l.entries()) {
      stand(`Bild ${i + 1} von ${l.length} …`);
      try {
        const n = zufall(16), [gross, klein] = await Promise.all([ptBlob(datei, 2000), ptBlob(datei, 640)]), p = pfade(f, n), kopf = {'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=3600'};
        await sbStorage('POST', 'object/matchberichte/' + p[0], gross, kopf); await sbStorage('POST', 'object/matchberichte/' + p[1], klein, kopf);
        f.bilder.push({n, q, h: !f.bilder.some(b => b.q === q && b.h), p: false}); f.geladen.push(n);
      } catch(e){ schlecht++; }
    }
  } finally { B.hoch = false; }
  if (schlecht) toast(`${schlecht} ${schlecht === 1 ? 'Bild konnte' : 'Bilder konnten'} nicht geladen werden`);
  if (B.f !== f) return; if (ui.view === 'berichte') render(); spaeter();
}
/* Hauptbild gibt es je Gruppe: Fallen die Bilder vom Fotografen weg, gilt wieder jenes vom Handy */
function bildDialog(n){
  const f = B.f, b = f.bilder.find(x => x.n === n); if (!b || nurLesen()) return;
  const url = esc(FCFB.bild({team: f.teamId, id: f.id}, n)), mit = !!B.d?.mitFokus; let x = b.x ?? 50, y = b.y ?? 30, neu = false;
  dialog('Bild', `<div class="mbfo">${mit ? '<p class="hint" id="mbFoT">Tippe auf die wichtigste Stelle, zum Beispiel das Gesicht. Sie bleibt überall sichtbar.</p>' : ''}<div class="gross"${mit ? ' id="mbFo" tabindex="0" role="group" aria-label="Wichtigste Stelle im Bild, mit den Pfeiltasten verschieben" aria-describedby="mbFoT"' : ''}><img src="${url}" alt="" draggable="false">${mit ? '<i></i>' : ''}</div>${mit ? `<div class="aus"><span><img src="${url}" alt=""><small>Teamseite</small></span><span><img src="${url}" alt=""><small>Handy</small></span><span><img src="${url}" alt=""><small>Liste</small></span></div>` : ''}</div><div style="display:grid;gap:12px;font-size:16px"><label class="chk"><input type="checkbox" name="h" ${b.h ? 'checked disabled' : ''}> Hauptbild</label><label class="chk"><input type="checkbox" name="p" ${b.p ? 'checked' : ''}> Für die Presse</label>
    <label style="display:flex;gap:10px;align-items:center">Herkunft<select name="q"><option value="handy" ${b.q === 'handy' ? 'selected' : ''}>Vom Handy</option><option value="foto" ${b.q === 'foto' ? 'selected' : ''}>Vom Fotografen</option></select></label></div>`,
    '<button class="btn gefahr" value="weg" style="margin-right:auto">Löschen</button><button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Übernehmen</button>', (v, d) => {
      if (B.f !== f) return;
      if (v === 'weg') f.bilder = f.bilder.filter(x => x !== b);
      else { if (neu) { b.x = x; b.y = y; } b.p = d.p; if (d.q !== b.q) { b.q = d.q; b.h = false; } if (d.h && !b.h) { f.bilder.forEach(x => { if (x.q === b.q) x.h = false; }); b.h = true; } }
      for (const q of ['handy', 'foto']) { const l = f.bilder.filter(x => x.q === q); if (l.length && !l.some(x => x.h)) l[0].h = true; l.filter(x => x.h).slice(1).forEach(x => { x.h = false; }); }
      render(); spaeter(); });
  const fo = $('#mbFo'); if (!fo) return;
  const setze = (a, c) => { x = Math.round(Math.min(100, Math.max(0, a))); y = Math.round(Math.min(100, Math.max(0, c))); zeig(); };
  const zeig = () => { const p = fo.querySelector('i'); p.style.left = x + '%'; p.style.top = y + '%'; document.querySelectorAll('.mbfo .aus img').forEach(e => { e.style.objectPosition = `${x}% ${y}%`; }); };
  const ort = e => { const r = fo.getBoundingClientRect(); neu = true; setze((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); };
  fo.onpointerdown = e => { fo.setPointerCapture(e.pointerId); ort(e); }; fo.onpointermove = e => { if (fo.hasPointerCapture(e.pointerId)) ort(e); };
  fo.onkeydown = e => { const w = {ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4]}[e.key]; if (w) { e.preventDefault(); neu = true; setze(x + w[0], y + w[1]); } };
  zeig();
}

/* ---------- Knöpfe ---------- */
function starte(x){ const t = team(); B.f = {id: zufall(12), teamId: t.id, datum: x?.datum || heute(), zeit: x?.zeit || '', gegner: x?.gegner || '', heim: x ? x.heim : true, art: x?.art || '', torWir: '', torGegner: '', titel: '', kurz: '', text: '', bilder: [], fotograf: '', video: '', status: 'entwurf', geaendert: null, sponsoren: B.d.sponsoren || [], alt: [], geladen: []}; B.ja = false; stand('Entwurf'); zeige('form'); }
/* Beim Verlassen: Entwurf speichern. Bei einem öffentlichen Bericht zuerst fragen, sonst wären die Änderungen still weg. */
async function verwerfen(){
  const f = B.f; if (geaendert() && !await frage('Deine Änderungen am öffentlichen Bericht verwerfen?', 'Verwerfen')) return false;
  dateienWeg(f, f.geladen.filter(n => !f.alt.includes(n))); return true;
}
const acts = {
  mbTeam: id => { B.team = id; B.d = null; render(); }, mbNeu: () => B.d && starte(), mbSpiel: d => starte(B.d.spiele.find(x => x.datum === d)),
  mbOeffnen: id => { const r = B.d.berichte.find(x => x.id === id); if (!r) return; B.f = kopie(r); merkeRoh(); B.ja = false; stand('Gespeichert'); zeige(r.status === 'oeffentlich' ? 'fertig' : 'form'); },
  mbForm: () => zeige('form'), mbVorschau: async () => { if (B.hoch) return toast('Bitte warten, bis die Bilder oben sind'); if (!oeffentlich() && !nurLesen() && !await sichern()) return B.f.gegner.trim() ? null : toast('Bitte den Gegner eintragen'); zeige('vorschau'); },
  mbZurueck: async () => { if (B.hoch) return toast('Bitte warten, bis die Bilder oben sind'); if (oeffentlich()) return acts.mbVerwerfen();
    if (B.f.gegner.trim() && (B.f.geaendert || geaendert() && (B.f.titel || B.f.kurz || B.f.text || B.f.torWir !== '')) && !nurLesen() && !await sichern()) return; acts.mbListe(); },
  mbListe: () => { clearTimeout(B.timer); B.timer = 0; B.f = null; B.zeit = 0; zeige('liste'); },
  mbVerwerfen: async () => { if (!await verwerfen()) return; const r = B.d?.berichte.find(x => x.id === B.f.id); if (!r || r.geaendert !== B.f.geaendert) return acts.mbListe(); B.f = kopie(r); merkeRoh(); stand('Gespeichert'); zeige('fertig'); },
  mbRaus: async () => {
    const f = B.f, bild = fragtBild(f); if (bild && !B.ja) return toast('Bitte zuerst bestätigen, dass alle auf den Bildern einverstanden sind');
    if (B.raus) return; B.raus = true;
    try {
      if (oeffentlich()) { if (!await sichern(bild)) return; }
      else { if (!await sichern()) return; const r = await sbRpc('mb_status', {bid: f.id, neu: 'oeffentlich', einverstanden: bild}); f.status = r.zeile.status; f.geaendert = r.zeile.geaendert; }
      B.ja = false; f.geladen = []; toast('Veröffentlicht'); await nachladen(f.id); zeige('fertig');
    } catch(e){ toast(e.message); } finally { B.raus = false; }
  },
  mbWeg: async () => { const f = B.f; if (!await frage('Den Bericht von der Webseite nehmen? Er bleibt hier als Entwurf. Soll ein Bild ganz weg, lösche es danach im Entwurf.', 'Zurückziehen', true)) return;
    try { await sbRpc('mb_status', {bid: f.id, neu: 'zurueck'}); toast('Zurückgezogen'); acts.mbListe(); } catch(e){ toast(e.message); } },
  mbLoeschen: async () => { const f = B.f; if (!await frage('Diesen Entwurf mit allen Bildern löschen?', 'Löschen', true)) return; clearTimeout(B.timer); B.timer = 0; if (B.laeuft) await B.laeuft;
    try { await dateienWeg(f, [...new Set([...f.alt, ...f.bilder.map(b => b.n)])]); await sbRpc('mb_loeschen', {bid: f.id}); toast('Gelöscht'); acts.mbListe(); } catch(e){ toast(e.message); } },
  mbLink: () => buCopy(FCFB.link(B.f), 'Link kopiert'), mbBild: bildDialog
};
async function nachladen(id){ try { B.d = {team: B.f.teamId, ...await sbRpc('mb_liste', {tid: B.f.teamId})}; B.zeit = Date.now(); const r = B.d.berichte.find(x => x.id === id); if (r) { B.f = kopie(r); merkeRoh(); stand('Gespeichert'); } } catch(e){ B.zeit = 0; } }
document.head.insertAdjacentHTML('beforeend', `<style>.mbg{max-width:680px}.mbf .card>label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--muted);margin-top:14px}.mbf input,.mbf textarea,.mbf select{font-size:16px;color:var(--text);width:100%}.mbf textarea{line-height:1.45;resize:vertical}.mbf summary{cursor:pointer;color:var(--muted);font-size:14px;padding:12px 0 0}.mbl{display:flex;justify-content:space-between;gap:10px}.mbl i{font-style:normal}
.mbt{display:grid;grid-template-columns:minmax(0,1fr) 56px auto 56px minmax(0,1fr);gap:8px;align-items:center}.mbt b{overflow-wrap:anywhere}.mbt b:first-child{text-align:right}.mbt input{font-size:22px!important;font-weight:700;text-align:center;padding:8px 2px}
.mbq{margin:4px 0 8px}.mbq small{display:block;color:var(--muted);font-size:13px}.mbb+.mbq{margin-top:18px}.mbb{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}.mbb>*{position:relative;aspect-ratio:4/3;border-radius:9px;overflow:hidden;padding:0;border:1px solid var(--line);background:var(--panel2);cursor:pointer}.mbb img{width:100%;height:100%;object-fit:cover;display:block}.mbb .haupt{outline:3px solid var(--accent)}.mbb span{position:absolute;left:0;right:0;bottom:0;background:#000000b3;color:#fff;font-size:11px;font-weight:600;padding:2px 5px}.mbb.blass img{opacity:.45}.mbb .plus{display:grid;place-items:center;border:1.5px dashed var(--muted);color:var(--accent);font-size:28px;background:none}.mbb .plus:focus-within{outline:3px solid var(--accent)}.mbb .plus input{position:absolute;inset:0;opacity:0;cursor:pointer;height:100%}
.mbfo{margin-bottom:14px}.mbfo .hint{margin:0 0 8px}.mbfo .gross{position:relative;width:fit-content;margin:0 auto}.mbfo .gross img{display:block;max-width:100%;max-height:36vh;border-radius:10px}.mbfo #mbFo{cursor:crosshair;touch-action:none;user-select:none;-webkit-user-select:none}.mbfo i{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border:3px solid #fff;border-radius:50%;box-shadow:0 0 0 2px #c50c0d,inset 0 0 0 2px #c50c0d;pointer-events:none}.mbfo .aus{display:flex;gap:10px;margin-top:12px;justify-content:center}.mbfo .aus span{min-width:0}.mbfo .aus img{display:block;height:66px;object-fit:cover;border-radius:7px}.mbfo .aus span:nth-child(1) img{aspect-ratio:1.85}.mbfo .aus span:nth-child(2) img{aspect-ratio:1.6}.mbfo .aus span:nth-child(3) img{aspect-ratio:1.35}.mbfo .aus small{display:block;text-align:center;font-size:12px;color:var(--muted);margin-top:3px}
.mbsp{display:grid;gap:2px}.mbfuss{position:sticky;bottom:0;display:flex;gap:10px;padding:12px 0;background:var(--bg);z-index:2}.mbfuss .btn{flex:1;padding:12px;font-size:15px;font-weight:600}.mbfuss .btn:disabled{opacity:.5}.mbvor{margin-bottom:16px;border:1px solid var(--line);border-radius:17px}.mbvor button,.mbvor a{pointer-events:none}.mbja{display:flex;gap:10px;align-items:flex-start;font-size:15px}.mbja input{width:22px;height:22px;flex:none}.mbz{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--line)}h2+.mbz{border-top:0}
@media(max-width:760px){.mbfuss{bottom:calc(58px + env(safe-area-inset-bottom))}}</style>`);
window.fcfBerichte = {acts, B, ansicht: () => { if (B.f && !teams().some(t => t.id === B.f.teamId)) { B.f = null; B.sicht = 'liste'; } return B.f && B.sicht !== 'liste' ? ({form: formular, vorschau, fertig})[B.sicht]() : liste(); }, offen: () => !!B.f && ui.view === 'berichte', weg: () => { clearTimeout(B.timer); Object.assign(B, {team: '', sicht: 'liste', d: null, f: null, timer: 0}); }};
})();
