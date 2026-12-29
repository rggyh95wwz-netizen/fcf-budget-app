"use strict";
/* ===== Mitgliederbeiträge: Beträge einstellen, Liste pro Spieler/in, Datei für Club Corner (Reiter in «Mitglieder») =====
   Beitrag = Grundbetrag der Gruppe + Zuschlag Trainings pro Woche + Zuschlag Spiele/Turniere.
   Beträge pro Saison in einstellungen.beitraege[saisonId] = {g, t, s, team: {teamId: {t, s}}}. Ohne Eintrag gilt BT_STD (ergibt die Ansätze aus dem Anmeldeformular).
   Trainings und Spiele kommen aus den Eckdaten des Teams, hier pro Team übersteuerbar.
   Funktionär/innen (Rolle in Club Corner) zahlen nichts. Trainer/innen zahlen nur, wenn sie selber spielen, und zwar für das Team, in dem sie spielen.
   Periode: 1. August bis 31. Juli. Wer später eintritt, zahlt anteilig nach Tagen ab Eintritt, gerundet auf ganze Franken.
   Ausnahmen pro Person und Saison (Art, Trainings, Spiele, Eintritt, nicht auf die Liste) stehen in der Tabelle beitrag_person, nie in einstellungen: die lesen auch Trainer. */
