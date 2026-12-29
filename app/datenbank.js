"use strict";
/* ---------- Speichern / Laden (Git-Repo mit CSV-Dateien) ----------
   Struktur im Repo:
     daten/stammdaten/personen.csv, teams.csv, funktionen.csv, budgetpositionen.csv, einstellungen.json
     daten/saisons/<id>/saison.json, zuordnungen.csv, teambudget.csv, team_eckdaten.csv, erfassung.csv, belege.csv
   Jede Änderung wird sofort in die CSV-Dateien geschrieben (nur geänderte Dateien).
   Commit/Push/Pull macht Git (GitHub Desktop oder Obsidian Git). */
const SCHEMA = {
  personen: {cols: ['id','anrede','vorname','nachname','adresse','plz','ort','email','telefon','iban','ahvNr','ahvPflicht','eintritt','aktiv','notiz','ccId','ccRollen','geburtsdatum','jsBis','jsDiplom'], num: ['eintritt'], bool: ['aktiv'], sort: 'id'},
  teams: {cols: ['id','name','kategorie','aktiv','ccTeamId'], bool: ['aktiv'], nul: ['ccTeamId']},
  funktionen: {cols: ['id','name','bereich','abrechnung','spesenanteil','pauschaleHJ','ansatzEinsatz','bonusAb','bonus'], num: ['spesenanteil','pauschaleHJ','ansatzEinsatz','bonusAb','bonus']},
  budgetpositionen: {cols: ['id','gruppe','art','name']},
  zuordnungen: {cols: ['id','personId','teamId','funktionId','rolle','trainings','spiele','einheitenBudget','grund','js','treue','faktor','pauschaleH1','pauschaleH2','ansatzEinsatz','budgetEinsaetze','budgetManuell','notiz'], num: ['trainings','spiele','einheitenBudget','grund','js','treue','faktor','pauschaleH1','pauschaleH2','ansatzEinsatz','budgetEinsaetze','budgetManuell'], sort: 'id'},
  teambudget: {cols: ['teamId','positionId','betrag'], num: ['betrag']},
  team_eckdaten: {cols: ['teamId','feld','wert'], num: ['wert']},
  erfassung: {cols: ['halbjahr','zuordnungId','einheiten','einsaetze','ok','manuell','korrektur','bemerkung','status','statusAm','statusVon','verzicht','stimmt','vzArt'], num: ['einheiten','einsaetze','manuell','korrektur'], bool: ['ok'], nul: ['status','statusAm','statusVon','verzicht','stimmt','vzArt']},
  belege: {cols: ['halbjahr','personId','status','datum','brutto','spesen','ahv','nachtrag','notiz','gutschein'], num: ['brutto','spesen','ahv','gutschein'], bool: ['nachtrag']},
  ausgaben: {cols: ['id','teamId','halbjahr','datum','art','positionId','text','betrag','beleg','erfasstVon','personId','anzahl','pruefung','pruefNotiz','zahlweg','absprache','weiter','weiterAn'], num: ['betrag','anzahl','weiter'], nul: ['pruefung','pruefNotiz','zahlweg','absprache','weiter','weiterAn']},
  material_artikel: {cols: ['id','name','einheit','notiz','aktiv'], bool: ['aktiv']},
  material_buchungen: {cols: ['id','datum','typ','artikelId','menge','betrag','teamId','positionId','saison','halbjahr','text','beleg','gruppe','erfasstVon','gratis'], num: ['menge','betrag'], bool: ['gratis'], sort: 'id'},
  ausstattung_sets: {cols: ['id','name','inhalt','betrag','link','aktiv'], num: ['betrag'], bool: ['aktiv']},
  gutscheine: {cols: ['id','code','personId','teamId','setId','betrag','betragEff','status','gueltigBis','erstelltAm','erstelltVon','eingeloestAm','eingeloestVon','notiz','mitgliedId','empfaenger','mail'], num: ['betrag','betragEff'], sort: 'id'},
  spesen_abr: {cols: ['teamId','halbjahr','status','spiele','vorschuss','empfaengerId','eingereichtAm','eingereichtVon','geprueftAm','geprueftVon','ausbezahltAm','notiz','adminBetrag','abschlussBetrag','adminPersonId','abschlussPersonId'], num: ['spiele','vorschuss','adminBetrag','abschlussBetrag']},
};
let src = null;          // {kind:'gh', repo, token, head, tree, cache} | {kind:'fs', root} | {kind:'files', files} (nur lesen)
let lastText = {};       // zuletzt gelesener/geschriebener Inhalt pro Datei
let lastMod = {};        // lastModified pro Datei beim Lesen/Schreiben
let conflict = null;     // Pfad einer extern geänderten Datei
let saveTimer = null, saving = false;
const readOnly = () => src?.kind === 'files' || (src?.kind === 'gh' && !src.push) || !!src?.vorschau;   // Vorstand darf seit 2026-12-19 bearbeiten (wie Sportchef, plus freigeben)

