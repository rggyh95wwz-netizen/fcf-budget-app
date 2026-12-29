"use strict";
/* ---------- Spielerbewertung (G bis D): Trainer bewerten ihr Team pro Halbjahr, nur die Sportleitung sieht alle ----------
   Tabellen spieler (nur Club-Corner-ID, Vorname, Nachname, Geburtsmonat) und bewertungen, Rechte in supabase/schema.sql.
   Kriterien und Gewichte vom Verein: erste Zahl für G bis E, zweite für D bis A (0 = wird dort nicht bewertet).
   Eltern sehen Kriterien und Gewichte in fussball/index.html (KRIT), Änderungen dort nachführen. */
const BW_K = [['mot', 'Motivation & Einsatz', 3, 5], ['verh', 'Verhalten & Verlässlichkeit', 3, 5], ['team', 'Teamfähigkeit (macht Mitspieler besser)', 2, 5],
  ['athl', 'Athletische Fähigkeiten', 2, 5], ['fussb', 'Fussballerische Leistung', 2, 5], ['eltern', 'Verhalten & Verlässlichkeit Eltern', 3, 0], ['werte', 'Unterstützung Vereinswerte & Zusammenarbeit', 3, 0]];
const BW_KURZ = {mot: 'Mot', verh: 'Verh', team: 'Team', athl: 'Athl', fussb: 'Fussb', eltern: 'Eltern', werte: 'Werte'};
const BW_ART = {GE: 'Gewichte G–E', DA: 'Gewichte D–A'};
const BW_STD = {G: 'GE', F: 'GE', E: 'GE', FF11: 'GE', D7: 'DA', D9b: 'DA', 'D-Prom': 'DA', FF14: 'DA'};
const bwCfg = () => D.einstellungen.bewertung || {};
/* FFA = Kinder aus FCF Play, die ins Team möchten (id fk…, geb = nur Jahrgang). Alle Jahrgänge in einem Team, darum richten sich die Gewichte nach dem Kind: ältere Jahrgänge wie bei den Junioren D. */
const bwArt = tid => tid === 'FFA' ? 'GE' : (bwCfg().teams || BW_STD)[tid] || '';
const bwArtVon = p => p?.teamId === 'FFA' ? (+String(p.geb).slice(0, 4) <= parseInt(S().id) - 11 ? 'DA' : 'GE') : '', bwCc = p => /^\d/.test(p.id) ? ` · CC-ID ${esc(p.id)}` : '';
const bwKrit = art => BW_K.filter(k => (art === 'DA' ? k[3] : k[2]) > 0).map(([key, label, ge, da]) => ({key, label, w: art === 'DA' ? da : ge}));
function bwNote(werte, art){ let s = 0, w = 0; for (const k of bwKrit(art)) { const v = +werte?.[k.key]; if (!(v >= 1)) return null; s += v * k.w; w += k.w; } return w ? Math.round(s / w * 10) / 10 : null; }
const bwDarf = () => src?.kind === 'sb' && (['admin', 'sportchef'].includes(rolle()) || (rolle() === 'trainer' && src.bwOk !== false && bwMeineTeams().length > 0));
const bwTeams = () => D.teams.filter(t => t.aktiv !== false && bwArt(t.id));
const bwMeineTeams = () => spLeitung() ? bwTeams().filter(ansImBereich) : spMeineTeams(S()).filter(t => bwArt(t.id));
const bwPer = () => ui.bwPer || `${S().id}|${ui.hj || 'H1'}`;
const bwPerLabel = (p, kurz) => { const [sid, hj] = p.split('|'), n = D.saisons.find(s => s.id === sid)?.name || sid; const k = String(n).match(/(\d{2})\/(\d{2})\s*$/); return kurz ? `${hj === 'H1' ? 'VR' : 'RR'} ${k ? k[1] + '/' + k[2] : n}` : `${hj === 'H1' ? 'Vorrunde' : 'Rückrunde'} ${String(n).replace(/^Saison\s+/i, '')}`; };
const bwPerKey = b => `${b.saisonId}|${b.halbjahr}`;
function bwAlter(geb, am = new Date()){ const m = String(geb || '').match(/^(\d{4})-(\d{2})/); if (!m) return null; return (am - new Date(+m[1], +m[2] - 1, 15)) / (365.25 * 864e5); }
const bwA = a => a == null ? '–' : a.toFixed(1);
const bwQ = geb => { const m = +String(geb || '').slice(5, 7); return m ? 'Q' + Math.ceil(m / 3) : ''; };
const BW_MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const bwName = p => `${p.vorname || ''} ${p.nachname || ''}`.trim();
/* Jede Trainerin, jeder Trainer bewertet einzeln (Zeile pro Person «von»). Die Note im Halbjahr ist der Schnitt aller Einzelbewertungen. */
const bwIch = () => String(src?.user || '').toLowerCase();
const bwMw = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const bwEinzel = (sid, per = bwPer()) => (ui.bw?.bew || []).filter(b => b.spielerId === sid && bwPerKey(b) === per && b.note != null);
const bwMeine = (sid, per = bwPer()) => (ui.bw?.bew || []).find(b => b.spielerId === sid && bwPerKey(b) === per && String(b.von).toLowerCase() === bwIch());
function bwBew(sid, per = bwPer()){
  const rs = bwEinzel(sid, per); if (!rs.length) return null;
  const werte = {}; BW_K.forEach(([k]) => { const v = rs.map(r => r.werte?.[k]).filter(x => x != null).map(Number); if (v.length) werte[k] = bwMw(v); });
  const [saisonId, halbjahr] = per.split('|');
  return {spielerId: sid, saisonId, halbjahr, teamId: rs[0].teamId, art: rs[0].art, werte, note: Math.round(bwMw(rs.map(r => +r.note)) * 10) / 10, n: rs.length, rows: rs};
}
const bwVerlauf = sid => [...new Set((ui.bw?.bew || []).filter(b => b.spielerId === sid && b.note != null).map(bwPerKey))].sort().map(per => bwBew(sid, per));
const bwVorher = (sid, per = bwPer()) => bwVerlauf(sid).filter(b => bwPerKey(b) < per).pop();
// Anzeigename einer bewertenden Person: der zuletzt gespeicherte Name, damit dieselbe Person nicht doppelt erscheint
function bwVonName(von) {
  const v = String(von || '').toLowerCase();
  const r = (ui.bw?.bew || []).filter(b => String(b.von).toLowerCase() === v && b.vonName).sort((a, b) => String(b.geaendert || '').localeCompare(String(a.geaendert || '')))[0];
  return r?.vonName || v.split('@')[0];
}
const bwWer = rows => [...new Set(rows.map(r => String(r.von).toLowerCase()))].map(bwVonName).join(', ');
const bwZahl = v => v == null ? '–' : Number.isInteger(+v) ? String(v) : (+v).toFixed(1);
const bwTeamSpieler = tid => (ui.bw?.sp || []).filter(p => p.teamId === tid && p.aktiv !== false).sort((a, b) => bwName(a).localeCompare(bwName(b), 'de'));
/* Team-Schnitt im gleichen Halbjahr (ohne die Person selbst), pro Kriterium und für die Note */
function bwTeamSchnitt(tid, per, ohne){
  const ids = [...new Set((ui.bw?.bew || []).filter(b => b.teamId === tid && bwPerKey(b) === per && b.spielerId !== ohne && b.note != null).map(b => b.spielerId))];
  const bs = ids.map(id => bwBew(id, per)).filter(Boolean), o = {n: bs.length};
  const mw = f => { const v = bs.map(f).filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((a, c) => a + c, 0) / v.length : null; };
  o.note = mw(b => +b.note); BW_K.forEach(([k]) => { o[k] = mw(b => b.werte?.[k] != null ? +b.werte[k] : null); });
  return o;
}
const bwPfeil = (n, v) => n == null || v == null ? '' : n > v ? `<span class="pos">▲ ${(n - v).toFixed(1)}</span>` : n < v ? `<span class="neg">▼ ${(v - n).toFixed(1)}</span>` : '<span class="muted">=</span>';

