"use strict";
/* ---------- Budget-Matrix: Saison-Parameter, Team-Eckdaten, Formeln und Übersteuerungen ----------
   Gespeichert in team_eckdaten: Parameter unter teamId '_PARAM', Team-Schalter als Felder, Übersteuerungen als Feld 'm:<schlüssel>' = 1.
   Berechnete Werte werden in teamBudget bzw. teamEckdaten (einheiten, staff) geschrieben, damit alle anderen Ansichten unverändert rechnen. */
const BM_P = '_PARAM';
function bmRender(){ const w = document.querySelector('.bmtw'), x = w?.scrollLeft || 0, y = w?.scrollTop || 0, a = document.activeElement, ak = a?.dataset?.bm ? `[data-bm="${a.dataset.bm}"][data-k="${a.dataset.k}"]` : null; render(); const n = document.querySelector('.bmtw'); if (n) { n.scrollLeft = x; n.scrollTop = y; } }
const BM_PARAMS = [
  ['spielerProStaff', 'Spieler pro Staff', 10], ['turnier', 'CHF pro Turnier (Durchschnitt Turnierbeitrag)', 60],
  ['srKlein', 'Schiri CHF pro Spiel, kleines Feld', 30], ['srGross', 'Schiri CHF pro Spiel, grosses Feld', 60], ['heim', 'Anteil Heimspiele', 0.5],
  ['waesche5', 'Wäsche pro Spiel Kinderfussball', 25], ['waesche7', 'Wäsche pro Spiel 7er', 30], ['waesche9', 'Wäsche pro Spiel 9er', 35], ['waesche11', 'Wäsche pro Spiel 11er', 40], ['ueberzieher', 'Überzieher CHF pro Mannschaft', 100], ['ueberzieherMax', 'Überzieher maximal CHF pro Team und Jahr', 200], ['trainerBasis', 'Trainer Basis CHF pro Einheit und Staff', 20],
  ['zuschlag', 'Zuschlag Leistung CHF pro Einheit und Staff', 10], ['koord', 'Teamkoordination CHF pro Mannschaft', 80], ['ausstattung', 'Ausstattung Trainer CHF pro Staff', 200],
  ['material', 'Material CHF pro Spieler', 25], ['teamApp', 'Team-App CHF pro Team', 40], ['teamkasse', 'Teamkasse CHF pro Spieler', 15],
  ['jsFaktor', 'J+S Faktor', 0.7], ['jsSatz', 'J+S CHF pro Spieler und Einheit', 1.95]];
/* Regeln ab Saison 2027/28: eine Teamkasse pro Team für die ganze Saison (Turniere, Teamanlässe, Bus, zusätzliche Wäsche), Wäsche höchstens bis zum Budget,
   Team-App bezahlt der Verein. Frühere Saisons rechnen unverändert mit den alten Parametern. */
const TK_AB = '2027-28', tkNeu = s => String(s?.id || '') >= TK_AB, buAb = s => String(s?.id || '') >= '2026-27';   // buAb: Verbandsbussen pro Team erfassen, schon ab 2026/27
const TK_PARAMS = [['tkKopf', 'Teamkasse CHF pro Spieler/in', 10], ['tkTeam', 'Teamkasse CHF pro Mannschaft, Nachwuchs', 500], ['tkTeamErw', 'Teamkasse CHF pro Mannschaft, Aktive und Senioren', 150],
  ['tkFix', 'Teamkasse fester Betrag, Frauen 2. Liga und Herren 1', 2000], ['busKm', 'Vereinsbus CHF pro km', 0.25]];
const TK_FIX = ['DAMEN1', 'H1'], TK_ALT = {turnier: 1, teamkasse: 1, teamApp: 1}, TK_POS_WEG = {turnierspesen: 1, apps: 1};
const bmParams = s => tkNeu(s) ? BM_PARAMS.filter(([k]) => !TK_ALT[k]).concat(TK_PARAMS) : BM_PARAMS;
const bmParDef = k => BM_PARAMS.find(p => p[0] === k) || TK_PARAMS.find(p => p[0] === k);
const istNachwuchs = t => ['Kinderfussball', 'Junioren'].includes(t?.kategorie) || /^Junior(en|innen)/i.test(t?.name || '');
const tkSatz = tid => bmPar(istNachwuchs(idx.t[tid]) ? 'tkTeam' : 'tkTeamErw');
const tkBetrag = (e, tid) => !num(e.spieler) ? 0 : TK_FIX.includes(tid) ? bmPar('tkFix') : num(e.spieler) * bmPar('tkKopf') + num(e.teams) * tkSatz(tid);
const BM_EING = [['spieler', 'Anzahl Spieler/innen'], ['teams', 'Anzahl Mannschaften'], ['beitrag', 'Mitgliederbeitrag pro Spieler'], ['meisterschaft', 'Meisterschaftsspiele'], ['testspiele', 'Testspiele'], ['turniere', 'PMF Turniere'],
  ['trainingsProWoche', 'Trainings pro Woche'], ['wochen', 'Trainingswochen pro Jahr'], ['atTt', 'AT/TT pro Woche'], ['turniereMannschaft', 'Turniere pro Mannschaft']];
