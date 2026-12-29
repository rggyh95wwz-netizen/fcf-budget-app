"use strict";
/* ===== Mitglieder: zentrale Liste mit Foto (Etappe 1, PR 80) =====
   Eine Zeile pro Mensch in «mitglieder», Schlüssel Club-Corner-PersonID (ccId). Nachgeführt bei jedem
   Club-Corner-Import (Mitgliederverzeichnis). Foto einmal pro ccId im privaten Bucket «fotos».
   Neue oder geänderte Fotos: Importe › Alles aus Club Corner holen (Lesezeichen lädt ZIP). Einzeln: Club Corner öffnen, Bild kopieren, ⌘V. Nur Admin und Geschäftsstelle. */
const MG_CC = 'https://www.clubcorner.ch/vereine/1784/mitgliederverzeichnis';
const mgDarf = () => src?.kind === 'sb' && (istAdmin() || istGS());
const mgGebTxt = g => { const m = String(g || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };
const mgJahr = g => String(g || '').slice(0, 4);
/* Link ins Club-Corner-Mitgliederverzeichnis, gefiltert auf Nachname und Geburtsdatum (auch abgemeldete) */
const mgCcLink = m => { const q = (k, v) => `mitgliederverzeichnis_search%5B${k}%5D=${encodeURIComponent(v)}`, g = mgGebTxt(m.geburtstag);
  return `${MG_CC}?${[q('spieler_ohne_teamzugehoerigkeiten', 0), q('spieler_ohne_abmelden_markierte', 0), q('name_vorname', m.nachname), q('geburtstag_von', g), q('geburtstag_bis', g)].join('&')}&commit=Filtern`; };
/* Foto direkt in Club Corner (bekannt, sobald das Lesezeichen gelaufen ist) */
const mgCcBild = m => m.ccFoto ? `https://www.clubcorner.ch/azure_blob_private?cn=fotos&fp=${encodeURIComponent(m.ccFoto)}&v=${m.ccFotoV || ''}` : '';
/* Sportmember kennt keinen Link auf eine einzelne Person, darum die Startseite */
const MG_SM = 'https://www.sportmember.ch/';
/* In der App von Hand geändert, seit das Foto zuletzt aus Club Corner geholt wurde (ZIP setzt ccFotoAm und fotoAm fast gleichzeitig) */
const mgNurApp = m => !!(m.foto && m.ccFoto && m.fotoAm && m.ccFotoAm && new Date(m.fotoAm) - new Date(m.ccFotoAm) > 60e3);
const mgBasis = rows => rows.reduce((a, m) => !a || m.erstImport < a ? m.erstImport : a, '');
const mgNeu = (m, basis) => basis && new Date(m.erstImport) - new Date(basis) > 3600e3;
/* Warum ein Foto geholt werden soll ('' = nicht nötig) */
function mgGrund(m, basis){
  if (!m.aktiv) return '';
  if (m.ccFotoV && m.fotoV && m.ccFotoV !== m.fotoV) return m.foto ? 'neues Foto in Club Corner' : 'Foto in Club Corner';
  if (m.foto) return '';
  if (mgNeu(m, basis)) return 'neu im Export ' + new Date(m.erstImport).toLocaleDateString('de-CH', {day: 'numeric', month: 'numeric'});
  if (m.spielerSeit) return 'neu Spieler aktiv';
  return '';
}
const mgRollen = m => [m.spieler ? ['Spieler/in', ''] : null, m.trainer ? ['Trainer/in', 'ein'] : null, m.funktionaer ? ['Funktionär/in', 'vio'] : null, m.schiri ? ['Schiri', 'ein'] : null].filter(Boolean);
const mgPerson = m => D.personen.find(p => p.ccId && String(p.ccId) === String(m.ccId));

async function mgLaden(neu = false){
  if (!mgDarf() || ui.mgLaedt || (ui.mgRows && !neu)) return;
  ui.mgLaedt = true;
  try { const out = []; for (let o = 0; ; o += 1000) { const r = await sb('mitglieder?select=*&order=nachname,vorname', {headers: {Range: `${o}-${o + 999}`, 'Range-Unit': 'items'}}); out.push(...r); if (r.length < 1000) break; }
    ui.mgRows = out; ui.mgFehler = ''; mgAppTeamsNachfuehren(); }
  catch(e){ ui.mgRows = []; ui.mgFehler = /mitglieder|relation|schema cache/i.test(e.message) ? 'Die Tabelle «mitglieder» fehlt noch (supabase/mitglieder.sql).' : e.message; }
  ui.mgLaedt = false; if (ui.view === 'mitglieder') render();
}
/* Signierte Bild-Adressen für die sichtbaren Fotos, gesammelt in einem Aufruf */
async function mgUrls(liste){
  const urls = ui.mgUrls ||= {}, fehlt = liste.filter(m => m.foto && !urls[m.foto]).map(m => m.foto).slice(0, 300);
  if (!fehlt.length || ui.mgSigniert) return;
  ui.mgSigniert = true;
  try { const r = await sbStorage('POST', 'object/sign/fotos', JSON.stringify({expiresIn: 3600, paths: fehlt}), {'Content-Type': 'application/json'});
    (r || []).forEach(x => { if (x.signedURL) urls[x.path] = sbCfg().url + '/storage/v1' + x.signedURL; else urls[x.path] = '-'; }); }
  catch(e){ fehlt.forEach(p => { urls[p] = '-'; }); }
  ui.mgSigniert = false; foNeuZeichnen();
}
const mgBild = (m, gr = 36) => { const u = m.foto && ui.mgUrls?.[m.foto];
  return u && u !== '-' ? `<img class="mgfoto" src="${esc(u)}" alt="" style="width:${gr}px;height:${gr}px">` : `<span class="mgfoto leer" style="width:${gr}px;height:${gr}px;font-size:${Math.round(gr / 2.6)}px">${m.foto ? '…' : '📷'}</span>`; };

/* Beim Club-Corner-Import: Liste nachführen. Gleiche Spalten in jeder Zeile (PostgREST nimmt die Spalten der ersten Zeile). */
async function mgSync(liste, zeit){
  if (src?.kind !== 'sb' || !liste?.length || !mgDarf()) return;
  try {
    const alt = new Map(); for (let o = 0; ; o += 1000) { const r = await sb('mitglieder?select=ccId,spieler,spielerSeit,zuletztImport', {headers: {Range: `${o}-${o + 999}`, 'Range-Unit': 'items'}}); r.forEach(x => alt.set(String(x.ccId), x)); if (r.length < 1000) break; }
    const rows = liste.map(c => { const a = alt.get(String(c.ccId)), sp = !!c.spieler;
      return {ccId: String(c.ccId), nachname: c.nachname || '', vorname: c.vorname || '', geburtstag: c.geburtstag || '', teams: [...(c.teams || [])], spieler: sp, trainer: !!c.trainer, funktionaer: !!c.funktionaer, schiri: !!c.schiri, aktiv: true, zuletztImport: zeit,
        spielerSeit: !sp ? null : a?.spielerSeit || (a && a.zuletztImport && !a.spieler ? zeit : null), geaendert: zeit}; });
    rows.forEach(r => { r.appTeams = mgAppTeams(r.teams); });
    try { for (let i = 0; i < rows.length; i += 500) await sbUpsert('mitglieder', rows.slice(i, i + 500), ['ccId']); }
    catch(e){ if (!/appTeams/.test(e.message)) throw e; rows.forEach(r => delete r.appTeams); for (let i = 0; i < rows.length; i += 500) await sbUpsert('mitglieder', rows.slice(i, i + 500), ['ccId']); }   // Spalte fehlt noch (mitglieder_trainer.sql)
    await sb(`mitglieder?zuletztImport=lt.${encodeURIComponent(zeit)}&aktiv=is.true`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify({aktiv: false, geaendert: zeit})});
    await sb(`mitglieder?zuletztImport=is.null&aktiv=is.true`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify({aktiv: false, geaendert: zeit})});
    ui.mgRows = null; mgLaden(true); ui.foRows = null; tmMerkCc(rows); bwSync(); mgSystemeNachfuehren(); anmPersonId(rows);
  } catch(e){ if (!/mitglieder|relation|schema cache/i.test(e.message)) toast('Mitgliederliste nicht nachgeführt: ' + e.message); }
}

/* Foto verkleinern (max. 800 px lange Seite, JPEG) und speichern */
async function mgFotoSpeichern(ccId, blob){
  const m = ui.mgRows?.find(x => String(x.ccId) === String(ccId)); if (!m) return;
  const melden = (t, ok) => { toast(t); const el = $('#dlg').open && $('#mgFaStand'); if (el) { el.textContent = t; el.style.color = ok === false ? 'var(--accent)' : ok ? 'var(--ok)' : ''; } };   // Toast liegt hinter dem offenen Fenster
  if (!/^image\//.test(blob.type || '')) return melden('Das ist kein Bild. In Club Corner Rechtsklick aufs Foto, «Bild kopieren».', false);
  melden('Foto wird gespeichert …');
  try { await mgFotoHoch(m, blob); ui.mgAktiv = null; melden(`Foto von ${m.vorname} ${m.nachname} gespeichert`, true); render(); }
  catch(e){ melden('Foto nicht gespeichert: ' + e.message, false); }
}
/* «Foto ändern»: Original in Club Corner, dann Sportmember, freiwillig sofort in der App */
function mgFotoAendern(ccId){
  const m = ui.mgRows?.find(x => String(x.ccId) === String(ccId)); if (!m) return;
  ui.mgAktiv = null;
  const name = `${m.vorname} ${m.nachname}`, sm = Array.isArray(m.smTeams) ? m.smTeams.map(t => idx.t[t]?.name || t) : null;
  const schritt = (n, titel, text, knopf) => `<div class="mgfa"><b class="mgfanr">${n}</b><div><b>${titel}</b><p class="hint" style="margin:2px 0 8px">${text}</p>${knopf}</div></div>`;
  dialog(`Foto ändern: ${name}`, `<div class="notice"><b>Warum in Club Corner?</b><br>Dort liegt das Original. Änderst du es nur in der App, bleibt in Club Corner das alte Foto.</div>
    ${schritt(1, 'In Club Corner ändern', `Öffnet die Mitgliederliste, gefiltert auf ${esc(name)}. Dort das neue Foto hochladen.`, `<a class="btn pri" style="text-decoration:none;display:inline-block" href="${esc(mgCcLink(m))}" target="_blank" rel="noopener">In Club Corner öffnen ↗</a>`)}
    ${schritt(2, 'In Sportmember ändern', `${sm?.length ? `Team ${esc(sm.join(', '))}: ` : sm ? 'Beim letzten Abgleich nicht in Sportmember gefunden. Falls doch: ' : ''}Team öffnen › Mitglieder › ${esc(name)} bearbeiten › Bild hochladen.`, `<a class="btn" style="text-decoration:none;display:inline-block" href="${MG_SM}" target="_blank" rel="noopener">Sportmember öffnen ↗</a>`)}
    ${schritt(3, 'Sofort auch in der App zeigen <span class="tag">freiwillig</span>', 'Dasselbe Foto hier wählen oder mit ⌘V (Ctrl+V) einfügen. Sonst erscheint es erst, wenn das nächste Mal alles aus Club Corner geholt wird.', `<label class="btn" style="cursor:pointer;display:inline-block">Foto wählen …<input type="file" accept="image/*" data-mgdatei="${esc(m.ccId)}" hidden></label><div id="mgFaStand" class="hint" role="status" style="margin-top:6px"></div>`)}`,
    '<button class="btn" value="cancel">Fertig</button>');
}
/* Bild verkleinern (max. 800 px, JPEG), in «fotos» speichern, Zeile nachführen. extra: z.B. Club-Corner-Stand aus dem ZIP */
async function mgFotoHoch(m, blob, extra = {}){
  const bild = await createImageBitmap(blob), f = Math.min(1, 800 / Math.max(bild.width, bild.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(bild.width * f); cv.height = Math.round(bild.height * f);
  const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bild, 0, 0, cv.width, cv.height);
  const jpg = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.86));
  const pfad = `${m.ccId}.jpg`;
  await sbStorage('POST', `object/fotos/${pfad}`, jpg, {'Content-Type': 'image/jpeg', 'x-upsert': 'true'});
  const neu = {foto: pfad, fotoV: extra.ccFotoV || m.ccFotoV || null, fotoAm: new Date().toISOString(), fotoVon: src.user, geaendert: new Date().toISOString(), ...extra};
  await sb(`mitglieder?ccId=eq.${encodeURIComponent(m.ccId)}`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify(neu)});
  Object.assign(m, neu); if (ui.mgUrls) delete ui.mgUrls[pfad];
}
/* ZIP aus dem Lesezeichen «FCF: Club Corner holen» (ohne Kompression): dazu mv/tr/fk.csv, fcf.json = [[Name, Geburtsdatum, fp, v, Datei], …] */
function mgZipLesen(buf){
  const u = new Uint8Array(buf), dv = new DataView(buf), out = {};
  let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('keine gültige ZIP-Datei');
  let n = dv.getUint16(e + 10, true), o = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const meth = dv.getUint16(o + 10, true), cs = dv.getUint32(o + 20, true), nl = dv.getUint16(o + 28, true), xl = dv.getUint16(o + 30, true), cl = dv.getUint16(o + 32, true), lo = dv.getUint32(o + 42, true);
    const name = new TextDecoder().decode(u.subarray(o + 46, o + 46 + nl)), st = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    if (meth === 0) out[name] = u.subarray(st, st + cs); o += 46 + nl + xl + cl;
  }
  return out;
}
async function mgZipImport(file, wieder = false){
  if (!ui.mgRows) await mgLaden(true);
  let z, l; try { z = mgZipLesen(await file.arrayBuffer()); l = z['fcf.json'] ? JSON.parse(new TextDecoder().decode(z['fcf.json'])) : []; } catch(e){ return toast('ZIP nicht lesbar: ' + e.message); }
  // CSV-Exporte aus dem Lesezeichen (mv/tr/fk.csv) gehen in den normalen Club Corner Import (Abgleich mit Häkchen wie bisher).
  // Fotos von neuen Mitgliedern werden nach «Übernehmen» nochmals zugeordnet (ui.mgZipWart).
  const csv = Object.keys(z).filter(n => /\.csv$/i.test(n));
  if (csv.length && !wieder) {
    if (src?.kind === 'sb' && src.mfaSperre) toast('CSV nicht importiert: zuerst oben mit 🔒 freischalten, dann das ZIP nochmals hochladen');
    else { ui.mgZipWart = file; await ccLaden(csv.map(n => new File([z[n]], n, {type: 'text/csv'}))).catch(e => toast('Import fehlgeschlagen: ' + e.message)); }
  }
  if (!l.length) { ui.mgZipErg = {n: 0, ok: 0, gleich: 0, fehler: 0, fehlt: [], csv: csv.length, zeit: new Date().toISOString()}; return render(); }
  const rows = ui.mgRows || [], key = (n, g) => ccNorm(n) + '|' + g, map = new Map(rows.map(m => [key(m.nachname + m.vorname, mgGebTxt(m.geburtstag)), m]));
  let ok = 0, gleich = 0, ohne = 0, fehler = 0; const fehlt = [];
  ui.mgLauf = {n: l.length, i: 0}; render();
  for (const [n, g, fp, v, datei] of l) {
    ui.mgLauf.i++; if (ui.mgLauf.i % 10 === 0) render();
    const m = map.get(key(n, g)), vv = Number(v) || null;
    if (!m) { ohne++; fehlt.push(`${n} ${g}`); continue; }
    if (m.foto && vv && m.fotoV === vv) { gleich++; continue; }
    const b = z[datei]; if (!b?.length) { fehler++; continue; }
    try { await mgFotoHoch(m, new Blob([b], {type: 'image/jpeg'}), {ccFoto: fp || null, ccFotoV: vv, ccFotoAm: new Date().toISOString(), fotoV: vv}); ok++; }
    catch(e){ fehler++; }
  }
  ui.mgLauf = null; ui.mgUrls = {}; ui.mgZipErg = {n: l.length, ok, gleich, fehler, fehlt, csv: csv.length, zeit: new Date().toISOString()}; render();
  toast(`${ok} Fotos gespeichert`);
}
async function mgFotoLoeschen(ccId){
  const m = ui.mgRows?.find(x => String(x.ccId) === String(ccId)); if (!m?.foto) return;
  if (!await frage(`Foto von ${m.vorname} ${m.nachname} löschen?`, 'Löschen', true)) return;
  try { await sbStorage('DELETE', 'object/fotos', JSON.stringify({prefixes: [m.foto]}), {'Content-Type': 'application/json'});
    await sb(`mitglieder?ccId=eq.${encodeURIComponent(m.ccId)}`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify({foto: null, fotoV: null, fotoAm: null, fotoVon: null})});
    Object.assign(m, {foto: null, fotoV: null, fotoAm: null, fotoVon: null}); toast('Foto gelöscht'); render(); }
  catch(e){ toast('Nicht gelöscht: ' + e.message); }
}