V.bewertung = () => {
  const top = pageTop('Spielerbewertung', false);
  if (src?.kind !== 'sb') return top + '<div class="card empty">Die Spielerbewertung gibt es nur mit der Datenbank-Anmeldung.</div>';
  if (!bwDarf()) return top + `<div class="card empty">${rolle() === 'trainer' ? 'Du bist in dieser Saison keinem Team zugeordnet, das bewertet wird (G bis D).' : 'Die Spielerbewertung sehen nur Trainer der bewerteten Teams, Sportchefs und Admins.'}</div>`;
  return top + '<div id="bwBox"><div class="card"><p class="muted">Lade …</p></div></div>';
};
async function bwLaden(neu){
  if (!$('#bwBox')) return;
  if (!ui.bw || neu) {
    try { const holen = f => spLeitung() ? sbRpc(f).catch(e => ({fehler: e.message})) : null, [sp, bew, tw, tr] = await Promise.all([sbAll('spieler'), sbAll('bewertungen'), holen('tw_liste'), holen('tr_liste')]); ui.bw = {sp, bew, tw: Array.isArray(tw) ? tw : null, twFehler: tw?.fehler || '', tr: Array.isArray(tr) ? tr : null, trFehler: tr?.fehler || ''}; if (ui.bw.tr) src.trOffen = trNeu().length; foLaden().then(() => { if (ui.view === 'bewertung') bwRender(); }); if (!ui.bwSyncOk && spLeitung()) { ui.bwSyncOk = true; bwSync(); } }
    catch(e){ $('#bwBox').innerHTML = `<div class="card"><p class="neg">Konnte nicht geladen werden: ${esc(e.message)}</p>${/spieler|bewertungen|schema cache|does not exist/i.test(e.message) ? '<p class="hint">Die Tabellen für die Spielerbewertung sind in der Datenbank noch nicht eingerichtet (supabase/schema.sql, Abschnitt Spielerbewertung).</p>' : ''}</div>`; return; }
  }
  bwRender();
}
function bwRender(){
  const box = $('#bwBox'); if (!box || !ui.bw) return;
  const lt = spLeitung(), teams = lt ? bwTeams() : bwMeineTeams(), per = bwPer();
  if (['warteliste', 'transfer', 'rangliste'].includes(ui.einTab)) { ui.bwTab = ui.einTab; ui.einTab = ''; }
  const tab = lt && ui.bwTab || 'bewerten', reiter = lt ? `<div class="tabs" style="margin-bottom:14px">${[['bewerten', 'Bewerten'], ['warteliste', `Warteliste${ui.bw.tw ? ` (${twOffen().length})` : ''}`], ['transfer', `Transfers${ui.bw.tr ? ` (${trNeu().length})` : ''}`], ['rangliste', 'Rangliste']].map(([k, l]) => `<a data-bw="tab" data-id="${k}" class="${tab === k ? 'on' : ''}">${l}</a>`).join('')}</div>` : '';
  if (!ui.bwTeam || (ui.bwTeam !== 'alle' && !teams.some(t => t.id === ui.bwTeam))) ui.bwTeam = lt ? 'alle' : teams[0]?.id;
  const jetzt = `${S().id}|${ui.hj || 'H1'}`, pers = [...new Set(D.saisons.flatMap(s => [`${s.id}|H1`, `${s.id}|H2`]).filter(p => p <= jetzt).concat([per]))].sort().reverse();
  const bar = `<div class="toolbar bwbar"><select data-bw="per" aria-label="Halbjahr">${pers.map(p => `<option value="${esc(p)}" ${p === per ? 'selected' : ''}>${esc(bwPerLabel(p))}</option>`).join('')}</select>
    ${lt ? '<select data-bw="team" aria-label="Team">' : '<select hidden>'}${lt ? `<option value="alle" ${ui.bwTeam === 'alle' ? 'selected' : ''}>Alle Teams</option>` : ''}${teams.map(t => `<option value="${esc(t.id)}" ${ui.bwTeam === t.id ? 'selected' : ''}>${esc(bwTn(t.id))}</option>`).join('')}</select>
    <span class="sp" style="flex:1"></span>${istAdmin() ? '<button class="btn" data-bw="setup">⚙ Teams</button>' : ''}</div>`;
  if (tab !== 'bewerten') { box.innerHTML = reiter + (tab === 'warteliste' ? twListeHTML() : tab === 'transfer' ? trListeHTML() : twRangHTML(per, pers)); return; }
  box.innerHTML = reiter + bar + (lt ? bwUebersicht(per) : bwTeamListe(ui.bwTeam, per));
}
const bwLeer = t => `<div class="card empty">${t.id === 'FFA' ? 'Im Moment ist kein Kind auf der Team-Warteliste. Eltern melden es mit dem Anmeldeformular oder auf der Kursseite von FCF Play.' : `Für ${esc(t.name)} sind noch keine Spielerinnen und Spieler erfasst. ${spLeitung() ? 'Sie kommen mit dem nächsten Club-Corner-Import, wenn das Team unter Importe › Team-Zuordnung eingetragen ist.' : 'Die Sportleitung übernimmt sie aus Club Corner.'}`}</div>`;
/* Liste für Trainer. Die Leitung hat für ein Team und für alle Teams die gleiche Seite (bwUebersicht) */
function bwTeamListe(tid, per){
  const t = idx.t[tid]; if (!t) return '<div class="card empty">Kein Team gewählt.</div>';
  const sp = bwTeamSpieler(tid), erledigt = p => !!bwMeine(p.id, per), fertig = sp.filter(erledigt).length, alter = sp.map(p => bwAlter(p.geb)).filter(a => a != null);
  const avg = alter.length ? alter.reduce((a, b) => a + b, 0) / alter.length : null;
  if (!sp.length) return bwLeer(t);
  const tsn = bwTeamSchnitt(tid, per).note; foUrls(sp.map(p => p.id));
  return `<div class="card"><h2>${esc(bwTn(tid))} <small>${esc(bwPerLabel(per))} · ${tid === 'FFA' ? 'Gewichte nach Jahrgang' : esc(BW_ART[bwArt(tid)]) + ` · Alter Ø ${bwA(avg)} J`}${tsn != null ? ` · Note Ø ${tsn.toFixed(1)}` : ''}</small></h2>
      <div class="bwprog"><i style="width:${fertig / sp.length * 100}%"></i></div><p class="hint" style="margin:4px 0 0">${fertig} von ${sp.length} von dir bewertet${fertig < sp.length ? '. Tippe auf einen Namen, um zu bewerten.' : '. Alle bewertet ✓'} Bewerten mehrere Trainer, zählt der Schnitt.</p></div>
    <div class="card bwliste">${sp.map(p => { const b = bwBew(p.id, per), v = bwVorher(p.id, per), a = bwAlter(p.geb);
      return `<a class="bwrow" data-bw="open" data-id="${esc(p.id)}">${bwAv(p)}<span class="bwpn"><b>${esc(bwName(p))}</b><small>${bwA(a)} J · Jg. ${esc(String(p.geb || '').slice(0, 4) || '–')}${a != null && avg != null ? ` · ${a < avg - 0.25 ? 'jünger als Ø' : a > avg + 0.25 ? 'älter als Ø' : 'etwa Ø'}` : ''}</small></span>
        ${erledigt(p) && b ? `<span class="bwsc">${b.note.toFixed(1)}<small>${b.n > 1 ? `${b.n} Wertungen` : v ? bwPfeil(b.note, v.note) : 'neu'}</small></span>` : `<span class="tag eins">offen</span>${b ? `<small class="muted" style="display:block;font-size:11px;text-align:right">${b.n} von anderen</small>` : ''}`}</a>`; }).join('')}</div>`;
}
/* Team-Warteliste (tw_liste: Formular und FCF Play) und Rangliste pro Jahrgang, nur für die Sportleitung. Die Kinder stehen in spieler beim Team FFA. */
const bwTn = tid => tid === 'FFA' ? 'Team-Warteliste' : tname(tid);
const twOffen = () => (ui.bw?.tw || []).filter(x => x.status === 'gemeldet'), twNr = x => 'W-' + String(x.spielerId).slice(-6).toUpperCase(), twDat = d => new Date(d).toLocaleDateString('de-CH');
const twTag = x => x.quelle === 'play' ? 'Bleibt bei Play' : 'Bleibt auf der Liste', twNeulich = x => x.entschiedenAm && Date.now() - new Date(x.entschiedenAm) < 60 * 864e5;
/* Wer ist im Sportmember-Team «Warteliste»? null = Sportmember nicht geladen, sonst Set der Kinder */
function twInSm(){
  const d = ui.sm?.data; if (!d?.teams) return null;
  const t = new Set(d.teams.filter(x => twSmTeam(x.name)).map(x => String(x.smTeamId))), ids = new Set(d.mitgliedschaften.filter(m => t.has(String(m.smTeamId))).map(m => m.smId)), ps = d.personen.filter(p => ids.has(p.smId)), n = (a, b) => ccNorm(a) + '|' + ccNorm(b), da = new Set();
  twOffen().forEach(x => { if (ps.some(p => p.mitgliedNr === twNr(x) || n(p.nachname, p.vorname) === n(x.nachname, x.vorname) && (!p.geburtstag || !x.geburtsdatum || smDat(p.geburtstag) === x.geburtsdatum))) da.add(x.id); });
  da.team = t.size > 0; return da;
}
const twFehlt = () => `<div class="card empty">Die Warteliste konnte nicht geladen werden${ui.bw.twFehler ? `: ${esc(ui.bw.twFehler)}` : ''}. Ist supabase/teamwarteliste.sql eingespielt?</div>`;
function twListeHTML(){
  if (!ui.bw.tw) return twFehlt();
  const alle = twOffen(), platz = ui.bw.tw.filter(x => x.status === 'team'), jgs = [...new Set(alle.map(x => x.jahrgang))].sort((a, b) => b - a), q = ui.twQ || '', per = bwPer(), sm = twInSm(), fehlt = sm ? alle.filter(x => !sm.has(x.id)) : alle;
  if (ui.twJg && !jgs.includes(+ui.twJg)) ui.twJg = '';
  const l = alle.filter(x => (!ui.twJg || x.jahrgang === +ui.twJg) && (!q || x.quelle === q)), doppelt = x => alle.some(y => y !== x && y.jahrgang === x.jahrgang && ccNorm(y.vorname + y.nachname) === ccNorm(x.vorname + x.nachname));
  const hinweis = x => [x.warImTeam ? 'war im Team' : '', x.vorVerein ? `Transfer, ${x.vorVerein}` : '', doppelt(x) ? '<span class="neg">doppelt gemeldet?</span>' : '', x.entschiedenAm ? `kein Platz am ${twDat(x.entschiedenAm)}` : '', x.gefragtAm ? 'Eltern gefragt, ob es bleibt' : ''].filter(Boolean).map(h => h.startsWith('<') ? h : esc(h)).join(', ');
  const darf = !src.vorschau, smDarf = istAdmin() && darf;
  return `<div class="card"><h2>Möchten ins Team <small>${alle.length === 1 ? '1 Kind' : alle.length + ' Kinder'}, Jungs Junioren G bis D</small></h2>
    <div class="toolbar" style="flex-wrap:wrap"><select data-bw="twJg" aria-label="Jahrgang"><option value="">Alle Jahrgänge</option>${jgs.map(j => `<option value="${j}" ${+ui.twJg === j ? 'selected' : ''}>Jahrgang ${j}</option>`).join('')}</select>
      <select data-bw="twQ" aria-label="Herkunft">${[['', 'Formular und FCF Play'], ['formular', 'Nur Formular'], ['play', 'Nur FCF Play']].map(([k, n]) => `<option value="${k}" ${q === k ? 'selected' : ''}>${n}</option>`).join('')}</select><span class="sp" style="flex:1"></span>
      ${!sm && smDarf ? `<button class="btn" data-bw="smLaden" ${ui.sm?.laden ? 'disabled' : ''}>${ui.sm?.laden ? 'Lädt …' : 'Mit Sportmember vergleichen'}</button>` : ''}${fehlt.length ? `<button class="btn pri" data-bw="twDatei">⇩ Datei für Sportmember (${fehlt.length}${sm ? ' neu' : ''})</button>` : ''}</div>
    ${ui.sm?.fehler && smDarf ? `<p class="neg">Sportmember: ${esc(ui.sm.fehler)}</p>` : ''}
    ${l.length ? `<div class="tw" style="max-height:none"><table><thead><tr><th class="ns">Kind</th><th class="ns">Jahrgang</th><th class="ns">Kommt von</th><th class="ns">Seit</th><th class="ns">In Sportmember</th><th class="ns n">Note</th><th></th></tr></thead><tbody>
      ${l.map(x => { const b = bwBew(x.spielerId, per), h = hinweis(x); return `<tr><td><b>${esc(x.nachname)}</b> ${esc(x.vorname)}${h ? `<div class="hint">${h}</div>` : ''}</td><td>${x.jahrgang}</td><td>${x.quelle === 'play' ? 'FCF Play' : 'Formular'}</td><td>${twDat(x.am)}</td><td>${!sm ? '<span class="muted">–</span>' : sm.has(x.id) ? '<span class="tag pau">Warteliste</span>' : '<span class="tag red">fehlt</span>'}</td>
        <td class="n">${b ? `<b>${b.note.toFixed(1)}</b><div class="hint">${b.n} ${b.n === 1 ? 'Wertung' : 'Wertungen'}</div>` : '<span class="tag eins">offen</span>'}</td><td class="n" style="white-space:nowrap"><button class="btn sm" data-bw="open" data-id="${esc(x.spielerId)}">Bewerten</button> <button class="btn sm" data-bw="twKontakt" data-id="${esc(x.id)}">Eltern</button></td></tr>`; }).join('')}</tbody></table></div>` : `<p class="muted">${alle.length ? 'Kein Kind in dieser Auswahl.' : 'Im Moment ist kein Kind auf der Warteliste.'}</p>`}
    <p class="hint">${sm ? sm.team ? 'Rot heisst: noch nicht im Sportmember-Team «Warteliste». Die Datei enthält nur diese Kinder.' : '<b>In Sportmember gibt es noch kein Team mit dem Namen «Warteliste».</b> Lege es dort an, dann lade die Datei bei diesem Team hoch.' : 'Die Datei lädst du in Sportmember beim Team «Warteliste» unter «Mitglieder importieren» hoch.'} Zum Evaluationstraining lädst du die Kinder dort mit einem Anlass ein.</p></div>
    ${platz.length ? `<details class="card"><summary>Haben einen Platz bekommen (${platz.length})</summary>${platz.map(x => `<div style="padding:8px 0;border-top:1px solid var(--line)"><b>${esc(x.vorname)} ${esc(x.nachname)}</b> <span class="muted">${x.jahrgang}</span><div class="hint">Entschieden am ${twDat(x.entschiedenAm)}. Die Eltern haben den Link zum ganzen Formular bekommen.</div></div>`).join('')}</details>` : ''}`;
}
function twRangHTML(per, pers){
  if (!ui.bw.tw) return twFehlt();
  const start = parseInt(S().id), teams = new Set(bwTeams().filter(t => t.id !== 'FFA' && !/^FF\d|juniorinnen/i.test(t.id + ' ' + t.name)).map(t => t.id));
  const rows = (ui.bw.sp || []).filter(p => p.aktiv !== false && teams.has(p.teamId)).map(p => ({p, jg: +String(p.geb || '').slice(0, 4)})).concat(twOffen().map(x => ({p: {id: x.spielerId, vorname: x.vorname, nachname: x.nachname}, jg: x.jahrgang, x}))).filter(r => r.jg >= start - 13);
  const jgs = [...new Set(rows.map(r => r.jg))].sort((a, b) => b - a), warte = j => rows.filter(r => r.jg === j && r.x).length;
  if (!jgs.length) return '<div class="card empty">Noch keine Kinder erfasst.</div>';
  if (!jgs.includes(+ui.twRJg)) ui.twRJg = [...jgs].sort((a, b) => warte(b) - warte(a) || b - a)[0];
  const jg = +ui.twRJg, plaetze = +(ui.twPl?.[jg] ?? bwCfg().plaetze?.[jg] ?? 22), l = rows.filter(r => r.jg === jg).map(r => ({...r, b: bwBew(r.p.id, per), v: bwVorher(r.p.id, per)}));
  l.sort((a, b) => (b.b?.note ?? -1) - (a.b?.note ?? -1) || (b.b ? genau(b.b) - genau(a.b) : 0) || bwName(a.p).localeCompare(bwName(b.p), 'de'));
  const n = l.filter(r => r.b).length, vorn = l.slice(0, plaetze).findIndex(r => r.x || !r.b), oben = vorn < 0 ? Math.min(l.length, plaetze) : vorn, zu = oben > 5 && !ui.twAuf ? oben : 0, darf = !src.vorschau;
  const knoepfe = (r, i) => !r.x ? !r.b ? '' : i < plaetze ? '<span class="muted">Platz behalten</span>' : `<button class="btn sm" data-bw="profil" data-id="${esc(r.p.id)}">Platz besprechen</button>` : !darf ? '' : `<button class="btn sm ${r.b && i < plaetze ? 'pri' : ''}" data-bw="twJa" data-id="${esc(r.x.id)}">Ins Team</button> ${twNeulich(r.x) ? `<span class="tag">kein Platz am ${twDat(r.x.entschiedenAm)}</span>` : `<button class="btn sm" data-bw="twNein" data-id="${esc(r.x.id)}">${twTag(r.x)}</button>`}`;
  return `<div class="card"><h2>Rangliste Jahrgang ${jg} <small>${esc(bwPerLabel(per))}</small></h2>
    <div class="toolbar" style="flex-wrap:wrap"><select data-bw="twRJg" aria-label="Jahrgang">${jgs.map(j => `<option value="${j}" ${j === jg ? 'selected' : ''}>Jahrgang ${j}${warte(j) ? ` (${warte(j)} auf der Warteliste)` : ''}</option>`).join('')}</select><select data-bw="per" aria-label="Halbjahr">${pers.map(p => `<option value="${esc(p)}" ${p === per ? 'selected' : ''}>${esc(bwPerLabel(p))}</option>`).join('')}</select>
      <label style="flex-direction:row;align-items:center;gap:8px">Plätze <input type="number" min="1" max="99" data-bw="twPl" value="${plaetze}" style="width:76px"></label><span class="sp" style="flex:1"></span><span class="tag ${n === l.length ? 'pau' : 'eins'}">${n} von ${l.length} bewertet</span></div>
    <div class="tw" style="max-height:none"><table class="twrang"><thead><tr><th class="ns n">Rang</th><th class="ns">Kind</th><th class="ns">Heute</th><th class="ns n">Note</th><th></th></tr></thead><tbody>
      ${zu ? `<tr><td colspan="5"><button class="btn sm" data-bw="twAuf">Ränge 1 bis ${zu} zeigen</button> <span class="muted">alle schon in einem Team</span></td></tr>` : ''}
      ${l.map((r, i) => i < zu ? '' : `${i === plaetze ? `<tr class="twgrenze"><td colspan="5" style="background:#c50c0d;color:#fff;font-weight:700">Hier enden die ${plaetze} Plätze</td></tr>` : ''}<tr><td class="n">${r.b ? i + 1 : '–'}</td><td><a data-bw="profil" data-id="${esc(r.p.id)}" style="cursor:pointer;color:inherit"><b>${esc(r.p.nachname)}</b> ${esc(r.p.vorname)}</a></td><td>${r.x ? '<span class="tag eins">Warteliste</span>' : esc(tname(r.p.teamId))}</td>
        <td class="n">${r.b ? `<b>${r.b.note.toFixed(1)}</b> ${r.v ? bwPfeil(r.b.note, r.v.note) : ''}` : '<span class="tag eins">offen</span>'}</td><td class="n" style="white-space:nowrap">${knoepfe(r, i)}</td></tr>`).join('')}</tbody></table></div>
    <p class="hint">Die Liste ist ein Vorschlag nach Note. Entscheiden tut die Sportleitung, jedes Kind einzeln. Eltern sehen weder Rang noch Note. Spielt ein Mädchen in einem dieser Teams, steht es auch hier.</p></div>`;
}
/* Bei gleicher gerundeter Note entscheidet der genaue Schnitt */
const genau = b => bwMw(b.rows.map(r => +r.note)) || 0;
function twDialog(id, ja){
  const x = ui.bw.tw.find(y => y.id === id); if (!x) return; const play = x.quelle === 'play';
  dialog(ja ? 'Platz im Team geben' : twTag(x), `<p style="margin-top:0"><b>${esc(x.vorname)} ${esc(x.nachname)}</b>, Jahrgang ${x.jahrgang}</p><p class="hint">${ja ? 'Die Eltern bekommen eine E-Mail mit dem Link zum ganzen Anmeldeformular. Das Team wählst du danach bei der Neuanmeldung.' : play ? 'Die Eltern bekommen eine E-Mail, dass es diesmal nicht gereicht hat. Sie können das Kind für die nächste Evaluation wieder melden.' : 'Die Eltern bekommen eine E-Mail, dass es diesmal nicht gereicht hat, mit dem Hinweis auf FCF Flex und Play. Das Kind bleibt auf der Warteliste.'} Der Entscheid lässt sich nicht zurücknehmen.</p>`, buKnoepfe(ja ? 'Ins Team' : twTag(x)));
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); e.target.disabled = true;
    try { await sbRpc(play ? 'ff_team_entscheid' : 'tw_entscheid', play ? {mid: id, team: ja} : {tid: id, team: ja}); $('#dlg').close('cancel'); toast('Entschieden, die Eltern bekommen eine E-Mail'); (play ? ffMail() : twMail()).catch(() => {}); if (ui.ff && play) ffLaden(); bwLaden(true); }
    catch(er){ e.target.disabled = false; toast(er.message); } };
}
const twMail = async () => { const c = sbCfg(); await fetch(`${c.url}/functions/v1/anmeldung`, {method: 'POST', headers: {apikey: c.key, Authorization: `Bearer ${await sbToken()}`, 'Content-Type': 'application/json'}, body: JSON.stringify({aktion: 'warteliste_mails'})}); };
function twKontakt(id){
  const x = ui.bw.tw.find(y => y.id === id); if (!x) return; const form = x.quelle === 'formular' && !src.vorschau;
  dialog(`${x.vorname} ${x.nachname}`, `<p style="margin-top:0">${x.geburtsdatum ? `Geboren am ${esc(anmDatum(x.geburtsdatum))}` : `Jahrgang ${x.jahrgang}`}${x.vorVerein ? `<br>Bisher bei ${esc(x.vorVerein)}` : ''}</p><p><b>${esc(x.eltern)}</b><br><a href="tel:${esc(String(x.handy).replace(/[^\d+]/g, ''))}">${esc(x.handy)}</a><br><a href="mailto:${esc(x.email)}">${esc(x.email)}</a></p><p class="hint">Nummer in Sportmember: ${esc(twNr(x))}</p>`,
    `${form ? '<button type="button" class="btn danger" id="twWeg">Von der Liste nehmen</button>' : ''}<button class="btn" value="cancel">Schliessen</button>`);
  if (form) $('#twWeg').onclick = async () => { if (!await frage(`${x.vorname} ${x.nachname} von der Warteliste nehmen? Angaben und Bewertungen werden gelöscht, die Eltern bekommen keine E-Mail.`, 'Löschen', true)) return; try { await sbRpc('tw_weg', {tid: id}); toast('Gelöscht'); if ($('#dlg').open) $('#dlg').close('cancel'); bwLaden(true); } catch(e){ toast(e.message); } };
}
/* Transferanfragen aus dem Widget «Mitmachen beim FCF» (tr_liste, supabase/transfer_anfragen.sql). Der Entscheid geht über die Function «anmeldung», sie schickt auch die E-Mail. */
const trNeu = () => (ui.bw?.tr || []).filter(x => x.status === 'neu'), trTage = x => Math.floor((Date.now() - new Date(x.am)) / 864e5);
const trChef = x => { const p = idx.p[zustaendig()[x.teamId]]; return p ? pname(p) : ''; };
function trListeHTML(){
  if (!ui.bw.tr) return `<div class="card empty">Die Transferanfragen konnten nicht geladen werden${ui.bw.trFehler ? `: ${esc(ui.bw.trFehler)}` : ''}. Ist supabase/transfer_anfragen.sql eingespielt?</div>`;
  const neu = trNeu(), alt = ui.bw.tr.filter(x => x.status !== 'neu').sort((a, b) => String(b.entschiedenAm).localeCompare(String(a.entschiedenAm))), darf = !src.vorschau;
  const jg = x => `Jahrgang ${x.jahrgang}${x.erwachsen ? ' oder älter' : ''}`, tel = x => `<a href="tel:${esc(String(x.handy).replace(/[^\d+]/g, ''))}">${esc(x.handy)}</a> · <a href="mailto:${esc(x.email)}">${esc(x.email)}</a>`;
  const wann = x => trTage(x) < 1 ? 'heute' : trTage(x) === 1 ? 'seit gestern' : `seit ${trTage(x)} Tagen`;
  return `<div class="card"><h2>Möchten zum FCF wechseln <small>${neu.length === 1 ? '1 Anfrage' : neu.length + ' Anfragen'} offen</small></h2>
    <p class="hint" style="margin-top:0">Zuerst Kontakt aufnehmen und ein Probetraining vereinbaren. Danach entscheiden, die Familie bekommt eine E-Mail.</p>
    ${neu.map(x => `<div class="trzeile"><div><b>${esc(x.name)}</b> <span class="muted">${jg(x)}, ${x.geschlecht === 'w' ? 'weiblich' : 'männlich'}</span> <span class="tag ${trTage(x) >= 7 ? 'red' : 'eins'}">${wann(x)}</span>
      <div>Bisher ${esc(x.verein)}, ${esc(x.team)}. Passt zu <b>${esc(tname(x.teamId))}</b>${trChef(x) ? `, zuständig ${esc(trChef(x))}` : ''}</div>
      <div>${x.kontakt !== x.name ? esc(x.kontakt) + ' · ' : ''}${tel(x)}</div>${x.text ? `<div class="hint" style="white-space:pre-wrap">«${esc(x.text)}»</div>` : ''}</div>
      ${darf ? `<div class="trkn"><button class="btn pri" data-bw="trJa" data-id="${esc(x.id)}">Zusagen</button><button class="btn" data-bw="trNein" data-id="${esc(x.id)}">Absagen</button></div>` : ''}</div>`).join('') || '<p class="muted">Im Moment ist keine Anfrage offen. Neue kommen über «Mitmachen beim FCF» auf der Webseite.</p>'}</div>
    ${alt.length ? `<details class="card" ${alt.some(x => x.status === 'zugesagt' && !x.angemeldet) ? 'open' : ''}><summary>Entschieden (${alt.length})</summary>${alt.map(x => `<div class="trzeile"><div><b>${esc(x.name)}</b> <span class="muted">${jg(x)}</span> ${x.status === 'abgesagt' ? '<span class="tag">Absage</span>' : x.angemeldet ? '<span class="tag pau">Anmeldung erhalten</span>' : '<span class="tag eins">Zusage, Anmeldung fehlt noch</span>'}
      <div class="hint">${twDat(x.entschiedenAm)}${x.status === 'zugesagt' ? `, ${esc(tname(x.teamId))}` : ''}, bisher ${esc(x.verein)} · ${tel(x)}</div></div>${darf ? `<div class="trkn"><button class="btn sm" data-bw="trWeg" data-id="${esc(x.id)}">Löschen</button></div>` : ''}</div>`).join('')}<p class="hint">Entschiedene Anfragen löscht die App nach 90 Tagen. Ist die Anmeldung da, steht die Person unter Importe › Sportmember bei den Transfers.</p></details>` : ''}`;
}
const trText = (x, ja, team) => ja ? `Hallo ${x.kontakt}\n\nWir freuen uns: ${x.name} bekommt einen Platz im Team ${tname(team)}. Herzlich willkommen beim FC Frauenfeld!\n\nJetzt braucht es noch zwei Schritte. Bitte erledige beide.`
  : `Hallo ${x.kontakt}\n\nDanke für die Anfrage für ${x.name} und das Interesse am FC Frauenfeld. Leider können wir im Moment keinen Platz im Team anbieten.\n\nWir wünschen weiterhin viel Freude am Fussball.\n\nSportliche Grüsse\nFC Frauenfeld`;