const BM_SPIELFORM = [[5, 'Kinderfussball'], [7, '7er'], [9, '9er'], [11, '11er']];
const bmSpielform = e => BM_SPIELFORM.find(x => x[0] === num(e.spielform))?.[1] || '–';
const bmSpiele = e => num(e.meisterschaft) + num(e.testspiele) + num(e.turniereMannschaft) * num(e.teams) + num(e.turniere);
const BM_FLAGS = [['waeschePauschale', 'Wäsche als Pauschale (sonst via Spesen)'], ['leistung', 'Leistungsteam (Zuschlag)'], ['jsBerechtigt', 'J+S-berechtigt']];
/* Die Wäsche-Pauschale ist abgeschafft: Die Zeile steht nur noch in alten Saisons, in denen ein Team sie eingeschaltet hat */
const bmFlags = (s, teams) => BM_FLAGS.filter(([k]) => k !== 'waeschePauschale' || (!tkNeu(s) && teams.some(t => num((s.teamEckdaten[t.id] || {})[k]))));
const bmR50 = v => Math.round(v / 50) * 50;
const bmTurnAnz = e => num(e.turniereMannschaft);
let bmS = null; const bmPar = k => { const v = ((bmS || S()).teamEckdaten[BM_P] || {})[k]; return isSet(v) ? num(v) : bmParDef(k)[2]; };
const bmNeu = () => tkNeu(bmS || S());
/* Formeln: Schlüssel = Eckdaten-Feld (ek) oder Budgetposition (Position-ID). [Quelle, Funktion(e), Faktor-Parameter für Spalte «Faktor»] */
const BM_F = {
  einheiten: ['ek', e => Math.round((num(e.wochen) * num(e.trainingsProWoche) + num(e.meisterschaft) + bmTurnAnz(e)) / 10) * 10, null, 'Wochen × Trainings + Meisterschaft + Turniere, gerundet auf 10'],
  staff: ['ek', e => Math.round(num(e.spieler) / bmPar('spielerProStaff')), 'spielerProStaff', 'Spieler ÷ Spieler pro Staff'],
  sr: ['pos', e => (num(e.spielform) === 11 ? bmPar('srGross') : bmPar('srKlein')) * (num(e.meisterschaft) + num(e.testspiele)) * bmPar('heim'), null, 'Satz (11er gross, sonst klein) × (Meisterschaft + Test) × Anteil Heimspiele'],
  turnierspesen: ['pos', e => bmNeu() ? 0 : num(e.turniereMannschaft) * num(e.teams) * bmPar('turnier'), 'turnier', 'Turniere pro Mannschaft × Mannschaften × CHF pro Turnier'],
  tenue: ['pos', e => num(e.spielform) ? bmPar('waesche' + num(e.spielform)) * bmSpiele(e) : 0, null, 'Wäsche pro Spiel (nach Spielform) × (Meisterschaft + Test + Turniere × Mannschaften + PMF Turniere)'],
  ueberzieher: ['pos', e => Math.min(num(e.teams) * bmPar('ueberzieher'), bmPar('ueberzieherMax')), 'ueberzieher', 'Mannschaften × Faktor, maximal Höchstbetrag pro Jahr'],
  trainerBasis: ['pos', e => num(e.einheiten) * num(e.staff) * bmPar('trainerBasis'), 'trainerBasis', 'Einheiten × Staff × Faktor'],
  zuschlag: ['pos', e => num(e.leistung) ? num(e.einheiten) * num(e.staff) * bmPar('zuschlag') : 0, 'zuschlag', 'Einheiten × Staff × Faktor, nur Leistungsteams'],
  koordination: ['pos', e => num(e.teams) * bmPar('koord'), 'koord', 'Mannschaften × Faktor'],
  ausstattung: ['pos', e => num(e.staff) * bmPar('ausstattung'), 'ausstattung', 'Staff × Faktor'],
  material: ['pos', e => num(e.spieler) * bmPar('material'), 'material', 'Spieler × Faktor'],
  apps: ['pos', e => num(e.spieler) && !bmNeu() ? bmPar('teamApp') : 0, 'teamApp', 'Faktor pro Team (Teams mit Spielern)'],
  teamkasse: ['pos', (e, tid) => bmNeu() ? tkBetrag(e, tid) : bmR50(num(e.spieler) * bmPar('teamkasse')), 'teamkasse', 'Spieler × Faktor, gerundet auf 50'],
  js: ['pos', e => num(e.jsBerechtigt) ? Math.round(bmPar('jsFaktor') * num(e.spieler) * num(e.einheiten) * bmPar('jsSatz')) : 0, 'jsFaktor', 'Faktor × Spieler × Einheiten × CHF-Satz, nur J+S-berechtigt'],
  beitraege: ['pos', e => num(e.beitrag) * num(e.spieler), null, 'Beitrag × Spieler']};