/* Lesezeichen «FCF: Club Corner holen» (Importe): holt auf clubcorner.ch (eigenes Login) die CSV-Exporte mv/tr/fk und liest alle Seiten des Mitgliederverzeichnisses,
   holt nur Fotos, die seit dem letzten Lauf neu oder geändert sind (gemerkt in localStorage von clubcorner.ch, Schlüssel fp|v),
   und speichert sie als ZIP. Ausserhalb von Club Corner öffnet es das Mitgliederverzeichnis. Schickt nichts weg. */
const MG_LESEZEICHEN_ZIP = `javascript:(async()=>{const K='fcfFotos1';let A=[];try{A=JSON.parse(localStorage.getItem(K)||'[]')}catch(e){}const alt=new Set(A);const d=document.createElement('div');d.style='position:fixed;top:12px;right:12px;z-index:99999;background:#d0021b;color:#fff;padding:12px 16px;border-radius:8px;font:15px sans-serif';document.body.append(d);const MV='https://www.clubcorner.ch/vereine/1784/mitgliederverzeichnis';if(!/(^|\\.)clubcorner\\.ch$/.test(location.hostname)){d.remove();if(!window.open(MV,'_blank'))location.href=MV;return;}const pg=u=>{try{return +new URL(u,MV).searchParams.get('page')||0}catch(e){return 0}};const lies=async p=>{const u=new URL(MV);if(p>1)u.searchParams.set('page',p);const t=await (await fetch(u.href,{credentials:'include'})).text();return new DOMParser().parseFromString(t,'text/html');};d.textContent='FCF: lese Seite 1';let D1;try{D1=await lies(1);}catch(e){}if(!D1||!D1.querySelector('[name^="mitgliederverzeichnis_search"]')){d.remove();alert('Club Corner liefert das Mitgliederverzeichnis nicht. Bitte zuerst in Club Corner anmelden und das Lesezeichen nochmals klicken.');location.href=MV;return;}const M=Math.max(1,...[...D1.querySelectorAll('a[href*="page="]')].map(a=>pg(a.getAttribute('href'))));const I=[...D1.querySelectorAll('img[src*="cn=fotos"]')];for(let p=2;p<=M;p++){d.textContent='FCF: lese Seite '+p+' von '+M;try{I.push(...(await lies(p)).querySelectorAll('img[src*="cn=fotos"]'));}catch(e){}}const CV=[],CF=[];const csvLink=(doc,base)=>{const a=[...doc.querySelectorAll('a[href]')].find(a=>/csv/i.test((a.getAttribute('href')||'')+' '+(a.title||'')+' '+(a.getAttribute('data-original-title')||'')+' '+(a.getAttribute('data-title')||''))||a.querySelector('img[src*="csv" i],img[alt*="csv" i],img[title*="csv" i]'));return a?new URL(a.getAttribute('href'),base).href:null;};for(const [k,nm,pfad] of [['mv','Mitgliederverzeichnis',''],['tr','Trainer','trainer'],['fk','Funktionäre','funktionaere']]){d.textContent='FCF: CSV '+nm;try{const base=pfad?MV.replace('mitgliederverzeichnis',pfad):MV;const doc=pfad?new DOMParser().parseFromString(await (await fetch(base,{credentials:'include'})).text(),'text/html'):D1;const l=csvLink(doc,base)||base+'.csv';const rs=await fetch(l,{credentials:'include'});const b=new Uint8Array(await rs.arrayBuffer());if(!rs.ok||!b.length||/^\\s*</.test(new TextDecoder().decode(b.slice(0,200))))throw 0;const tot=((doc.body.textContent.match(/von\\s+(\\d+)/)||[])[1]||'');CV.push([k+'.csv',b,nm+(tot?' ('+tot+')':'')]);}catch(e){CF.push(nm);}}const R=[],S=new Set();for(const i of I){try{const u=new URL(i.getAttribute('src'),MV);if(S.has(u.href))continue;S.add(u.href);const z=i.closest('td')||i.parentElement,tr=i.closest('tr')||z;const n=[...z.querySelectorAll('a')].map(a=>a.textContent.replace(/\\s+/g,' ').trim()).sort((a,b)=>b.length-a.length)[0]||'';const g=(tr.textContent.match(/\\d{2}\\.\\d{2}\\.\\d{4}/)||[''])[0];R.push([n,g,u.searchParams.get('fp'),u.searchParams.get('v'),u.href]);}catch(e){}}if(!R.length&&!CV.length){d.remove();alert('Nichts gefunden. Bist du in Club Corner angemeldet?');return;}let W=R.filter(r=>!alt.has(r[2]+'|'+r[3]));if(R.length&&!W.length&&confirm(R.length+' Fotos gelesen, seit dem letzten Lauf keine neuen oder geänderten.\\n\\nAbbrechen = nur die 3 CSV holen (normal).\\nOK = zusätzlich alle Fotos nochmals holen.'))W=R;const E=new TextEncoder(),P=[],C=[],L=[],F=new Set();let o=0,k=0;const h=(n,b)=>{const nb=E.encode(n),l=new DataView(new ArrayBuffer(30));l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint32(18,b.length,true);l.setUint32(22,b.length,true);l.setUint16(26,nb.length,true);const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint32(20,b.length,true);c.setUint32(24,b.length,true);c.setUint16(28,nb.length,true);c.setUint32(42,o,true);P.push(l,nb,b);C.push(c,nb);o+=30+nb.length+b.length;};for(const r of W){k++;d.textContent='FCF: Foto '+k+' von '+W.length;try{const rs=await fetch(r[4],{credentials:'include'});if(!rs.ok){F.add(r[4]);continue;}const b=new Uint8Array(await rs.arrayBuffer());const f='f'+k+'.jpg';h(f,b);L.push([r[0],r[1],r[2],r[3],f]);}catch(e){F.add(r[4]);}}CV.forEach(([f,b])=>h(f,b));h('fcf.json',E.encode(JSON.stringify(L)));let cs=0;C.forEach(x=>cs+=x.byteLength);const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,C.length/2,true);e.setUint16(10,C.length/2,true);e.setUint32(12,cs,true);e.setUint32(16,o,true);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([...P,...C,e],{type:'application/zip'}));a.download='fcf-clubcorner-'+new Date().toISOString().slice(0,10)+'.zip';document.body.append(a);a.click();try{localStorage.setItem(K,JSON.stringify(R.filter(r=>!F.has(r[4])).map(r=>r[2]+'|'+r[3])))}catch(x){}d.textContent='FCF: ZIP gespeichert mit '+CV.map(x=>x[2]).join(', ')+(CV.length?' und ':'')+L.length+' neuen oder geänderten Fotos. Jetzt in FCF Staff unter Importe hochladen.';setTimeout(()=>d.remove(),12000);if(CF.length)alert('Nicht gefunden: CSV '+CF.join(', ')+'. Diese bitte von Hand exportieren.');})()`;
document.addEventListener('paste', e => {
  if (ui.view !== 'mitglieder' || !mgDarf() || e.target.closest?.('input,textarea')) return;
  const items = [...(e.clipboardData?.items || [])], bild = items.find(i => i.kind === 'file' && i.type.startsWith('image/'));
  if (bild) { const id = ui.mgAktiv || ui.mgId; if (!id) return toast('Zuerst bei der Person «Bild einfügen» wählen'); e.preventDefault(); mgFotoSpeichern(id, bild.getAsFile()); }
});
document.addEventListener('change', e => { const inp = e.target.closest?.('input[data-mgdatei]'); if (inp?.files?.[0]) mgFotoSpeichern(inp.dataset.mgdatei, inp.files[0]);
  const zp = e.target.closest?.('input[data-mgzip]'); if (zp?.files?.[0]) { if (ui.mgLauf) return toast('Ein Import läuft schon'); mgZipImport(zp.files[0]); } });


/* ===== Fotos für Spielerbewertung und «Namen lernen» (Etappe 2) =====
   Lesen: Admin/GS und Sportchef alle, Trainer nur Mitglieder ihrer Teams (RLS in mitglieder_trainer.sql:
   "appTeams" = App-Teams aus der Club-Corner-Team-Zuordnung, oder Spieler ihres Teams in der Bewertung). */
