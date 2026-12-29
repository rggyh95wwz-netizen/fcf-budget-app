"use strict";
/* ---------- GitHub (Daten im privaten Repo, Speichern als Commit) ---------- */
const GH_DEFAULT = {repo: 'rggyh95wwz-netizen/fcf-budget', branch: 'main'};
const GH_KEY = 'fcf_budget_gh_v1';
function ghCfg(){ try { return JSON.parse(localStorage.getItem(GH_KEY) || sessionStorage.getItem(GH_KEY) || 'null'); } catch(e){ return null; } }
async function gh(path, opt = {}){
  const base = src.proxy ? '/api/repo' : `https://api.github.com/repos/${src.repo}`;
  const r = await fetch(`${base}${path ? "/" + path : ""}`, {...opt, headers: {...(src.proxy ? {} : {Authorization: `Bearer ${src.token}`}), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? {'Content-Type': 'application/json'} : {})}});
  if (!r.ok) { const e = new Error((await r.json().catch(() => ({}))).message || r.statusText); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
const b64utf8 = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\n/g, '')), c => c.charCodeAt(0)));
async function ghTree(sha){ const t = await gh(`git/trees/${sha}?recursive=1`); const m = {}; t.tree.filter(x => x.type === 'blob').forEach(x => m[x.path] = x.sha); return m; }
async function ghLoad(){
  src.head = (await gh(`git/ref/heads/${src.branch}`)).object.sha;
  src.tree = await ghTree(src.head); src.cache = {};
  const paths = Object.keys(src.tree).filter(p => p.startsWith('daten/'));
  await Promise.all(paths.map(async p => { src.cache[p] = b64utf8((await gh(`git/blobs/${src.tree[p]}`)).content); }));
}
async function ghLogin(form){
  const token = form.token.trim(), repo = (form.repo || GH_DEFAULT.repo).trim();
  if (!token) return toast('Bitte Zugangsschlüssel eingeben');
  const s = {kind: 'gh', token, repo, branch: GH_DEFAULT.branch};
  try {
    const prev = src; src = s;
    const info = await gh(''); s.push = !!info.permissions?.push;
    const u = await fetch('https://api.github.com/user', {headers: {Authorization: `Bearer ${token}`}}).then(r => r.ok ? r.json() : {});
    s.user = u.login || ''; src = prev;
    const cfg = JSON.stringify({token, repo, user: s.user});
    try { localStorage.removeItem(GH_KEY); sessionStorage.removeItem(GH_KEY); (form.merken ? localStorage : sessionStorage).setItem(GH_KEY, cfg); } catch(e){}
    await openSource(s);
  } catch(e){ src = null; toast(e.status === 401 ? 'Zugangsschlüssel ungültig' : e.status === 404 ? `Kein Zugriff auf ${repo}. Schlüssel braucht Zugriff auf dieses Repo.` : 'Anmeldung fehlgeschlagen: ' + e.message); render(); }
}
function ghLogout(){ if (src?.proxy) { location.href = '/cdn-cgi/access/logout'; return; } try { localStorage.removeItem(GH_KEY); sessionStorage.removeItem(GH_KEY); } catch(e){} src = null; D = emptyData(); migrate(); render(); }
async function ghSave(changes, deletes){
  for (let attempt = 0; attempt < 3; attempt++) {
    const head = (await gh(`git/ref/heads/${src.branch}`)).object.sha;
    let remoteMoved = false;
    if (head !== src.head) {
      const remote = await ghTree(head);
      const clash = Object.keys(changes).find(p => remote[p] !== src.tree[p]);
      if (clash) { conflict = clash; return false; }
      remoteMoved = true; src.head = head;
      Object.entries(remote).forEach(([p, sha]) => { if (!(p in changes)) src.tree[p] = sha; });
    }
    const base = await gh(`git/commits/${head}`);
    const entries = Object.entries(changes).map(([path, content]) => ({path, mode: '100644', type: 'blob', content}))
      .concat(deletes.map(path => ({path, mode: '100644', type: 'blob', sha: null})));
    const tree = await gh('git/trees', {method: 'POST', body: JSON.stringify({base_tree: base.tree.sha, tree: entries})});
    const files = Object.keys(changes).concat(deletes).map(p => p.replace(/^daten\//, '')).join(', ');
    const commit = await gh('git/commits', {method: 'POST', body: JSON.stringify({message: `App: ${files.length > 120 ? Object.keys(changes).length + ' Dateien' : files} geändert${src.user ? ' (' + src.user + ')' : ''}`, tree: tree.sha, parents: [head]})});
    try { await gh(`git/refs/heads/${src.branch}`, {method: 'PATCH', body: JSON.stringify({sha: commit.sha})}); }
    catch(e){ if (e.status === 422) continue; throw e; }
    src.head = commit.sha; src.tree = await ghTree(commit.sha);
    if (remoteMoved) toast('Änderungen von Kolleg/innen wurden zusammengeführt');
    return true;
  }
  throw new Error('Repo wurde gleichzeitig geändert, bitte neu laden');
}
async function ghCheckRemote(){
  if (src?.kind !== 'gh' || dirty || saving || conflict) return;
  try { const head = (await gh(`git/ref/heads/${src.branch}`)).object.sha; if (head !== src.head) { await openSource(src, true); toast('Neue Änderungen geladen'); } } catch(e){}
}
async function fsFile(path, create){
  const parts = path.split('/'); const name = parts.pop();
  const d = await getSub(src.root, parts, create); return d.getFileHandle(name, {create});
}
async function readText(path){
  if (src.kind === 'gh' || src.kind === 'sb') return src.cache[path] ?? null;
  if (src.kind === 'files') { const f = src.files[path]; if (!f) return null; lastMod[path] = f.lastModified; return f.text(); }
  try { const f = await (await fsFile(path, false)).getFile(); lastMod[path] = f.lastModified; return await f.text(); } catch(e){ return null; }
}
async function listSaisons(){
  if (src.kind === 'sb') return src.saisonIds;
  if (src.kind === 'gh') return [...new Set(Object.keys(src.tree).map(p => (p.match(/^daten\/saisons\/([^/]+)\//) || [])[1]).filter(Boolean))].sort();
  if (src.kind === 'files') return [...new Set(Object.keys(src.files).map(p => (p.match(/^daten\/saisons\/([^/]+)\//) || [])[1]).filter(Boolean))].sort();
  try { const d = await getSub(src.root, ['daten', 'saisons'], false); const out = []; for await (const [n, h] of d.entries()) if (h.kind === 'directory') out.push(n); return out.sort(); } catch(e){ return []; }
}
async function readAll(){
  lastText = {}; lastMod = {};
  const rd = async p => { const t = await readText(p); if (t !== null) lastText[p] = t; return t; };
  const pers = await rd('daten/stammdaten/personen.csv');
  if (pers === null) return null;
  const ein = JSON.parse(await rd('daten/stammdaten/einstellungen.json') || '{}');
  const d = {version: 2, verein: ein.verein || emptyData().verein, einstellungen: ein.einstellungen || emptyData().einstellungen,
    personen: fromCSV('personen', pers), teams: fromCSV('teams', await rd('daten/stammdaten/teams.csv') || ''),
    funktionen: fromCSV('funktionen', await rd('daten/stammdaten/funktionen.csv') || ''),
    budgetPositionen: fromCSV('budgetpositionen', await rd('daten/stammdaten/budgetpositionen.csv') || ''), saisons: [],
    matArtikel: fromCSV('material_artikel', await rd('daten/stammdaten/material_artikel.csv') || ''), matBuchungen: fromCSV('material_buchungen', await rd('daten/stammdaten/material_buchungen.csv') || ''), ausSets: fromCSV('ausstattung_sets', await rd('daten/stammdaten/ausstattung_sets.csv') || '')};
  for (const id of await listSaisons()) {
    const b = `daten/saisons/${id}/`;
    const meta = JSON.parse(await rd(b + 'saison.json') || '{}');
    const s = {id, name: meta.name || id, status: meta.status || 'planung', notiz: meta.notiz || '', teamBudget: {}, teamEckdaten: {}, erfassung: {H1: {}, H2: {}}, belege: {H1: {}, H2: {}},
      zuordnungen: fromCSV('zuordnungen', await rd(b + 'zuordnungen.csv') || '').map(z => ({...z, personId: z.personId || null, budgetManuell: isSet(z.budgetManuell) ? z.budgetManuell : null}))};
    fromCSV('teambudget', await rd(b + 'teambudget.csv') || '').forEach(r => { (s.teamBudget[r.teamId] ||= {})[r.positionId] = r.betrag; });
    fromCSV('team_eckdaten', await rd(b + 'team_eckdaten.csv') || '').forEach(r => { (s.teamEckdaten[r.teamId] ||= {})[r.feld] = r.wert; });
    fromCSV('erfassung', await rd(b + 'erfassung.csv') || '').forEach(r => { const {halbjahr, zuordnungId, ...e} = r; Object.keys(e).forEach(k => { if (e[k] === '' || e[k] === false) delete e[k]; }); (s.erfassung[halbjahr] ||= {})[zuordnungId] = e; });
    fromCSV('belege', await rd(b + 'belege.csv') || '').forEach(r => { const {halbjahr, personId, ...x} = r; (s.belege[halbjahr] ||= {})[personId] = x; });
    s.ausgaben = fromCSV('ausgaben', await rd(b + 'ausgaben.csv') || '');
    s.spesenAbr = fromCSV('spesen_abr', await rd(b + 'spesen_abr.csv') || '');
    s.gutscheine = fromCSV('gutscheine', await rd(b + 'gutscheine.csv') || '');
    d.saisons.push(s);
  }
  if (!d.saisons.length) d.saisons = emptyData().saisons;
  return d;
}
async function saveAll(force){
  if (!src || readOnly() || saving) return;
  saving = true;
  try {
    const files = serialize();
    if (src.kind === 'sb') {
      const changes = {}; Object.entries(files).forEach(([p, t]) => { if (lastText[p] !== t) changes[p] = t; });
      const ids = new Set(D.saisons.map(s => s.id)), delS = src.saisonIds.filter(id => !ids.has(id));
      if (!Object.keys(changes).length && !delS.length) { dirty = false; return; }
      try { await sbSave(changes, delS); }
      catch(e){ dirty = false; saving = false; toast('Nicht gespeichert: ' + e.message); await openSource(src, true); return; }
      Object.assign(lastText, changes); src.saisonIds = [...ids].sort(); dirty = false;
      if (Object.entries(serialize()).some(([p, t]) => lastText[p] !== t)) setTimeout(() => saveAll(), 100);
      return;
    }
    if (src.kind === 'gh') {
      const changes = {}; Object.entries(files).forEach(([p, t]) => { if (lastText[p] !== t) changes[p] = t; });
      const ids = new Set(D.saisons.map(s => s.id));
      const deletes = Object.keys(src.tree).filter(p => { const m = p.match(/^daten\/saisons\/([^/]+)\//); return m && !ids.has(m[1]); });
      if (!Object.keys(changes).length && !deletes.length) { dirty = false; return; }
      if (force) { src.head = (await gh(`git/ref/heads/${src.branch}`)).object.sha; src.tree = await ghTree(src.head); }
      if (!(await ghSave(changes, deletes))) { render(); return; }
      Object.assign(lastText, changes); deletes.forEach(p => delete lastText[p]);
      conflict = null; dirty = false;
      if (Object.keys(serialize()).some(p => serialize()[p] !== lastText[p])) setTimeout(() => saveAll(), 100);
      return;
    }
    for (const [path, text] of Object.entries(files)) {
      if (lastText[path] === text) continue;
      const fh = await fsFile(path, true);
      if (!force) { const cur = await fh.getFile(); if (lastMod[path] && cur.lastModified > lastMod[path] && (await cur.text()) !== lastText[path]) { conflict = path; render(); return; } }
      const w = await fh.createWritable(); await w.write(text); await w.close();
      lastText[path] = text; lastMod[path] = (await fh.getFile()).lastModified;
    }
    // gelöschte Saisons entfernen
    const ids = new Set(D.saisons.map(s => s.id));
    try { const d = await getSub(src.root, ['daten', 'saisons'], false); for (const id of await listSaisons()) if (!ids.has(id)) { await d.removeEntry(id, {recursive: true}); Object.keys(lastText).filter(p => p.startsWith(`daten/saisons/${id}/`)).forEach(p => delete lastText[p]); } } catch(e){}
    conflict = null; dirty = false;
  } catch(e){ toast('Speichern fehlgeschlagen: ' + e.message); }
  finally { saving = false; renderNav(); }
}
function persist(){
  if (!src) return;
  if (readOnly()) { toast(src.vorschau ? 'Vorschau: Änderungen werden nicht gespeichert' : 'Nur-Lesen-Modus: Änderungen werden nicht gespeichert'); return; }
  if (!(src.kind === 'sb' && istTrainer())) jsSync();
  dirty = true; renderNav();
  clearTimeout(saveTimer); saveTimer = setTimeout(() => saveAll(), src.kind === 'gh' ? 2000 : src.kind === 'sb' ? 800 : 400);
}
async function saveNow(){ clearTimeout(saveTimer); await saveAll(); if (!conflict) toast('Gespeichert'); }
function saveUi(){ try { localStorage.setItem(LS_UI, JSON.stringify({view:ui.view, saison:ui.saison, hj:ui.hj, stamm:ui.stamm, stat:ui.stat, open:ui.open})); } catch(e){} }
function download(name, text, type = 'text/plain'){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: type + ';charset=utf-8'})); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function getSub(dir, path, create){
  let h = dir; for (const part of path) h = await h.getDirectoryHandle(part, {create}); return h;
}
async function writeTo(pathArr, name, text){
  const d = await getSub(src.root, pathArr, true);
  const fh = await d.getFileHandle(name, {create: true}); const w = await fh.createWritable(); await w.write(text); await w.close();
}
const idb = (mode, fn) => new Promise((res, rej) => {
  const r = indexedDB.open('fcf_budget', 1); r.onupgradeneeded = () => r.result.createObjectStore('h');
  r.onsuccess = () => { const tx = r.result.transaction('h', mode); const q = fn(tx.objectStore('h')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); };
  r.onerror = () => rej(r.error);
});
async function openSource(s, quiet){
  aufWeg();
  const prev = src; src = s;
  if (s.kind === 'gh') { try { await ghLoad(); } catch(e){ src = prev; toast('Laden fehlgeschlagen: ' + e.message); render(); return; } }
  if (s.kind === 'sb') { try { await sbLoad(); } catch(e){ src = null; if (e.mfa) { ui.mfa = {laden: true}; render(); mfaStart(); return; } if (!e.noAccess && /jwt|token|refresh|angemeldet/i.test(e.message)) { sbSess = null; try { localStorage.removeItem(SB_SESS_KEY); } catch(x){} } toast(e.noAccess ? e.message : 'Laden fehlgeschlagen: ' + e.message); render(); return; } }
  const d = await readAll();
  if (!d) {
    if (s.kind === 'fs' && confirm(`Im Ordner "${s.root.name}" gibt es noch keine Daten (daten/stammdaten/personen.csv). Neue, leere Datenstruktur anlegen?`)) {
      D = emptyData(); migrate(); noData = false; await saveAll(true); render(); return;
    }
    src = prev; toast(s.kind === 'gh' ? `Im Repo ${s.repo} gibt es keinen Ordner daten/.` : 'Keine Daten gefunden. Bitte den Repo-Ordner "fcf-budget" wählen.'); render(); return;
  }
  D = d; noData = false; conflict = null; dirty = false; migrate();
  const direkt = !!(ui.direkt || ui.hilfeZiel || ui.link || ui.mbZiel || GS_URL); ansStart(quiet, direkt);
  if (ui.hilfeZiel) ui.view = 'hilfe';
  else if (s.kind === 'sb' && istTrainer() && (!quiet && !(ui.direkt && src.modus) || !TRAINER_VIEWS.includes(ui.view))) ui.view = 'mein';
  ui.direkt = false;
  if (!quiet) { hjNachDatum(); let gespeichert = null; try { gespeichert = localStorage.getItem('fcf_sc'); } catch(e){} if (gespeichert === null && src?.personId && scListe().includes(src.personId)) ui.sc = src.personId; }
  if (ui.link) { const l = ui.link; ui.link = null; if (l.saison && D.saisons.some(x => x.id === l.saison)) ui.saison = l.saison; if (l.hj) ui.hj = l.hj; if (l.sc && (l.sc === '-' || scListe().includes(l.sc))) ui.sc = l.sc; }
  if (src.modus === 'sportchef' && !quiet) ui.sc = src.personId;
  if (s.kind === 'sb' && rolle() === 'shop' && !ui.hilfeZiel) ui.view = 'einloesen';
  if (s.kind === 'sb' && rolle() === 'medien' && !['berichte', 'hilfe'].includes(ui.view)) ui.view = 'berichte';
  if (s.kind === 'sb' && rolle() === 'geschaeftsstelle' && !ui.hilfeZiel) ui.view = 'anmeldungen';
  /* Stift auf der Webseite: genau diese News öffnen (matchberichte.js, zielOeffnen) */
  if (ui.mbZiel && s.kind === 'sb') { if (mbDarf() || rolle() === 'medien') ui.view = 'berichte'; else { ui.mbZiel = null; toast('News und Matchberichte sind für dich nicht freigeschaltet'); } }
  if (GS_URL && (s.kind !== 'sb' || ['shop', 'admin', 'sportchef'].includes(rolle()))) { ui.view = 'einloesen'; const c = GS_URL; GS_URL = ''; history.replaceState(null, '', location.pathname); setTimeout(() => gsPruefen(c), 0); }
  if (s.kind === 'fs') { try { await idb('readwrite', st => st.put(s.root, 'dir')); } catch(e){} }
  if (!quiet) toast(s.kind === 'sb' ? `Angemeldet als ${src.user} (${ROLLEN[src.rolle]})` : `${D.personen.length} Personen, ${D.saisons.length} Saisons geladen${readOnly() ? ' (nur lesen)' : ''}`);
  render();
  if (!quiet && s.kind === 'sb' && istTrainer() && !ui.ansFrage) setTimeout(profilHinweis, 400);
}
async function connectFolder(){
  if (!window.showDirectoryPicker) { $('#dirIn').value = ''; $('#dirIn').click(); return; }
  try { await openSource({kind: 'fs', root: await window.showDirectoryPicker({id: 'fcfbudget', mode: 'readwrite'})}); }
  catch(e){ if (e.name !== 'AbortError') toast(e.message); }
}
async function reconnect(){
  try {
    const h = await idb('readonly', st => st.get('dir')); if (!h) return connectFolder();
    if ((await h.requestPermission({mode: 'readwrite'})) === 'granted') await openSource({kind: 'fs', root: h});
  } catch(e){ connectFolder(); }
}
async function reloadData(){ if (src) { await openSource(src); } }
function parseDataText(t){
  t = t.trim().replace(/^window\.FCF_DATEN\s*=\s*/, '').replace(/;\s*$/, '');
  const d = JSON.parse(t); if (!d.personen || !d.saisons) throw new Error('Keine FCF-Daten'); return d;
}
function load(){ D = emptyData(); noData = true; migrate(); }
function emptyData(){
  return {version:2, verein:{name:'FC Frauenfeld', kurz:'FCF', adresse:'', plz:'', ort:'', email:'', visum:'', zahlungshinweis:''},
    einstellungen:{ahvSatz:6.4, ahvFreigrenze:2300, ahvBasis:'total', ansatzGrund:10, jsWerte:[{wert:10,label:'J+S gültig'},{wert:2,label:'ohne J+S'}], jsAuto:'', jsBetrag:10, treueStufen:[{bis:1,wert:0},{bis:4,wert:2},{bis:9,wert:4},{bis:99,wert:6}]},
    personen:[], teams:[], funktionen:[], budgetPositionen:[], matArtikel:[], matBuchungen:[], ausSets:[], saisons:[{id:'2026-27', name:'Saison 2026/27', status:'planung', teamBudget:{}, teamEckdaten:{}, zuordnungen:[], erfassung:{H1:{},H2:{}}, belege:{H1:{},H2:{}}, notiz:''}]};
}
function migrate(){
  D.matArtikel ||= []; D.matBuchungen ||= []; D.ausSets ||= [];
  D.saisons.forEach(s => { s.gutscheine ||= []; });
  D.saisons.forEach(s => { s.erfassung ||= {H1:{}, H2:{}}; s.belege ||= {H1:{}, H2:{}}; s.teamBudget ||= {}; s.teamEckdaten ||= {}; });
  D.saisons.sort((a, b) => a.id.localeCompare(b.id));
  if (!D.saisons.find(s => s.id === ui.saison)) ui.saison = (D.saisons.find(s => s.status === 'laufend') || D.saisons[D.saisons.length - 1]).id;
  reindex();
}
