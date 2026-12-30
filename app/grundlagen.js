"use strict";
if (new URLSearchParams(location.search).has('demo') && !window.FCF_DEMO) { window.FCF_STOPP = true; if (window.FCF_DEMO_SPERRE) FCF_DEMO_SPERRE(); else document.body.textContent = 'Die Demo konnte nicht geladen werden. Bitte die Seite neu laden.'; throw new Error('Demo nicht geladen'); }   // nie mit der echten Datenbank starten
/* =====================================================================
   FCF Staff – lokale App
   Daten: CSV-Dateien im Ordner daten/ des Git-Repos fcf-budget
   ===================================================================== */
const LS_UI = 'fcf_budget_ui_v1';
let D = null;            // Daten
let dirty = false;       // Änderungen seit letztem Datei-Speichern
let noData = false;      // keine Daten gefunden
let ui = {view:'dashboard', saison:null, hj:'H1', sort:{}, q:{}, stamm:'personen', stat:'budget'};
try { Object.assign(ui, JSON.parse(localStorage.getItem(LS_UI)||'{}')); } catch(e){}
if (location.hash === '#teamseite') ui.view = 'teamseite';
{ const q = new URLSearchParams(location.search), v = q.get('v'), t = q.get('tab'); if (v && /^[a-z]+$/.test(v)) { ui.direkt = true; ui.view = v === 'einstellungen' && t === 'import' ? 'importe' : v; if (t && /^[a-z]+$/.test(t)) ui.einTab = t; if (v === 'berichte' && /^[a-z0-9]{8,20}$/.test(q.get('b') || '')) ui.mbZiel = q.get('b'); if (v === 'berichte' && /^[a-z]{2,12}$/.test(q.get('yt') || '')) ui.ytMeldung = q.get('yt'); if (v === 'buchungen' && ['bus', 'test'].includes(t)) ui.buTab = t;
    /* Link aus dem Vorstands-PDF: Saison, Halbjahr und Bereichsfilter mitgeben (wird nach dem Laden der Daten gesetzt) */
    const sc = q.get('sc'), sa = q.get('saison'), h = q.get('hj'); if (sc || sa || h) ui.link = {sc: /^[\w-]+$/.test(sc || '') ? sc : '', saison: /^[\w-]+$/.test(sa || '') ? sa : '', hj: ['H1', 'H2'].includes(h) ? h : ''};
    history.replaceState(null, '', location.pathname); } }