const foLeitung = () => src?.kind === 'sb' && (istAdmin() || istGS() || rolle() === 'sportchef');
const foDarf = () => src?.kind === 'sb' && (foLeitung() || rolle() === 'trainer');
const mgAppTeams = teams => [...new Set([...(teams || [])].map(t => maAppTeam(t)).filter(Boolean))].sort();
/* Admin: "appTeams" nachführen, wenn die Team-Zuordnung geändert hat (einmal pro Sitzung, nur Abweichungen) */
async function mgAppTeamsNachfuehren(){
  if (ui.mgAtOk || !ui.mgRows?.length || !('appTeams' in ui.mgRows[0]) || !istAdmin()) return; ui.mgAtOk = true;
  const gr = new Map(); ui.mgRows.forEach(m => { const z = mgAppTeams(m.teams); if (JSON.stringify(z) !== JSON.stringify([...(m.appTeams || [])].sort())) { const k = JSON.stringify(z); if (!gr.has(k)) gr.set(k, []); gr.get(k).push(m); } });
  try { for (const [k, l] of gr) for (let i = 0; i < l.length; i += 150) { const t = l.slice(i, i + 150);
      await sb(`mitglieder?ccId=in.(${t.map(m => encodeURIComponent(m.ccId)).join(',')})`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify({appTeams: JSON.parse(k)})}); t.forEach(m => { m.appTeams = JSON.parse(k); }); } }
  catch(e){ toast('Team-Zuordnung der Mitglieder nicht nachgeführt: ' + e.message); }
}
async function foLaden(neu = false){
  if (!foDarf()) return [];
  if (ui.foRows && !neu) return ui.foRows; if (ui.foLaedt) return ui.foLaedt;
  const hol = async cols => { const out = []; for (let o = 0; ; o += 1000) { const r = await sb(`mitglieder?select=${cols}&aktiv=is.true&order=nachname,vorname`, {headers: {Range: `${o}-${o + 999}`, 'Range-Unit': 'items'}}); out.push(...r); if (r.length < 1000) break; } return out; };
  ui.foLaedt = (async () => { const r = await hol('*').catch(() => ui.foRows || []);
    ui.foRows = r; ui.foMap = new Map(r.map(m => [String(m.ccId), m])); ui.foLaedt = null; return r; })();
  return ui.foLaedt;
}
/* ---------- Wo steht ein Mitglied: Club Corner, Sportmember, NDS ----------
   mitglieder.smTeams / ndsTeams = App-Team-Kürzel, in denen die Person als Spieler/in in Sportmember bzw. im NDS-Kurs (laufende Saison) steht.
   null = noch nie nachgeführt. Nachgeführt vom Admin nach Sportmember-Laden, NDS-Import, Club-Corner-Import und Änderung der Team-Zuordnung. */
async function mgSystemeNachfuehren(){
  if (src?.kind !== 'sb' || !istAdmin()) return;
  if (ui.mgSysLaeuft) { ui.mgSysNochmal = true; return; }
  ui.mgSysLaeuft = true;
  try {
    const mit = []; for (let o = 0; ; o += 1000) { const r = await sb('mitglieder?select=*&aktiv=is.true', {headers: {Range: `${o}-${o + 999}`, 'Range-Unit': 'items'}}); mit.push(...r); if (r.length < 1000) break; }
    if (!mit.length) return;
    const key = (n, v) => ccNorm(n) + '|' + ccNorm(v), byK = new Map(), byKG = new Map();
    mit.forEach(m => { const k = key(m.nachname, m.vorname); byK.set(k, [...(byK.get(k) || []), m]); if (m.geburtstag) byKG.set(k + '|' + String(m.geburtstag).slice(0, 10), m); });
    const finde = (n, v, g) => (g && byKG.get(key(n, v) + '|' + String(g).slice(0, 10))) || (byK.get(key(n, v))?.length === 1 ? byK.get(key(n, v))[0] : null);
    const neu = {};
    // NDS: Teilnehmende der Saison aus tmSid() (Tabelle anwesenheit, Team aus dem Import)
    const anw = await sb(`anwesenheit?select=nachname,vorname,teamId&saisonId=eq.${encodeURIComponent(tmSid())}`).catch(() => null);
    if (anw) { const nd = new Map(); anw.forEach(r => { const m = r.teamId && finde(r.nachname, r.vorname); if (m) nd.set(String(m.ccId), (nd.get(String(m.ccId)) || new Set()).add(r.teamId)); });
      neu.ndsTeams = new Map(mit.map(m => [String(m.ccId), [...(nd.get(String(m.ccId)) || [])].sort()])); }
    // Sportmember: nur wenn in dieser Sitzung echt geladen, alle Rollen (Trainer stehen dort auch im Team)
    const d = ui.sm?.data;
    if (d && !d.demo) { const P = new Map(d.personen.map(p => [p.smId, p])), sm = new Map(), smIds = new Map();
      const byId = new Map(mit.map(m => [String(m.ccId), m])), bySm = new Map(mit.filter(m => m.smId).map(m => [Number(m.smId), m]));
      const wer = p => { const nr = String(p.mitgliedNr || '').trim(); return byId.get(nr) || bySm.get(Number(p.smId)) || finde(p.nachname, p.vorname, p.geburtstag); };
      d.personen.forEach(p => { const m = wer(p); if (m && (!smIds.has(String(m.ccId)) || String(p.mitgliedNr || '').trim() === String(m.ccId))) smIds.set(String(m.ccId), p.smId); });
      d.mitgliedschaften.forEach(x => { const p = P.get(x.smId), tid = tmTeam('sm', String(x.smTeamId)), m = p && tid && wer(p);
        if (m) sm.set(String(m.ccId), (sm.get(String(m.ccId)) || new Set()).add(tid)); });
      neu.smTeams = new Map(mit.map(m => [String(m.ccId), [...(sm.get(String(m.ccId)) || [])].sort()]));
      D.einstellungen.smStand = new Date().toISOString(); persist();
      // Sportmember-ID merken (abgleich.sql). Fehlt ein Team in der Antwort, bleiben gemerkte IDs stehen.
      const z = mit.map(m => ({ccId: m.ccId, smId: smIds.get(String(m.ccId)) || (d.fehler?.length ? m.smId : null) || null, smTeams: neu.smTeams.get(String(m.ccId)), alt: m.smId || null})).filter(x => Number(x.smId || 0) !== Number(x.alt || 0)).map(({alt, ...x}) => x);
      if (mit[0].smId !== undefined && z.length) await sbRpc('mitglieder_sm', {zeilen: z}); }
    for (const [col, ziel] of Object.entries(neu)) {
      const gr = new Map(); mit.forEach(m => { const z = ziel.get(String(m.ccId)) || [], a = m[col]; if (Array.isArray(a) && JSON.stringify([...a].sort()) === JSON.stringify(z)) return; const k = JSON.stringify(z); gr.set(k, [...(gr.get(k) || []), m.ccId]); });
      for (const [k, ids] of gr) for (let i = 0; i < ids.length; i += 150) await sb(`mitglieder?ccId=in.(${ids.slice(i, i + 150).map(encodeURIComponent).join(',')})`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify({[col]: JSON.parse(k)})});
    }
    // In der Team-Zuordnung bleiben die Zeilen stehen, bis die neuen da sind. Sonst fehlen «Alle Vorschläge übernehmen» und ＋ die Namen aus Club Corner.
    if (ui.view === 'teamzuordnung') foLaden(true); else ui.foRows = null;
    ui.mgRows = null; if (['teamseite', 'mitglieder'].includes(ui.view)) render();
  } catch(e){ if (!/smTeams|ndsTeams|schema cache/.test(e.message)) toast('Sportmember/NDS bei den Mitgliedern nicht nachgeführt: ' + e.message); }
  finally { ui.mgSysLaeuft = false; if (ui.mgSysNochmal) { ui.mgSysNochmal = false; mgSystemeNachfuehren(); } }
}
/* Flags pro Mitglied und App-Team: true = steht dort, false = fehlt, null = nicht nötig oder (noch) keine Daten */
function sysKontext(rows){
  return {smDa: rows.some(m => Array.isArray(m.smTeams)), ndsTeams: new Set(rows.flatMap(m => m.ndsTeams || []))};
}
function sysFlags(m, tid, k){
  const has = a => (a || []).includes(tid) || (anderswo(m) ? null : false), cc = !!m.spieler && (m.appTeams?.length ? m.appTeams : mgAppTeams(m.teams)).includes(tid);
  return {cc,
    sm: teamSys(tid, 'sm') === false || !k.smDa ? null : has(m.smTeams),
    nds: teamSys(tid, 'js') === false || !k.ndsTeams.has(tid) ? null : has(m.ndsTeams)};
}
const sysTeams = m => [...new Set([...(m.spieler ? (m.appTeams?.length ? m.appTeams : mgAppTeams(m.teams)) : []), ...(m.smTeams || []), ...(m.ndsTeams || [])])].filter(t => idx.t[t]);
const sysFl = (v, tip) => `<span class="sysfl ${v === true ? 'ja' : v === false ? 'nein' : 'leer'}" title="${esc(tip)}">${v === true ? '✓' : v === false ? '✗' : '–'}</span>`;
const sysStand = () => { const sm = D.einstellungen.smStand; return `Sportmember ${sm ? 'Stand ' + new Date(sm).toLocaleDateString('de-CH') : 'noch nicht geladen'}, NDS aus dem letzten Import der laufenden Saison`; };
/* Team-Seite: Mitglieder des Teams mit Club Corner / Sportmember / NDS / Foto */
/* Liste eines Teams für Team-Seite und Sportmember-Übersicht: Mitglieder mit Flags, bei Admin + Sportmember auch Mitgliedsnummer und «zu viel» (sx) */
function tsAbgleich(tid){
  const k = ui.tsKontekt?.rows === ui.foRows ? ui.tsKontekt.k : (ui.tsKontekt = {rows: ui.foRows, k: sysKontext(ui.foRows)}).k;
  let l = ui.foRows.map(m => ({m, f: sysFlags(m, tid, k)})).filter(x => x.f.cc || x.f.sm || x.f.nds || (x.m.smTeams || []).includes(tid) || (x.m.ndsTeams || []).includes(tid));
  // Trainer/Funktionäre, die anderswo spielen, stehen in Club Corner auch bei ihrem Team (wie bei Namen lernen): weglassen, wenn über 5 Jahre vom Team-Median
  const jg = l.filter(x => !x.m.trainer && !x.m.funktionaer).map(x => +mgJahr(x.m.geburtstag)).filter(Boolean).sort((a, b) => a - b), med = jg[Math.floor(jg.length / 2)];
  if (med) l = l.filter(x => !(x.m.trainer || x.m.funktionaer) || Math.abs(+mgJahr(x.m.geburtstag) - med) <= 5);
  // Admin mit Sportmember in dieser Sitzung: Mitgliedsnummer, «zu viel in Sportmember», Dateien für den Import
  const d = ui.sm?.data && !ui.sm.data.demo && istAdmin() && teamSys(tid, 'sm') !== false ? ui.sm.data : null;
  let sx = null;
  if (d) {
    const P = new Map(d.personen.map(p => [p.smId, p])), staff = new Set(), imTeam = new Map();
    d.mitgliedschaften.forEach(x => { if (tmTeam('sm', String(x.smTeamId)) !== tid) return; if (SM_STAFF.includes(x.rolle) || x.rolle === 'admin') staff.add(x.smId); else if (P.has(x.smId)) imTeam.set(x.smId, P.get(x.smId)); });
    const key = (n, v) => ccNorm(n) + '|' + ccNorm(v), frei = new Map(imTeam);
    const zu = m => { for (const [id, p] of frei) if (String(p.mitgliedNr || '').trim() === String(m.ccId)) { frei.delete(id); return p; }
      if (m.smId && frei.has(m.smId) && !ui.foMap?.has(String(frei.get(m.smId).mitgliedNr || '').trim())) { const p = frei.get(m.smId); frei.delete(m.smId); return p; }
      for (const [id, p] of frei) if (key(p.nachname, p.vorname) === key(m.nachname, m.vorname) && (!p.geburtstag || !m.geburtstag || String(p.geburtstag).slice(0, 10) === String(m.geburtstag).slice(0, 10))) { frei.delete(id); return p; } return null; };
    // Spielende Trainer stehen in Sportmember als Staff im Team
    const alsStaff = m => { for (const id of staff) { const p = P.get(id); if (p && String(p.mitgliedNr || '').trim() === String(m.ccId)) return p; } return null; };
    const {fest, vermutet} = smZuordnung(d), vermutetSm = new Set([...vermutet.values()].map(p => p.smId));
    l.forEach(x => { x.sm = zu(x.m) || alsStaff(x.m); if (x.sm) x.f = {...x.f, sm: true}; else if (x.f.cc) x.f = {...x.f, sm: anderswo(x.m) ? null : false}; });
    tsAnmLaden();
    const anmN = new Map((ui.tsAnm || []).map(a => ['N-' + String(a.id).slice(-6).toUpperCase(), a]));
    const mitgl = rolle => new Set(d.mitgliedschaften.filter(x => x.rolle === rolle && tmTeam('sm', String(x.smTeamId)) === tid).map(x => x.smId));
    const tr = tsTrainer(tid, P, staff, frei, mitgl('spieler'), mitgl('admin'), new Set(l.filter(x => x.m && x.f.cc).map(x => String(x.m.ccId))), fest);
    const zuviel = [...frei.values()].filter(p => !staff.has(p.smId) && !vermutetSm.has(p.smId)).map(p => { const an = anmN.get(String(p.mitgliedNr || '').trim().toUpperCase());
      return {m: null, sm: p, anm: an, nachNr: an?.ccNr ? String(an.ccNr).trim() : '', extra: ohneCc(tid) ? 'auch' : smExtra(p, d), f: {cc: false, sm: true, nds: null}}; });
    l.forEach(x => { if (x.f.cc && !x.sm) { x.gleich = vermutet.get(String(x.m.ccId)); x.da = fest.get(String(x.m.ccId)); } });
    l = l.concat(zuviel);
    sx = {neue: l.filter(x => x.m && x.f.cc && !x.sm && !x.gleich && !anderswo(x.m)), gleich: l.filter(x => x.gleich).map(x => ({m: x.m, q: x.gleich, imTeam: imTeam.has(x.gleich.smId) || staff.has(x.gleich.smId)})), upd: [...l.filter(x => x.m && x.sm && String(x.sm.mitgliedNr || '').trim() !== String(x.m.ccId)), ...zuviel.filter(x => x.nachNr).map(x => ({...x, m: {ccId: x.nachNr}}))], zuviel: zuviel.filter(x => (x.extra === 'zuviel' || (x.extra === 'transfer' && smFenster().stand !== 'zu')) && !/^N-/i.test(String(x.sm.mitgliedNr || ''))).length, extra: zuviel.filter(x => smTransfer(x.sm.smId) || !/^N-/i.test(String(x.sm.mitgliedNr || ''))), tr};
  }
  return {l, sx};
}
/* Trainer eines Teams: Soll = Zuordnungen der Saison aus smTrSaison() (Bereiche Trainer und Spezialtrainer), Ist = Sportmember-Team.
   Nimmt gefundene Personen aus «frei», damit ein Trainer mit Rolle «Mitglied» (mitgl) nicht als Spieler «zu viel» zählt.
   ohneNr = keine PersonID in FCF Staff: nur melden, nicht importieren. spielt = PersonIDs, die im gleichen Team spielen (Rolle bleibt). fest = PersonID -> Person in Sportmember. */
