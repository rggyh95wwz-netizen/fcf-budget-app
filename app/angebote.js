"use strict";
/* Angebote mit Startcode (supabase/angebote.sql): Kurse und Anlässe für die Webseite. Ein Startcode ist der bezahlte Platz, eingelöst wird er im Widget (angebote-widget.js), angemeldet in Sportmember.
   Alles läuft über Funktionen der Datenbank (ang_*), dort stehen Rechte und die Grenze der Plätze. Rolle «shop» verkauft nur, die Leitung pflegt Angebote und sieht alle Codes. */
const ANG_STELLEN = [['sportshop', 'Sportshop'], ['beizli', 'Beizli'], ['geschaeftsstelle', 'Geschäftsstelle'], ['online', 'Online']];
const ANG_ZAHL = [['twint', 'Twint'], ['bar', 'Bar'], ['karte', 'Karte'], ['gratis', 'Gratis']];
const ANG_STATUS = {verkauft: ['verkauft', 'warn'], eingeloest: ['eingelöst', 'pau'], storniert: ['storniert', '']};
const angName = (l, k) => l.find(x => x[0] === k)?.[1] || k;
const angDarf = () => src?.kind === 'sb' && ['admin', 'sportchef', 'geschaeftsstelle', 'shop'].includes(rolle());
const angWann = a => a.von === a.bis ? gsDatum(a.von) : `${gsDatum(a.von)} bis ${gsDatum(a.bis)}`;
const angPreis = n => num(n) ? 'CHF ' + chf(n) : 'gratis';
const angFind = id => ui.ang.angebote.find(a => a.id === id), angCodes = id => ui.ang.codes.filter(c => c.angebotId === id);
const angOffen = a => a.aktiv && a.bis >= ppIso(new Date());
const angLink = c => `${WEB_BASIS}angebote.html#a=${c.angebotId}&code=${c.code}`;
async function angLaden(){
  if (ui.ang?.laden) return; ui.ang = {...(ui.ang || {}), laden: true};
  try { ui.ang = {...await sbRpc('ang_liste'), ok: true}; }
  catch(e){ ui.ang = {ok: true, angebote: [], codes: [], err: e.status === 404 || /schema cache|does not exist|Could not find/i.test(e.message) ? 'fehlt' : e.message}; }
  if (ui.view === 'angebote') render();
}
V.angebote = () => {
  const top = pageTop('Angebote', false), g = ui.ang;
  if (!angDarf()) return top + '<div class="card empty">Nur mit Anmeldung als Leitung oder Shop.</div>';
  if (!g?.ok) { setTimeout(angLaden, 0); return top + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (g.err === 'fehlt') return top + '<div class="notice warn">Die Angebote sind noch nicht eingerichtet: Der Admin muss einmal das SQL «angebote.sql» im Supabase SQL Editor ausführen.</div>';
  if (g.err) return top + `<div class="notice warn">Fehler beim Laden: ${esc(g.err)}</div>`;
  const a = g.leitung && ui.angId && angFind(ui.angId); if (a) return top + angDetailHTML(a);
  const l = g.angebote.filter(x => g.leitung || angOffen(x));
  return top + `<div class="toolbar" style="margin-bottom:12px;flex-wrap:wrap">${g.leitung && !src.vorschau ? '<button class="btn pri" data-act="angNeu">+ Angebot</button>' : ''}<span class="sp"></span>${g.leitung ? '<button class="btn" data-act="angWeb" title="Code für das Widget auf der Vereins-Webseite kopieren">Webseite</button>' : ''}<button class="btn" data-act="angNeuLaden">↻ Neu laden</button></div>
    ${l.map(angKarteHTML).join('') || `<div class="card empty">${g.leitung ? 'Noch keine Angebote. Mit «+ Angebot» legst du das erste an.' : 'Im Moment gibt es keine Angebote zu verkaufen.'}</div>`}
    ${g.leitung ? '' : `<div class="card"><h2>Meine Verkäufe <small>letzte 30 Tage</small></h2>${angTabelle(g.codes, true)}</div>`}`;
};
const angKpis = a => { const l = angCodes(a.id).filter(c => c.status !== 'storniert'), e = l.filter(c => c.status === 'eingeloest').length, k = (t, v, s = '') => `<div class="kpi"><div class="l">${t}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
  return `<div class="kpis">${k('Frei', a.frei, `von ${a.plaetze} Plätzen`)}${k('Codes verkauft', l.length, a.vergeben ? `dazu ${a.vergeben} ohne Code vergeben` : '')}${k('Davon eingelöst', e, l.length - e ? `${l.length - e} noch offen` : '')}${k('Einnahmen', 'CHF ' + chf(l.reduce((s, c) => s + num(c.betrag), 0)))}</div>`; };
const angStand = a => a.bis < ppIso(new Date()) ? '<span class="tag">vorbei</span>' : !a.aktiv ? '<span class="tag">Entwurf</span>' : a.frei < 1 ? '<span class="tag red">ausgebucht</span>' : '<span class="tag pau">offen</span>';
const angVerkaufKnopf = a => angOffen(a) && !src.vorschau ? `<button class="btn pri" data-act="angVerkauf" data-id="${esc(a.id)}" ${a.frei < 1 ? 'disabled' : ''}>Startcode verkaufen</button>` : '';
function angKarteHTML(a){
  return `<div class="card"><h2>${esc(a.titel)} <small>${esc([angWann(a), a.zeit].filter(Boolean).join(', '))}</small><span>${angStand(a)}</span></h2>
    ${ui.ang.leitung ? angKpis(a) : `<p><b>${angPreis(a.preis)}</b>, ${a.frei} ${a.frei === 1 ? 'Platz' : 'Plätze'} frei</p>`}
    <div class="toolbar" style="margin-top:12px;flex-wrap:wrap">${angVerkaufKnopf(a)}${ui.ang.leitung ? `<button class="btn" data-act="angZeigen" data-id="${esc(a.id)}">Codes und Abgleich</button>${src.vorschau ? '' : `<button class="btn" data-act="angBearbeiten" data-id="${esc(a.id)}">Bearbeiten</button>`}` : ''}</div></div>`;
}
/* Tabelle der Codes: Shop sieht nur eigene Verkäufe und keine Namen */
function angTabelle(l, shop){
  const heute = ppIso(new Date()), darf = c => c.status !== 'storniert' && !src.vorschau && (!shop || (c.status === 'verkauft' && ppIso(new Date(c.verkauftAm)) === heute));
  return !l.length ? '<p class="muted">Noch keine Codes.</p>' : `<div class="tw" style="max-height:none"><table><thead><tr><th>Code</th>${shop ? '<th>Angebot</th>' : '<th>Kind</th>'}<th>Stand</th><th>Verkauft</th><th class="n">Betrag</th><th></th></tr></thead><tbody>${l.map(c => `<tr><td style="font-family:ui-monospace,monospace;white-space:nowrap">${esc(c.code)}</td><td>${esc(shop ? angFind(c.angebotId)?.titel || '' : c.kind || '')}</td>
      <td><span class="tag ${ANG_STATUS[c.status][1]}">${ANG_STATUS[c.status][0]}</span>${c.grund ? `<div class="hint">${esc(c.grund)}</div>` : ''}</td><td>${new Date(c.verkauftAm).toLocaleDateString('de-CH')}, ${esc(angName(ANG_STELLEN, c.stelle))}<div class="hint">${esc(angName(ANG_ZAHL, c.zahlart))}${c.verkauftVon ? ', ' + esc(c.verkauftVon) : ''}</div></td><td class="n">${chf(c.betrag)}</td>
      <td class="n" style="white-space:nowrap">${c.status === 'verkauft' ? `<button class="btn sm" data-act="angCode" data-id="${esc(c.id)}">Zeigen</button> ` : ''}${darf(c) ? `<button class="btn sm" data-act="angStorno" data-id="${esc(c.id)}">Stornieren</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function angDetailHTML(a){
  const l = angCodes(a.id), gilt = l.filter(c => c.status !== 'storniert'), st = ANG_STELLEN.map(([k, n]) => [n, gilt.filter(c => c.stelle === k)]).filter(x => x[1].length), z = (l, k) => l.filter(c => c.zahlart === k).reduce((s, c) => s + num(c.betrag), 0);
  return `<div class="toolbar" style="margin-bottom:12px;flex-wrap:wrap"><button class="btn" data-act="angZeigen" data-id="">‹ Alle Angebote</button><span class="sp"></span>${angVerkaufKnopf(a)}${src.vorschau ? '' : `<button class="btn" data-act="angBearbeiten" data-id="${esc(a.id)}">Bearbeiten</button>`}</div>
    <div class="card"><h2>${esc(a.titel)} <small>${esc([angWann(a), a.zeit].filter(Boolean).join(', '))}</small><span>${angStand(a)}</span></h2>${angKpis(a)}</div>
    ${st.length ? `<div class="card"><h2>Abrechnung pro Verkaufsstelle</h2><div class="tw" style="max-height:none"><table><thead><tr><th>Verkaufsstelle</th><th class="n">Codes</th><th class="n">Twint</th><th class="n">Bar</th><th class="n">Karte</th><th class="n">Total CHF</th></tr></thead><tbody>${st.map(([n, c]) => `<tr><td>${n}</td><td class="n">${c.length}</td>${['twint', 'bar', 'karte'].map(k => `<td class="n">${chf(z(c, k))}</td>`).join('')}<td class="n"><b>${chf(c.reduce((s, x) => s + num(x.betrag), 0))}</b></td></tr>`).join('')}</tbody></table></div></div>` : ''}
    <div class="card"><h2>Codes <small>${l.length}</small></h2>${angTabelle(l)}</div>
    <div class="card"><h2>Abgleich mit Sportmember</h2><p class="hint" style="margin-top:0">Namen der Teilnehmenden in Sportmember markieren, kopieren und hier einfügen, ein Name pro Zeile. Die Liste bleibt nur in diesem Fenster und wird nicht gespeichert.</p>
      <textarea id="angSm" rows="5" style="width:100%;font-size:16px" aria-label="Teilnehmende aus Sportmember">${esc(ui.angSm || '')}</textarea><div class="toolbar" style="margin-top:8px"><button class="btn" data-act="angAbgleich" data-id="${esc(a.id)}">Vergleichen</button></div>${ui.angSm ? angAbgleichHTML(a) : ''}</div>`;
}
/* Eingelöste Codes gegen Namen aus Sportmember: jede Zeile zählt höchstens einmal, Reihenfolge von Vor- und Nachname ist egal */
function angAbgleichen(kinder, text){
  const zl = text.split(/\n/).map(x => x.trim()).filter(x => /\p{L}{2,}/u.test(x)).map(t => ({t, w: psuNorm(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean)})), fehlt = [];
  kinder.forEach(k => { const w = psuNorm(k).split(/[^\p{L}\p{N}]+/u).filter(Boolean), i = zl.find(z => !z.k && w.every(x => z.w.includes(x))); if (i) i.k = k; else fehlt.push(k); });
  return {fehlt, ohne: zl.filter(z => !z.k).map(z => z.t), ok: zl.filter(z => z.k).length};
}
function angAbgleichHTML(a){
  const r = angAbgleichen(angCodes(a.id).filter(c => c.status === 'eingeloest' && c.kind).map(c => c.kind), ui.angSm), li = l => `<ul style="margin:6px 0 0;padding-left:20px">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return `<div style="display:grid;gap:10px;margin-top:12px"><div><span class="tag pau">${r.ok} ${r.ok === 1 ? 'Kind stimmt' : 'Kinder stimmen'} überein</span></div>
    ${r.ohne.length ? `<div class="notice warn"><b>In Sportmember angemeldet, aber ohne Startcode (${r.ohne.length})</b>${li(r.ohne)}</div>` : ''}${r.fehlt.length ? `<div class="notice warn"><b>Startcode eingelöst, aber nicht in Sportmember (${r.fehlt.length})</b>${li(r.fehlt)}<div class="hint">Das Formular wurde vermutlich nicht fertig ausgefüllt, oder der Name ist anders geschrieben.</div></div>` : ''}</div>`;
}
async function angTun(fn, args, ok){
  const k = $('#dlgFoot .pri'); if (k) k.disabled = true;
  try { const r = await sbRpc(fn, args); if ($('#dlg').open) $('#dlg').close('cancel'); if (ok) toast(ok); await angLaden(); return r ?? true; }
  catch(e){ if (k) k.disabled = false; toast(e.message); return false; }
}
function angDialog(id){
  const a = id ? angFind(id) : {plaetze: '', preis: '', ort: 'Kleine Allmend, Frauenfeld', verkaufText: 'im Sportshop und im Beizli', kontakt: D.verein.email || ''}, ta = (n, l, v, r) => `<label class="w2">${l}<textarea name="${n}" rows="${r}" style="font-size:16px">${esc(v || '')}</textarea></label>`;
  dialog(id ? 'Angebot bearbeiten' : 'Neues Angebot', `<div class="form">${ff('titel', 'Titel', a.titel, 'text', 'w2')}${ff('von', 'Erster Tag', a.von, 'date')}${ff('bis', 'Letzter Tag', a.bis, 'date')}${ff('zeit', 'Tag und Zeit, zum Beispiel «Mittwoch, 14:00 bis 15:30»', a.zeit, 'text', 'w2')}${ff('ort', 'Ort', a.ort)}${ff('fuer', 'Für wen, zum Beispiel «Jahrgang 2014 bis 2019»', a.fuer)}
      ${ff('preis', 'Preis CHF', a.preis, 'number')}${ff('plaetze', 'Plätze', a.plaetze, 'number')}${ff('vergeben', 'Davon schon ohne Startcode vergeben', a.vergeben || 0, 'number')}${ff('anmeldeschluss', 'Anmeldeschluss (freiwillig)', a.anmeldeschluss, 'date')}${ta('beschreibung', 'Beschreibung', a.beschreibung, 5)}
      ${ff('verkaufText', 'Startcode gibt es …', a.verkaufText, 'text', 'w2')}${ff('kontakt', 'Kontakt für Fragen', a.kontakt, 'text', 'w2')}${ff('smLink', 'Link zum Ticket CHF 0 in Sportmember', a.smLink, 'url', 'w2')}</div>
    <p class="hint">Der Link steht nirgends auf der Webseite. Eltern kommen erst mit gültigem Startcode dorthin. So findest du ihn: Event in Sportmember öffnen, beim Ticket mit CHF 0 auf Anmelden klicken und die Adresse kopieren.</p>
    <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" name="aktiv" ${a.aktiv ? 'checked' : ''} style="width:auto"> Auf der Webseite zeigen und Codes verkaufen</label>`, buKnoepfe('Speichern'));
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); angTun('ang_speichern', {d: {...formData(), id: id || ''}}, 'Gespeichert'); };
}
function angVerkaufDialog(id){
  const a = angFind(id), lt = ui.ang.leitung; let st = ''; try { st = localStorage.getItem('fcf_ang_stelle') || ''; } catch(e){}
  dialog('Startcode verkaufen', `<p style="margin-top:0"><b>${esc(a.titel)}</b><br>${esc([angWann(a), a.zeit].filter(Boolean).join(', '))}</p><div class="form">${fs('stelle', 'Verkaufsstelle', st || (lt ? 'geschaeftsstelle' : 'sportshop'), ANG_STELLEN.filter(x => x[0] !== 'online'))}${fs('zahlart', 'Bezahlt mit', num(a.preis) ? '' : 'gratis', [['', 'bitte wählen'], ...ANG_ZAHL.filter(x => x[0] !== 'gratis' || lt || !num(a.preis))])}</div>
    <p style="font-size:20px;margin:14px 0 4px"><b>${angPreis(a.preis)}</b></p><p class="hint">Zuerst kassieren, dann den Code erstellen. Pro Kind braucht es einen Code. Der Platz ist damit reserviert.</p>`, buKnoepfe('Bezahlt, Code erstellen'));
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData(); if (!f.zahlart) { toast('Zahlart wählen'); return; } try { localStorage.setItem('fcf_ang_stelle', f.stelle); } catch(x){}
    const r = await angTun('ang_verkaufen', {aid: id, stelle: f.stelle, zahlart: f.zahlart}); if (r) angCodeDialog(r.id); };
}
async function angCodeDialog(cid){
  const c = ui.ang.codes.find(x => x.id === cid), a = c && angFind(c.angebotId); if (!a) return toast('Code nicht gefunden');
  const qr = await gsQR(angLink(c)).catch(() => '');
  dialog('Startcode', `<div style="text-align:center"><p style="margin:0"><b>${esc(a.titel)}</b></p><div style="font:700 26px ui-monospace,monospace;letter-spacing:1px;margin:12px 0">${esc(c.code)}</div>${qr ? `<div style="width:190px;margin:0 auto;background:#fff">${qr}</div>` : ''}<p class="hint">QR-Code scannen, Name des Kindes eingeben, Formular ausfüllen. Der Code gilt einmal.</p></div>`,
    `<button class="btn" value="kopie" style="margin-right:auto">Kopieren</button><button class="btn" value="cancel">Schliessen</button><button class="btn pri" value="druck">Karte drucken</button>`, v => {
      if (v === 'kopie') buCopy(`Startcode für «${a.titel}»: ${c.code}\nHier einlösen: ${angLink(c)}`, 'Kopiert');
      if (v === 'druck') printHTML(angKarteDruck(a, c, qr)); });
}
const angKarteDruck = (a, c, qr) => `<div style="width:148mm;margin:14mm auto;border:1px solid #bbb;border-top:3mm solid #d0312d;padding:8mm;font-family:Arial,sans-serif;color:#111;display:grid;grid-template-columns:1fr 46mm;gap:8mm;align-items:center">
  <div><div style="font-size:11pt;color:#555">Startcode FC Frauenfeld</div><div style="font-size:16pt;font-weight:700;margin:2mm 0">${esc(a.titel)}</div><div style="font-size:10.5pt;line-height:1.5">${esc(angWann(a))}${a.zeit ? '<br>' + esc(a.zeit) : ''}${a.ort ? '<br>' + esc(a.ort) : ''}</div><div style="font:700 18pt 'Courier New',monospace;margin:5mm 0 2mm;white-space:nowrap">${esc(c.code)}</div><div style="font-size:9.5pt;line-height:1.4">1. QR-Code scannen<br>2. Vorname und Nachname des Kindes eingeben<br>3. Anmeldeformular ganz ausfüllen</div></div>
  <div>${qr}<div style="font-size:8.5pt;text-align:center;color:#555">${num(c.betrag) ? `Bezahlt: CHF ${chf(c.betrag)}` : 'Gratis'}<br>${new Date(c.verkauftAm).toLocaleDateString('de-CH')}, gilt für ein Kind</div></div></div>`;
function angStornoDialog(cid){
  const c = ui.ang.codes.find(x => x.id === cid);
  dialog('Startcode stornieren', `<p style="margin-top:0"><b>${esc(c.code)}</b>${c.kind ? `<br>${esc(c.kind)}` : ''}</p><div class="form">${ff('grund', 'Grund', '', 'text', 'w2')}</div><p class="hint">Der Code gilt danach nicht mehr und der Platz ist wieder frei. Das Geld zahlst du selber zurück.${c.status === 'eingeloest' ? ' Die Anmeldung in Sportmember musst du dort selber entfernen.' : ''}</p>`, buKnoepfe('Stornieren'));
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); const g = formData().grund.trim(); if (!g) { toast('Bitte einen Grund angeben'); return; } angTun('ang_stornieren', {cid, grund: g}, 'Storniert, der Platz ist wieder frei'); };
}