function csvCell(v){ if (v === null || v === undefined) return ''; const s = typeof v === 'boolean' ? (v ? 'ja' : 'nein') : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function toCSV(name, rows){
  const sc = SCHEMA[name];
  return [sc.cols.join(',')].concat(rows.map(r => sc.cols.map(c => csvCell(r[c])).join(','))).join('\n') + '\n';
}
function fromCSV(name, text){
  const sc = SCHEMA[name]; const rows = parseCSV(text); if (!rows.length) return [];
  const head = rows[0].map(h => h.trim());
  return rows.slice(1).map(r => {
    const o = {}; head.forEach((h, i) => { o[h] = r[i] ?? ''; });
    (sc.num || []).forEach(k => { o[k] = o[k] === '' || o[k] === undefined ? (k === 'budgetManuell' || k === 'manuell' || k === 'korrektur' || k === 'einheiten' || k === 'einsaetze' || k === 'eintritt' || k === 'spiele' || k === 'vorschuss' || k === 'betragEff' || k === 'adminBetrag' || k === 'abschlussBetrag' || k === 'anzahl' || (name === 'belege' && ['brutto', 'spesen', 'ahv'].includes(k)) ? '' : 0) : num(o[k]); });
    (sc.bool || []).forEach(k => { o[k] = ['ja', 'true', '1', 'x'].includes(String(o[k]).toLowerCase()); });
    return o;
  });
}
const byKey = (...ks) => (a, b) => { for (const k of ks) { const r = String(a[k] ?? '').localeCompare(String(b[k] ?? ''), 'de', {numeric: true}); if (r) return r; } return 0; };
function serialize(){
  const f = {};
  f['daten/stammdaten/personen.csv'] = toCSV('personen', [...D.personen].sort(byKey('id')));
  f['daten/stammdaten/teams.csv'] = toCSV('teams', D.teams);
  f['daten/stammdaten/funktionen.csv'] = toCSV('funktionen', D.funktionen);
  f['daten/stammdaten/budgetpositionen.csv'] = toCSV('budgetpositionen', D.budgetPositionen);
  f['daten/stammdaten/material_artikel.csv'] = toCSV('material_artikel', D.matArtikel || []);
  f['daten/stammdaten/material_buchungen.csv'] = toCSV('material_buchungen', [...(D.matBuchungen || [])].sort(byKey('id')));
  f['daten/stammdaten/ausstattung_sets.csv'] = toCSV('ausstattung_sets', D.ausSets || []);
  f['daten/stammdaten/einstellungen.json'] = JSON.stringify({verein: D.verein, einstellungen: D.einstellungen}, null, 2) + '\n';
  D.saisons.forEach(s => {
    const b = `daten/saisons/${s.id}/`;
    f[b + 'saison.json'] = JSON.stringify({id: s.id, name: s.name, status: s.status, notiz: s.notiz || ''}, null, 2) + '\n';
    f[b + 'zuordnungen.csv'] = toCSV('zuordnungen', [...s.zuordnungen].sort(byKey('id')).map(z => ({...z, budgetManuell: isSet(z.budgetManuell) ? z.budgetManuell : ''})));
    f[b + 'teambudget.csv'] = toCSV('teambudget', Object.entries(s.teamBudget).flatMap(([t, x]) => Object.entries(x).filter(([, v]) => isSet(v) && num(v)).map(([k, v]) => ({teamId: t, positionId: k, betrag: v}))).sort(byKey('teamId', 'positionId')));
    f[b + 'team_eckdaten.csv'] = toCSV('team_eckdaten', Object.entries(s.teamEckdaten).flatMap(([t, x]) => Object.entries(x).filter(([, v]) => isSet(v)).map(([k, v]) => ({teamId: t, feld: k, wert: v}))).sort(byKey('teamId', 'feld')));
    f[b + 'erfassung.csv'] = toCSV('erfassung', ['H1', 'H2'].flatMap(h => Object.entries(s.erfassung[h] || {}).map(([zid, e]) => ({halbjahr: h, zuordnungId: zid, ...e, ok: e.ok ? true : ''}))).sort(byKey('halbjahr', 'zuordnungId')));
    f[b + 'ausgaben.csv'] = toCSV('ausgaben', [...(s.ausgaben || [])].sort(byKey('id')));
    f[b + 'spesen_abr.csv'] = toCSV('spesen_abr', [...(s.spesenAbr || [])].sort(byKey('teamId', 'halbjahr')));
    f[b + 'gutscheine.csv'] = toCSV('gutscheine', [...(s.gutscheine || [])].sort(byKey('id')));
    f[b + 'belege.csv'] = toCSV('belege', ['H1', 'H2'].flatMap(h => Object.entries(s.belege[h] || {}).map(([pid, x]) => ({halbjahr: h, personId: pid, ...x}))).sort(byKey('halbjahr', 'personId')));
  });
  return f;
}
/* ---------- Supabase (Datenbank mit Rollen, Anmeldung per E-Mail-Code) ----------
   Rollen: admin (alles), sportchef (alles ausser IBAN/AHV, Einstellungen, Auszahlungsstatus), trainer (eigene Teams).
   Die Regeln setzt die Datenbank durch (Row Level Security, siehe supabase/schema.sql). Die App blendet nur passend ein. */
const SB_DEFAULT = {url: 'https://sudpqpimuisvokekmdoz.supabase.co', key: 'sb_publishable_vekaxTTjmKfxeOYfKZfmaA_XMZL3cGN'};   // Supabase-Projekt: Project URL und anon/publishable key (öffentlich, kein Geheimnis)
const SB_CFG_KEY = 'fcf_budget_sb_cfg_v1', SB_SESS_KEY = 'fcf_budget_sb_v1';
const sbCfg = () => { try { const c = JSON.parse(localStorage.getItem(SB_CFG_KEY) || 'null'); if (c?.url && c?.key) return c; } catch(e){} return SB_DEFAULT.url ? SB_DEFAULT : null; };
let sbSess = (() => { try { return JSON.parse(localStorage.getItem(SB_SESS_KEY) || 'null'); } catch(e){ return null; } })();
const rolle = () => src?.kind === 'sb' ? src.rolle : 'admin';
const istTrainer = () => ['trainer', 'funktionaer'].includes(rolle()), istFunktionaer = () => src?.kind === 'sb' && rolle() === 'funktionaer', istVorstand = () => src?.kind === 'sb' && rolle() === 'vorstand', istAdmin = () => rolle() === 'admin', istGS = () => src?.kind === 'sb' && rolle() === 'geschaeftsstelle';
const SB_PRIVAT = ['adresse', 'plz', 'ort', 'email', 'telefon', 'iban', 'ahvNr', 'geburtsdatum'];
const SB_BASE = ['id', 'anrede', 'vorname', 'nachname', 'ahvPflicht', 'eintritt', 'aktiv', 'notiz', 'ccId', 'ccRollen', 'jsBis', 'jsDiplom'];
const SB_TABLES = {   // Datei → Tabelle, Schlüssel
  'personen.csv': ['personen', ['id']], 'teams.csv': ['teams', ['id']], 'funktionen.csv': ['funktionen', ['id']], 'budgetpositionen.csv': ['budgetpositionen', ['id']],
  'zuordnungen.csv': ['zuordnungen', ['saisonId', 'id']], 'teambudget.csv': ['teambudget', ['saisonId', 'teamId', 'positionId']],
  'team_eckdaten.csv': ['team_eckdaten', ['saisonId', 'teamId', 'feld']], 'erfassung.csv': ['erfassung', ['saisonId', 'halbjahr', 'zuordnungId']],
  'belege.csv': ['belege', ['saisonId', 'halbjahr', 'personId']], 'ausgaben.csv': ['ausgaben', ['saisonId', 'id']], 'spesen_abr.csv': ['spesen_abr', ['saisonId', 'teamId', 'halbjahr']],
  'material_artikel.csv': ['material_artikel', ['id']], 'material_buchungen.csv': ['material_buchungen', ['id']], 'ausstattung_sets.csv': ['ausstattung_sets', ['id']], 'gutscheine.csv': ['gutscheine', ['saisonId', 'id']],
};
async function sbAuth(path, body){
  const c = sbCfg();
  const r = await fetch(`${c.url}/auth/v1/${path}`, {method: 'POST', headers: {apikey: c.key, 'Content-Type': 'application/json', ...(sbSess?.access_token && path === 'logout' ? {Authorization: `Bearer ${sbSess.access_token}`} : {})}, body: JSON.stringify(body || {})});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.msg || j.error_description || j.message || j.error || r.statusText);
  return j;
}
function sbStore(j){
  sbSess = {access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), email: j.user?.email || sbSess?.email};
  try { localStorage.setItem(SB_SESS_KEY, JSON.stringify(sbSess)); } catch(e){}
}
async function sbToken(){
  if (!sbSess) throw new Error('Nicht angemeldet');
  if (sbAlt()) await (sbErneuert ||= sbErneuern().finally(() => { sbErneuert = null; }));
  return sbSess.access_token;
}
/* Jeder Erneuerungs-Schlüssel gilt nur einmal. Mehrere Tabs teilen die Sitzung: einer erneuert, die anderen übernehmen das Ergebnis aus dem Speicher.
   Ohne das sperrt Supabase die ganze Sitzung, und man braucht wieder einen Code. */
let sbErneuert = null;
const sbAlt = () => sbSess.expires_at - 60 < Date.now() / 1000;
const sbErneuern = () => { const los = async () => {
  if (!sbSess) throw new Error('Nicht angemeldet');
  try { const s = JSON.parse(localStorage.getItem(SB_SESS_KEY) || 'null'); if (s?.refresh_token && s.email === sbSess.email && s.expires_at >= sbSess.expires_at) sbSess = s; } catch(e){}
  if (sbAlt()) sbStore(await sbAuth('token?grant_type=refresh_token', {refresh_token: sbSess.refresh_token}));
}; return navigator.locks ? navigator.locks.request('fcf_sb_sitzung', los) : los(); };
/* Abmelden ohne Nutzung: Admin und Geschäftsstelle nach 24 Stunden, alle anderen nach 30 Tagen. Gilt pro Gerät (localStorage), alle Tabs zählen zusammen.
   Als Nutzung zählen Tippen, Klicken, Tasten und das Öffnen der App, nicht das automatische Nachladen. */