/* Saison für den Trainer-Abgleich: gewählt, sonst nach Datum (ab 1. Juli die neue), weil der Status «laufend» oft erst nach der Abrechnung wechselt */
const smTrSaison = () => D.saisons.find(s => s.id === (ui.smTrS || saisonHeute())) || D.saisons.find(s => s.id === tmSid());
const SM_TR_BEREICH = ['Trainer', 'Spezialtrainer'];
const smAushilfe = z => /^aushilfe/i.test(String(z.rolle || '').trim());
function tsTrainer(tid, P, staff, frei, mitgl, admins, spielt, fest){
  const s = smTrSaison(), pers = new Map(), helfer = new Map();
  (s?.zuordnungen || []).forEach(z => { const p = idx.p[z.personId]; if (z.teamId === tid && p && p.aktiv !== false && SM_TR_BEREICH.includes(idx.f[z.funktionId]?.bereich)) (smAushilfe(z) ? helfer : pers).set(p.id, p); });
  pers.forEach((p, id) => helfer.delete(id));
  const key = p => ccNorm(p.nachname) + '|' + ccNorm(p.vorname), da = new Map([...staff].filter(id => P.has(id)).map(id => [id, P.get(id)])), o = {soll: pers.size, aushilfe: [...helfer.values()].map(p => ({p})), neue: [], upd: [], rolle: [], ohneNr: [], zuviel: []};
  /* fest (smZuordnung): schon als gleiche Person erkannt oder bestätigt, auch wenn der Name anders geschrieben ist */
  const finde = (p, nr) => { const f = nr && fest.get(nr); if (f) for (const [liste, ok] of [[da, true], [frei, false]]) if (liste.has(f.smId)) { liste.delete(f.smId); return {q: f, ok}; }
    for (const [liste, ok] of [[da, true], [frei, false]]) for (const f of [q => nr && String(q.mitgliedNr || '').trim() === nr, q => key(q) === key(p)])
    for (const [id, q] of liste) if (f(q)) { liste.delete(id); return {q, ok}; } return null; };
  pers.forEach(p => {
    const nr = String(p.ccId || '').trim(), m = (nr && ui.foMap?.get(nr)) || {ccId: nr, vorname: p.vorname, nachname: p.nachname, geburtstag: p.geburtsdatum || ''};
    if (nr && spielt.has(nr)) { for (const [id, q] of da) if (String(q.mitgliedNr || '').trim() === nr || key(q) === key(p)) da.delete(id); return; }
    const t = finde(p, nr);
    if (!nr) o.ohneNr.push({m, p, sm: t?.q});
    else if (!t) o.neue.push({m, p});
    else if (String(t.q.mitgliedNr || '').trim() !== nr) o.upd.push({m, p, sm: t.q});
    if (t && !t.ok && mitgl.has(t.q.smId)) o.rolle.push({m, p, sm: t.q});
  });
  /* Aushilfen müssen nicht in Sportmember sein. Sind sie es trotzdem, zählen sie nicht als «zu viel». */
  helfer.forEach(p => finde(p, String(p.ccId || '').trim()));
  o.zuviel = ohneCc(tid) ? [] : [...da.values()].filter(q => !admins.has(q.smId) && !/^N-/i.test(String(q.mitgliedNr || ''))).map(q => ({sm: q}));
  return o;
}
function tsMitglieder(t){
  if (!foDarf() || !(foLeitung() || spMeineTeams(S()).some(x => x.id === t.id))) return '';
  if (!ui.foRows) { foLaden().then(() => { if (ui.view === 'teamseite') render(); }); return '<div class="card tsmit"><h2>Mitglieder</h2><p class="muted">Lade …</p></div>'; }
  const tid = t.id, r = tsAbgleich(tid), sx = r.sx; let l = r.l;
  if (sx) ui.tsSm = {tid, ...sx};
  l.sort((a, b) => { const na = a.m || a.sm, nb = b.m || b.sm; return `${na.nachname} ${na.vorname}`.localeCompare(`${nb.nachname} ${nb.vorname}`, 'de'); });
  if (!l.length) return `<div class="card tsmit"><h2>Mitglieder</h2><p class="muted">Keine Spielerinnen und Spieler aus Club Corner für dieses Team. ${foLeitung() ? 'Ist das Team unter Importe › Team-Zuordnung zugeordnet?' : ''}</p></div>`;
  foUrls(l.filter(x => x.m).map(x => x.m.ccId));
  const nrTag = x => { if (!x.sm) return '<span class="muted">–</span>'; const nr = String(x.sm.mitgliedNr || '').trim();
    return !nr ? '<span class="tag eins">leer</span>' : x.m && nr === String(x.m.ccId) ? `<span class="tag pau">${esc(nr)}</span>` : /^N-/i.test(nr) ? `<span class="tag ein">${esc(nr)}</span>` : `<span class="tag eins" title="Nicht die PersonID">${esc(nr)}</span>`; };
  const tun = x => !x.m ? [x.nachNr ? `Neuanmeldung, PersonID ${x.nachNr} bekannt: Mitgliedsnummer nachtragen (Update-Datei)` : x.anm ? `Neuanmeldung vom ${new Date(x.anm.erstellt).toLocaleDateString('de-CH')} läuft, noch nicht in Club Corner` : /^N-/i.test(String(x.sm.mitgliedNr || '')) ? 'N-Nummer ohne offene Neuanmeldung' : {auch: ohneCc(tid) ? 'Nichts zu tun, Team ' + ohneCcTxt(tid) : 'Auch in diesem Team, in Club Corner in einem anderen', angemeldet: 'Anmeldung ist da, noch nicht in Club Corner', schnuppert: 'Schnuppert', transfer: 'Wartet auf das Transferfenster', gruppe: 'U-Team oder Gruppierung, in Club Corner bei einem anderen Verein', zuviel: 'Zu viel in Sportmember: in Club Corner nicht in diesem Team'}[x.extra]] :
    [x.f.cc || ohneCc(tid) ? '' : 'In Club Corner nicht im Team', x.gleich ? `Vermutlich in Sportmember als «${x.gleich.nachname} ${x.gleich.vorname}»: unter Importe › Sportmember bestätigen` : x.f.sm === false ? 'In Sportmember einladen' : '', x.sm && sx?.upd.includes(x) ? 'Mitgliedsnummer nachtragen' : '', x.f.nds === false ? 'Im NDS-Kurs nachtragen' : '', x.m.foto ? '' : 'Foto fehlt'].filter(Boolean);
  const n = f => l.filter(f).length, ok = n(x => !tun(x).length);
  const z = [[ok, 'überall ok', ''], [n(x => x.m && x.f.sm === false), 'fehlt in Sportmember', 'r'], [sx?.zuviel || 0, 'zu viel in Sportmember', 'r'], [sx?.upd.length || 0, 'ohne Mitgliedsnummer', ''], [n(x => x.f.nds === false), 'fehlt in NDS', 'r'], [ohneCc(tid) ? 0 : n(x => x.m && !x.f.cc), 'nicht im Club-Corner-Team', 'r'], [n(x => x.m && !x.m.foto), 'ohne Foto', 'r']].filter(([v], i) => i === 0 || v);
  const kont = !!ui.ccKontakte;
  const knoepfe = sx ? `<div class="toolbar" style="margin:0 0 10px;flex-wrap:wrap"><button class="btn ${sx.neue.length ? 'pri' : ''}" data-act="smDateiLaden" data-id="neu" ${sx.neue.length && kont ? '' : 'disabled'}>⇩ Sportmember-Datei: ${sx.neue.length} Neue</button><button class="btn" data-act="smDateiLaden" data-id="upd" ${sx.upd.length ? '' : 'disabled'}>⇩ Update-Datei: ${sx.upd.length} Mitgliedsnummern</button>
    <span class="muted">${kont ? 'E-Mail und Adresse aus dem letzten ZIP-Import, nur in diesem Browser.' : 'Die Datei für Neue braucht die Kontaktdaten: zuerst unter Importe den ZIP-Import machen.'}</span></div>` : '';
  return `<div class="card tsmit"><h2>Mitglieder (${l.length}) <small>${esc(sysStand())}</small></h2>
    <div class="syszahl">${z.map(([v, s, c]) => `<span class="${c}"><b>${v}</b> ${s}</span>`).join('')}</div>${knoepfe}
    <div class="tw" style="max-height:none"><table><thead><tr><th class="ns" style="width:44px"></th><th class="ns">Name</th><th class="ns">Jg.</th><th class="ns c">Club Corner</th><th class="ns c">Sportmember</th>${sx ? '<th class="ns">Mitgliedsnr. in Sportmember</th>' : ''}<th class="ns c">NDS (J+S)</th><th class="ns c">Foto</th><th class="ns">Was tun</th></tr></thead><tbody>
    ${l.map(x => { const p = x.m || x.sm; return `<tr><td>${x.m ? bwAv({id: x.m.ccId, vorname: x.m.vorname, nachname: x.m.nachname}) : `<span class="bwav">${bwIni(p)}</span>`}</td><td><b>${esc(p.nachname)}</b> ${esc(p.vorname)}</td><td>${esc(String(p.geburtstag || '').slice(0, 4))}</td>
      <td class="c">${sysFl(x.f.cc, x.f.cc ? 'In Club Corner im Team' : 'In Club Corner nicht in diesem Team')}</td><td class="c">${sysFl(x.f.sm, x.f.sm === null ? 'Für dieses Team nicht nötig oder noch nicht geladen' : x.f.sm ? 'Im Sportmember-Team' : 'Fehlt im Sportmember-Team')}</td>${sx ? `<td>${nrTag(x)}</td>` : ''}
      <td class="c">${sysFl(x.f.nds, x.f.nds === null ? 'Kein J+S oder noch kein NDS-Import' : x.f.nds ? 'Im NDS-Kurs' : 'Fehlt im NDS-Kurs')}</td><td class="c">${x.m ? sysFl(!!x.m.foto, x.m.foto ? 'Foto vorhanden' : 'Foto fehlt') : sysFl(null, '')}</td>
      <td class="muted" style="white-space:normal">${esc(tun(x).join(', '))}${x.m && anderswo(x.m) ? ' ' + anderswoTag(x.m.ccId, anderswo(x.m)) : x.m && x.f.cc && x.f.sm === false && !x.gleich ? ' ' + anderswoKnopf(x.m.ccId) : ''}</td></tr>`; }).join('')}</tbody></table></div>
    <p class="hint">Grün = eingetragen, rot = fehlt dort, – = für dieses Team nicht nötig oder noch keine Daten.${sx ? ' Ablauf: Datei herunterladen, in Sportmember beim Team unter «Mitglieder importieren» hochladen, dann unter Importe «Sportmember jetzt neu laden». Mitgliedsnummer = Club-Corner-PersonID.' : ''}${foLeitung() ? ' Welches Team wo wie heisst: Importe › Team-Zuordnung.' : ''}</p></div>`;
}
/* Sportmember-Importdatei (Vorlage «Mitglieder importieren»): neue = fehlende Spieler/innen mit Kontaktdaten aus dem letzten Club-Corner-Export,
   upd = schon im Team, nur Mitgliedsnummer nachtragen. Sportmember ergänzt bestehende Mitglieder, wenn Vorname, Nachname und E-Mail gleich sind,
   darum stehen bei upd Name und E-Mail genau wie in Sportmember. */
