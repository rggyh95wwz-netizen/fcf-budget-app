"use strict";
/* ---------- Club Corner Import: Personen abgleichen (Stammdaten), Zuteilung bleibt manuell ---------- */
const CC_FELDER = [['anrede', 'Anrede'], ['adresse', 'Adresse'], ['plz', 'PLZ'], ['ort', 'Ort'], ['email', 'E-Mail'], ['telefon', 'Telefon'], ['geburtsdatum', 'Geburtsdatum'], ['ahvNr', 'AHV-Nr.'], ['iban', 'IBAN'], ['jsDiplom', 'Diplom'], ['jsBis', 'J+S gültig bis']];
const ccNorm = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const ccClean = s => String(s ?? '').replace(/^"+|"+$/g, '').trim();
function ccParse(text){
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ';') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const h = rows.shift() || [];
  return {h, rows: rows.filter(r => r.some(x => x.trim()))};
}
async function ccRead(file){
  const buf = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', {fatal: true}).decode(buf).replace(/^﻿/, ''); } catch(e){ return new TextDecoder('windows-1252').decode(buf); }
}
const ccTel = s => { s = ccClean(s); if (!s) return ''; const m = s.match(/^\+41\s*\((\d+)\)\s*(\d{3})(\d{2})(\d{2})$/); return m ? `0${m[1]} ${m[2]} ${m[3]} ${m[4]}` : s.replace(/[()]/g, ''); };
async function ccLaden(files){
  const P = new Map(), arten = [], typen = {}; let mvListe = null;
  const get = (o, k) => ccClean(o[k]);
  const person = o => {
    const key = ccNorm(get(o, 'Name')) + '|' + ccNorm(get(o, 'Vorname')) + '|' + get(o, 'Geburtsdatum');
    if (!P.has(key)) P.set(key, {nachname: get(o, 'Name'), zweitname: get(o, 'Zweitname'), vorname: get(o, 'Vorname'), anrede: get(o, 'Anrede'), adresse: get(o, 'Strasse'), plz: get(o, 'PLZ'), ort: get(o, 'Ort'),
      email: get(o, 'E-Mail Privat') || get(o, 'E-Mail Geschäftlich'), mails: [get(o, 'E-Mail Privat'), get(o, 'E-Mail Geschäftlich')].filter(Boolean).map(m => m.toLowerCase()),
      telefon: ccTel(get(o, 'Tel. Mobil') || get(o, 'Tel. Privat')), geburtsdatum: get(o, 'Geburtsdatum'), ccId: '', ahvNr: '', iban: '', jsDiplom: '', jsBis: '', rollen: new Set(), mv: [], staff: false});
    return P.get(key);
  };
  for (const file of files) {
    const {h, rows} = ccParse(await ccRead(file));
    const objs = rows.map(r => { const o = {}; h.forEach((k, i) => { if (!(k in o) || !ccClean(o[k])) o[k] = r[i]; }); return {o, r}; });
    if (h.includes('PersonID')) {
      arten.push(`Mitgliederverzeichnis (${rows.length})`); typen.mv = rows.length; mvListe = smCcAusMv(h, rows); ui.ccKontakte = new Map(mvListe.map(c => [String(c.ccId), c]));
      const ix = n => h.indexOf(n), ixs = n => h.map((x, i) => x === n ? i : -1).filter(i => i >= 0);
      const [tTeam] = ixs('Teamzugehörigkeit').slice(1), [fFkt] = ixs('Funktion'), [srQ, miniQ] = ixs('Qualifikation');
      objs.forEach(({o, r}) => {
        const st = x => ccClean(r[ix(x)]) === 'x';
        const staff = st('Trainer aktiv') || st('Funktionär aktiv') || st('Schiedsrichter aktiv') || st('SR-Mini aktiv');
        if (!staff) return;
        const p = person(o); p.staff = true; p.ccId = ccClean(o.PersonID);
        if (st('Trainer aktiv')) p.mv.push(['T', 'Trainer ' + ccClean(r[tTeam]).replace('FC Frauenfeld ', '')]);
        if (st('Funktionär aktiv')) p.rollen.add(ccClean(r[fFkt]).replace(' - (clubcorner.ch)', ''));
        if (st('Schiedsrichter aktiv')) p.mv.push(['S', ccClean(r[srQ])]);
        if (st('SR-Mini aktiv')) p.rollen.add('Mini-Schiri');
      });
    } else if (h.includes('Trainerfunktion')) {
      arten.push(`Trainer (${rows.length})`); typen.tr = rows.length;
      objs.forEach(({o}) => { const p = person(o); p.staff = true; p.hatT = true; p.ahvNr ||= get(o, 'AHV-Nummer'); p.iban ||= get(o, 'Bankkonto (IBAN)').replace(/\s/g, ''); p.jsDiplom ||= get(o, 'Diplom'); const jd = jsDatum(get(o, 'J+S Diplom Datum')); if (jd && /J\+S/.test(get(o, 'Diplom'))) { const bis = `31.12.${jd.getFullYear() + 2}`; if (!p.jsBis || jsDatum(bis) > jsDatum(p.jsBis)) p.jsBis = bis; } p.rollen.add(`${get(o, 'Trainerfunktion')} ${get(o, 'Liga')} (${get(o, 'Teamname').replace('FC Frauenfeld', '').trim() || '–'})`); });
    } else if (h.includes('Funktionsbezeichnung')) {
      arten.push(`Funktionäre (${rows.length})`); typen.fk = rows.length;
      objs.forEach(({o}) => { const p = person(o); p.staff = true; p.iban ||= get(o, 'Bankkonto (IBAN)').replace(/\s/g, ''); p.rollen.add(get(o, 'Funktionsbezeichnung').replace(' - (clubcorner.ch)', '')); });
    } else if (h.includes('(Einsatz-) Qualifikation')) {
      arten.push(`Schiedsrichter (${rows.length})`); typen.sr = rows.length;
      objs.forEach(({o}) => { const p = person(o); p.staff = true; p.hatS = true; p.rollen.add(`${get(o, '(Einsatz-) Qualifikation')} ab ${get(o, 'Gültig von')}`); });
    } else arten.push(`${file.name}: unbekanntes Format`);
  }
  P.forEach(p => p.mv.forEach(([t, r]) => { if (!(t === 'T' ? p.hatT : p.hatS)) p.rollen.add(r); }));
  const cc = [...P.values()].filter(p => p.staff).map(p => ({...p, ahvNr: /^756\./.test(p.ahvNr) ? p.ahvNr : '', rollen: [...p.rollen].filter(Boolean).join('; ')}));
  // Abgleich mit App-Personen
  const app = D.personen;
  const namen = p => { const vs = [p.vorname, p.vorname.split(/\s+/)[0]], ns = [p.nachname, p.zweitname, `${p.nachname} ${p.zweitname}`, `${p.zweitname} ${p.nachname}`].filter(x => x && x.trim());
    return new Set(vs.flatMap(v => ns.map(n => ccNorm(v) + '|' + ccNorm(n)))); };
  const used = new Set();
  const res = cc.map(c => {
    let hit = c.ccId ? app.filter(p => p.ccId === c.ccId) : [];
    if (!hit.length) { const ns = namen(c); hit = app.filter(p => ns.has(ccNorm(p.vorname) + '|' + ccNorm(p.nachname))); }
    if (!hit.length && c.mails.length) hit = app.filter(p => p.email && c.mails.includes(p.email.toLowerCase()));
    if (!hit.length && c.geburtsdatum) hit = app.filter(p => p.geburtsdatum === c.geburtsdatum && ccNorm(p.nachname) === ccNorm(c.nachname));
    const kand = hit.length ? [] : app.filter(p => ccNorm(p.nachname) && (ccNorm(c.nachname).includes(ccNorm(p.nachname)) || ccNorm(p.nachname).includes(ccNorm(c.nachname))) && ccNorm(p.vorname)[0] === ccNorm(c.vorname)[0]);
    const p = hit.length === 1 ? hit[0] : null; if (p) used.add(p.id);
    return {c, p, kand: hit.length > 1 ? hit : kand};
  });
  ui.cc = {arten, typen, mvListe, res, ohne: app.filter(p => !used.has(p.id) && !p.ccId).map(p => p.id)};
  render();
}
const ccMask = (k, v) => !v ? '–' : ['iban', 'ahvNr'].includes(k) ? '…' + String(v).slice(-4) : v;
const ccGleich = (k, a, b) => k === 'telefon' ? String(a).replace(/\D/g, '').slice(-9) === String(b).replace(/\D/g, '').slice(-9)
  : ['adresse', 'ort'].includes(k) ? ccNorm(a).replace('strasse', 'str') === ccNorm(b).replace('strasse', 'str') : ['email', 'iban'].includes(k) ? String(a).toLowerCase().replace(/\s/g, '') === String(b).toLowerCase().replace(/\s/g, '') : String(a) === String(b);