const BT_STD = {g: {jugend: 100, aktive: 150, senioren: 200}, t: {1: 100, 2: 250, 3: 250}, s: {mit: 100, ohne: 0}};
const BT_GRUPPE = {jugend: 'Kinder und Jugend', aktive: 'Aktive', senioren: 'Senioren'};
const btSaison = s => D.einstellungen.beitraege?.[s.id] || {};
const btWert = (s, a, k) => { const v = btSaison(s)[a]?.[k]; return isSet(v) ? num(v) : BT_STD[a][k]; };
const btGruppe = t => t.kategorie === 'Senioren' ? 'senioren' : t.kategorie === 'Herren' || /^Frauen/.test(t.name) ? 'aktive' : ['Kinderfussball', 'Junioren'].includes(t.kategorie) || /^Juniorinnen/.test(t.name) ? 'jugend' : '';
function btTeam(s, t){
  const e = s.teamEckdaten[t.id] || {}, u = btSaison(s).team?.[t.id] || {}, g = btGruppe(t), n = num(e.trainingsProWoche);
  const tr = u.t || (n > 0 ? Math.min(3, Math.max(1, Math.round(n))) : 0), sp = u.s || (['meisterschaft', 'testspiele', 'turniere', 'turniereMannschaft'].some(k => num(e[k]) > 0) ? 'mit' : 'ohne');
  return {t, g, tr, sp, betrag: g && tr ? btWert(s, 'g', g) + btWert(s, 't', tr) + btWert(s, 's', sp) : null};
}
/* Anteil der Periode ab Eintritt. Ohne Datum oder Eintritt vor der Periode: ganzer Beitrag, Eintritt nach der Periode: 0. */
const btJahr = iso => +iso.slice(0, 4) - (iso.slice(5, 7) < '08' ? 1 : 0);
function btAnteil(jahr, iso, betrag){
  const von = Date.UTC(jahr, 7, 1), bis = Date.UTC(jahr + 1, 7, 1), total = Math.round((bis - von) / 864e5), e = iso ? Date.parse(iso + 'T00:00:00Z') : NaN;
  const tage = isNaN(e) ? total : Math.min(total, Math.max(0, Math.round((bis - e) / 864e5)));
  return {tage, total, teil: tage < total, betrag: betrag === null ? null : Math.round(betrag * tage / total)};
}
/* Ausnahmen pro Person. Fehlt die Tabelle noch, gelten sie nur bis zum Neuladen. */
const BT_ART = {'': 'wie Team', verletzt: 'Langzeit verletzt', leistung: 'Leistungsteam', eigen: 'eigene Einstellung'};
const btKey = (s, id) => s.id + '|' + id, btP = (s, id) => ui.btPers?.[btKey(s, id)] || {};
function btPSetzen(s, id, felder){
  const k = btKey(s, id), alt = ui.btPers[k], n = {art: '', trainings: null, spiele: null, eintritt: null, weg: false, ...alt, ...felder, saisonId: s.id, ccId: String(id)};
  if (n.art !== 'eigen') n.trainings = n.spiele = null;
  const leer = !n.art && !n.eintritt && !n.weg; if (leer) delete ui.btPers[k]; else ui.btPers[k] = n;
  render(); if (ui.btPFehlt) return;
  const q = `beitrag_person?saisonId=eq.${encodeURIComponent(s.id)}&ccId=eq.${encodeURIComponent(id)}`;
  ui.btQ = (ui.btQ || Promise.resolve()).then(() => leer ? sb(q, {method: 'DELETE', headers: {Prefer: 'return=minimal'}}) : sbUpsert('beitrag_person', [{...n, geaendertAm: new Date().toISOString(), geaendertVon: src.user}], ['saisonId', 'ccId']))
    .catch(e => { toast('Nicht gespeichert: ' + e.message); ui.btEin = null; if (ui.view === 'mitglieder' && ui.mgTab === 'beitraege') render(); });   // neu laden zeigt den gespeicherten Stand
}
/* Beitrag einer Person: Team als Basis, darüber die Ausnahme. Ohne Team (spielt anderswo) kommt die Gruppe bei einer Ausnahme aus dem Jahrgang. */
function btPersonBetrag(s, b, p, m){
  const alter = +String(s.id).slice(0, 4) - mgJahr(m.geburtstag), g = b?.g || (p.art && +mgJahr(m.geburtstag) ? (alter < 20 ? 'jugend' : 'aktive') : '');
  if (['verletzt', 'leistung'].includes(p.art)) return {g, tr: 0, sp: '', betrag: g ? btWert(s, 'g', g) : null};
  if (p.art !== 'eigen') return {g, tr: b?.tr || 0, sp: b?.sp || '', betrag: b ? b.betrag : null};
  const tr = p.trainings || b?.tr || 0, sp = p.spiele || b?.sp || 'ohne';
  return {g, tr, sp, betrag: g && tr ? btWert(s, 'g', g) + btWert(s, 't', tr) + btWert(s, 's', sp) : null};
}
const btDat = iso => iso.split('-').reverse().join('.');
const btDatOk = v => /^20\d\d-\d\d-\d\d$/.test(v);
/* Eintritt: von Hand in der Liste, sonst aus der Neuanmeldung, sonst neu im Import aus Club Corner (Näherung, darum «bitte prüfen») */
async function btEintritteLaden(){
  ui.btEin = {}; ui.btEinFehler = ''; ui.btLaed = true;
  try { await ui.btQ; const n = {}; for (let o = 0; ; o += 1000) { const l = await sb('beitrag_person?select=*&order=saisonId,ccId', {headers: {Range: `${o}-${o + 999}`, 'Range-Unit': 'items'}}); l.forEach(x => { n[x.saisonId + '|' + x.ccId] = x; }); if (l.length < 1000) break; } ui.btPers = n; ui.btPFehlt = ''; }
  catch(e){ ui.btPers ||= {}; ui.btPFehlt = e.message || 'Fehler'; }
  try { (await sb('anmeldungen?select=ccNr,eintritt:daten->>eintritt')).forEach(a => { const e = a.eintritt || a.daten?.eintritt; if (a.ccNr && e) ui.btEin[String(a.ccNr).trim()] = e; }); }
  catch(e){ ui.btEinFehler = e.message; }
  ui.btLaed = false;
  if (ui.view === 'mitglieder' && ui.mgTab === 'beitraege') render();
}
function btEintritt(s, m, basis){
  const id = String(m.ccId), hand = btP(s, id).eintritt; if (hand) return [hand, ''];
  if (ui.btEin?.[id]) return [ui.btEin[id], ''];
  const spaeter = x => x && new Date(x) - new Date(basis) > 864e5, z = spaeter(m.erstImport) ? m.erstImport : spaeter(m.spielerSeit) ? m.spielerSeit : '';
  return z ? [ppIso(new Date(z)), 'Eintritt aus dem Import'] : ['', ''];
}
/* Teams, in denen eine Trainerin oder ein Trainer selber spielt: ohne die Teams, die sie trainieren. In Club Corner stehen beide Arten zusammen.
   Bleibt nur das trainierte Team: Erwachsenenteam = spielt dort mit, Juniorenteam = spielt nur, wer im Alter der Junioren ist. */
