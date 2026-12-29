"use strict";
/* ===== Mitgliederbeiträge: Beträge einstellen, Liste pro Spieler/in, Datei für Club Corner (Reiter in «Mitglieder») =====
   Beitrag = Grundbetrag der Gruppe + Zuschlag Trainings pro Woche + Zuschlag Spiele/Turniere.
   Beträge pro Saison in einstellungen.beitraege[saisonId] = {g, t, s, team: {teamId: {t, s}}}. Ohne Eintrag gilt BT_STD (ergibt die Ansätze aus dem Anmeldeformular).
   Trainings und Spiele kommen aus den Eckdaten des Teams, hier pro Team übersteuerbar.
   Angaben zu einzelnen Personen (nicht verrechnen) werden nie gespeichert: einstellungen lesen auch Trainer. */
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
/* Eine Zeile pro Spieler/in. Mehrere Teams: der höchste Beitrag, einmal. Wer Trainer ist und in einem Erwachsenenteam steht, zahlt nie nach dem Juniorenteam, das er trainiert. */
function btZeilen(s){
  const jahr = +String(s.id).slice(0, 4), T = new Map();
  const team = id => { if (!T.has(id)) T.set(id, idx.t[id] ? btTeam(s, idx.t[id]) : null); return T.get(id); };
  return (ui.mgRows || []).filter(m => m.aktiv && m.spieler).map(m => {
    const alle = (m.appTeams?.length ? m.appTeams : mgAppTeams(m.teams)).map(team).filter(x => x && x.g), gross = alle.filter(x => x.g !== 'jugend');
    const l = (m.trainer || m.funktionaer) && gross.length ? gross : alle, b = [...l].sort((x, y) => num(y.betrag) - num(x.betrag))[0], p = [];
    if (!b) p.push('ohne Team'); else if (b.betrag === null) p.push('Trainings pro Woche fehlen beim Team');
    if (alle.length > 1) p.push('mehrere Teams: ' + alle.map(x => x.t.name).join(', '));
    if (m.trainer) p.push('auch Trainer/in'); if (m.funktionaer) p.push('auch Funktionär/in'); if (m.schiri) p.push('auch Schiedsrichter/in');
    if (b?.g === 'jugend' && +mgJahr(m.geburtstag) && jahr - mgJahr(m.geburtstag) > 21) p.push('Alter passt nicht zum Team');
    return {m, b, betrag: b ? b.betrag : null, p};
  });
}
const btWeg = () => ui.btWeg ||= new Set();
const btExport = s => btZeilen(s).filter(z => num(z.betrag) > 0 && !btWeg().has(String(z.m.ccId)));
const btText = s => `Mitgliederbeitrag ${s.name.replace(/^Saison /, '')}`;
const btFr = n => 'CHF ' + chf0(n);
function btReiter(){
  const s = S(), z = btZeilen(s), f = ui.btF || '', ok = z.filter(x => num(x.betrag) > 0 && !btWeg().has(String(x.m.ccId))), summe = ok.reduce((a, x) => a + x.betrag, 0), pr = z.filter(x => x.p.length).length;
  const feld = (a, k, l) => `<label class="btf"><span>${esc(l)}</span><input type="number" min="0" step="10" inputmode="numeric" data-bt="${a}" data-k="${k}" value="${btWert(s, a, k)}"></label>`;
  const karte = (t, h, i) => `<div class="card"><h3 style="margin:0">${t}</h3><p class="hint" style="margin:2px 0 8px">${h}</p>${i}</div>`;
  const teams = D.teams.filter(t => t.aktiv !== false && btGruppe(t)).map(t => ({...btTeam(s, t), n: z.filter(x => x.b?.t.id === t.id).length})).filter(x => x.n);
  const kpi = (l, v, i) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${i}</div></div>`;
  const zeig = z.filter(x => !f || (f === 'pruefen' ? x.p.length : x.b?.t.id === f));
  return `<div class="btk">${karte('1. Grundbetrag', 'Pro Jahr', Object.entries(BT_GRUPPE).map(([k, l]) => feld('g', k, l)).join(''))}
      ${karte('2. Trainings pro Woche', 'Zuschlag', feld('t', 1, '1 Training') + feld('t', 2, '2 Trainings') + feld('t', 3, '3 Trainings'))}
      ${karte('3. Spiele und Turniere', 'Zuschlag', feld('s', 'mit', 'mit') + feld('s', 'ohne', 'ohne'))}</div>
    <div class="kpis">${kpi('Auf der Liste', ok.length, `von ${z.length} Spielerinnen und Spielern`)}${kpi('Total', btFr(summe), esc(s.name))}${kpi('Bitte prüfen', pr, 'mehrere Teams, Trainer/in, Funktion, Alter')}</div>
    <div class="card"><h2 style="margin-top:0">Beitrag pro Team</h2><div class="tw"><table><thead><tr><th>Team</th><th>Gruppe</th><th>Trainings</th><th>Spiele, Turniere</th><th class="n">Spieler</th><th class="n">Beitrag</th></tr></thead><tbody>
      ${teams.map(x => `<tr><td>${esc(x.t.name)}</td><td>${BT_GRUPPE[x.g]}</td><td><select data-btt="t" data-k="${esc(x.t.id)}" aria-label="Trainings ${esc(x.t.name)}">${x.tr ? '' : '<option value="">fehlt</option>'}${[1, 2, 3].map(n => `<option ${n === x.tr ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
        <td><select data-btt="s" data-k="${esc(x.t.id)}" aria-label="Spiele ${esc(x.t.name)}">${['mit', 'ohne'].map(n => `<option ${n === x.sp ? 'selected' : ''}>${n}</option>`).join('')}</select></td><td class="n">${x.n}</td><td class="n"><b>${x.betrag === null ? '–' : chf0(x.betrag)}</b></td></tr>`).join('')}</tbody></table></div>
      <p class="hint">Trainings und Spiele kommen aus den Eckdaten des Teams in der Budget-Matrix. Was du hier änderst, gilt nur für die Beiträge. Die Beträge im Anmeldeformular ändern sich dadurch nicht.</p></div>
    <div class="card"><div class="toolbar" style="flex-wrap:wrap"><h2 style="margin:0;flex:1">Liste für Club Corner</h2>
      <select id="btFilter" aria-label="Filter"><option value="">Alle (${z.length})</option><option value="pruefen" ${f === 'pruefen' ? 'selected' : ''}>Bitte prüfen (${pr})</option>${teams.map(x => `<option value="${esc(x.t.id)}" ${f === x.t.id ? 'selected' : ''}>${esc(x.t.name)} (${x.n})</option>`).join('')}</select>
      <button class="btn" data-act="btExcel">⇩ Excel zum Prüfen</button><button class="btn pri" data-act="btCsv">⇩ CSV für Club Corner</button></div>
      <p class="hint">Haken weg = kommt nicht in die Dateien. Die Haken gelten nur, bis du die App neu lädst, und werden nicht gespeichert.</p>
      <div class="tw" style="max-height:65vh"><table><thead><tr><th></th><th>PersonID</th><th>Name</th><th>Geburtsdatum</th><th>Team</th><th class="n">Beitrag</th><th>Bitte prüfen</th></tr></thead><tbody>
      ${zeig.map(x => { const id = String(x.m.ccId), da = num(x.betrag) > 0; return `<tr${btWeg().has(id) ? ' class="muted"' : ''}><td><input type="checkbox" class="azcb" data-btweg="${esc(id)}" aria-label="${esc(x.m.nachname)} ${esc(x.m.vorname)} auf die Liste" ${da && !btWeg().has(id) ? 'checked' : ''} ${da ? '' : 'disabled'}></td><td>${esc(id)}</td><td><b>${esc(x.m.nachname)}</b> ${esc(x.m.vorname)}</td><td>${mgGebTxt(x.m.geburtstag)}</td><td>${esc(x.b?.t.name || '')}</td><td class="n">${x.betrag === null ? '–' : chf0(x.betrag)}</td><td style="white-space:normal">${esc(x.p.join(', '))}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Niemand in dieser Auswahl</td></tr>'}</tbody></table></div></div>`;
}
function btCsv(){
  const s = S(), z = btExport(s); if (!z.length) return toast('Niemand auf der Liste');
  const q = v => { const t = String(v ?? ''); return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const zeilen = [['PersonID', 'Name', 'Vorname', 'Geburtsdatum', 'Team', 'Betrag', 'Text'], ...z.map(x => [x.m.ccId, x.m.nachname, x.m.vorname, mgGebTxt(x.m.geburtstag), x.b.t.name, x.betrag.toFixed(2), btText(s)])];
  download(`Mitgliederbeitraege_${s.id}.csv`, '\ufeff' + zeilen.map(r => r.map(q).join(';')).join('\r\n') + '\r\n', 'text/csv');
  toast(`${z.length} Personen, ${btFr(z.reduce((a, x) => a + x.betrag, 0))}`);
}
async function btExcel(){
  const s = S(), z = btExport(s); if (!z.length) return toast('Niemand auf der Liste');
  try { xlLib ||= gsLadeJs('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', () => window.ExcelJS).catch(e => { xlLib = null; throw e; }); await xlLib; } catch(e){ return toast('Excel konnte nicht geladen werden'); }
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Beiträge', {views: [{state: 'frozen', ySplit: 1}]});
  ws.columns = [['PersonID', 11], ['Name', 22], ['Vorname', 22], ['Geburtsdatum', 14], ['Team', 32], ['Gruppe', 18], ['Trainings', 10], ['Spiele, Turniere', 15], ['Grundbetrag', 12], ['Zuschlag Trainings', 17], ['Zuschlag Spiele', 15], ['Betrag', 10], ['Bitte prüfen', 50]].map(([header, width]) => ({header, width}));
  z.forEach((x, i) => ws.addRow([String(x.m.ccId), x.m.nachname, x.m.vorname, smGeb(x.m.geburtstag), x.b.t.name, BT_GRUPPE[x.b.g], x.b.tr, x.b.sp, btWert(s, 'g', x.b.g), btWert(s, 't', x.b.tr), btWert(s, 's', x.b.sp), {formula: `SUM(I${i + 2}:K${i + 2})`, result: x.betrag}, x.p.join(', ')]));
  ws.getRow(1).font = {bold: true}; ws.getColumn(4).numFmt = 'dd.mm.yyyy'; ws.autoFilter = {from: 'A1', to: 'M1'};
  ws.addRow([]); const n = z.length + 1, t = ws.addRow(['Total', '', '', '', '', '', '', '', '', '', '', {formula: `SUM(L2:L${n})`, result: z.reduce((a, x) => a + x.betrag, 0)}]); t.font = {bold: true};
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download = `Mitgliederbeitraege_${s.id}_pruefen.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset || {}; if (ui.view !== 'mitglieder' || ui.mgTab !== 'beitraege' || !mgDarf()) return;
  if (t.id === 'btFilter') { ui.btF = t.value; return render(); }
  if (d.btweg) { btWeg()[t.checked ? 'delete' : 'add'](d.btweg); return render(); }
  if (!d.bt && !d.btt) return;
  const s = S(), alle = D.einstellungen.beitraege ||= {}, b = alle[s.id] ||= {};
  if (d.bt) { if (t.value === '' || !(+t.value >= 0)) { toast('Bitte einen Betrag ab 0 eingeben'); return render(); } (b[d.bt] ||= {})[d.k] = +t.value; }
  else { const u = (b.team ||= {})[d.k] ||= {}; u[d.btt] = d.btt === 't' ? +t.value : t.value; }
  persist(); render();
});