const ccDiffs = (p, c) => CC_FELDER.filter(([k]) => c[k] && !ccGleich(k, p[k] || '', c[k])).map(([k, l]) => ({k, l, alt: p[k] || '', neu: c[k], leer: !p[k]}));
function ccCard(){
  const x = ui.cc;
  const lstd = ccImportStd();
  const head = `<h2>Club Corner Import <small>Personen abgleichen, Teams und Funktionen weiterhin hier zuteilen</small></h2>
    <div class="notice ${lstd === null || lstd > CC_IMPORT_MAX_STD ? 'warn' : 'ok'}" style="margin-bottom:10px">${lstd === null ? `<b>Noch nicht vollständig:</b> ${esc(ccFehlend().join(', '))} ${ccFehlend().length > 1 ? 'fehlen' : 'fehlt'}.` : `<b>Ältester Pflicht-Export:</b> ${esc(ccAeltester())}, vor ${ccStdText(lstd)}.`} Nötig sind 3 Exporte: Mitgliederverzeichnis, Trainer und Funktionäre, am besten jede Woche alle zusammen. Ist einer älter als 7 Tage oder fehlt, wird der Balken oben rot und die Admins bekommen eine Erinnerung per Mail.</div>${ccStatusHTML()}${ccVerlaufHTML()}
    <p class="hint">Exporte aus Club Corner wählen (Mitgliederverzeichnis, Trainer, Funktionäre; mehrere gleichzeitig möglich, Schiedsrichter ist nicht nötig). Die Dateien werden nur im Browser gelesen. Leere Felder werden ergänzt, abweichende Werte nur, wenn du sie anhakst (ein neueres J+S-Datum ist vorausgewählt). J+S gültig bis = Ende des zweiten Jahres nach der letzten Aus- oder Weiterbildung. Es wird nie etwas gelöscht.</p>
    <div class="toolbar"><input type="file" id="ccFiles" accept=".csv,text/csv" multiple>${x ? '<button class="btn" data-act="ccReset">Zurücksetzen</button>' : ''}</div>`;
  if (src?.kind === 'sb' && src.mfaSperre) return head.replace(/<div class="toolbar"><input type="file" id="ccFiles"[^]*?<\/div>$/, '') + mfaSchloss('Der Import schreibt Adressen, IBAN und AHV-Nummern, darum ist er gesperrt.');
  if (!x) return head;
  const gef = x.res.map((r, i) => ({...r, i})).filter(r => r.p), neu = x.res.map((r, i) => ({...r, i})).filter(r => !r.p);
  const mitDiff = gef.filter(r => ccDiffs(r.p, r.c).length);
  const opts = r => `${r.kand.length ? '<option value="" selected>bitte wählen (ähnliche Person vorhanden)</option>' : ''}<option value="neu" ${r.kand.length ? '' : 'selected'}>neu anlegen</option><option value="">nicht übernehmen</option>${[...r.kand, ...D.personen.filter(p => !r.kand.includes(p))].sort((a, b) => (r.kand.includes(b) - r.kand.includes(a)) || pname(a).localeCompare(pname(b), 'de')).map(p => `<option value="${p.id}">= ${esc(pname(p))}${r.kand.includes(p) ? ' (ähnlich)' : ''}</option>`).join('')}`;
  return head + `<p>Gelesen: ${x.arten.map(esc).join(', ')} · <b>${x.res.length}</b> Personen mit Rolle · <b>${gef.length}</b> gefunden (${mitDiff.length} mit Änderungen) · <b>${neu.length}</b> nicht gefunden</p>
    <h3>Gefunden, mit Änderungen (${mitDiff.length})</h3>
    <div class="tw" style="max-height:420px"><table><thead><tr><th class="ns">Person</th><th class="ns">Änderungen (angehakt = übernehmen)</th></tr></thead><tbody>
    ${mitDiff.map(r => `<tr><td><b>${esc(pname(r.p))}</b>${ccNorm(r.p.nachname + r.p.vorname) !== ccNorm(r.c.nachname + r.c.vorname) ? `<br><span class="muted">CC: ${esc(r.c.nachname)} ${esc(r.c.vorname)}</span>` : ''}</td><td>${ccDiffs(r.p, r.c).map(d => `<label class="hint" style="display:block"><input type="checkbox" data-ccf="${r.i}|${d.k}" ${d.leer || (d.k === 'jsBis' && jsDatum(d.neu) > jsDatum(d.alt)) ? 'checked' : ''}> ${d.l}: ${d.leer ? '<span class="tag">leer</span>' : `<s>${esc(ccMask(d.k, d.alt))}</s>`} → <b>${esc(ccMask(d.k, d.neu))}</b></label>`).join('')}</td></tr>`).join('') || '<tr><td colspan="2" class="empty">Keine Änderungen</td></tr>'}
    </tbody></table></div>
    <h3 style="margin-top:14px">Nicht gefunden (${neu.length})</h3>
    <div class="tw" style="max-height:420px"><table><thead><tr><th class="ns">Club Corner</th><th class="ns">Rollen in CC</th><th class="ns">Aktion</th></tr></thead><tbody>
    ${neu.map(r => `<tr><td><b>${esc(r.c.nachname)}</b> ${esc(r.c.vorname)}<br><span class="muted">${esc(r.c.ort)} · ${esc(r.c.geburtsdatum)}</span></td><td class="muted" style="max-width:460px;white-space:normal">${esc(r.c.rollen)}</td><td><select data-ccn="${r.i}">${opts(r)}</select></td></tr>`).join('') || '<tr><td colspan="3" class="empty">Alle gefunden</td></tr>'}
    </tbody></table></div>
    ${x.ohne.length ? `<p class="hint" style="margin-top:10px">In der App, aber nicht in Club Corner gefunden (${x.ohne.length}): ${x.ohne.map(id => esc(pname(idx.p[id]))).join(', ')}</p>` : ''}
    <div class="toolbar" style="margin-top:12px"><span class="sp"></span><button class="btn pri" data-act="ccApply">Übernehmen</button></div>`;
}
function ccApply(){
  const x = ui.cc; if (!x) return;
  if (src?.kind === 'sb' && src.mfaSperre) return toast('Zuerst mit 🔒 Freischalten entsperren (Adressen, IBAN und AHV-Nummern)');
  const card = $('#ccCard'); let neuN = 0, upd = 0;
  const setze = (p, c, felder) => { felder.forEach(k => { p[k] = c[k]; }); if (c.ccId) p.ccId = c.ccId; p.ccRollen = c.rollen; };
  x.res.forEach((r, i) => {
    if (r.p) { const fs = [...card.querySelectorAll(`[data-ccf^="${i}|"]`)].filter(e => e.checked).map(e => e.dataset.ccf.split('|')[1]); setze(r.p, r.c, fs); if (fs.length) upd++; return; }
    const v = card.querySelector(`[data-ccn="${i}"]`)?.value;
    if (v === 'neu') { const c = r.c; D.personen.push({id: uid('p'), anrede: c.anrede, vorname: c.vorname, nachname: c.nachname, adresse: c.adresse, plz: c.plz, ort: c.ort, email: c.email, telefon: c.telefon, geburtsdatum: c.geburtsdatum, ahvNr: c.ahvNr, iban: c.iban, jsDiplom: c.jsDiplom, jsBis: c.jsBis, ccId: c.ccId, ccRollen: c.rollen, ahvPflicht: 'auto', eintritt: '', notiz: '', aktiv: true}); neuN++; }
    else if (v) { const p = idx.p[v]; setze(p, r.c, ccDiffs(p, r.c).filter(d => d.leer).map(d => d.k)); upd++; }
  });
  D.einstellungen.ccImport = {zeit: new Date().toISOString(), von: pname(idx.p[src?.personId]) || src?.user || '', arten: x.arten.slice(0, 6), neu: neuN, aktualisiert: upd};
  D.einstellungen.ccDateien = {...(D.einstellungen.ccDateien || {}), ...Object.fromEntries(Object.entries(x.typen || {}).map(([k, n]) => [k, {zeit: D.einstellungen.ccImport.zeit, n, von: D.einstellungen.ccImport.von}]))};
  D.einstellungen.ccImporte = [D.einstellungen.ccImport, ...(D.einstellungen.ccImporte || [])].slice(0, 50);   // Verlauf, neuester zuerst
  const mv = x.mvListe; ui.cc = null; reindex(); persist(); render();
  toast(`${neuN} Personen neu, ${upd} aktualisiert`);
  if (mv) { ccMvSpeichern(mv, D.einstellungen.ccImport.zeit);
    mgSync(mv, D.einstellungen.ccImport.zeit).then(() => { const f = ui.mgZipWart; ui.mgZipWart = null; if (f) { ui.mgRows = null; if (istAdmin()) smLaden(); return mgZipImport(f, true); } }).catch(e => toast('Mitglieder: ' + e.message)); }
  else ui.mgZipWart = null;
}

/* Sportmember (= Holdsport) Abgleich mit Club Corner: Mitglieder und Teammitgliedschaften.
   Die Edge Function «sportmember» holt alle Teams und deren Mitglieder (Login als Secret SM_USER/SM_PASS, nur Admin, mit 2FA).
   Das Club-Corner-Mitgliederverzeichnis wird nur im Browser gelesen. Nichts davon wird gespeichert, nur die Team-Zuordnung
   Sportmember-Team → Club-Corner-Team (einstellungen.smTeams). Doku API: https://api.holdsport.dk/docs */
