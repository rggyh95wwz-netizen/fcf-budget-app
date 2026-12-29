"use strict";
/* Defekt melden: Materialtyp wählen, Foto, Ort, an Anlagenbetreiber oder Materialwart. Empfänger stehen in den Einstellungen (Mailversand),
   die Mail-Funktion liest sie serverseitig aus einstellungen.data.einstellungen.defekt (der Browser schickt nur «anlage» oder «material»). */
const DEFEKT_TYPEN_STD = ['Tor oder Tornetz', 'Bälle', 'Leibchen oder Tenü', 'Hütchen, Stangen, Trainingsmaterial', 'Platz, Rasen, Linien', 'Flutlicht', 'Garderobe oder Dusche', 'Ballwand oder Bande', 'Anderes'];
const defektCfg = () => { const d = D.einstellungen.defekt || {};
  return {typen: d.typen?.length ? d.typen : DEFEKT_TYPEN_STD, anlage: {name: d.anlage?.name || 'Betreiber der Anlage', an: d.anlage?.an || []}, material: {name: d.material?.name || 'Materialwart FC Frauenfeld', an: d.material?.an || []}}; };
const mailOk = m => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(m || '').trim());
V.defekt = () => {
  const c = defektCfg(), d = ui.dk ||= {}, s = S();
  if (src?.kind !== 'sb') return pageTop('Defekt melden', false) + '<div class="card empty">Defekte melden geht nur mit Anmeldung (Mailversand).</div>';
  if (d.fertig) return pageTop('Defekt melden', false) + `<div class="card" style="text-align:center;font-size:16px"><div style="font-size:44px">✅</div>${d.mailFehler ? `<h2 style="margin:6px 0">Meldung gespeichert, Mail nicht verschickt</h2><div class="notice warn" style="text-align:left">${esc(d.mailFehler)} Die Meldung steht in der Liste «Defekte», die Verantwortlichen sehen sie dort. Sag ${esc(d.fertig)} bei Dringendem bitte direkt Bescheid.</div>` : `<h2 style="margin:6px 0">Danke, die Meldung ist unterwegs</h2><p>An ${esc(d.fertig)}. Du bekommst eine Kopie per Mail.</p>`}<button class="btn pri gross" data-act="dkNeu">Weiteren Defekt melden</button>${dfDarf() ? ' <button class="btn gross" data-act="nav" data-v="defekte">📋 Zur Liste</button>' : ''}</div>${dfMeine()}`;
  const teams = (spLeitung() ? D.teams.filter(t => t.aktiv !== false) : spMeineTeams(s)).filter(Boolean);
  if (d.team === undefined) d.team = spLeitung() ? '' : teams[0]?.id || '';
  const schritt = (n, t, inhalt) => `<div class="card dk"><h2><span class="dknr">${n}</span>${t}</h2>${inhalt}</div>`;
  const ziel = k => { const g = c[k], leer = !g.an.filter(x => mailOk(x.email)).length;
    return `<button class="dkziel ${d.ziel === k ? 'on' : ''}" data-act="dkZiel" data-id="${k}" ${leer ? 'disabled' : ''}><b>${k === 'anlage' ? '🏟' : '⚽'} ${esc(g.name)}</b><span>${leer ? 'noch niemand eingetragen (Admin: Einstellungen › Mailversand › Empfänger für Meldungen)' : esc(g.an.filter(x => mailOk(x.email)).map(x => x.name || x.email.split('@')[0]).join(', '))}</span></button>`; };
  const ok = d.typ != null && d.ziel;
  return pageTop('Defekt melden', false) + `<p class="hint" style="margin:-4px 0 12px">Etwas ist kaputt? In einer Minute gemeldet: auswählen, Foto machen, senden. Die Meldung geht per Mail an die zuständigen Personen.</p>
    ${schritt(1, 'Was ist defekt?', `<div class="dktypen">${c.typen.map((t, i) => `<button class="dktyp ${d.typ === i ? 'on' : ''}" data-act="dkTyp" data-id="${i}">${esc(t)}</button>`).join('')}</div>`)}
    ${schritt(2, 'Foto', d.bild ? `<div class="dkbild"><img src="${d.bild}" alt="Foto"><button class="btn sm" data-act="dkBildWeg">✕ Foto entfernen</button></div>` : `<label class="btn pri gross dkfoto">📷 Foto machen oder wählen<input type="file" accept="image/*" capture="environment" id="dkFoto" style="display:none"></label><p class="hint" style="margin:6px 0 0">Ein Foto hilft, den Schaden schnell zu finden.</p>`)}
    ${schritt(3, 'Wo genau?', `<div class="form"><label>Team<select id="dkTeam" onchange="ui.dk.team=this.value">${spLeitung() ? '<option value="">(kein Team)</option>' : ''}${teams.map(t => `<option value="${t.id}" ${d.team === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
      <label>Ort<input id="dkOrt" value="${esc(d.ort || '')}" placeholder="z. B. Platz 2, Garderobe 3, Kunstrasen" oninput="ui.dk.ort=this.value" style="font-size:16px"></label>
      <label class="full">Kurz beschreiben (freiwillig)<textarea id="dkText" rows="3" maxlength="3000" placeholder="z. B. Netz beim linken Tor gerissen" oninput="ui.dk.text=this.value" style="font-size:16px">${esc(d.text || '')}</textarea></label></div>`)}
    ${schritt(4, 'An wen geht die Meldung?', `<div class="dkziele">${ziel('anlage')}${ziel('material')}</div><p class="hint" style="margin:8px 0 0">Anlage, Platz, Garderobe, Licht: meistens der Betreiber. Bälle, Tore, Leibchen, Trainingsmaterial des Vereins: Materialwart.</p>`)}
    <div class="toolbar" style="margin:4px 0 20px"><button class="btn pri gross" data-act="dkSenden" ${ok ? '' : 'disabled'}>📨 Meldung senden</button>${ok ? '' : '<span class="hint">Zuerst auswählen, was defekt ist und an wen.</span>'}</div>${dfMeine()}`;
};
async function dkSenden(b){
  const c = defektCfg(), d = ui.dk || {}; if (d.typ == null || !d.ziel) return;
  if (src?.vorschau) return toast('In der Vorschau wird keine Mail verschickt');
  b.disabled = true; b.textContent = 'Sende …';
  const j = await mailSenden('defekt', {ziel: d.ziel, material: c.typen[d.typ] || 'Material', teamId: d.team || '', ort: String(d.ort || '').trim(), text: String(d.text || '').trim(), bild: d.bild || '', absender: pname(idx.p[src.personId]) || src.user});
  if (j.ok || j.gespeichert) { ui.dk = {fertig: c[d.ziel].name, mailFehler: j.ok ? '' : j.error}; if (ui.df) ui.df.l = null; ui.mw = null; render(); window.scrollTo(0, 0); }
  else { toast(j.status === 503 ? 'Mailversand ist noch nicht eingerichtet' : 'Nicht gesendet: ' + j.error); b.disabled = false; b.textContent = '📨 Meldung senden'; }
}
/* Liste «Defekte»: alle Meldungen mit Status. Tabelle defekte (die Mail-Funktion trägt ein), direkt über REST gelesen und geändert.
   Bei «erledigt» oder «verworfen» fragt die App, ob die meldende Person eine Mail bekommt (Mailart defekt_erledigt). */
const DF_STATUS = {offen: ['Offen', 'red'], in_arbeit: ['In Arbeit', 'eins'], erledigt: ['Erledigt', 'pau'], verworfen: ['Verworfen', '']};
const DF_ZU = ['erledigt', 'verworfen'];
const dfDarf = () => src?.kind === 'sb' && !src?.vorschau && !istVorstand() && (spLeitung() || matChef());
async function dfLaden(){
  const df = ui.df ||= {}; if (df.laden) return; df.laden = true;
  try { df.l = await sb('defekte?select=*&order=erstellt.desc&limit=500'); df.err = ''; } catch(e){ df.l = []; df.err = e.status === 404 || /schema cache|does not exist/i.test(e.message) ? 'fehlt' : e.message; }
  df.laden = false; if (['defekte', 'defekt'].includes(ui.view)) render();
}
const dfDatum = x => x ? new Date(x).toLocaleDateString('de-CH') : '';
const dfZiel = k => (defektCfg()[k] || {}).name || k;
V.defekte = () => {
  const df = ui.df ||= {}; if (src?.kind !== 'sb') return pageTop('Defekte', false) + '<div class="card empty">Nur mit Anmeldung.</div>';
  if (!df.l) { setTimeout(dfLaden, 0); return pageTop('Defekte', false) + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (df.err === 'fehlt') return pageTop('Defekte', false) + '<div class="notice warn">Die Liste ist noch nicht eingerichtet: Der Admin muss einmal das SQL «defekte.sql» im Supabase SQL Editor ausführen. Meldungen per Mail funktionieren schon.</div>';
  const f = ui.dfFilter ||= 'offen', z = ui.dfZiel || '', darf = dfDarf();
  const n = k => df.l.filter(d => k === 'offen' ? !DF_ZU.includes(d.status) : k === 'zu' ? DF_ZU.includes(d.status) : true).length;
  const l = df.l.filter(d => (f === 'alle' || (f === 'offen' ? !DF_ZU.includes(d.status) : DF_ZU.includes(d.status))) && (!z || d.ziel === z));
  const karte = d => { const st = DF_STATUS[d.status] || [d.status, ''];
    return `<div class="card dfz"><div class="dfkopf"><b>${esc(d.material)}</b><span class="tag ${st[1]}">${esc(st[0])}</span><span class="sp"></span><span class="hint">${esc(dfDatum(d.erstellt))}</span></div>
      <div>${esc([d.ort, d.teamId ? tname(d.teamId) : ''].filter(Boolean).join(' · ') || 'Ort nicht angegeben')}</div>
      ${d.text ? `<div class="dftext">${esc(d.text)}</div>` : ''}
      <div class="hint">Gemeldet von ${esc(d.vonName || d.von)} · an ${esc(dfZiel(d.ziel))}${d.geaendertAm ? ` · geändert ${esc(dfDatum(d.geaendertAm))}` : ''}${d.infoGesendet ? ` · ✉ informiert ${esc(dfDatum(d.infoGesendet))}` : ''}</div>
      <div class="toolbar" style="margin-top:8px;flex-wrap:wrap">${d.foto ? `<button class="btn sm" data-act="dfFoto" data-id="${esc(d.id)}">📷 Foto</button>` : '<span class="hint">kein Foto</span>'}
        <select data-dfstatus="${esc(d.id)}" ${darf ? '' : 'disabled'}>${Object.entries(DF_STATUS).map(([k, [t]]) => `<option value="${k}" ${d.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <input data-dfnotiz="${esc(d.id)}" value="${esc(d.notiz || '')}" placeholder="Notiz (intern)" ${darf ? '' : 'disabled'} style="flex:1;min-width:160px">
        ${darf && DF_ZU.includes(d.status) && !d.infoGesendet ? `<button class="btn sm" data-act="dfInfo" data-id="${esc(d.id)}">✉ Melder informieren</button>` : ''}</div></div>`; };
  return pageTop('Defekte', false) + `<div class="toolbar" style="margin-bottom:12px;flex-wrap:wrap"><div class="seg etabs">${[['offen', `Offen (${n('offen')})`], ['zu', `Abgeschlossen (${n('zu')})`], ['alle', `Alle (${n('alle')})`]].map(([k, t]) => `<button class="${f === k ? 'on' : ''}" data-act="dfFilter" data-id="${k}">${t}</button>`).join('')}</div>
      <select data-dfziel><option value="">alle Empfänger</option>${['anlage', 'material'].map(k => `<option value="${k}" ${z === k ? 'selected' : ''}>${esc(dfZiel(k))}</option>`).join('')}</select>
      <span class="sp"></span><button class="btn" data-act="dfNeu">↻ Neu laden</button>${istVorstand() ? '' : '<button class="btn pri" data-act="nav" data-v="defekt">🛠 Defekt melden</button>'}</div>
    ${l.map(karte).join('') || `<div class="card empty">${f === 'offen' ? 'Keine offenen Defekte. 👍' : 'Keine Meldungen.'}</div>`}`;
};
async function dfAendern(id, werte){
  const d = ui.df?.l?.find(x => x.id === id); if (!d) return null;
  try { const r = await sb(`defekte?id=eq.${encodeURIComponent(id)}`, {method: 'PATCH', headers: {Prefer: 'return=representation'}, body: JSON.stringify({...werte, geaendertAm: new Date().toISOString(), geaendertVon: src.user})});
    if (!r?.length) throw new Error('Keine Berechtigung'); Object.assign(d, r[0]); return d; }
  catch(e){ toast('Nicht gespeichert: ' + e.message); render(); return null; }
}
async function dfStatus(id, st){
  const alt = ui.df.l.find(x => x.id === id)?.status, d = await dfAendern(id, {status: st}); if (!d) return;
  render(); toast('Status: ' + DF_STATUS[st][0]);
  if (DF_ZU.includes(st) && !DF_ZU.includes(alt) && !d.infoGesendet) dfInfoFrage(d);
}
function dfInfoFrage(d){
  const erl = d.status === 'erledigt';
  dialog(erl ? 'Defekt erledigt' : 'Meldung abgeschlossen', `<p style="margin-top:0">Soll <b>${esc(d.vonName || d.von)}</b> eine E-Mail bekommen, dass «${esc(d.material)}»${d.ort ? ` (${esc(d.ort)})` : ''} ${erl ? 'erledigt ist' : 'abgeschlossen wurde'}?</p>
    <label style="display:block">Nachricht (freiwillig)<textarea id="dfMsg" rows="3" maxlength="3000" style="width:100%;font-size:16px" placeholder="${erl ? 'z. B. Netz ist ersetzt, danke!' : 'z. B. Das Tor war schon repariert.'}"></textarea></label>`,
    '<button class="btn" value="cancel">Nein, keine Mail</button><button class="btn pri" value="ok">✉ E-Mail senden</button>', () => {});
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const b = e.currentTarget; b.disabled = true; b.textContent = 'Sende …';
    const j = await mailSenden('defekt_erledigt', {id: d.id, text: $('#dfMsg').value.trim(), absender: pname(idx.p[src.personId]) || src.user});
    if (j.ok) { d.infoGesendet = new Date().toISOString(); $('#dlg').close('cancel'); render(); toast('E-Mail gesendet'); }
    else { toast('Nicht gesendet: ' + j.error); b.disabled = false; b.textContent = '✉ E-Mail senden'; } };
}
async function dfFoto(id){
  const d = ui.df?.l?.find(x => x.id === id); if (!d?.foto) return;
  const u = await matFotoUrl(d.foto); if (!u) return toast('Foto nicht verfügbar');
  dialog(`📷 ${esc(d.material)}`, `<img src="${esc(u)}" alt="Foto" style="display:block;max-width:100%;max-height:70vh;margin:0 auto;border-radius:8px">`, '<button class="btn pri" value="cancel">Schliessen</button>');
}
/* Unter dem Formular: eigene Meldungen mit Status */
function dfMeine(){
  const df = ui.df ||= {}; if (src?.kind !== 'sb') return '';
  if (!df.l && !df.laden) setTimeout(dfLaden, 0);
  if (!df.l?.length || df.err) return '';
  const ich = String(src.user || '').toLowerCase(), l = df.l.filter(d => String(d.von).toLowerCase() === ich).slice(0, 15);
  if (!l.length) return '';
  return `<div class="card"><h2>Meine Meldungen <small>mit Status</small></h2><div class="kartenliste">${l.map(d => { const st = DF_STATUS[d.status] || [d.status, ''];
    return `<div class="kl-zeile"><div class="kl-haupt"><b>${esc(d.material)}</b><div class="hint">${esc(dfDatum(d.erstellt))}${d.ort ? ' · ' + esc(d.ort) : ''} · an ${esc(dfZiel(d.ziel))}</div></div><span class="tag ${st[1]}">${esc(st[0])}</span></div>`; }).join('')}</div></div>`;
}
/* Training abmelden: Team, Tag, Zeit, Grund. Mail an die Gruppe «Anlage» aus den Einstellungen (dieselbe Liste wie bei Defekt melden). */
const AB_GRUENDE = ['Spiel oder Turnier', 'Ferien oder Feiertag', 'Zu wenige Spielerinnen oder Spieler', 'Wetter', 'Teamanlass', 'Anderes'];
const abHeute = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
V.abmelden = () => {
  const c = defektCfg(), d = ui.ab ||= {}, s = S();
  if (src?.kind !== 'sb') return pageTop('Training abmelden', false) + '<div class="card empty">Geht nur mit Anmeldung (Mailversand).</div>';
  if (d.fertig) return pageTop('Training abmelden', false) + `<div class="card" style="text-align:center;font-size:16px"><div style="font-size:44px">✅</div><h2 style="margin:6px 0">Abgemeldet</h2><p>${esc(d.fertig)}</p><button class="btn pri gross" data-act="abNeu">Weiteres Training abmelden</button></div>`;
  const teams = (spLeitung() ? D.teams.filter(t => t.aktiv !== false) : spMeineTeams(s)).filter(Boolean);
  if (!d.team) d.team = teams[0]?.id || ''; if (!d.datum) d.datum = abHeute();
  const an = c.anlage.an.filter(x => mailOk(x.email)), ok = d.team && d.datum && an.length;
  const tag = d.datum ? new Date(d.datum + 'T12:00:00').toLocaleDateString('de-CH', {weekday: 'long'}) : '';
  return pageTop('Training abmelden', false) + `<p class="hint" style="margin:-4px 0 12px">Fällt ein Training aus, melde es hier ab. ${an.length ? `Die Mail geht an ${esc(c.anlage.name)} (${esc(an.map(x => x.name || x.email.split('@')[0]).join(', '))}), damit Platz und Licht frei werden.` : ''}</p>
    ${an.length ? '' : `<div class="notice warn">Noch niemand eingetragen für «${esc(c.anlage.name)}». Der Admin trägt die Personen unter Einstellungen › Mailversand › «Empfänger für Meldungen» ein.</div>`}
    <div class="card dk"><div class="form">
      <label>Team<select onchange="ui.ab.team=this.value">${teams.map(t => `<option value="${t.id}" ${d.team === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
      <label>Datum ${tag ? `<span class="hint">(${esc(tag)})</span>` : ''}<input type="date" value="${esc(d.datum)}" min="${abHeute()}" data-abdatum style="font-size:16px"></label>
      <label>Zeit (freiwillig)<input value="${esc(d.zeit || '')}" placeholder="z. B. 18:00 bis 19:30" oninput="ui.ab.zeit=this.value" style="font-size:16px"></label>
      <label>Platz (freiwillig)<input value="${esc(d.platz || '')}" placeholder="z. B. Kunstrasen, Platz 2" oninput="ui.ab.platz=this.value" style="font-size:16px"></label>
      <label class="full">Grund<div class="dktypen" style="margin-top:4px">${AB_GRUENDE.map((g, i) => `<button type="button" class="dktyp ${d.grund === i ? 'on' : ''}" data-act="abGrund" data-id="${i}">${esc(g)}</button>`).join('')}</div></label>
      <label class="full">Bemerkung (freiwillig)<textarea rows="2" maxlength="1000" oninput="ui.ab.text=this.value" style="font-size:16px" placeholder="z. B. Training findet in der Halle statt">${esc(d.text || '')}</textarea></label></div></div>
    <div class="toolbar" style="margin:4px 0 30px"><button class="btn pri gross" data-act="abSenden" ${ok ? '' : 'disabled'}>📨 Training abmelden</button></div>`;
};
async function abSenden(b){
  const c = defektCfg(), d = ui.ab || {}; if (!d.team || !d.datum) return;
  if (src?.vorschau) return toast('In der Vorschau wird keine Mail verschickt');
  b.disabled = true; b.textContent = 'Sende …';
  const j = await mailSenden('training_abmeldung', {teamId: d.team, datum: d.datum, zeit: String(d.zeit || '').trim(), platz: String(d.platz || '').trim(), grund: d.grund != null ? AB_GRUENDE[d.grund] : '', text: String(d.text || '').trim(), absender: pname(idx.p[src.personId]) || src.user});
  if (j.ok) { ui.ab = {fertig: `${tname(d.team)} am ${new Date(d.datum + 'T12:00:00').toLocaleDateString('de-CH', {weekday: 'long', day: 'numeric', month: 'long'})}. Die Mail ging an ${c.anlage.name}, du bekommst eine Kopie.`}; render(); window.scrollTo(0, 0); }
  else { toast(j.status === 503 ? 'Mailversand ist noch nicht eingerichtet' : 'Nicht gesendet: ' + j.error); b.disabled = false; b.textContent = '📨 Training abmelden'; }
}
/* Einstellungen › Mailversand: Materialtypen und Empfänger pro Gruppe */
function defektEinstKarte(){
  const c = defektCfg(), d = D.einstellungen.defekt || {};
  const gruppe = k => `<div style="margin-top:12px"><label>Bezeichnung in der App<input data-dkname="${k}" value="${esc(d[k]?.name || '')}" placeholder="${esc(c[k].name)}"></label>
    <div class="tw" style="margin-top:6px"><table><thead><tr><th class="ns">Name</th><th class="ns">E-Mail</th><th class="ns"></th></tr></thead><tbody>${(d[k]?.an || []).map((x, i) => `<tr><td><input data-dkp="${k}|${i}|name" value="${esc(x.name || '')}" placeholder="Name"></td><td><input type="email" data-dkp="${k}|${i}|email" value="${esc(x.email || '')}" placeholder="name@beispiel.ch" ${x.email && !mailOk(x.email) ? 'style="border-color:var(--accent)"' : ''}></td><td><button class="btn sm" data-act="dkPWeg" data-id="${k}|${i}" title="Entfernen">✕</button></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Noch niemand eingetragen.</td></tr>'}</tbody></table></div>
    <button class="btn sm" data-act="dkPNeu" data-id="${k}" style="margin-top:6px">＋ Person</button></div>`;
  return `<div class="card" data-etab="mail"><h2>📮 Empfänger für Meldungen <small>Defekt melden und Training abmelden</small></h2>
    <p class="hint">Zwei Gruppen, beliebig viele Personen pro Gruppe. <b>Anlage</b> bekommt die Training-Abmeldungen und die Defekte, bei denen der Trainer «Anlage» wählt. <b>Materialwart</b> bekommt die Defekte am Vereinsmaterial. Die meldende Person bekommt jeweils eine Kopie, Antworten gehen direkt an sie. Trainer sehen nur die Namen, nicht die Adressen.</p>
    <h3 style="margin:10px 0 0">🏟 ${esc(c.anlage.name)}</h3>${gruppe('anlage')}<h3 style="margin:16px 0 0">⚽ ${esc(c.material.name)}</h3>${gruppe('material')}
    <label class="full" style="display:block;margin-top:14px">Materialtypen bei «Defekt melden» (eine Zeile pro Typ)<textarea data-dktypen rows="6">${esc((d.typen?.length ? d.typen : DEFEKT_TYPEN_STD).join('\n'))}</textarea></label></div>`;
}
