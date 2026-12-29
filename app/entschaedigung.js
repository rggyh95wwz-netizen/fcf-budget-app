"use strict";
/* ---------- Vergleich Entschädigung mit einem früheren Halbjahr ----------
   ui.q.erVgl: '' (aus), 'vorhj' (Halbjahr davor, z. B. Vorrunde 26/27 ↔ Rückrunde 25/26) oder 'vorjahr' (gleiches Halbjahr der Saison davor).
   Beträge kommen aus abrechnung(), also auch aus Nachtrag-Belegen (Excel-Zeit). Brutto vor Ausrüstungsgutschein, wie die Spalte CHF. */
const VGL_ABS = 300, VGL_PROZ = 0.25;   // markiert, wenn mindestens CHF 300 und mindestens 25 % Abweichung
function vglRef(s, hj, art){
  const l = [...D.saisons].sort((a, b) => String(a.id).localeCompare(String(b.id))), i = l.findIndex(x => x.id === s.id), vor = i > 0 ? l[i - 1] : null;
  if (art === 'vorhj') return hj === 'H2' ? {s, hj: 'H1'} : vor ? {s: vor, hj: 'H2'} : null;
  if (art === 'vorjahr') return vor ? {s: vor, hj} : null;
  return null;
}
const vglKurz = r => `${r.hj === 'H1' ? 'VR' : 'RR'} ${String(r.s.name || r.s.id).replace(/^Saison\s*/i, '').replace(/^20(\d\d)\/(\d\d)$/, '$1/$2')}`;
const vglLang = r => `${r.hj === 'H1' ? 'Vorrunde' : 'Rückrunde'} ${String(r.s.name || r.s.id).replace(/^Saison\s*/i, '')}`;
function vglDaten(r){
  const per = new Map(), team = new Map(), pt = new Map(), add = (m, k, b) => m.set(k, (m.get(k) || 0) + b);
  const ids = new Set(r.s.zuordnungen.filter(z => z.personId).map(z => z.personId).concat(Object.keys(r.s.belege?.[r.hj] || {})));
  let total = 0;
  ids.forEach(pid => { if (!idx.p[pid]) return; const a = abrechnung(r.s, pid, r.hj);
    a.pos.forEach(x => { const tid = x.z.teamId || '', b = num(x.betrag); if (!b) return; if (tid ? !scOk(tid) : !scPersonOk(r.s, pid)) return;
      add(per, pid, b); add(team, tid, b); add(pt, pid + '@' + tid, b); total += b; }); });
  return {per, team, pt, total};
}
const vglGross = (jetzt, vor) => { const d = jetzt - vor; return Math.abs(d) >= VGL_ABS && (vor <= 0 || Math.abs(d) / vor >= VGL_PROZ); };
function vglZelle(jetzt, vor){
  const d = Math.round(jetzt - vor), g = vglGross(jetzt, vor);
  const diff = !vor && !jetzt ? '' : !vor ? `<span class="vgld neu${g ? ' hoch' : ''}" title="Damals kein Betrag">neu</span>` : `<span class="vgld${g ? (d > 0 ? ' hoch' : ' tief') : ''}" title="${g ? 'Grosse Abweichung (ab CHF ' + VGL_ABS + ' und ' + Math.round(VGL_PROZ * 100) + ' %)' : 'Abweichung'}">${d > 0 ? '+' : d < 0 ? '−' : '±'}${chf0(Math.abs(d))}</span>`;
  return `<span class="vglz"><span class="muted">${vor ? chf0(vor) : '–'}</span>${diff}</span>`;
}
V.erfassung = () => {
  const s = S(), hj = ui.hj, lt = spLeitung(), trainer = src?.kind === 'sb' && istTrainer(), ro = readOnly(), zl = zlDarf(), best = entBestDarf(), frei = entFreiDarf();
  if (ui.q.erTeam && ui.q.erPerson) ui.q.erPerson = '';   // Team gewählt: Personen-Ansicht verlassen
  const ft = ui.q.erTeam || '', fp = trainer ? '' : ui.q.erPerson || '', tab = trainer || fp ? '' : ui.erTab || '', proArt = !!ft || !!fp || trainer;
  const alle = s.zuordnungen.filter(z => z.personId && z.teamId && (trainer ? z.personId === src.personId : scOk(z.teamId)) && (!ft || z.teamId === ft) && (!fp || z.personId === fp))
    .map(z => { const rel = entRelevant(s, hj, z), st = rel ? entSt(s, hj, z) : ''; return {z, p: idx.p[z.personId], e: erf(s, hj, z.id) || {}, st, rel, betrag: ist(s, z, hj), zu: !lt && (st === 'freigegeben' || st === 'ausbezahlt')}; })
    .filter(r => r.p && match('er', pname(r.p), tname(r.z.teamId), r.z.rolle || fname(r.z.funktionId)));
  const rel = alle.filter(r => r.rel), KS = ['fehlt', ...ENT_STUFEN], sum = l => l.reduce((a, r) => a + r.betrag, 0);
  const sicht = alle.filter(r => tab ? r.st === tab : proArt || r.rel);
  /* 2.0: Die Leitung erfasst auf der Team-Seite. Hier prüft sie, Eingabefelder fremder Zeilen nur mit «Korrekturen» offen. */
  const darf = r => !ro && !r.zu && (r.z.personId === src?.personId || (lt && kor)), pzDarf = !ro && lt;
  const inp = (r, f, w = 70, type = 'number') => `<input type="${type}" ${type === 'number' ? 'step="any" inputmode="decimal"' : ''} style="width:${w}px" data-erf="${r.z.id}" data-f="${f}" value="${esc(r.e[f] ?? '')}" aria-label="${esc(f)}"${darf(r) ? '' : ' disabled'}${r.zu ? ' title="Schon freigegeben. Änderungen bitte der Bereichsleitung melden."' : ''}>`;
  const vzDarf = r => darf(r) && (src?.kind !== 'sb' || src.vzOk);
  const erfZelle = r => { const vz = vzText(r.e);
    if (vz) { const na = vzNicht(r.e); return `<span class="erfz"><span class="tag vz" title="${na ? 'Funktion nicht ausgeübt: kein Anspruch, wird nicht ausbezahlt' : 'Freiwilliger Verzicht: wird nicht ausbezahlt'}, steht mit dem Kommentar im Beleg">${na ? 'Nicht ausgeübt' : 'Verzicht auf'} CHF ${chf0(istVoll(s, r.z, hj))}</span>${vzDarf(r) ? ` <button class="btn sm" data-act="erVz" data-id="${r.z.id}" title="Kommentar oder Art ändern, aufheben" aria-label="${na ? 'Nicht ausgeübt' : 'Verzicht'} bearbeiten">✎</button>` : ''}<span class="hint">«${esc(vz)}»</span></span>`; }
    return erfZelle0(r) + (vzDarf(r) ? ` <button class="btn sm vzbtn" data-act="erVz" data-id="${r.z.id}" title="CHF 0 für diese Funktion: freiwilliger Verzicht oder Funktion nicht ausgeübt (mit Kommentar)">${src?.kind !== 'sb' || src.naOk ? 'Verzicht / nicht ausgeübt' : 'Verzicht'}</button>` : ''); };
  const erfZelle0 = r => {
    const a = art(r.z);
    if (isSet(r.e.manuell)) return '<span class="muted">Betrag manuell (siehe Korrekturen)</span>';
    if (a === 'pauschal') { const pb = num(r.z['pauschale' + hj]); if (!pb) return `<span class="muted">keine Pauschale im ${esc(HJk[hj] || hj)}</span>`;
      return r.e.ok ? `<span class="tag pau">✓ Pauschale ${chf0(pb)} bestätigt</span>${pzDarf && !r.zu ? ` <button class="btn sm" data-act="pzOk" data-id="${r.z.id}" title="Bestätigung zurücknehmen" aria-label="Bestätigung zurücknehmen">↺</button>` : ''}`
        : pzDarf ? `<button class="btn sm pri" data-act="pzOk" data-id="${r.z.id}">✓ Pauschale ${chf0(pb)} bestätigen</button>` : `<span class="muted">Pauschale ${chf0(pb)}, noch nicht bestätigt</span>`; }
    const f = a === 'einheiten' ? 'einheiten' : 'einsaetze', ans = a === 'einheiten' ? ansatzEff(r.z) : ansatzE(r.z), bud = a === 'einheiten' ? num(r.z.einheitenBudget) / 2 : 0;
    return `<span class="erfz">${inp(r, f, 66)}<span class="hint">${a === 'einheiten' ? einhWort(r.z) : 'Einsätze'} × ${chf(ans)}${a === 'einheiten' && ansatzM(r.z) ? ' (m)' : ''}${bud ? ` · Budget ${bud}` : ''}</span></span>${ffVorschlag(s, hj, r.z, darf(r))}`;
  };
  const nKor = sicht.filter(r => isSet(r.e.manuell) || isSet(r.e.korrektur) || r.e.bemerkung).length, kor = ui.erKorr ?? (proArt && nKor > 0);
  const cols = [
    {key: 'p', label: 'Person', v: r => pnameRev(r.p),
      h: r => `${trainer || fp ? `<b>${esc(pname(r.p))}</b>` : `<a data-act="erPersonOpen" data-id="${r.z.personId}" style="cursor:pointer" title="Entschädigung von ${esc(pname(r.p))}"><b>${esc(pname(r.p))}</b></a>`}${jsBadge(r.p, s, r.z)}`},
    {key: 'f', label: 'Funktion', v: r => r.z.rolle || fname(r.z.funktionId), h: r => esc(r.z.rolle || fname(r.z.funktionId)) + (trainer || fp ? ` <span class="muted">· ${fp ? `<a data-act="erTeamOpen" data-id="${r.z.teamId}" style="cursor:pointer">${esc(tname(r.z.teamId))}</a>` : esc(tname(r.z.teamId))}</span>` : '')},
    {key: 'd', label: 'Erfassung', ns: 1, h: erfZelle},
    {key: 'b', label: 'CHF', n: 1, v: r => r.betrag, h: r => vbIstZelle(s, r.z, hj, r.betrag, r.e)},
    {key: 's', label: 'Status', v: r => KS.indexOf(r.st), h: r => r.st ? entZelle(r.st, r.z) : '<span class="muted">nichts geplant</span>'},
    {key: 'x', label: '', ns: 1, h: r => r.st ? entNaechst(r) : ''}
  ].concat(kor ? [
    {key: 'manuell', label: 'Betrag manuell', ns: 1, h: r => lt ? inp(r, 'manuell', 85) : esc(r.e.manuell ?? '')},
    {key: 'korrektur', label: 'Korrektur ±', ns: 1, h: r => lt ? inp(r, 'korrektur', 75) : esc(r.e.korrektur ?? '')},
    {key: 'bemerkung', label: 'Bemerkung', ns: 1, h: r => inp(r, 'bemerkung', 130, 'text')}] : []).filter(c => !(trainer || fp) || c.key !== 'p').filter(c => !fp || !['s', 'x'].includes(c.key));   // eine Person: ohne Personen-Spalte; Status und Knöpfe stehen oben im Statusbalken
  const group = proArt
    ? {key: r => istOffen(r.z.teamId) && art(r.z) === 'einheiten' ? 'offen' : art(r.z), order: k => ENT_ART.findIndex(x => x[0] === k), head: (k, l) => {
        return `<span class="erg"><b>${ENT_ART.find(x => x[0] === k)[1]}</b> <span class="muted">· ${l.length} · CHF ${chf0(sum(l))}</span></span>`; }}
    : {key: r => r.z.teamId, order: tid => num(idx.t[tid]?.pos), head: (tid, l) => `<a data-act="erTeamOpen" data-id="${tid}" style="cursor:pointer"><b>${esc(tname(tid))}</b></a> <span class="muted">· ${l.length} · CHF ${chf0(sum(l))}</span>`};
  /* Kopf Trainer: eigener Statusbalken mit «Stimmt» */
  let kopf = '';
  if (trainer) {
    const mo = rel.filter(r => r.st === 'erfasst' && !r.e.stimmt);
    kopf = entPersonKopf(s, hj, src.personId, false) + (ro ? '' : stBar(mo.length ? `<b>${mo.length === 1 ? 'Ein Einsatz von dir ist erfasst' : `${mo.length} Einsätze von dir sind erfasst`}.</b> Stimmt alles? Dann «Stimmt» drücken. Danach bestätigt der Bereich und der Vorstand gibt frei.` : 'Hier trägst du deine Einsätze ein und sagst mit «Stimmt», dass sie passen. Danach bestätigt der Bereich und der Vorstand gibt frei.', mo.length ? [stKnopf('entMehr', mo.length === 1 ? 'Stimmt' : 'Stimmt, alle', 1, `data-v="stimmt" data-ids="${mo.map(r => r.z.id).join(',')}"`)] : [], mo.length));
  }
  const teams = D.teams.filter(t => s.zuordnungen.some(z => z.teamId === t.id && scOk(t.id))).sort((a, b) => num(a.pos) - num(b.pos));
  const tbRechts = `${lt && !trainer ? '<button class="btn" data-act="entVorstandPdf" title="Liste für die Vorstandssitzung: nach Bereich, mit Spalten zum Abhaken und QR-Code zur App">📄 PDF Vorstand</button>' : ''}${!ro && lt ? '<button class="btn" data-act="ndsImport">NDS-Import</button>' : ''}${!ro && lt ? ffEinsaetzeKnopf(s, hj) : ''}${lt ? `<button class="btn${kor ? ' pri' : ''}" data-act="erKorr" title="Eingabefelder öffnen und Spalten Betrag manuell, Korrektur und Bemerkung einblenden">${kor ? 'Korrekturen ausblenden' : `Korrekturen${nKor ? ` (${nKor})` : ''}`}</button>` : ''}`;
  const tb = fp ? `<div class="toolbar"><span class="sp"></span>${tbRechts}</div>` : `<div class="toolbar">${ft && !trainer ? '<button class="btn" data-act="erAlle">‹ Übersicht</button>' : ''}${searchBox('er', trainer ? 'Suchen …' : 'Team oder Person …')}
    ${trainer ? '' : `<select data-qs="erTeam" aria-label="Team"><option value="">Alle Teams</option>${teams.map(t => `<option value="${t.id}" ${ft === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`}${trainer || ft ? '' : `<select data-qs="erGrp" aria-label="Gruppierung"><option value="team">Nach Team gruppiert</option><option value="keine" ${ui.q.erGrp === 'keine' ? 'selected' : ''}>Nicht gruppiert</option></select>`}${trainer ? '' : `<select data-qs="erVgl" aria-label="Vergleich" title="Beträge mit einem früheren Halbjahr vergleichen"><option value="">Kein Vergleich</option>${[['vorhj', 'Halbjahr davor'], ['vorjahr', 'Vorjahr, gleiches Halbjahr']].map(([k, l]) => { const r = vglRef(s, hj, k); return r ? `<option value="${k}" ${ui.q.erVgl === k ? 'selected' : ''}>Vergleich: ${esc(vglLang(r))}</option>` : ''; }).join('')}</select>`}<span class="sp"></span>
    ${tbRechts}</div>`;
  if (!trainer) {
    /* Sportchef/Admin: EINE Liste, eine Zeile pro Person mit Runden-Fortschritt (tiefster Stand ihrer Funktionen).
       ▸ klappt die Funktionen zum Erfassen auf. Kacheln oben zählen Personen und filtern. Bewusst keine Mehrfachauswahl. */
    const pm = new Map(); alle.forEach(r => { if (!pm.has(r.z.personId)) pm.set(r.z.personId, []); pm.get(r.z.personId).push(r); });
    const mk = (pid, l, key = pid) => { const rl = l.filter(r => r.rel);
      l.sort((a, b) => num(idx.t[a.z.teamId]?.pos) - num(idx.t[b.z.teamId]?.pos) || String(a.z.rolle || fname(a.z.funktionId)).localeCompare(String(b.z.rolle || fname(b.z.funktionId)), 'de'));
      return {pid, key, p: idx.p[pid], l, rl, ps: rl.length ? KS[Math.min(...rl.map(r => KS.indexOf(r.st)))] : '', betrag: sum(rl), teams: [...new Set(l.map(r => r.z.teamId))]}; };
    const nachName = (a, b) => pnameRev(a.p).localeCompare(pnameRev(b.p), 'de');
    const pers = [...pm.entries()].map(([pid, l]) => mk(pid, l)).filter(x => x.rl.length || ft || fp).sort(nachName);
    const grpT = !ft && !fp && (ui.q.erGrp || 'team') === 'team';   // Auswahl: nach Team gruppiert (Person mit mehreren Teams steht in jedem Team)
    const vr = vglRef(s, hj, ui.q.erVgl), vd = vr ? vglDaten(vr) : null, NC = vd ? 7 : 6;   // Vergleich mit früherem Halbjahr
    const vorP = x => !vd ? 0 : x.key.includes('@') ? vd.pt.get(x.key) || 0 : ft ? vd.pt.get(x.pid + '@' + ft) || 0 : vd.per.get(x.pid) || 0;
    const pRel = pers.filter(x => x.ps), psum = l => l.reduce((a, x) => a + x.betrag, 0);
    const tabs = [['', 'Alle', pRel.length, chf0(psum(pRel))]].concat(KS.map(k => { const l = pRel.filter(x => x.ps === k); return [k, ENT_ST[k][0], l.length, `${chf0(psum(l))} · ${ST_WER[k]}`]; }));
    const zeigen = pers.filter(x => !tab || x.ps === tab), nb = pRel.filter(x => x.ps === 'bestaetigt').length, ne = pRel.filter(x => x.ps === 'erfasst').length;
    const pw = n => `${n} ${n === 1 ? 'Person wartet' : 'Personen warten'}`, warten = [frei && nb && `${pw(nb)} auf deine Freigabe.`, best && ne && `${pw(ne)} auf deine Bestätigung.`].filter(Boolean);
    const bar = stBar(warten.length ? `<b>${warten.join(' ')}</b> Entschieden wird in den Funktionen der Person. Der Bereich bestätigt, der Vorstand gibt frei.` : 'Zeile antippen zeigt die Funktionen der Person zum Erfassen. Der Bereich bestätigt, der Vorstand gibt frei, die Geschäftsstelle zahlt.', []);
    const kopfP = fp ? entPersonKopf(s, hj, fp) : (ft ? teamStatusKopf(s, hj, ft, 'er') : '') + stTabs('erTab', tabs) + bar;
    const auf = x => ui.erAuf?.[x.key] ?? true;   // startet immer aufgeklappt
    const ids = (x, k) => x.rl.filter(r => r.st === k).map(r => r.z.id).join(',');
    const knopf = x => { if (!x.ps || (ro && !frei)) return '';   // Übersicht: keine Freigabe, nur Details öffnen
      const k = x.ps === 'fehlt' ? (ro ? '' : 'Erfassen') : (best && x.ps === 'erfasst') || (frei && x.ps === 'bestaetigt') ? 'Prüfen' : '';
      return k && !auf(x) ? stKnopf('erAuf', k, x.ps === 'bestaetigt', `data-id="${x.key}"`, 1) : x.ps === 'freigegeben' && zl ? stKnopf('go', 'Zahlungslauf ›', 0, 'data-v="zahlungslauf"', 1) : ''; };
    const detailKn = x => { if (!(best || frei) || !x.ps) return '';   // Entscheid erst in den Details der Person. Bereich bestätigt, Vorstand gibt frei.
      const k = [], hatB = x.rl.some(r => r.st === 'bestaetigt');
      if (frei && hatB) k.push(stKnopf('entMehr', 'Freigeben', 1, `data-v="frei" data-ids="${ids(x, 'bestaetigt')}"`, 1));
      if (best && x.rl.some(r => r.st === 'erfasst')) k.push(stKnopf('entMehr', 'Bestätigen', !(frei && hatB), `data-v="bestaetigt" data-ids="${ids(x, 'erfasst')}"`, 1));
      if ((x.ps === 'bestaetigt' && (best || frei)) || (x.ps === 'freigegeben' && frei)) k.push(stKnopf('entMehr', x.ps === 'freigegeben' ? '‹ zurück auf «bestätigt»' : best ? '‹ zurück auf «erfasst»' : '‹ zurück an Bereich', 0, `data-v="zurueck" data-ids="${ids(x, x.ps)}"`, 1));
      return k.length ? `<div class="entpakt"><span class="entpsub">${x.ps === 'fehlt' ? '' : `${esc(pname(x.p))}: alles geprüft?`}</span>${k.join('')}</div>` : ''; };
    const fnZeile = r => `<tr><td data-l="">${esc(r.z.rolle || fname(r.z.funktionId))} <span class="muted">· ${ft ? esc(tname(r.z.teamId)) : `<a data-act="erTeamOpen" data-id="${r.z.teamId}" style="cursor:pointer">${esc(tname(r.z.teamId))}</a>`}</span>${jsBadge(r.p, s, r.z)}</td><td>${erfZelle(r)}</td><td class="n">${vbIstZelle(s, r.z, hj, r.betrag, r.e)}</td>`
      + `<td>${r.st ? `<span class="tag ${ENT_ST[r.st][1]}">${esc(r.st === 'fehlt' && art(r.z) === 'pauschal' ? 'Pauschale offen' : ENT_ST[r.st][0])}</span>${r.st === 'erfasst' && r.e.stimmt ? ' <span class="hint" title="Die Person hat ihre Einsätze mit «Stimmt» bestätigt">✓ Person: stimmt</span>' : ''}` : '<span class="muted">nichts geplant</span>'}</td>`
      + (kor ? `<td>${lt ? inp(r, 'manuell', 85) : esc(r.e.manuell ?? '')}</td><td>${lt ? inp(r, 'korrektur', 75) : esc(r.e.korrektur ?? '')}</td><td>${inp(r, 'bemerkung', 130, 'text')}</td>` : '') + '</tr>';
    const zeile = x => { const o = auf(x), n = x.l.length;
      return `<tr class="entp${o ? ' auf' : ''}"><td class="entpchev"><button type="button" class="entpbtn" data-act="erAuf" data-id="${x.key}" aria-expanded="${o}" aria-label="Funktionen ${o ? 'zuklappen' : 'zeigen'}">${o ? '▾' : '▸'}</button></td>`
        + `<td data-l=""><a data-act="erAuf" data-id="${x.key}" style="cursor:pointer"><b>${esc(pname(x.p))}</b></a><div class="entpsub">${n} ${n === 1 ? 'Funktion' : 'Funktionen'}${grpT ? '' : ` · ${esc(x.teams.map(tname).join(', '))}`}</div></td>`
        + `<td>${x.ps ? entRunden(x.ps) : ''}</td>`
        + `<td>${x.ps ? `<span style="color:${ST_FARBE[x.ps]};font-weight:600">${esc(ENT_ST[x.ps][0])}</span><div class="entpsub">${esc(ST_WER[x.ps])}</div>` : '<span class="muted">nichts geplant</span>'}</td>`
        + `<td class="n"><b data-istp="${x.key}">${chf0(x.betrag)}</b></td>${vd ? `<td class="n" data-l="${esc(vglKurz(vr))}">${vglZelle(x.betrag, vorP(x))}</td>` : ''}<td class="n">${knopf(x)}</td></tr>`
        + (o ? `<tr class="entpfn"><td class="entpchev"></td><td colspan="${NC - 1}" data-l=""><div class="entpbox"><table><thead><tr><th>Funktion</th><th>Erfassung</th><th class="n">CHF</th><th>Status</th>${kor ? '<th>Betrag manuell</th><th>Korrektur ±</th><th>Bemerkung</th>' : ''}</tr></thead><tbody>${x.l.map(fnZeile).join('')}</tbody></table>${detailKn(x)}</div></td></tr>` : ''); };
    /* Im Vergleichshalbjahr bezahlt, jetzt ohne Betrag (z. B. nicht mehr dabei oder Team gewechselt) */
    const wegZeile = (pid, tid, vor) => `<tr class="entp vglweg"><td class="entpchev"></td><td data-l=""><b>${esc(pname(idx.p[pid]))}</b><div class="entpsub">jetzt kein Betrag${tid && !grpT ? ` · ${esc(tname(tid))}` : ''}</div></td><td></td><td><span class="muted">–</span></td><td class="n"><span class="muted">0</span></td><td class="n" data-l="${esc(vglKurz(vr))}">${vglZelle(0, vor)}</td><td></td></tr>`;
    const weg = !vd || tab ? [] : grpT || ft
      ? [...vd.pt.entries()].map(([k, b]) => { const [pid, tid] = k.split('@'); return {pid, tid, b}; }).filter(w => w.b > 0 && (!ft || w.tid === ft) && !alle.some(r => r.rel && r.z.personId === w.pid && r.z.teamId === w.tid) && match('er', pname(idx.p[w.pid]), tname(w.tid)))
      : fp ? [] : [...vd.per.entries()].filter(([pid, b]) => b > 0 && !pRel.some(x => x.pid === pid) && match('er', pname(idx.p[pid]))).map(([pid, b]) => ({pid, tid: '', b}));
    const wegSort = l => l.sort((a, b) => pnameRev(idx.p[a.pid]).localeCompare(pnameRev(idx.p[b.pid]), 'de'));
    const tVgl = (tid, jetzt) => vd ? ` <span class="vglt">· ${esc(vglKurz(vr))} CHF ${chf0(vd.team.get(tid) || 0)} ${vglZelle(jetzt, vd.team.get(tid) || 0).replace(/<span class="muted">[^<]*<\/span>/, '')}</span>` : '';
    let body = '';
    if (grpT) {
      const tm = new Map(); alle.filter(r => r.rel).forEach(r => { const k = r.z.teamId + '|' + r.z.personId; if (!tm.has(k)) tm.set(k, []); tm.get(k).push(r); });
      const g = new Map(); [...tm.entries()].forEach(([k, l]) => { const [tid, pid] = k.split('|'), x = mk(pid, l, pid + '@' + tid); if (tab && x.ps !== tab) return; if (!g.has(tid)) g.set(tid, []); g.get(tid).push(x); });
      weg.forEach(w => { if (!g.has(w.tid)) g.set(w.tid, []); });
      body = [...g.keys()].sort((a, b) => (idx.t[a] ? 0 : 1) - (idx.t[b] ? 0 : 1) || num(idx.t[a]?.pos) - num(idx.t[b]?.pos)).map(tid => { const l = g.get(tid).sort(nachName), wl = wegSort(weg.filter(w => w.tid === tid));
        return `<tr class="tgrp"><td colspan="${NC}" data-l="">${tid ? `<a data-act="erTeamOpen" data-id="${tid}" style="cursor:pointer"><b>${esc(tname(tid))}</b></a>` : '<b>Ohne Team</b>'} <span class="muted">· ${l.length} ${l.length === 1 ? 'Person' : 'Personen'} · CHF ${chf0(psum(l))}</span>${tVgl(tid, psum(l))}</td></tr>` + l.map(zeile).join('') + wl.map(w => wegZeile(w.pid, w.tid, w.b)).join(''); }).join('');
    } else body = zeigen.map(zeile).join('') + wegSort(weg).map(w => wegZeile(w.pid, w.tid, w.b)).join('');
    const vTot = !vd ? 0 : ft ? vd.team.get(ft) || 0 : fp ? vd.per.get(fp) || 0 : vd.total;
    return pageTop('Entschädigung', true, true) + kopfP + `<div class="card">${tb}<div class="tw"><table class="entpt"><thead><tr><th class="entpchev"></th><th>Person</th><th>Fortschritt</th><th>Stand</th><th class="n">CHF</th>${vd ? `<th class="n" title="${esc(vglLang(vr))}: Betrag damals und Abweichung zu jetzt">${esc(vglKurz(vr))}</th>` : ''}<th></th></tr></thead>`
      + `<tbody>${body || `<tr><td colspan="${NC}" class="empty">${tab ? 'Niemand in diesem Status' : 'Keine Einträge'}</td></tr>`}</tbody>`
      + `<tfoot><tr><td class="entpchev"></td><td><b>${zeigen.length} ${zeigen.length === 1 ? 'Person' : 'Personen'}</b></td><td></td><td></td><td class="n"><b>${chf0(psum(zeigen))}</b></td>${vd ? `<td class="n">${tab ? '' : vglZelle(psum(zeigen), vTot)}</td>` : ''}<td></td></tr></tfoot></table></div>
      ${vd ? `<p class="hint">Vergleich mit der ${esc(vglLang(vr))}: links der Betrag damals, rechts die Abweichung zu jetzt. Farbig markiert ist eine grosse Abweichung (ab CHF ${VGL_ABS} und ${Math.round(VGL_PROZ * 100)} %). Graue Zeilen «jetzt kein Betrag» haben damals etwas bekommen, jetzt nicht.${vd.total ? '' : ' <b>Für dieses Halbjahr sind noch keine Beträge in der App.</b> Frühere Auszahlungen aus der Excel-Zeit trägt die Geschäftsstelle unter Dokumente → «📝 Nachtrag» ein.'}</p>` : ''}
      <p class="hint">Eine Zeile pro Person. Die Runden zeigen, wo sie steht (der tiefste Stand ihrer Funktionen). ▸ klappt ihre Funktionen auf: Einheiten kommen aus dem NDS-Import, bei «Fussball für Alle» aus den Zusagen, Einsätze trägst du ein, Pauschalen bestätigst du mit dem Knopf. Danach sagt die Person «Stimmt», der Bereich bestätigt, der Vorstand gibt frei, die Geschäftsstelle zahlt. Wer einen Wert ändert, setzt den Status zurück auf «erfasst».</p></div>`;
  }
  return pageTop(trainer ? 'Meine Entschädigung' : 'Entschädigung', true, true) + kopf + `<div class="card">${tb}${table('ent', cols, sicht, {sort: {key: trainer ? 'f' : 'p'}, group,
      foot: {[trainer || fp ? 'f' : 'p']: `${sicht.length} ${sicht.length === 1 ? 'Funktion' : 'Funktionen'}`, b: chf0(sum(sicht))}})}
    <p class="hint">${trainer ? 'Einheiten kommen meist aus der NDS, bei «Fussball für Alle» aus deinen Zusagen. Prüfe die Zahl und drücke «Stimmt». Stimmt etwas nicht? Melde dich bei deiner Bereichsleitung.'
      : 'Jede Zeile ist eine Funktion einer Person. Einheiten kommen aus dem NDS-Import, bei «Fussball für Alle» aus den Zusagen, Einsätze trägst du ein, Pauschalen bestätigst du mit dem Knopf. Danach sagt die Person «Stimmt», der Bereich bestätigt (bei Pauschalen erledigt das der Knopf), der Vorstand gibt frei, die Geschäftsstelle zahlt. Wer einen Wert ändert, setzt den Status zurück auf «erfasst».'}</p></div>`;
};

/* ---------- Halbjahresabschluss: Entschädigung und Teamspesen in den gleichen Schritten ----------
   Entschädigung: Status pro Zuordnung in erfassung.status (siehe entSt). */
const erfFertig = (s, hj, z) => {
  const e = erf(s, hj, z.id), a = art(z);
  if (e && (isSet(e.manuell) || vzText(e))) return true;
  if (a === 'pauschal') return !num(z['pauschale' + hj]) || !!e?.ok;
  const geplant = a === 'einheiten' ? num(z.einheitenBudget) : num(z.budgetEinsaetze);
  if (!e) return !geplant;   // nichts geplant und nichts erfasst: nichts zu tun
  return a === 'einheiten' ? isSet(e.einheiten) : isSet(e.einsaetze);
};
function erfTeams(s, hj){
  const m = new Map();
  s.zuordnungen.filter(z => z.teamId && z.personId && scOk(z.teamId)).forEach(z => { const r = m.get(z.teamId) || {t: idx.t[z.teamId], n: 0, offen: 0, ist: 0}; r.n++; if (!erfFertig(s, hj, z)) r.offen++; r.ist += ist(s, z, hj); m.set(z.teamId, r); });
  return [...m.values()].filter(r => r.t).sort((a, b) => num(a.t.pos) - num(b.t.pos));
}
/* Entschädigung: Status pro Zuordnung (Funktion einer Person im Team). Einsätze fehlen → erfasst → bestätigt (Bereich) → freigegeben (Vorstand) → ausbezahlt (Beleg).
   Die Person sagt nur «Stimmt» (erfassung.stimmt), das ändert den Status nicht. Vier Augen: der Bereich bestätigt, der Vorstand gibt frei. */
const entBestDarf = () => !readOnly() && spLeitung();   // Sportchef, Vorstand, Admin, Geschäftsstelle
const entFreiDarf = () => src?.kind !== 'sb' ? !readOnly() : !src.vorschau && (istVorstand() || istAdmin() || istGS());
const ENT_ST = {fehlt: ['Einsätze fehlen', 'red'], erfasst: ['erfasst', ''], bestaetigt: ['bestätigt', 'ein'], freigegeben: ['freigegeben', 'vio'], ausbezahlt: ['ausbezahlt', 'pau']};
const ENT_STUFEN = ['erfasst', 'bestaetigt', 'freigegeben', 'ausbezahlt'];
const entSt = (s, hj, z) => { if (s.belege[hj]?.[z.personId]?.status === 'ausbezahlt') return 'ausbezahlt'; if (!erfFertig(s, hj, z)) return 'fehlt'; const e = erf(s, hj, z.id), st = e?.status; if (!st && e?.ok && art(z) === 'pauschal') return 'bestaetigt';   // bestätigte Pauschale (auch von vor dem Status) gilt als bestätigt
  return st === 'bestaetigt' || st === 'freigegeben' ? st : 'erfasst'; };
const entRelevant = (s, hj, z) => !!(z.personId && z.teamId) && (!erfFertig(s, hj, z) || ist(s, z, hj) > 0 || !!vzText(erf(s, hj, z.id)));
const entZuord = (s, hj, nurIch) => s.zuordnungen.filter(z => entRelevant(s, hj, z) && (nurIch ? z.personId === src?.personId : scOk(z.teamId)));
/* Für den Zahlungslauf: alle abzurechnenden Funktionen der Person sind freigegeben */
const entFreiPerson = (s, hj, pid) => s.zuordnungen.filter(z => z.personId === pid && entRelevant(s, hj, z)).every(z => ['freigegeben', 'ausbezahlt'].includes(entSt(s, hj, z)));
/* ziel: 'stimmt' (Person, eigene erfasste), 'bestaetigt' (Sportchef, von erfasst), 'frei' bzw. 'freigegeben' (Vorstand, nur bestätigte), 'zurueck' (eine Stufe) */

/* Schritt 3: vereinbart neben abgerechnet. Gültig ist die neueste freigegebene Version (angenommen, versandt oder mit Frage).
   Kommentarpflicht beim Bestätigen, wenn mehr als vereinbart abgerechnet wird: ab 5 % und mindestens CHF 100. */
const VB_UEBER_PROZ = 5, VB_UEBER_MIN = 100, VB_KOMM = 'Mehr als vereinbart: ';
function vbGilt(sid, pid){
  if (src?.kind !== 'sb' || !vbBereit()) return null;
  return ui.vb.l.filter(v => v.saisonId === sid && v.personId === pid && ['freigegeben', 'versandt', 'angenommen', 'frage'].includes(v.status)).sort((a, b) => b.version - a.version)[0] || null;
}
function vbVereinbart(s, z, hj){
  const v = vbGilt(s.id, z.personId), p = v && (v.positionen || []).find(x => x.zuordnungId === z.id);
  return v ? {v, betrag: p ? num(p[hj === 'H2' ? 'h2' : 'h1']) : 0, ohne: !p} : null;
}
function vbUeber(s, z, hj, betrag){
  const x = vbVereinbart(s, z, hj); if (!x) return null;
  const diff = betrag - x.betrag, proz = x.betrag > 0 ? diff / x.betrag * 100 : 100;
  return diff >= VB_UEBER_MIN && proz >= VB_UEBER_PROZ ? {...x, diff, proz} : null;
}
const vbKommOk = e => String(e?.bemerkung || '').includes(VB_KOMM);
/* Zelle «CHF» in der Entschädigung: abgerechnet, darunter vereinbart; rot, wenn ein Kommentar fehlt */
function vbIstZelle(s, z, hj, betrag, e){
  const x = vbVereinbart(s, z, hj), b = `<b data-istcell="${z.id}">${chf0(betrag)}</b>`; if (!x) return b;
  const u = vbUeber(s, z, hj, betrag), t = `Vereinbarung ${x.v.nr}, Version ${x.v.version}${x.v.status === 'angenommen' ? '' : ' (noch nicht angenommen)'}`;
  return b + `<div class="hint" style="white-space:nowrap" title="${esc(t)}">${x.ohne ? 'nicht vereinbart' : `vereinbart ${chf0(x.betrag)}`}${u ? ` <span class="tag ${vbKommOk(e) ? 'eins' : 'red'}" title="${vbKommOk(e) ? esc(e.bemerkung) : 'Mehr als vereinbart: beim Bestätigen ist ein Kommentar nötig'}">+${Math.round(u.proz)} %</span>` : ''}</div>`;
}
function vbKommentar(z, hj, u){
  return new Promise(res => {
    const s = S(), e = erf(s, hj, z.id) || {}, alt = String(e.bemerkung || '').split(VB_KOMM)[1] || '';
    dialog(`Mehr als vereinbart: ${pname(idx.p[z.personId])}`, `<p style="margin:0 0 10px">${esc(z.rolle || fname(z.funktionId))} · ${esc(tname(z.teamId))}: abgerechnet <b>CHF ${chf0(u.betrag + u.diff)}</b>, vereinbart CHF ${chf0(u.betrag)} (+${Math.round(u.proz)} %, CHF ${chf0(u.diff)}).</p>
      <label class="full">Kommentar <span class="hint">(steht auf dem Beleg und ist für den Vorstand sichtbar)</span><textarea name="k" style="min-height:70px;font-size:16px" required placeholder="z. B. zusätzliche Trainings in der Vorbereitung">${esc(alt)}</textarea></label>`,
      `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern und bestätigen</button>`, (rv, f) => {
        const k = String(f.k || '').trim(); if (k.length < 3) { hinweis('Bitte kurz begründen.'); return res(false); }
        const ee = (s.erfassung[hj] ||= {})[z.id] ||= {}, rest = String(ee.bemerkung || '').split(VB_KOMM)[0].replace(/ · $/, '').trim();
        ee.bemerkung = [rest, VB_KOMM + k].filter(Boolean).join(' · '); persist(); res(true);
      });
    $('#dlg').addEventListener('close', () => { if ($('#dlg').returnValue !== 'ok') res(false); }, {once: true});
  });
}
async function entAktion(zids, ziel){
  const s = S(), hj = ui.hj, best = entBestDarf(), frei = entFreiDarf(), jetzt = new Date().toISOString();
  if (ziel === 'freigegeben') ziel = 'frei';
  const von = {stimmt: ['erfasst'], bestaetigt: ['erfasst'], frei: ['bestaetigt'], zurueck: ['bestaetigt', 'freigegeben']}[ziel]; if (!von) return;
  const darf = (z, st) => ziel === 'stimmt' ? z.personId === src?.personId && !erf(s, hj, z.id)?.stimmt && !readOnly()
    : ziel === 'bestaetigt' ? best : ziel === 'frei' ? frei : st === 'freigegeben' ? frei : best || frei;
  const ok = zids.map(id => s.zuordnungen.find(z => z.id === id)).filter(z => z && von.includes(entSt(s, hj, z)) && darf(z, entSt(s, hj, z)));
  if (!ok.length) return toast(ziel === 'frei' && !frei ? 'Freigeben kann nur der Vorstand' : 'Nichts zu ändern');
  if (ziel === 'bestaetigt' && !(src?.kind === 'sb' && istVorstand())) {   // Kommentarpflicht: mehr als vereinbart
    for (const z of ok) { const u = vbUeber(s, z, hj, ist(s, z, hj)); if (u && !vbKommOk(erf(s, hj, z.id))) { if (!await vbKommentar(z, hj, u)) return toast('Nicht bestätigt: Kommentar fehlt'); } }
  }
  const wer = ok.length === 1 ? pname(idx.p[ok[0].personId]) : ok.length + ' Einsätze';
  if (ziel === 'stimmt') {
    ok.forEach(z => { ((s.erfassung[hj] ||= {})[z.id] ||= {}).stimmt = jetzt; });
    persist(); render(); return toast('Danke. Jetzt bestätigt der Bereich, danach gibt der Vorstand frei.');
  }
  const neuSt = z => { const st = entSt(s, hj, z); return ziel === 'zurueck' ? (st === 'freigegeben' ? 'bestaetigt' : '') : ziel === 'frei' ? 'freigegeben' : 'bestaetigt'; };
  const setzen = (z, neu) => { const e = (s.erfassung[hj] ||= {})[z.id] ||= {};
    if (neu) { e.status = neu; e.statusAm = jetzt; e.statusVon = src?.user || ''; } else { delete e.status; delete e.statusAm; delete e.statusVon; } };
  const txt = ziel === 'zurueck' ? 'eine Stufe zurück' : ziel === 'bestaetigt' ? 'bestätigt' : 'freigegeben';
  if (src?.kind === 'sb' && istVorstand()) {   // Vorstand: sonst nur lesen, speichert deshalb direkt und nur den Status
    try {
      for (const z of ok) { const neu = neuSt(z), q = `erfassung?saisonId=eq.${encodeURIComponent(s.id)}&halbjahr=eq.${encodeURIComponent(hj)}&zuordnungId=eq.${encodeURIComponent(z.id)}`;
        const r = await sb(q, {method: 'PATCH', headers: {Prefer: 'return=representation'}, body: JSON.stringify(neu ? {status: neu, statusAm: jetzt, statusVon: src.user || ''} : {status: null, statusAm: null, statusVon: null})});
        if (!r?.length) throw new Error('keine Berechtigung (ist freigabe_vorstand.sql in Supabase ausgeführt?)');
        setzen(z, neu); }
    } catch(e){ render(); return toast('Nicht gespeichert: ' + e.message); }
    selSet('erTab').clear(); render(); return toast(`${wer}: ${txt}`);
  }
  ok.forEach(z => setzen(z, neuSt(z)));
  selSet('erTab').clear(); persist(); render();
  toast(`${wer}: ${txt}`);
}
const entTeamAktion = (tid, v) => { const s = S(), hj = ui.hj; entAktion(s.zuordnungen.filter(z => z.teamId === tid && entRelevant(s, hj, z) && (v !== 'stimmt' && spLeitung() || z.personId === src?.personId)).map(z => z.id), v); };
/* Runden-Fortschritt: ein Kreis pro Stufe, erledigte mit ✓, aktuelle gefüllt; rot umrandet, wenn noch etwas fehlt */
const stRunden = (stufen, st, label) => { const i = stufen.indexOf(st), fertig = i === stufen.length - 1;
  return `<span class="rnd" title="${esc(label || '')}">${stufen.map((k, n) => { const done = fertig || i > n, cur = i === n && !fertig, c = ST_FARBE[k];
    return `<i style="${done || cur ? `background:${c};border-color:${c}` : i < 0 && n === 0 ? `border-color:${ST_FARBE.fehlt}` : ''}">${done ? '✓' : ''}</i>${n < stufen.length - 1 ? `<u style="${done ? `background:${c}` : ''}"></u>` : ''}`; }).join('')}</span>`; };
const entRunden = ps => stRunden(ENT_STUFEN, ps, ENT_ST[ps]?.[0]);
const entZelle = (st, z) => stZelle(ENT_STUFEN, st, st === 'fehlt' && z && art(z) === 'pauschal' ? 'Pauschale offen' : ENT_ST[st][0], ENT_ST[st][1]);
/* Knopf für den nächsten Schritt einer Zeile */
function entNaechst(r){
  const best = entBestDarf(), frei = entFreiDarf(), ro = readOnly(); if (ro && !frei) return '';
  const meins = r.z.personId === src?.personId, zid = r.z.id, stimmt = !!(r.e || erf(S(), ui.hj, zid))?.stimmt;
  const zur = (r.st === 'bestaetigt' && (best || frei)) || (r.st === 'freigegeben' && frei) ? stKnopf('entSet', '‹', 0, `data-id="${zid}" data-v="zurueck" title="Eine Stufe zurück auf «${r.st === 'freigegeben' ? 'bestätigt' : 'erfasst'}»" aria-label="Eine Stufe zurück"`, 1) : '';
  const k = r.st === 'fehlt' ? (ui.q.erTeam || ro ? '' : stKnopf('erTeamOpen', 'Erfassen', 0, `data-id="${r.z.teamId}"`, 1))
    : r.st === 'erfasst' && best ? stKnopf('entSet', 'Bestätigen', 0, `data-id="${zid}" data-v="bestaetigt"`, 1)
    : r.st === 'erfasst' && meins && !ro ? (stimmt ? '<span class="hint">✓ stimmt, beim Bereich</span>' : stKnopf('entSet', 'Stimmt', 1, `data-id="${zid}" data-v="stimmt"`, 1))
    : r.st === 'bestaetigt' && frei ? stKnopf('entSet', 'Freigeben', 1, `data-id="${zid}" data-v="frei"`, 1)
    : r.st === 'freigegeben' && zlDarf() ? stKnopf('go', 'Zahlungslauf ›', 0, 'data-v="zahlungslauf"', 1) : '';
  return `<span class="stakt">${k}${zur}</span>`;
}
/* «Zu tun»: was ich jetzt machen muss, und was bei anderen liegt. Beide Abläufe in einer Liste. */
function ztDaten(s, hj){
  const lt = spLeitung(), zl = zlDarf(), mein = [], andere = [], best = entBestDarf(), frei = entFreiDarf();
  const zs = lt ? entZuord(s, hj) : entZuord(s, hj, true), proTeam = new Map();
  zs.forEach(z => proTeam.set(z.teamId, (proTeam.get(z.teamId) || []).concat(z)));
  const teams = [...proTeam.keys()].sort((a, b) => num(idx.t[a]?.pos) - num(idx.t[b]?.pos));
  const pers = n => `${n} ${n === 1 ? 'Person' : 'Personen'}`;
  for (const tid of teams) {
    const l = proTeam.get(tid), g = k => l.filter(z => entSt(s, hj, z) === k), chfL = x => x.reduce((a, z) => a + ist(s, z, hj), 0);
    const f = g('fehlt'), e = g('erfasst'), be = g('bestaetigt'), fr = g('freigegeben'), it = {art: 'E', titel: tname(tid)};
    if (lt) {
      if (be.length) (frei ? mein : andere).push({...it, info: `${pers(be.length)} vom Bereich bestätigt, bereit zur Freigabe`, betrag: chfL(be), st: 'bestaetigt', bei: 'Vorstand', akt: frei ? stKnopf('erTeamOpen', 'Prüfen ›', 1, `data-id="${tid}"`, 1) : ''});   // freigegeben wird einzeln in der Entschädigung
      if (e.length) (best ? mein : andere).push({...it, info: `${pers(e.length)} erfasst, noch nicht bestätigt`, betrag: chfL(e), st: 'erfasst', bei: 'Bereich', akt: best ? stKnopf('erTeamOpen', 'Prüfen ›', 1, `data-id="${tid}"`, 1) : ''});
      if (f.length) andere.push({...it, info: `${pers(f.length)} ohne Einsätze`, betrag: chfL(f), st: 'fehlt', bei: 'Trainer', akt: stKnopf('erTeamOpen', 'Ansehen', 0, `data-id="${tid}"`, 1)});
      if (fr.length && !zl) andere.push({...it, info: `${pers(fr.length)} freigegeben`, betrag: chfL(fr), st: 'freigegeben', bei: 'Geschäftsstelle'});
    } else {
      if (f.length) mein.push({...it, info: `${f.map(z => z.rolle || fname(z.funktionId)).join(', ')}: Einsätze noch nicht erfasst`, betrag: chfL(f), st: 'fehlt', akt: stKnopf('erTeamOpen', 'Erfassen', 1, `data-id="${tid}"`, 1)});
      const eo = e.filter(z => !erf(s, hj, z.id)?.stimmt), es = e.filter(z => erf(s, hj, z.id)?.stimmt);
      if (eo.length) mein.push({...it, info: `${eo.map(z => detailText(z, hj, erf(s, hj, z.id)) || ENT_ST.erfasst[0]).join(', ')}. Stimmt das?`, betrag: chfL(eo), st: 'erfasst', akt: stKnopf('entTeam', 'Stimmt', 1, `data-id="${tid}" data-v="stimmt"`, 1)});
      if (es.length) andere.push({...it, info: 'von dir mit «Stimmt» bestätigt', betrag: chfL(es), st: 'erfasst', bei: 'Bereich'});
      if (be.length) andere.push({...it, info: 'vom Bereich bestätigt', betrag: chfL(be), st: 'bestaetigt', bei: 'Vorstand'});
      if (fr.length) andere.push({...it, info: 'freigegeben, kommt in den nächsten Zahlungslauf', betrag: chfL(fr), st: 'freigegeben', bei: 'Geschäftsstelle'});
    }
  }
  spMeineTeams(s).forEach(t => {
    const a = spAbr(s, t.id, hj) || {}, st = a.status || 'offen', c = spCalc(s, t.id, hj), bel = c.ein.filter(x => !spWa(x)), rf = bel.filter(x => x.pruefung === 'frage').length;
    const it = {art: 'S', titel: t.name, betrag: c.auszahlung, st}, nb = `${bel.length} ${bel.length === 1 ? 'Quittung' : 'Quittungen'}`;
    if (st === 'offen') {
      if (lt) andere.push({...it, info: bel.length ? `${nb}, noch nicht eingereicht` : 'noch nichts erfasst', bei: 'Trainer', akt: stKnopf('spOpen', 'Ansehen', 0, `data-id="${t.id}"`, 1)});
      else mein.push({...it, info: (bel.length ? `${nb} erfasst, noch nicht eingereicht` : 'noch nichts erfasst') + (rf ? `, ${rf} Rückfrage vom Bereich` : ''), akt: stKnopf('meinSpesen', bel.length ? 'Einreichen' : 'Quittungen erfassen', 1, `data-id="${t.id}"`, 1)});
    } else if (st === 'eingereicht') (lt ? mein : andere).push({...it, info: `${nb}, eingereicht${a.eingereichtAm ? ' ' + new Date(a.eingereichtAm).toLocaleDateString('de-CH') : ''}${rf ? `, ${rf} Rückfrage offen` : ''}`, bei: 'Bereich', akt: lt ? stKnopf('spOpen', 'Prüfen ›', 1, `data-id="${t.id}"`, 1) : ''});
    else if (st === 'geprueft' && !zl) andere.push({...it, info: 'bestätigt, kommt in den nächsten Zahlungslauf', bei: 'Geschäftsstelle'});
  });
  if (zl) {
    const pe = personenMitBetrag(s, hj).filter(({p}) => { const b = s.belege[hj]?.[p.id]; return b?.status !== 'ausbezahlt' && !b?.nachtrag && entFreiPerson(s, hj, p.id); });
    const ps = (s.spesenAbr || []).filter(a => a.halbjahr === hj && a.status === 'geprueft' && scOk(a.teamId));
    if (pe.length || ps.length) mein.unshift({art: pe.length && ps.length ? 'B' : pe.length ? 'E' : 'S', titel: 'Zahlungslauf', info: [pe.length && `${pe.length} ${pe.length === 1 ? 'Entschädigung' : 'Entschädigungen'}`, ps.length && `${ps.length} Teamspesen`].filter(Boolean).join(' und ') + ' freigegeben, bereit zur Zahlung', betrag: pe.reduce((a, x) => a + x.a.netto, 0) + ps.reduce((a, x) => a + spCalc(s, x.teamId, hj).auszahlung, 0), st: 'freigegeben', akt: stKnopf('go', 'Zahlungslauf starten', 1, 'data-v="zahlungslauf"', 1)});
  }
  const gsOk = it => !istGS() || it.art !== 'E' || it.titel === 'Zahlungslauf';   // GS arbeitet über den Zahlungslauf, ohne Entschädigungs-Menü
  return {mein: mein.filter(gsOk), andere: andere.filter(gsOk)};
}
function ztListe(s, hj, kompakt = false, nurWarte = false){
  const typ = ui.ztTyp || '', {mein, andere} = ztDaten(s, hj);
  const ART_L = {E: ['Entschädigung', 'ein'], S: ['Teamspesen', 'eins'], B: ['Beide', 'vio']};
  const passt = it => !typ || it.art === typ || it.art === 'B';
  const zelle = it => it.art === 'S' && SP_STATUS[it.st] ? `<span class="rndz">${stRunden(SP_STUFEN, it.st, SP_STATUS[it.st][0])}<span class="tag ${SP_STATUS[it.st][1]}">${esc(SP_STATUS[it.st][0])}</span></span>` : ENT_ST[it.st] ? `<span class="rndz">${entRunden(it.st)}<span class="tag ${ENT_ST[it.st][1]}">${esc(ENT_ST[it.st][0])}</span></span>` : '';
  const zeile = (it, m) => `<div class="ztz${m ? '' : ' zta'}"><span class="tag ${ART_L[it.art][1]}">${ART_L[it.art][0]}</span><span class="ztt"><b>${esc(it.titel)}</b><span class="hint">${esc(it.info)}</span></span><span class="ztb">${chf0(it.betrag)}</span><span class="zts">${zelle(it)}</span><span class="stakt">${m ? '' : `<span class="muted" style="font-size:13px">${{Trainer: 'beim Trainer', Bereich: 'beim Bereich', 'Geschäftsstelle': 'bei der Geschäftsstelle'}[it.bei]}</span>`}${readOnly() ? '' : it.akt || ''}</span></div>`;
  const chips = [['', 'Alle'], ['E', 'Entschädigung'], ['S', 'Teamspesen']].map(([k, l]) => `<button class="btn sm${typ === k ? ' pri' : ''}" data-act="ztTyp" data-id="${k}">${l} <b>${mein.filter(it => !k || it.art === k || it.art === 'B').length}</b></button>`).join('');
  const M = mein.filter(passt), A = andere.filter(passt);
  if (kompakt && !M.length && !A.length) return '';
  return `${kompakt ? '' : `<div class="toolbar" style="margin:4px 0 10px">${chips}</div>`}
    ${nurWarte ? '' : `<div class="card ztmein"><h2>Für dich zu tun <small>${M.length}</small></h2>${M.map(it => zeile(it, 1)).join('') || '<p class="pos" style="margin:4px 0">✓ Nichts mehr zu tun.</p>'}</div>`}
    ${kompakt && !A.length ? '' : `<details class="card ztwarte"${ui.ztWarte ? ' open' : ''} ontoggle="ui.ztWarte=this.open"><summary><b>Wartet auf andere</b> <span class="muted">· ${A.length} · antippen zum Aufklappen</span></summary>${A.map(it => zeile(it, 0)).join('') || '<p class="muted" style="margin:4px 0">Nichts.</p>'}</details>`}
    ${kompakt ? '' : '<p class="hint">Entschädigung und Teamspesen in einer Liste, mit denselben Status-Wörtern. Oben steht nur, was du selbst tun musst, mit dem passenden Knopf. Darunter, was bei anderen liegt. Erledigtes verschwindet.</p>'}`;
}
V.zutun = () => V.dashboard();   // frühere Ansicht, «Für dich zu tun» steht jetzt im Dashboard