/* Link zu einem Hilfe-Abschnitt: ?hilfe=<thema> (oder #hilfe-<thema>). Bleibt über die Anmeldung erhalten, danach wird zum Thema gescrollt. */
{ const q = new URLSearchParams(location.search).get('hilfe') ?? (location.hash.match(/^#hilfe-([a-z0-9_]+)$/i) || [])[1];
  if (q != null && /^[a-z0-9_]*$/i.test(q)) { ui.view = 'hilfe'; ui.hilfeZiel = q || '-'; history.replaceState(null, '', location.pathname); } }

/* ---------- Helpers ---------- */
const $ = s => document.querySelector(s);
/* Version der App = Nummer des Pull Requests: bei jeder Änderung hochzählen. Die Zeit der Veröffentlichung kommt automatisch (appRelease). Steht unten auf jedem PDF, damit man sieht, auf welchem Stand es erstellt wurde. */
const APP_VERSION = 'PR 250';
const browserName = () => { const u = navigator.userAgent; return /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\/|FxiOS\//.test(u) ? 'Firefox' : /Chrome\/|CriOS\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser'; };
const versionText = weg => `FCF Staff ${APP_VERSION}${appRelease ? ' vom ' + appReleaseText() : ''} · ${browserName()} · ${weg} · erstellt ${new Date().toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'})}`;
/* Release-Zeit = Zeitpunkt, an dem GitHub Pages diese index.html ausgeliefert hat (Last-Modified). Später nochmals prüfen: ist eine neuere Version online, Hinweis «neu laden». */
let appRelease = null, appNeu = false, appGeprueft = 0;
async function appVersionPruefen(){
  if (!/^https?:/.test(location.protocol) || Date.now() - appGeprueft < 5 * 60e3) return; appGeprueft = Date.now();
  try {
    const r = await fetch(location.pathname, {method: 'HEAD', cache: 'no-store'}); const lm = r.headers.get('last-modified'); if (!lm) return; const t = new Date(lm);
    if (!appRelease) appRelease = t; else if (t > appRelease && !appNeu) { appNeu = true; toast('Neue Version der App verfügbar: unten links «neu laden»'); }
    if (typeof renderNav === 'function') { renderNav(); renderAppNav(); }
  } catch(e){}
}
const appReleaseText = () => appRelease ? appRelease.toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}) : '';
const versionZeile = () => `<div class="appver" title="Version der App und Zeitpunkt der Veröffentlichung">${APP_VERSION}${appRelease ? ` · ${appReleaseText()}` : ''}${appNeu ? ` · <a data-act="appUpdate">Neue Version: neu laden</a>` : ''}</div>`;
document.addEventListener('visibilitychange', () => { if (!document.hidden) appVersionPruefen(); });
appVersionPruefen();
/* IBAN auf Belegen gekürzt (CH******* 000): die PDFs gehen als Mail-Anhang raus, die volle IBAN braucht es dort nicht */
const ibanMaske = x => { const t = String(x || '').replace(/\s+/g, '').toUpperCase(); return t.length > 5 ? `${t.slice(0, 2)}******* ${t.slice(-3)}` : t; };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { if (v === null || v === undefined || v === '') return 0; const n = Number(String(v).replace(/['’\s]/g,'').replace(',', '.')); return isFinite(n) ? n : 0; };
const isSet = v => v !== null && v !== undefined && v !== '';
const r05 = v => Math.round(v * 20) / 20;
const chf = (v, d = 2) => (Number(v) || 0).toLocaleString('de-CH', {minimumFractionDigits:d, maximumFractionDigits:d});
const chf0 = v => chf(v, 0);
const pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–';
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const norm = s => (s||'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z ]/g,' ').split(/\s+/).filter(Boolean).sort().join(' ');
const HJ = {H1:'1. Halbjahr (Vorrunde)', H2:'2. Halbjahr (Rückrunde)'};
const HJk = {H1:'1. HJ', H2:'2. HJ'};
const ART = {einheiten:'pro Einheit (NDS)', pauschal:'Pauschal', einsatz:'pro Einsatz'};
const ARTtag = {einheiten:'ein', pauschal:'pau', einsatz:'eins'};
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(toast._t); toast._t=setTimeout(()=>t.classList.remove('on'),2200); }

/* ---------- Index ---------- */
let idx = {p:{}, t:{}, f:{}};
function reindex(){
  idx = {p:{}, t:{}, f:{}};
  D.personen.forEach(p => idx.p[p.id] = p);
  D.teams.forEach(t => idx.t[t.id] = t);
  D.funktionen.forEach(f => idx.f[f.id] = f);
}
const S = () => D.saisons.find(s => s.id === ui.saison) || D.saisons[D.saisons.length - 1];
const pname = p => p ? `${p.vorname} ${p.nachname}`.trim() : '– offen –';
const pnameRev = p => p ? `${p.nachname} ${p.vorname}`.trim() : '– offen –';
const tname = id => idx.t[id]?.name || id || '–';
const fname = id => idx.f[id]?.name || id || '–';

/* ---------- Berechnung ---------- */
const art = z => idx.f[z.funktionId]?.abrechnung || 'pauschal';
const ansatz = z => (num(z.grund) + num(z.js) + num(z.treue)) * (num(z.faktor) || 1);
/* J+S automatisch: gültige Anerkennung (Person.jsBis) zu Saisonbeginn = jsBetrag, sonst 0 */
const jsDatum = v => { const m = String(v || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/); if (m) return new Date(+m[3], m[2] - 1, +m[1]); const i = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return i ? new Date(+i[1], i[2] - 1, +i[3]) : null; };
const saisonStart = s => { const m = String(s?.id || '').match(/^(\d{4})/); return m ? new Date(+m[1], 6, 1) : new Date(); };
const jsAuto = () => !!D.einstellungen.jsAuto;
const jsBetrag = () => isSet(D.einstellungen.jsBetrag) ? num(D.einstellungen.jsBetrag) : 10;
const jsGueltig = (p, s) => { const d = jsDatum(p?.jsBis); return !!d && d >= saisonStart(s); };
/* Offene Angebote («Fussball für Alle»): Budget, Lohn und Material wie ein Team, aber kein J+S-Angebot. Darum fester Ansatz ohne J+S und Treue, keine Platzplanung, keine Testspiele, keine Mitglieder. */
const OFFEN_KAT = 'Offene Angebote', OFFEN_ANSATZ = 15, OHNE_PLATZ = ['Funktionäre', 'Schiedsrichter', OFFEN_KAT];
const istOffen = tid => idx.t[tid]?.kategorie === OFFEN_KAT;
/* Bezeichnung der Abrechnung: offene Angebote zählen Einsätze (Nachmittage), nicht Einheiten aus der NDS */
const artName = z => istOffen(z.teamId) && art(z) === 'einheiten' ? 'pro Einsatz' : ART[art(z)], einhWort = (z, kurz) => istOffen(z.teamId) ? kurz ? 'Eins.' : 'Einsätze' : kurz ? 'Einh.' : 'Einheiten';
const jsWertT = (z, s) => istOffen(z.teamId) ? 0 : z.personId ? jsWert(z.personId, s) : jsBetrag();
const jsWert = (personId, s) => jsGueltig(idx.p[personId], s) ? jsBetrag() : 0;
const saisonEnde = s => { const a = saisonStart(s); return new Date(a.getFullYear() + 1, 5, 30); };
const jsStatus = (p, s) => { const d = jsDatum(p?.jsBis); if (!d) return {k: 'none', t: 'kein J+S-Datum erfasst'}; if (d >= saisonEnde(s)) return {k: 'ok', t: `J+S gültig bis ${p.jsBis}`};
  if (d >= saisonStart(s)) return {k: 'warn', t: `J+S läuft am ${p.jsBis} ab, vor Saisonende (Wiederholungskurs nötig)`}; return {k: 'red', t: `J+S abgelaufen am ${p.jsBis}`}; };
const jsBadge = (p, s, z) => !p || (z && art(z) !== 'einheiten') ? '' : (st => `<span class="jsb ${st.k}" title="${esc(st.t)}">J+S</span>` + (z ? dipBadges(p) : ''))(jsStatus(p, s));
/* Diplome aus Club Corner (jsDiplom): höchste Trainerstufe + Zusatz (TH, Instruktor) */
const DIP_STUFEN = [[/Diplom B\+/i, 'B+', 'SFV Diplom B+'], [/B-Diplom|UEFA B/i, 'B', 'SFV B-Diplom / UEFA B'], [/Diplom C\+/i, 'C+', 'SFV Diplom C+'], [/SFV C-Diplom|UEFA C/i, 'C', 'SFV C-Diplom / UEFA C'], [/C-Basic/i, 'C-Basic', 'SFV C-Basic Diplom'], [/Fussballtrainer D\/E\/F/i, 'DEF', 'Fussballtrainer D/E/F']];
const DIP_ZUSATZ = [[/Torh(ü|ue)ter/i, 'TH', 'SFV Torhütertrainer'], [/Instruktor/i, 'INS', 'SFV-Instruktor']];
const dipRang = p => { const d = p?.jsDiplom || ''; const i = DIP_STUFEN.findIndex(([re]) => re.test(d)); return i < 0 ? 0 : DIP_STUFEN.length - i; };
const dipBadges = (p, alle) => { const d = p?.jsDiplom || ''; if (!d) return ''; const b = []; const st = DIP_STUFEN.find(([re]) => re.test(d)); if (st) b.push(st);
  DIP_ZUSATZ.forEach(z => { if (z[0].test(d)) b.push(z); }); return b.map(([, k, t], i) => `<span class="jsb dip" ${alle && i === 0 ? 'style="margin-left:0"' : ''} title="${esc(t)}
${esc(d)}">${k}</span>`).join(''); };
const jsInfo = (personId, s) => { const p = idx.p[personId]; if (!p) return ''; const st = jsStatus(p, s); return `<span class="jsb ${st.k}" style="margin-left:0">J+S</span> <span class="lbl-js ${st.k}">${esc(st.t)}</span>`; };
function jsSync(){
  if (!jsAuto()) return 0; let n = 0;
  D.saisons.filter(s => s.status !== 'abgeschlossen').forEach(s => s.zuordnungen.forEach(z => { if (art(z) !== 'einheiten') return; const v = jsWertT(z, s); if (num(z.js) !== v) { z.js = v; n++; } }));
  return n;
}
/* Ansatz effektiv: bei manuellem Budget = Budget manuell ÷ Einheiten Budget (gilt auch für die Abrechnung) */
const ansatzM = z => art(z) === 'einheiten' && isSet(z.budgetManuell) && num(z.einheitenBudget) > 0;
const ansatzEff = z => ansatzM(z) ? num(z.budgetManuell) / num(z.einheitenBudget) : ansatz(z);
const ansatzE = z => num(z.ansatzEinsatz) || num(idx.f[z.funktionId]?.ansatzEinsatz);
function bonusE(z, n){ const f = idx.f[z.funktionId]; return f && num(f.bonusAb) > 0 && n >= num(f.bonusAb) ? num(f.bonus) : 0; }
function budgetCalc(z){
  switch (art(z)) {
    case 'einheiten': return num(z.einheitenBudget) * ansatz(z);
    case 'einsatz': { const n = num(z.budgetEinsaetze); return n * ansatzE(z) + bonusE(z, n); }
    default: return num(z.pauschaleH1) + num(z.pauschaleH2);
  }
}
const budget = z => isSet(z.budgetManuell) ? num(z.budgetManuell) : budgetCalc(z);
const erf = (s, hj, zid) => (s.erfassung[hj] || {})[zid];
function istCalc(z, hj, e){
  switch (art(z)) {
    case 'einheiten': return num(e.einheiten) * ansatzEff(z);
    case 'einsatz': { const n = num(e.einsaetze); return n * ansatzE(z) + bonusE(z, n); }
    default: return e.ok || vzText(e) ? num(z['pauschale' + hj]) : 0;   // Verzicht auf eine Pauschale: der verzichtete Betrag ist die Pauschale
  }
}
/* istVoll: Betrag ohne Verzicht. ist: was ausbezahlt wird (0, wenn die Person in dieser Funktion auf die Auszahlung verzichtet). */
function istVoll(s, z, hj){
  const e = erf(s, hj, z.id); if (!e) return 0;
  return (isSet(e.manuell) ? num(e.manuell) : istCalc(z, hj, e)) + num(e.korrektur);
}
const vzText = e => String(e?.verzicht || '').trim();
/* Zwei Arten mit Kommentar und CHF 0: freiwilliger Verzicht (vzArt leer) und «Funktion nicht ausgeübt» (vzArt 'nicht', kein Anspruch) */
const vzNicht = e => !!vzText(e) && e?.vzArt === 'nicht';
const vzName = e => vzNicht(e) ? 'Nicht ausgeübt' : 'Verzicht';
const vzListeText = l => l.map(x => `${x.z.rolle || fname(x.z.funktionId)}${x.vzArt === 'nicht' ? ' (nicht ausgeübt)' : ''}: ${x.verzicht}`);
const ist = (s, z, hj) => vzText(erf(s, hj, z.id)) ? 0 : istVoll(s, z, hj);
const istJahr = (s, z) => ist(s, z, 'H1') + ist(s, z, 'H2');
const spesenAnteil = z => num(idx.f[z.funktionId]?.spesenanteil);
function detailText(z, hj, e){
  if (!e) return '';
  let t;
  if (isSet(e.manuell)) t = 'Betrag manuell';
  else switch (art(z)) {
    case 'einheiten': t = `${num(e.einheiten)} ${einhWort(z)} × CHF ${chf(ansatzEff(z))}`; break;
    case 'einsatz': { const n = num(e.einsaetze), b = bonusE(z, n); t = `${n} Einsätze × CHF ${chf(ansatzE(z))}` + (b ? ` + Pauschale CHF ${chf0(b)}` : ''); break; }
    default: t = 'Pauschale ' + HJk[hj];
  }
  if (num(e.korrektur)) t += `, Korrektur ${num(e.korrektur) > 0 ? '+' : ''}${chf(e.korrektur)}`;
  if (e.bemerkung) t += ` (${e.bemerkung})`;
  if (vzText(e)) t += ` · ${vzNicht(e) ? 'Funktion nicht ausgeübt, entfällt' : 'Verzicht auf'} CHF ${chf((isSet(e.manuell) ? num(e.manuell) : istCalc(z, hj, e)) + num(e.korrektur))}: ${vzText(e)}`;
  return t;
}
function jahresLohn(s, pid){
  return s.zuordnungen.filter(z => z.personId === pid)
    .reduce((a, z) => a + Math.max(budget(z), istJahr(s, z)) * (1 - spesenAnteil(z) / 100), 0);
}
function ahvPflichtig(s, pid){
  const p = idx.p[pid]; const m = p?.ahvPflicht || 'auto';
  if (m === 'ja') return true; if (m === 'nein') return false;
  return jahresLohn(s, pid) > num(D.einstellungen.ahvFreigrenze);
}
function abrechnung(s, pid, hj){
  const pos = [];
  s.zuordnungen.filter(z => z.personId === pid).forEach(z => {
    const e = erf(s, hj, z.id); const b = ist(s, z, hj), vz = vzText(e);
    if (!e || (!b && !vz)) return;
    const sp = r05(b * spesenAnteil(z) / 100);
    pos.push({z, betrag: b, spesen: sp, detail: detailText(z, hj, e), ...(vz ? {verzicht: vz, verzichtBetrag: istVoll(s, z, hj), vzArt: vzNicht(e) ? 'nicht' : ''} : {})});
  });
  const bo = s.belege?.[hj]?.[pid];
  if (bo && isSet(bo.brutto)) {   // Nachtrag: Beträge wie damals ausbezahlt, auf die Funktionen verteilt
    const brutto = num(bo.brutto), spesen = Math.min(num(bo.spesen), brutto), zs = s.zuordnungen.filter(z => z.personId === pid);
    const w = zs.map(z => budgetHJ(z, hj)), tw = w.reduce((a, x) => a + x, 0), ant = i => zs.length ? (tw > 0 ? w[i] / tw : 1 / zs.length) : 1;
    let rb = brutto, rs = spesen; const np = (zs.length ? zs : [{rolle: 'Nachtrag', funktionId: '', teamId: ''}]).map((z, i, arr) => { const last = i === arr.length - 1, b = last ? rb : Math.round(brutto * ant(i) * 20) / 20, sp = last ? rs : Math.round(spesen * ant(i) * 20) / 20; rb -= b; rs -= sp; return {z, betrag: b, spesen: sp, detail: 'Nachtrag, Betrag gemäss damaliger Auszahlung'}; }).filter((x, i, arr) => x.betrag || arr.length === 1);
    const ahv = isSet(bo.ahv) ? num(bo.ahv) : 0;
    return {pos: np, brutto, spesen, lohn: brutto - spesen, pflicht: ahv > 0, ahv, netto: brutto - ahv, nachtrag: true};
  }
  const bruttoVoll = pos.reduce((a, x) => a + x.betrag, 0);
  const spesenVoll = pos.reduce((a, x) => a + x.spesen, 0);
  // Ausrüstungsgutschein: bis zur ganzen Entschädigung möglich. Er geht zuerst vom pauschalen Spesenanteil ab
  // (Arbeitsmittel sind Auslagen, die sonst die Spesenpauschale deckt), erst der Rest vom Lohnanteil.
  const gutschein = lgBetrag(s, pid, hj, bruttoVoll);
  const brutto = bruttoVoll - gutschein, spesen = Math.max(0, spesenVoll - gutschein), lohn = brutto - spesen;
  const pflicht = ahvPflichtig(s, pid);
  const E = D.einstellungen;
  const basis = E.ahvBasis === 'lohn' ? lohn : brutto;
  const ahv = pflicht ? r05(basis * num(E.ahvSatz) / 100) : 0;
  const vzPos = pos.filter(x => x.verzicht), su = l => l.reduce((a, x) => a + x.verzichtBetrag, 0);   // Verzicht und nicht ausgeübt: stehen im Beleg, werden nicht ausbezahlt
  const verzicht = su(vzPos.filter(x => x.vzArt !== 'nicht')), nichtAus = su(vzPos.filter(x => x.vzArt === 'nicht'));   // nicht ausgeübt: kein Anspruch, zählt nicht zur Entschädigung
  return {pos, brutto, spesen, lohn, pflicht, ahv, netto: brutto - ahv, gutschein, gsSpesen: spesenVoll - spesen, gsLohn: gutschein - (spesenVoll - spesen), bruttoVoll, verzicht, nichtAus, vzPos};
}
/* ---------- Ausrüstungsgutschein als Lohnwahl ----------
   Jede Person kann pro Halbjahr wählen, einen Teil ihrer Entschädigung (höchstens E.lgMax, zuerst vom Spesenanteil, dann vom Lohnanteil) als Gutschein für Arbeitsmittel zu beziehen.
   Die Wahl steht in belege.gutschein. Die Auszahlung (brutto, netto) sinkt um diesen Betrag.
   Der Gutschein selbst ist ein normaler Eintrag in «gutscheine» mit setId 'lohn' (nur im Shop für Arbeitsmittel, kein Bargeld) und belastet NICHT die Team-Position «Ausstattung».
   Die steuerliche Behandlung (Lohnumwandlung?) muss der Verein mit der Steuerverwaltung klären, siehe Hinweis in Einstellungen und Hilfe. */
const LG_SET = 'lohn';
const lgAktiv = () => !!D.einstellungen.lgAktiv && (src?.kind !== 'sb' || !!src.lgOk);
const lgMax = () => num(D.einstellungen.lgMax) > 0 ? num(D.einstellungen.lgMax) : 500;
const lgWahl = (s, pid, hj) => num(s.belege?.[hj]?.[pid]?.gutschein);
function lgBetrag(s, pid, hj, bruttoVoll){
  const w = lgWahl(s, pid, hj); if (!(w > 0)) return 0;
  return Math.max(0, Math.min(w, bruttoVoll));
}
const lgGutschein = (s, pid, hj) => (s.gutscheine || []).find(g => g.setId === LG_SET && g.personId === pid && String(g.notiz || '').startsWith('Lohnanteil ' + hj) && g.status !== 'storniert');
const lgNeuMoeglich = (s, pid, hj) => abrechnung(s, pid, hj).gutschein > 0 && !lgGutschein(s, pid, hj);
function lgNeu(s, pid, hj){   // neuer Gutschein-Eintrag für die gewählte Lohn-Gutschein-Summe, oder null
  const a = abrechnung(s, pid, hj), p = idx.p[pid]; if (!p || !(a.gutschein > 0) || lgGutschein(s, pid, hj)) return null;
  const tid = s.zuordnungen.find(z => z.personId === pid && z.teamId)?.teamId || '';
  const g = {id: uid('g'), code: gsCode(p), personId: pid, teamId: tid, setId: LG_SET, betrag: a.gutschein, betragEff: '', status: 'versendet', gueltigBis: gsBis(s.id), erstelltAm: new Date().toISOString().slice(0, 16).replace('T', ' '), erstelltVon: src?.user || '', eingeloestAm: '', eingeloestVon: '', notiz: `Lohnanteil ${hj} ${s.id}`};
  (s.gutscheine ||= []).push(g); return g;
}
/* Beim Markieren als «ausbezahlt» (Zahlungslauf, TKB-Datei, Status in Dokumente): Gutscheine erstellen und per Mail schicken. Läuft nach persist(). */
async function lgNachAuszahlung(s, hj, pids){
  if (src?.vorschau) return; if (src?.kind === 'sb' && !['admin', 'sportchef'].includes(rolle())) { if (pids.some(pid => lgNeuMoeglich(s, pid, hj))) toast('Ausrüstungsgutscheine erstellt der Admin unter «Belege und Lohnausweise» mit 🎟'); return; }
  const neu = pids.map(pid => lgNeu(s, pid, hj)).filter(Boolean); if (!neu.length) return;
  persist(); render();
  clearTimeout(saveTimer); for (let i = 0; i < 40 && (saving || dirty); i++) { if (!saving) await saveAll(); else await new Promise(r => setTimeout(r, 250)); }
  if (conflict) return toast('Gutscheine erstellt, Mails nicht verschickt (Konflikt beim Speichern)');
  if (src?.kind !== 'sb') return toast(`${neu.length} ${neu.length === 1 ? 'Ausrüstungsgutschein' : 'Ausrüstungsgutscheine'} erstellt. Mail unter Trainer-Ausstattung verschicken.`);
  toast(`${neu.length} ${neu.length === 1 ? 'Ausrüstungsgutschein wird' : 'Ausrüstungsgutscheine werden'} verschickt …`);
  const fehler = [];
  for (const g of neu) {
    let pdf = ''; try { const b = await gsPDF(g); pdf = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.readAsDataURL(b); }); } catch(e){}
    let j = await mailSenden('gutschein', {code: g.code, pdf, absender: pname(idx.p[src.personId]) || src.user});
    if (j.status === 404) { await new Promise(ok => setTimeout(ok, 1500)); j = await mailSenden('gutschein', {code: g.code, pdf, absender: pname(idx.p[src.personId]) || src.user}); }
    if (!j.ok) fehler.push(pname(idx.p[g.personId]));
  }
  if (fehler.length) dialog('Gutschein-Mails nicht verschickt', `<p>Die Gutscheine sind erstellt, aber die Mail an ${esc(fehler.join(', '))} ging nicht raus.</p><p class="hint">Unter Material → Trainer-Ausstattung beim Gutschein auf «✉ senden» tippen.</p>`, '<button class="btn pri" value="cancel">OK</button>');
  else toast(`${neu.length} ${neu.length === 1 ? 'Ausrüstungsgutschein' : 'Ausrüstungsgutscheine'} per Mail verschickt, Shop in CC`);
  setTimeout(sbCheckRemote, 400);
}
const LG_HINWEIS = 'Die steuerliche Behandlung des Gutscheins ist mit der kantonalen Steuerverwaltung zu klären. Kann eine Person frei zwischen Lohn und Gutschein wählen, kann die Steuerverwaltung den Gutschein als Lohn betrachten (Lohnumwandlung).';
function personenMitBetrag(s, hj){
  const ids = [...new Set(s.zuordnungen.filter(z => z.personId).map(z => z.personId).concat(Object.keys(s.belege?.[hj] || {}).filter(id => isSet(s.belege[hj][id]?.brutto))))];
  return ids.map(pid => ({p: idx.p[pid], a: abrechnung(s, pid, hj)})).filter(x => x.p && (x.a.brutto || x.a.gutschein || x.a.vzPos?.length) && scPersonOk(s, x.p.id))
    .sort((a, b) => pnameRev(a.p).localeCompare(pnameRev(b.p), 'de'));
}
/* Gliederung des Teambudgets. Ab Saison 2027/28 (tkNeu) fünf Aufwandgruppen danach, wer bezahlt und wer entscheidet. Frühere Saisons behalten die Gruppen aus den Stammdaten.
   Beträge und Schlüssel der Positionen sind in beiden Fällen gleich, nur Gruppe, Reihenfolge und Name ändern. */
const BG_NEU = [
  ['Löhne und Entschädigungen', 'Auszahlung mit dem Lohn', ['trainerBasis', 'zuschlag', 'marktpreis', 'spezial', 'massage', 'koordination', 'funktionaere', 'waesche']],
  ['Spielbetrieb', 'Nach Beleg, Wäsche mit Maximum', ['sr', 'tenue', 'ueberzieher', 'bussen', 'turnierspesen']],
  ['Teamkasse und Lager', 'Das Team entscheidet bis zum Betrag', ['teamkasse', 'trainingslager']],
  ['Material und Ausstattung', 'Der Verein kauft ein und bezahlt', ['material', 'ausstattung', 'apps']],
  ['Zusatzleistungen', 'Nur einzelne Teams, vor allem Aktive', ['ausruestung', 'veo', 'schuhgeld', 'verpflegung']]];
const BG_NAME = {waesche: 'Wäschedienst', tenue: 'Wäsche Spiele (Maximum)', bussen: 'Bussen', veo: 'Video-Analyse'};
/* Positionen einer Saison mit Gruppe, Name und Reihenfolge. lohn = läuft über die Entschädigung, nicht über die Teamspesen. Unbekannte Positionen bleiben in ihrer Gruppe. */
function bPos(s){
  if (!tkNeu(s)) return D.budgetPositionen.map(p => ({...p, lohn: p.gruppe === 'Betreuung'}));
  const neu = BG_NEU.flatMap(([gruppe, , ids], i) => ids.map(id => D.budgetPositionen.find(p => p.id === id)).filter(Boolean).map(p => ({...p, gruppe, name: BG_NAME[p.id] || p.name, lohn: i === 0})));
  const drin = new Set(neu.map(p => p.id));
  return neu.concat(D.budgetPositionen.filter(p => !drin.has(p.id)).map(p => ({...p, lohn: p.gruppe === 'Betreuung'})));
}
const bGruppen = s => [...new Set(bPos(s).map(p => p.gruppe))];
const bRegel = (s, g) => tkNeu(s) ? BG_NEU.find(x => x[0] === g)?.[1] || '' : '';
const bLohnL = s => tkNeu(s) ? 'Löhne' : 'Betreuung';
const teamLohnSum = (s, tid) => bPos(s).filter(p => p.lohn).reduce((a, p) => a + num((s.teamBudget[tid] || {})[p.id]), 0);
const teamBudgetSum = (s, tid, gruppe) => {
  const tb = s.teamBudget[tid] || {};
  return bPos(s).filter(p => !gruppe || p.gruppe === gruppe).reduce((a, p) => a + num(tb[p.id]), 0);
};
const teamAufwand = (s, tid) => D.budgetPositionen.filter(p => p.art === 'aufwand').reduce((a, p) => a + num((s.teamBudget[tid] || {})[p.id]), 0);
const teamErtrag = (s, tid) => D.budgetPositionen.filter(p => p.art === 'ertrag').reduce((a, p) => a + num((s.teamBudget[tid] || {})[p.id]), 0);