const SM_KOPF = ['Vorname', 'Nachname', 'Benutzername', 'Passwort', 'E-Mail', 'Straße', 'Stadt', 'Postleitzahl', 'Handynummer', 'Telefonnummer', 'Geburtstag', 'Mitgliedsnummer'];
const smGeb = g => { const t = String(g || ''), d = (j, m, x) => new Date(Date.UTC(+j, +m - 1, +x)); let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return d(m[1], m[2], m[3]);
  m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/); return m ? d(m[3], m[2], m[1]) : null; };
async function smXlsxBuf(rows){
  xlLib ||= gsLadeJs('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', () => window.ExcelJS).catch(e => { xlLib = null; throw e; }); await xlLib;
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Tabellenblatt1');
  ws.addRow(SM_KOPF).font = {bold: true}; rows.forEach(r => ws.addRow(r));
  ws.getColumn(11).numFmt = 'dd.mm.yyyy'; ws.columns.forEach(c => { c.width = 18; });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
async function smXlsx(rows, name, ohneMail){
  let buf; try { buf = await smXlsxBuf(rows); } catch(e){ return toast('Excel nicht möglich: ' + e.message); }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download = `Sportmember_${dateiTeil(name)}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(`${rows.length === 1 ? '1 Zeile' : rows.length + ' Zeilen'} heruntergeladen${ohneMail ? `, ${ohneMail} ohne E-Mail (in der Datei ergänzen, sonst nimmt Sportmember sie nicht)` : ''}`);
}
async function smDatei(art){
  const x = ui.tsSm; if (!x) return;
  const {rows, ohneMail} = smZeilen(art, x);
  return smXlsx(rows, `${tname(x.tid)}_${art === 'neu' ? 'Neue' : 'Mitgliedsnummern'}`, ohneMail);
}
function smZeilen(art, x){
  let ohneMail = 0;
  /* Steht die Person schon in einem anderen Sportmember-Team, kommen Name und E-Mail von dort, sonst legt der Import sie doppelt an */
  const rows = art === 'neu' ? x.neue.map(({m, p, da}) => { const k = ui.ccKontakte?.get(String(m.ccId)) || {}, c = p ? {email: k.email || p.email, adresse: k.adresse || p.adresse, plz: k.plz || p.plz, ort: k.ort || p.ort, handy: k.handy || p.telefon} : k; const mail = da?.email || c.email || ''; if (!mail) ohneMail++;
    return [(da || m).vorname, (da || m).nachname, '', '', mail, c.adresse || '', c.ort || '', c.plz || '', c.handy || '', '', smGeb(m.geburtstag || c.geburtstag), String(m.ccId)]; })
    : x.upd.map(({m, sm}) => [sm.vorname, sm.nachname, '', '', sm.email || '', '', '', '', '', '', null, String(m.ccId)]);
  return {rows, ohneMail};
}
/* Übersicht unter Importe: alle Teams mit Sportmember, Zahlen und alle Dateien als ZIP (eine Datei pro Team und Art) */
function smUebersicht(){
  const d = ui.sm?.data && !ui.sm.data.demo ? ui.sm.data : null; if (!d) return '';
  if (!ui.foRows) { if (!ui.foLaedt) foLaden().then(() => { if (ui.view === 'importe') render(); }); return '<h3 style="margin-top:14px">Abgleich pro Team</h3><p class="muted">Lade Mitglieder …</p>'; }
  const teams = D.teams.filter(t => t.aktiv !== false && teamSys(t.id, 'sm') === true).map(t => ({t, ...tsAbgleich(t.id)})).filter(x => x.sx);
  ui.smUeb = teams;
  if (!teams.length) return '<h3 style="margin-top:14px">Abgleich pro Team</h3><p class="muted">Kein Team arbeitet mit Sportmember (Importe › Team-Zuordnung, Spalte «Mit Sportmember»).</p>';
  const s = k => teams.reduce((a, x) => a + (k === 'zuviel' ? x.sx.zuviel : x.sx[k].length), 0), kont = !!ui.ccKontakte;
  const trs = k => teams.reduce((a, x) => a + x.sx.tr[k].length, 0), wer = (l, q) => l.map(x => esc(`${(x[q] || x.sm).vorname} ${(x[q] || x.sm).nachname}`)).join(', ');
  const trWas = o => [['neue', 'Neu', 'p'], ['upd', 'Mitgliedsnr. nachtragen', 'p'], ['rolle', 'Rolle auf «Trainer» setzen', 'p'], ['ohneNr', 'PersonID fehlt in FCF Staff', 'p'], ['zuviel', 'Zu viel in Sportmember', 'sm']].filter(([k]) => o[k].length).map(([k, t, q]) => `<div><b class="${k === 'upd' || k === 'rolle' ? '' : 'neg'}">${t}:</b> ${wer(o[k], q)}</div>`).join('') || '<span class="tag pau">alles ok</span>';
  const trHelfer = o => o.aushilfe.length ? `<div class="muted">Aushilfe, muss nicht in Sportmember sein: ${wer(o.aushilfe, 'p')}</div>` : '';
  const zahl = (v, rot) => v ? `<b class="${rot ? 'neg' : ''}">${v}</b>` : '<span class="muted">0</span>';
  return `<h3 style="margin-top:14px">Spielerinnen und Spieler pro Team <small class="hint">${teams.length} Teams mit Sportmember</small></h3>
    <div class="tw"><table><thead><tr><th class="ns">Team</th><th class="ns n">Neu für Sportmember</th><th class="ns n">Mitgliedsnr. nachtragen</th><th class="ns n">Zu viel in Sportmember</th><th class="ns"></th></tr></thead><tbody>
    ${teams.map(x => `<tr><td><b>${esc(x.t.name)}</b></td><td class="n">${zahl(x.sx.neue.length, 1)}</td><td class="n">${zahl(x.sx.upd.length)}</td><td class="n">${zahl(x.sx.zuviel, 1)}</td><td><a data-act="tsOpen" data-id="${esc(x.t.id)}">Team-Seite ›</a></td></tr>`).join('')}
    <tr><td><b>Total</b></td><td class="n"><b>${s('neue')}</b></td><td class="n"><b>${s('upd')}</b></td><td class="n"><b>${s('zuviel')}</b></td><td></td></tr></tbody></table></div>
    ${s('gleich') ? `<div class="notice warn" style="margin-top:10px"><b>Vermutlich die gleiche Person (${s('gleich')})</b><br>Der Name ist in Club Corner und Sportmember nicht genau gleich. Bitte zuerst bestätigen, vorher kommen sie in keine Datei, sonst entstehen Doppelte.
      ${teams.flatMap(x => x.sx.gleich.map(({m, q, imTeam}) => smGleichZeile(`${m.nachname} ${m.vorname}`, `${x.t.name}, in Sportmember «${q.nachname} ${q.vorname}»${smDat(q.geburtstag) && smDat(q.geburtstag) !== smDat(m.geburtstag) ? ', Geburtstag verschieden' : ''}${imTeam ? '' : ', nicht in diesem Team'}`, m.ccId, q.smId))).join('')}</div>` : ''}
    ${smExtraHTML(teams)}
    <h3 style="margin-top:14px">Trainer, ${esc(smTrSaison()?.name || '')} <small class="hint">${trs('neue')} neu, ${trs('upd')} ohne Mitgliedsnummer, ${trs('rolle')} mit falscher Rolle, ${trs('zuviel')} zu viel</small></h3>
    <div class="toolbar" style="margin:0 0 6px"><label>Saison <select onchange="ui.smTrS=this.value;render()">${D.saisons.map(x => `<option value="${esc(x.id)}" ${x.id === smTrSaison()?.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
    <p class="hint" style="margin:0 0 6px">Soll sind die Zuordnungen dieser Saison in FCF Staff (Bereiche Trainer und Spezialtrainer). Wer dort als Rolle «Aushilfe» hat, muss nicht in Sportmember sein. Zu viel heisst: Trainer, Assistent oder 2. Assistent in Sportmember, aber in dieser Saison dem Team nicht zugeordnet. Entfernen geht nur in Sportmember von Hand.</p>
    <div class="tw"><table><thead><tr><th class="ns">Team</th><th class="ns n">Trainer in FCF Staff</th><th class="ns">Was fehlt in Sportmember</th></tr></thead><tbody>
    ${teams.map(x => `<tr><td><b>${esc(x.t.name)}</b></td><td class="n">${x.sx.tr.soll}</td><td style="white-space:normal">${trWas(x.sx.tr)}${trHelfer(x.sx.tr)}</td></tr>`).join('')}</tbody></table></div>
    <h3 style="margin-top:14px">Alle Teams auf einmal importieren</h3>
    <ol class="hint" style="margin:0 0 10px;padding-left:18px"><li>Einmalig: den Knopf «📦 FCF: Sportmember importieren» in die Lesezeichenleiste ziehen.</li>
      <li>«1 · Alle Dateien als ZIP» herunterladen. ${kont ? 'Drin ist eine Datei pro Team und Art.' : '<b>Ohne ZIP-Import aus Club Corner in dieser Sitzung sind nur die Mitgliedsnummern drin</b> (für Neue fehlen E-Mail und Adresse).'}</li>
      <li>«2 · Sportmember öffnen», dort als Vereinsadmin das Lesezeichen klicken und das ZIP wählen. Es zeigt pro Team, was kommt. Nach dem Bestätigen lädt es jede Datei beim richtigen Team hoch, ohne Begrüssungs-E-Mail, und setzt bei neuen Trainern die Rolle «Trainer».</li>
      <li>Zurück in FCF Staff oben «Sportmember jetzt neu laden».</li></ol>
    <div class="toolbar" style="margin:0;flex-wrap:wrap"><button class="btn pri" data-act="smAlleZip" ${s('upd') || trs('upd') || trs('rolle') || trs('neue') || (kont && s('neue')) ? '' : 'disabled'}>1 · Alle Dateien als ZIP ⇩</button><a class="btn pri" style="text-decoration:none" href="https://www.sportmember.ch/club/members" target="_blank" rel="noopener">2 · Sportmember öffnen ↗</a><a class="btn" style="text-decoration:none" href="${esc(smLesezeichen())}" onclick="event.preventDefault();toast('In die Lesezeichenleiste ziehen, nicht klicken')" draggable="true">📦 FCF: Sportmember importieren</a></div>`;
}
const smTeamsZu = tid => (ui.sm?.data?.teams || []).filter(t => tmTeam('sm', String(t.smTeamId)) === tid);
/* Lesezeichen «FCF: Sportmember importieren»: läuft auf sportmember.ch mit dem eigenen Login. Nimmt das ZIP von smAlleZip (Verzeichnis fcf-sportmember.json),
   zeigt pro Team, was kommt, und lädt nach dem Bestätigen jede Datei über das normale Formular «Mitglieder importieren» beim richtigen Team hoch.
   Sportmember hat keinen Import für mehrere Teams, das Formular trägt die Team-Nummer fest in sich (member_import[team_id]).
   Bestehende Personen (Vorname, Name, E-Mail gleich) werden ergänzt und dem Team zugeteilt, nicht doppelt angelegt (geprüft am 25.12.2026).
   Die Vorlage hat keine Spalte für die Rolle: Neue sind zuerst «Mitglied». Darum setzt rolle() danach pro Trainer die Rolle in der Mitgliederliste
   (Verein › Mitglieder, unsichtbar geladen: suchen, Stift, Rolle, Speichern). Bestehende Trainer behalten beim Nachtragen der Nummer ihre Rolle (geprüft am 25.12.2026).
   Läuft allein im Browser auf der fremden Seite: keine Funktionen der App benutzen. */
async function smLesezeichenLauf(){
  const HOST = 'https://www.sportmember.ch', ID = 'fcfSmImport';
  if (location.hostname !== 'www.sportmember.ch') { if (!window.open(HOST + '/club/members', '_blank')) location.href = HOST + '/club/members'; return; }
  if (document.getElementById(ID)) return;
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text) e.textContent = text; return e; };
  const box = el('div', 'position:fixed;top:16px;right:16px;z-index:2147483647;width:460px;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box;background:#fff;color:#1a1a1a;border-top:6px solid #d0021b;border-radius:10px;box-shadow:0 8px 40px rgba(0,0,0,.35);padding:16px 18px;font:14px/1.45 sans-serif;text-align:left'); box.id = ID;
  const inhalt = el('div'), fuss = el('div', 'display:flex;gap:8px;margin-top:14px;flex-wrap:wrap');
  box.append(el('div', 'font-size:18px;font-weight:700;margin-bottom:8px', 'FCF: Sportmember importieren'), inhalt, fuss); document.body.append(box);
  const knopf = (text, rot, fn) => { const b = el('button', 'font:600 14px sans-serif;padding:9px 14px;border-radius:7px;cursor:pointer;border:1px solid ' + (rot ? '#d0021b' : '#bbb') + ';background:' + (rot ? '#d0021b' : '#fff') + ';color:' + (rot ? '#fff' : '#1a1a1a'), text); b.type = 'button'; b.onclick = fn; fuss.append(b); return b; };
  const zeige = (...t) => { inhalt.replaceChildren(...t.map(x => typeof x === 'string' ? el('p', 'margin:0 0 8px', x) : x)); };
  const ende = (...t) => { zeige(...t); fuss.replaceChildren(); knopf('Schliessen', false, () => box.remove()); };
  const hole = async pfad => { const r = await fetch(HOST + pfad, {credentials: 'same-origin'}); if (!r.ok) throw new Error('Sportmember antwortet ' + r.status); return new DOMParser().parseFromString(await r.text(), 'text/html'); };
  const warte = async (f, ms) => { for (let i = 0; i < ms / 250; i++, await new Promise(r => setTimeout(r, 250))) { const v = f(); if (v) return v; } return null; };
  const norm = t => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
  // Eine offene Mitgliederliste zeigt neu Importierte nicht. Darum läuft rolle() in einer eigenen, unsichtbar geladenen Liste, bei Bedarf neu geladen.
  let rahmen = null; const pause = ms => new Promise(r => setTimeout(r, ms)), dok = () => rahmen.contentDocument;
  const neueListe = async () => {
    rahmen?.remove(); rahmen = el('iframe', 'position:fixed;left:-3000px;top:0;width:1300px;height:900px;border:0'); rahmen.src = HOST + '/club/members'; document.body.append(rahmen);
    if (!await warte(() => dok()?.querySelector('input[name="filter[q]"]') && dok().querySelector('.phx-connected'), 20000)) throw new Error('Mitgliederliste geht nicht auf');
    await pause(500);
  };
  const rolle = async x => {
    const name = norm(x.vorname + ' ' + x.nachname);
    const suche = t => { const i = dok().querySelector('input[name="filter[q]"]'); i.value = t; i.dispatchEvent(new rahmen.contentWindow.Event('input', {bubbles: true})); };
    const treffer = () => [...dok().querySelectorAll('tbody tr a[href*="/club/members/"]')].filter(a => /\/club\/members\/\d+$/.test(a.getAttribute('href')) && norm(a.textContent) === name).map(a => a.getAttribute('href').match(/(\d+)$/)[1]).filter((v, i, l) => l.indexOf(v) === i);
    let ids = null;
    for (let i = 0; i < 6 && !ids; i++) {
      if (i || !rahmen) { if (i) await pause(3000); await neueListe(); } else { suche(''); await pause(1500); }
      suche(x.nachname); ids = await warte(() => { const t = treffer(); return t.length && t; }, 6000);
    }
    if (!ids) throw new Error('nicht gefunden');
    if (ids.length > 1) throw new Error('Name mehrmals vorhanden, bitte von Hand');
    const id = ids[0], stift = () => dok().getElementById('edit_' + id + '_link')?.closest('a');
    const team = () => [...dok().querySelectorAll('input[name^="member_editor[team_users]"][name$="[teams_id]"]')].find(i => i.value === x.smId && i.form?.querySelector('input[name="' + i.name.replace('[teams_id]', '[users_id]') + '"]')?.value === id);
    if (!stift()) throw new Error('Seite in Sportmember geändert');
    stift().click(); const t = await warte(team, 10000);
    if (!t) throw new Error('Bearbeiten ging nicht auf');
    const zu = async () => { stift()?.click(); await warte(() => !team(), 5000); };
    if (![...t.form.querySelectorAll('input[name="member_editor[team_ids][]"]')].some(c => c.checked && c.value === x.smId)) { await zu(); throw new Error('nicht im Team'); }
    const wahl = () => team()?.form.elements[t.name.replace('[teams_id]', '[role]')];
    if (!wahl()) throw new Error('Seite in Sportmember geändert');
    if (['coach', 'assistant', 'team_leader'].includes(wahl().value)) return zu();
    if (wahl().value !== 'player') { await zu(); throw new Error('hat eine andere Rolle, bitte von Hand'); }
    const soll = x.rolle || 'coach'; wahl().value = soll; wahl().dispatchEvent(new rahmen.contentWindow.Event('input', {bubbles: true})); await pause(1200);
    if (wahl()?.value !== soll) throw new Error('Rolle nicht angenommen');
    team().form.querySelector('button[type="submit"]').click();
    if (!await warte(() => !team(), 10000)) throw new Error('nicht gespeichert');
  };
  zeige('Lese die Teams in Sportmember …');
  const teams = new Map();
  try {
    (await hole('/club/teams/add_player?new=true')).querySelectorAll('a[href*="team_id="]').forEach(a => {
      const id = (a.getAttribute('href').match(/team_id=(\d+)/) || [])[1], w = a.textContent.trim(); let e = a, n = '';
      while ((e = e.parentElement) && !n) n = e.textContent.replace(w, '').replace(/\s+/g, ' ').trim();
      if (id && !teams.has(id)) teams.set(id, n);
    });
  } catch(e){ return ende('Das ging nicht: ' + e.message); }
  if (!teams.size) return ende('Keine Teams gefunden. Bitte zuerst in Sportmember als Vereinsadmin anmelden und das Lesezeichen nochmals klicken.');
  const wahl = el('input'); wahl.type = 'file'; wahl.accept = '.zip,application/zip'; wahl.style.cssText = 'display:block;margin:4px 0;font:14px sans-serif';
  zeige('Wähle das ZIP aus FCF Staff (Importe › Sportmember › Alle Dateien als ZIP).', wahl); knopf('Abbrechen', false, () => box.remove());
  wahl.onchange = async () => {
    const files = new Map(); let plan;
    try {
      const u = new Uint8Array(await wahl.files[0].arrayBuffer()), d = new DataView(u.buffer); let p = 0;
      while (p + 30 <= u.length && d.getUint32(p, true) === 0x04034b50) {
        if (d.getUint16(p + 8, true)) throw 0;
        const g = d.getUint32(p + 18, true), n = d.getUint16(p + 26, true), a = p + 30 + n + d.getUint16(p + 28, true);
        files.set(new TextDecoder().decode(u.subarray(p + 30, p + 30 + n)), u.slice(a, a + g)); p = a + g;
      }
      plan = JSON.parse(new TextDecoder().decode(files.get('fcf-sportmember.json')));
      if (plan.v !== 1 || !Array.isArray(plan.dateien)) throw 0;
    } catch(e){ return ende('Das ist kein ZIP aus FCF Staff mit Team-Angaben. Bitte dort «Alle Dateien als ZIP» neu herunterladen und das ZIP nicht entpacken.'); }
    const bereit = plan.dateien.filter(x => teams.has(x.smId) && files.has(x.datei)), hand = plan.dateien.filter(x => !bereit.includes(x));
    const zeilen = new Map(), liste = el('div', 'border-top:1px solid #ddd;margin:8px 0');
    bereit.forEach(x => {
      const z = el('details', 'border-bottom:1px solid #ddd;padding:7px 0'), k = el('summary', 'cursor:pointer'), st = el('b', 'float:right');
      k.append(el('b', '', teams.get(x.smId)), ' · ' + x.namen.length + (x.trainer ? ' Trainer' : '') + (x.art === 'neu' ? ' neu ins Team' : ' × Mitgliedsnummer') + (x.ohneMail ? ' (' + x.ohneMail + ' ohne E-Mail)' : ''), st);
      z.append(k, el('div', 'color:#555;padding:4px 0 0 14px', x.namen.join(', '))); liste.append(z); zeilen.set(x, st);
    });
    const rollen = (plan.rollen || []).filter(x => teams.has(x.smId)), rst = new Map();
    if (rollen.length) {
      const z = el('details', 'border-bottom:1px solid #ddd;padding:7px 0'), k = el('summary', 'cursor:pointer'), st = el('b', 'float:right');
      k.append(el('b', '', rollen.some(x => x.rolle && x.rolle !== 'coach') ? 'Rollen setzen' : 'Rolle «Trainer» setzen'), ' · ' + rollen.length + (plan.saison ? ' (' + plan.saison + ')' : ''), st); z.append(k); rst.set('', st);
      rollen.forEach(x => { const d = el('div', 'color:#555;padding:4px 0 0 14px', x.nachname + ' ' + x.vorname + ', ' + teams.get(x.smId)), s = el('b', 'float:right'); d.append(s); z.append(d); rst.set(x, s); }); liste.append(z);
    }
    const alt = Math.floor((Date.now() - new Date(plan.zeit)) / 864e5), text = ['ZIP vom ' + new Date(plan.zeit).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}) + (alt >= 1 ? '. Achtung, das ZIP ist nicht von heute.' : '.')];
    if (bereit.length || rollen.length) text.push(liste); else text.push('Es gibt nichts, was automatisch geht.');
    if (plan.dateien.some(x => x.ohneMail)) text.push('Personen ohne E-Mail nimmt Sportmember nicht an.');
    if (hand.length) text.push('Von Hand hochladen, weil das Team in Sportmember nicht eindeutig ist: ' + hand.map(x => x.datei).join(', '));
    const handR = (plan.rollen || []).filter(x => !rollen.includes(x)); if (handR.length) text.push('Rolle von Hand setzen: ' + handR.map(x => x.vorname + ' ' + x.nachname + ' (' + x.team + ')').join(', '));
    if (!bereit.length && !rollen.length) return ende(...text);
    text.push('Es wird keine Begrüssungs-E-Mail verschickt.'); zeige(...text); fuss.replaceChildren();
    const los = knopf('Jetzt in ' + new Set([...bereit, ...rollen].map(x => x.smId)).size + (new Set([...bereit, ...rollen].map(x => x.smId)).size === 1 ? ' Team' : ' Teams') + ' importieren', true, async () => {
      los.disabled = ab.disabled = true; los.style.opacity = ab.style.opacity = .5; let ok = 0;
      for (const x of bereit) {
        const st = zeilen.get(x); st.textContent = '…';
        try {
          const f = (await hole('/member_imports/new?admin_function_popup=true&team_id=' + x.smId)).querySelector('form[action="/member_imports"]');
          if (f?.querySelector('[name="member_import[team_id]"]')?.value !== x.smId || !f.querySelector('[name="member_import[excel_file]"]')) throw new Error('Formular in Sportmember geändert');
          const fd = new FormData();
          f.querySelectorAll('input').forEach(i => { if (i.name && !['file', 'submit', 'checkbox'].includes(i.type)) fd.append(i.name, i.value); });
          fd.set('member_import[send_emails]', '0');
          fd.append('member_import[excel_file]', new Blob([files.get(x.datei)], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), x.datei);
          const r = await fetch(HOST + '/member_imports', {method: 'POST', body: fd, credentials: 'same-origin'});
          if (!r.ok || !r.redirected || !/\/members$/.test(new URL(r.url).pathname)) throw new Error('nicht angenommen');
          ok++; st.textContent = '✓'; st.style.color = '#1a7f37';
        } catch(e){ st.textContent = '✗ ' + e.message; st.style.color = '#d0021b'; }
      }
      let gesetzt = 0;
      if (rollen.length) {
        const kopf = rst.get(''); kopf.closest('details').open = true;
        for (const x of rollen) {
          const st = rst.get(x); st.textContent = '…'; kopf.textContent = gesetzt + ' von ' + rollen.length;
          try { await rolle(x); gesetzt++; st.textContent = '✓'; st.style.color = '#1a7f37'; }
          catch(e){ st.textContent = '✗ ' + e.message; st.style.color = '#d0021b'; }
        }
        kopf.textContent = gesetzt + ' von ' + rollen.length; rahmen?.remove(); rahmen = null;
      }
      fuss.replaceChildren(); knopf('Schliessen', false, () => box.remove());
      inhalt.append(el('p', 'margin:10px 0 0;font-weight:600', ok + ' von ' + bereit.length + ' Dateien hochgeladen' + (rollen.length ? ', ' + gesetzt + ' von ' + rollen.length + ' Rollen gesetzt' : '') + '. Sportmember schickt das Ergebnis pro Datei per E-Mail. Danach in FCF Staff «Sportmember jetzt neu laden».'));
      box.scrollTop = box.scrollHeight;
    });
    const ab = knopf('Abbrechen', false, () => box.remove());
  };
}
const smLesezeichen = () => 'javascript:' + encodeURIComponent(`(${smLesezeichenLauf})()`);
async function smAlleZip(){
  const teams = ui.smUeb || [], kont = !!ui.ccKontakte, files = [], liste = [], rollen = []; let ohneMail = 0;
  try {
    for (const x of teams) {
      const smT = smTeamsZu(x.t.id), smId = smT.length === 1 ? String(smT[0].smTeamId) : '', tr = x.sx.tr;   // mehrere Sportmember-Teams für ein App-Team: nicht automatisch, sonst landen Personen im falschen Team
      for (const [art, q, datei, trainer] of [['neu', x.sx, 'Neue'], ['upd', x.sx, 'Mitgliedsnummern'], ['neu', tr, 'Trainer_Neue', true], ['upd', tr, 'Trainer_Mitgliedsnummern', true]]) {
        if (!q[art === 'neu' ? 'neue' : 'upd'].length || (art === 'neu' && !kont && !trainer)) continue;
        const z = smZeilen(art, q), name = `Sportmember_${zipTeil(x.t.name)}_${datei}.xlsx`; ohneMail += z.ohneMail;
        files.push({name, data: await smXlsxBuf(z.rows)});
        liste.push({datei: name, team: x.t.name, art, trainer: !!trainer, smId, namen: z.rows.map(r => `${r[1]} ${r[0]}`), ohneMail: z.ohneMail});
      }
      [...tr.neue.map(y => y.m), ...tr.rolle.map(y => y.sm)].forEach(p => rollen.push({smId, team: x.t.name, vorname: p.vorname, nachname: p.nachname}));
    }
  } catch(e){ return toast('Excel nicht möglich: ' + e.message); }
  if (!files.length && !rollen.length) return toast('Nichts zu tun');
  files.push({name: 'fcf-sportmember.json', data: new TextEncoder().encode(JSON.stringify({v: 1, zeit: new Date().toISOString(), saison: smTrSaison()?.name || '', dateien: liste, rollen}))});
  const a = document.createElement('a'); a.href = URL.createObjectURL(zipBlob(files)); a.download = `Sportmember_Import_${new Date().toISOString().slice(0, 10)}.zip`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(`${liste.length} Dateien im ZIP${ohneMail ? `, ${ohneMail} Neue ohne E-Mail (in der Datei ergänzen)` : ''}`);
}
/* Neuanmeldung: Mitgliedsnummer für Sportmember = PersonID, bis dahin N-<letzte 6 Zeichen der Anmeldung> */
const anmSmNr = a => String(a.ccNr || '').trim() || 'N-' + String(a.id).slice(-6).toUpperCase();
const ANM_SM_ROLLE = {trainer: 'coach', assistent: 'assistant', assistent2: 'team_leader'};   // Rollen in Sportmember, wie im Lesezeichen
const anmSmTeam = a => (a.rolle === 'mitglied' || !!ANM_SM_ROLLE[a.rolle]) && a.teamId && teamSys(a.teamId, 'sm') === true;
const anmSmMail = a => a.daten?.email || a.email || '';
const anmSmZeile = a => { const d = a.daten || {}; return [d.vorname || a.vorname, d.nachname || a.nachname, '', '', anmSmMail(a), d.adresse || '', d.ort || '', d.plz || '', d.handy || '', d.telefon || '', smGeb(d.geburtsdatum || a.geburtsdatum), anmSmNr(a)]; };
/* Sportmember-Team zu einem App-Team aus der Team-Zuordnung, ohne Sportmember zu laden. Leer, wenn keines oder mehrere. */
const anmSmId = tid => { const l = Object.keys(tmS().sm || {}).filter(id => tmTeam('sm', id) === tid); return l.length === 1 ? l[0] : ''; };
/* Wo steht die Person in Sportmember (zuletzt geladener Stand)? Zuerst nach Nummer, dann nach Name; ein anderes Geburtsdatum schliesst aus.
   null = noch nicht geladen, sonst {art: 'keine' | 'mehrere' | 'da', p, team, rolle, nrOk} */