function trDialog(id, ja){
  const x = ui.bw.tr.find(y => y.id === id); if (!x) return;
  const teams = D.teams.filter(t => t.aktiv !== false && !istOffen(t.id)); let muster = trText(x, ja, x.teamId);
  dialog(ja ? 'Zusagen' : 'Absagen', `<p style="margin-top:0"><b>${esc(x.name)}</b>, bisher ${esc(x.verein)}</p><div class="form">${ja ? fs('teamId', 'Team', x.teamId, teams.map(t => [t.id, t.name]), 'full') : ''}
    <label class="full">E-Mail an ${esc(x.email)}<textarea name="text" rows="${ja ? 8 : 10}">${esc(muster)}</textarea></label></div>
    <p class="hint">${ja ? 'Unter dem Text stehen automatisch die zwei Knöpfe «Zu Sportmember» und «Zur Anmeldung» für das gewählte Team.' : 'Hier kommen keine Links dazu.'} Antworten gehen an dich. Der Entscheid lässt sich nicht zurücknehmen.</p>`, buKnoepfe(ja ? 'Zusagen und E-Mail senden' : 'Absagen und E-Mail senden'));
  const feld = $('#dlgBody [name=text]'), wahl = $('#dlgBody [name=teamId]');
  if (wahl) wahl.onchange = () => { const neu = trText(x, ja, wahl.value); if (feld.value === muster) feld.value = neu; else feld.value = feld.value.replace(tname(wahl.dataset.alt || x.teamId), tname(wahl.value)); muster = neu; wahl.dataset.alt = wahl.value; };
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); if (!feld.value.trim()) return toast('Bitte einen Text schreiben'); e.target.disabled = true;
    try { await trSenden({aktion: 'transfer_entscheid', id, zusage: ja, team: wahl?.value || '', text: feld.value}); $('#dlg').close('cancel'); toast('Entschieden, die E-Mail ist verschickt'); bwLaden(true); }
    catch(er){ e.target.disabled = false; toast(er.message); } };
}
async function trSenden(body){
  const c = sbCfg(), r = await fetch(`${c.url}/functions/v1/anmeldung`, {method: 'POST', headers: {apikey: c.key, Authorization: `Bearer ${await sbToken()}`, 'Content-Type': 'application/json'}, body: JSON.stringify(body)}), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Das hat nicht geklappt, bitte nochmals versuchen'); return j;
}
async function trWeg(id){
  const x = ui.bw.tr.find(y => y.id === id); if (!x || !await frage(`Anfrage von ${x.name} löschen? Es geht keine E-Mail raus.`, 'Löschen', true)) return;
  try { await sbRpc('tr_weg', {tid: id}); toast('Gelöscht'); bwLaden(true); } catch(e){ toast(e.message); }
}
function twDatei(){
  const sm = twInSm(), l = twOffen().filter(x => !sm || !sm.has(x.id));
  return smXlsx(l.map(x => [x.vorname, x.nachname, '', '', x.email, '', '', '', x.handy, '', smGeb(x.geburtsdatum), twNr(x)]), 'Warteliste');
}
function bwUebersicht(per){
  const teams = bwTeams(), eins = ui.bwTeam === 'alle' ? null : idx.t[ui.bwTeam], ids = new Set(eins ? [eins.id] : teams.map(t => t.id)), sp = (ui.bw.sp || []).filter(p => p.aktiv !== false && ids.has(p.teamId));
  if (eins && !sp.length) return bwLeer(eins);
  if (eins) foUrls(sp.map(p => p.id));
  const jgs = [...new Set(sp.map(p => String(p.geb || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  if (ui.bwJg && !jgs.includes(ui.bwJg)) ui.bwJg = '';
  const q = (ui.bwQ || '').toLowerCase(), sort = eins && ui.bwSort === 'team' ? 'note' : ui.bwSort || 'note';
  let rows = sp.filter(p => (!ui.bwJg || String(p.geb).startsWith(ui.bwJg)) && (!q || bwName(p).toLowerCase().includes(q)))
    .map(p => { const b = bwBew(p.id, per), v = bwVorher(p.id, per); return {p, b, v, a: bwAlter(p.geb), n: b?.note ?? null}; });
  rows.sort((x, y) => sort === 'alter' ? (y.a ?? 0) - (x.a ?? 0) : sort === 'name' ? bwName(x.p).localeCompare(bwName(y.p), 'de') : sort === 'team' ? tname(x.p.teamId).localeCompare(tname(y.p.teamId), 'de') || (y.n ?? -1) - (x.n ?? -1) : (y.n ?? -1) - (x.n ?? -1));
  const stand = teams.map(t => { const s = bwTeamSpieler(t.id), f = s.filter(p => bwBew(p.id, per)?.note != null).length; return s.length ? `<a class="tag ${f === s.length ? 'pau' : f ? 'eins' : ''}" data-bw="teamWahl" data-id="${esc(t.id)}" style="cursor:pointer" title="${esc(t.name)} zeigen">${esc(t.id)} ${f === s.length ? '✓ ' : ''}${f}/${s.length}</a>` : ''; }).join(' ');
  const K5 = BW_K.filter(k => k[3] > 0);
  const zelle = v => v ? `<span class="bwhm bwhm${Math.round(v)}">${bwZahl(v)}</span>` : '<span class="muted">–</span>';
  const tab = rows.length ? `<div class="tw"><table class="bwtab"><thead><tr><th class="ns">Spieler/in</th>${eins ? '' : '<th class="ns">Team</th>'}<th class="ns n">Alter</th><th class="ns" title="Geburtsquartal: Q1 = Januar bis März … Q4 = Oktober bis Dezember">Quartal</th><th class="ns n">Note</th><th class="ns n">Vorher</th>${K5.map(k => `<th class="ns" title="${esc(k[1])}">${BW_KURZ[k[0]]}</th>`).join('')}<th class="ns">Bewertet von</th></tr></thead><tbody>
    ${rows.map(({p, b, v, a, n}) => `<tr data-bw="profil" data-id="${esc(p.id)}" style="cursor:pointer"><td><b>${esc(p.nachname)}</b> ${esc(p.vorname)}</td>${eins ? '' : `<td>${esc(bwTn(p.teamId))}</td>`}<td class="n">${bwA(a)}</td><td><span class="tag ${['Q3', 'Q4'].includes(bwQ(p.geb)) ? 'pau' : ''}">${bwQ(p.geb) || '–'}</span></td>
      <td class="n">${n != null ? `<b>${n.toFixed(1)}</b>` : `<button class="btn sm" data-bw="open" data-id="${esc(p.id)}">Bewerten</button>`}</td><td class="n muted">${v ? v.note.toFixed(1) + ' ' + bwPfeil(n, v.note) : '–'}</td>${K5.map(k => `<td>${zelle(b?.werte?.[k[0]])}</td>`).join('')}<td class="muted">${b ? esc(bwWer(b.rows)) + (b.n > 1 ? ` <span class="tag">${b.n}</span>` : '') : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Keine Spielerinnen und Spieler in dieser Auswahl.</p>';
  const punkte = rows.filter(r => r.n != null && r.a != null);
  const fertig = sp.filter(p => bwBew(p.id, per)).length, alter = bwMw(sp.map(p => bwAlter(p.geb)).filter(a => a != null)), schnitt = eins ? bwTeamSchnitt(eins.id, per).note : null;
  const kopf = eins ? `<h2>${esc(bwTn(eins.id))} <small>${esc(bwPerLabel(per))} · ${eins.id === 'FFA' ? 'Gewichte nach Jahrgang' : `${esc(BW_ART[bwArt(eins.id)])} · Alter Ø ${bwA(alter)} J`}${schnitt != null ? ` · Note Ø ${schnitt.toFixed(1)}` : ''}</small></h2><div class="bwprog"><i style="width:${fertig / sp.length * 100}%"></i></div><p class="hint" style="margin:4px 0 10px">${fertig} von ${sp.length} bewertet${fertig < sp.length ? '' : ' ✓'}</p>`
    : `<h2>Übersicht <small>${esc(bwPerLabel(per))} · alle Teams G bis D</small></h2><p class="hint" style="margin-top:-6px;line-height:2.1">Stand pro Team, antippen zeigt das Team: ${stand || '–'}</p>`;
  return `<div class="card">${kopf}
      <div class="toolbar"><select data-bw="jg" aria-label="Jahrgang"><option value="">Alle Jahrgänge</option>${jgs.map(j => `<option ${ui.bwJg === j ? 'selected' : ''}>${j}</option>`).join('')}</select>
        <select data-bw="sort" aria-label="Sortierung">${[['note', 'Nach Note'], ['alter', 'Nach Alter'], ...(eins ? [] : [['team', 'Nach Team']]), ['name', 'Nach Name']].map(([k, l]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input type="search" id="bwQ" placeholder="Name" value="${esc(ui.bwQ || '')}" style="width:160px"></div>
      <div class="bwbreit">${tab}</div>${rows.length ? `<div class="bwliste bwschmal">${rows.map(({p, b, v, a, n}) => `<a class="bwrow" data-bw="${n != null ? 'profil' : 'open'}" data-id="${esc(p.id)}">${bwAv(p)}<span class="bwpn"><b>${esc(bwName(p))}</b><small>${eins ? '' : esc(bwTn(p.teamId)) + ' · '}${bwA(a)} J · Jg. ${esc(String(p.geb || '').slice(0, 4) || '–')}</small></span>${n != null ? `<span class="bwsc">${n.toFixed(1)}<small>${v ? bwPfeil(n, v.note) : 'neu'}</small></span>` : '<span class="tag eins">offen</span>'}</a>`).join('')}</div>` : ''}</div>
    ${punkte.length >= 2 ? `<div class="card"><h2>Alter und Note <small>${ui.bwJg ? 'Jahrgang ' + esc(ui.bwJg) : 'alle Jahrgänge'} · Punkt = Spieler/in</small></h2>${bwStreu(punkte)}
      <p class="hint">Früh im Jahr Geborene sind oft weiter. Grün = jünger als der Schnitt dieser Auswahl und trotzdem mindestens Note 3.5. ${ui.bwJg ? '' : 'Am besten einen Jahrgang wählen.'}</p></div>` : ''}
    ${bwTeamsKarte(per)}`;
}
function bwStreu(pts){
  const W = 640, H = 230, as = pts.map(r => r.a), ns = pts.map(r => r.n), a0 = Math.min(...as) - 0.15, a1 = Math.max(...as) + 0.15, n0 = Math.max(1, Math.floor(Math.min(...ns) * 2) / 2 - 0.5), n1 = Math.min(5, Math.ceil(Math.max(...ns) * 2) / 2 + 0.5);
  const x = a => 40 + (a - a0) / (a1 - a0 || 1) * (W - 60), y = n => H - 26 - (n - n0) / (n1 - n0 || 1) * (H - 44), avg = as.reduce((a, b) => a + b, 0) / as.length;
  const ticks = []; for (let v = n0; v <= n1 + 1e-9; v += 0.5) ticks.push(v);
  const zaehl = {}; pts.forEach(r => { const j = String(r.p.geb || '').slice(0, 4); if (j) zaehl[j] = (zaehl[j] || 0) + 1; });
  return `<svg class="bwsvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Alter gegen Note">${bwJgBaender(a0, a1, x, 16, H - 26, 11, zaehl)}${ticks.map(v => `<line x1="34" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="28" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    <line x1="${x(avg)}" x2="${x(avg)}" y1="8" y2="${H - 26}" class="avg"/><text x="${x(avg) + 4}" y="30">Ø ${avg.toFixed(1)} J</text>
    ${pts.map(r => `<g data-bw="profil" data-id="${esc(r.p.id)}" style="cursor:pointer"><circle cx="${x(r.a)}" cy="${y(r.n)}" r="6" class="${r.a < avg && r.n >= 3.5 ? 'gut' : 'pt'}"/><text x="${x(r.a) + 9}" y="${y(r.n) + 4}">${esc(r.p.vorname)}</text><title>${esc(bwName(r.p))}: ${r.n.toFixed(1)}, ${r.a.toFixed(1)} J</title></g>`).join('')}
    <text x="40" y="${H - 6}">← jünger</text><text x="${W - 10}" y="${H - 6}" text-anchor="end">älter →</text></svg>`;
}
// Jahrgangs-Streifen hinter einer Altersachse: pro Geburtsjahr ein Band (Alter heute zwischen 1.1. des Folgejahres und 1.1. des Jahres)
const bwAlterAm1Jan = y => (Date.now() - new Date(y, 0, 1)) / (365.25 * 864e5);
function bwJgBaender(a0, a1, x, y0, y1, ly, zaehl = {}, eigen = ''){
  const jahre = []; for (let y = Math.floor(new Date().getFullYear() - a1) - 1; y <= Math.ceil(new Date().getFullYear() - a0) + 1; y++) jahre.push(y);
  return jahre.map((y, i) => { const lo = Math.max(a0, bwAlterAm1Jan(y + 1)), hi = Math.min(a1, bwAlterAm1Jan(y)); if (hi <= lo) return '';
    const w = x(hi) - x(lo), on = String(y) === String(eigen), n = zaehl[y], lab = w >= 70 ? `Jg. ${y}${n ? ` (${n})` : ''}` : w >= 28 ? String(y) : '';
    return `<rect x="${x(lo)}" y="${y0}" width="${w}" height="${y1 - y0}" class="jgb ${on ? 'on' : y % 2 ? 'b1' : 'b2'}"/>${lab ? `<text x="${x(lo) + w / 2}" y="${ly}" text-anchor="middle"${on ? ' class="b"' : ''}>${lab}</text>` : ''}`; }).join('');
}
function bwStreifen(p, tid){
  const sp = bwTeamSpieler(tid), as = sp.map(x => [x.id, bwAlter(x.geb)]).filter(x => x[1] != null), me = bwAlter(p.geb);
  if (me == null || as.length < 2) return '';
  const W = 340, H = 62, Y = 31, v = as.map(x => x[1]), a0 = Math.min(...v) - 0.2, a1 = Math.max(...v) + 0.2, x = a => 14 + (a - a0) / (a1 - a0) * (W - 28), avg = v.reduce((a, b) => a + b, 0) / v.length;
  const jung = [...as].sort((a, b) => a[1] - b[1]).findIndex(z => z[0] === p.id) + 1, m = +String(p.geb).slice(5, 7), jg = String(p.geb).slice(0, 4);
  const zaehl = {}; sp.forEach(x => { const y = String(x.geb || '').slice(0, 4); if (y) zaehl[y] = (zaehl[y] || 0) + 1; });
  const ticks = []; for (let t = Math.ceil(a0); t <= a1; t++) ticks.push(t);
  return `<div class="bwbox"><div class="bwhd"><b>Alter im Team</b><span class="muted">${bwA(me)} J · Team-Ø ${bwA(avg)} J</span></div>
    <svg class="bwsvg" viewBox="0 0 ${W} ${H}">${bwJgBaender(a0, a1, x, 15, 47, 10, zaehl, jg)}<line x1="14" x2="${W - 14}" y1="${Y}" y2="${Y}" class="g" stroke-width="2"/><line x1="${x(avg)}" x2="${x(avg)}" y1="${Y - 14}" y2="${Y + 14}" class="avg"><title>Team-Ø ${bwA(avg)} J</title></line>
    ${as.filter(z => z[0] !== p.id).map(z => `<circle cx="${x(z[1])}" cy="${Y}" r="5" class="pt"/>`).join('')}<circle cx="${x(me)}" cy="${Y}" r="7" class="me"/>${ticks.map(t => `<text x="${x(t)}" y="${H - 3}" text-anchor="middle">${t} J</text>`).join('')}</svg>
    <p class="hint" style="margin:2px 0 0">Jahrgang ${esc(jg)}, geboren im ${BW_MONATE[m - 1] || '?'} (${bwQ(p.geb)}). Im Team ${jung === 1 ? 'die jüngste Person' : jung === as.length ? 'die älteste Person' : `Platz ${as.length - jung + 1} von ${as.length} von alt nach jung`}. Gestrichelt der Team-Schnitt.</p></div>`;
}
function bwLinie(pts){
  if (!pts.length) return '';
  const W = 340, H = 130, n = pts.length, x = i => n === 1 ? W / 2 : 34 + i * (W - 74) / (n - 1), y = v => H - 24 - (v - 1) / 4 * (H - 40);
  return `<svg class="bwsvg" viewBox="0 0 ${W} ${H}">${[1, 2, 3, 4, 5].map(v => `<line x1="26" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="18" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${n > 1 ? `<polyline points="${pts.map((p, i) => x(i) + ',' + y(p.note)).join(' ')}" class="ln"/>` : ''}
    ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.note)}" r="4" class="me"/><text x="${x(i)}" y="${y(p.note) - 9}" text-anchor="middle" class="b">${(+p.note).toFixed(1)}</text><text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(bwPerLabel(bwPerKey(p), true))}</text>`).join('')}</svg>`;
}
function bwOeffnen(sid){
  const p = (ui.bw?.sp || []).find(x => x.id === sid); if (!p) return;
  const per = bwPer(), [saisonId, halbjahr] = per.split('|'), b = bwMeine(sid, per), ich = bwIch();
  const meinVorher = (ui.bw.bew || []).filter(x => x.spielerId === sid && String(x.von).toLowerCase() === ich && bwPerKey(x) < per && x.note != null).sort((x, y) => bwPerKey(x).localeCompare(bwPerKey(y))).pop();
  const v = meinVorher || bwVorher(sid, per), andere = bwEinzel(sid, per).filter(x => String(x.von).toLowerCase() !== ich);
  const tid = b?.teamId || p.teamId, art = b?.art || bwArtVon(p) || bwArt(tid) || 'GE', kr = bwKrit(art), lt = spLeitung();
  const darf = lt || bwMeineTeams().some(t => t.id === tid);
  const wert = k => b?.werte?.[k] ?? v?.werte?.[k] ?? 3;
  const verlauf = bwVerlauf(sid).filter(x => bwPerKey(x) !== per), ts = bwTeamSchnitt(tid, per, sid);
  const vk = k => v?.werte?.[k.key] ?? null, hatC = k => !!b?.kommentare?.[k.key];
  const body = `<p class="hint" style="margin:-4px 0 10px">${esc(bwTn(tid))} · ${esc(bwPerLabel(per))} · ${esc(BW_ART[art])}${bwCc(p)}${b ? ` · deine Bewertung vom ${esc(new Date(b.geaendert).toLocaleDateString('de-CH'))}` : ''}${andere.length ? ` · ${andere.length === 1 ? 'eine weitere Wertung' : andere.length + ' weitere Wertungen'} (${esc(bwWer(andere))}), die Note ist der Schnitt` : ''}</p>
    <div class="bwbox"><div id="bwNetz"></div></div>
    <div class="bwbox"><div class="bwhd"><b>Bewertung</b><span class="muted">1 schwach · 5 sehr stark</span></div>
    ${kr.map(k => `<div class="bwz"><div class="bwzl"><b>${esc(k.label)}</b><small>${k.w}×${ts[k.key] != null ? ` · Team ${ts[k.key].toFixed(1)} <span data-bwd="${k.key}"></span>` : ''}${vk(k) ? ` · zuletzt ${vk(k)}` : ''}</small></div>
      <div class="bwcells" data-bwk="${k.key}" role="radiogroup" aria-label="${esc(k.label)}">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-v="${i}" class="${i === +wert(k.key) ? 'on' : ''}${ts[k.key] != null && Math.round(ts[k.key]) === i ? ' t' : ''}${vk(k) === i ? ' v' : ''}" ${darf ? '' : 'disabled'} aria-label="${i}">${i}</button>`).join('')}</div>
      <button type="button" class="bwkb${hatC(k) ? ' on' : ''}" data-bwc="${k.key}" title="Kommentar" aria-label="Kommentar">💬</button><input type="hidden" name="k_${k.key}" value="${wert(k.key)}">
      <textarea name="c_${k.key}" class="bwkt" rows="2" maxlength="500" placeholder="Kommentar (freiwillig)" ${hatC(k) ? '' : 'hidden'} ${darf ? '' : 'disabled'}>${esc(b?.kommentare?.[k.key] || '')}</textarea></div>`).join('')}
    <p class="hint bwleg"><span class="bwlt"></span>Team-Ø gerundet${v ? ' · <span class="bwlv"></span>letztes Halbjahr' : ''} · 💬 Kommentar</p>
    <div class="bwtot"><span>Gesamtnote <span class="hint">(gewichtet)</span>${ts.note != null ? `<br><span class="hint">Team-Ø ${ts.note.toFixed(1)}, ${ts.n} bewertet</span>` : ''}</span><b id="bwTot"></b></div>${ts.n ? '' : '<p class="hint" style="margin:6px 0 0">Der Vergleich zum Team erscheint, sobald weitere Spieler/innen dieses Teams bewertet sind.</p>'}${b ? '' : `<p class="hint" style="margin:6px 0 0">${v ? 'Vorausgewählt sind die Werte vom letzten Halbjahr.' : 'Vorausgewählt ist überall 3. Bitte jeden Wert prüfen.'}</p>`}</div>
    ${bwStreifen(p, p.teamId)}
    ${verlauf.length ? `<div class="bwbox"><div class="bwhd"><b>Entwicklung</b><span class="muted">Gesamtnote pro Halbjahr</span></div><div id="bwEnt"></div></div>` : ''}
    ${lt ? `<div class="form" style="margin-top:10px">${fs('teamId', 'Team (aktuell)', p.teamId || '', [['', '– kein Team –']].concat(bwTeams().map(t => [t.id, t.name])))}</div>` : ''}`;
  const naechste = darf ? bwTeamSpieler(tid).filter(x => x.id !== sid && !bwMeine(x.id, per)) : [];
  dialog(bwName(p), bwKopf(p) + body, darf ? `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn ${naechste.length ? '' : 'pri'}" value="ok">Speichern</button>${naechste.length ? '<button class="btn pri" value="next">Speichern &amp; weiter →</button>' : ''}` : '<button class="btn" value="cancel">Schliessen</button>',
    async (rv, f) => {
      const werte = {}, kommentare = {}; kr.forEach(k => { werte[k.key] = +f['k_' + k.key]; const c = String(f['c_' + k.key] || '').trim(); if (c) kommentare[k.key] = c; });
      const row = {spielerId: sid, saisonId, halbjahr, teamId: tid, art, werte, kommentare, note: bwNote(werte, art), von: ich, vonName: (src.personId && idx.p[src.personId] ? pname(idx.p[src.personId]) : '') || ich.split('@')[0], geaendert: new Date().toISOString()};
      try {
        await sbUpsert('bewertungen', [row], ['spielerId', 'saisonId', 'halbjahr', 'von']);
        ui.bw.bew = ui.bw.bew.filter(x => !(x.spielerId === sid && bwPerKey(x) === per && String(x.von).toLowerCase() === ich)).concat([row]);
        if (lt && f.teamId !== undefined && f.teamId !== (p.teamId || '')) { await sb(`spieler?id=eq.${encodeURIComponent(sid)}`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify({teamId: f.teamId || null, geaendert: new Date().toISOString()})}); p.teamId = f.teamId || null; }
        toast(`${bwName(p)}: ${row.note.toFixed(1)} gespeichert`); bwRender();
        if (rv === 'next' && naechste[0]) setTimeout(() => bwOeffnen(naechste[0].id), 50);
      } catch(e){ toast('Nicht gespeichert: ' + e.message); }
    });
  const dlg = $('#dlgBody'), upd = () => {
    const w = {}; kr.forEach(k => { w[k.key] = +dlg.querySelector(`[name=k_${k.key}]`).value; dlg.querySelectorAll(`[data-bwk=${k.key}] button`).forEach(x => x.classList.toggle('on', +x.dataset.v === w[k.key])); });
    kr.forEach(k => { const d = dlg.querySelector(`[data-bwd=${k.key}]`); if (d) { const x = w[k.key] - ts[k.key]; d.className = x > 0.25 ? 'pos' : x < -0.25 ? 'neg' : ''; d.textContent = x > 0.25 ? '▲' : x < -0.25 ? '▼' : ''; } });
    const n = bwNote(w, art); $('#bwTot').innerHTML = `${n.toFixed(1)} ${v ? `<small>${bwPfeil(n, v.note)}</small>` : ''}${ts.note != null ? `<small class="bwvgl ${n - ts.note > 0.25 ? 'pos' : n - ts.note < -0.25 ? 'neg' : 'muted'}">${n - ts.note > 0.25 ? '+' : ''}${Math.abs(n - ts.note) <= 0.25 ? '≈ Team' : (n - ts.note).toFixed(1) + ' zum Team'}</small>` : ''}`;
    $('#bwNetz').innerHTML = bwNetz(kr, w, n, ts, v, p);
    const e = $('#bwEnt'); if (e) e.innerHTML = bwLinie(verlauf.concat(verlauf.some(x => bwPerKey(x) > per) ? [] : [{saisonId, halbjahr, note: n}]).sort((a, c) => bwPerKey(a).localeCompare(bwPerKey(c)))); };
  dlg.onclick = e => {
    const c = e.target.closest('.bwcells button'); if (c && !c.disabled) { dlg.querySelector(`[name=k_${c.parentNode.dataset.bwk}]`).value = c.dataset.v; upd(); return; }
    const kb = e.target.closest('[data-bwc]'); if (kb) { const t = dlg.querySelector(`[name=c_${kb.dataset.bwc}]`); t.hidden = !t.hidden; kb.classList.toggle('on', !t.hidden || !!t.value.trim()); if (!t.hidden) t.focus(); }
  };
  upd();
}
/* Allgemeines Netz: keys = Kriterien, series = [{v: {key: wert}, farbe, fuell, strich}], legende = [[text, farbe, gestrichelt]] */
const BW_FARBEN = ['#c8102e', '#3b6fd8', '#c27a00', '#1f8a4c', '#7a4cc2', '#0e8a8a', '#b8458a', '#667085'];
function bwRadar(keys, series, legende = [], W = 340, H = 250){
  const cx = W / 2, cy = H / 2 + 14, R = Math.min(84, W / 4.4), n = keys.length;
  const pt = (i, val) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * val / 5; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const pts = vals => vals.map((x, i) => pt(i, x).map(z => z.toFixed(1)).join(',')).join(' ');
  let s = `<svg class="bwsvg bwnetz" viewBox="0 0 ${W} ${H}" role="img" aria-label="Netzdiagramm">`;
  [1, 2, 3, 4, 5].forEach(l => { s += `<polygon points="${pts(keys.map(() => l))}" class="g"/>`; });
  keys.forEach((k, i) => { const [x, y] = pt(i, 5), [lx, ly] = pt(i, 6.2); s += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="g"/><text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${Math.abs(lx - cx) < 8 ? 'middle' : lx < cx ? 'end' : 'start'}">${BW_NETZ[k] || k}</text>`; });
  series.filter(x => keys.every(k => x.v[k] != null)).forEach(x => { s += `<polygon points="${pts(keys.map(k => +x.v[k]))}" fill="${x.farbe}" fill-opacity="${x.fuell ?? 0.1}" stroke="${x.farbe}" stroke-width="${x.strich ? 1.5 : 2}" ${x.strich ? 'stroke-dasharray="4 3"' : ''}/>`; });
  legende.forEach(([t, f, g], i) => { s += `<text x="4" y="${14 + i * 15}" style="fill:${f};font-size:11px;font-weight:${g ? 400 : 700}">${g ? '┅' : '■'} ${esc(t)}</text>`; });
  return s + '</svg>';
}
/* Schnitt mehrerer Bewertungen (je Spieler bereits gemittelt) pro Kriterium und Note */
function bwSchnitt(bs){ const o = {n: bs.length, note: bwMw(bs.map(b => +b.note))}; BW_K.forEach(([k]) => { const v = bs.map(b => b.werte?.[k]).filter(x => x != null).map(Number); o[k] = v.length ? bwMw(v) : null; }); return o; }
/* Vorschlag 1: Spielerprofil für die Sportleitung mit allen Einzelbewertungen der Trainer */
function bwProfil(sid){
  const p = (ui.bw?.sp || []).find(x => x.id === sid); if (!p) return;
  const per = bwPer(), b = bwBew(sid, per), verlauf = bwVerlauf(sid), tid = b?.teamId || p.teamId, art = b?.art || bwArtVon(p) || bwArt(tid) || 'GE', kr = bwKrit(art), keys = kr.map(k => k.key);
  const ts = bwTeamSchnitt(tid, per, sid), jg = String(p.geb || '').slice(0, 4);
  const jgSp = (ui.bw.sp || []).filter(x => x.id !== sid && String(x.geb || '').startsWith(jg) && jg), js = bwSchnitt(jgSp.map(x => bwBew(x.id, per)).filter(Boolean));
  const netz = b ? bwRadar(keys, [js.n ? {v: js, farbe: '#1f8a4c', fuell: 0, strich: true} : null, ts.n ? {v: ts, farbe: '#3b6fd8'} : null, {v: b.werte, farbe: '#c8102e', fuell: 0.18}].filter(Boolean),
    [[`${p.vorname} ${b.note.toFixed(1)}`, '#c8102e'], ...(ts.n ? [[`Team ${bwTn(tid)} ${ts.note.toFixed(1)}`, '#3b6fd8']] : []), ...(js.n ? [[`Jahrgang ${jg}: ${js.note.toFixed(1)} (${js.n})`, '#1f8a4c', true]] : [])]) : `<p class="muted">Im ${esc(bwPerLabel(per))} noch nicht bewertet.</p>`;
  const spalten = verlauf.slice(-4).reverse();
  const tab = spalten.length ? `<div class="tw"><table class="bwprof"><thead><tr><th class="ns">Kriterium</th>${spalten.map(x => `<th class="ns n">${esc(bwPerLabel(bwPerKey(x), true))}</th>`).join('')}</tr></thead><tbody>
    ${kr.map(k => `<tr><td>${esc(BW_NETZ[k.key])} <span class="hint">${k.w}×</span></td>${spalten.map((x, i) => `<td class="n">${i ? '' : '<b>'}${bwZahl(x.werte[k.key])}${i ? '' : '</b>'}</td>`).join('')}</tr>`).join('')}
    <tr><td><b>Note</b></td>${spalten.map((x, i) => `<td class="n"><b>${x.note.toFixed(1)}</b>${i === 0 && spalten[1] ? ' ' + bwPfeil(x.note, spalten[1].note) : ''}</td>`).join('')}</tr>
    <tr><td class="muted">Bewertet von</td>${spalten.map(x => `<td class="n muted" style="white-space:normal">${esc(bwWer(x.rows))}</td>`).join('')}</tr></tbody></table></div>` : '';
  const einzel = b && b.n ? `<h3 style="margin:14px 0 6px;font-size:14px">Alle Wertungen ${esc(bwPerLabel(per))}</h3><div class="tw"><table class="bwprof"><thead><tr><th class="ns">Trainer/in</th>${kr.map(k => `<th class="ns n" title="${esc(k.label)}">${BW_KURZ[k.key]}</th>`).join('')}<th class="ns n">Note</th><th class="ns bwam">am</th></tr></thead><tbody>
    ${b.rows.map(r => `<tr><td>${esc(bwVonName(r.von))}</td>${kr.map(k => `<td class="n">${bwZahl(r.werte?.[k.key])}</td>`).join('')}<td class="n"><b>${(+r.note).toFixed(1)}</b></td><td class="muted bwam">${esc(r.geaendert ? new Date(r.geaendert).toLocaleDateString('de-CH') : '')}</td></tr>`).join('')}
    ${b.n > 1 ? `<tr><td><b>Schnitt</b></td>${kr.map(k => `<td class="n"><b>${bwZahl(b.werte[k.key])}</b></td>`).join('')}<td class="n"><b>${b.note.toFixed(1)}</b></td><td class="bwam"></td></tr>` : ''}</tbody></table></div>` : '';
  const komm = (ui.bw.bew || []).filter(r => r.spielerId === sid && Object.keys(r.kommentare || {}).length).sort((x, y) => bwPerKey(y).localeCompare(bwPerKey(x)))
    .flatMap(r => Object.entries(r.kommentare).map(([k, t]) => `<div class="bwkomm"><b>${esc(bwVonName(r.von))} · ${esc(bwPerLabel(bwPerKey(r), true))} · ${esc(BW_NETZ[k] || k)}</b>${esc(t)}</div>`));
  const a = bwAlter(p.geb);
  dialog(bwName(p), bwKopf(p) + `<div class="bwprofil"><p class="hint" style="margin:-4px 0 10px">${esc(bwTn(p.teamId))} · ${bwA(a)} J · Jg. ${esc(jg || '–')} <span class="tag ${['Q3', 'Q4'].includes(bwQ(p.geb)) ? 'pau' : ''}">${bwQ(p.geb) || '–'}</span>${bwCc(p)}</p>
    <div class="anmcols" style="gap:14px"><div><div class="bwbox">${netz}</div><div style="margin-top:10px">${bwStreifen(p, p.teamId)}</div></div><div>${tab}${verlauf.length > 1 ? `<div class="bwbox" style="margin-top:10px"><div class="bwhd"><b>Entwicklung</b><span class="muted">Note pro Halbjahr</span></div>${bwLinie(verlauf)}</div>` : ''}</div></div>
    ${einzel}${komm.length ? `<h3 style="margin:14px 0 6px;font-size:14px">Kommentare der Trainer</h3>${komm.join('')}` : ''}</div>`,
    `<button class="btn" value="cancel">Schliessen</button><button class="btn pri" value="ok">${bwMeine(sid, per) ? 'Meine Bewertung ändern' : 'Selbst bewerten'}</button>`, rv => { if (rv === 'ok') setTimeout(() => bwOeffnen(sid), 50); });
}
/* Vorschlag 4: Teams und Trainer vergleichen (Schnitt pro Team, Massstab pro Trainer/in) */
function bwTeamsKarte(per){
  const alle = (ui.bw.bew || []).filter(b => bwPerKey(b) === per && b.note != null && bwArt(b.teamId)); if (!alle.length) return '';
  const teams = bwTeams().map(t => { const ids = [...new Set(alle.filter(b => b.teamId === t.id).map(b => b.spielerId))], bs = ids.map(id => bwBew(id, per)).filter(Boolean);
    return {t, bs, sch: bwSchnitt(bs), wer: bwWer(alle.filter(b => b.teamId === t.id)), sp: bwTeamSpieler(t.id).length}; }).filter(x => x.bs.length);
  const K5 = BW_K.filter(k => k[3] > 0).map(k => k[0]), farbe = i => BW_FARBEN[i % BW_FARBEN.length];
  const sicht = teams.filter(x => ui.bwTeam === 'alle' || x.t.id === ui.bwTeam || teams.length <= 8).slice(0, 8);
  const verein = bwMw(alle.map(b => +b.note));
  const leute = [...new Set(alle.map(b => String(b.von).toLowerCase()))].map(v => { const rs = alle.filter(b => String(b.von).toLowerCase() === v);
    const co = rs.map(r => { const o = alle.filter(b => b.spielerId === r.spielerId && String(b.von).toLowerCase() !== v); return o.length ? +r.note - bwMw(o.map(b => +b.note)) : null; }).filter(x => x != null);
    return {name: bwVonName(v), n: rs.length, mw: bwMw(rs.map(r => +r.note)), d: bwMw(rs.map(r => +r.note)) - verein, co: co.length ? bwMw(co) : null, nco: co.length, teams: [...new Set(rs.map(r => r.teamId))].join(', ')}; }).sort((a, b) => b.d - a.d);
  const max = Math.max(0.5, ...leute.map(l => Math.abs(l.d)));
  return `<div class="card"><h2>Teams und Trainer vergleichen <small>${esc(bwPerLabel(per))} · Kriterien, die alle Teams haben</small></h2>
    <div class="anmcols" style="gap:16px"><div>${bwRadar(K5, sicht.map((x, i) => ({v: x.sch, farbe: farbe(i), fuell: 0.06})), [], 360, 260)}
      <div class="hint">${sicht.map((x, i) => `<span style="color:${farbe(i)};font-weight:700">■ ${esc(x.t.name)}</span>`).join(' &nbsp; ')}</div></div>
    <div><div class="tw"><table class="bwprof"><thead><tr><th class="ns">Team</th><th class="ns">Bewertet von</th><th class="ns n">Ø Note</th><th class="ns n">Spanne</th><th class="ns n">Stand</th></tr></thead><tbody>
      ${teams.map(x => { const ns = x.bs.map(b => b.note), i = sicht.indexOf(x); return `<tr><td><b style="color:${i >= 0 ? farbe(i) : 'inherit'}">${i >= 0 ? '■ ' : ''}${esc(x.t.id)}</b></td><td style="white-space:normal">${esc(x.wer)}</td><td class="n"><b>${x.sch.note.toFixed(1)}</b></td><td class="n muted">${Math.min(...ns).toFixed(1)} bis ${Math.max(...ns).toFixed(1)}</td><td class="n muted">${x.bs.length}/${x.sp}</td></tr>`; }).join('')}</tbody></table></div>
    <h3 style="margin:14px 0 2px;font-size:14px">Massstab der Trainer</h3><p class="hint" style="margin:0 0 6px">Ø aller Noten der Person gegen den Vereins-Schnitt (${verein.toFixed(1)}). Wo mehrere dieselbe Person bewertet haben, zeigt «zu Co-Trainern» die direkte Abweichung.</p>
      ${leute.map((l, i) => `<div class="bwmass"><span title="${esc(l.teams)}">${esc(l.name)} <span class="hint">(${l.n})</span></span><span class="tr"><i class="m"></i><i class="b" style="${l.d >= 0 ? 'left:50%' : 'right:50%'};width:${Math.abs(l.d) / max * 50}%;background:${Math.abs(l.d) > 0.3 ? 'var(--warn)' : 'var(--muted)'}"></i></span><span style="text-align:right" class="${Math.abs(l.d) > 0.3 ? 'neg' : ''}">${l.d >= 0 ? '+' : ''}${l.d.toFixed(1)}</span></div>${l.co != null ? `<div class="hint" style="margin:-2px 0 6px">zu Co-Trainern: ${l.co >= 0 ? '+' : ''}${l.co.toFixed(1)} bei ${l.nco} gemeinsam bewerteten</div>` : ''}`).join('')}
      <p class="hint" style="margin-top:6px">Ein Team kann auch einfach stärker sein. Aussagekräftig ist vor allem die Abweichung zu Co-Trainern.</p></div></div></div>`;
}
/* Netzdiagramm: Spieler/in (rot) gegen Team-Schnitt (blau) und letztes Halbjahr (grau gestrichelt) */
const BW_NETZ = {mot: 'Motivation', verh: 'Verhalten', team: 'Teamfähigkeit', athl: 'Athletik', fussb: 'Fussball', eltern: 'Eltern', werte: 'Vereinswerte'};
function bwNetz(kr, w, note, ts, v, p){
  const W = 340, H = 250, cx = W / 2, cy = H / 2 + 14, R = 84, n = kr.length;
  const pt = (i, val) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * val / 5; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const poly = (vals, cls) => `<polygon points="${vals.map((x, i) => pt(i, x).map(z => z.toFixed(1)).join(',')).join(' ')}" class="${cls}"/>`;
  const hatT = kr.every(k => ts[k.key] != null), hatV = !!v && kr.every(k => v.werte?.[k.key] != null);
  let s = `<svg class="bwsvg bwnetz" viewBox="0 0 ${W} ${H}" role="img" aria-label="Profil im Vergleich zum Team">`;
  [1, 2, 3, 4, 5].forEach(l => { s += poly(kr.map(() => l), 'g'); });
  kr.forEach((k, i) => { const [x, y] = pt(i, 5), [lx, ly] = pt(i, 6.2); s += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="g"/><text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${Math.abs(lx - cx) < 8 ? 'middle' : lx < cx ? 'end' : 'start'}">${BW_NETZ[k.key] || k.label}</text>`; });
  if (hatV) s += poly(kr.map(k => +v.werte[k.key]), 'nv');
  if (hatT) s += poly(kr.map(k => ts[k.key]), 'nt');
  s += poly(kr.map(k => w[k.key]), 'np');
  s += `<text x="4" y="14" class="lp">■ ${esc(p.vorname || 'Spieler/in')} ${note.toFixed(1)}</text>${hatT ? `<text x="4" y="30" class="lt">■ Team-Ø ${ts.note.toFixed(1)}</text>` : ''}${hatV ? `<text x="4" y="${hatT ? 46 : 30}" class="lv">┅ letztes Halbjahr ${(+v.note).toFixed(1)}</text>` : ''}</svg>`;
  return s;
}
/* Spieler aus dem Club Corner Mitgliederverzeichnis: nur PersonID, Name, Vorname, Geburtsmonat und Team. Alles andere wird im Browser verworfen. */
function bwTeamRaten(cc){
  const s = String(cc || '');
  const r = [[/Jun\.?\s*G\b/i, 'G'], [/Jun\.?\s*F\b/i, 'F'], [/Jun\.?\s*E\b/i, 'E'], [/Jun\.?\s*D-?7/i, 'D7'], [/FF-?11/i, 'FF11'], [/FF-?14/i, 'FF14'], [/Jun\.?\s*D-?9\s*(P\b|Prom)/i, 'D-Prom'], [/Jun\.?\s*D-?9/i, 'D9b']];
  const hit = r.find(([re]) => re.test(s)); return hit && bwArt(hit[1]) ? hit[1] : '';
}
function bwSetup(){
  const cur = bwCfg().teams || BW_STD;
  dialog('Welche Teams werden bewertet?', `<p class="hint">Pro Team: nicht bewerten, mit den Gewichten G–E (alle 7 Kriterien) oder mit den Gewichten D–A (ohne Eltern und Vereinswerte).</p>
    <div class="tw" style="max-height:420px"><table><tbody>${D.teams.filter(t => t.aktiv !== false).map(t => `<tr><td>${esc(t.name)}</td><td>${fs('bw_' + t.id, '', cur[t.id] || '', [['', 'nicht bewerten'], ['GE', BW_ART.GE], ['DA', BW_ART.DA]])}</td></tr>`).join('')}</tbody></table></div>`, null, (rv, f) => {
    const teams = {}; Object.entries(f).forEach(([k, v]) => { if (k.startsWith('bw_') && v) teams[k.slice(3)] = v; });
    D.einstellungen.bewertung = {...bwCfg(), teams}; persist(); bwRender(); toast('Gespeichert');
  });
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-bw]'); if (!el || !$('#bwBox')?.contains(el)) return;
  const a = el.dataset.bw;
  if (a === 'open') bwOeffnen(el.dataset.id); else if (a === 'profil') bwProfil(el.dataset.id); else if (a === 'teamWahl') { ui.bwTeam = el.dataset.id; bwRender(); } else if (a === 'setup') bwSetup();
  else if (a === 'tab') { ui.bwTab = el.dataset.id; bwRender(); } else if (a === 'twJa' || a === 'twNein') twDialog(el.dataset.id, a === 'twJa'); else if (a === 'twKontakt') twKontakt(el.dataset.id); else if (a === 'trJa' || a === 'trNein') trDialog(el.dataset.id, a === 'trJa'); else if (a === 'trWeg') trWeg(el.dataset.id); else if (a === 'twDatei') twDatei(); else if (a === 'twAuf') { ui.twAuf = true; bwRender(); } else if (a === 'smLaden') smLaden();
});
document.addEventListener('change', e => {
  const el = e.target.closest('select[data-bw]'); if (!el || !$('#bwBox')?.contains(el)) return;
  const k = {twJg: 'twJg', twQ: 'twQ', twRJg: 'twRJg', per: 'bwPer', team: 'bwTeam', jg: 'bwJg', sort: 'bwSort'}[el.dataset.bw]; if (k) { ui[k] = el.value; bwRender(); }
});
document.addEventListener('change', e => {
  if (e.target.dataset?.bw !== 'twPl') return; const n = Math.max(1, Math.min(99, parseInt(e.target.value) || 22)); (ui.twPl ||= {})[ui.twRJg] = n;
  if (istAdmin() && !src.vorschau) { D.einstellungen.bewertung = {...bwCfg(), plaetze: {...bwCfg().plaetze, [ui.twRJg]: n}}; persist(); } bwRender();
});
document.addEventListener('input', e => { if (e.target.id === 'maSuche') { (ui.ma ||= {}).q = e.target.value; const p = e.target.selectionStart; render(); const i = $('#maSuche'); if (i) { i.focus(); i.setSelectionRange(p, p); } } });
document.addEventListener('input', e => { if (e.target.id === 'smSuche') { ui.smSuche = e.target.value; const p = e.target.selectionStart; render(); const i = $('#smSuche'); if (i) { i.focus(); i.setSelectionRange(p, p); } } });
document.addEventListener('input', e => { if (e.target.id === 'bwQ') { ui.bwQ = e.target.value; const p = e.target.selectionStart; bwRender(); const i = $('#bwQ'); if (i) { i.focus(); i.setSelectionRange(p, p); } } });
/* Verwaltbare Auswahllisten (Einstellungen): Bereiche der Funktionen, Kategorien der Teams */
const LISTEN = {bereiche: {label: 'Bereiche (Funktionen)', used: () => D.funktionen.map(f => f.bereich)}, kategorien: {label: 'Kategorien (Teams)', used: () => D.teams.map(t => t.kategorie)}};
function liste(key){
  const own = Array.isArray(D.einstellungen[key]) ? D.einstellungen[key] : null;
  const used = [...new Set(LISTEN[key].used().filter(Boolean))];
  return own ? own : key === 'kategorien' ? used : used.sort((a, b) => a.localeCompare(b, 'de'));
}
const listSel = (name, label, key, val) => fs(name, label, val || '', [['', '– wählen –']].concat([...new Set(liste(key).concat(val ? [val] : []))].map(x => [x, x])));
const ccSpalte = p => p && (p.ccId || p.ccRollen) ? `<span class="muted ccc" onclick="event.stopPropagation();this.classList.toggle('auf')" title="${esc((p.ccRollen || '').split('; ').join('\n'))}">${esc(p.ccRollen || 'verknüpft')}</span>` : '<span class="muted">–</span>';