const NUTZ_KEY = 'fcf_nutzung_v1', NUTZ_STD = {admin: 24, geschaeftsstelle: 24}, NUTZ_SONST = 30 * 24;
const nutzLesen = () => { try { return JSON.parse(localStorage.getItem(NUTZ_KEY) || 'null'); } catch(e){ return null; } };
const nutzMerken = (std = nutzLesen()?.std || NUTZ_SONST) => { try { localStorage.setItem(NUTZ_KEY, JSON.stringify({t: Date.now(), std})); } catch(e){} };
const nutzAbgelaufen = () => { const n = nutzLesen(); return !!(sbSess && n && Date.now() - n.t > n.std * 36e5); };
let nutzEnde = null;
/* Nach dem Laden: Frist der Rolle übernehmen, ohne die Uhr neu zu starten */
const nutzMerkenRolle = r => { const n = nutzLesen(), std = NUTZ_STD[r] || NUTZ_SONST; try { localStorage.setItem(NUTZ_KEY, JSON.stringify({t: n?.t || Date.now(), std})); } catch(e){} };
function nutzPruefen(){
  if (!nutzAbgelaufen()) return false;
  nutzEnde ||= (async () => {
    const std = nutzLesen().std;
    try { if (dirty) await saveAll(true); } catch(e){}
    try { await sbToken(); await sbAuth('logout?scope=local'); } catch(e){}   // nur dieses Gerät, Mitteilungen bleiben eingeschaltet
    dirty = false; $('#dlg')?.open && $('#dlg').close(); ui.nutzWeg = std; await sbLogout(true);
  })().finally(() => { nutzEnde = null; });
  return true;
}
function nutzung(e){
  if (!sbSess) return;
  if (nutzPruefen()) { e?.preventDefault?.(); e?.stopPropagation?.(); return; }
  if (Date.now() - (nutzLesen()?.t || 0) > 60000) nutzMerken();
}
['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, nutzung, true));
document.addEventListener('visibilitychange', () => { if (!document.hidden) nutzung(); });
window.addEventListener('focus', () => nutzung()); setInterval(nutzPruefen, 60000);
/* In einem anderen Tab abgemeldet: hier auch */
window.addEventListener('storage', e => { if (e.key === SB_SESS_KEY && !e.newValue && sbSess && !nutzEnde) { sbSess = null; dirty = false; sbLogout(true); } });
async function sb(path, opt = {}){
  const c = sbCfg(), t = await sbToken();
  const r = await fetch(`${c.url}/rest/v1/${path}`, {...opt, headers: {apikey: c.key, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', ...(opt.headers || {})}});
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const e = new Error(j.code === '42501' || r.status === 403 ? 'Keine Berechtigung für diese Änderung' : (j.message || r.statusText)); e.status = r.status; throw e;
  }
  const txt = await r.text(); return txt ? JSON.parse(txt) : null;
}
const sbRpc = (fn, args = {}) => sb(`rpc/${fn}`, {method: 'POST', body: JSON.stringify(args)});
async function sbAll(table){
  const out = [];
  for (let o = 0; ; o += 1000) { const rows = await sb(`${table}?select=*`, {headers: {Range: `${o}-${o + 999}`, 'Range-Unit': 'items'}}); out.push(...rows); if (rows.length < 1000) break; }
  return out;
}
/* Rolle «Medien»: Die Datenbank gibt ihr nichts ausser den Matchberichten (app_rolle ist leer). Die App läuft darum mit leeren Daten und einer einzigen Ansicht. */
function sbLoadMedien(info){
  const d = new Date(), y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1, id = `${y}-${String(y + 1).slice(2)}`;
  Object.assign(src, {rolle: 'medien', echtRolle: 'medien', personId: null, user: info.email, version: info.version, vorschau: !!info.vorschau, echt: info.echt || info.email, mfaSperre: false, besetzung: [], scKontakt: [], anp: [], bf: null, nacht: null, trOffen: 0, anmOffen: 0, saisonIds: [id]});
  nutzMerkenRolle('medien'); src.cache = {'daten/stammdaten/personen.csv': '', [`daten/saisons/${id}/saison.json`]: JSON.stringify({id, name: 'Saison ' + id, status: 'laufend'})};
}
async function sbLoad(){
  const [info, mb] = await Promise.all([sbRpc('app_info'), sbRpc('mb_start').catch(() => null)]); src.mb = mb;   // News und Matchberichte (matchberichte.sql): Teams, für die man schreiben darf, leitung = News für alle Teams
  if (!info?.rolle && src.mb?.nur) return sbLoadMedien(info);
  if (!info?.rolle) { const e = new Error(`Für ${info?.email || 'diese E-Mail'} ist noch kein Zugang eingerichtet. Bitte beim Admin melden.`); e.noAccess = true; throw e; }
  Object.assign(src, {rolle: !info.vorschau && src.modus || info.rolle, echtRolle: info.rolle, personId: info.personId, user: info.email, version: info.version, vorschau: !!info.vorschau, echt: info.echt || info.email, mfaSperre: !!info.mfa});
  nutzMerkenRolle(info.echtRolle || info.rolle);
  const names = ['einstellungen', 'personen', 'personen_privat', 'teams', 'funktionen', 'budgetpositionen', 'saisons', 'zuordnungen', 'teambudget', 'team_eckdaten', 'erfassung', 'belege', 'ausgaben', 'spesen_abr', 'material_artikel', 'material_buchungen', 'ausstattung_sets', 'gutscheine'];
  const res = {}; await Promise.all(names.map(async n => { res[n] = await sbAll(n).catch(e => { if (['ausgaben', 'spesen_abr', 'material_artikel', 'material_buchungen', 'ausstattung_sets', 'gutscheine'].includes(n)) return []; throw e; }); }));
  src.besetzung = await sbRpc('team_besetzung').catch(() => []);
  src.scKontakt = await sbRpc('sportchef_kontakt').catch(() => []);   // Sportchef-Mail für «Fehler melden» auf dem Beleg (sportchef_kontakt.sql)
  src.bwOk = await sb('spieler?select=id&limit=1').then(() => true, () => false);   // Spielerbewertung eingerichtet?
  src.spKuerzOk = await sb('spesen_abr?select=adminBetrag&limit=1').then(() => true, () => false);
  src.bnOk = await sb('belege?select=brutto,nachtrag&limit=1').then(() => true, () => false);
  src.lgOk = await sb('belege?select=gutschein&limit=1').then(() => true, () => false);
  src.vzOk = await sb('erfassung?select=verzicht&limit=1').then(() => true, () => false);
  src.fvOk = await sb('erfassung?select=stimmt&limit=1').then(() => true, () => false);
  src.naOk = await sb('erfassung?select=vzArt&limit=1').then(() => true, () => false);   // «Funktion nicht ausgeübt» (nicht_ausgeuebt.sql) eingerichtet?   // Bereich bestätigt, Vorstand gibt frei (freigabe_vorstand.sql) eingerichtet?   // Verzicht auf Auszahlung (verzicht.sql) eingerichtet?   // Ausrüstungsgutschein als Lohnwahl (lohn_gutschein.sql) eingerichtet?
  src.bf = await sb('budget_freigabe?select=*').then(r => Object.fromEntries(r.map(x => [x.saisonId, x])), () => null);   // Budget-Freigabe eingerichtet (budget_protokoll.sql)?
  src.anp = src.bf ? await sb('budget_anpassung?select=*&offen=is.true&order=id.desc').catch(() => []) : [];   // Felder für Nachtrag (belege_nachtrag.sql) vorhanden?   // Spalten für gekürzte Pauschalen (spesen_kuerzen.sql) vorhanden?
  src.nacht = ['admin', 'geschaeftsstelle'].includes(info.rolle) && !info.vorschau ? await nachtLaden() : null;   // Abgleich pro Nacht (abgleich.sql) eingerichtet?
  src.trOffen = ['admin', 'geschaeftsstelle', 'sportchef'].includes(info.rolle) && !info.vorschau ? await sbRpc('tr_offen').catch(() => 0) : 0;   // Transferanfragen (transfer_anfragen.sql)
  src.anmOffen = ['admin', 'geschaeftsstelle'].includes(info.rolle) && !info.vorschau ? (await sb('anmeldungen?select=id,status').catch(() => [])).filter(a => !['erledigt', 'abgelehnt'].includes(a.status)).length : 0;
  const priv = Object.fromEntries(res.personen_privat.map(r => [r.id, r]));
  const c = src.cache = {};
  c['daten/stammdaten/personen.csv'] = toCSV('personen', res.personen.map(p => ({...p, ...(priv[p.id] || {}), id: p.id})).sort(byKey('id')));
  const byPos = rows => [...rows].sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9) || String(a.id).localeCompare(String(b.id)));
  c['daten/stammdaten/teams.csv'] = toCSV('teams', byPos(res.teams));
  c['daten/stammdaten/funktionen.csv'] = toCSV('funktionen', byPos(res.funktionen));
  c['daten/stammdaten/budgetpositionen.csv'] = toCSV('budgetpositionen', byPos(res.budgetpositionen));
  c['daten/stammdaten/material_artikel.csv'] = toCSV('material_artikel', byPos(res.material_artikel));
  c['daten/stammdaten/material_buchungen.csv'] = toCSV('material_buchungen', [...res.material_buchungen].sort(byKey('id')));
  c['daten/stammdaten/ausstattung_sets.csv'] = toCSV('ausstattung_sets', byPos(res.ausstattung_sets));
  c['daten/stammdaten/einstellungen.json'] = JSON.stringify(res.einstellungen[0]?.data || {}, null, 2) + '\n';
  src.saisonIds = res.saisons.map(s => s.id).sort();
  res.saisons.forEach(s => {
    const b = `daten/saisons/${s.id}/`, of = n => res[n].filter(r => r.saisonId === s.id);
    c[b + 'saison.json'] = JSON.stringify({id: s.id, name: s.name, status: s.status, notiz: s.notiz || ''}, null, 2) + '\n';
    ['zuordnungen', 'teambudget', 'team_eckdaten', 'erfassung', 'belege', 'ausgaben', 'spesen_abr', 'gutscheine'].forEach(n => { c[b + n + '.csv'] = toCSV(n, of(n)); });
  });
}
const sbKey = (row, keys) => keys.map(k => String(row[k] ?? '')).join('|');
function sbClean(table, row, cols){
  const sc = SCHEMA[table] || {}, o = {};
  cols.forEach(k => { let v = row[k]; if ((sc.num || []).concat(sc.nul || []).includes(k) && (v === '' || v === undefined)) v = null; o[k] = v === undefined ? null : v; });
  return o;
}
async function sbUpsert(table, rows, keys){
  if (!rows.length) return;
  await sb(`${table}?on_conflict=${keys.map(encodeURIComponent).join(',')}`, {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=minimal'}, body: JSON.stringify(rows)});
}
async function sbDelete(table, keys, row){
  const q = keys.map(k => `${encodeURIComponent(k)}=eq.${encodeURIComponent(row[k])}`).join('&');
  const r = await sb(`${table}?${q}`, {method: 'DELETE', headers: {Prefer: 'return=representation'}});
  if (!r?.length) throw new Error('Keine Berechtigung zum Löschen');
}
async function sbSave(changes, deletedSaisons){
  for (const [path, text] of Object.entries(changes)) {
    const file = path.split('/').pop(), sid = (path.match(/^daten\/saisons\/([^/]+)\//) || [])[1];
    if (file === 'einstellungen.json') { await sbUpsert('einstellungen', [{id: 1, data: JSON.parse(text)}], ['id']); continue; }
    if (file === 'saison.json') { const m = JSON.parse(text); await sbUpsert('saisons', [{id: sid, name: m.name, status: m.status, notiz: m.notiz || ''}], ['id']); continue; }
    const [table, keys] = SB_TABLES[file] || []; if (!table) continue;
    const name = table === 'personen' ? 'personen' : table;
    const withS = r => sid ? {...r, saisonId: sid} : r;
    const ordered = ['teams', 'funktionen', 'budgetpositionen', 'material_artikel', 'ausstattung_sets'].includes(table);
    const withP = (r, i) => ordered ? {...r, pos: i} : r;
    const oldRows = fromCSV(name, lastText[path] || '').map(withS).map(withP), newRows = fromCSV(name, text).map(withS).map(withP);
    const cols = SCHEMA[name].cols.concat(sid ? ['saisonId'] : [], ordered ? ['pos'] : []).filter(c => table !== 'spesen_abr' || src.spKuerzOk || !['adminBetrag', 'abschlussBetrag'].includes(c)).filter(c => table !== 'belege' || src.bnOk || !['brutto', 'spesen', 'ahv', 'nachtrag', 'notiz'].includes(c)).filter(c => table !== 'belege' || src.lgOk || c !== 'gutschein').filter(c => table !== 'erfassung' || src.vzOk || c !== 'verzicht').filter(c => table !== 'erfassung' || src.fvOk || c !== 'stimmt').filter(c => table !== 'erfassung' || src.naOk || c !== 'vzArt');
    const oldM = new Map(oldRows.map(r => [sbKey(r, keys), r]));
    const newM = new Map(newRows.map(r => [sbKey(r, keys), r]));
    if (table === 'personen') {
      const base = [], priv = [];
      newM.forEach((r, k) => {
        const o = oldM.get(k);
        const b = sbClean('personen', r, SB_BASE), p = sbClean('personen', r, ['id', ...SB_PRIVAT]);
        if (!o || JSON.stringify(b) !== JSON.stringify(sbClean('personen', o, SB_BASE))) base.push(b);
        if (o ? JSON.stringify(p) !== JSON.stringify(sbClean('personen', o, ['id', ...SB_PRIVAT])) : SB_PRIVAT.some(c => r[c])) priv.push(p);
      });
      await sbUpsert('personen', base, ['id']); await sbUpsert('personen_privat', priv, ['id']);
    } else {
      const up = []; newM.forEach((r, k) => { const o = oldM.get(k); const c = sbClean(name, r, cols); if (!o || JSON.stringify(c) !== JSON.stringify(sbClean(name, o, cols))) up.push(c); });
      await sbUpsert(table, up, keys);
    }
    for (const [k, r] of oldM) if (!newM.has(k)) await sbDelete(table, keys, r);
  }
  for (const id of deletedSaisons) await sbDelete('saisons', ['id'], {id});
  src.version = await sbRpc('data_version').catch(() => src.version);
}
async function sbCheckRemote(){
  if (src?.kind !== 'sb' || dirty || saving || rolle() === 'medien' || window.fcfBerichte?.offen()) return;   // beim Schreiben eines Matchberichts nicht neu laden
  try { const v = await sbRpc('data_version'); if (v !== src.version) { await openSource(src, true); toast('Neue Änderungen geladen'); } } catch(e){}
}
/* Angeforderter Code bleibt nach Neuladen eingebbar, solange er gültig ist (Supabase: 60 Min.) */
const SB_OTP_KEY = 'fcf_budget_otp_v1', OTP_MIN = 60;
const otpMerken = email => { try { email ? localStorage.setItem(SB_OTP_KEY, JSON.stringify({email, t: Date.now()})) : localStorage.removeItem(SB_OTP_KEY); } catch(e){} };
function otpOffen(){ try { const o = JSON.parse(localStorage.getItem(SB_OTP_KEY) || 'null'); if (o?.email && Date.now() - o.t < OTP_MIN * 60000) return o; } catch(e){} return null; }
function codeEingeben(){
  const email = ($('#sbForm')?.email?.value || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Bitte zuerst die E-Mail-Adresse eingeben');
  ui.sbEmail = email; ui.sbT = null; render(); setTimeout(() => $('#sbForm [name=code]')?.focus(), 50);
}
async function sbResend(){
  try { await sbAuth('otp', {email: ui.sbEmail, create_user: true}); otpMerken(ui.sbEmail); ui.sbT = Date.now(); render(); toast('Neuer Code geschickt. Nur der neueste Code gilt.'); }
  catch(e){ toast(/second|rate|60/i.test(e.message) ? 'Bitte eine Minute warten, dann erneut senden' : 'Code konnte nicht gesendet werden: ' + e.message); }
}
async function sbSendCode(){
  const f = $('#sbForm'), email = f.email.value.trim().toLowerCase();
  if (f.url && f.url.value.trim()) { try { localStorage.setItem(SB_CFG_KEY, JSON.stringify({url: f.url.value.trim().replace(/\/$/, ''), key: f.key.value.trim()})); } catch(e){} }
  if (!sbCfg()) return toast('Supabase ist noch nicht eingerichtet (Erweitert)');
  if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Bitte E-Mail-Adresse eingeben');
  try { await sbAuth('otp', {email, create_user: true}); ui.sbEmail = email; ui.sbT = Date.now(); ui.sbNeu = false; otpMerken(email); render(); toast('Code wurde per E-Mail geschickt'); setTimeout(() => $('#sbForm [name=code]')?.focus(), 50); }
  catch(e){ toast('Code konnte nicht gesendet werden: ' + e.message); }
}
async function sbVerify(){
  const code = $('#sbForm').code.value.replace(/\s/g, '');
  if (!code) return toast('Bitte den Code aus der E-Mail eingeben');
  try { const j = await sbAuth('verify', {type: 'email', email: ui.sbEmail, token: code}); nutzMerken(NUTZ_SONST); ui.nutzWeg = 0; sbStore(j); ui.sbEmail = null; otpMerken(null); await sbOpen(); }
  catch(e){ toast('Anmeldung fehlgeschlagen: ' + e.message); }
}
const sbOpen = () => openSource({kind: 'sb'});
/* Zwei-Faktor (MFA) mit Authenticator-App: Pflicht für Zugänge mit benutzer.mfa. Die Datenbank gibt ohne Sitzung «aal2» keine Rechte (mfa_noetig()). */
async function sbAuthReq(method, path, body){
  const c = sbCfg(), t = await sbToken();
  const r = await fetch(`${c.url}/auth/v1/${path}`, {method, headers: {apikey: c.key, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json'}, ...(body ? {body: JSON.stringify(body)} : {})});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.msg || j.message || j.error_description || j.error || r.statusText);
  return j;
}
/* Step-up: Wer 2FA hat, meldet sich normal an. IBAN, AHV, Adressen, Neuanmeldungen und Änderungen an Benutzern gibt die Datenbank erst mit dem zweiten Code frei. */
const MFA_VIEWS = ['personen', 'auszahlung', 'zahlungslauf', 'anmeldungen', 'benutzer'];
const mfaSchloss = (was = 'IBAN, AHV-Nummern, Adressen, Kontaktdaten und Neuanmeldungen sind gesperrt.') => `<div class="notice mfalock">🔒 ${was} Gib dafür den Code aus deiner Authenticator-App ein. <button class="btn sm pri" data-act="mfaFreischalten">Freischalten</button></div>`;
let mfaLaeuft = false;
/* Ersatz, falls die QR-Bibliothek nicht lädt: SVG von Supabase direkt einbetten (nur das <svg>, ohne Skripte/Ereignisse) */
function mfaSvg(roh){
  try {
    const i = roh.indexOf(','); if (!roh.startsWith('data:image/svg+xml') || i < 0) return '';
    let t = roh.slice(i + 1); t = roh.slice(0, i).includes(';base64') ? atob(t) : /%3C/i.test(t.slice(0, 10)) ? decodeURIComponent(t) : t;
    const d = new DOMParser().parseFromString(t, 'image/svg+xml'), s = d.documentElement;
    if (s.nodeName.toLowerCase() !== 'svg' || d.querySelector('parsererror')) return '';
    s.querySelectorAll('script,foreignObject').forEach(x => x.remove());
    [s, ...s.querySelectorAll('*')].forEach(el => [...el.attributes].forEach(a => { if (/^on/i.test(a.name) || /href/i.test(a.name)) el.removeAttribute(a.name); }));
    return new XMLSerializer().serializeToString(s);
  } catch(e){ return ''; }
}
async function mfaStart(){
  if (mfaLaeuft) return; mfaLaeuft = true;
  try {
    const u = await sbAuthReq('GET', 'user'), f = (u.factors || []).filter(x => x.factor_type === 'totp');
    const ok = f.find(x => x.status === 'verified');
    if (ok) { ui.mfa = {factorId: ok.id}; render(); setTimeout(() => $('#mfaForm [name=code]')?.focus(), 50); return; }
    for (const x of f) await sbAuthReq('DELETE', `factors/${x.id}`).catch(() => {});
    const n = await sbAuthReq('POST', 'factors', {factor_type: 'totp', friendly_name: 'FCF Staff', issuer: 'FCF Staff'});
    const uri = n.totp?.uri || '', roh = String(n.totp?.qr_code || '');
    // QR selbst erzeugen (wie beim Gutschein). Supabase liefert das SVG als unkodierte data-URL, die nicht jeder Browser anzeigt.
    const svg = (uri ? await gsQR(uri).catch(() => '') : '') || mfaSvg(roh);
    ui.mfa = {factorId: n.id, neu: {svg, secret: n.totp?.secret, uri}};
  } catch(e){ ui.mfa = {fehler: e.message}; }
  finally { mfaLaeuft = false; }
  render();
}
async function mfaVerify(){
  const code = ($('#mfaForm')?.code?.value || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return toast('Bitte den 6-stelligen Code aus der Authenticator-App eingeben');
  try {
    const ch = await sbAuthReq('POST', `factors/${ui.mfa.factorId}/challenge`);
    const j = await sbAuthReq('POST', `factors/${ui.mfa.factorId}/verify`, {challenge_id: ch.id, code});
    sbStore(j); const neu = !!ui.mfa.neu; ui.mfa = null;
    if (src) { await openSource({kind: 'sb'}, true); toast(neu ? 'Zwei-Faktor eingerichtet und freigeschaltet' : 'Freigeschaltet'); return; }
    if (neu) toast('Zwei-Faktor eingerichtet');
    await sbOpen();
  } catch(e){ toast(/invalid|expired|totp/i.test(e.message) ? 'Code stimmt nicht oder ist abgelaufen. Bitte den aktuellen Code eingeben.' : 'Bestätigung fehlgeschlagen: ' + e.message); }
}
function mfaCard(){
  const m = ui.mfa || {}, wer = esc(sbSess?.email || '');
  const kopf = `<div class="card" style="max-width:560px;margin:40px auto"><img class="loginlogo" src="logo.png" alt="FC Frauenfeld"><h2 style="text-align:center">Zweiter Schritt: Authenticator-App</h2>`;
  const fuss = `<p class="hint" style="margin-top:14px">Angemeldet mit ${wer}. Handy verloren? Ein Admin kann die Authenticator-App unter «Benutzer &amp; Einladungen» zurücksetzen.</p></div>`;
  const codeFeld = `<form id="mfaForm" class="form" onsubmit="return false"><label class="full">6-stelliger Code aus der App<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456"></label></form>
    <div class="toolbar" style="margin-top:12px"><button class="btn pri" data-act="mfaVerify">Bestätigen</button>${src ? '<button class="btn" data-act="mfaAbbrechen">Abbrechen</button>' : '<button class="btn" data-act="sbLogout">Abmelden</button>'}</div>`;
  if (m.laden) return kopf + '<p class="muted">Lade …</p>' + fuss;
  if (m.fehler) return kopf + `<p class="neg">Zwei-Faktor konnte nicht geladen werden: ${esc(m.fehler)}</p><div class="toolbar"><button class="btn pri" data-act="mfaStart">Nochmals versuchen</button><button class="btn" data-act="sbLogout">Abmelden</button></div>` + fuss;
  if (m.neu) return kopf + `<p>Für IBAN, AHV-Nummern, Adressen und Neuanmeldungen braucht dein Zugang eine zweite Bestätigung. Einmal einrichten, danach fragt die App pro Anmeldung einmal nach dem Code, sobald du solche Daten öffnest.</p>
    <ol class="mfasteps"><li>Installiere auf dem Handy eine Authenticator-App, zum Beispiel <b>Microsoft Authenticator</b>, <b>Google Authenticator</b> oder die Passwörter-App auf dem iPhone. <span class="hint">Tipp iPhone: QR-Code mit der Kamera scannen und «Bestätigungscode einrichten» wählen, dann schlägt die Tastatur den Code später mit Face ID vor.</span></li>
    <li>Scanne in der App diesen QR-Code.${m.neu.uri ? ` Bist du schon auf dem Handy, tippe auf <a href="${esc(m.neu.uri)}">In App öffnen</a>.` : ''}</li><li>Gib den 6-stelligen Code ein, den die App anzeigt.</li></ol>
    ${m.neu.svg ? `<div class="mfaqr" role="img" aria-label="QR-Code für die Authenticator-App">${m.neu.svg}</div>` : '<p class="hint" style="text-align:center">QR-Code konnte nicht angezeigt werden. Bitte den Schlüssel unten von Hand eingeben.</p>'}
    ${m.neu.secret ? `<p class="hint" style="text-align:center">Ohne Kamera: Schlüssel von Hand eingeben<br><code class="mfakey">${esc(m.neu.secret)}</code></p>` : ''}` + codeFeld + fuss;
  return kopf + `<p>${src ? 'Zum Freischalten von IBAN, AHV-Nummern, Adressen und Neuanmeldungen: ' : ''}Öffne deine Authenticator-App und gib den Code für <b>FCF Staff</b> ein.</p>` + codeFeld + fuss;
}
async function sbLogout(quiet){
  try { if (src?.vorschau) await sbRpc('ansicht_beenden'); } catch(e){}
  try { if (!quiet && sbSess && pushAktiv()) await pushAus(true); } catch(e){}
  try { if (!quiet && sbSess) await sbAuth('logout'); } catch(e){}
  aufWeg(true); window.fcfBerichte?.weg(); sbSess = null; ui.mfa = null; ansAktiv = null; ui.ansFrage = false; try { localStorage.removeItem(SB_SESS_KEY); localStorage.removeItem(NUTZ_KEY); sessionStorage.removeItem(ANS_SESS); } catch(e){}
  src = null; D = emptyData(); migrate(); render();
}
function sbLoginCard(){
  const c = sbCfg() || {};
  if (!ui.sbEmail && !ui.sbNeu) { const o = otpOffen(); if (o) { ui.sbEmail = o.email; ui.sbT = o.t; } }
  const bis = ui.sbT ? new Date(ui.sbT + OTP_MIN * 60000).toLocaleTimeString('de-CH', {hour: '2-digit', minute: '2-digit'}) : null;
  return `<div class="card" style="max-width:560px;margin:40px auto"><img class="loginlogo" src="logo.png" alt="FC Frauenfeld"><h2 style="text-align:center">FCF Staff – Anmelden</h2>
    ${ui.nutzWeg ? `<div class="notice" style="text-align:center">Du hast die App ${ui.nutzWeg === 24 ? '24 Stunden' : '30 Tage'} nicht benutzt. Zur Sicherheit haben wir dich abgemeldet.</div>` : ''}
    ${GS_URL ? `<div class="notice" style="text-align:center">🎟 Gutschein <b>${esc(GS_URL)}</b><br>Bitte mit dem Shop-Zugang anmelden. Danach wird der Gutschein direkt geprüft.</div>` : ''}
    <form id="sbForm" class="form" onsubmit="return false">
      ${ui.sbEmail ? `<p class="full">${ui.sbT ? `Wir haben einen Code an <b>${esc(ui.sbEmail)}</b> geschickt. Er ist bis <b>${bis}</b> Uhr gültig. Du kannst die Seite schliessen und später hier weitermachen.` : `Code für <b>${esc(ui.sbEmail)}</b> eingeben.`} Hast du mehrere Codes angefordert, gilt nur der neueste.</p>
        <label class="full">Code aus der E-Mail<input name="code" inputmode="numeric" autocomplete="one-time-code" placeholder="123456"></label>`
      : `<label class="full">E-Mail-Adresse<input name="email" type="email" autocomplete="email" placeholder="vorname.nachname@…"></label>`}
      ${SB_DEFAULT.url ? '' : `<details class="full"><summary class="hint" style="cursor:pointer">Erweitert (Supabase-Projekt)</summary>
        <label style="margin-top:8px">Project URL<input name="url" value="${esc(c.url || '')}" placeholder="https://xxxx.supabase.co"></label>
        <label>Publishable / anon key<input name="key" value="${esc(c.key || '')}"></label></details>`}
    </form>
    <div class="toolbar" style="margin-top:12px">${ui.sbEmail ? `<button class="btn pri" data-act="sbVerify">Anmelden</button><button class="btn" data-act="sbResend">Neuen Code senden</button><button class="btn" data-act="sbBack">Andere E-Mail</button>` : `<button class="btn pri" data-act="sbSendCode">Code senden</button><button class="btn" data-act="codeEingeben">Ich habe schon einen Code</button>`}</div>
    <p class="hint" style="margin-top:14px">Du bekommst einen einmaligen Code per E-Mail. Zugang erhältst du über die Vereinsadministration.</p></div>`;
}
/* Benutzerverwaltung (nur Admin) */
const BEN_F = [['', 'Alle'], ['nie', 'Noch nie angemeldet'], ['offen', 'Noch nicht eingeladen'], ['eing', 'Eingeladen, noch nicht drin'], ['drin', 'Schon angemeldet']];
const kurzDatum = d => d ? new Date(d).toLocaleDateString('de-CH', {day: 'numeric', month: 'numeric', year: '2-digit'}) : '';
async function benutzerLaden(){
  const el = $('#benutzerCard'); if (!el) return;
  try {
    const [rows, st, mf] = await Promise.all([sb('benutzer?select=*&order=email'), sbRpc('benutzer_status').catch(() => []), sbRpc('benutzer_mfa').catch(() => [])]);
    const stat = Object.fromEntries((st || []).map(x => [x.email, x])), mfa = Object.fromEntries((mf || []).map(x => [x.email, x.eingerichtet]));
    rows.forEach(r => { const x = stat[r.email] || {}; r.login = x.letzter_login || null; r.eing = x.eingeladen || r.eingeladen || null; r.mfaApp = !!mfa[r.email]; });
    const pOpts = [['', '–']].concat([...D.personen].sort((a, b) => pname(a).localeCompare(pname(b), 'de')).map(p => [p.id, pname(p)]));
    const sel = (name, val, opts) => `<select data-ben="${name}">${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(val ?? '') === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const q = (ui.q.ben || '').toLowerCase(), f = ui.benF || '';
    const passt = r => !f || (f === 'nie' && !r.login) || (f === 'offen' && !r.login && !r.eing) || (f === 'eing' && !r.login && r.eing) || (f === 'drin' && r.login);
    const list = rows.filter(r => (!q || r.email.includes(q) || pname(idx.p[r.personId]).toLowerCase().includes(q)) && passt(r));
    const bsel = ui.benSel ||= new Set(); [...bsel].forEach(e => { if (!rows.some(r => r.email === e && r.aktiv)) bsel.delete(e); });
    ui.benRows = rows; const mb = rows.some(r => r.medienTeams);   // Matchberichte eingerichtet (matchberichte.sql)?
    const nDrin = rows.filter(r => r.login).length, nEing = rows.filter(r => !r.login && r.eing).length;
    const status = r => r.login ? `<span class="tag pau" title="Letzte Anmeldung ${esc(new Date(r.login).toLocaleString('de-CH'))}">drin · ${kurzDatum(r.login)}</span>`
      : r.eing ? `<span class="tag eins" title="Einladung gesendet ${esc(new Date(r.eing).toLocaleString('de-CH'))}">eingeladen · ${kurzDatum(r.eing)}</span>` : `<span class="tag">noch nie</span>`;
    const akt = list.filter(r => r.aktiv), alleSel = akt.length > 0 && akt.every(r => bsel.has(r.email));
    el.innerHTML = `<h2>Benutzer &amp; Rollen <small>${rows.length} Zugänge · ${nDrin} schon angemeldet · ${nEing} eingeladen · ${rows.length - nDrin - nEing} noch nie</small></h2>
      <p class="hint" style="margin-top:-6px">Admin: alles · Sportchef: alles ausser IBAN/AHV und Auszahlung · Trainer: eigene Teams · Medien & Matchberichte: nur News und Matchberichte · 2FA: für heikle Daten zusätzlich der Code aus einer Authenticator-App, bei Admin und Geschäftsstelle immer</p>
      <div class="toolbar"><input type="search" placeholder="Suchen …" value="${esc(ui.q.ben || '')}" data-benq style="max-width:240px">
        <select data-benf>${BEN_F.map(([k, l]) => `<option value="${k}" ${f === k ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="sp"></span>
        <button class="btn ${bsel.size ? 'pri' : ''}" data-act="benEinladen" ${bsel.size ? '' : 'disabled'}>✉ Einladung senden${bsel.size ? ` (${bsel.size})` : ''}</button>
        <button class="btn" data-act="benAlle">Alle Personen mit E-Mail als Trainer</button><button class="btn" data-act="benNeu">+ Zugang</button></div>
      <div class="tw"><table><thead><tr><th class="ns" style="width:30px"><input type="checkbox" data-bselall ${alleSel ? 'checked' : ''} title="Alle in der Liste auswählen"></th><th class="ns">E-Mail</th><th class="ns">Rolle</th><th class="ns">Person</th>${mb ? '<th class="ns" title="Darf News und Matchberichte schreiben und veröffentlichen, zusätzlich zur Rolle">Schreibt News für</th>' : ''}<th class="ns">Status</th><th class="ns" title="Zwei-Faktor: nach dem Mail-Code zusätzlich der Code aus der Authenticator-App">2FA</th><th class="ns">Aktiv</th><th class="ns"></th></tr></thead><tbody>
      ${list.map(r => `<tr data-email="${esc(r.email)}"><td>${r.aktiv ? `<input type="checkbox" data-bsel ${bsel.has(r.email) ? 'checked' : ''}>` : ''}</td><td>${esc(r.email)}</td><td>${sel('rolle', r.rolle, ROLLEN_WAHL.filter(([k]) => mb || k !== 'medien'))}</td><td>${r.rolle === 'medien' ? `<input data-ben="name" value="${esc(r.name || '')}" placeholder="Vorname" style="width:140px">` : sel('personId', r.personId, pOpts)}</td>${mb ? `<td>${MB_ROLLEN.includes(r.rolle) ? '<span class="muted">Ganzer Verein<br><small>durch die Rolle</small></span>' : `<button class="btn sm benmb" data-act="benMb" data-id="${esc(r.email)}" title="${esc((r.medienTeams || []).map(mbTeamName).join(', ') || 'Teams wählen')}"><span>${esc(mbWofuer(r))}</span><i aria-hidden="true">✎</i></button>`}</td>` : ''}
        <td style="white-space:nowrap">${status(r)}</td><td style="white-space:nowrap">${['admin', 'geschaeftsstelle'].includes(r.rolle) ? '<input type="checkbox" checked disabled title="Bei Admin und Geschäftsstelle immer verlangt (Rolle)">' : `<input type="checkbox" data-ben="mfa" ${r.mfa ? 'checked' : ''} title="Zwei-Faktor verlangen">`}${r.mfaApp ? ` <span class="tag pau" title="Authenticator-App ist eingerichtet">App ✓</span> <button class="btn sm" data-act="benMfaReset" data-id="${esc(r.email)}" title="Authenticator-App zurücksetzen (z. B. Handy verloren)">↺</button>` : r.mfa ? ' <span class="tag eins" title="Wird bei der nächsten Anmeldung eingerichtet">offen</span>' : ''}</td><td><input type="checkbox" data-ben="aktiv" ${r.aktiv ? 'checked' : ''}></td><td style="white-space:nowrap">${r.aktiv && r.email !== (src.echt || '').toLowerCase() ? `<button class="btn sm" data-act="benAls" data-id="${esc(r.email)}" title="App so anschauen, wie diese Person sie sieht">ansehen als</button> ` : ''}<button class="btn sm" data-act="benDel" data-id="${esc(r.email)}">entfernen</button></td></tr>`).join('')}
      </tbody></table></div><p class="hint">Neue Personen melden sich mit ihrer E-Mail an. Sie sehen nur Daten, wenn sie hier eingetragen und aktiv sind. Trainer sehen die Teams, in denen sie eine Zuordnung haben. «drin» heisst: hat sich schon mindestens einmal angemeldet.</p>`;
  } catch(e){ el.innerHTML = `<h2>Benutzer &amp; Rollen</h2><p class="neg">${esc(e.message)}</p>`; }
}
function benSelUpd(){
  const n = ui.benSel?.size || 0, b = $('[data-act=benEinladen]'); if (!b) return;
  b.disabled = !n; b.classList.toggle('pri', !!n); b.textContent = '✉ Einladung senden' + (n ? ` (${n})` : '');
}
function benEinladen(){
  const rows = (ui.benRows || []).filter(r => ui.benSel?.has(r.email) && r.aktiv); if (!rows.length) return;
  const schon = rows.filter(r => r.login || r.eing).length;
  dialog(`Einladung an ${rows.length} ${rows.length === 1 ? 'Person' : 'Personen'}`, `<p>Die Mail erklärt kurz, wofür die App ist, was man je nach Rolle darin machen kann und wie man sich mit dem Code anmeldet. Absender ist appfcfrauenfeld@gmail.com, Antworten gehen an dich.</p>
    ${schon ? `<p class="notice">${schon} davon ${schon === 1 ? 'ist' : 'sind'} schon angemeldet oder eingeladen. Wer eingeladen, aber noch nie angemeldet ist, bekommt die Mail als «Erinnerung».</p>` : ''}
    <div class="form"><label class="full">Persönliche Zeile oben in der Mail (optional)<textarea name="notiz" maxlength="1000" placeholder="z.B. Ab sofort erfassen wir die Teamspesen in dieser App."></textarea></label></div>
    <p class="hint">${rows.slice(0, 12).map(r => esc(pname(idx.p[r.personId]) || r.email)).join(', ')}${rows.length > 12 ? ` und ${rows.length - 12} weitere` : ''}</p>`,
    `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">✉ ${rows.length} ${rows.length === 1 ? 'Einladung' : 'Einladungen'} senden</button>`,
    async (rv, f) => {
      const absender = pname(idx.p[src.personId]) || src.user; let ok = 0; const fehler = [];
      for (const [i, r] of rows.entries()) {
        toast(`Sende ${i + 1} von ${rows.length} …`);
        const j = await mailSenden('einladung', {email: r.email, notiz: f.notiz || '', absender, erinnerung: !!(r.eing && !r.login)});
        if (j.ok) { ok++; ui.benSel.delete(r.email); } else { fehler.push(`${r.email}: ${j.error}`); if (j.status === 503 || j.status === 401 || j.status === 403) break; }
      }
      benutzerLaden();
      if (!fehler.length) toast(`${ok} ${ok === 1 ? 'Einladung' : 'Einladungen'} gesendet`);
      else dialog('Einladungen', `<p>${ok} gesendet, ${fehler.length} mit Fehler:</p><ul>${fehler.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`, `<button class="btn pri" value="cancel">OK</button>`);
    });
}
async function benSet(email, patch){
  const selbst = email === (src.echt || '').toLowerCase();
  if (patch.mfa && selbst && !await frage('Zwei-Faktor für deinen eigenen Zugang einschalten? Danach fragt die App nach dem Code aus einer Authenticator-App, sobald du IBAN, AHV-Nummern, Adressen oder Neuanmeldungen öffnest. Ausschalten geht dann nur noch mit diesem Code.')) return benutzerLaden();
  if (patch.rolle === 'medien') {   // Medien haben keine Person: Damit bleiben Löhne und Kontakte sicher zu
    const r = ui.benRows?.find(x => x.email === email); if (r?.personId && !await frage(`${email} auf «Medien & Matchberichte» umstellen? Der Zugang sieht danach nur noch News und Matchberichte und ist nicht mehr mit ${pname(idx.p[r.personId])} verknüpft. Soll die Person beides können, lass die Rolle und wähle nur die Teams in der Spalte «Schreibt News für».`, 'Umstellen')) return benutzerLaden();
    Object.assign(patch, {personId: null, name: r?.name || idx.p[r?.personId]?.vorname || null}); }
  try { await sb(`benutzer?email=eq.${encodeURIComponent(email)}`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify(patch)}); toast(patch.mfa ? 'Zwei-Faktor eingeschaltet' : 'Gespeichert'); }
  catch(e){ toast(e.message); }
  if ('mfa' in patch && selbst) return openSource({kind: 'sb'}, true);
  await benutzerLaden(); if (patch.rolle === 'medien') benMbFehlt(email);
}
/* Für wen jemand News und Matchberichte schreibt: benutzer.medienTeams, ['*'] heisst ganzer Verein. Geprüft wird in der Datenbank (mb_darf, mb_verein). */
const mbTeamName = id => id === '*' ? 'Ganzer Verein' : tname(id);
const mbWofuer = r => { const l = r.medienTeams || []; return l.includes('*') ? 'Ganzer Verein' : l.length > 2 ? `${l.length} Teams` : l.map(mbTeamName).join(', ') || (r.rolle === 'medien' ? 'Teams wählen' : '–'); };
const benMbFehlt = email => { const r = ui.benRows?.find(x => x.email === email); if (r?.rolle === 'medien' && !r.medienTeams?.length) benMb(email); };
function benMb(email){
  const r = ui.benRows?.find(x => x.email === email); if (!r) return; const hat = new Set(r.medienTeams || []), name = r.name || (idx.p[r.personId] ? pname(idx.p[r.personId]) : r.email);
  const l = D.teams.filter(t => hat.has(t.id) || t.aktiv !== false && !['Funktionäre', 'Schiedsrichter'].includes(t.kategorie)), gruppen = [...new Set(l.map(t => t.kategorie || 'Teams'))];
  dialog(`${name}: News schreiben für`, `<div class="mbr"><label class="mbrv"><span><b>Ganzer Verein</b><small>Startseite und alle Teams, auch News ohne Team</small></span><input type="checkbox" role="switch" name="*" ${hat.has('*') ? 'checked' : ''}></label>
    <fieldset ${hat.has('*') ? 'disabled' : ''}><legend>Oder nur diese Teams</legend>${gruppen.map(g => `<small>${esc(g)}</small><div>${l.filter(t => (t.kategorie || 'Teams') === g).map(t => `<label><input type="checkbox" name="${esc(t.id)}" ${hat.has(t.id) ? 'checked' : ''}><span>${esc(t.name)}</span></label>`).join('')}</div>`).join('')}</fieldset>
    <p class="hint">Gilt für News und Matchberichte. Ist ein Team gewählt, schreiben auch seine Trainerinnen und Trainer für dieses Team. Anpinnen können nur Admin und Geschäftsstelle.</p></div>`, null,
    (v, f) => benSet(email, {medienTeams: f['*'] ? ['*'] : l.filter(t => f[t.id]).map(t => t.id)}));
  $('#dlgBody [name="*"]').onchange = e => { $('#dlgBody fieldset').disabled = e.target.checked; };
}
async function benMfaReset(email){
  if (!await frage(`Authenticator-App von ${email} zurücksetzen? Die Person richtet sie bei der nächsten Anmeldung neu ein.`)) return;
  try { const n = await sbRpc('mfa_zuruecksetzen', {p_email: email}); toast(n ? 'Zurückgesetzt' : 'Es war keine App eingerichtet'); } catch(e){ toast(e.message); }
  benutzerLaden();
}
function benNeu(){
  const mb = (ui.benRows || []).some(r => r.medienTeams);
  dialog('Neuer Zugang', `<div class="form">${ff('email', 'E-Mail', '', 'email', 'full')}${fs('rolle', 'Rolle', 'trainer', ROLLEN_WAHL.filter(([k]) => mb || k !== 'medien'))}${fp('personId', 'Person', '', '', '–')}${mb ? ff('name', 'Vorname (nur bei Medien & Matchberichte)', '') : ''}</div>${mb ? '<p class="hint">Medien & Matchberichte: schreibt News und Matchberichte und sieht sonst nichts aus der App. Die Person bleibt leer. Für welche Teams, fragt die App nach dem Speichern.</p>' : ''}`, null,
    async (rv, f) => { if (!f.email) return; try { await sb('benutzer', {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=minimal'}, body: JSON.stringify([{email: f.email.trim().toLowerCase(), rolle: f.rolle, personId: f.rolle === 'medien' ? null : f.personId || null, aktiv: true, ...(f.rolle === 'medien' ? {name: (f.name || '').trim() || null} : {})}])}); toast('Zugang erstellt'); } catch(e){ toast(e.message); } await benutzerLaden(); benMbFehlt(f.email.trim().toLowerCase()); });
}
async function benAlle(){
  const rows = D.personen.filter(p => p.email && p.aktiv !== false).map(p => ({email: p.email.trim().toLowerCase(), rolle: 'trainer', personId: p.id, aktiv: true}));
  const uniq = [...new Map(rows.map(r => [r.email, r])).values()];
  if (!await frage(`${uniq.length} Personen mit E-Mail als Trainer eintragen? Funktionäre stellst du danach von Hand um. Bestehende Zugänge bleiben unverändert.`)) return;
  try { await sb('benutzer?on_conflict=email', {method: 'POST', headers: {Prefer: 'resolution=ignore-duplicates,return=minimal'}, body: JSON.stringify(uniq)}); toast('Zugänge ergänzt'); } catch(e){ toast(e.message); }
  benutzerLaden();
}
/* Ansicht als Person: Die Datenbank liefert dann nur, was diese Person sehen darf. Nur lesen. */
async function benAls(email){
  try { await sbRpc('ansicht_setzen', {ziel: email}); } catch(e){ toast(e.message); return; }
  ui.view = 'dashboard'; await openSource(src, true); window.scrollTo(0, 0);
  toast(`Vorschau als ${src.user} (${ROLLEN[src.rolle] || '–'})`);
}
async function ansichtEnde(){
  try { await sbRpc('ansicht_beenden'); } catch(e){ toast(e.message); return; }
  ui.view = 'benutzer'; await openSource(src, true); window.scrollTo(0, 0);
  toast('Vorschau beendet');
}
function vorschauBanner(){
  const p = idx.p?.[src.personId];
  return `<div class="notice vorschau"><b>Vorschau als ${esc(p ? pname(p) : src.user)}</b> · ${esc(src.user)} · ${ROLLEN[src.rolle] || '–'}<br>
    Du siehst die App so, wie diese Person sie sieht. Änderungen werden nicht gespeichert. Die Vorschau endet spätestens nach 2 Stunden.
    <div class="toolbar" style="margin-top:8px"><button class="btn pri" data-act="ansichtEnde">Vorschau beenden</button></div></div>`;
}
async function benDel(email){ if (!await frage(`Zugang ${email} entfernen?`, 'Entfernen', true)) return; try { await sb(`benutzer?email=eq.${encodeURIComponent(email)}`, {method: 'DELETE'}); } catch(e){ toast(e.message); } benutzerLaden(); }