function anmSmFund(a, d = ui.sm?.data){
  if (!d || d.demo) return null;
  const z = anmSmZeile(a), nr = [anmSmNr(a), 'N-' + String(a.id).slice(-6)].map(x => x.toUpperCase()), g = String(a.daten?.geburtsdatum || a.geburtsdatum || '').slice(0, 10), nrVon = p => String(p.mitgliedNr || '').trim().toUpperCase();
  let l = d.personen.filter(p => nrVon(p) && nr.includes(nrVon(p)));
  const name = l.length ? [] : d.personen.filter(p => ccNorm(p.nachname) === ccNorm(z[1]) && ccNorm(p.vorname) === ccNorm(z[0]));
  if (!l.length) l = name.filter(p => !g || !p.geburtstag || smDat(p.geburtstag) === g);
  if (l.length !== 1) return {art: l.length ? 'mehrere' : 'keine', gebAnders: l.length ? '' : smDat(name[0]?.geburtstag)};
  const p = l[0], m = d.mitgliedschaften.filter(x => x.smId === p.smId && tmTeam('sm', String(x.smTeamId)) === a.teamId);
  return {art: 'da', p, team: m.length > 0, rolle: m.some(x => ['trainer', 'assistenz', 'teamleiter'].includes(x.rolle)) ? 'staff' : 'spieler', nrOk: nrVon(p) === nr[0]};
}
/* Paket für das Lesezeichen «FCF: Sportmember importieren»: eine Datei pro Team und Rolle, gleiches Verzeichnis wie smAlleZip. Ohne AHV, IBAN, Ausweis und Foto. */
async function anmPaket(l){
  if (!ui.sm?.data || ui.sm.data.demo) { toast('Schaue zuerst nach, wer schon in Sportmember ist …'); await smLaden(); if (ui.sm?.fehler) return toast('Sportmember: ' + ui.sm.fehler + '. Ohne diesen Stand kein Paket, sonst entstehen Doppelte.'); }
  /* Wer schon da ist, kommt mit Name und E-Mail aus Sportmember in die Datei. So wird die Person erkannt und nicht doppelt angelegt. */
  const alle = l.filter(anmSmTeam).map(a => ({a, f: anmSmFund(a), trainer: !!ANM_SM_ROLLE[a.rolle]})).filter(x => x.f.art !== 'mehrere').map(x => ({...x, da: x.f.art === 'da', upd: x.f.art === 'da' && x.f.team, mail: x.f.p?.email || (x.f.art === 'da' ? '' : anmSmMail(x.a))}));
  const rolleFehlt = x => x.trainer && !(x.upd && x.f.rolle === 'staff'), fertig = alle.filter(x => x.upd && x.f.nrOk && !rolleFehlt(x)), ok = alle.filter(x => !fertig.includes(x) && x.mail), weg = l.length - ok.length - fertig.length;
  if (!ok.length) return toast(fertig.length && !weg ? 'Schon im Team, mit richtiger Nummer' : 'Kein Paket: ohne E-Mail oder mit mehrdeutigem Namen geht es nur von Hand');
  const gr = new Map(), files = [], dateien = [], rollen = [];
  ok.filter(x => !(x.upd && x.f.nrOk)).forEach(x => { const k = [x.a.teamId, x.upd ? 'upd' : 'neu', x.trainer ? 't' : ''].join('|'); gr.set(k, [...(gr.get(k) || []), x]); });
  const zeile = x => { const z = anmSmZeile(x.a); return x.upd ? [x.f.p.vorname, x.f.p.nachname, '', '', x.mail, '', '', '', '', '', null, z[11]] : x.da ? [x.f.p.vorname, x.f.p.nachname, '', '', x.mail, ...z.slice(5)] : z; };
  try {
    for (const [k, x] of gr) {
      const [tid, art, t] = k.split('|'), datei = `Sportmember_${zipTeil(tname(tid))}_Anmeldung${t ? '_Trainer' : ''}${art === 'upd' ? '_Mitgliedsnummern' : ''}.xlsx`, rows = x.map(zeile);
      files.push({name: datei, data: await smXlsxBuf(rows)});
      dateien.push({datei, team: tname(tid), art, trainer: !!t, smId: anmSmId(tid), namen: rows.map(z => `${z[1]} ${z[0]}`), ohneMail: 0});
    }
  } catch(e){ return toast('Excel nicht möglich: ' + e.message); }
  ok.filter(rolleFehlt).forEach(x => { const z = zeile(x); rollen.push({smId: anmSmId(x.a.teamId), team: tname(x.a.teamId), vorname: z[0], nachname: z[1], rolle: ANM_SM_ROLLE[x.a.rolle]}); });
  files.push({name: 'fcf-sportmember.json', data: new TextEncoder().encode(JSON.stringify({v: 1, zeit: new Date().toISOString(), saison: '', dateien, rollen}))});
  const a = document.createElement('a'); a.href = URL.createObjectURL(zipBlob(files)); a.download = ok.length === 1 ? `Sportmember_Anmeldung_${zipTeil(ok[0].a.nachname)}.zip` : `Sportmember_Anmeldungen_${new Date().toISOString().slice(0, 10)}.zip`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(`Paket mit ${ok.length} Person${ok.length > 1 ? 'en' : ''}${weg ? `, ${weg} weggelassen (ohne E-Mail oder Name mehrdeutig)` : ''}`);
}
const anmGleich = (a, m) => { const d = a.daten || {}, g = String(d.geburtsdatum || a.geburtsdatum || '').slice(0, 10); return !!g && g === String(m.geburtstag || '').slice(0, 10) && ccNorm(d.nachname || a.nachname) === ccNorm(m.nachname) && ccNorm(d.vorname || a.vorname) === ccNorm(m.vorname); };
/* Nach dem Club-Corner-Import: PersonID in offene Anmeldungen eintragen, nur bei genau einem Treffer mit gleichem Namen und Geburtsdatum */
async function anmPersonId(liste){
  if (!anmDarf() || src.mfaSperre) return;
  try {
    const offen = (await sb('anmeldungen?select=*')).filter(a => anmOffen(a) && !anmSp(a) && !String(a.ccNr || '').trim()); let n = 0;
    for (const a of offen) { const t = liste.filter(m => anmGleich(a, m)); if (t.length !== 1) continue;
      const da = (ui.anmRows || []).find(x => x.id === a.id) || a; await anmPatch(da, {ccNr: String(t[0].ccId), checkliste: anmHaken(da, 'cc')}); n++; }
    if (n) toast(`PersonID bei ${n} Neuanmeldung${n > 1 ? 'en' : ''} eingetragen`);
  } catch(e){ toast('PersonID nicht in Neuanmeldungen eingetragen: ' + e.message); }
}
/* Nach dem Laden von Sportmember: Haken «In Sportmember im Team», wenn die Nummer im richtigen Team steht */
async function anmSmPruefen(d){
  if (!d || d.demo || !anmDarf() || src.mfaSperre) return 0;
  let n = 0;
  try {
    for (const x of (await sb('anmeldungen?select=*')).filter(a => anmOffen(a) && anmSmTeam(a) && !a.checkliste?.sm)) {
      const f = anmSmFund(x, d); if (f?.art !== 'da' || !f.team || !(f.nrOk || /^N-/i.test(String(f.p.mitgliedNr || '')))) continue;
      const da = (ui.anmRows || []).find(y => y.id === x.id) || x; await anmPatch(da, {checkliste: anmHaken(da, 'sm')}); n++; }
  } catch(e){ toast('Neuanmeldungen nicht nachgeführt: ' + e.message); }
  return n;
}
/* Block «Übertragen» in der Anmeldung */
function anmUebertragen(a){
  const ch = a.checkliste || {}, sm = anmSmTeam(a), smId = sm && anmSmId(a.teamId), m = !String(a.ccNr || '').trim() && (ui.foRows || []).filter(x => anmGleich(a, x)); let n = 0;
  const st = (ok, t) => ok ? '<span class="tag pau">erledigt</span>' : `<span class="tag eins">${t || 'offen'}</span>`;
  const z = (t, tag, h, k) => `<div class="anmueb"><i>${++n}</i><div><b>${t}</b> ${tag}<p class="hint">${h}</p>${k ? `<div class="toolbar" style="margin:0;flex-wrap:wrap">${k}</div>` : ''}</div></div>`;
  const f = sm ? anmSmFund(a) : null, da = f?.art === 'da', name = da && `${esc(f.p.vorname)} ${esc(f.p.nachname)}`, alt = da && String(f.p.mitgliedNr || '').trim(), team = esc(a.teamId ? tname(a.teamId) : ''), nr = esc(anmSmNr(a)), rolleFehlt = !!ANM_SM_ROLLE[a.rolle] && !(da && f.team && f.rolle === 'staff');
  const gut = da && f.team && f.nrOk && !rolleFehlt, mail = da ? f.p.email : anmSmMail(a), lz = 'dort das Lesezeichen «📦 FCF: Sportmember importieren» klicken und das Paket wählen.';
  const smTag = gut ? st(1) : da && f.team ? st(0, f.nrOk ? 'im Team, Rolle fehlt' : alt ? 'im Team, andere Nummer' : 'im Team, Nummer fehlt') : da ? st(0, 'schon da, nicht im Team') : st(ch.sm);
  const smText = gut ? `${name} ist im Team ${team}, mit der Nummer ${nr}.`
    : f?.art === 'mehrere' ? `<b>Den Namen gibt es in Sportmember mehrmals.</b> Bitte dort von Hand die richtige Person im Team ${team} erfassen, mit der Nummer ${nr}.`
    : !mail ? `Es fehlt eine E-Mail${da ? ' in Sportmember' : ''}. Ohne sie geht der Import nicht, bitte dort von Hand.`
    : (da && f.team ? `<b>${name} ist schon im Team ${team}.</b> ${f.nrOk ? 'Die Nummer stimmt, es fehlt nur die Rolle.' : `${alt ? `Dort steht die Nummer ${esc(alt)}` : 'Dort fehlt die Mitgliedsnummer'}, das Paket trägt ${nr} ein.`} Es wird niemand neu angelegt. Paket laden, Sportmember öffnen, ${lz}`
      : da ? `<b>${name} gibt es schon in Sportmember</b>, aber nicht im Team ${team}. Das Paket nimmt Name und E-Mail von dort, damit niemand doppelt entsteht. Paket laden, Sportmember öffnen, ${lz}`
      : `Paket laden, Sportmember öffnen, ${lz} Das legt die Person im Team ${team} an${ANM_SM_ROLLE[a.rolle] ? ' und setzt die Rolle' : ''}, mit der Nummer ${nr}.${f ? (f.gebAnders ? ` <b>Achtung: In Sportmember gibt es schon jemanden mit diesem Namen, aber mit Geburtsdatum ${anmDatum(f.gebAnders)}.</b> Ist es dieselbe Person, zuerst das Datum korrigieren.` : '') : ' Vorher schaut die App nach, ob es die Person dort schon gibt.'}`)
      + (smId ? '' : ' <b>Das Team ist in der Team-Zuordnung keinem oder mehreren Sportmember-Teams zugeteilt, darum die Datei aus dem Paket dort von Hand hochladen.</b>');
  const kannPaket = !gut && f?.art !== 'mehrere' && (mail || !f);
  return `<h3>Übertragen</h3>`
    + (m && m.length === 1 ? `<div class="notice warn">Schon in der Mitgliederliste aus Club Corner: <b>${esc(m[0].vorname)} ${esc(m[0].nachname)}</b>, PersonID ${esc(m[0].ccId)}. Nicht neu erfassen, nur Team oder Funktion ergänzen. <button type="button" class="btn sm" data-ueb="nr" data-nr="${esc(m[0].ccId)}">PersonID übernehmen</button></div>` : '')
    + (sm ? z('Sportmember', smTag, smText,
      `${gut ? '' : `<button type="button" class="btn ${ch.sm ? '' : 'pri'}" data-ueb="paket" ${kannPaket ? '' : 'disabled'}>${da && f.team && !f.nrOk ? 'Nummer nachtragen ⇩' : 'Paket laden ⇩'}</button>`}<a class="btn" style="text-decoration:none" href="https://www.sportmember.ch/club/members" target="_blank" rel="noopener">Sportmember öffnen ↗</a>${gut ? '' : `<a class="btn" style="text-decoration:none" href="${esc(smLesezeichen())}" onclick="event.preventDefault();toast('Einmalig in die Lesezeichenleiste ziehen, nicht klicken')" draggable="true">📦 FCF: Sportmember importieren</a>`}<button type="button" class="btn" data-ueb="pruefen" title="Lädt die Mitglieder frisch aus Sportmember und sucht nach Nummer und Name. Ändert dort nichts." ${ui.sm?.laden ? 'disabled' : ''}>In Sportmember nachschauen</button>`) : '')
    + z('Club Corner', st(ch.cc), 'Angaben links mit 📋 kopieren, Ausweis und Foto unten öffnen und dort hochladen. Zuerst suchen, ob es die Person schon gibt.', '<a class="btn" style="text-decoration:none" href="https://www.clubcorner.ch/vereine/1784/mitgliederverzeichnis" target="_blank" rel="noopener">Club Corner öffnen ↗</a>')
    + z('PersonID', a.ccNr ? `<span class="tag pau">${esc(a.ccNr)}</span>` : st(0), `Kommt mit dem nächsten Club-Corner-Import von selber, wenn Name und Geburtsdatum gleich sind. Sonst unten eintragen.${sm ? ' Danach ersetzt der nächste Import unter Importe › Sportmember die vorläufige Nummer.' : ''}`, '');
}
const foM = id => ui.foMap?.get(String(id));
const foUrl = m => { const u = m?.foto && ui.mgUrls?.[m.foto]; return u && u !== '-' ? u : ''; };
const foUrls = ids => mgUrls(ids.map(foM).filter(Boolean));
function foNeuZeichnen(){
  if (['mitglieder', 'namen', 'teamseite', 'mein', 'person'].includes(ui.view)) render(); else if (ui.view === 'bewertung') bwRender();
  document.querySelectorAll('#dlg [data-foid]').forEach(el => { const u = foUrl(foM(el.dataset.foid)); if (u && el.tagName !== 'IMG') el.outerHTML = `<img class="${el.className}" style="${el.getAttribute('style') || ''}" src="${esc(u)}" alt="">`; });
}
const bwIni = p => esc((p.vorname || '?')[0] + (p.nachname || '')[0]);
const bwAv = p => { const u = foUrl(foM(p.id)); return u ? `<img class="bwav" src="${esc(u)}" alt="">` : `<span class="bwav">${bwIni(p)}</span>`; };
/* Kopf im Bewertungsfenster und Profil: Foto gross, für die Leitung «Club Corner ↗» */
function bwKopf(p){
  const m = foM(p.id), u = foUrl(m);
  if (m?.foto && !u) foUrls([p.id]);
  const bild = u ? `<img class="bwkopfbild" src="${esc(u)}" alt="">` : `<span class="bwkopfbild leer" data-foid="${esc(p.id)}">${bwIni(p)}</span>`;
  const cc = foLeitung() ? (m ? mgCcLink(m) : `${MG_CC}?mitgliederverzeichnis_search%5Bname_vorname%5D=${encodeURIComponent(p.nachname || '')}&commit=Filtern`) : '';
  return `<div class="bwkopf">${bild}<div><div class="hint" style="margin:0 0 6px">${m?.foto ? 'Foto aus Club Corner' : 'Noch kein Foto'}</div>${cc ? `<a class="btn sm" href="${esc(cc)}" target="_blank" rel="noopener">Club Corner ↗</a>` : ''}</div></div>`;
}