const bmFormel = k => k === 'teamkasse' && bmNeu() ? 'Spieler × CHF pro Spieler/in + Mannschaften × CHF pro Mannschaft. Frauen 2. Liga und Herren 1: fester Betrag' : BM_F[k]?.[3];
const bmTeams = s => D.teams.filter(t => (s.teamEckdaten[t.id] && num(s.teamEckdaten[t.id].spieler)) || Object.values(s.teamBudget[t.id] || {}).some(v => num(v))).sort((a, b) => num(a.pos) - num(b.pos));
const bmIstFormel = k => !!BM_F[k];
const bmManuell = (s, tid, k) => !!num((s.teamEckdaten[tid] || {})['m:' + k]);
/* Rechnet ein Team neu (nur nicht übersteuerte Felder). Reihenfolge: Einheiten/Staff zuerst. */
function bmRecalc(s, tid){
  bmS = s; const e = s.teamEckdaten[tid] ||= {}, tb = s.teamBudget[tid] ||= {};
  ['einheiten', 'staff'].forEach(k => { if (!bmManuell(s, tid, k)) { const v = BM_F[k][1](e, tid); if (v) e[k] = v; else delete e[k]; } });
  Object.entries(BM_F).forEach(([k, [src, fn]]) => { if (src !== 'pos' || bmManuell(s, tid, k) || !D.budgetPositionen.some(p => p.id === k)) return; const v = Math.round(fn(e, tid) * 100) / 100; if (v) tb[k] = v; else delete tb[k]; });
  bmS = null; waepSync(s, tid);
}
const bmRecalcAll = s => bmTeams(s).forEach(t => bmRecalc(s, t.id));
/* Wäsche als Pauschale: pro Team automatisch eine Funktion «Wäsche-Pauschale» (ohne Person), Betrag = Budget Wäsche, je Hälfte pro HJ. Bereits bestätigte Halbjahre bleiben. */
const WAEP = 'WAEP';
function waepFunktion(){
  if (idx.f[WAEP]) return false;
  D.funktionen.push({id: WAEP, name: 'Wäsche-Pauschale', bereich: 'Staff', abrechnung: 'pauschal', spesenanteil: 100, pauschaleHJ: 0, ansatzEinsatz: 0, bonusAb: 0, bonus: 0});
  reindex(); return true;
}
function waepSync(s, tid){
  const e = s.teamEckdaten[tid] || {}, zs = s.zuordnungen.filter(z => z.teamId === tid && z.funktionId === WAEP);
  if (num(e.waeschePauschale)) {
    waepFunktion();
    let z = zs[0];
    if (!z) { z = {id: uid('z'), personId: null, teamId: tid, funktionId: WAEP, rolle: 'Wäsche-Pauschale', trainings: 0, spiele: 0, einheitenBudget: 0, grund: 0, js: 0, treue: 0, faktor: 1, pauschaleH1: 0, pauschaleH2: 0, ansatzEinsatz: 0, budgetEinsaetze: 0, budgetManuell: null, notiz: 'automatisch aus Budget-Matrix'}; s.zuordnungen.push(z); }
    const tot = num((s.teamBudget[tid] || {}).tenue), h1 = Math.round(tot / 2), h2 = Math.round(tot - h1);
    if (!erf(s, 'H1', z.id)?.ok) z.pauschaleH1 = h1;
    if (!erf(s, 'H2', z.id)?.ok) z.pauschaleH2 = h2;
  } else zs.forEach(z => { if (!z.personId && !erf(s, 'H1', z.id) && !erf(s, 'H2', z.id)) s.zuordnungen.splice(s.zuordnungen.indexOf(z), 1); });
}
/* Einmalige Einrichtung pro Saison: Parameter-Standardwerte, Team-Schalter aus bisherigen Werten ableiten, Abweichungen als Übersteuerung markieren. */
function bmInit(s){
  if (s.teamEckdaten[BM_P]) return false;
  if (!D.budgetPositionen.some(p => p.id === 'veo')) { const a = D.budgetPositionen.find(p => p.id === 'apps'); if (a) a.name = 'Team-App'; const i = D.budgetPositionen.indexOf(a); D.budgetPositionen.splice(i < 0 ? D.budgetPositionen.length : i + 1, 0, {id: 'veo', gruppe: 'Material', art: 'aufwand', name: 'VEO Video-Analyse'}); }
  const P = s.teamEckdaten[BM_P] = {}; bmParams(s).forEach(([k, , d]) => P[k] = d);
  bmS = s;
  bmTeams(s).forEach(t => {
    const e = s.teamEckdaten[t.id] ||= {}, tb = s.teamBudget[t.id] ||= {};
    const mt = num(e.meisterschaft) + num(e.testspiele);
    if (num(tb.zuschlag)) e.leistung = 1;
    if (!isSet(e.spielform)) e.spielform = bmSpielformAuto(t, e);
    if (num(tb.js)) e.jsBerechtigt = 1;
    if (num(tb.turnierspesen) && num(e.teams)) e.turniereMannschaft = Math.round(num(tb.turnierspesen) / num(e.teams) / 60 * 100) / 100;
    if (num(tb.apps) && num(tb.apps) !== 40) { tb.veo = num(tb.apps) - (num(e.spieler) ? 40 : 0); }
    // Übersteuerungen: wo der gespeicherte Wert von der Formel abweicht (ausser Turniere nach Spielern und Team-App: dort gilt neu die Formel)
    ['einheiten', 'staff'].forEach(k => { if (isSet(e[k]) && Math.abs(num(e[k]) - BM_F[k][1](e)) > 0.5) e['m:' + k] = 1; });
    Object.entries(BM_F).forEach(([k, [src, fn]]) => { if (src !== 'pos' || k === 'apps') return; if (Math.abs(num(tb[k]) - fn(e, t.id)) > 0.5) e['m:' + k] = 1; });
  });
  bmS = null; bmRecalcAll(s); return true;
}
function bmSpielformAuto(t, e){
  if (t.kategorie === 'Kinderfussball' || t.id === 'FF11') return 5;
  if (num(e.feldGross) || /herren|frauen|senior|liga|\b[ABC]\d|YL[ABC]|FF17|A-Prom/i.test(t.name + ' ' + t.id)) return 11;
  return /7/.test(t.id + t.name) ? 7 : num(e.spieler) || num(e.meisterschaft) ? 9 : '';
}
function bmMigr(s){
  const P = s.teamEckdaten[BM_P]; if (!P) return false; let ch = false;
  Object.entries(s.teamEckdaten).forEach(([tid, e]) => { if (tid === BM_P || !('turniereNachSpieler' in e)) return; if (num(e.turniereNachSpieler)) e.turniereMannschaft = Math.round(num(e.spieler) / 10 * (isSet(P.tps) ? num(P.tps) : 3) * 100) / 100; delete e.turniereNachSpieler; bmRecalc(s, tid); ch = true; });
  if ('tps' in P) { delete P.tps; ch = true; }
  if ('tenue' in P) { delete P.tenue; ch = true;
    const pz = D.budgetPositionen.find(p => p.id === 'tenue'); if (pz) pz.name = 'Wäsche Spiele (Tenü)';
    bmTeams(s).forEach(t => { const e = s.teamEckdaten[t.id] ||= {}; if (!isSet(e.spielform)) e.spielform = bmSpielformAuto(t, e); delete e.feldGross; delete e['m:tenue']; }); }
  /* Erste Saison mit der gemeinsamen Teamkasse: von Hand gesetzte Beträge der alten Regeln fallen weg */
  if (tkNeu(s) && !('tkKopf' in P)) { ch = true; Object.values(s.teamEckdaten).forEach(e => ['teamkasse', 'turnierspesen', 'apps'].forEach(k => delete e['m:' + k])); }
  bmParams(s).forEach(([k, , d]) => { if (!(k in P)) { P[k] = d; ch = true; } });
  bmS = s; Object.entries(s.teamEckdaten).forEach(([tid, e]) => { if (tid === BM_P) return; Object.keys(e).filter(k => k.startsWith('m:')).forEach(mk => { const k = mk.slice(2), f = BM_F[k]; if (!f) return; const v = f[0] === 'ek' ? e[k] : (s.teamBudget[tid] || {})[k]; if (Math.abs(num(v) - f[1](e, tid)) < 0.5) { delete e[mk]; ch = true; } }); }); bmS = null;
  if (ch) bmRecalcAll(s);
  return ch;
}
/* Berechnungsgrundlage mit den echten Zahlen eines Teams, z.B. «30 CHF × (18 + 6) Spiele × 0.5» */
const fmtN = v => Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
function bmErkl(s, tid, k){
  if (!s.teamEckdaten[BM_P]) return '';
  const e = s.teamEckdaten[tid] || {}, z = v => fmtN(num(v)); bmS = s;
  try {
    if (!BM_F[k]) return 'freier Betrag';
    const fv = BM_F[k][1](e, tid), pre = bmManuell(s, tid, k) ? `manuell übersteuert (Formel: ${chf0(fv)}) · ` : '';
    const P = x => z(bmPar(x));
    const t = {
      einheiten: `${z(e.wochen)} Wochen × ${z(e.trainingsProWoche)} Trainings + ${z(e.meisterschaft)} Spiele + ${z(e.turniereMannschaft)} Turniere, gerundet auf 10`,
      staff: `${z(e.spieler)} Spieler ÷ ${P('spielerProStaff')}, gerundet`,
      sr: `${num(e.spielform) === 11 ? P('srGross') : P('srKlein')} CHF (${bmSpielform(e)}) × (${z(e.meisterschaft)} + ${z(e.testspiele)}) Spiele × ${P('heim')} Heimspiele`,
      turnierspesen: bmNeu() ? 'in der Teamkasse' : `${z(e.turniereMannschaft)} Turniere × ${z(e.teams)} Mannschaften × ${P('turnier')} CHF`,
      tenue: num(e.spielform) ? `${P('waesche' + num(e.spielform))} CHF (${bmSpielform(e)}) × (${z(e.meisterschaft)} + ${z(e.testspiele)} Spiele + ${z(e.turniereMannschaft)} × ${z(e.teams)} Turniere${num(e.turniere) ? ` + ${z(e.turniere)} PMF` : ''}) · ${num(e.waeschePauschale) ? 'als Pauschale' : 'via Spesenabrechnung'}` : 'keine Spielform gesetzt',
      ueberzieher: `${z(e.teams)} Mannschaften × ${P('ueberzieher')} CHF${num(e.teams) * bmPar('ueberzieher') > bmPar('ueberzieherMax') ? `, begrenzt auf max. ${P('ueberzieherMax')} CHF` : `, max. ${P('ueberzieherMax')} CHF`}`,
      trainerBasis: `${z(e.einheiten)} Einheiten × ${z(e.staff)} Staff × ${P('trainerBasis')} CHF`,
      zuschlag: num(e.leistung) ? `${z(e.einheiten)} Einheiten × ${z(e.staff)} Staff × ${P('zuschlag')} CHF` : 'kein Leistungsteam',
      koordination: `${z(e.teams)} Mannschaften × ${P('koord')} CHF`,
      ausstattung: `${z(e.staff)} Staff × ${P('ausstattung')} CHF`,
      material: `${z(e.spieler)} Spieler × ${P('material')} CHF`,
      apps: bmNeu() ? 'bezahlt der Verein zentral' : num(e.spieler) ? `pauschal ${P('teamApp')} CHF pro Team` : 'keine Spieler erfasst',
      teamkasse: bmNeu() ? (!num(e.spieler) ? 'keine Spieler erfasst' : TK_FIX.includes(tid) ? `fester Betrag ${P('tkFix')} CHF` : `${z(e.spieler)} Spieler × ${P('tkKopf')} CHF + ${z(e.teams)} Mannschaften × ${z(tkSatz(tid))} CHF, ganze Saison`) : `${z(e.spieler)} Spieler × ${P('teamkasse')} CHF, gerundet auf 50`,
      js: num(e.jsBerechtigt) ? `${P('jsFaktor')} × ${z(e.spieler)} Spieler × ${z(e.einheiten)} Einheiten × ${P('jsSatz')} CHF` : 'nicht J+S-berechtigt',
      beitraege: `${z(e.spieler)} Spieler × ${z(e.beitrag)} CHF`}[k];
    return pre + (t || '');
  } finally { bmS = null; }
}
function bmSnapshot(s){ return {saison: s.id, tb: JSON.stringify(s.teamBudget), ek: JSON.stringify(s.teamEckdaten), aufw: bmTeams(s).reduce((a, t) => a + teamAufwand(s, t.id), 0), ertr: bmTeams(s).reduce((a, t) => a + teamErtrag(s, t.id), 0)}; }
V.budgetmatrix = () => {
  const s = S(), gesp = budgetGesperrt(s.id);   // freigegeben und keine Anpassung offen: nichts automatisch ändern, Felder gesperrt
  if (!gesp) { const neuTk = tkNeu(s) && s.teamEckdaten[BM_P] && !('tkKopf' in s.teamEckdaten[BM_P]); if (bmMigr(s)) { persist(); toast(neuTk ? `Teamkasse ${s.name} nach den neuen Regeln berechnet` : 'Turniere Kinderfussball auf «pro Mannschaft» umgestellt'); } }
  if (!gesp && bmInit(s)) { persist(); toast('Budget-Matrix eingerichtet: Formeln und Parameter für ' + s.name + ' aktiv'); }
  if (!gesp && s.teamEckdaten[BM_P] && (!ui.bmSnap || ui.bmSnap.saison !== s.id)) { const nf = D.funktionen.length, vor = JSON.stringify([s.teamBudget, s.teamEckdaten, s.zuordnungen]); bmRecalcAll(s); if (D.funktionen.length !== nf || JSON.stringify([s.teamBudget, s.teamEckdaten, s.zuordnungen]) !== vor) persist(); }
  if (!ui.bmSnap || ui.bmSnap.saison !== s.id) ui.bmSnap = bmSnapshot(s);
  const snap = ui.bmSnap, tb0 = JSON.parse(snap.tb), ek0 = JSON.parse(snap.ek);
  const alle = bmTeams(s).filter(t => scOk(t.id)); if (ui.bmTeam && !idx.t[ui.bmTeam]) ui.bmTeam = '';
  /* «Budget bearbeiten» (Team-Seite, Budget Teams) öffnet die Matrix nur für ein Team */
  const teams = ui.bmTeam ? [idx.t[ui.bmTeam]] : alle, th0 = ui.bmThema || '', ro = (src?.kind === 'sb' && !['admin', 'sportchef'].includes(rolle())) || gesp;
  const groups = bGruppen(s), th = th0 === 'Eckdaten' || groups.includes(th0) ? th0 : '';   // Thema aus einer Saison mit anderer Gliederung
  const aufw = teams.reduce((a, t) => a + teamAufwand(s, t.id), 0), ertr = teams.reduce((a, t) => a + teamErtrag(s, t.id), 0);
  const nManu = teams.reduce((a, t) => a + Object.keys(s.teamEckdaten[t.id] || {}).filter(k => k.startsWith('m:') && num(s.teamEckdaten[t.id][k])).length, 0);
  const sum0 = a => teams.reduce((x, t) => x + D.budgetPositionen.filter(p => p.art === a).reduce((y, p) => y + num((tb0[t.id] || {})[p.id]), 0), 0);
  const dAufw = aufw - sum0('aufwand'), dErtr = ertr - sum0('ertrag');
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + chf0(Math.abs(v));
  const P = s.teamEckdaten[BM_P] || {}, P0 = ek0[BM_P] || {};
  const parChanged = bmParams(s).filter(([k]) => num(P[k]) !== num(P0[k]));
  const parInp = k => `<input class="bmi bmf ${num(P[k]) !== num(P0[k]) ? 'chg' : ''}" type="number" step="any" data-bmp="${k}" value="${esc(P[k] ?? '')}" ${ro ? 'disabled' : ''} title="${esc(bmParDef(k)[1])}">`;
  const cellE = (t, k) => { const e = s.teamEckdaten[t.id] || {}, v = e[k]; const f = bmIstFormel(k), m = f && bmManuell(s, t.id, k);
    return `<td class="n"><input class="bmi ${f ? (m ? 'man' : 'calc') : ''}" type="number" step="any" data-bm="${t.id}" data-k="${k}" data-src="ek" value="${esc(v ?? '')}" ${ro || (f && !m) ? 'readonly' : ''} ${f && !m && !ro ? 'ondblclick="this.readOnly=false;this.classList.add(\'man\');this.select()" title="' + esc(BM_F[k][3]) + ' · Doppelklick zum Übersteuern"' : ''}>${m && !ro ? `<button class="bmreset" data-act="bmReset" data-id="${t.id}|${k}" title="zurück auf Formel">↺</button>` : ''}</td>`; };
  const cellP = (t, p) => { const v = (s.teamBudget[t.id] || {})[p.id]; const f = bmIstFormel(p.id), m = f && bmManuell(s, t.id, p.id);
    return `<td class="n" title="${esc(t.name + ': ' + bmErkl(s, t.id, p.id))}"><input class="bmi ${f ? (m ? 'man' : 'calc') : ''}" type="number" step="any" data-bm="${t.id}" data-k="${p.id}" data-src="pos" value="${esc(isSet(v) && num(v) ? Math.round(num(v)) : '')}" placeholder="${f ? '0' : ''}" ${ro || (f && !m) ? 'readonly' : ''} ${f && !m && !ro ? 'ondblclick="this.readOnly=false;this.classList.add(\'man\');this.select()" title="' + esc(bmErkl(s, t.id, p.id)) + ' · Doppelklick zum Übersteuern"' : ''}>${m && !ro ? `<button class="bmreset" data-act="bmReset" data-id="${t.id}|${p.id}" title="zurück auf Formel">↺</button>` : ''}</td>`; };
  const dCell = (v, gut) => `<td class="n ${v ? ((v > 0) !== !!gut ? 'neg' : 'pos') : 'muted'}">${v ? sg(v) : '·'}</td>`;
  const typ = (k, src) => bmIstFormel(k) ? '<span class="muted" title="berechnet">ƒ</span>' : '<span title="Eingabe">✎</span>';
  const head = `<tr><th class="ns">Position</th><th class="ns n">Faktor</th><th class="ns n">Total</th><th class="ns n">Δ</th>${teams.map(t => `<th class="ns n" title="${esc(t.name)}"><a data-act="tsOpen" data-id="${t.id}" style="cursor:pointer">${esc(t.id)}</a></th>`).join('')}<th class="ns"></th></tr>`;
  const grpRow = l => `<tr class="grp"><td colspan="${teams.length + 5}">${esc(l)}</td></tr>`;
  const ekSum = k => teams.reduce((a, t) => a + num((s.teamEckdaten[t.id] || {})[k]), 0), ekSum0 = k => teams.reduce((a, t) => a + num((ek0[t.id] || {})[k]), 0);
  let rows = '';
  if (!th || th === 'Eckdaten') {
    rows += grpRow('Team-Eckdaten');
    BM_EING.forEach(([k, l]) => { rows += `<tr><td>${esc(l)}</td><td class="n">${k === 'turniereMannschaft' && !tkNeu(s) ? parInp('turnier') : ''}</td><td class="n">${['beitrag', 'trainingsProWoche', 'wochen', 'turniereMannschaft'].includes(k) ? '' : chf0(ekSum(k))}</td>${dCell(['beitrag', 'trainingsProWoche', 'wochen', 'turniereMannschaft'].includes(k) ? 0 : ekSum(k) - ekSum0(k))}${teams.map(t => cellE(t, k)).join('')}<td>✎</td></tr>`; });
    rows += `<tr><td>Spielform</td><td></td><td></td><td></td>${teams.map(t => { const v = num((s.teamEckdaten[t.id] || {}).spielform); return `<td class="n"><select class="bmsel" data-bmsel="${t.id}" ${ro ? 'disabled' : ''}><option value="">–</option>${BM_SPIELFORM.map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>`; }).join('')}<td>✎</td></tr>`;
    bmFlags(s, teams).forEach(([k, l]) => { rows += `<tr><td>${esc(l)}</td><td></td><td class="n muted">${teams.filter(t => num((s.teamEckdaten[t.id] || {})[k])).length} Teams</td><td></td>${teams.map(t => `<td class="n"><input type="checkbox" data-bmflag="${t.id}" data-k="${k}" ${num((s.teamEckdaten[t.id] || {})[k]) ? 'checked' : ''} ${ro ? 'disabled' : ''}></td>`).join('')}<td>✎</td></tr>`; });
    [['einheiten', 'Einheiten pro Jahr'], ['staff', 'Staff']].forEach(([k, l]) => { rows += `<tr><td>${l}</td><td class="n">${k === 'staff' ? parInp('spielerProStaff') : ''}</td><td class="n">${chf0(ekSum(k))}</td>${dCell(ekSum(k) - ekSum0(k))}${teams.map(t => cellE(t, k)).join('')}<td>${typ(k)}</td></tr>`; });
  }
  groups.filter(g => !th || th === g).forEach(g => {
    const ps = bPos(s).filter(p => p.gruppe === g);
    const sumT = (t, o) => ps.reduce((a, p) => a + num(((o || s.teamBudget)[t.id] || {})[p.id]), 0);
    const tot = teams.reduce((a, t) => a + sumT(t), 0), tot0 = teams.reduce((a, t) => a + sumT(t, tb0), 0);
    rows += `<tr class="grp"><td>${bRegel(s, g) ? `<b>${esc(g)}</b>` : esc(g)}${bRegel(s, g) ? `<br><span class="hint" style="font-weight:400">${esc(bRegel(s, g))}</span>` : ''}</td><td></td><td class="n">${chf0(tot)}</td>${dCell(tot - tot0, ps[0]?.art === 'ertrag')}${teams.map(t => `<td class="n">${chf0(sumT(t))}</td>`).join('')}<td></td></tr>`;
    ps.filter(p => !(tkNeu(s) && TK_POS_WEG[p.id])).forEach(p => { const pt = teams.reduce((a, t) => a + num((s.teamBudget[t.id] || {})[p.id]), 0), pt0 = teams.reduce((a, t) => a + num((tb0[t.id] || {})[p.id]), 0); const fk = BM_F[p.id]?.[2];
      rows += `<tr><td style="padding-left:18px" title="${esc(bmFormel(p.id) || 'freier Betrag pro Team')}">${esc(p.name)}</td><td class="n">${p.id === 'sr' ? parInp('srKlein') + ' ' + parInp('srGross') : p.id === 'ueberzieher' ? parInp('ueberzieher') + ' ' + parInp('ueberzieherMax') : p.id === 'tenue' ? ['waesche5', 'waesche7', 'waesche9', 'waesche11'].map(parInp).join(' ') : p.id === 'teamkasse' && tkNeu(s) ? ['tkKopf', 'tkTeam', 'tkTeamErw', 'tkFix'].map(parInp).join(' ') : fk ? parInp(fk) : ''}</td><td class="n">${chf0(pt)}</td>${dCell(pt - pt0, p.art === 'ertrag')}${teams.map(t => cellP(t, p)).join('')}<td>${typ(p.id)}</td></tr>`; });
  });
  const foot = `<tr><td>Aufwand total</td><td></td><td class="n">${chf0(aufw)}</td>${dCell(dAufw)}${teams.map(t => `<td class="n">${chf0(teamAufwand(s, t.id))}</td>`).join('')}<td></td></tr>
    <tr><td>Ertrag total</td><td></td><td class="n">${chf0(ertr)}</td>${dCell(dErtr, true)}${teams.map(t => `<td class="n">${chf0(teamErtrag(s, t.id))}</td>`).join('')}<td></td></tr>
    <tr><td>DB (Ertrag − Aufwand)</td><td></td><td class="n ${ertr - aufw < 0 ? 'neg' : ''}">${chf0(ertr - aufw)}</td>${dCell(dErtr - dAufw, true)}${teams.map(t => { const d = teamErtrag(s, t.id) - teamAufwand(s, t.id); return `<td class="n ${d < 0 ? 'neg' : ''}">${chf0(d)}</td>`; }).join('')}<td></td></tr>`;
  const themen = ['', 'Eckdaten'].concat(groups);
  const chg = dAufw || dErtr || parChanged.length;
  const tSel = `<select data-bmteam aria-label="Team"><option value="">Alle Teams</option>${(alle.some(t => t.id === ui.bmTeam) || !ui.bmTeam ? alle : alle.concat([idx.t[ui.bmTeam]])).map(t => `<option value="${t.id}" ${ui.bmTeam === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`;
  return pageTop('Budget-Matrix', true, false, tSel) + (ui.bmTeam && ui.bmZurueck ? `<p style="margin:-4px 0 10px"><a data-act="bmZurueck" style="cursor:pointer">‹ zurück zur ${ui.bmZurueck.view === 'teamseite' ? 'Team-Seite' : 'vorherigen Seite'} ${esc(idx.t[ui.bmTeam]?.name || '')}</a> <span class="hint">· Änderungen werden laufend gespeichert</span></p>` : '') + budgetFreigabeLeiste(s) +
    `<div class="kpis">
      <div class="kpi"><div class="l">Aufwand total</div><div class="v">${chf0(aufw)}</div><div class="s ${dAufw > 0 ? 'neg' : dAufw < 0 ? 'pos' : ''}">${dAufw ? sg(dAufw) + ' in dieser Sitzung' : 'unverändert'}</div></div>
      <div class="kpi"><div class="l">Ertrag total</div><div class="v">${chf0(ertr)}</div><div class="s">${dErtr ? sg(dErtr) + ' in dieser Sitzung' : 'unverändert'}</div></div>
      <div class="kpi"><div class="l">DB Sport</div><div class="v ${ertr - aufw < 0 ? 'neg' : 'pos'}">${chf0(ertr - aufw)}</div><div class="s">${teams.length} Teams</div></div>
      <div class="kpi"><div class="l">Manuell übersteuert</div><div class="v">${nManu}</div><div class="s">Felder (orange)</div></div>
      ${chg ? `<div class="kpi" style="border-color:var(--accent);grid-column:span 2"><div class="l"><b>Änderungen in dieser Sitzung</b> <span class="hint">(werden laufend gespeichert)</span></div><div class="s" style="font-size:13px;line-height:1.5">${parChanged.map(([k, l]) => `${esc(l)}: ${num(P0[k])} → ${num(P[k])}`).join('<br>') || 'Team-Werte geändert'}<br>Aufwand ${sg(dAufw)} · Ertrag ${sg(dErtr)}</div>${ro ? '' : '<button class="btn sm" data-act="bmUndo" style="margin-top:6px">Alles zurücksetzen auf Stand beim Öffnen</button>'}</div>` : ''}
    </div>
    <div class="toolbar" style="flex-wrap:wrap;gap:12px"><div class="tsseg" role="group" aria-label="Thema">${themen.map(x => `<button class="${th === x ? 'on' : ''}" data-act="bmThema" data-id="${esc(x)}">${esc(x || 'Alle Themen')}</button>`).join('')}</div><span class="sp"></span>
      <span class="hint bmleg"><i class="bmi"></i> Eingabe <i class="bmi calc"></i> berechnet (Doppelklick übersteuert) <i class="bmi man"></i> übersteuert ↺ <i class="bmi bmf chg"></i> geänderter Faktor</span>
      <button class="btn sm" data-act="bmParam">${ui.bmParam ? 'Parameter ausblenden' : 'Alle Saison-Parameter'}</button></div>
    ${ui.bmParam ? `<div class="card"><h2>Saison-Parameter ${esc(s.name)} <small>gelten für alle Teams</small></h2><div class="bmpar${gesp ? ' bmzu' : ''}">${bmParams(s).map(([k, l]) => `<label>${esc(l)}${parInp(k)}</label>`).join('')}</div></div>` : ''}
    <div class="tw bmtw${gesp ? ' bmzu' : ''}"><table class="fix1 bm"><thead>${head}</thead><tbody>${rows}</tbody><tfoot>${foot}</tfoot></table></div>`;
};

/* ---------- Budget-Freigabe, Anpassungen mit Begründung, Budget-Protokoll (Supabase: budget_protokoll.sql) ----------
   Die DB protokolliert jede Änderung an Teambudget, Eckdaten/Parametern und Zuordnungen pro Feld (Trigger).
   Ist das Budget einer Saison freigegeben, ist es gesperrt. Ändern geht nur über «Anpassung starten» mit Begründung;
   alle Änderungen bis «Anpassung abschliessen» hängen an dieser Begründung und stehen im Protokoll unter «Nach Freigabe». */
const bfOk = () => src?.kind === 'sb' && !!src.bf;
const bFreigabe = (sid = S().id) => bfOk() ? src.bf[sid] || null : null;
const ichMail = () => String(src?.echt || src?.user || '').toLowerCase();
const anpOffen = (sid = S().id) => (src?.anp || []).find(a => a.saisonId === sid && String(a.von).toLowerCase() === ichMail() && Date.now() - new Date(a.am) < 12 * 36e5) || null;
const budgetGesperrt = (sid = S().id) => !!bFreigabe(sid) && !anpOffen(sid);
const bfLeitung = () => src?.kind === 'sb' && ['admin', 'sportchef'].includes(rolle()) && !src.vorschau;
const bWer = (mail, pid) => pid && idx.p[pid] ? pname(idx.p[pid]) : String(mail || '').split('@')[0] || '–';
const bZeit = z => z ? new Date(z).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}) : '';
async function speicherFertig(){ for (let i = 0; i < 100 && saving; i++) await new Promise(r => setTimeout(r, 100)); if (dirty) { clearTimeout(saveTimer); await saveAll(); } }
/* Vor jeder Budget-Änderung: ist die Saison freigegeben, zuerst die Begründung verlangen, dann weiter */
function budgetFrei(fn, sid = S().id){
  if (!budgetGesperrt(sid)) return fn();
  if (!bfLeitung()) return toast('Das Budget ist freigegeben. Ändern können nur Sportchef und Admin, mit Begründung.');
  anpassungStarten(sid, fn);
}
function anpassungStarten(sid = S().id, weiter){
  const f = bFreigabe(sid), sn = D.saisons.find(x => x.id === sid)?.name || sid;
  dialog('Budget anpassen', `<p style="margin-top:0">Das Budget ${esc(sn)} ist seit ${esc(bZeit(f?.am))} freigegeben. Jede Änderung braucht eine Begründung und steht im Budget-Protokoll separat unter «Nach Freigabe».</p>
    <div class="form"><label class="full">Warum wird das Budget angepasst?<textarea name="grund" rows="3" required minlength="3" placeholder="z. B. zusätzliches Team gemeldet, Entscheid Vorstand vom …"></textarea></label></div>
    <p class="hint">Die Begründung gilt für alle Änderungen, bis du «Anpassung abschliessen» klickst, spätestens 12 Stunden.</p>`,
    '<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Anpassung starten</button>', async (rv, v) => {
      const grund = String(v.grund || '').trim(); if (grund.length < 3) return toast('Bitte eine Begründung eingeben');
      try {
        const [a] = await sb('budget_anpassung', {method: 'POST', headers: {Prefer: 'return=representation'}, body: JSON.stringify({saisonId: sid, grund})});
        (src.anp ||= []).unshift(a); ui.blog = null; render(); toast('Anpassung gestartet, du kannst jetzt ändern');
        if (weiter) setTimeout(weiter, 0);
      } catch(e) { toast('Anpassung konnte nicht gestartet werden: ' + e.message); }
    });
  setTimeout(() => $('#dlg [name=grund]')?.focus(), 50);
}
async function anpassungAbschliessen(sid = S().id){
  const a = anpOffen(sid); if (!a) return;
  await speicherFertig();   // letzte Änderungen noch unter dieser Begründung speichern
  try {
    await sb(`budget_anpassung?id=eq.${a.id}`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify({offen: false, abgeschlossenAm: new Date().toISOString()})});
    src.anp = src.anp.filter(x => x.id !== a.id); ui.blog = null; render(); toast('Anpassung abgeschlossen, das Budget ist wieder gesperrt');
  } catch(e) { toast('Konnte nicht abschliessen: ' + e.message); }
}
async function budgetFreigeben(sid = S().id){
  const sn = D.saisons.find(x => x.id === sid)?.name || sid;
  if (!await frage(`Budget ${sn} freigeben? Danach braucht jede Änderung an Budget-Matrix und Budget Personen eine Begründung und steht im Budget-Protokoll separat.`, 'Freigeben')) return;
  await speicherFertig();
  try { const [f] = await sb('budget_freigabe', {method: 'POST', headers: {Prefer: 'return=representation'}, body: JSON.stringify({saisonId: sid})}); src.bf[sid] = f; ui.blog = null; render(); toast(`Budget ${sn} freigegeben`); }
  catch(e) { toast('Freigabe fehlgeschlagen: ' + e.message); }
}
async function budgetFreigabeAufheben(sid = S().id){
  const sn = D.saisons.find(x => x.id === sid)?.name || sid;
  if (!await frage(`Freigabe für Budget ${sn} aufheben? Änderungen brauchen dann keine Begründung mehr. Das Aufheben steht im Protokoll.`, 'Aufheben', true)) return;
  try { const r = await sb(`budget_freigabe?saisonId=eq.${encodeURIComponent(sid)}`, {method: 'DELETE', headers: {Prefer: 'return=representation'}}); if (!r?.length) throw new Error('Keine Berechtigung'); delete src.bf[sid]; ui.blog = null; render(); toast('Freigabe aufgehoben'); }
  catch(e) { toast('Aufheben fehlgeschlagen: ' + e.message); }
}
/* Leiste oben in Budget-Matrix, Budget Personen und Protokoll */
function budgetFreigabeLeiste(s, mitLink = true){
  if (!bfOk() || !spLeitung()) return '';
  const f = bFreigabe(s.id), a = anpOffen(s.id), L = bfLeitung(), prot = mitLink ? '<button class="btn sm" data-act="nav" data-v="budgetlog">Protokoll</button>' : '';
  if (!f) return `<div class="bfl"><span class="tag">in Planung</span><span>Budget ${esc(s.name)} ist noch nicht freigegeben. Jede Änderung wird protokolliert.</span><span class="sp"></span>${prot}${L ? '<button class="btn sm pri" data-act="bFreigeben">Budget freigeben</button>' : ''}</div>`;
  if (a) return `<div class="bfl an"><span class="tag ein">Anpassung läuft</span><span><b>«${esc(a.grund)}»</b> · seit ${esc(bZeit(a.am))}. Alle Änderungen werden mit dieser Begründung protokolliert.</span><span class="sp"></span>${prot}<button class="btn sm pri" data-act="anpEnde">Anpassung abschliessen</button></div>`;
  return `<div class="bfl zu"><span class="tag pau">freigegeben</span><span>am ${esc(bZeit(f.am))} von ${esc(bWer(f.von, f.personId))}. Ändern nur mit Begründung.</span><span class="sp"></span>${prot}${L ? '<button class="btn sm pri" data-act="anpStart">Anpassung starten</button>' : ''}${L && istAdmin() ? '<button class="btn sm ghost" data-act="bAufheben">Freigabe aufheben</button>' : ''}</div>`;
}
document.addEventListener('click', e => {   // Klick auf ein gesperrtes Feld in der Matrix fragt direkt nach der Begründung
  if (ui.view !== 'budgetmatrix' || !e.target.closest?.('.bmtw input, .bmtw select, .bmpar input') || !budgetGesperrt() || !bfLeitung()) return;
  e.preventDefault(); anpassungStarten(S().id, bmRender);
});

/* Budget-Protokoll: alle Änderungen einer Saison, «Nach Freigabe» gruppiert nach Anpassung */
const BL_ZU = {personId: 'Person', teamId: 'Team', funktionId: 'Funktion', rolle: 'Rolle', trainings: 'Trainings', spiele: 'Spiele', einheitenBudget: 'Einheiten (Budget)', grund: 'Grundbeitrag', js: 'J+S', treue: 'Vereinstreue', faktor: 'Faktor', pauschaleH1: 'Pauschale H1', pauschaleH2: 'Pauschale H2', ansatzEinsatz: 'Ansatz pro Einsatz', budgetEinsaetze: 'Einsätze (Budget)', budgetManuell: 'Budget manuell'};
async function blLaden(sid){
  ui.blog = {sid, laedt: true};
  try {
    await speicherFertig();
    const q = encodeURIComponent(sid);
    const [rows, anp] = await Promise.all([sb(`budget_log?select=*&saisonId=eq.${q}&order=id.desc&limit=5000`), sb(`budget_anpassung?select=*&saisonId=eq.${q}&order=id.desc`)]);
    ui.blog = {sid, rows: rows.filter(r => !(r.tabelle === 'team_eckdaten' && String(r.schluessel || '').startsWith('nds:'))), anp};
  } catch(e) { ui.blog = {sid, fehler: e.message}; }
  if (ui.view === 'budgetlog') render();
}
function blZeile(r, zp){
  const zahl = v => v === null || v === undefined || v === '' ? '–' : isFinite(+v) ? (+v).toLocaleString('de-CH', {maximumFractionDigits: 2}) : String(v);
  let team = r.teamId ? tname(r.teamId) : '', was = r.feld, alt = zahl(r.alt), neu = zahl(r.neu), d = null, gut = false;
  const nd = () => { if ((r.alt === null || isFinite(+r.alt)) && (r.neu === null || isFinite(+r.neu))) d = num(r.neu) - num(r.alt); };
  if (r.tabelle === 'freigabe') { was = r.feld === 'freigegeben' ? 'Budget freigegeben' : 'Freigabe aufgehoben'; alt = ''; neu = ''; team = 'alle'; }
  else if (r.tabelle === 'teambudget') { const p = bPos({id: r.saisonId}).find(x => x.id === r.schluessel); was = p ? `${p.name} <span class="muted">${esc(p.gruppe)}</span>` : esc(r.schluessel); gut = p?.art === 'ertrag'; nd(); return {team, was, alt, neu, d, gut, html: true}; }
  else if (r.tabelle === 'team_eckdaten') {
    if (r.teamId === BM_P) { team = 'alle Teams'; was = 'Parameter: ' + (bmParDef(r.schluessel)?.[1] || r.schluessel); nd(); }
    else {
      const fl = BM_FLAGS.find(x => x[0] === r.schluessel);
      was = 'Eckdaten: ' + (fl?.[1] || BM_EING.find(x => x[0] === r.schluessel)?.[1] || {einheiten: 'Einheiten pro Jahr', staff: 'Staff', spielform: 'Spielform'}[r.schluessel] || r.schluessel);
      if (fl) { alt = num(r.alt) ? 'ja' : 'nein'; neu = num(r.neu) ? 'ja' : 'nein'; }
      else if (r.schluessel === 'spielform') { const sf = v => BM_SPIELFORM.find(x => x[0] === num(v))?.[1] || '–'; alt = sf(r.alt); neu = sf(r.neu); }
      else nd();
    }
  } else if (r.tabelle === 'zuordnungen') {
    const z = S().zuordnungen.find(x => x.id === r.schluessel), pid = z?.personId || zp[r.schluessel];
    was = `${pid && idx.p[pid] ? pname(idx.p[pid]) : 'offene Zuordnung'} · ${BL_ZU[r.feld] || r.feld}`;
    const f = {personId: v => v && idx.p[v] ? pname(idx.p[v]) : '–', teamId: v => v ? tname(v) : '–', funktionId: v => v ? fname(v) : '–', rolle: v => v || '–'}[r.feld];
    if (f) { alt = f(r.alt); neu = f(r.neu); } else nd();
  }
  return {team, was: esc(was), alt, neu, d, gut, html: true};
}
function blTabelle(rows, zp, mitGrund, anpM){
  if (!rows.length) return '<p class="hint" style="margin:6px 0 0">Keine Änderungen.</p>';
  const dz = x => x.d ? `<span class="${(x.d > 0) !== x.gut ? 'neg' : 'pos'}">${x.d > 0 ? '+' : '−'}${Math.abs(x.d).toLocaleString('de-CH', {maximumFractionDigits: 2})}</span>` : '';
  return `<div class="tw"><table class="bltab"><thead><tr><th>Zeit</th><th>Wer</th><th>Team</th><th>Was</th><th class="n">Alt</th><th class="n">Neu</th><th class="n">Δ</th>${mitGrund ? '<th>Begründung</th>' : ''}</tr></thead><tbody>${rows.map(r => { const x = blZeile(r, zp), a = anpM?.[r.anpassungId];
    return `<tr><td class="nw">${esc(bZeit(r.zeit))}</td><td>${esc(bWer(r.von, r.personId))}</td><td>${esc(x.team)}</td><td>${x.was}</td><td class="n muted">${esc(x.alt)}</td><td class="n">${esc(x.neu)}</td><td class="n">${dz(x)}</td>${mitGrund ? `<td>${r.nachFreigabe ? `<span class="tag vio">nach Freigabe</span> ` : ''}${a ? esc(a.grund) : r.nachFreigabe && r.tabelle !== 'freigabe' ? '<span class="neg">ohne Begründung</span>' : ''}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>`;
}
V.budgetlog = () => {
  const s = S(), top = pageTop('Budget-Protokoll');
  if (src?.kind !== 'sb') return top + '<div class="card"><p>Das Protokoll gibt es nur mit der Datenbank (Supabase).</p></div>';
  if (!bfOk()) return top + '<div class="card"><p>Das Budget-Protokoll ist noch nicht eingerichtet. Der Admin muss einmal <code>supabase/budget_protokoll.sql</code> im Supabase SQL Editor ausführen.</p></div>';
  if (!ui.blog || ui.blog.sid !== s.id) { blLaden(s.id); return top + budgetFreigabeLeiste(s, false) + '<div class="card"><p class="muted">Lade Protokoll …</p></div>'; }
  if (ui.blog.laedt) return top + budgetFreigabeLeiste(s, false) + '<div class="card"><p class="muted">Lade Protokoll …</p></div>';
  if (ui.blog.fehler) return top + `<div class="card"><p class="neg">Protokoll konnte nicht geladen werden: ${esc(ui.blog.fehler)}</p><button class="btn" data-act="blNeu">Nochmals versuchen</button></div>`;
  const alle = ui.blog.rows, anp = ui.blog.anp, anpM = Object.fromEntries(anp.map(a => [a.id, a]));
  const zp = {}; alle.forEach(r => { if (r.tabelle === 'zuordnungen' && r.feld === 'personId' && !zp[r.schluessel]) zp[r.schluessel] = r.neu || r.alt; });
  const ft = ui.q.blTeam || '', q = String(ui.q.blQ || '').trim().toLowerCase();
  const filt = r => (!ft || r.teamId === ft) && (!r.teamId || r.teamId === BM_P || scOk(r.teamId)) && (!q || [bWer(r.von, r.personId), blZeile(r, zp).was, anpM[r.anpassungId]?.grund || ''].join(' ').toLowerCase().includes(q));
  const rows = alle.filter(filt), nach = rows.filter(r => r.nachFreigabe && r.tabelle !== 'freigabe');
  const f = bFreigabe(s.id), tab = ui.blTab || (f || nach.length ? 'nach' : 'alle');
  const teams = [...new Set(alle.map(r => r.teamId).filter(t => t && t !== BM_P && idx.t[t]))].sort((a, b) => num(idx.t[a].pos) - num(idx.t[b].pos));
  const werkz = `<div class="toolbar"><input type="search" data-q="blQ" value="${esc(ui.q.blQ || '')}" placeholder="Suchen: Person, Position, Begründung"><select data-qs="blTeam"><option value="">Alle Teams</option>${teams.map(t => `<option value="${t}" ${ft === t ? 'selected' : ''}>${esc(tname(t))}</option>`).join('')}</select><span class="sp"></span><button class="btn sm" data-act="blNeu">↻ Neu laden</button></div>`;
  const tabs = `<div class="tabs"><a data-act="blTab" data-v="nach" class="${tab === 'nach' ? 'on' : ''}">Nach Freigabe (${nach.length})</a><a data-act="blTab" data-v="alle" class="${tab === 'alle' ? 'on' : ''}">Alle Änderungen (${rows.length})</a></div>`;
  let body;
  if (tab === 'nach') {
    const sum = (l, art) => l.filter(r => r.tabelle === 'teambudget' && D.budgetPositionen.find(p => p.id === r.schluessel)?.art === art).reduce((a, r) => a + num(r.neu) - num(r.alt), 0);
    const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + chf0(Math.abs(v));
    const tIds = Object.keys(s.teamBudget).filter(t => !ft || t === ft), aufw = tIds.reduce((a, t) => a + teamAufwand(s, t), 0), ertr = tIds.reduce((a, t) => a + teamErtrag(s, t), 0);
    const dA = sum(nach, 'aufwand'), dE = sum(nach, 'ertrag');
    const kpi = f || nach.length ? `<div class="kpis"><div class="kpi"><div class="l">Aufwand bei Freigabe</div><div class="v">${chf0(aufw - dA)}</div><div class="s">heute ${chf0(aufw)}</div></div><div class="kpi"><div class="l">Aufwand seit Freigabe</div><div class="v ${dA > 0 ? 'neg' : dA < 0 ? 'pos' : ''}">${sg(dA)}</div><div class="s">Teambudget-Positionen</div></div><div class="kpi"><div class="l">Ertrag seit Freigabe</div><div class="v ${dE < 0 ? 'neg' : dE > 0 ? 'pos' : ''}">${sg(dE)}</div><div class="s">heute ${chf0(ertr)}</div></div><div class="kpi"><div class="l">Anpassungen</div><div class="v">${anp.length}</div><div class="s">${nach.length} Änderungen</div></div></div>` : '';
    const ohne = nach.filter(r => !r.anpassungId);
    const karten = anp.map(a => { const l = nach.filter(r => r.anpassungId === a.id); if (!l.length && (ft || q)) return '';
      const dAa = sum(l, 'aufwand'), dEa = sum(l, 'ertrag');
      return `<div class="card blk"><div class="blkh"><div><b>«${esc(a.grund)}»</b><div class="muted">${esc(bWer(a.von, a.personId))} · ${esc(bZeit(a.am))}${a.offen && Date.now() - new Date(a.am) < 12 * 36e5 ? ' · <span class="tag ein">läuft</span>' : a.abgeschlossenAm ? ' bis ' + esc(bZeit(a.abgeschlossenAm)) : ''}</div></div><div class="muted" style="text-align:right">${l.length} Änderung${l.length === 1 ? '' : 'en'}${dAa ? ` · Aufwand <b class="${dAa > 0 ? 'neg' : 'pos'}">${sg(dAa)}</b>` : ''}${dEa ? ` · Ertrag <b class="${dEa < 0 ? 'neg' : 'pos'}">${sg(dEa)}</b>` : ''}</div></div>${blTabelle(l, zp, false)}</div>`; }).join('');
    body = !f && !nach.length ? `<div class="card"><p>Das Budget ${esc(s.name)} ist noch nicht freigegeben. Nach der Freigabe stehen hier alle Anpassungen mit ihrer Begründung.</p></div>`
      : kpi + karten + (ohne.length ? `<div class="card blk"><div class="blkh"><div><b class="neg">Ohne Begründung</b><div class="muted">Änderungen nach der Freigabe ohne laufende Anpassung, z. B. automatisch durch den NDS-Import (Aushilfe)</div></div></div>${blTabelle(ohne, zp, false)}</div>` : '')
      + (!anp.length && !ohne.length ? '<div class="card"><p class="muted">Seit der Freigabe wurde nichts geändert.</p></div>' : '');
  } else {
    const max = 1000;
    body = `<div class="card">${blTabelle(rows.slice(0, max), zp, true, anpM)}${rows.length > max ? `<p class="hint">Die neusten ${max} von ${rows.length} Änderungen. Mit Suche oder Team eingrenzen.</p>` : ''}</div>`;
  }
  return top + budgetFreigabeLeiste(s, false) + tabs + werkz + body;
};
