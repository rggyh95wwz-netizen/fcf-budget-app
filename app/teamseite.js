"use strict";
/* ---------- Views ---------- */
const V = {};

/* Team-Seite: ein Team wählen, Budget, Ist pro Halbjahr und Teamausgaben (Admin/Sportchef) */
const tsHalb = (z, hj) => art(z) === 'einheiten' ? budget(z) / 2 : art(z) === 'pauschal' ? (isSet(z.budgetManuell) ? num(z.budgetManuell) / 2 : num(z['pauschale' + hj])) : budget(z) / 2;
const tsAusg = (s, tid, hj) => (s.ausgaben || []).filter(a => a.teamId === tid && (!hj || a.halbjahr === hj)).concat(matTeamIst(s, tid, hj), gsTeamIst(s, tid, hj), kgTeamIst(s, tid, hj));
/* Art der Auszahlung pro Budgetposition: Lohn (Entschädigung/Pauschale über Auszahlung & Belege), Spesen (Teamspesen-Abrechnung), Bezug (Verein bezahlt, z. B. Materiallager). Admin kann pro Position übersteuern (einstellungen.auszahlungArt). */
const AUSZ = {lohn: ['Lohn', 'pau'], spesen: ['Spesen', 'eins'], bezug: ['Bezug', '']};
function auszArt(s, tid, p){
  const o = (D.einstellungen.auszahlungArt || {})[p.id]; if (AUSZ[o]) return o;
  if (bPos(s).find(x => x.id === p.id)?.lohn) return 'lohn';
  if (p.id === 'tenue') return num((s.teamEckdaten[tid] || {}).waeschePauschale) ? 'lohn' : 'spesen';
  if (p.id === 'apps' || p.id === 'veo') return 'spesen';
  if (p.gruppe === 'Material' || tkNeu(s) && ['material', 'ausstattung', 'schuhgeld'].includes(p.id) || p.id === 'ueberzieher' && !tkNeu(s)) return 'bezug';
  return 'spesen';
}
const auszZelle = (s, tid, p) => { const a = auszArt(s, tid, p), adm = (src?.kind !== 'sb' || istAdmin()) && p.id !== 'tenue';
  return adm ? `<select data-auszart="${p.id}" aria-label="Art der Auszahlung" style="padding:2px 6px">${Object.entries(AUSZ).map(([k, [l]]) => `<option value="${k}" ${a === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : `<span class="tag ${AUSZ[a][1]}">${AUSZ[a][0]}</span>${p.id === 'tenue' && a === 'lohn' ? ' <span class="hint">Pauschale</span>' : ''}`; };
const tsBetrPos = s => new Set(bPos(s).filter(p => p.lohn).map(p => p.id));
function tsStatus(s, t){
  const zs = s.zuordnungen.filter(z => z.teamId === t.id); if (!zs.length) return 'leer';
  const aufw = teamAufwand(s, t.id), ist = zs.reduce((a, z) => a + istJahr(s, z), 0) + tsAusg(s, t.id).reduce((a, x) => a + num(x.betrag), 0);
  if (aufw && ist > aufw) return 'rot';
  const hj = ui.tsMode === 'H2' ? 'H2' : 'H1';
  return zs.some(z => !erf(s, hj, z.id)) ? 'orange' : 'gruen';
}
V.teamseite = () => {
  /* Ansichten: Übersicht (Budget, Ist und Rest der Saison in einem) und pro Halbjahr erfassen. Die frühere Ansicht «Budget» ist in der Übersicht aufgegangen. */
  const s = S(), mode = ['H1', 'H2'].includes(ui.tsMode) ? ui.tsMode : 'J', q = (ui.q.ts || '').toLowerCase(), tr = src?.kind === 'sb' && istTrainer();
  const teams = tr ? spMeineTeams(s) : D.teams.filter(t => (t.aktiv !== false || s.zuordnungen.some(z => z.teamId === t.id)) && ansImBereich(t));
  if (!ui.tsTeam || !teams.some(t => t.id === ui.tsTeam)) ui.tsTeam = (teams.find(t => t.id === 'FF14') || teams[0])?.id;
  const sport = tr && trSport(idx.t[ui.tsTeam]) && foDarf(); if (sport && ui.trTab !== 'budget') return trTeamseite(s, idx.t[ui.tsTeam]);
  const t = idx.t[ui.tsTeam]; if (!t) return pageTop(tr ? 'Mein Team' : 'Team-Seite') + `<div class="card empty">${tr ? 'Du bist in dieser Saison keinem Team zugeordnet.' : 'Keine Teams'}</div>`;
  const kats = [...new Set(liste('kategorien').concat(teams.map(x => x.kategorie || 'Ohne Kategorie')))];
  const flat = kats.flatMap(k => teams.filter(x => (x.kategorie || 'Ohne Kategorie') === k));
  const pi = flat.findIndex(x => x.id === t.id), prev = flat[pi - 1], next = flat[pi + 1];
  const pick = kats.map(k => { const ts = teams.filter(x => (x.kategorie || 'Ohne Kategorie') === k && (!q || x.name.toLowerCase().includes(q) || x.id.toLowerCase().includes(q) || k.toLowerCase().includes(q))); return ts.length ? `<div class="tskat">${esc(k)}</div>` + ts.map(x => `<a class="tsitem ${x.id === t.id ? 'on' : ''}" data-act="tsTeam" data-id="${x.id}">${esc(x.name)}</a>`).join('') : ''; }).join('') || '<div class="hint" style="padding:8px">Kein Team gefunden</div>';
  const zs0 = s.zuordnungen.filter(z => z.teamId === t.id).sort((a, b) => (fname(a.funktionId) + pnameRev(idx.p[a.personId])).localeCompare(fname(b.funktionId) + pnameRev(idx.p[b.personId]), 'de'));
  const zs = []; zs0.forEach(z => { if (zs.includes(z)) return; zs.push(z); if (z.personId) zs0.filter(y => y !== z && y.personId === z.personId).forEach(y => zs.push(y)); });
  const pers = [...new Set(zs.map(z => z.personId).filter(Boolean))].map(id => idx.p[id]);
  /* Trainer: eigene Zuordnungen mit Beträgen, die übrigen Personen des Teams nur mit Name und Funktion */
  const andere = tr ? (src.besetzung || []).filter(b => b.saisonId === s.id && b.teamId === t.id && b.personId !== src.personId) : [];
  const andereRows = cols => andere.map(b => `<tr><td><b>${esc(`${b.vorname || ''} ${b.nachname || ''}`.trim() || 'offen')}</b></td><td>${esc(b.rolle || b.funktion || '')}</td><td colspan="${cols}" class="muted">Beträge nur für die eigene Person sichtbar</td></tr>`).join('');
  const staffN = pers.length + new Set(andere.map(b => b.personId).filter(Boolean)).size;
  const tb = s.teamBudget[t.id] || {}, aufw = teamAufwand(s, t.id), ertr = teamErtrag(s, t.id), betr = tsBetrPos(s);
  const pb = zs.reduce((a, z) => a + budget(z), 0), betrB = [...betr].reduce((a, k) => a + num(tb[k]), 0);
  const hjs = mode === 'J' || mode === 'B' ? ['H1', 'H2'] : [mode];
  const istE = zs.reduce((a, z) => a + hjs.reduce((b, h) => b + ist(s, z, h), 0), 0);
  const istA = hjs.reduce((a, h) => a + tsAusg(s, t.id, h).reduce((b, x) => b + num(x.betrag), 0), 0);
  const fak = mode === 'H1' || mode === 'H2' ? 0.5 : 1;
  const sachB = aufw - betrB;
  const jsOk = pers.filter(p => ['ok', 'warn'].includes(jsStatus(p, s).k)).length, dip = pers.filter(p => dipRang(p) > 0).length;
  const kpi = (l, v, sub) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  const istJ = zs.reduce((a, z) => a + istJahr(s, z), 0) + tsAusg(s, t.id).reduce((a, x) => a + num(x.betrag), 0);
  const kpis = mode === 'J' ? kpi('Teambudget Aufwand', chf0(aufw), ertr ? `Ertrag ${chf0(ertr)} · DB ${chf0(ertr - aufw)}` : '') + kpi(bLohnL(s) + ': Personen / Budget', `${chf0(pb)} <small class="muted">/ ${chf0(betrB)}</small>`, betrB ? `${betrB - pb < 0 ? 'über Budget' : 'noch frei'} ${chf0(Math.abs(betrB - pb))}` : '') + kpi('Ist bisher', `${chf0(istJ)} <small class="muted">/ ${chf0(aufw)}</small>`, `${pct(istJ, aufw)} vom Aufwand · Rest <span class="${aufw - istJ < 0 ? 'neg' : ''}">${chf0(aufw - istJ)}</span>`) + kpi('Staff', staffN, `${jsOk} J+S gültig · ${dip} mit Diplom`)
    : kpi(`${tr ? 'Meine Entschädigung' : 'Entschädigungen'} ${HJk[mode]}`, chf0(istE), `von ${chf0(pb * fak)} Budget`) + kpi(`Teamausgaben ${HJk[mode]}`, chf0(istA), `von ${chf0(sachB * fak)} Budget (ohne ${bLohnL(s)})`) + kpi(`Belege ${HJk[mode]}`, `${pers.filter(p => ['freigegeben', 'ausbezahlt'].includes(s.belege[mode]?.[p.id]?.status)).length} / ${pers.length}`, 'freigegeben oder ausbezahlt') + kpi('Staff', staffN, tr ? 'Personen im Team' : `${jsOk} J+S gültig · ${dip} mit Diplom`);
  const kpisTr = mode === 'J' ? kpi('Teambudget Aufwand', chf0(aufw), `davon ${bLohnL(s)} ${chf0(betrB)} · Sachbudget ${chf0(sachB)}`) + kpi('Teamausgaben Jahr', chf0(istA), `von ${chf0(sachB)} Sachbudget · Rest <span class="${sachB - istA < 0 ? 'neg' : ''}">${chf0(sachB - istA)}</span>`) + kpi('Meine Entschädigung Jahr', chf0(istE), `von ${chf0(pb)} Budget`) + kpi('Staff', staffN, 'Personen im Team')
    : kpi(`Teamausgaben ${mode === 'J' ? 'Jahr' : HJk[mode]}`, chf0(istA), `von ${chf0(sachB * fak)} Sachbudget · ${pct(istA, sachB * fak)}`) + kpi(`Meine Entschädigung ${mode === 'J' ? 'Jahr' : HJk[mode]}`, chf0(istE), `von ${chf0(pb * fak)} Budget`) + (mode === 'J' ? kpi('Rest Sachbudget', `<span class="${sachB - istA < 0 ? 'neg' : ''}">${chf0(sachB - istA)}</span>`) : kpi(`Mein Beleg ${HJk[mode]}`, esc(s.belege[mode]?.[src.personId]?.status || 'offen'))) + kpi('Staff', staffN, 'Personen im Team');
  const pcell = (z, i) => { const wd = i > 0 && z.personId && zs[i - 1].personId === z.personId; return wd ? '<span class="muted" style="padding-left:14px">↳ 2. Funktion</span>' : z.personId ? `<a data-act="personDetail" data-id="${z.personId}" style="cursor:pointer"><b>${esc(pname(idx.p[z.personId]))}</b></a>${jsBadge(idx.p[z.personId], s, z)}` : '<span class="tag red">offen</span>'; };
  let staff;
  if (mode === 'J') {
    const menge = z => art(z) === 'einheiten' ? `${num(z.einheitenBudget)} ${einhWort(z, 1)} × ${chf(ansatzEff(z))}` : art(z) === 'einsatz' ? `${num(z.budgetEinsaetze)} Eins. × ${chf(ansatzE(z))}` : `Pauschale ${chf0(z.pauschaleH1)} + ${chf0(z.pauschaleH2)}`;
    staff = `<table><thead><tr><th class="ns">Person</th><th class="ns">Funktion</th><th class="ns n">Budget</th><th class="ns n">Ist 1. HJ</th><th class="ns n">Ist 2. HJ</th><th class="ns n">Rest</th>${tr ? '' : '<th class="ns"></th>'}</tr></thead><tbody>` +
      zs.map((z, i) => { const r = budget(z) - istJahr(s, z); return `<tr><td>${pcell(z, i)}</td><td>${esc(z.rolle || fname(z.funktionId))}<br><span class="hint"><span class="tag ${ARTtag[art(z)]}" style="font-size:10px">${artName(z)}</span> ${esc(menge(z))}</span></td><td class="n"><b>${chf0(budget(z))}</b></td><td class="n">${chf0(ist(s, z, 'H1'))}</td><td class="n">${chf0(ist(s, z, 'H2'))}</td><td class="n ${r < 0 ? 'neg' : ''}">${chf0(r)}</td>${tr ? '' : `<td><button class="btn sm" data-act="zuEdit" data-id="${z.id}" aria-label="Zuordnung bearbeiten">bearbeiten</button></td>`}</tr>`; }).join('') +
      andereRows(4) + (tr ? '</tbody></table>' : `</tbody><tfoot><tr><td>Total</td><td></td><td class="n">${chf0(pb)}</td><td class="n">${chf0(zs.reduce((a, z) => a + ist(s, z, 'H1'), 0))}</td><td class="n">${chf0(zs.reduce((a, z) => a + ist(s, z, 'H2'), 0))}</td><td class="n">${chf0(pb - zs.reduce((a, z) => a + istJahr(s, z), 0))}</td><td></td></tr></tfoot></table>`);
  } else {
    const hj = mode;
    const inp = (z, f, ph) => { const e = erf(s, hj, z.id) || {}; return `<input type="number" step="any" style="width:70px" data-erf="${z.id}" data-hj="${hj}" data-f="${f}" placeholder="${ph}" value="${esc(e[f] ?? '')}" class="${isSet(e[f]) ? '' : 'tsfehlt'}">`; };
    staff = `<table><thead><tr><th class="ns">Person</th><th class="ns">Funktion</th><th class="ns n">Ansatz</th><th class="ns n">Budget HJ</th><th class="ns">Erfassung</th><th class="ns n">Betrag</th><th class="ns">Beleg</th></tr></thead><tbody>` +
      zs.map((z, i) => { const e = erf(s, hj, z.id) || {}; const b = z.personId && (i === 0 || zs[i - 1].personId !== z.personId) ? (s.belege[hj]?.[z.personId]?.status || 'offen') : '';
        const m = art(z) === 'einheiten' ? inp(z, 'einheiten', einhWort(z, 1)) + ` <span class="hint">von ${num(z.einheitenBudget) / 2}</span>${ffVorschlag(s, hj, z)}` : art(z) === 'einsatz' ? inp(z, 'einsaetze', 'Eins.') : `<label class="hint"><input type="checkbox" data-erf="${z.id}" data-hj="${hj}" data-f="ok" ${e.ok ? 'checked' : ''} ${tr ? 'disabled title="bestätigt die Leitung"' : ''}> bestätigt</label>`;
        return `<tr><td>${pcell(z, i)}</td><td>${esc(z.rolle || fname(z.funktionId))}</td><td class="n muted">${art(z) === 'einheiten' ? chf(ansatzEff(z)) : art(z) === 'einsatz' ? chf(ansatzE(z)) : '–'}</td><td class="n">${chf0(tsHalb(z, hj))}</td><td>${m}</td><td class="n"><b data-istcell="${z.id}">${chf(ist(s, z, hj))}</b></td><td>${b ? `<span class="tag ${b === 'ausbezahlt' || b === 'freigegeben' ? 'pau' : b === 'offen' ? '' : 'eins'}">${esc(b)}</span>` : ''}</td></tr>`; }).join('') + andereRows(5) +
      `</tbody></table>`;
  }
  const posAll = bPos(s).filter(p => p.art !== 'ertrag');
  const posOpts = posAll.filter(p => !betr.has(p.id) && !(tkNeu(s) && TK_POS_WEG[p.id])).map(p => `<option value="${p.id}">${esc(p.gruppe)} · ${esc(p.name)}</option>`).join('');
  let rechts;
  if (mode === 'J') {
    const groups = [...new Set(posAll.map(p => p.gruppe))];
    const istPos = id => tsAusg(s, t.id).filter(a => a.positionId === id).reduce((a, x) => a + num(x.betrag), 0);
    const erk = !!s.teamEckdaten[BM_P];
    rechts = `<div class="toolbar" style="margin-bottom:6px"><b>Teambudget</b><span class="hint" style="margin-left:8px">Budget, Ist und Rest der Saison</span><span class="sp"></span>${budgetDarf() ? `<button class="btn sm" data-act="teamDetail" data-id="${t.id}">Budget bearbeiten</button>` : ''}</div>
      <div class="tw" style="max-height:none"><table><thead><tr><th class="ns">Position</th><th class="ns">Auszahlung</th><th class="ns n">Budget</th>${mode === 'J' ? '<th class="ns n">Ist</th><th class="ns n">Rest</th>' : ''}</tr></thead><tbody>` +
      groups.map(g => { const ps = posAll.filter(p => p.gruppe === g && (num(tb[p.id]) || istPos(p.id))); if (!ps.length) return ''; const gb = ps.reduce((a, p) => a + num(tb[p.id]), 0), gi = ps.every(p => betr.has(p.id)) ? (tr ? null : istE) : ps.some(p => betr.has(p.id)) ? null : ps.reduce((a, p) => a + istPos(p.id), 0); return `<tr class="grp"><td>${bRegel(s, g) ? `<b>${esc(g)}</b>` : esc(g)}${bRegel(s, g) ? `<br><span class="hint" style="font-weight:400">${esc(bRegel(s, g))}</span>` : ''}</td><td></td><td class="n">${chf0(gb)}</td>${gi === null ? '<td></td><td></td>' : `<td class="n">${chf0(gi)}</td><td class="n ${gb - gi < 0 ? 'neg' : ''}">${chf0(gb - gi)}</td>`}</tr>` + ps.map(p => { const iv = betr.has(p.id) ? null : istPos(p.id); const mn = erk && bmManuell(s, t.id, p.id); return `<tr><td style="padding-left:22px">${esc(p.name)}${erk && num(tb[p.id]) ? `<br><span class="hint" style="white-space:normal">${mn ? '<span class="tag eins">manuell</span> ' : ''}${esc(bmErkl(s, t.id, p.id).replace(/^manuell übersteuert /, ''))}</span>` : ''}</td><td>${auszZelle(s, t.id, p)}</td><td class="n">${chf0(tb[p.id])}</td>${mode === 'J' ? (iv === null ? '<td class="n muted" colspan="2">siehe Staff</td>' : `<td class="n">${chf0(iv)}</td><td class="n ${num(tb[p.id]) - iv < 0 ? 'neg' : ''}">${chf0(num(tb[p.id]) - iv)}</td>`) : ''}</tr>`; }).join(''); }).join('') +
      `</tbody><tfoot><tr><td>Aufwand total</td><td></td><td class="n">${chf0(aufw)}</td>${mode === 'J' ? `<td class="n">${chf0((tr ? 0 : istE) + istA)}${tr ? '<br><span class="hint">ohne Entschädigungen</span>' : ''}</td><td class="n">${chf0(aufw - (tr ? 0 : istE) - istA)}</td>` : ''}</tr>${ertr ? `<tr><td>Ertrag</td><td></td><td class="n">${chf0(ertr)}</td>${mode === 'J' ? '<td></td><td></td>' : ''}</tr>` : ''}</tfoot></table></div>`;
  } else {
    const {liste, form} = spErfassung(s, t.id, mode), sa = spAbr(s, t.id, mode);
    rechts = `<div class="toolbar" style="margin-bottom:6px"><b>Teamspesen ${HJk[mode]}</b><span class="tag ${SP_STATUS[sa?.status || 'offen'][1]}" style="margin-left:8px">${SP_STATUS[sa?.status || 'offen'][0]}</span><span class="sp"></span><span class="hint">${chf0(istA)} von ${chf0(sachB / 2)}</span><a class="btn sm" data-act="spOpen" data-id="${t.id}" style="margin-left:8px">Abrechnung öffnen</a></div>
      ${tkKarte(s, t.id)}<div class="tw" style="max-height:none">${liste}</div>${form}` + (mb => mb.length ? `<div class="toolbar" style="margin:16px 0 6px"><b>Materialbezug ${HJk[mode]}</b><span class="sp"></span><span class="hint">vom Verein bezahlt, ohne Auszahlung</span></div>
      <div class="tw" style="max-height:none"><table><thead><tr><th class="ns">Datum</th><th class="ns">Material</th><th class="ns">Position</th><th class="ns">Foto</th><th class="ns n">CHF</th></tr></thead><tbody>${mb.map(x => `<tr><td class="muted">${esc(x.datum ? new Date(x.datum).toLocaleDateString('de-CH') : '')}</td><td>${esc(x.text.replace(/^Material: /, ''))}</td><td class="muted">${esc(D.budgetPositionen.find(p => p.id === x.positionId)?.name || x.positionId)}</td><td>${x.beleg ? `<a data-act="spBeleg" data-id="${esc(x.beleg)}" style="cursor:pointer">📎 öffnen</a>` : '<span class="muted">–</span>'}</td><td class="n">${x.gratis ? `<span class="tag">Schenkung</span> <span class="muted">(${chf(x.wert)})</span>` : chf(x.betrag)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td></td><td></td><td></td><td class="n">${chf(mb.reduce((a, x) => a + x.betrag, 0))}</td></tr></tfoot></table></div>` : '')(matTeamIst(s, t.id, mode));
  }
  const modes = [['J', 'Übersicht'], ['H1', '1. HJ erfassen'], ['H2', '2. HJ erfassen']];
  return `<div class="top"><h1>${sport ? 'Spieler' : 'Team-Seite'}</h1><div class="sel">${saisonSel(false)}</div></div>${subnavHTML()}${sport ? trReiter() : ''}
    <div class="tsmain"><div class="toolbar" style="align-items:flex-end;flex-wrap:wrap"><div><div class="hint">${esc(t.kategorie || '')} · ${esc(s.name)}</div>
      ${tr ? `<b style="font-size:22px">${esc(t.name)}</b></div>` : `<div style="display:flex;align-items:center;gap:6px"><details class="tspick" ${ui.tsPick ? 'open' : ''} ontoggle="ui.tsPick=this.open;if(this.open){const i=this.querySelector('input');i&&i.focus()}"><summary>${esc(t.name)} <span class="muted">▾</span></summary>
        <div class="tspop card"><input type="search" placeholder="Team suchen …" data-q="ts" value="${esc(ui.q.ts || '')}" style="width:100%;margin-bottom:6px"><div class="tslist">${pick}</div></div></details>
        <button class="btn sm" data-act="tsTeam" data-id="${prev?.id || ''}" ${prev ? '' : 'disabled'} title="${esc(prev?.name || '')}" aria-label="Vorheriges Team">‹</button><button class="btn sm" data-act="tsTeam" data-id="${next?.id || ''}" ${next ? '' : 'disabled'} title="${esc(next?.name || '')}" aria-label="Nächstes Team">›</button></div></div>`}<span class="sp"></span>
      <div class="tsseg" role="group" aria-label="Ansicht">${modes.map(([k, l]) => `<button class="${mode === k ? 'on' : ''}" data-act="tsMode" data-id="${k}">${l}</button>`).join('')}</div></div>
      ${tr ? gsMeineBanner(s) : ''}<div class="kpis">${tr ? kpisTr : kpis}</div>${istOffen(t.id) ? ffTeamKarte(s) : ''}
      <div class="tsgrid"><div><div class="toolbar" style="margin-bottom:6px"><b>Staff (${staffN})</b><span class="sp"></span>${ausDarf() && !istOffen(t.id) ? `<button class="btn sm" data-act="aushilfe" data-team="${t.id}" title="Jemand hat in diesem Team ausgeholfen: Person und Einheiten erfassen">＋ Aushilfe</button>` : ''}${mode === 'J' ? (tr ? '' : `<button class="btn sm" data-act="zuEdit" data-team="${t.id}">+ Person zuordnen</button>`) : '<span class="hint">Änderungen werden sofort gespeichert</span>'}</div><div class="tw" style="max-height:none">${staff}</div>
      ${gsTeamKarte(s, t)}</div><div>${rechts}</div></div>${mode === 'J' && !istOffen(t.id) && !sport ? buStartKarte([t.id], t.id) + tsMitglieder(t) : ''}</div>`;
};