/* ----- Aufstellung fürs Spiel: eigene Seite (aufstellung/) in einem Rahmen über dem Inhalt. Der Rahmen bleibt beim Zeichnen der App stehen, damit Uhr und Eingaben weiterlaufen ----- */
const aufTeams = () => foLeitung() ? nlTeams().filter(t => nlSpieler(t.id).length) : nlTeams();
V.aufstellung = () => pageTop('Aufstellung', false) + (!nlDarf() ? '<div class="card empty">Die Aufstellung gibt es für Trainer mit Team und für die Sportleitung.</div>' : ui.aufFertig && !aufTeams().length ? '<div class="card empty">Noch kein Team mit Spielerinnen und Spielern.</div>' : '<div class="card empty">Aufstellung wird geladen …</div>');
async function aufLaden(){ await foLaden(); ui.nlSp ||= await sbAll('spieler').catch(() => []); ui.aufFertig = true; }
function aufZeigen(ok){
  const an = ok && ui.view === 'aufstellung' && !!src && !ui.mfa && !conflict && nlDarf(), el = $('#auf');
  document.documentElement.classList.toggle('aufan', an && !!el); if (el) el.hidden = !an;
  if (an && !el && !ui.aufLaedt) { ui.aufLaedt = true; aufLaden().finally(() => { ui.aufLaedt = false; if (ui.view !== 'aufstellung' || !src) return; const l = aufTeams(); if (l.length) aufRahmen(l); render(); }); }
}
function aufRahmen(l){
  let t = ''; try { t = localStorage.getItem('fcf_auf_team') || ''; } catch(e){}
  const el = document.createElement('div'); el.id = 'auf';
  el.innerHTML = `<iframe src="aufstellung/?t=${encodeURIComponent((l.find(x => x.id === t) || l[0]).id)}" aria-label="Aufstellung" allow="web-share; screen-wake-lock; autoplay; clipboard-write"></iframe>`; document.body.append(el);
}
/* Beim Abmelden auch zwischengespeicherte Spiele vom Gerät löschen */
function aufWeg(speicher){ if (!speicher) try { $('#auf iframe')?.contentWindow.fcfStand?.(); } catch(e){}   // letzten Stand sichern
  $('#auf')?.remove(); document.documentElement.classList.remove('aufan'); ui.aufFertig = false; if (speicher) try { Object.keys(localStorage).filter(k => k.startsWith('fcf_auf_')).forEach(k => localStorage.removeItem(k)); } catch(e){} }