const smDat = s => { s = String(s || '').trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
const smDatTxt = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : ''; };
const smTel = s => String(s || '').replace(/\D/g, '').slice(-9);
const smTeamName = s => ccClean(s).replace(/^FC Frauenfeld\s*/i, '').trim();
const SM_ROLLE = {spieler: 'Spieler', trainer: 'Trainer', assistenz: 'Assistenztrainer', teamleiter: 'Teamleiter', verletzt: 'verletzt', inaktiv: 'inaktiv', admin: 'nur Admin'};
async function smLaden(demo){
  ui.sm = {...(ui.sm || {}), laden: true, fehler: '', setup: false, mfa: false}; render();
  try {
    const c = sbCfg(), t = await sbToken();
    const r = await fetch(`${c.url}/functions/v1/sportmember`, {method: 'POST', headers: {apikey: c.key, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json'}, body: JSON.stringify({demo: !!demo})});
    const j = await r.json().catch(() => ({error: `Antwort ${r.status}`}));
    if (!r.ok) throw Object.assign(new Error(j.error || `Antwort ${r.status}`), {setup: j.setup, mfa: j.mfa});
    ui.sm = {...ui.sm, laden: false, data: j, tab: ui.sm.tab || 'teams'};
    if (!j.demo) { mgSystemeNachfuehren(); const n = await anmSmPruefen(j); if (n) toast(`${n} Neuanmeldung${n > 1 ? 'en' : ''} in Sportmember gefunden und abgehakt`); }
  } catch(e){ ui.sm = {...ui.sm, laden: false, fehler: e.message, setup: !!e.setup, mfa: !!e.mfa}; }
  render();
}
/* Club Corner Mitgliederverzeichnis: alle Zeilen, Teams aus allen Spalten «Teamzugehörigkeit» */
async function smCcLaden(file){
  const {h, rows} = ccParse(await ccRead(file));
  if (!h.includes('PersonID')) return toast('Das ist nicht das Mitgliederverzeichnis (Spalte PersonID fehlt)');
  ui.sm = {...(ui.sm || {}), cc: smCcAusMv(h, rows), ccDatei: file.name, ccImport: null, tab: ui.sm?.tab || 'teams'}; render();
}
/* Mitgliederverzeichnis -> eine Zeile pro PersonID (mit Kontaktdaten, nur im Browser) */
function smCcAusMv(h, rows){
  const ix = n => h.indexOf(n), teamIx = h.map((x, i) => x === 'Teamzugehörigkeit' ? i : -1).filter(i => i >= 0);
  const P = new Map();
  rows.forEach(r => {
    const g = n => ccClean(r[ix(n)]), id = g('PersonID'); if (!id) return;
    const p = P.get(id) || {ccId: id, nachname: g('Name'), vorname: g('Vorname'), geburtstag: smDat(g('Geburtsdatum')), email: (g('E-Mail Privat') || g('E-Mail Geschäftlich')).toLowerCase(),
      mails: [g('E-Mail Privat'), g('E-Mail Geschäftlich')].filter(Boolean).map(m => m.toLowerCase()), handy: g('Tel. Mobil') || g('Tel. Privat'), adresse: g('Strasse'), plz: g('PLZ'), ort: g('Ort'), teams: new Set(), spieler: g('Spieler aktiv') === 'x', trainer: g('Trainer aktiv') === 'x', funktionaer: g('Funktionär aktiv') === 'x', schiri: g('Schiedsrichter aktiv') === 'x' || g('SR-Mini aktiv') === 'x'};
    teamIx.forEach(i => { const t = smTeamName(r[i]); if (t) p.teams.add(t); });
    P.set(id, p);
  });
  return [...P.values()];
}
/* Letzter normaler Club-Corner-Import: schlanke Liste in cc_mitglieder (ohne Kontaktdaten, nur Admin/GS).
   Der Abgleich nimmt sie, solange keine Datei gewählt ist. «Daten verschieden» braucht die Datei. */
const CC_MV_SCHLANK = c => ({ccId: c.ccId, nachname: c.nachname, vorname: c.vorname, geburtstag: c.geburtstag || '', teams: [...c.teams], trainer: !!c.trainer, funktionaer: !!c.funktionaer, schiri: !!c.schiri});
async function ccMvSpeichern(liste, zeit){
  if (src?.kind !== 'sb' || !liste?.length) return;
  try {
    const rows = liste.map(c => ({...CC_MV_SCHLANK(c), importiert: zeit}));
    for (let i = 0; i < rows.length; i += 500) await sbUpsert('cc_mitglieder', rows.slice(i, i + 500), ['ccId']);
    await sb(`cc_mitglieder?importiert=lt.${encodeURIComponent(zeit)}`, {method: 'DELETE'});
    if (ui.sm && (ui.sm.ccImport || !ui.sm.cc)) { ui.sm.cc = null; ui.sm.ccMvGeprueft = false; }
  } catch(e) { toast(/cc_mitglieder|relation|schema cache/i.test(e.message) ? 'Mitgliederliste nicht gespeichert: Tabelle cc_mitglieder fehlt' : 'Mitgliederliste nicht gespeichert: ' + e.message); }
}
async function ccMvLaden(){
  if (src?.kind !== 'sb' || ui.ccMvLaedt) return;
  ui.ccMvLaedt = true;
  try {
    const r = await sb('cc_mitglieder?select=*&order=nachname,vorname');
    if (r.length && !ui.sm?.cc) {
      const cc = r.map(x => ({ccId: x.ccId, nachname: x.nachname, vorname: x.vorname, geburtstag: x.geburtstag, email: '', mails: [], handy: '', adresse: '', plz: '', ort: '', teams: new Set(x.teams || []), trainer: x.trainer, funktionaer: x.funktionaer, schiri: x.schiri}));
      ui.sm = {...(ui.sm || {}), cc, ccDatei: '', ccImport: r.reduce((a, x) => x.importiert > a ? x.importiert : a, ''), tab: ui.sm?.tab || 'teams'};
    }
    (ui.sm ||= {}).ccMvGeprueft = true;
  } catch(e) { (ui.sm ||= {}).ccMvGeprueft = true; }
  ui.ccMvLaedt = false; render();
}
const ccMvAuto = () => { if (src?.kind === 'sb' && istAdmin() && !src.vorschau && !ui.sm?.cc && !ui.sm?.ccMvGeprueft) ccMvLaden(); };
const ccMvStand = s => s.ccImport ? `letzter Import ${new Date(s.ccImport).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'})}` : esc(s.ccDatei || '');
/* Abgleich: Name + Vorname + Geburtstag, sonst Name + Vorname (eindeutig), sonst E-Mail (= unsicher) */
function smAbgleich(){
  const s = ui.sm, d = s?.data; if (!d || !s.cc) return null;
  const key = (n, v) => ccNorm(n) + '|' + ccNorm(v);
  const byKG = new Map(), byK = new Map(), byMail = new Map();
  s.cc.forEach(c => { const k = key(c.nachname, c.vorname); byKG.set(k + '|' + c.geburtstag, c); byK.set(k, [...(byK.get(k) || []), c]); c.mails.forEach(m => byMail.set(m, [...(byMail.get(m) || []), c])); });
  const smGemappt = new Set(d.teams.map(t => tmSmLabel(t.smTeamId)).filter(Boolean));
  // Ausgenommene Sportmember-Teams (kein Club-Corner-Team) zählen im Abgleich nicht; wer nur dort ist, fällt ganz weg
  const mem = new Map(), nurAus = new Set(); d.mitgliedschaften.forEach(m => { if (tmWert('sm', m.smTeamId) === TM_AUS) { nurAus.add(m.smId); return; } mem.set(m.smId, [...(mem.get(m.smId) || []), m]); });
  const used = new Set(), paare = [], nurSm = [], unsicher = [];
  d.personen.filter(p => !nurAus.has(p.smId) || mem.has(p.smId)).forEach(p => {
    const k = key(p.nachname, p.vorname);
    let c = p.geburtstag ? byKG.get(k + '|' + p.geburtstag) : null, wie = 'Name + Geburtstag';
    if (!c && byK.get(k)?.length === 1 && !used.has(byK.get(k)[0].ccId)) { c = byK.get(k)[0]; wie = 'nur Name'; }
    const ms = mem.get(p.smId) || [];
    if (c && !used.has(c.ccId)) { used.add(c.ccId); paare.push({p, c, wie, ms}); return; }
    const vm = p.email && byMail.get(p.email.toLowerCase())?.filter(x => !used.has(x.ccId));
    if (vm?.length) unsicher.push({p, c: vm[0], wie: 'nur E-Mail', ms}); else nurSm.push({p, ms});
  });
  const nurCc = s.cc.filter(c => !used.has(c.ccId) && !unsicher.some(u => u.c === c));
  const teamDiff = [], datenDiff = [];
  paare.forEach(x => {
    const smCc = [...new Set(x.ms.map(m => tmSmLabel(m.smTeamId)).filter(Boolean))], ccT = [...new Set([...x.c.teams].map(tmLabel))];
    const fehltSm = ccT.filter(t => !smCc.includes(t) && smGemappt.has(t)), fehltCc = smCc.filter(t => !ccT.includes(t));
    if (fehltSm.length || fehltCc.length) teamDiff.push({...x, fehltSm, fehltCc});
    const df = [];
    if (x.p.geburtstag && x.c.geburtstag && x.p.geburtstag !== x.c.geburtstag) df.push(['Geburtstag', smDatTxt(x.c.geburtstag), smDatTxt(x.p.geburtstag)]);
    if (x.p.email && x.c.email && !x.c.mails.includes(x.p.email.toLowerCase())) df.push(['E-Mail', x.c.email, x.p.email]);
    if (x.p.handy && x.c.handy && smTel(x.p.handy) !== smTel(x.c.handy)) df.push(['Handy', x.c.handy, x.p.handy]);
    if (x.p.plz && x.c.plz && x.p.plz !== x.c.plz) df.push(['PLZ/Ort', `${x.c.plz} ${x.c.ort}`, `${x.p.plz} ${x.p.ort}`]);
    if (df.length) datenDiff.push({...x, df});
  });
  return {paare, nurSm, nurCc, unsicher, teamDiff, datenDiff, smT, ccTeams: [...new Set(s.cc.flatMap(c => [...c.teams]))].sort((a, b) => a.localeCompare(b, 'de'))};
}
/* Importe › Sportmember: nur Stand und «neu laden». Zuordnung unter Team-Zuordnung, Personen/Notizen unter Sportmember-Teams,
   Abweichungen im Mitglieder-Abgleich, auf der Team-Seite und in Mitglieder. Nach jedem ZIP-Import lädt die App Sportmember selbst. */
/* Ergebnis des Abgleichs pro Nacht (Function «abgleich», Tabelle abgleich). null = nicht eingerichtet oder noch kein Lauf.
   Klappt der letzte Lauf nicht, kommt die Liste vom letzten guten. */
async function nachtLaden(){
  const l = await sb('abgleich?select=zeit,ok,fehler,offen,ergebnis&order=id.desc&limit=1').catch(() => []); if (!l.length) return null;
  const gut = l[0].ok ? l[0] : (await sb('abgleich?select=zeit,ok,offen,ergebnis&ok=is.true&order=id.desc&limit=1').catch(() => []))[0];
  const mail = (await sb('benutzer?select=email,rolle,personId&rolle=in.(admin,geschaeftsstelle)&aktiv=is.true&order=email').catch(() => [])) || [];
  return {...l[0], gut, mail};
}
const NACHT_ART = [['gleich', 'Vermutlich die gleiche Person', 0], ['neu', 'Neu für Sportmember', 1], ['nummer', 'Mitgliedsnummer nachtragen', 0], ['zuviel', 'Zu viel in Sportmember', 1], ['angemeldet', 'Anmeldung ist da', 0], ['tr_neu', 'Trainer neu', 1], ['tr_nummer', 'Trainer, Mitgliedsnummer nachtragen', 0], ['tr_rolle', 'Rolle auf «Trainer» setzen', 0], ['tr_ohne', 'Trainer ohne PersonID in FCF Staff', 1], ['tr_zuviel', 'Trainer zu viel in Sportmember', 1]];
/* Schnuppern: Wer im Sportmember-Team ist, aber nicht in Club Corner, darf 30 Tage schnuppern, dann braucht es die Anmeldung.
   Gemerkt in einstellungen.smSchnuppert[Sportmember-ID] = {seit, am, art}. Einladung mit E-Mail oder WhatsApp, die Kontakte kommen nur aus der geladenen Sitzung. */
const SCHNUPPER_TAGE = 30;
const smSchnuppert = id => (D.einstellungen.smSchnuppert || {})[String(id)];
const smSchnupperTag = s => Math.round((Date.parse(new Date().toLocaleDateString('sv-SE')) - Date.parse(s.seit)) / 864e5);
/* Transfer: Wer von einem anderen Verein kommt, kann in Club Corner erst im Transferfenster gewechselt werden.
   Gemerkt in einstellungen.smTransfer[Sportmember-ID] = {seit}, das Fenster in einstellungen.smFenster {von, bis}. Gleich in vergleich.ts (Function abgleich), dort auch die Mails. */
const TRANSFER_FENSTER = {von: '2027-01-15', bis: '2027-02-28'}, NACHT_EXTRA = ['zuviel', 'schnuppert', 'transfer', 'angemeldet', 'gruppe'];
/* Gruppierung (Frauen und Juniorinnen): spielt bei uns, ist aber in Club Corner bei einem Partnerverein. einstellungen.smGruppe[Sportmember-ID] = {seit, art, verein} */
const smGruppe = id => (D.einstellungen.smGruppe || {})[String(id)], smGruppeLetzt = l => [...l].sort((a, b) => !!smGruppe(a.smId ?? a.sm?.smId) - !!smGruppe(b.smId ?? b.sm?.smId));
function smGruppeSetzen(id, neu){
  smAuf(id);
  const a = D.einstellungen.smGruppe ||= {};
  if (neu) { a[id] = {...a[id], ...neu}; delete (D.einstellungen.smTransfer || {})[id]; } else delete a[id];
  persist(); render();
}
/* Umgekehrt: eigenes Mitglied in Club Corner, spielt aber in einem U-Team oder bei einem Partnerverein und fehlt darum zu Recht in unseren Teams.
   einstellungen.smAnderswo[PersonID] = {art, verein} */
const SM_ANDERSWO = ['U-Team', 'Gruppierung', 'Pause'], anderswo = m => (D.einstellungen.smAnderswo || {})[String(m?.ccId ?? m)];
const anderswoTxt = a => `${a.art === 'Pause' ? '' : 'Spielt anderswo: '}${a.art}${a.verein ? ', ' + a.verein : ''}`;
const anderswoKnopf = ccId => !istAdmin() ? '' : `<button class="btn sm" style="border-color:#2563eb" title="Spielt in einem U-Team oder bei einem anderen Verein der Gruppierung, oder macht Pause" data-act="mgAnderswo" data-id="${esc(ccId)}">Spielt anderswo / Pause</button>`;
const anderswoTag = (ccId, a) => `<span class="tag ein">${esc(anderswoTxt(a))}</span>${istAdmin() ? `<button class="btn sm ghost" title="Markierung entfernen" data-act="mgAnderswoWeg" data-id="${esc(ccId)}">✕</button>` : ''}`;
function anderswoSetzen(ccId, neu){ const a = D.einstellungen.smAnderswo ||= {}; if (neu) a[ccId] = neu; else delete a[ccId]; persist(); render(); }
function anderswoDialog(ccId){
  const m = ui.foMap?.get(String(ccId)) || (ui.mgRows || []).find(x => String(x.ccId) === String(ccId)), a = anderswo(ccId) || {}, alt = [...new Set([...Object.values(D.einstellungen.smAnderswo || {}), ...Object.values(D.einstellungen.smGruppe || {})].map(x => x.verein).filter(Boolean))].sort();
  dialog(`${m ? `${m.vorname} ${m.nachname}` : 'Mitglied'} spielt anderswo oder macht Pause`, `<div class="form"><label>Was?<select name="art">${SM_ANDERSWO.map(x => `<option ${a.art === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Verein, Team oder Bemerkung (freiwillig)<input name="verein" list="anderswoListe" value="${esc(a.verein || '')}"></label></div><datalist id="anderswoListe">${alt.map(v => `<option value="${esc(v)}">`).join('')}</datalist>
    <p class="hint">Die Person bleibt Mitglied. Sie zählt nicht mehr als fehlend in Sportmember und NDS, kommt in keine Importdatei und steht nicht mehr unter «Ohne Team».</p>`,
    '', (_, f) => anderswoSetzen(String(ccId), {art: SM_ANDERSWO.includes(f.art) ? f.art : SM_ANDERSWO[0], verein: String(f.verein || '').trim()}));
}
const smTransfer = id => (D.einstellungen.smTransfer || {})[String(id)];
function smFenster(){
  const f = {...TRANSFER_FENSTER, ...(D.einstellungen.smFenster || {})}, h = new Date().toLocaleDateString('sv-SE'), tage = d => Math.round((Date.parse(d) - Date.parse(h)) / 864e5);
  return {...f, stand: h < f.von ? 'zu' : h <= f.bis ? 'offen' : 'vorbei', bisAuf: tage(f.von), bisZu: tage(f.bis)};
}
const nachtZaehlt = p => p.art === 'anderswo' || (p.art === 'neu' && anderswo(p.nr)) ? false : p.smId && NACHT_EXTRA.includes(p.art) && smGruppe(p.smId) ? false : p.smId && NACHT_EXTRA.includes(p.art) && smTransfer(p.smId) ? smFenster().stand !== 'zu' : !['auch', 'angemeldet'].includes(p.art) && !(p.smId && ['zuviel', 'schnuppert'].includes(p.art) && smAnmeldung(p)) && !(['zuviel', 'schnuppert'].includes(p.art) && smSchnuppert(p.smId)?.seit && smSchnupperTag(smSchnuppert(p.smId)) <= SCHNUPPER_TAGE);
/* Neuanmeldung zur Person in Sportmember. Aus der Liste der Nacht kommt nur der Name (Nachname Vorname). */
const smAnmeldung = p => (ui.tsAnm || []).find(a => a.nachname && a.status !== 'abgelehnt' && smAehnlich({vorname: a.vorname, nachname: a.nachname, geburtstag: a.geburtsdatum}, p.name ? {vorname: '', nachname: p.name, geburtstag: ''} : p));
/* Neuanmeldungen für die Listen, höchstens jede Minute neu, damit «Anmeldung erhalten» bald erscheint */
function tsAnmLaden(){
  if (ui.tsAnmLaedt || Date.now() - (ui.tsAnmZeit || 0) < 6e4) return;
  ui.tsAnmLaedt = true; ui.tsAnmZeit = Date.now();
  sb('anmeldungen?select=id,ccNr,vorname,nachname,geburtsdatum,status,erstellt&rolle=eq.mitglied').then(l => { const neu = JSON.stringify(l) !== JSON.stringify(ui.tsAnm); ui.tsAnm = l; if (neu && ['teamseite', 'importe'].includes(ui.view) && !$('#dlg')?.open) render(); }).catch(() => { ui.tsAnm ||= []; }).finally(() => { ui.tsAnmLaedt = false; });
}
async function anmOeffnen(id){ ui.view = 'anmeldungen'; render(); window.scrollTo(0, 0); await anmLaden(); if ((ui.anmRows || []).some(a => a.id === id)) anmDetail(id); else toast('Diese Anmeldung gibt es nicht mehr'); }
/* Gleich wie extra() in supabase/functions/abgleich/vergleich.ts */
function smExtra(p, d){
  const z = smZuordnung(d); z.mitglied ||= new Set([...z.fest.values()].map(q => q.smId));
  if (z.mitglied.has(p.smId)) return 'auch';
  if (smGruppe(p.smId)) return 'gruppe';
  if (smTransfer(p.smId)) return 'transfer';
  if (smAnmeldung(p)) return 'angemeldet';
  const s = smSchnuppert(p.smId); return s?.seit && smSchnupperTag(s) <= SCHNUPPER_TAGE ? 'schnuppert' : 'zuviel';
}
/* Text der Einladung: einstellungen.smSchnupperText {betreff, kind, gross}, leer = Standard */
const SCHNUPPER_TEXT = {betreff: 'Anmeldung beim FC Frauenfeld',
  kind: 'Hallo {Kontaktperson}\n\n{Vorname} schnuppert bei uns im Team {Team}. Schön, dass {Vorname} dabei ist!\n\nNach {Tage} Tagen braucht es eine Anmeldung, damit {Vorname} weiter mittrainieren und spielen kann. Hier geht es zum Formular:\n{Link}\n\nBitte haltet ein Foto und einen Ausweis bereit. Bei Fragen meldet euch einfach.\n\nSportliche Grüsse\nFC Frauenfeld',
  gross: 'Hallo {Vorname}\n\nDu schnupperst bei uns im Team {Team}. Schön, dass du dabei bist!\n\nNach {Tage} Tagen braucht es eine Anmeldung, damit du weiter mittrainieren und spielen kannst. Hier geht es zum Formular:\n{Link}\n\nBitte halte ein Foto und einen Ausweis bereit. Bei Fragen melde dich einfach.\n\nSportliche Grüsse\nFC Frauenfeld'};
/* Ohne Markierung «Schnuppert»: Aufforderung zur Anmeldung */
Object.assign(SCHNUPPER_TEXT, {
  kindA: 'Hallo {Kontaktperson}\n\n{Vorname} trainiert bei uns im Team {Team}. Uns fehlt noch die Anmeldung.\n\nBitte füllt das Formular möglichst bald aus, damit wir {Vorname} beim Verband anmelden können:\n{Link}\n\nBitte haltet ein Foto und einen Ausweis bereit. Bei Fragen meldet euch einfach.\n\nSportliche Grüsse\nFC Frauenfeld',
  grossA: 'Hallo {Vorname}\n\nDu trainierst bei uns im Team {Team}. Uns fehlt noch deine Anmeldung.\n\nBitte fülle das Formular möglichst bald aus, damit wir dich beim Verband anmelden können:\n{Link}\n\nBitte halte ein Foto und einen Ausweis bereit. Bei Fragen melde dich einfach.\n\nSportliche Grüsse\nFC Frauenfeld'});
const smSchnupperText = () => ({...SCHNUPPER_TEXT, ...(D.einstellungen.smSchnupperText || {})});
function smSchnupperTextSetzen(feld, wert){
  const t = {...(D.einstellungen.smSchnupperText || {})}, w = String(wert || '').trim();
  if (!w || w === SCHNUPPER_TEXT[feld]) delete t[feld]; else t[feld] = w;
  D.einstellungen.smSchnupperText = t; ui.schnTextAuf = true; persist(); render(); toast('Text gespeichert');
}
function smSchnupperTextHTML(){
  const t = smSchnupperText(), f = (k, l, z) => `<label style="display:block;margin:8px 0"><span style="display:block;margin-bottom:4px">${l}</span>${z ? `<textarea rows="${z}" style="width:100%" onchange="smSchnupperTextSetzen('${k}',this.value)">${esc(t[k])}</textarea>` : `<input style="width:100%" value="${esc(t[k])}" onchange="smSchnupperTextSetzen('${k}',this.value)">`}</label>`;
  return `<details style="margin-top:8px" ${ui.schnTextAuf ? 'open' : ''} ontoggle="ui.schnTextAuf=this.open"><summary style="cursor:pointer">Standardtext der Einladung anpassen</summary>
    ${f('kindA', 'Anmeldung fehlt, Kinder und Jugendliche (geht an die Eltern)', 12)}${f('grossA', 'Anmeldung fehlt, Erwachsene', 12)}${f('kind', 'Schnuppert, Kinder und Jugendliche (geht an die Eltern)', 13)}${f('gross', 'Schnuppert, Erwachsene', 13)}${f('betreff', 'Betreff der E-Mail')}
    <p class="hint">Platzhalter: {Kontaktperson}, {Vorname}, {Nachname}, {Team}, {Tage}, {Link}. Fehlt {Link}, hängt die App ihn am Schluss an. Gespeichert wird beim Verlassen des Feldes, für alle.</p>
    ${Object.keys(D.einstellungen.smSchnupperText || {}).length ? '<button class="btn sm" onclick="D.einstellungen.smSchnupperText={};persist();render()">Standardtext wiederherstellen</button>' : ''}</details>`;
}
function smEinladung(p, tid){
  const j = +String(smDat(p.geburtstag)).slice(0, 4), alter = j ? new Date().getFullYear() - j : 0, gross = j ? alter >= 18 : !/junior|kinder/i.test(tname(tid)), link = anmLink(tid), v = p.vorname;
  const mail = gross ? p.email || p.email2 : p.kontaktEmail || p.email || p.email2, nr = gross ? waNr(p.handy) : waNr(p.kontaktHandy) || waNr(p.handy);
  const w = {Vorname: v, Nachname: p.nachname, Kontaktperson: gross ? v : p.kontaktperson || '', Team: tname(tid), Tage: SCHNUPPER_TAGE, Link: link}, t = smSchnupperText();
  let text = t[(gross ? 'gross' : 'kind') + (smSchnuppert(p.smId)?.seit ? '' : 'A')].replace(/\{(\w+)\}/g, (m, k) => w[k] ?? m).replace(/[ \t]+$/gm, '');
  if (!text.includes(link)) text += '\n\n' + link;   // ohne Link nützt die Einladung nichts
  return {mail, nr, text, betreff: t.betreff};
}
/* Einladung vor dem Senden zeigen und anpassen. Der Knopf öffnet Mail oder WhatsApp mit genau diesem Text, gesendet wird dort. */
async function smEinladen(id, tid){
  if (!ui.sm?.data || ui.sm.data.demo) { toast('Lade die Kontakte aus Sportmember …'); await smLaden(); if (ui.sm?.fehler) return toast('Sportmember: ' + ui.sm.fehler); }
  const p = ui.sm?.data?.personen.find(x => Number(x.smId) === Number(id)); if (!p) return toast('Diese Person ist nicht mehr in Sportmember');
  const e = smEinladung(p, tid), knopf = (art, t, da) => da ? `<a class="btn pri" style="text-decoration:none" ${art === 'WhatsApp' ? 'target="_blank" rel="noopener"' : ''} href="#" onclick="smEinladungOeffnen(this,'${art}')">${t}</a>` : '';
  ui.einl = {id: String(id), mail: e.mail, nr: e.nr};
  dialog(`${p.vorname} ${p.nachname} einladen`, `<p class="hint" style="margin-top:0">Geht an ${[e.mail && esc(e.mail), e.nr && esc(waNrTxt(e.nr))].filter(Boolean).join(' oder ') || '<b>niemand: keine Kontaktdaten in Sportmember</b>'}. Änderungen hier gelten nur für diese Einladung.</p>
    ${e.mail ? `<label style="display:block;margin-bottom:8px">Betreff (nur E-Mail)<input id="einlBetreff" style="width:100%" value="${esc(e.betreff)}"></label>` : ''}<label style="display:block">Text<textarea id="einlText" rows="15" style="width:100%">${esc(e.text)}</textarea></label>`,
    `<button class="btn" value="cancel">Abbrechen</button>${knopf('E-Mail', '✉ E-Mail öffnen', e.mail)}${knopf('WhatsApp', '💬 WhatsApp öffnen', e.nr)}`);
}
function smEinladungOeffnen(a, art){
  const e = ui.einl, text = encodeURIComponent($('#einlText').value.trim());
  a.href = art === 'WhatsApp' ? `https://wa.me/${e.nr}?text=${text}` : `mailto:${encodeURIComponent(e.mail)}?subject=${encodeURIComponent($('#einlBetreff').value.trim())}&body=${text}`;
  setTimeout(() => { $('#dlg').close('cancel'); smSchnupperSetzen(e.id, {am: new Date().toISOString(), art}); }, 300);   // der Link öffnet zuerst
}
/* Stand pro Person: offen = braucht einen Entscheid, laeuft = entschieden und wartet (schnuppert, eingeladen, Transfer, Anmeldung erhalten), fertig = keine Massnahme (U-Team, Gruppierung, Pause). Wer schon Mitglied ist, steht nicht in der Liste (extra «auch», nur auf der Team-Seite).
   Eine Einladung ohne Anmeldung ist nach EINLADUNG_TAGE wieder offen, ein Transfer, sobald das Fenster offen ist. */
const EINLADUNG_TAGE = 14, SM_STAND = {offen: ['Zu entscheiden', 'var(--accent)'], laeuft: ['Läuft', '#2563eb'], fertig: ['Keine Massnahme', 'var(--ok)']};
function smStufe(name, smId, art){
  if (smGruppe(smId)) return 'fertig';
  if (smTransfer(smId)) return smFenster().stand === 'zu' ? 'laeuft' : 'offen';
  if (art === 'angemeldet' || smAnmeldung({name})) return 'laeuft';
  const s = smSchnuppert(smId); if (s?.seit && smSchnupperTag(s) <= SCHNUPPER_TAGE) return 'laeuft';
  return s?.am && Date.now() - Date.parse(s.am) < EINLADUNG_TAGE * 864e5 ? 'laeuft' : 'offen';
}
/* Eben bearbeitete Personen bleiben im gewählten Filter stehen, bis man den Filter wechselt */
const smAuf = id => (ui.smExAuf ||= new Set()).add(String(id)), smIstAuf = id => !!ui.smExAuf?.has(String(id));
function smExtraHTML(teams){
  const n = p => `${p.nachname} ${p.vorname}`, f = ui.smExF || 'offen', reihe = Object.keys(SM_STAND);
  const l = teams.map(x => ({t: x.t, l: x.sx.extra.filter(y => y.extra !== 'auch').map(y => ({y, name: n(y.sm), id: y.sm.smId, stand: smStufe(n(y.sm), y.sm.smId, y.extra)})).sort((a, b) => reihe.indexOf(a.stand) - reihe.indexOf(b.stand))})).filter(x => x.l.length);
  if (!l.length) return '';
  const zahl = k => new Set(l.flatMap(x => x.l).filter(z => k === 'alle' || z.stand === k).map(z => z.id)).size, da = l.map(x => ({t: x.t, l: x.l.filter(z => f === 'alle' || z.stand === f || smIstAuf(z.id))})).filter(x => x.l.length);
  return `<h3 style="margin-top:14px">In Sportmember, aber nicht in Club Corner</h3>
    <div class="toolbar" style="margin:0 0 6px;flex-wrap:wrap"><div class="seg etabs" id="smExFilter">${[...reihe, 'alle'].map(k => `<button class="${f === k ? 'on' : ''}" data-act="smExFilter" data-id="${k}">${k === 'alle' ? '' : smPunkt(k)}${k === 'alle' ? 'Alle' : SM_STAND[k][0]} (${zahl(k)})</button>`).join('')}</div></div>
    <p class="hint" style="margin:0 0 6px">${{offen: `Hier fehlt noch ein Entscheid: einladen, schnuppert (${SCHNUPPER_TAGE} Tage), wartet auf Transfer, U-Team / Gruppierung (in Club Corner bei einem anderen Verein) oder Pause.`, laeuft: `Entschieden, es wird gewartet: schnuppert, eingeladen, wartet auf Transfer oder Anmeldung erhalten. Nach ${SCHNUPPER_TAGE} Tagen Schnuppern, ${EINLADUNG_TAGE} Tagen ohne Antwort auf die Einladung oder wenn das Transferfenster öffnet, kommt die Person zurück zu «Zu entscheiden».`, fertig: 'Hier ist nichts zu tun: in Club Corner bei einem anderen Verein (U-Team oder Gruppierung) oder macht Pause.', alle: 'Rot = zu entscheiden, blau = läuft, grün = keine Massnahme.'}[f]}</p>
    ${da.length ? `<div class="tw"><table id="smExtra"><tbody>${da.map(x => `<tr><td><b>${esc(x.t.name)}</b></td><td style="white-space:normal">${x.l.map(z => smSchnupperZeile(z.name, z.id, x.t.id, '', z.y.extra)).join('')}</td></tr>`).join('')}</tbody></table></div>` : `<p id="smExtra">${f === 'offen' ? '<span class="tag pau">✓ Alles entschieden</span>' : '<span class="muted">Niemand</span>'}</p>`}
    ${smSchnupperTextHTML()}`;
}
const smPunkt = k => `<span title="${SM_STAND[k][0]}" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${SM_STAND[k][1]};margin-right:7px"></span>`;
function smSchnupperZeile(name, smId, tid, hinweis, art){
  const kopf = k => `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:4px 0"><span>${smPunkt(smStufe(name, smId, art))}${esc(name)}${hinweis ? ` <span class="muted">(${esc(hinweis)})</span>` : ''}</span>${k}</div>`;
  const trKnopf = `<button class="btn sm" style="border-color:#2563eb" title="Kommt von einem anderen Verein, Transfer erst im Transferfenster möglich" data-act="smTransferAn" data-id="${esc(smId)}">Wartet auf Transfer</button><button class="btn sm" style="border-color:#2563eb" title="Ist in Club Corner bei einem anderen Verein: U-Team oder Gruppierung" data-act="smGruppeAn" data-id="${esc(smId)}">U-Team / Gruppierung</button><button class="btn sm" style="border-color:#2563eb" title="Macht Pause, zurzeit ist nichts zu tun" data-act="smPause" data-id="${esc(smId)}">Pause</button>`;
  const g = smGruppe(smId);
  if (g && !smIstAuf(smId)) return kopf(`<span class="tag pau">✓ ${esc([g.art || 'Bei anderem Verein', g.verein].filter(Boolean).join(', '))}</span><span class="muted">keine Massnahme</span><button class="btn sm ghost" data-act="smGruppeAuf" data-id="${esc(smId)}">ändern</button>`);
  if (g) return kopf(`<span class="tag ein">${g.art === 'Pause' ? 'Macht Pause' : 'In Club Corner bei anderem Verein'}</span><select style="width:auto" aria-label="U-Team, Gruppierung oder Pause bei ${esc(name)}" onchange="smGruppeSetzen('${esc(smId)}',{art:this.value})">${['', ...SM_ANDERSWO].map(x => `<option value="${x}" ${(g.art || '') === x ? 'selected' : ''}>${x || 'bitte wählen'}</option>`).join('')}</select><input list="smVereine" style="width:230px" placeholder="${g.art === 'Pause' ? 'Bemerkung (freiwillig)' : 'Verein oder Team (freiwillig)'}" aria-label="Verein oder Bemerkung zu ${esc(name)}" value="${esc(g.verein || '')}" onchange="smGruppeSetzen('${esc(smId)}',{verein:this.value.trim()})"><button class="btn sm ghost" title="Markierung entfernen" data-act="smGruppeWeg" data-id="${esc(smId)}">✕</button><button class="btn sm" data-act="smGruppeZu" data-id="${esc(smId)}">Fertig</button>`);
  const id = esc(smId), s = smSchnuppert(smId), a = smAnmeldung({name}), f = smFenster(), tag = s?.seit ? smSchnupperTag(s) : 0, dr = tag > SCHNUPPER_TAGE;
  const x = (act, titel) => `<button class="btn sm ghost" title="${titel}" data-act="${act}" data-id="${id}">✕</button>`;
  const anm = a ? `<a class="tag pau" style="text-decoration:none;cursor:pointer" href="#" onclick="event.preventDefault();anmOeffnen('${esc(a.id)}')">✓ Anmeldung erhalten ›</a>` : art === 'angemeldet' ? '<a class="tag pau" data-act="nav" data-v="anmeldungen">✓ Anmeldung erhalten ›</a>' : '';
  const einl = anm ? '' : `<button class="btn sm ${dr && !s.am ? 'pri' : s?.am ? '' : 'blau'}" ${ui.sm?.laden ? 'disabled' : ''} onclick="smEinladen('${id}','${esc(tid)}')">${s?.am ? 'Nochmals einladen' : 'Einladen'}</button>${s?.am ? `<span class="muted">Eingeladen ${esc(new Date(s.am).toLocaleDateString('de-CH'))} per ${esc(s.art)}</span>` : ''}`;
  if (smTransfer(smId)) return kopf(`<span class="tag ${f.stand === 'zu' ? 'ein' : 'red'}">${f.stand === 'zu' ? `Wartet auf Transfer, Fenster ab ${smDatTxt(f.von)}` : f.stand === 'offen' ? `Jetzt transferieren, bis ${smDatTxt(f.bis)}` : 'Transferfenster vorbei, nächstes eintragen'}</span>${x('smTransferWeg', 'Markierung «Wartet auf Transfer» entfernen')}${anm}${einl}`);
  if (anm) return kopf(anm + trKnopf);
  if (!s?.seit) return kopf(`${einl}<button class="btn sm" style="border-color:#2563eb" title="30 Tage schnuppern, danach braucht es die Anmeldung" data-act="smSchnuppern" data-id="${id}">Schnuppert</button>${trKnopf}`);
  return kopf(`<span class="tag ${dr ? 'red' : 'ein'}">${dr ? `Tag ${tag}, Anmeldung nötig` : `Schnuppert, Tag ${tag} von ${SCHNUPPER_TAGE}`}</span><label class="hint" style="display:inline-flex;gap:4px;align-items:center">seit <input type="date" style="width:auto" value="${esc(s.seit)}" max="${new Date().toLocaleDateString('sv-SE')}" onchange="smSchnupperSeit('${id}',this.value)"></label>${x('smSchnupperWeg', 'Markierung «Schnuppert» entfernen')}${einl}${trKnopf}`);
}
function smTransferSetzen(id, an){ smAuf(id); const a = D.einstellungen.smTransfer ||= {}; if (an) a[id] = {seit: new Date().toLocaleDateString('sv-SE')}; else delete a[id]; persist(); render(); }
function smFensterSetzen(feld, wert){
  if (!/^\d{4}-\d\d-\d\d$/.test(wert)) return;
  const f = {...TRANSFER_FENSTER, ...(D.einstellungen.smFenster || {}), [feld]: wert};
  if (feld === 'von' && f.bis < f.von) f.bis = f.von;
  if (f.bis < f.von) { render(); return toast('Das Ende liegt vor dem Beginn'); }
  D.einstellungen.smFenster = f; persist(); render(); toast('Transferfenster gespeichert');
}
/* Alle, die auf das Transferfenster warten, je Person einmal: aus der geladenen Sitzung, sonst aus der Liste der Nacht */
function smTransferListe(){
  const l = ui.sm?.data && !ui.sm.data.demo && ui.smUeb ? ui.smUeb.flatMap(x => x.sx.extra.map(y => ({smId: y.sm.smId, name: `${y.sm.nachname} ${y.sm.vorname}`, team: x.t.name})))
    : (src?.nacht?.gut?.ergebnis?.teams || []).flatMap(t => t.punkte.filter(p => NACHT_EXTRA.includes(p.art)).map(p => ({smId: p.smId, name: p.name, team: t.name})));
  const o = new Map(); l.filter(p => p.smId && smTransfer(p.smId)).forEach(p => { const a = o.get(String(p.smId)); if (a) a.team += ', ' + p.team; else o.set(String(p.smId), {...p}); });
  return [...o.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
function smTransferHTML(){
  const l = smTransferListe(), anm = src?.nacht?.gut?.ergebnis?.transfer?.anmeldungen || 0, f = smFenster(), feld = k => `<input type="date" style="width:auto" value="${esc(f[k])}" onchange="smFensterSetzen('${k}',this.value)">`;
  if (!l.length && !anm && !(src?.nacht || ui.sm?.data)) return '';
  const satz = f.stand === 'zu' ? `Öffnet in ${f.bisAuf} ${f.bisAuf === 1 ? 'Tag' : 'Tagen'}.` : f.stand === 'offen' ? `<b class="neg">Ist offen, noch ${f.bisZu + 1} ${f.bisZu ? 'Tage' : 'Tag'}.</b>` : '<b class="neg">Ist vorbei. Bitte das nächste Fenster eintragen.</b>';
  return `<h3 style="margin-top:14px">Warten auf das Transferfenster <small class="hint">${l.length + anm}</small></h3>
    <div class="toolbar" style="flex-wrap:wrap;margin:0 0 6px"><label>Fenster von ${feld('von')}</label><label>bis ${feld('bis')}</label><span class="hint">${satz}</span></div>
    ${l.length ? `<p style="margin:0 0 6px">${l.map(p => `${esc(p.name)} <span class="muted">(${esc(p.team)})</span>`).join(', ')}</p>` : ''}
    ${anm ? `<p style="margin:0 0 6px"><a data-act="nav" data-v="anmeldungen">${anm} ${anm === 1 ? 'Neuanmeldung kommt' : 'Neuanmeldungen kommen'} von einem anderen Verein ›</a></p>` : ''}
    <p class="hint">Bei der Person «Wartet auf Transfer» drücken. Die Mail kommt eine Woche vor dem Öffnen, am ersten Tag, danach jede Woche und kurz vor Schluss. Wer transferiert ist, verschwindet nach dem nächsten Import aus Club Corner von selber.</p>`;
}
function smSchnupperSetzen(id, neu){ smAuf(id); const a = D.einstellungen.smSchnuppert ||= {}; if (neu) a[id] = {...a[id], ...neu}; else delete a[id]; persist(); render(); }
const smSchnupperSeit = (id, seit) => { if (/^\d{4}-\d\d-\d\d$/.test(seit)) smSchnupperSetzen(id, {seit}); };
/* Vermutlich die gleiche Person (zweiter Vorname, Doppelname, Schreibfehler): nur ein Vorschlag, bestätigt wird mit einem Klick.
   Gleiche Regel wie aehnlich() und vermute() in supabase/functions/abgleich/vergleich.ts, immer beide ändern. */
const smWorte = (...l) => l.flatMap(x => String(x || '').split(/[\s-]+/)).map(ccNorm).filter(w => w.length > 1);
function smAehnlich(m, p){
  const v = smWorte(m.vorname), n = smWorte(m.nachname), a = smWorte(p.vorname, p.nachname), pv = smWorte(p.vorname);
  const vor = v.find(w => a.includes(w) || pv.some(x => w.length > 3 && x.length > 3 && w.slice(0, 4) === x.slice(0, 4))), nach = n.some(w => w !== vor && a.includes(w));
  return !!(vor && nach) || !!(smDat(m.geburtstag) && smDat(m.geburtstag) === smDat(p.geburtstag) && (vor || nach));
}
/* Wer ist wer über alle Teams: fest = sicher erkannt (Nummer, gemerkte ID, Name und Geburtstag), vermutet = Vorschlag. Beides ccId -> Person in Sportmember */
function smZuordnung(d){
  const c = ui.smZu; if (c?.d === d && c.rows === ui.foRows && c.v === (D.einstellungen.smVerschieden || []).length) return c;
  const nr = p => String(p.mitgliedNr || '').trim(), key = p => ccNorm(p.nachname) + '|' + ccNorm(p.vorname), fest = new Map(), weg = new Set(), vermutet = new Map(), v = D.einstellungen.smVerschieden || [];
  const nimm = (m, p) => { if (p && !weg.has(p.smId) && !fest.has(String(m.ccId))) { fest.set(String(m.ccId), p); weg.add(p.smId); } };
  const nachNr = new Map(d.personen.filter(nr).map(p => [nr(p), p])), offen = d.personen.filter(p => !ui.foMap.has(nr(p))), nachId = new Map(offen.map(p => [Number(p.smId), p])), nachName = new Map();
  offen.forEach(p => nachName.set(key(p), [...(nachName.get(key(p)) || []), p]));
  ui.foRows.forEach(m => nimm(m, nachNr.get(String(m.ccId)))); ui.foRows.forEach(m => { if (m.smId) nimm(m, nachId.get(Number(m.smId))); });
  ui.foRows.forEach(m => nimm(m, (nachName.get(key(m)) || []).find(p => !weg.has(p.smId) && (!smDat(p.geburtstag) || !smDat(m.geburtstag) || smDat(p.geburtstag) === smDat(m.geburtstag)))));
  ui.foRows.filter(m => m.spieler && !fest.has(String(m.ccId)) && (m.appTeams || []).some(t => teamSys(t, 'sm') === true)).forEach(m => {
    const l = offen.filter(p => !weg.has(p.smId) && !v.includes(`${m.ccId}|${p.smId}`) && smAehnlich(m, p)), g = smDat(m.geburtstag), p = l.find(q => g && smDat(q.geburtstag) === g) || l[0];
    if (p) { vermutet.set(String(m.ccId), p); weg.add(p.smId); } });
  return ui.smZu = {d, rows: ui.foRows, v: v.length, fest, vermutet};
}
/* Wer die Mail zum Abgleich bekommt: einstellungen.smMail, ohne Auswahl nur die Geschäftsstelle (gleich wie mail() in der Function abgleich) */
const nachtMailAn = () => { const w = D.einstellungen.smMail; return (src.nacht?.mail || []).filter(b => Array.isArray(w) ? w.includes(b.email.toLowerCase()) : b.rolle === 'geschaeftsstelle').map(b => b.email.toLowerCase()); };
function nachtMailSetzen(email, an){ D.einstellungen.smMail = [...new Set([...nachtMailAn().filter(x => x !== email), ...(an ? [email] : [])])]; persist(); render(); }
const smGleichZeile = (name, hinweis, ccId, smId) => `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:4px 0"><span>${esc(name)} <span class="muted">${esc(hinweis)}</span></span><button class="btn sm pri" data-act="smGleich" data-id="${esc(ccId + '|' + smId)}">Gleiche Person</button><button class="btn sm" data-act="smAnders" data-id="${esc(ccId + '|' + smId)}">Andere Person</button></div>`;
/* Klick auf «Gleiche Person» merkt die Sportmember-ID, «Andere Person» merkt das Paar als verschieden */
async function smGleichSetzen(id, gleich){
  const [ccId, smId] = id.split('|');
  if (gleich) {
    try { const r = await sb(`mitglieder?ccId=eq.${encodeURIComponent(ccId)}`, {method: 'PATCH', headers: {Prefer: 'return=representation'}, body: JSON.stringify({smId: +smId})}); if (!r?.length) throw new Error('Mitglied nicht gefunden'); }
    catch(e){ return toast('Nicht gespeichert: ' + e.message); }
    const m = ui.foMap?.get(ccId); if (m) m.smId = +smId;
  } else { const v = D.einstellungen.smVerschieden ||= []; if (!v.includes(id)) v.push(id); persist(); }
  ui.smZu = null;
  // Liste der letzten Nacht gleich anpassen, der nächste Lauf rechnet neu
  (src.nacht?.gut?.ergebnis?.teams || []).forEach(t => t.punkte.forEach(p => { if (p.art === 'gleich' && `${p.nr}|${p.smId}` === id) { p.art = gleich ? 'nummer' : 'neu'; delete p.hinweis; } }));
  toast(gleich ? 'Gemerkt. Jetzt fehlt nur noch die Mitgliedsnummer' : 'Gemerkt als andere Person'); render();
}
function nachtHTML(){
  if (src?.nacht) tsAnmLaden();
  const n = src?.nacht; if (!n || (ui.sm?.data && !ui.sm.data.demo)) return '';   // frisch geladen: dann gilt der Abgleich darunter
  const wann = z => new Date(z).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}), g = n.gut, e = g?.ergebnis || {}, teams = e.teams || [];
  const was = t => t.hinweis ? `<span class="muted">${esc(t.hinweis)}</span>` : NACHT_ART.map(([a, titel, rot]) => { const l = t.punkte.filter(p => a === 'zuviel' ? NACHT_EXTRA.includes(p.art) : a === 'neu' ? ['neu', 'anderswo'].includes(p.art) : p.art === a && a !== 'angemeldet'); if (a === 'neu' && l.length) return `<div><b class="${l.some(nachtZaehlt) ? 'neg' : ''}">${titel}:</b>${l.map(p => { const o = anderswo(p.nr); return `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:4px 0"><span>${esc(p.name)}${p.hinweis ? ` <span class="muted">(${esc(p.hinweis)})</span>` : ''}</span>${o ? anderswoTag(p.nr, o) : anderswoKnopf(p.nr)}</div>`; }).join('')}</div>`; if (a === 'zuviel' && l.length && l.every(p => p.smId)) return `<div><b class="${l.some(nachtZaehlt) ? 'neg' : ''}">In Sportmember, nicht in Club Corner:</b>${smGruppeLetzt(l).map(p => smSchnupperZeile(p.name, p.smId, t.id, p.hinweis, p.art)).join('')}</div>`; return !l.length ? '' : a === 'gleich' ? `<div><b>${titel}:</b>${l.map(p => smGleichZeile(p.name, p.hinweis, p.nr, p.smId)).join('')}</div>` : `<div><b class="${rot ? 'neg' : ''}">${titel}:</b> ${l.map(p => esc(p.name) + (p.hinweis ? ` <span class="muted">(${esc(p.hinweis)})</span>` : '')).join(', ')}</div>`; }).join('') || '<span class="tag pau">alles ok</span>';
  const an = nachtMailAn(), mail = n.mail?.length ? `<details class="hint" style="margin-top:6px"><summary style="cursor:pointer">Mail bei neuen Punkten an: ${an.map(esc).join(', ') || 'niemand'}</summary><div style="display:flex;flex-direction:column;gap:6px;margin:8px 0">${n.mail.map(b => { const m = b.email.toLowerCase(); return `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" ${an.includes(m) ? 'checked' : ''} onchange="nachtMailSetzen(this.value,this.checked)" value="${esc(m)}"> ${esc(b.email)}${idx.p[b.personId] ? ` (${esc(pname(idx.p[b.personId]))})` : ''}</label>`; }).join('')}</div></details>` : '';
  const tage = e.ccStand ? Math.floor((new Date(g.zeit) - new Date(e.ccStand)) / 864e5) : null;
  const schn = teams.some(t => t.punkte.some(p => ['zuviel', 'schnuppert'].includes(p.art) && p.smId)) ? smSchnupperTextHTML() : '';
  return `<h3 style="margin-top:14px">Abgleich von heute Nacht <small class="hint">${g ? `${g.offen} zu tun, Stand ${esc(wann(g.zeit))}` : ''}</small></h3>
    ${n.ok ? '' : `<div class="notice warn">Der letzte Lauf (${esc(wann(n.zeit))}) hat nicht geklappt: ${esc(n.fehler)}.${g ? ' Unten steht der letzte gute Stand.' : ''}</div>`}
    ${tage > 7 ? `<p class="hint"><span class="tag red">Club Corner ist ${tage} Tage alt</span> Neue und ausgetretene Mitglieder fehlen darum im Abgleich.</p>` : ''}
    ${e.unbekannt?.length ? `<p class="hint"><span class="tag eins">Ohne App-Team</span> ${e.unbekannt.map(esc).join(', ')}. <a data-act="tmOeffnen">Team-Zuordnung ›</a></p>` : ''}
    ${teams.length ? `<div class="tw"><table><thead><tr><th class="ns">Team</th><th class="ns n">Zu tun</th><th class="ns">Was</th></tr></thead><tbody>
    ${teams.map(t => `<tr><td><b>${esc(t.name)}</b></td><td class="n">${t.punkte.filter(nachtZaehlt).length ? `<b>${t.punkte.filter(nachtZaehlt).length}</b>` : '<span class="muted">0</span>'}</td><td style="white-space:normal">${was(t)}</td></tr>`).join('')}</tbody></table></div>
    <p class="hint">Der Server vergleicht jede Nacht. Zum Erledigen oben «Sportmember jetzt neu laden» drücken, dann «Alle Teams auf einmal importieren».</p>` : ''}${schn}${mail}`;
}
/* Alter des Abgleichs in Stunden, ab 24 rot. Es zählt der neuere Stand: hier geladen oder letzter guter Lauf in der Nacht */
function smAlterHTML(){
  const l = [D.einstellungen.smStand, src?.nacht?.gut?.zeit].map(x => Date.parse(x || '')).filter(Boolean); if (!l.length) return '';
  const t = Math.max(...l), h = Math.max(0, Math.floor((Date.now() - t) / 36e5));
  return ` · zuletzt abgeglichen <b class="${h >= 24 ? 'neg' : ''}" title="${esc(new Date(t).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}))}">vor ${h ? h : 'weniger als 1'} Std.</b>`;
}
setInterval(() => { const e = $('#smAlter'); if (e) e.innerHTML = smAlterHTML(); }, 60000);
function smCard(){
  const s = ui.sm || {}, d = s.data && !s.data.demo ? s.data : null, z = d?.zusammenfassung;
  const offen = d ? smTeamsOffen(d).length : 0;
  return `<h2>Sportmember <small>Teams und Mitglieder, nur lesen</small></h2>
    <p class="hint">Die App lädt Sportmember nach jedem ZIP-Import (Alles aus Club Corner holen) automatisch und hält fest, wer in welchem Team steht. Das zeigt die Team-Seite, Mitglieder und der Mitglieder-Abgleich in Grün und Rot. Gespeichert werden nur die Team-Kürzel und die Sportmember-ID, keine Kontaktdaten.</p>
    <div class="toolbar" style="flex-wrap:wrap"><button class="btn blau" data-act="smLaden" ${s.laden ? 'disabled' : ''}>${s.laden ? 'Lädt …' : '↻ Sportmember jetzt neu laden'}</button>
      <span class="muted">${d ? `Geladen: ${z.teams} Teams, ${z.personen} Personen` : 'In dieser Sitzung noch nicht geladen'}<span id="smAlter">${smAlterHTML()}</span></span></div>
    ${smFehlerHTML(s)}
    ${d?.fehler?.length ? `<p class="hint"><span class="tag red">${d.fehler.length} Teams nicht lesbar</span></p>` : ''}
    ${offen ? `<div class="notice warn" style="margin-top:10px">${offen === 1 ? '1 Sportmember-Team ist' : offen + ' Sportmember-Teams sind'} noch keinem App-Team zugeordnet. <button class="btn sm" data-act="tmOeffnen">Team-Zuordnung</button></div>` : ''}
    <datalist id="smVereine">${[...new Set(Object.values(D.einstellungen.smGruppe || {}).map(g => g.verein).filter(Boolean))].sort().map(v => `<option value="${esc(v)}">`).join('')}</datalist>
    ${(u => smTransferHTML() + nachtHTML() + u)(istAdmin() ? smUebersicht() : '')}
    <p class="hint" style="margin-top:10px">Personen und Notizen pro Team: <a data-act="nav" data-v="sportmember">Sportmember-Teams</a> · Wer wo fehlt: <a data-act="nav" data-v="mitgliederabgleich">Mitglieder-Abgleich</a></p>`;
}
function smCsv(){
  const a = smAbgleich(); if (!a) return;
  const z = [['Liste', 'Name', 'Vorname', 'Geburtstag', 'CC-PersonID', 'Sportmember-ID', 'Teams CC', 'Teams Sportmember', 'Hinweis']];
  const ms = x => x.ms.map(m => m.team).join(', ');
  a.nurCc.forEach(c => z.push(['Nur in Club Corner', c.nachname, c.vorname, smDatTxt(c.geburtstag), c.ccId, '', [...c.teams].join(', '), '', '']));
  a.nurSm.forEach(x => z.push(['Nur in Sportmember', x.p.nachname, x.p.vorname, smDatTxt(x.p.geburtstag), '', x.p.smId, '', ms(x), '']));
  a.teamDiff.forEach(x => z.push(['Team verschieden', x.p.nachname, x.p.vorname, smDatTxt(x.p.geburtstag), x.c.ccId, x.p.smId, [...x.c.teams].join(', '), ms(x), `fehlt in SM: ${x.fehltSm.join(', ')}; fehlt in CC: ${x.fehltCc.join(', ')}`]));
  a.datenDiff.forEach(x => z.push(['Daten verschieden', x.p.nachname, x.p.vorname, smDatTxt(x.p.geburtstag), x.c.ccId, x.p.smId, '', '', x.df.map(f => `${f[0]}: CC ${f[1]} / SM ${f[2]}`).join('; ')]));
  a.unsicher.forEach(x => z.push(['Unsicher', x.p.nachname, x.p.vorname, smDatTxt(x.p.geburtstag), x.c.ccId, x.p.smId, '', ms(x), `gleiche E-Mail wie ${x.c.nachname} ${x.c.vorname}`]));
  const csv = '﻿' + z.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const u = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})), l = document.createElement('a');
  l.href = u; l.download = `Abgleich_Sportmember_ClubCorner_${new Date().toISOString().slice(0, 10)}.csv`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
}
const SM_AUS = '__aus';   // einstellungen.smTeams[id] = SM_AUS: Team im Abgleich ausnehmen
function smTeamSetzen(id, wert){ const t = ui.sm?.data?.teams?.find(x => String(x.smTeamId) === String(id)); if (t) tmM(tmSid()).smNamen[String(id)] = t.name; tmSet(tmSid(), 'sm', String(id), wert || ''); }

/* Mitglieder-Abgleich (Variante A, Spezifikation https://claude.ai/artifact/TNhX4UuMttgSeQQDJvLWAu):
   eine Zeile pro Mitglied, Spalten Club Corner / Sportmember / FCF Staff, ein Hauptstatus, Detail beim Klick.
   Quellen: Club-Corner-Mitgliederverzeichnis (CSV, nur im Browser), Sportmember (Function, ui.sm.data), App-Personen.
   Nichts wird gespeichert ausser der Team-Zuordnung (einstellungen.smTeams). Nur Admin. */
const smDaten = () => ui.sm?.data || null;
const MA_STATUS = [
  ['unsicher', 'Unsicher', 'eins', 'Zuordnung nur über Name oder E-Mail: prüfen'],
  ['fehltSm', 'Fehlt in Sportmember', 'red', 'Ins Sportmember-Team einladen oder in Club Corner abmelden'],
  ['fehltCc', 'Fehlt in Club Corner', 'red', 'Neuanmeldung prüfen, sonst aus dem Sportmember-Team entfernen'],
  ['team', 'Team verschieden', 'red', 'Team in Club Corner oder Sportmember korrigieren'],
  ['rolle', 'Rolle verschieden', 'eins', 'Trainer-Rolle in Club Corner oder Sportmember korrigieren'],
  ['daten', 'Daten verschieden', 'eins', 'Sportmember nach Club Corner nachführen'],
  ['app', 'Staff fehlt in App', 'eins', 'Club-Corner-Import in FCF Staff ausführen'],
  ['ok', 'Alles ok', 'pau', ''],
];
const MA_ST = Object.fromEntries(MA_STATUS.map(s => [s[0], s]));
const SM_STAFF = ['trainer', 'assistenz', 'teamleiter'];
/* Team-Flags: pro Mitglied und Team, ob es in Club Corner, Sportmember und in der NDS (J+S) steht.
   NDS = Teilnehmende aus der Tabelle anwesenheit (NDS-Import) und Leiter mit importierten Einheiten, aktuelle Saison.
   Club-Corner-Team -> App-Team: einstellungen.ccAppTeams, sonst Vorschlag über den Namen. */
const maTn = x => String(x || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/junioren|juniorinnen/g, 'jun').replace(/[^a-z0-9]/g, '');
