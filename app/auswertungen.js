"use strict";
/* ---------- Auswertungen: Vergleich mit Vorperiode ----------
   ui.q.stVgl: '' (aus), 'vorjahr' (gleiches Halbjahr bzw. ganze Saison davor) oder 'vorhj' (Halbjahr davor).
   ui.q.stPer: 'H1', 'H2' oder 'Jahr'. Ist kommt aus abrechnung() (vglDaten), also auch aus Nachtrag-Belegen.
   Budget wird immer mit der Saison davor verglichen. */
const stSaisonKurz = s => String(s?.name || s?.id || '').replace(/^Saison\s*/i, '').replace(/^20(\d\d)\/(\d\d)$/, '$1/$2');
function stIstDaten(s, per){   // Ist pro Person, Team, Bereich und Person@Team
  const hjs = per === 'Jahr' ? ['H1', 'H2'] : [per], out = {per: new Map(), team: new Map(), ber: new Map(), pt: new Map(), total: 0}, add = (m, k, b) => m.set(k, (m.get(k) || 0) + b);
  hjs.forEach(hj => { const ids = new Set(s.zuordnungen.filter(z => z.personId).map(z => z.personId).concat(Object.keys(s.belege?.[hj] || {})));
    ids.forEach(pid => { if (!idx.p[pid]) return; abrechnung(s, pid, hj).pos.forEach(x => { const tid = x.z.teamId || '', b = num(x.betrag); if (!b) return; if (tid ? !scOk(tid) : !scPersonOk(s, pid)) return;
      add(out.per, pid, b); add(out.team, tid, b); add(out.ber, idx.f[x.z.funktionId]?.bereich || 'Andere', b); add(out.pt, pid + '@' + tid, b); out.total += b; }); }); });
  return out;
}
function stBudgetDaten(s){   // Budget pro Person, Team, Bereich (nur Teams im Bereichsfilter)
  const out = {per: new Map(), team: new Map(), ber: new Map(), total: 0}, add = (m, k, b) => m.set(k, (m.get(k) || 0) + b);
  s.zuordnungen.filter(z => scOk(z.teamId)).forEach(z => { const b = budget(z); if (!b) return; if (z.personId) add(out.per, z.personId, b); add(out.team, z.teamId || '', b); add(out.ber, idx.f[z.funktionId]?.bereich || 'Andere', b); out.total += b; });
  return out;
}
function stVglSetup(s){
  const per = ['H1', 'H2', 'Jahr'].includes(ui.q.stPer) ? ui.q.stPer : (ui.hj || 'H1');
  let art = ['vorjahr', 'vorhj'].includes(ui.q.stVgl) ? ui.q.stVgl : '';
  if (per === 'Jahr' && art === 'vorhj') art = 'vorjahr';
  const vorS = vglRef(s, 'H1', 'vorjahr')?.s || null;
  const ref = !art ? null : per === 'Jahr' ? (vorS ? {s: vorS, hj: 'Jahr'} : null) : vglRef(s, per, art);
  const lab = (x, hj) => hj === 'Jahr' ? 'Saison ' + stSaisonKurz(x) : vglKurz({s: x, hj});
  return {per, art, vorS, ref, labJetzt: lab(s, per), labRef: ref ? lab(ref.s, ref.hj) : '',
    jetzt: ref ? stIstDaten(s, per) : null, damals: ref ? stIstDaten(ref.s, ref.hj) : null,
    bJetzt: ref ? stBudgetDaten(s) : null, bVor: ref && vorS ? stBudgetDaten(vorS) : null, istVorJahr: ref && vorS ? stIstDaten(vorS, 'Jahr') : null};
}
function stVglToolbar(s, v){
  const vorS = v.vorS, hjOpt = [['H1', '1. Halbjahr (Vorrunde)'], ['H2', '2. Halbjahr (Rückrunde)'], ['Jahr', 'Ganze Saison']];
  const vOpt = [['vorjahr', v.per === 'Jahr' ? 'Saison davor' : 'Vorjahr, gleiches Halbjahr'], ...(v.per === 'Jahr' ? [] : [['vorhj', 'Halbjahr davor']])]
    .map(([k, l]) => { const r = v.per === 'Jahr' ? (vorS ? {s: vorS, hj: 'Jahr'} : null) : vglRef(s, v.per, k); return r ? `<option value="${k}" ${v.art === k ? 'selected' : ''}>Vergleich: ${esc(l)} (${esc(r.hj === 'Jahr' ? 'Saison ' + stSaisonKurz(r.s) : vglKurz(r))})</option>` : ''; }).join('');
  return `<div class="toolbar stvgl"><select data-qs="stVgl" aria-label="Vergleich" title="Mit einer früheren Periode vergleichen"><option value="">Kein Vergleich</option>${vOpt}</select>${v.ref ? `<select data-qs="stPer" aria-label="Zeitraum">${hjOpt.map(([k, l]) => `<option value="${k}" ${v.per === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
    ${v.ref ? `<span class="muted">Budget ${esc(stSaisonKurz(s))} vs. ${vorS ? esc(stSaisonKurz(vorS)) : '–'} · Ist ${esc(v.labJetzt)} vs. ${esc(v.labRef)}</span>` : ''}</div>${v.ref ? stVglOffen(s, v.per) : ''}`;
}
function stVglOffen(s, per){   // Hinweis, wenn das aktuelle Halbjahr noch nicht abgeschlossen ist
  const hjs = per === 'Jahr' ? ['H1', 'H2'] : [per];
  const t = hjs.map(hj => { const zs = s.zuordnungen.filter(z => scOk(z.teamId) && entRelevant(s, hj, z)); const fertig = zs.filter(z => ['freigegeben', 'ausbezahlt'].includes(entSt(s, hj, z))).length;
    return zs.length && fertig < zs.length ? `${hj === 'H1' ? 'Vorrunde' : 'Rückrunde'} ${esc(stSaisonKurz(s))} noch offen: ${fertig} von ${zs.length} Funktionen freigegeben oder ausbezahlt` : ''; }).filter(Boolean);
  return t.length ? `<p class="hint">⚠ ${t.join(' · ')}. Der Ist-Vergleich ist erst fair, wenn alles abgerechnet ist.</p>` : '';
}
function stDelta(jetzt, vor, weg){   // Abweichung: ab CHF 300 und 25 % markiert; mehr = Warnfarbe, weniger = grün
  if (weg) return '<span class="vgld stweg" title="Damals einen Betrag, heute keiner">weg</span>';
  if (!vor && !jetzt) return '<span class="muted">–</span>';
  if (!vor) return `<span class="vgld neu${vglGross(jetzt, vor) ? ' hoch' : ''}" title="Damals kein Betrag">neu</span>`;
  const d = Math.round(jetzt - vor), g = vglGross(jetzt, vor);
  return `<span class="vgld${g ? (d > 0 ? ' hoch' : ' tief') : ''}" title="${pct(jetzt - vor, vor).replace(/^(\d)/, '+$1')} gegenüber damals">${d > 0 ? '+' : d < 0 ? '−' : '±'}${chf0(Math.abs(d))}</span>`;
}
const stDSum = (a, b) => `${stDelta(a, b)} <span class="muted">${b ? (a >= b ? '+' : '') + pct(a - b, b) : ''}</span>`;
/* Spalten Budget / Budget davor / Δ / Ist / Ist davor / Δ für eine Zeile mit r.b, r.bv, r.i, r.iv, r.weg */
function stVglCols(v, s){
  const bl = 'Budget ' + stSaisonKurz(s), bvl = 'Budget ' + (v.vorS ? stSaisonKurz(v.vorS) : 'davor');
  return [{key: 'b', label: bl, n: 1, h: r => r.b ? chf0(r.b) : '–'}, {key: 'bv', label: bvl, n: 1, h: r => r.bv ? `<span class="muted">${chf0(r.bv)}</span>` : '–'},
    {key: 'db', label: 'Δ Budget', n: 1, v: r => r.b - r.bv, h: r => stDelta(r.b, r.bv, r.weg && !r.b && r.bv > 0)},
    {key: 'i', label: 'Ist ' + v.labJetzt, n: 1, h: r => r.i ? chf0(r.i) : '–'}, {key: 'iv', label: 'Ist ' + v.labRef, n: 1, h: r => r.iv ? `<span class="muted">${chf0(r.iv)}</span>` : '–'},
    {key: 'di', label: 'Δ Ist', n: 1, v: r => r.i - r.iv, h: r => stDelta(r.i, r.iv, r.weg && !r.i && r.iv > 0)}];
}
const stVglFoot = rows => { const S = k => rows.reduce((a, r) => a + (r[k] || 0), 0), b = S('b'), bv = S('bv'), i = S('i'), iv = S('iv');
  return {b: `<b>${chf0(b)}</b>`, bv: chf0(bv), db: stDSum(b, bv), i: `<b>${chf0(i)}</b>`, iv: chf0(iv), di: stDSum(i, iv)}; };
const stAusVor = (v, m, k) => { const b = v.bVor?.[m].get(k) || 0, i = v.istVorJahr?.[m].get(k) || 0; return b ? i / b : null; };
V.statistik = () => {
  const s = S(); const tabs = {budget: 'Budget Teams', teams: 'Teams', bereiche: 'Bereiche', personen: 'Personen', trainer: 'Trainer-Kennzahlen', js: 'J+S', anw: 'Anwesenheit', saisons: 'Saisonvergleich'};
  let body = '';
  if (!tabs[ui.stat]) ui.stat = 'budget';
  const vglTab = ['personen', 'teams', 'bereiche'].includes(ui.stat), v = vglTab ? stVglSetup(s) : null;
  if (ui.stat === 'budget') body = V.teambudget();
  else if (ui.stat === 'teams' && v.ref) {
    const tids = new Set([...v.bJetzt.team.keys(), ...v.bVor?.team.keys() || [], ...v.jetzt.team.keys(), ...v.damals.team.keys()].filter(k => k && idx.t[k]));
    const rows = [...tids].map(tid => { const b = v.bJetzt.team.get(tid) || 0, i = v.jetzt.team.get(tid) || 0; return {t: idx.t[tid], b, bv: v.bVor?.team.get(tid) || 0, i, iv: v.damals.team.get(tid) || 0, aus: stAusVor(v, 'team', tid), weg: !b && !i}; });
    body = stVglToolbar(s, v) + `<div class="card"><h2>Teams: ${esc(v.labJetzt)} vs. ${esc(v.labRef)}</h2>${table('stvt', [{key: 'team', label: 'Team', v: r => r.t.name}, {key: 'kat', label: 'Kategorie', v: r => r.t.kategorie || ''}, ...stVglCols(v, s),
        {key: 'aus', label: 'Ausschöpfung ' + (v.vorS ? stSaisonKurz(v.vorS) : 'davor'), n: 1, v: r => r.aus ?? -1, h: r => r.aus === null ? '–' : `<span title="Ist ganze Saison ÷ Budget ${esc(stSaisonKurz(v.vorS))}"${r.aus < 0.75 ? ' class="vgld tief"' : ''}>${Math.round(r.aus * 100)} %</span>`}], rows, {sort: {key: 'b', dir: 'desc'}, foot: {team: '<b>Total</b>', ...stVglFoot(rows), aus: v.bVor?.total ? Math.round((v.istVorJahr?.total || 0) / v.bVor.total * 100) + ' %' : ''}, rowAttr: r => r.weg ? 'class="vglweg"' : ''})}
      <p class="hint">Ausschöpfung = was in der ganzen Saison ${esc(v.vorS ? stSaisonKurz(v.vorS) : '')} wirklich ausbezahlt wurde ÷ Budget jener Saison. Unter 75 % grün markiert: dort war das Budget grosszügig.</p></div>
      <div class="card"><h2>Ist ${esc(v.labJetzt)} vs. ${esc(v.labRef)} pro Team</h2>${bars(rows.filter(r => r.i || r.iv).sort((a, b) => b.i - a.i).map(r => ({l: r.t.name, a: r.iv, b: r.i, t: `${chf0(r.i)} / ${chf0(r.iv)}`})), ['Ist ' + v.labRef, 'Ist ' + v.labJetzt])}</div>`;
  } else if (ui.stat === 'teams') {
    const rows = teamCompareRows(s).sort((a, b) => b.pb - a.pb);
    body = stVglToolbar(s, v) + `<div class="card"><h2>Personalbudget vs. Ist pro Team</h2>${bars(rows.map(r => ({l: r.t.name, a: r.pb, b: r.i1 + r.i2, t: `${chf0(r.i1 + r.i2)} / ${chf0(r.pb)}`})), ['Budget Personen', 'Ist'])}</div>
      <div class="card"><h2>Teambudget Aufwand pro Team</h2>${bars(D.teams.filter(t => s.teamBudget[t.id]).map(t => ({l: t.name, a: teamAufwand(s, t.id), b: teamLohnSum(s, t.id), t: chf0(teamAufwand(s, t.id))})).sort((a, b) => b.a - a.a), ['Aufwand total', 'davon ' + bLohnL(s)])}</div>`;
  } else if (ui.stat === 'bereiche' && v.ref) {
    const ks = new Set([...v.bJetzt.ber.keys(), ...v.bVor?.ber.keys() || [], ...v.jetzt.ber.keys(), ...v.damals.ber.keys()]);
    const rows = [...ks].map(k => { const b = v.bJetzt.ber.get(k) || 0, i = v.jetzt.ber.get(k) || 0; return {k, b, bv: v.bVor?.ber.get(k) || 0, i, iv: v.damals.ber.get(k) || 0, aus: stAusVor(v, 'ber', k), weg: !b && !i}; });
    body = stVglToolbar(s, v) + `<div class="card"><h2>Bereiche: ${esc(v.labJetzt)} vs. ${esc(v.labRef)}</h2>${table('stvb', [{key: 'k', label: 'Bereich'}, ...stVglCols(v, s),
        {key: 'aus', label: 'Ausschöpfung ' + (v.vorS ? stSaisonKurz(v.vorS) : 'davor'), n: 1, v: r => r.aus ?? -1, h: r => r.aus === null ? '–' : Math.round(r.aus * 100) + ' %'}], rows, {sort: {key: 'b', dir: 'desc'}, foot: {k: '<b>Total</b>', ...stVglFoot(rows)}, rowAttr: r => r.weg ? 'class="vglweg"' : ''})}</div>`;
  } else if (ui.stat === 'bereiche') {
    const g = {}; s.zuordnungen.forEach(z => { const f = idx.f[z.funktionId]; const k = f?.bereich || 'Andere'; g[k] ||= {n: 0, b: 0, i1: 0, i2: 0, p: new Set()}; g[k].n++; g[k].b += budget(z); g[k].i1 += ist(s, z, 'H1'); g[k].i2 += ist(s, z, 'H2'); if (z.personId) g[k].p.add(z.personId); });
    const a = {}; s.zuordnungen.forEach(z => { const k = artName(z); a[k] ||= {b: 0, i: 0}; a[k].b += budget(z); a[k].i += istJahr(s, z); });
    const rows = Object.entries(g).map(([k, v]) => ({k, ...v, pn: v.p.size}));
    body = stVglToolbar(s, v) + `<div class="card"><h2>Nach Bereich</h2>${table('stb', [{key: 'k', label: 'Bereich'}, {key: 'n', label: 'Zuordnungen', n: 1}, {key: 'pn', label: 'Personen', n: 1},
        {key: 'b', label: 'Budget', n: 1, h: r => chf0(r.b)}, {key: 'i1', label: 'Ist 1. HJ', n: 1, h: r => chf0(r.i1)}, {key: 'i2', label: 'Ist 2. HJ', n: 1, h: r => chf0(r.i2)},
        {key: 'q', label: 'Ausschöpfung', n: 1, v: r => r.b ? (r.i1 + r.i2) / r.b : 0, h: r => pct(r.i1 + r.i2, r.b)}], rows, {sort: {key: 'b', dir: 'desc'}})}</div>
      <div class="card"><h2>Nach Abrechnungsart</h2>${bars(Object.entries(a).map(([k, v]) => ({l: k, a: v.b, b: v.i, t: `${chf0(v.i)} / ${chf0(v.b)}`})), ['Budget', 'Ist'])}</div>`;
  } else if (ui.stat === 'personen' && v.ref) {
    const vs = v.ref.s, jetztIds = new Set(s.zuordnungen.filter(z => z.personId && scOk(z.teamId)).map(z => z.personId));
    const ids = new Set([...jetztIds, ...v.jetzt.per.keys(), ...v.damals.per.keys(), ...v.bVor?.per.keys() || []].filter(id => idx.p[id]));
    const teamsVon = (x, id) => [...new Set(x.zuordnungen.filter(z => z.personId === id && scOk(z.teamId)).map(z => idx.t[z.teamId]?.id).filter(Boolean))].join(', ');
    const rows = [...ids].map(id => { const zs = s.zuordnungen.filter(z => z.personId === id && scOk(z.teamId)), weg = !jetztIds.has(id);
      return {p: idx.p[id], weg, n: zs.length, teams: weg ? teamsVon(v.vorS || vs, id) || teamsVon(vs, id) : teamsVon(s, id), b: v.bJetzt.per.get(id) || 0, bv: v.bVor?.per.get(id) || 0, i: v.jetzt.per.get(id) || 0, iv: v.damals.per.get(id) || 0, ahv: ahvPflichtig(s, id)}; })
      .filter(r => r.b || r.bv || r.i || r.iv);
    const nWeg = rows.filter(r => r.weg).length, nNeu = rows.filter(r => !r.weg && !r.bv && !r.iv).length;
    body = stVglToolbar(s, v) + `<div class="card"><h2>Alle Personen: ${esc(v.labJetzt)} vs. ${esc(v.labRef)}</h2>
      <p class="muted">${rows.length - nWeg} Personen heute · ${nNeu} neu (damals ohne Budget) · ${nWeg} damals dabei und heute ohne Funktion (grau, am Ende)</p>
      ${table('stpv', [{key: 'p', label: 'Person', v: r => pnameRev(r.p), sv: r => (r.weg ? 'zz' : '') + pnameRev(r.p)}, {key: 'teams', label: 'Teams', h: r => esc(r.teams) + (r.weg ? ' <span class="muted">(damals)</span>' : '')}, ...stVglCols(v, s),
        {key: 'n', label: 'Funktionen', n: 1}, {key: 'ahv', label: 'AHV-pflichtig', v: r => r.weg ? '' : r.ahv ? 'ja' : 'nein'}],
        [...rows.filter(r => !r.weg), ...rows.filter(r => r.weg)], {sort: ui.sort.stpv ? undefined : {key: 'b', dir: 'desc'}, foot: {p: '<b>Total</b>', ...stVglFoot(rows)}, rowAttr: r => r.weg ? 'class="vglweg"' : ''})}</div>`;
  } else if (ui.stat === 'personen') {
    const ids = [...new Set(s.zuordnungen.filter(z => z.personId).map(z => z.personId))];
    const rows = ids.map(id => { const zs = s.zuordnungen.filter(z => z.personId === id); return {p: idx.p[id], n: zs.length, teams: [...new Set(zs.map(z => idx.t[z.teamId]?.id))].join(', '), b: zs.reduce((a, z) => a + budget(z), 0), i1: zs.reduce((a, z) => a + ist(s, z, 'H1'), 0), i2: zs.reduce((a, z) => a + ist(s, z, 'H2'), 0), ahv: ahvPflichtig(s, id)}; }).filter(r => r.p);
    body = stVglToolbar(s, v) + `<div class="card"><h2>Top 15 Jahresbudget pro Person</h2>${bars(rows.sort((a, b) => b.b - a.b).slice(0, 15).map(r => ({l: pname(r.p), a: r.b, b: r.i1 + r.i2, t: chf0(r.b)})), ['Budget', 'Ist'])}</div>
      <div class="card"><h2>Alle Personen</h2>${table('stp', [{key: 'p', label: 'Person', v: r => pnameRev(r.p)}, {key: 'teams', label: 'Teams'}, {key: 'n', label: 'Funktionen', n: 1},
        {key: 'b', label: 'Budget', n: 1, h: r => chf0(r.b)}, {key: 'i1', label: 'Ist 1. HJ', n: 1, h: r => chf0(r.i1)}, {key: 'i2', label: 'Ist 2. HJ', n: 1, h: r => chf0(r.i2)},
        {key: 'ahv', label: 'AHV-pflichtig', v: r => r.ahv ? 'ja' : 'nein'}], rows, {sort: {key: 'b', dir: 'desc'}})}</div>`;
  } else if (ui.stat === 'js') body = jsAuswertung(s);
  else if (ui.stat === 'anw') body = anwAuswertung(s);
  else if (ui.stat === 'trainer') {
    const tz = s.zuordnungen.filter(z => art(z) === 'einheiten');
    const js = tz.filter(z => jsAuto() ? num(z.js) > 0 : num(z.js) >= 10).length;
    const einhB = tz.reduce((a, z) => a + num(z.einheitenBudget), 0);
    const einh = hj => tz.reduce((a, z) => a + num(erf(s, hj, z.id)?.einheiten), 0);
    const avgA = tz.length ? tz.reduce((a, z) => a + ansatzEff(z), 0) / tz.length : 0;
    const treueJahre = v => { const st = D.einstellungen.treueStufen || []; const i = st.findIndex(x => num(x.wert) === v); if (i < 0) return 'manuell'; const von = i ? num(st[i - 1].bis) + 1 : 0, bis = num(st[i].bis); return bis >= 99 ? `ab ${von} Jahren` : von === bis ? `${von} Jahr${von === 1 ? '' : 'e'}` : `${von}–${bis} Jahre`; };
    const dist = (k, vals) => vals.map(v => ({l: k === 'Treue' ? `Treue ${v} (${treueJahre(v)})` : `${k} ${v}`, a: tz.filter(z => num(z[k === 'Treue' ? 'treue' : k === 'J+S' ? 'js' : 'faktor']) === v).length})).map(x => ({...x, t: x.a + ' Zuordnungen'}));
    const uniq = k => [...new Set(tz.map(z => num(z[k])))].sort((a, b) => a - b);
    const tp = [...new Set(tz.map(z => z.personId).filter(Boolean))].map(id => idx.p[id]).filter(Boolean);
    const stOf = p => jsStatus(p, s).k, nSt = k => tp.filter(p => stOf(p) === k).length;
    const mitDip = tp.filter(p => dipRang(p) > 0).length;
    const dipName = p => { const st = DIP_STUFEN.find(([re]) => re.test(p.jsDiplom || '')); return st ? st[1] : 'kein Diplom'; };
    const dipDist = [...DIP_STUFEN.map(x => x[1]), 'kein Diplom'].map(k => ({l: k, a: tp.filter(p => dipName(p) === k).length})).filter(x => x.a).map(x => ({...x, t: `${x.a} Trainer · ${pct(x.a, tp.length)}`}));
    const JSL = {ok: 'gültig ganze Saison', warn: 'läuft vor Saisonende ab', red: 'abgelaufen', none: 'kein J+S-Datum'};
    const jsDist = Object.entries(JSL).map(([k, l]) => ({l, a: nSt(k), t: `${nSt(k)} Trainer · ${pct(nSt(k), tp.length)}`}));
    const katRows = liste('kategorien').map(k => { const ids = new Set(tz.filter(z => idx.t[z.teamId]?.kategorie === k).map(z => z.personId).filter(Boolean)); const ps = [...ids].map(id => idx.p[id]).filter(Boolean);
      return {k, n: ps.length, js: ps.filter(p => stOf(p) === 'ok' || stOf(p) === 'warn').length, dip: ps.filter(p => dipRang(p) > 0).length, bplus: ps.filter(p => dipRang(p) >= DIP_STUFEN.length - 3).length}; }).filter(r => r.n);
    const faellig = new Date(new Date().getFullYear() + 1, 11, 31);
    const bald = tp.filter(p => { const d = jsDatum(p.jsBis); return d && d <= faellig; }).sort((a, b) => jsDatum(a.jsBis) - jsDatum(b.jsBis));
    body = `<div class="kpis">
        <div class="kpi"><div class="l">Trainer (Personen)</div><div class="v">${tp.length}</div><div class="s">mit Abrechnung pro Einheit</div></div>
        <div class="kpi"><div class="l">J+S gültig</div><div class="v">${pct(nSt('ok') + nSt('warn'), tp.length)}</div><div class="s">${nSt('ok') + nSt('warn')} von ${tp.length}${nSt('warn') ? ` · ${nSt('warn')} laufen vor Saisonende ab` : ''}</div></div>
        <div class="kpi"><div class="l">J+S abgelaufen / fehlt</div><div class="v">${nSt('red') + nSt('none')}</div><div class="s">${nSt('red')} abgelaufen · ${nSt('none')} ohne Datum</div></div>
        <div class="kpi"><div class="l">Mit Trainerdiplom</div><div class="v">${pct(mitDip, tp.length)}</div><div class="s">${mitDip} von ${tp.length}</div></div>
        <div class="kpi"><div class="l">Diplom C oder höher</div><div class="v">${tp.filter(p => dipRang(p) >= DIP_STUFEN.length - 3).length}</div><div class="s">C, C+, B, B+</div></div></div>
      <div class="grid2"><div class="card"><h2>J+S-Status der Trainer</h2>${bars(jsDist)}</div>
      <div class="card"><h2>Trainerdiplome (höchste Stufe)</h2>${bars(dipDist)}</div>
      <div class="card"><h2>J+S und Diplome pro Kategorie</h2>${table('stjk', [{key: 'k', label: 'Kategorie'}, {key: 'n', label: 'Trainer', n: 1}, {key: 'js', label: 'J+S gültig', n: 1, h: r => `${r.js} <span class="muted">(${pct(r.js, r.n)})</span>`}, {key: 'dip', label: 'mit Diplom', n: 1, h: r => `${r.dip} <span class="muted">(${pct(r.dip, r.n)})</span>`}, {key: 'bplus', label: 'C oder höher', n: 1}], katRows)}</div>
      <div class="card"><h2>J+S-Wiederholungskurs fällig <small>gültig höchstens bis ${faellig.toLocaleDateString('de-CH')}</small></h2>${bald.length ? table('stjf', [{key: 'n', label: 'Trainer', v: r => pnameRev(r), h: r => esc(pname(r)) + jsBadge(r, s)}, {key: 'bis', label: 'J+S gültig bis', v: r => jsDatum(r.jsBis).getTime(), h: r => esc(r.jsBis)}, {key: 'd', label: 'Diplom', ns: 1, h: r => dipBadges(r, true)}], bald, {sort: {key: 'bis'}}) : '<p class="muted">Niemand.</p>'}</div></div>
      <div class="kpis" style="margin-top:16px">
        <div class="kpi"><div class="l">Trainer-Zuordnungen</div><div class="v">${tz.length}</div></div>
        <div class="kpi"><div class="l">J+S-Quote (Zuordnungen)</div><div class="v">${pct(js, tz.length)}</div><div class="s">${js} von ${tz.length}</div></div>
        <div class="kpi"><div class="l">Ø Ansatz pro Einheit</div><div class="v">${chf(avgA)}</div></div>
        <div class="kpi"><div class="l">Einheiten Budget / Jahr</div><div class="v">${chf0(einhB)}</div></div>
        <div class="kpi"><div class="l">Einheiten erfasst 1. HJ</div><div class="v">${chf0(einh('H1'))}</div><div class="s">${pct(einh('H1'), einhB / 2)} vom HJ-Budget</div></div>
        <div class="kpi"><div class="l">Einheiten erfasst 2. HJ</div><div class="v">${chf0(einh('H2'))}</div><div class="s">${pct(einh('H2'), einhB / 2)} vom HJ-Budget</div></div></div>
      <div class="grid2"><div class="card"><h2>Verteilung J+S-Beitrag</h2>${bars(dist('J+S', uniq('js')))}</div>
      <div class="card"><h2>Verteilung Vereinstreue</h2>${bars(dist('Treue', uniq('treue')))}</div>
      <div class="card"><h2>Verteilung Faktor</h2>${bars(dist('Faktor', uniq('faktor')))}</div>
      <div class="card"><h2>Einheiten Budget vs. erfasst pro Team</h2>${bars(D.teams.map(t => { const z = tz.filter(z => z.teamId === t.id); return {l: t.name, a: z.reduce((a, z) => a + num(z.einheitenBudget), 0), b: z.reduce((a, z) => a + num(erf(s, 'H1', z.id)?.einheiten) + num(erf(s, 'H2', z.id)?.einheiten), 0)}; }).filter(x => x.a).map(x => ({...x, t: `${x.b} / ${x.a}`})), ['Budget', 'erfasst'])}</div></div>`;
  } else {
    // Ist aus abrechnung(): zählt auch Nachtrag-Belege (z. B. Juni-Import Rückrunde 25/26), die keine Erfassung haben
    const rows = D.saisons.map(x => { const zs = x.zuordnungen.filter(z => scOk(z.teamId)); return {s: x, n: zs.length, p: new Set(zs.map(z => z.personId).filter(Boolean)).size, b: zs.reduce((a, z) => a + budget(z), 0), i1: stIstDaten(x, 'H1').total, i2: stIstDaten(x, 'H2').total, tb: D.teams.filter(t => scOk(t.id)).reduce((a, t) => a + teamAufwand(x, t.id), 0)}; });
    body = `<div class="card"><h2>Saisons im Vergleich</h2>${table('sts', [{key: 'n0', label: 'Saison', v: r => r.s.name}, {key: 'st', label: 'Status', v: r => r.s.status}, {key: 'n', label: 'Zuordnungen', n: 1}, {key: 'p', label: 'Personen', n: 1},
      {key: 'tb', label: 'Teambudget Aufwand', n: 1, h: r => chf0(r.tb)}, {key: 'b', label: 'Budget Personen', n: 1, h: r => chf0(r.b)}, {key: 'i1', label: 'Ist 1. HJ', n: 1, h: r => chf0(r.i1)}, {key: 'i2', label: 'Ist 2. HJ', n: 1, h: r => chf0(r.i2)},
      {key: 'aus', label: 'Ausschöpfung', n: 1, v: r => r.b ? (r.i1 + r.i2) / r.b : 0, h: r => pct(r.i1 + r.i2, r.b)}], rows)}
      <p class="hint">Ist = ausbezahlte bzw. abgerechnete Entschädigungen, inklusive nachgetragener Auszahlungslisten. Ausschöpfung = Ist ÷ Budget Personen.</p></div>
      <div class="card"><h2>Budget Personen pro Saison</h2>${bars(rows.map(r => ({l: r.s.name, a: r.b, b: r.i1 + r.i2, t: chf0(r.b)})), ['Budget', 'Ist'])}</div>`;
  }
  return pageTop('Auswertungen') + `<div class="statv"><div class="tabs sttabsleiste">${Object.entries(tabs).map(([k, v]) => `<a data-act="stat" data-v="${k}" class="${ui.stat === k ? 'on' : ''}">${v}</a>`).join('')}</div>` + body + '</div>';
};

V.personen = () => {
  if (src?.kind === 'sb' && istTrainer()) return meinProfil();
  const s = S();
  const ohne = !!ui.q.peOhne, nurIban = !!ui.q.peIban && (src?.kind !== 'sb' || istAdmin());
  const rows = D.personen.filter(p => !(src?.kind === 'sb' && istTrainer()) || p.id === src.personId).filter(p => !nurIban || (!p.iban && s.zuordnungen.some(z => z.personId === p.id))).filter(p => scPersonOk(s, p.id)).filter(p => match('pe', p.vorname, p.nachname, p.ort, p.email, p.notiz, p.ccRollen)).map(p => ({p, zs: s.zuordnungen.filter(z => z.personId === p.id)})).filter(r => !ohne || (!r.zs.length && r.p.aktiv !== false));
  const nOhne = D.personen.filter(p => p.aktiv !== false && !s.zuordnungen.some(z => z.personId === p.id)).length;
  return pageTop('Staff', true, false) +
    `<div class="card"><h2>Personen <small>${D.personen.length} erfasst, Funktionen/Budget für ${esc(s.name)}</small></h2>
    <div class="toolbar">${searchBox('pe')}<label class="hint"><input type="checkbox" data-qcheck="peOhne" ${ohne ? 'checked' : ''}> nur ohne Zuteilung in ${esc(s.name)} (${nOhne})</label>${src?.kind !== 'sb' || istAdmin() ? `<label class="hint"><input type="checkbox" data-qcheck="peIban" ${nurIban ? 'checked' : ''}> nur ohne IBAN</label>` : ''}<span class="sp"></span><button class="btn" data-act="csvPersonen">CSV</button><button class="btn pri" data-act="personEdit">+ Person</button></div>
    ${table('pe', [
      {key: 'name', label: 'Name', v: r => pnameRev(r.p), h: r => `<a data-act="personDetail" data-id="${r.p.id}" style="cursor:pointer">${esc(r.p.vorname)} <b>${esc(r.p.nachname)}</b></a>${r.p.aktiv === false ? ' <span class="tag">inaktiv</span>' : ''}`},
      {key: 'js', label: 'J+S bis', v: r => jsDatum(r.p.jsBis)?.getTime() || 0, h: r => r.p.jsBis || r.zs.some(z => art(z) === 'einheiten') ? `${jsBadge(r.p, s).replace('class="jsb', 'style="margin-left:0" class="jsb')} <span class="muted">${esc(r.p.jsBis || '')}</span>` : '<span class="muted">–</span>'},
      {key: 'dip', label: 'Diplome', v: r => dipRang(r.p), h: r => dipBadges(r.p, true) || '<span class="muted">–</span>'},
      {key: 'fkt', label: 'Funktionen (Saison)', v: r => r.zs.length, h: r => esc(r.zs.map(z => `${z.rolle || fname(z.funktionId)} ${idx.t[z.teamId] ? '(' + z.teamId + ')' : ''}`).join(', ').slice(0, 70))},
      {key: 'budget', label: 'Budget Saison', n: 1, v: r => r.zs.reduce((a, z) => a + budget(z), 0), h: r => chf0(r.zs.reduce((a, z) => a + budget(z), 0))},
      {key: 'cc', label: 'Club Corner', v: r => r.p.ccRollen || '', h: r => ccSpalte(r.p)},
      {key: 'ort', label: 'Ort', v: r => `${r.p.plz} ${r.p.ort}`.trim()},
      {key: 'email', label: 'E-Mail', v: r => r.p.email},
      ...(src?.kind === 'sb' && rolle() === 'sportchef' ? [] : [{key: 'iban', label: 'IBAN', v: r => r.p.iban ? 'ja' : '', h: r => r.p.iban ? '✓' : '<span class="tag red">fehlt</span>'}]),
      {key: 'ahv', label: 'AHV', v: r => r.p.ahvPflicht, h: r => ({auto: 'auto', ja: 'pflichtig', nein: 'befreit'})[r.p.ahvPflicht || 'auto']},
      {key: 'x', label: '', ns: 1, h: r => `${ohne ? `<button class="btn sm" data-act="zuEdit" data-person="${r.p.id}">zuordnen</button> ` : ''}<button class="btn sm" data-act="personEdit" data-id="${r.p.id}">bearbeiten</button>`},
    ], rows, {sort: {key: 'name'}})}</div>`;
};

V.teams = () => {
  const s = S();
  const groups = bGruppen(s);
  ui.open ||= {};
  const showInactive = !!ui.q.teInaktiv;
  const q = (ui.q.tov || '').toLowerCase().trim();
  const trainer = src?.kind === 'sb' && istTrainer();
  const besetzung = trainer ? (src.besetzung || []).filter(b => b.saisonId === s.id && b.personId !== src.personId) : [];
  const meine = new Set([...s.zuordnungen.map(z => z.teamId), ...besetzung.map(b => b.teamId)]);
  const teams = D.teams.filter(t => trainer ? meine.has(t.id) : (showInactive || t.aktiv !== false || s.zuordnungen.some(z => z.teamId === t.id) || s.teamBudget[t.id]));
  const kats = [...new Set(teams.map(t => t.kategorie || 'Ohne Kategorie'))];
  let sumTb = 0, sumPb = 0, sumIst = 0, sumN = 0;
  const block = t => {
    const zs0 = s.zuordnungen.filter(z => z.teamId === t.id).sort((a, b) => (fname(a.funktionId) + pnameRev(idx.p[a.personId])).localeCompare(fname(b.funktionId) + pnameRev(idx.p[b.personId]), 'de'));
    const zs = []; zs0.forEach(z => { if (zs.includes(z)) return; zs.push(z); if (z.personId) zs0.filter(y => y !== z && y.personId === z.personId).forEach(y => zs.push(y)); });
    const nPers = new Set(zs.map(z => z.personId || z.id)).size;
    const hit = !q || t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q) || zs.some(z => pname(idx.p[z.personId]).toLowerCase().includes(q));
    if (!hit) return '';
    const tb = s.teamBudget[t.id] || {}, ek = s.teamEckdaten[t.id] || {};
    const aufw = teamAufwand(s, t.id), betr = teamLohnSum(s, t.id);
    const pb = zs.reduce((a, z) => a + budget(z), 0), i1 = zs.reduce((a, z) => a + ist(s, z, 'H1'), 0), i2 = zs.reduce((a, z) => a + ist(s, z, 'H2'), 0);
    sumTb += aufw; sumPb += pb; sumIst += i1 + i2; sumN += zs.length;
    const open = q ? true : !!ui.open[t.id];
    const menge = z => art(z) === 'einheiten' ? `${num(z.einheitenBudget)} ${einhWort(z, 1)} × ${chf(ansatzEff(z))}` : art(z) === 'einsatz' ? `${num(z.budgetEinsaetze)} Eins. × ${chf(ansatzE(z))}` : `${chf0(z.pauschaleH1)} + ${chf0(z.pauschaleH2)}`;
    const posRows = groups.map(g => {
      const ps = bPos(s).filter(p => p.gruppe === g && num(tb[p.id]));
      if (!ps.length) return '';
      const sum = ps.reduce((a, p) => a + num(tb[p.id]), 0);
      return `<tr class="grp"><td>${esc(g)}</td><td class="n">${chf0(sum)}</td></tr>` + ps.map(p => `<tr><td style="padding-left:22px">${esc(p.name)}</td><td class="n">${chf0(tb[p.id])}</td></tr>`).join('');
    }).join('');
    const eck = [['spieler', 'Spieler/innen'], ['einheiten', 'Einheiten/Jahr'], ['staff', 'Staff'], ['trainingsProWoche', 'Trainings/Woche'], ['meisterschaft', 'Meisterschaftsspiele']].filter(([k]) => isSet(ek[k])).map(([k, l]) => `${l}: <b>${num(ek[k])}</b>`).join(' · ');
    return `<details class="team" data-team="${t.id}" ${open ? 'open' : ''}>
      <summary><span class="chev">▸</span><span class="tn">${esc(t.name)} <span class="muted" style="font-weight:400">${esc(t.id)}</span>${t.aktiv === false ? ' <span class="tag">inaktiv</span>' : ''}</span>
        <span class="tk"><small>Personen</small>${nPers + besetzung.filter(b => b.teamId === t.id).length}</span>
        <span class="tk"><small>Teambudget</small>${chf0(aufw)}</span>
        <span class="tk"><small>${bLohnL(s)}</small>${chf0(betr)}</span>
        <span class="tk"><small>Budget Personen</small>${chf0(pb)}</span>
        <span class="tk"><small>Ist 1.+2. HJ</small>${chf0(i1 + i2)}</span>
        <span class="tk"><small>Diff. ${bLohnL(s)}</small><span class="${betr && betr - pb < 0 ? 'neg' : ''}">${betr ? chf0(betr - pb) : '–'}</span></span></summary>
      <div class="tbody">
        ${eck ? `<p class="hint" style="margin:0 0 10px">${eck}</p>` : ''}
        <div class="tgrid">
          <div><div class="toolbar" style="margin-bottom:6px"><b>Personen</b><span class="sp"></span><button class="btn sm" data-act="zuEdit" data-team="${t.id}">+ Person zuordnen</button></div>
            <div class="tw" style="max-height:none"><table><thead><tr><th class="ns">Person</th><th class="ns">Funktion</th><th class="ns">Club Corner</th><th class="ns">Abrechnung</th><th class="ns n">Menge × Ansatz</th><th class="ns n">Budget</th><th class="ns n">Ist 1. HJ</th><th class="ns n">Ist 2. HJ</th><th class="ns"></th></tr></thead><tbody>
            ${besetzung.filter(b => b.teamId === t.id).map(b => `<tr><td>${esc(`${b.nachname || ''} ${b.vorname || ''}`.trim() || 'offen')}</td><td>${esc(b.rolle || b.funktion || '')}</td><td></td><td colspan="6" class="muted">Beträge nur für Leitung sichtbar</td></tr>`).join('')}
            ${zs.map((z, i) => { const wd = i > 0 && z.personId && zs[i - 1].personId === z.personId; return `<tr${wd ? ' class="zwd"' : ''}><td>${wd ? '<span class="muted" style="padding-left:14px">↳ 2. Funktion</span>' : z.personId ? `<a data-act="personDetail" data-id="${z.personId}" style="cursor:pointer">${esc(pname(idx.p[z.personId]))}</a>${jsBadge(idx.p[z.personId], s, z)}` : '<span class="tag red">offen</span>'}</td><td>${esc(z.rolle || fname(z.funktionId))}</td><td>${wd ? '' : ccSpalte(idx.p[z.personId])}</td><td><span class="tag ${ARTtag[art(z)]}">${artName(z)}</span></td><td class="n muted">${menge(z)}</td><td class="n"><b>${chf0(budget(z))}</b></td><td class="n">${chf0(ist(s, z, 'H1'))}</td><td class="n">${chf0(ist(s, z, 'H2'))}</td><td><button class="btn sm" data-act="zuEdit" data-id="${z.id}">bearbeiten</button></td></tr>`; }).join('') || '<tr><td colspan="9" class="empty">Noch keine Personen</td></tr>'}
            </tbody><tfoot><tr><td>Total</td><td></td><td></td><td></td><td></td><td class="n">${chf0(pb)}</td><td class="n">${chf0(i1)}</td><td class="n">${chf0(i2)}</td><td></td></tr></tfoot></table></div></div>
          <div><div class="toolbar" style="margin-bottom:6px"><b>Budgetpositionen</b><span class="sp"></span>${budgetDarf() ? `<button class="btn sm" data-act="teamDetail" data-id="${t.id}">Budget bearbeiten</button>` : ''}</div>
            <div class="tw" style="max-height:none"><table class="bpos"><tbody>${posRows || '<tr><td class="empty">Kein Teambudget erfasst</td></tr>'}</tbody>
            ${posRows ? `<tfoot><tr><td>Aufwand total</td><td class="n">${chf0(aufw)}</td></tr>${teamErtrag(s, t.id) ? `<tr><td>Ertrag</td><td class="n">${chf0(teamErtrag(s, t.id))}</td></tr><tr><td>DB</td><td class="n ${teamErtrag(s, t.id) - aufw < 0 ? 'neg' : 'pos'}">${chf0(teamErtrag(s, t.id) - aufw)}</td></tr>` : ''}</tfoot>` : ''}</table></div></div>
        </div></div></details>`;
  };
  const body = kats.map(k => {
    const tb0 = sumTb, pb0 = sumPb, n0 = sumN, ts = teams.filter(t => (t.kategorie || 'Ohne Kategorie') === k);
    const h = ts.map(block).join(''); if (!h) return '';
    const key = '__kat_' + k, open = q || trainer ? true : !!ui.open[key];
    return `<details class="katgrp" data-team="${esc(key)}" ${open ? 'open' : ''}><summary><span class="chev">▸</span><span class="kn">${esc(k)}</span>
      <span class="muted">${ts.length} ${ts.length === 1 ? 'Team' : 'Teams'} · ${sumN - n0} Personen · Teambudget ${chf0(sumTb - tb0)} · Budget Personen ${chf0(sumPb - pb0)}</span></summary>${h}</details>`;
  }).join('');
  return pageTop('Teams', true) +
    `<div class="card"><h2>Team-Übersicht ${esc(s.name)} <small>Klick auf ein Team zum Auf- und Zuklappen</small></h2>
    <div class="toolbar">${searchBox('tov', 'Team oder Person suchen …')}
      <label class="hint"><input type="checkbox" data-qcheck="teInaktiv" ${showInactive ? 'checked' : ''}> inaktive zeigen</label><span class="sp"></span>
      <button class="btn" data-act="teamsOpen" data-v="1">Alle aufklappen</button><button class="btn" data-act="teamsOpen" data-v="">Alle zuklappen</button></div>
    ${body || '<div class="empty">Keine Teams</div>'}
    <div class="toolbar" style="margin-top:12px;justify-content:flex-end;gap:18px"><span>Personen: <b>${sumN}</b></span><span>Teambudget: <b>${chf0(sumTb)}</b></span><span>Budget Personen: <b>${chf0(sumPb)}</b></span><span>Ist: <b>${chf0(sumIst)}</b></span></div></div>
    <details class="card stamm" ${ui.open.__stamm ? 'open' : ''} data-team="__stamm"><summary><b>Teams verwalten (Stammdaten)</b></summary><div style="margin-top:12px">
    <div class="toolbar"><span class="sp"></span><button class="btn pri" data-act="teamEdit">+ Team</button></div>
    ${table('te', [
      {key: 'id', label: 'Kürzel'}, {key: 'name', label: 'Name'}, {key: 'kategorie', label: 'Kategorie'},
      {key: 'aktiv', label: 'Aktiv', v: r => r.aktiv !== false ? 'ja' : 'nein'},
      {key: 'sys', label: 'Systeme', v: r => TEAM_SYS.filter(([k]) => teamSys(r.id, k)).map(([, l]) => l).join(', '), h: r => teamSysTags(r.id) || '<span class="muted">–</span>'},
      {key: 'sp', label: 'Spieler/innen', n: 1, v: r => num((s.teamEckdaten[r.id] || {}).spieler)},
      {key: 'n', label: 'Personen (Saison)', n: 1, v: r => s.zuordnungen.filter(z => z.teamId === r.id).length},
      {key: 'aufw', label: 'Teambudget Aufwand', n: 1, v: r => teamAufwand(s, r.id), h: r => chf0(teamAufwand(s, r.id))},
      {key: 'x', label: '', ns: 1, h: r => `<button class="btn sm" data-act="teamEdit" data-id="${r.id}">bearbeiten</button>`},
    ], D.teams)}</div></details>`;
};

V.funktionen = () => { const fbOk = fbBereit(), fbErr = ui.fb?.err, fbSp = src?.kind === 'sb' && fbErr !== 'fehlt', ohneFkt = istGS();
  return pageTop('Funktionskatalog', false) + (fbErr === 'fehlt' && (istAdmin() || istGS()) ? '<div class="notice warn">Der Funktionskatalog ist noch nicht eingerichtet: Der Admin muss einmal das SQL «funktion_beschrieb.sql» im Supabase SQL Editor ausführen.</div>' : '') + `<div class="card"><h2>Funktionen <small>Abrechnungsart, Standardansätze${fbSp ? ' und Beschrieb' : ''}</small></h2>
    <div class="toolbar"><span class="hint">Pro Einheit: Ansatz aus Grundbeitrag, J+S, Vereinstreue und Faktor (pro Zuordnung). Pauschal: Betrag pro Halbjahr. Pro Einsatz: Ansatz × Einsätze, plus Pauschale ab X Einsätzen.${fbSp ? ' Der Beschrieb gilt ab einer Saison und nennt keine Beträge.' : ''}</span><span class="sp"></span>${fbSp ? '<button class="btn" data-act="fbKatalogPdf">📄 Katalog als PDF</button>' : ''}${ohneFkt ? '' : '<button class="btn pri" data-act="fktEdit">+ Funktion</button>'}</div>
    ${table('fk', [
      {key: 'name', label: 'Funktion'}, {key: 'bereich', label: 'Bereich'},
      {key: 'abrechnung', label: 'Abrechnung', h: r => `<span class="tag ${ARTtag[r.abrechnung]}">${ART[r.abrechnung]}</span>`},
      {key: 'spesenanteil', label: 'Spesenanteil %', n: 1},
      {key: 'pauschaleHJ', label: 'Pauschale / HJ', n: 1, h: r => r.abrechnung === 'pauschal' ? chf0(r.pauschaleHJ) : ''},
      {key: 'ansatzEinsatz', label: 'Ansatz / Einsatz', n: 1, h: r => r.abrechnung === 'einsatz' ? chf(r.ansatzEinsatz) : ''},
      {key: 'bonus', label: 'Pauschale ab Einsätzen', n: 1, h: r => r.abrechnung === 'einsatz' && num(r.bonusAb) ? `${chf0(r.bonus)} ab ${r.bonusAb}` : ''},
      {key: 'n', label: 'Zuordnungen (Saison)', n: 1, v: r => S().zuordnungen.filter(z => z.funktionId === r.id).length},
      ...(fbSp ? [{key: 'fb', label: 'Beschrieb', v: r => fbNeuste(r.id)?.version || 0, h: r => { const b = fbNeuste(r.id); return !fbOk ? '<span class="muted">…</span>' : b ? `<span class="tag pau">✓ ${esc(fbSK(b.saisonAb))} · v${esc(b.version)}</span>` : '<span class="tag red">fehlt</span>'; }}] : []),
      {key: 'x', label: '', ns: 1, h: r => `${fbSp && fbOk && (fbDarf() || fbNeuste(r.id)) ? `<button class="btn sm" data-act="fbEdit" data-id="${r.id}">${fbNeuste(r.id) ? 'Beschrieb' : '+ Beschrieb'}</button> ` : ''}${ohneFkt ? '' : `<button class="btn sm" data-act="fktEdit" data-id="${r.id}">bearbeiten</button>`}`},
    ], D.funktionen)}</div>`; };

V.benutzer = () => src?.kind === 'sb' && istAdmin() && src.mfaSperre ? pageTop('Benutzer', false) : src?.kind === 'sb' && istAdmin() ? pageTop('Benutzer', false) + '<div class="card" id="benutzerCard"><h2>Benutzer &amp; Rollen</h2><p class="muted">Lade …</p></div>' : pageTop('Benutzer', false) + '<div class="card empty">Nur für Admins.</div>';
V.importe = () => V.einstellungen();
V.einstellungen = () => {
  const v = D.verein, E = D.einstellungen;
  const imp = ui.view === 'importe', tabs = imp ? [['import', 'Club Corner & Sportmember']] : [['verein', 'Verein & Ansätze'], ['listen', 'Listen & Saisons'], ...(src?.kind === 'sb' && istAdmin() ? [['mail', 'Mailversand']] : []), ['daten', 'Daten']];
  if (imp && (readOnly() || (src?.kind === 'sb' && !istAdmin()))) return pageTop('Importe', false) + '<div class="card empty">Nur für Admins.</div>';
  if (!tabs.some(t => t[0] === ui.einTab)) ui.einTab = tabs[0][0];
  setTimeout(() => document.querySelectorAll('#main [data-etab]').forEach(el => el.style.display = el.dataset.etab === ui.einTab ? '' : 'none'), 0);
  return pageTop(imp ? 'Importe' : 'Einstellungen', false) + `<div class="seg etabs" style="margin-bottom:14px${imp ? ';display:none' : ''}">${tabs.map(([k, l]) => `<button class="${ui.einTab === k ? 'on' : ''}" data-act="einTab" data-id="${k}">${l}</button>`).join('')}</div>` +
    `<div class="grid2" data-etab="verein"><div class="card"><h2>Verein (für Belege)</h2><div class="form">
      ${fi('v.name', 'Vereinsname', v.name)}${fi('v.kurz', 'Kürzel', v.kurz)}${fi('v.adresse', 'Adresse', v.adresse)}${fi('v.plz', 'PLZ', v.plz)}${fi('v.ort', 'Ort', v.ort)}${fi('v.email', 'E-Mail', v.email)}${fi('v.iban', 'IBAN Vereinskonto (Zahlungsdatei)', v.iban ? ibanFormat(v.iban) : '')}
      ${fi('v.visum', 'Visum / Unterschrift Verein', v.visum)}<label class="full">Zahlungshinweis auf Beleg<textarea data-set="v.zahlungshinweis">${esc(v.zahlungshinweis)}</textarea></label><label class="full">Lohnausweis Ziffer 15, Bemerkung (z. B. «Spesenreglement vom Kanton TG genehmigt am …»)<textarea data-set="e.lwBemerkung">${esc(E.lwBemerkung || '')}</textarea></label></div></div>
    <div class="card"><h2>Sozialversicherung & Ansätze</h2><div class="form">
      ${fi('e.ahvSatz', 'AHV/IV/EO/ALV Abzug %', E.ahvSatz, 'number')}${fi('e.ahvFreigrenze', 'Freigrenze Jahres-Lohn CHF', E.ahvFreigrenze, 'number')}
      <label>Basis AHV-Abzug<select data-set="e.ahvBasis"><option value="total" ${E.ahvBasis === 'total' ? 'selected' : ''}>Bruttobetrag (wie Excel)</option><option value="lohn" ${E.ahvBasis === 'lohn' ? 'selected' : ''}>nur Lohnanteil (ohne Spesen)</option></select></label>
      <label>Ausrüstungsgutschein statt Lohn<select data-set="e.lgAktiv"><option value="">aus</option><option value="1" ${E.lgAktiv ? 'selected' : ''}>ein, jede Person wählt selbst</option></select></label>
      ${fi('e.lgMax', 'Gutschein höchstens CHF pro Halbjahr', lgMax(), 'number')}
      <label>Gutschein im Lohnausweis<select data-set="e.lgLA"><option value="">nicht im Lohn, Hinweis in Ziffer 15</option><option value="lohn" ${E.lgLA === 'lohn' ? 'selected' : ''}>als Lohn in Ziffer 2.3 (Bruttolohn)</option><option value="nein" ${E.lgLA === 'nein' ? 'selected' : ''}>gar nicht aufführen</option></select></label>
      ${E.lgAktiv ? `<div class="calc">${src?.kind === 'sb' && !src.lgOk ? '<b>Noch nicht eingerichtet:</b> zuerst das SQL «lohn_gutschein.sql» in Supabase ausführen. ' : ''}${esc(LG_HINWEIS)} Bis das geklärt ist, ist «als Lohn in Ziffer 2.3» die vorsichtige Wahl.</div>` : ''}
      ${fi('e.ansatzGrund', 'Grundbeitrag pro Einheit (Standard)', E.ansatzGrund, 'number')}
      <label>J+S-Beitrag automatisch<select data-set="e.jsAuto"><option value="">nein, pro Zuordnung erfassen</option><option value="1" ${E.jsAuto ? 'selected' : ''}>ja, aus «J+S gültig bis» der Person</option></select></label>
      ${fi('e.jsBetrag', 'J+S-Beitrag pro Einheit, wenn gültig', jsBetrag(), 'number')}
      <div class="calc">${E.jsAuto ? `J+S automatisch: Wer zu Saisonbeginn (1. Juli) eine gültige J+S-Anerkennung hat, bekommt CHF ${chf(jsBetrag())} pro Einheit, alle anderen 0. Gilt für alle nicht abgeschlossenen Saisons. Das Datum kommt aus dem Club-Corner-Import oder wird bei der Person eingetragen.` : 'J+S-Beitrag: 10 = gültige J+S-Anerkennung, 2 = ohne.'} Vereinstreue: 0–1 Jahre = 0, 2–4 = 2, 5–9 = 4, ab 10 = 6. Faktor 1–5 (Leistungsteams 1.5–5, Youth League 2).</div></div></div></div>
    ${!readOnly() && (src?.kind !== 'sb' || istAdmin()) ? `<div class="card" id="ccCard" data-etab="import">${ccCard()}</div>` : ''}
    ${src?.kind === 'sb' && istAdmin() && !src.vorschau ? `<div class="card" id="mgImpCard" data-etab="import">${mgImportCard()}</div>` : ''}
    ${src?.kind === 'sb' && istAdmin() && !src.vorschau ? `<div class="card" id="smCard" data-etab="import">${smCard()}</div>` : ''}
    <div class="card" data-etab="listen"><h2>Auswahllisten <small>ein Eintrag pro Zeile, Reihenfolge = Reihenfolge im Dropdown</small></h2><div class="grid2">
      ${Object.entries(LISTEN).map(([k, l]) => { const fehlt = [...new Set(l.used().filter(x => x && !liste(k).includes(x)))]; return `<label>${l.label}<textarea data-liste="${k}" rows="8">${esc(liste(k).join('\n'))}</textarea>${fehlt.length ? `<span class="hint">Noch verwendet, aber nicht in der Liste: ${fehlt.map(esc).join(', ')}</span>` : ''}</label>`; }).join('')}</div>
      <p class="hint">Umbenennen hier ändert bestehende Funktionen und Teams nicht. Dafür die Funktion oder das Team bearbeiten.</p></div>
    ${src?.kind !== 'sb' || istAdmin() ? `<div class="card" data-etab="listen" id="zustCard">${zustCard()}</div>` : ''}
    <div class="card" data-etab="listen"><h2>Saisons</h2>
      ${table('sa', [{key: 'id', label: 'ID'}, {key: 'name', label: 'Name'}, {key: 'status', label: 'Status'}, {key: 'n', label: 'Zuordnungen', n: 1, v: r => r.zuordnungen.length}, {key: 'notiz', label: 'Notiz', h: r => `<span class="muted">${esc((r.notiz || '').slice(0, 80))}</span>`},
        {key: 'x', label: '', ns: 1, h: r => `<button class="btn sm" data-act="saisonEdit" data-id="${r.id}">bearbeiten</button>`}], D.saisons)}
      <div class="toolbar" style="margin-top:10px"><button class="btn pri" data-act="saisonNeu">+ Neue Saison</button></div></div>
    ${src?.kind === 'sb' ? `${istAdmin() ? '<div class="card" id="mailCard" data-etab="mail"><h2>Mailversand</h2><p class="muted">Lade …</p></div>' + defektEinstKarte() : ''}
    <div class="card" data-etab="daten"><h2>Daten</h2><p>Die Daten liegen in der Datenbank (Supabase). Jede Änderung wird sofort gespeichert. Eine Kopie als CSV wird jede Nacht ins Git-Repo <b>fcf-budget</b> geschrieben.</p>
      <div class="toolbar"><button class="btn" data-act="reloadData">Neu laden</button><button class="btn" data-act="exportJson">Export JSON</button><button class="btn" data-act="mdExport">Saison als Markdown</button></div></div>${taZugang()}` : `
    <div class="card" data-etab="daten"><h2>Daten</h2>
      <p>Die Daten liegen als CSV-Dateien im Git-Repo <b>fcf-budget</b>, Ordner <code>daten/</code>. ${src ? (readOnly() ? 'Geöffnet im Nur-Lesen-Modus.' : `Verbunden mit Ordner <b>${esc(src.root.name)}</b>. Jede Änderung wird sofort in die Dateien geschrieben.`) : 'Kein Ordner verbunden.'}</p>
      <p class="hint">Ablauf: vor dem Arbeiten in GitHub Desktop "Pull", danach hier "Neu laden". Nach dem Arbeiten in GitHub Desktop "Commit" und "Push".</p>
      <div class="toolbar"><button class="btn pri" data-act="connect">Repo-Ordner verbinden</button><button class="btn" data-act="reloadData">Neu laden</button>
        <button class="btn" data-act="import">Alte Daten übernehmen (.js/.json)</button>
        <button class="btn" data-act="exportJson">Export JSON</button><button class="btn" data-act="mdExport">Saison als Markdown (berichte/)</button></div></div>`}`;
};
const fi = (k, l, v, type = 'text') => `<label>${esc(l)}<input type="${type}" ${type === 'number' ? 'step="any"' : ''} data-set="${k}" value="${esc(v ?? '')}"></label>`;