const aufDunkel = () => { const h = document.documentElement; return h.dataset.theme === 'dark' || (!h.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); };
const aufFarbe = () => { const d = $('#auf iframe')?.contentDocument; if (d) d.documentElement.dataset.theme = aufDunkel() ? 'dark' : 'light'; };
window.fcfAuf = {
  dunkel: aufDunkel, vorschau: () => !!src?.vorschau, offen: () => ui.view === 'aufstellung' && !!src, nutzung: () => nutzung(), rpc: sbRpc, lesen: p => sb(p),
  teams: () => aufTeams().map(t => ({id: t.id, name: t.name})), team: id => { try { localStorage.setItem('fcf_auf_team', id); } catch(e){} },
  trainer: () => trAn(), start: () => { const x = ui.aufStart; ui.aufStart = null; return x; },
  zurueck: () => { ui.view = trAn() ? 'spiele' : 'dashboard'; if (ui.trD) ui.trD.zeit = 0; render(); window.scrollTo(0, 0); },
  kader: async tid => { await aufLaden(); return nlSpieler(tid).map(m => ({id: m.ccId, vn: m.vorname, nn: m.nachname})); },
  spielplan: async tid => { try { const d = await (await fetch(`${sbCfg().url}/functions/v1/heimspiele?alles=1`, {signal: AbortSignal.timeout(6000)})).json(); return (d.kommend || d.naechste || []).filter(x => HS_TEAM[x.team] === tid).map(x => ({d: x.datum, z: x.anstoss || '', g: x.gegner || '', ort: x.ort || '', heim: x.heim !== false, art: x.art || ''})); } catch(e){ return []; } },
  foto: async (pfad, blob) => { await sbStorage('POST', `object/spielfotos/${pfad}`, blob, {'Content-Type': 'image/jpeg'}); await sbRpc('au_foto', {p: pfad}); },
  fotoUrls: async l => { if (!l.length) return {}; const r = await sbStorage('POST', 'object/sign/spielfotos', JSON.stringify({expiresIn: 7200, paths: l}), {'Content-Type': 'application/json'}); return Object.fromEntries((r || []).filter(x => x.signedURL).map(x => [x.path, sbCfg().url + '/storage/v1' + x.signedURL])); },
  fotoWeg: async l => { await sbStorage('DELETE', 'object/spielfotos', JSON.stringify({prefixes: l}), {'Content-Type': 'application/json'}); for (const p of l) await sbRpc('au_foto', {p, weg: true}); },
  melden: async id => { await fetch(`${sbCfg().url}/functions/v1/eltern`, {method: 'POST', headers: {'Content-Type': 'application/json', apikey: sbCfg().key, Authorization: `Bearer ${await sbToken()}`}, body: JSON.stringify({aktion: 'melden', id})}); },
};