function btSpieltIn(alle, m, trainiert, jahr){
  const gross = alle.filter(x => x.g !== 'jugend'), jung = !(jahr - mgJahr(m.geburtstag) > 21), l = jung ? alle : gross, ohne = l.filter(x => !trainiert.has(x.t.id));
  return ohne.length ? ohne : l;
}
/* Eine Zeile pro Spieler/in. Mehrere Teams: der höchste Beitrag, einmal. */
function btZeilen(s){
  const jahr = +String(s.id).slice(0, 4), T = new Map(), basis = mgBasis(ui.mgRows || []), pcc = new Map(D.personen.filter(p => p.ccId).map(p => [p.id, String(p.ccId)])), tr = new Map();
  s.zuordnungen.forEach(z => { const c = pcc.get(z.personId); if (c && z.teamId) (tr.get(c) || tr.set(c, new Set()).get(c)).add(z.teamId); });
  const team = id => { if (!T.has(id)) T.set(id, idx.t[id] ? btTeam(s, idx.t[id]) : null); return T.get(id); };
  return (ui.mgRows || []).filter(m => m.aktiv && m.spieler).map(m => {
    const inCC = (m.appTeams?.length ? m.appTeams : mgAppTeams(m.teams)).map(team).filter(x => x && x.g), alle = m.trainer ? btSpieltIn(inCC, m, tr.get(String(m.ccId)) || new Set(), jahr) : inCC, b = [...alle].sort((x, y) => num(y.betrag) - num(x.betrag))[0], p = [];
    const frei = m.funktionaer ? 'Funktionär/in' : m.trainer && inCC.length && !alle.length ? 'Trainer/in, spielt nicht selber' : '';
    if (frei) return {m, b, per: {}, x: null, frei, voll: 0, betrag: 0, ein: '', a: null, p};
    const per = btP(s, m.ccId), x = btPersonBetrag(s, b, per, m), [ein, woher] = btEintritt(s, m, basis), a = btAnteil(jahr, ein, x.betrag);
    if (!per.art && anderswo(m)) p.push(['spielt anderswo', anderswo(m).art, anderswo(m).verein].filter(Boolean).join(', '));
    if (!b && !per.art) p.push('ohne Team'); else if (x.betrag === null) p.push('Trainings pro Woche fehlen beim Team');
    if (alle.length > 1) p.push('mehrere Teams: ' + alle.map(x => x.t.name).join(', '));
    if (woher && a.teil) p.push(woher); if (!a.tage) p.push('Eintritt erst nach dieser Periode');
    if (m.trainer) p.push('auch Trainer/in' + (inCC.length > alle.length ? ', in Club Corner auch bei ' + inCC.filter(x => !alle.includes(x)).map(x => x.t.name).join(', ') : ''));
    if (m.schiri) p.push('auch Schiedsrichter/in');
    if (b?.g === 'jugend' && +mgJahr(m.geburtstag) && jahr - mgJahr(m.geburtstag) > 21) p.push('Alter passt nicht zum Team');
    return {m, b, per, x, frei, voll: x.betrag, betrag: a.betrag, ein, a, p};
  });
}
/* Neuanmeldung: Eintritt eintragen, Knopf rechnet den Beitrag bis zum nächsten 1. August */
function btAnmBlock(a){
  const d = a.daten || {}, ein = d.eintritt || '', jahr = ein ? btJahr(ein) : 0;
  let txt = 'Rechnet vom Eintritt bis zur neuen Rechnungsperiode am 1. August.';
  if (ein) { const s = D.saisons.find(x => +String(x.id).slice(0, 4) === jahr), t = a.teamId && idx.t[a.teamId], b = s && t ? btTeam(s, t).betrag : null, x = btAnteil(jahr, ein, b);
    txt = !t ? 'Eintritt gespeichert. Der Betrag folgt, sobald ein Team bekannt ist: siehe Mitglieder › Beiträge.' : b === null ? 'Eintritt gespeichert. Für dieses Team fehlen in dieser Saison die Angaben, darum gibt es noch keinen Betrag.'
      : `<b style="font-size:17px;color:var(--text)">CHF ${chf0(x.betrag)}</b><br>${btDat(ein)} bis 31.07.${jahr + 1}: ${x.tage} von ${x.total} Tagen, ganzes Jahr CHF ${chf0(b)}`; }
  return `<h3>Mitgliederbeitrag</h3><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><label>Eintritt<br><input type="date" id="btAnmEin" value="${esc(ein || ppIso(new Date()))}"></label><button type="button" class="btn pri" data-ab="beitrag">Beitrag berechnen</button></div><p class="hint" id="btAnmTxt">${txt}</p>`;
}
async function btAnmRechnen(a){
  const v = $('#btAnmEin').value; if (!btDatOk(v)) return toast('Bitte das Datum des Eintritts eingeben');
  const alt = a.daten; try { await anmPatch(a, {daten: {...(a.daten || {}), eintritt: v}, status: a.status}); } catch(e){ a.daten = alt; return toast('Nicht gespeichert: ' + e.message); }
  ui.btEin = null; const el = $('#anmBtr'); if (el) el.innerHTML = btAnmBlock(a);
}
const btDrauf = z => num(z.betrag) > 0 && !z.per.weg;
const btExport = s => btZeilen(s).filter(btDrauf);
const btText = (s, x) => `Mitgliederbeitrag ${s.name.replace(/^Saison /, '')}${x.a.teil ? `, anteilig ab ${btDat(x.ein)}` : ''}`;
const btFr = n => 'CHF ' + chf0(n);
function btReiter(){
  if (!ui.btEin) btEintritteLaden();
  if (ui.btLaed) return '<div class="card"><p class="muted">Lade …</p></div>';
  const s = S(), z = btZeilen(s), f = ui.btF || '', ok = z.filter(btDrauf), summe = ok.reduce((a, x) => a + x.betrag, 0), pr = z.filter(x => x.p.length).length, fr = z.filter(x => x.frei).length, at = z.filter(x => x.a?.teil).length, au = z.filter(x => x.per.art || x.per.weg).length;
  const feld = (a, k, l) => `<label class="btf"><span>${esc(l)}</span><input type="number" min="0" step="10" inputmode="numeric" data-bt="${a}" data-k="${k}" value="${btWert(s, a, k)}"></label>`;
  const karte = (t, h, i) => `<div class="card"><h3 style="margin:0">${t}</h3><p class="hint" style="margin:2px 0 8px">${h}</p>${i}</div>`;
  const teams = D.teams.filter(t => t.aktiv !== false && btGruppe(t)).map(t => ({...btTeam(s, t), n: z.filter(x => x.b?.t.id === t.id).length})).filter(x => x.n);
  const kpi = (l, v, i) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${i}</div></div>`;
  const zeig = z.filter(x => !f || (f === 'pruefen' ? x.p.length : f === 'frei' ? x.frei : f === 'anteil' ? x.a?.teil : f === 'ausnahme' ? x.per.art || x.per.weg : x.b?.t.id === f));
  return `<div class="btk">${karte('1. Grundbetrag', 'Pro Jahr', Object.entries(BT_GRUPPE).map(([k, l]) => feld('g', k, l)).join(''))}
      ${karte('2. Trainings pro Woche', 'Zuschlag', feld('t', 1, '1 Training') + feld('t', 2, '2 Trainings') + feld('t', 3, '3 Trainings'))}
      ${karte('3. Spiele und Turniere', 'Zuschlag', feld('s', 'mit', 'mit') + feld('s', 'ohne', 'ohne'))}</div>
    <div class="kpis">${kpi('Auf der Liste', ok.length, `von ${z.length}, ${fr} zahlen nichts (Funktionäre, Trainer)`)}${kpi('Total', btFr(summe), esc(s.name))}${kpi('Bitte prüfen', pr, 'Trainer, mehrere Teams, Eintritt, Alter')}</div>
    <div class="card"><h2 style="margin-top:0">Beitrag pro Team <small>Basis für alle im Team</small></h2><div class="tw"><table><thead><tr><th>Team</th><th>Gruppe</th><th>Trainings</th><th>Spiele, Turniere</th><th class="n">Spieler</th><th class="n">Beitrag</th></tr></thead><tbody>
      ${teams.map(x => `<tr><td>${esc(x.t.name)}</td><td>${BT_GRUPPE[x.g]}</td><td><select data-btt="t" data-k="${esc(x.t.id)}" aria-label="Trainings ${esc(x.t.name)}">${x.tr ? '' : '<option value="">fehlt</option>'}${[1, 2, 3].map(n => `<option ${n === x.tr ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
        <td><select data-btt="s" data-k="${esc(x.t.id)}" aria-label="Spiele ${esc(x.t.name)}">${['mit', 'ohne'].map(n => `<option ${n === x.sp ? 'selected' : ''}>${n}</option>`).join('')}</select></td><td class="n">${x.n}</td><td class="n"><b>${x.betrag === null ? '–' : chf0(x.betrag)}</b></td></tr>`).join('')}</tbody></table></div>
      <p class="hint">Trainings und Spiele kommen aus den Eckdaten des Teams in der Budget-Matrix. Was du hier änderst, gilt für alle im Team, aber nur für die Beiträge. Einzelne Personen stellst du unten in der Liste ein. Die Beträge im Anmeldeformular ändern sich dadurch nicht.</p></div>
    <div class="card"><div class="toolbar" style="flex-wrap:wrap"><h2 style="margin:0;flex:1">Liste für Club Corner</h2>
      <select id="btFilter" aria-label="Filter"><option value="">Alle (${z.length})</option><option value="pruefen" ${f === 'pruefen' ? 'selected' : ''}>Bitte prüfen (${pr})</option><option value="ausnahme" ${f === 'ausnahme' ? 'selected' : ''}>Ausnahmen (${au})</option><option value="anteil" ${f === 'anteil' ? 'selected' : ''}>Anteilig (${at})</option><option value="frei" ${f === 'frei' ? 'selected' : ''}>Zahlt nichts (${fr})</option>${teams.map(x => `<option value="${esc(x.t.id)}" ${f === x.t.id ? 'selected' : ''}>${esc(x.t.name)} (${x.n})</option>`).join('')}</select>
      <button class="btn" data-act="btExcel">⇩ Excel zum Prüfen</button><button class="btn pri" data-act="btCsv">⇩ CSV für Club Corner</button></div>
      ${ui.btPFehlt ? '<div class="notice">Ausnahmen pro Person können gerade nicht gespeichert werden. Was du in der Liste änderst, gilt nur, bis du die App neu lädst.</div>' : ''}
      ${ui.btEinFehler ? `<div class="notice">Die Eintritte aus den Neuanmeldungen konnten nicht geladen werden (${esc(ui.btEinFehler)}). Neue Mitglieder stehen darum vielleicht mit dem ganzen Beitrag da.</div>` : ''}
      <p class="hint">Rechnungsperiode 1. August bis 31. Juli. Mit einem Eintritt nach dem 1. August rechnet die App anteilig nach Tagen. Das Datum kommt aus der Neuanmeldung, du kannst es hier ändern. Unter «Einstellung» weicht eine Person von ihrem Team ab. Haken weg = kommt nicht in die Dateien.</p>
      <div class="tw" style="max-height:65vh"><table><thead><tr><th></th><th>PersonID</th><th>Name</th><th>Geburtsdatum</th><th>Team</th><th>Einstellung</th><th>Eintritt</th><th class="n">Beitrag</th><th>Bitte prüfen</th></tr></thead><tbody>
      ${zeig.map(x => { const id = String(x.m.ccId), da = num(x.betrag) > 0; return `<tr${x.per.weg ? ' class="muted"' : ''}><td><input type="checkbox" class="azcb" data-btweg="${esc(id)}" aria-label="${esc(x.m.nachname)} ${esc(x.m.vorname)} auf die Liste" ${da && !x.per.weg ? 'checked' : ''} ${da ? '' : 'disabled'}></td><td>${esc(id)}</td><td><b>${esc(x.m.nachname)}</b> ${esc(x.m.vorname)}</td><td>${mgGebTxt(x.m.geburtstag)}</td><td>${esc(x.b?.t.name || '')}</td><td>${x.frei ? '' : `<select data-btp="art" data-k="${esc(id)}" style="max-width:165px" aria-label="Einstellung ${esc(x.m.nachname)} ${esc(x.m.vorname)}">${Object.entries(BT_ART).map(([k, l]) => `<option value="${k}" ${k === (x.per.art || '') ? 'selected' : ''}>${l}</option>`).join('')}</select>${x.per.art === 'eigen' ? `<div style="display:flex;gap:6px;margin-top:6px"><select data-btp="trainings" data-k="${esc(id)}" aria-label="Trainings">${x.x.tr ? '' : '<option value="">Trainings?</option>'}${[1, 2, 3].map(n => `<option value="${n}" ${n === x.x.tr ? 'selected' : ''}>${n} Tr.</option>`).join('')}</select><select data-btp="spiele" data-k="${esc(id)}" aria-label="Spiele">${['mit', 'ohne'].map(n => `<option value="${n}" ${n === x.x.sp ? 'selected' : ''}>${n === 'mit' ? 'mit Spielen' : 'ohne Spiele'}</option>`).join('')}</select></div>` : ''}`}</td><td>${x.frei ? '' : `<input type="date" data-btein="${esc(id)}" value="${esc(x.ein)}" aria-label="Eintritt ${esc(x.m.nachname)} ${esc(x.m.vorname)}">`}</td><td class="n">${x.betrag === null ? '–' : chf0(x.betrag)}${x.a?.teil && x.voll !== null ? `<br><small class="hint">von ${chf0(x.voll)}</small>` : ''}${['verletzt', 'leistung'].includes(x.per.art) ? '<br><small class="hint">Grundbetrag</small>' : ''}</td><td style="white-space:normal">${x.frei ? `<span class="muted">${x.frei}, zahlt nichts</span>` : esc(x.p.join(', '))}</td></tr>`; }).join('') || '<tr><td colspan="9" class="muted">Niemand in dieser Auswahl</td></tr>'}</tbody></table></div></div>`;
}
function btCsv(){
  const s = S(), z = btExport(s); if (!z.length) return toast('Niemand auf der Liste');
  const q = v => { const t = String(v ?? ''); return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const zeilen = [['PersonID', 'Name', 'Vorname', 'Geburtsdatum', 'Team', 'Betrag', 'Text'], ...z.map(x => [x.m.ccId, x.m.nachname, x.m.vorname, mgGebTxt(x.m.geburtstag), x.b?.t.name || '', x.betrag.toFixed(2), btText(s, x)])];
  download(`Mitgliederbeitraege_${s.id}.csv`, '\ufeff' + zeilen.map(r => r.map(q).join(';')).join('\r\n') + '\r\n', 'text/csv');
  toast(`${z.length} Personen, ${btFr(z.reduce((a, x) => a + x.betrag, 0))}`);
}
async function btExcel(){
  const s = S(), z = btExport(s); if (!z.length) return toast('Niemand auf der Liste');
  try { xlLib ||= gsLadeJs('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', () => window.ExcelJS).catch(e => { xlLib = null; throw e; }); await xlLib; } catch(e){ return toast('Excel konnte nicht geladen werden'); }
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Beiträge', {views: [{state: 'frozen', ySplit: 1}]});
  ws.columns = [['PersonID', 11], ['Name', 22], ['Vorname', 22], ['Geburtsdatum', 14], ['Team', 32], ['Gruppe', 18], ['Trainings', 10], ['Spiele, Turniere', 15], ['Grundbetrag', 12], ['Zuschlag Trainings', 17], ['Zuschlag Spiele', 15], ['Jahresbeitrag', 13], ['Eintritt', 12], ['Tage', 8], ['Betrag', 10], ['Bitte prüfen', 50]].map(([header, width]) => ({header, width}));
  z.forEach((x, i) => ws.addRow([String(x.m.ccId), x.m.nachname, x.m.vorname, smGeb(x.m.geburtstag), x.b?.t.name || '', BT_GRUPPE[x.x.g], x.x.tr || '', x.x.sp, btWert(s, 'g', x.x.g), x.x.tr ? btWert(s, 't', x.x.tr) : 0, x.x.sp ? btWert(s, 's', x.x.sp) : 0, {formula: `SUM(I${i + 2}:K${i + 2})`, result: x.voll}, x.ein ? btDat(x.ein) : '', x.a.tage, {formula: `ROUND(L${i + 2}*N${i + 2}/${x.a.total},0)`, result: x.betrag}, [x.per.art && (x.per.art === 'eigen' ? 'eigene Einstellung' : 'nur Grundbetrag'), ...x.p].filter(Boolean).join(', ')]));
  ws.getRow(1).font = {bold: true}; ws.getColumn(4).numFmt = 'dd.mm.yyyy'; ws.autoFilter = {from: 'A1', to: 'P1'};
  ws.addRow([]); const n = z.length + 1, t = ws.addRow(['Total', '', '', '', '', '', '', '', '', '', '', '', '', '', {formula: `SUM(O2:O${n})`, result: z.reduce((a, x) => a + x.betrag, 0)}]); t.font = {bold: true};
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download = `Mitgliederbeitraege_${s.id}_pruefen.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset || {}; if (ui.view !== 'mitglieder' || ui.mgTab !== 'beitraege' || !mgDarf()) return;
  if (t.id === 'btFilter') { ui.btF = t.value; return render(); }
  if (d.btein) { if (t.value && !btDatOk(t.value)) return; return btPSetzen(S(), d.btein, {eintritt: t.value || null}); }
  if (d.btp) return btPSetzen(S(), d.k, {[d.btp]: d.btp === 'trainings' ? +t.value || null : t.value});
  if (d.btweg) return btPSetzen(S(), d.btweg, {weg: !t.checked});
  if (!d.bt && !d.btt) return;
  const s = S(), alle = D.einstellungen.beitraege ||= {}, b = alle[s.id] ||= {};
  if (d.bt) { if (t.value === '' || !(+t.value >= 0)) { toast('Bitte einen Betrag ab 0 eingeben'); return render(); } (b[d.bt] ||= {})[d.k] = +t.value; }
  else { const u = (b.team ||= {})[d.k] ||= {}; u[d.btt] = d.btt === 't' ? +t.value : t.value; }
  persist(); render();
});
