"use strict";
/* ---------- Tabellen ---------- */
function table(id, cols, rows, opt = {}){
  const st = ui.sort[id] || opt.sort || {};
  if (st.key) {
    const c = cols.find(c => c.key === st.key);
    if (c) {
      const val = c.sv || c.v || (r => r[c.key]);
      rows = [...rows].sort((a, b) => { const x = val(a), y = val(b); const r = (typeof x === 'number' && typeof y === 'number') ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'de', {numeric: true}); return st.dir === 'desc' ? -r : r; });
    }
  }
  const head = cols.map(c => `<th class="${c.n ? 'n' : ''} ${c.ns ? 'ns' : ''}" ${c.ns ? '' : `data-act="sort" data-t="${id}" data-k="${c.key}"`}>${c.lh ?? esc(c.label)}${st.key === c.key ? (st.dir === 'desc' ? ' ▼' : ' ▲') : ''}</th>`).join('');
  const zeile = r => `<tr ${opt.rowAttr ? opt.rowAttr(r) : ''}>` + cols.map(c => `<td class="${c.n ? 'n' : ''}${c.kurz ? ' kurz' : ''}"${c.kurz ? ` title="${esc(c.v ? c.v(r) : r[c.key])}"` : ''}>${c.h ? c.h(r) : esc(c.v ? c.v(r) : r[c.key])}</td>`).join('') + '</tr>';
  let body;
  if (opt.group) {   // Gruppen-Kopfzeilen (z. B. pro Team), innerhalb der Gruppe gilt die Sortierung
    const g = opt.group, m = new Map();
    rows.forEach(r => { const k = g.key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
    body = [...m.keys()].sort((a, b) => g.order(a) - g.order(b)).map(k => `<tr class="tgrp" ${g.attr ? g.attr(k) : ''}><td colspan="${cols.length}" data-l="">${g.head(k, m.get(k))}</td></tr>` + m.get(k).map(zeile).join('')).join('');
  } else body = rows.map(zeile).join('');
  const foot = opt.foot ? `<tfoot><tr>${cols.map(c => `<td class="${c.n ? 'n' : ''}">${opt.foot[c.key] ?? ''}</td>`).join('')}</tr></tfoot>` : '';
  return `<div class="tw"><table class="fix1"><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${cols.length}" class="empty">Keine Einträge</td></tr>`}</tbody>${foot}</table></div>`;
}
const searchBox = (id, ph = 'Suchen …') => `<input type="search" placeholder="${ph}" data-q="${id}" value="${esc(ui.q[id] || '')}" style="min-width:220px">`;
const match = (id, ...vals) => { const q = (ui.q[id] || '').toLowerCase().trim(); return !q || vals.join(' ').toLowerCase().includes(q); };
function bars(items, legend){
  const max = Math.max(1, ...items.map(i => Math.max(i.a, i.b || 0)));
  return (legend ? `<div class="legend"><span><i style="background:var(--bar1);opacity:.22"></i>${legend[0]}</span><span><i style="background:var(--bar1)"></i>${legend[1]}</span></div>` : '') +
    `<div class="bars">` + items.map(i => `<div class="row"><div class="lbl" title="${esc(i.l)}">${esc(i.l)}</div><div class="track"><div class="b b1" style="width:${i.a / max * 100}%"></div>${i.b !== undefined ? `<div class="b b2" style="width:${i.b / max * 100}%"></div>` : ''}</div><div class="val">${i.t ?? chf0(i.a)}</div></div>`).join('') + `</div>`;
}

/* Auswertung Anwesenheit: pro Team und pro Spieler in Prozent der Einheiten des Kurses (aus dem NDS-Import) */
function anwAuswertung(s){
  if (src?.kind !== 'sb') return '<div class="card"><p class="muted">Nur mit der Online-Datenbank.</p></div>';
  if (!ui.anw || ui.anw.sid !== s.id) { anwLaden(s.id); return '<div class="card"><p class="muted">Lade Anwesenheit …</p></div>'; }
  if (ui.anw.laedt) return '<div class="card"><p class="muted">Lade Anwesenheit …</p></div>';
  if (ui.anw.fehler) return `<div class="card"><p class="neg">Anwesenheit nicht geladen: ${esc(ui.anw.fehler)}</p><p class="hint">Fehlt die Tabelle noch? Dann einmal <b>supabase/anwesenheit.sql</b> im Supabase SQL Editor ausführen.</p></div>`;
  const per = ['H1', 'H2', 'Jahr'].includes(ui.q.anwPer) ? ui.q.anwPer : 'H1', pc = (a, b) => b ? Math.round(a / b * 100) : null;
  const sp = new Map();
  ui.anw.rows.filter(r => per === 'Jahr' || r.halbjahr === per).filter(r => scOk(r.teamId)).forEach(r => {
    const k = `${r.teamId}|${r.nachname}|${r.vorname}`, o = sp.get(k) || {teamId: r.teamId, nachname: r.nachname, vorname: r.vorname, an: 0, eh: 0, kurse: new Set()};
    o.an += num(r.anwesend); o.eh += num(r.einheiten); o.kurse.add(r.kurs); sp.set(k, o); });
  const spieler = [...sp.values()].map(o => ({...o, p: pc(o.an, o.eh)}));
  const teams = [...new Set(spieler.map(o => o.teamId))].map(tid => { const l = spieler.filter(o => o.teamId === tid), an = l.reduce((a, o) => a + o.an, 0), eh = l.reduce((a, o) => a + o.eh, 0);
    return {tid, t: idx.t[tid] || {name: tid}, n: l.length, kurse: [...new Set(l.flatMap(o => [...o.kurse]))], eh: Math.max(0, ...l.map(o => o.eh)), p: pc(an, eh), u50: l.filter(o => o.p !== null && o.p < 50).length, ue80: l.filter(o => o.p !== null && o.p >= 80).length}; })
    .sort((a, b) => num(a.t.pos) - num(b.t.pos));
  const ft = teams.some(t => t.tid === ui.q.anwTeam) ? ui.q.anwTeam : '';
  const farbe = p => p === null ? 'var(--muted)' : p >= 80 ? '#2f9e6e' : p >= 50 ? '#d99a1e' : 'var(--accent)';
  const balken = p => p === null ? '<span class="muted">–</span>' : `<span class="anwb"><i style="width:${p}%;background:${farbe(p)}"></i></span><b style="color:${farbe(p)}">${p} %</b>`;
  const perSel = `<select data-qs="anwPer">${[['H1', '1. Halbjahr (Vorrunde)'], ['H2', '2. Halbjahr (Rückrunde)'], ['Jahr', 'Ganze Saison']].map(([k, l]) => `<option value="${k}" ${per === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const teamSel = `<select data-qs="anwTeam"><option value="">Alle Teams</option>${teams.map(t => `<option value="${esc(t.tid)}" ${ft === t.tid ? 'selected' : ''}>${esc(t.t.name)}</option>`).join('')}</select>`;
  if (!teams.length) return `<div class="card"><h2>Anwesenheit pro Spieler</h2><div class="toolbar">${perSel}</div><p class="hint">Noch keine Daten für diese Auswahl. Die Anwesenheit kommt aus dem NDS-Import unter Entschädigung (Anwesenheitslisten als Excel). Ein Import nach dem 4.12.2026 speichert pro Teilnehmer/-in, wie oft sie oder er da war.</p></div>`;
  const alleN = spieler.length, alleP = pc(spieler.reduce((a, o) => a + o.an, 0), spieler.reduce((a, o) => a + o.eh, 0));
  const kpi = (l, v, sub) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  const kpis = `<div class="kpis">${kpi('Ø Anwesenheit', alleP === null ? '–' : alleP + ' %', `${teams.length} ${teams.length === 1 ? 'Team' : 'Teams'} mit NDS-Import`)}${kpi('Spielerinnen und Spieler', alleN, 'in den NDS-Kursen')}${kpi('ab 80 %', spieler.filter(o => o.p >= 80).length, 'sehr regelmässig')}${kpi('unter 50 %', spieler.filter(o => o.p !== null && o.p < 50).length, 'selten da')}</div>`;
  const tTab = table('stanwt', [
    {key: 't', label: 'Team', v: r => r.t.name, h: r => `<a data-act="anwTeam" data-id="${esc(r.tid)}" style="cursor:pointer"><b>${esc(r.t.name)}</b></a><br><small class="muted">NDS ${esc(r.kurse.join(', '))}</small>`},
    {key: 'n', label: 'Spieler', n: 1}, {key: 'eh', label: 'Einheiten', n: 1},
    {key: 'p', label: 'Ø Anwesenheit', v: r => r.p ?? -1, h: r => balken(r.p)},
    {key: 'ue80', label: 'ab 80 %', n: 1}, {key: 'u50', label: 'unter 50 %', n: 1, h: r => r.u50 ? `<span class="neg">${r.u50}</span>` : '0'}], teams);
  const sl = spieler.filter(o => !ft || o.teamId === ft);
  const sTab = table('stanws', [
    {key: 'name', label: 'Spieler/in', v: r => `${r.nachname} ${r.vorname}`, h: r => `${esc(r.vorname)} <b>${esc(r.nachname)}</b>`},
    {key: 'an', label: 'Anwesend', n: 1}, {key: 'eh', label: 'Einheiten', n: 1},
    {key: 'p', label: 'Anwesenheit', v: r => r.p ?? -1, h: r => balken(r.p)}], sl,
    {sort: {key: 'p', dir: 'desc'}, ...(ft ? {} : {group: {key: r => r.teamId, order: k => num(idx.t[k]?.pos), head: (k, l) => `<b>${esc(idx.t[k]?.name || k)}</b> <span class="muted">· ${l.length} Spieler · Ø ${teams.find(t => t.tid === k)?.p ?? '–'} %</span>`}})});
  return `<div class="card"><h2>Anwesenheit pro Team</h2><div class="toolbar">${perSel}<span class="muted">Anteil der Einheiten des Kurses, an denen jemand da war</span></div>${kpis}${tTab}</div>
    <div class="card"><h2>Anwesenheit pro Spieler${ft ? ' · ' + esc(idx.t[ft]?.name || ft) : ''}</h2><div class="toolbar">${teamSel}</div>${sTab}
    <p class="hint">Anwesenheit = Anzahl Einheiten mit Eintrag in der NDS-Anwesenheitsliste geteilt durch alle durchgeführten Einheiten des Kurses im Halbjahr (Training und Wettkampf, mindestens jemand anwesend). Wer später ins Team kam, hat dadurch einen tieferen Wert. Ein neuer NDS-Import ersetzt die Werte des Kurses.</p></div>`;
}

/* Auswertung J+S: Budget (Einsätze und CHF) gegen die Teilnehmer-Einsätze aus dem NDS-Import.
   Budget-Einsätze = J+S-Budget CHF ÷ CHF-Satz (= Faktor × Spieler × Einheiten). Ist CHF = Ist-Einsätze × CHF-Satz. Halbjahr = halbes Jahresbudget. */
function jsAuswertung(s){
  bmS = s; const satz = bmPar('jsSatz'), fak = bmPar('jsFaktor'); bmS = null;
  const per = ['H1', 'H2', 'Jahr'].includes(ui.q.jsPer) ? ui.q.jsPer : 'H1', ant = per === 'Jahr' ? 1 : 0.5;
  const z1 = v => (Math.round(v * 10) / 10).toLocaleString('de-CH'), z0 = v => Math.round(v).toLocaleString('de-CH');
  const rows = D.teams.filter(t => scOk(t.id)).map(t => {
    const e = s.teamEckdaten[t.id] || {}, bChf = num((s.teamBudget[t.id] || {}).js) * ant, ist = jsIst(s, t.id, per);
    const r = {t, kat: t.kategorie || '', ist, sp: num(e.spieler), bEh: num(e.einheiten) * ant, bChf, bEin: satz ? bChf / satz : 0, iEin: ist.tn, iChf: ist.tn * satz};
    r.bPro = r.sp ? r.bEin / r.sp : 0; r.iPro = ist.n ? ist.tn / ist.n : 0; r.diff = ist.da ? r.iChf - r.bChf : null; r.q = ist.da && r.bChf ? r.iChf / r.bChf : null;
    return r; }).filter(r => r.bChf || r.ist.da).sort((a, b) => num(a.t.pos) - num(b.t.pos));
  const mit = rows.filter(r => r.ist.da), sum = (rs, k) => rs.reduce((a, r) => a + r[k], 0);
  const bAll = sum(rows, 'bChf'), bMit = sum(mit, 'bChf'), iAll = sum(mit, 'iChf'), d = iAll - bMit;
  const kpi = (l, v, sub, cls = '') => `<div class="kpi"><div class="l">${l}</div><div class="v ${cls}">${v}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  const perL = {H1: '1. Halbjahr', H2: '2. Halbjahr', Jahr: 'ganze Saison'}[per];
  const kopf = `<div class="toolbar"><select data-qs="jsPer">${[['H1', '1. Halbjahr (Vorrunde)'], ['H2', '2. Halbjahr (Rückrunde)'], ['Jahr', 'Ganze Saison']].map(([k, l]) => `<option value="${k}" ${per === k ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="muted">CHF ${satz.toFixed(2)} pro Einsatz · Faktor ${fak}</span></div>`;
  const kpis = `<div class="kpis">${kpi('J+S Budget', chf0(bAll), `${z0(bAll / (satz || 1))} Einsätze · ${perL}`)}${kpi('J+S Ist (NDS)', mit.length ? chf0(iAll) : '–', `${z0(sum(mit, 'iEin'))} Einsätze · ${mit.length} von ${rows.length} Teams importiert`)}${kpi('Abweichung', mit.length ? (d > 0 ? '+' : '') + chf0(d) : '–', mit.length ? `gegen Budget der importierten Teams (${chf0(bMit)})` : 'noch kein NDS-Import', d < 0 ? 'neg' : d > 0 ? 'pos' : '')}${kpi('Erfüllung', pct(iAll, bMit), 'Ist ÷ Budget, importierte Teams')}</div>`;
  const leer = '<span class="muted">–</span>', paar = (r, i, bud) => `${r.ist.da ? `<b>${i}</b>` : leer} <small class="muted">/ ${bud}</small>`;
  const sumN = mit.reduce((a, r) => a + r.ist.n, 0), sumBe = sum(rows, 'bEin'), sumIe = sum(mit, 'iEin');
  const tab = table('stjs', [
    {key: 't', label: 'Team', v: r => r.t.name, h: r => `<b>${esc(r.t.name)}</b><br><small class="muted">${r.ist.da ? 'NDS ' + esc(r.ist.kurse.join(', ')) : 'kein NDS-Import'}</small>`},
    {key: 'n', label: 'Teilnehmende', lh: 'Teilnehmende <br><small>NDS / Budget</small>', n: 1, v: r => r.ist.n, h: r => paar(r, z0(r.ist.n), z0(r.sp))},
    {key: 'eh', label: 'Einheiten', lh: 'Einheiten <br><small>NDS / Budget</small>', n: 1, v: r => r.ist.eh, h: r => paar(r, z0(r.ist.eh), z0(r.bEh))},
    {key: 'iPro', label: 'Einsätze pro Teilnehmende', lh: 'Einsätze pro Teiln. <br><small>NDS / Budget</small>', n: 1, h: r => paar(r, z1(r.iPro), z1(r.bPro))},
    {key: 'iEin', label: 'Einsätze', lh: 'Einsätze <br><small>NDS / Budget</small>', n: 1, h: r => paar(r, z0(r.iEin), z0(r.bEin))},
    {key: 'iChf', label: 'CHF', lh: 'CHF <br><small>Ist / Budget</small>', n: 1, h: r => paar(r, chf0(r.iChf), chf0(r.bChf))},
    {key: 'diff', label: 'Abweichung', n: 1, v: r => r.diff ?? -1e9, h: r => r.diff === null ? leer : `<span class="${r.diff < 0 ? 'neg' : 'pos'}">${r.diff > 0 ? '+' : ''}${chf0(r.diff)}</span>`},
    {key: 'q', label: 'Erfüllung', n: 1, v: r => r.q ?? -1, h: r => r.q === null ? leer : pct(r.iChf, r.bChf)}], rows,
    {foot: {t: '<b>Total</b>', n: `<b>${z0(sumN)}</b> <small class="muted">/ ${z0(sum(rows, 'sp'))}</small>`, iEin: `<b>${z0(sumIe)}</b> <small class="muted">/ ${z0(sumBe)}</small>`, iChf: `<b>${chf0(iAll)}</b> <small class="muted">/ ${chf0(bAll)}</small>`, diff: mit.length ? `<span class="${d < 0 ? 'neg' : 'pos'}">${d > 0 ? '+' : ''}${chf0(d)}</span>` : '', q: pct(iAll, bMit)}});
  const balken = mit.length ? `<div class="card"><h2>CHF pro Team: Budget und Ist</h2>${bars(mit.map(r => ({l: r.t.name, a: r.bChf, b: r.iChf, t: `${chf0(r.iChf)} / ${chf0(r.bChf)}`})), ['Budget', 'Ist (NDS)'])}</div>` : '';
  const hjLaeuft = per !== 'H2' && new Date().toISOString().slice(0, 10) <= hjRange(s, 'H1')[1];
  return `<div class="card"><h2>J+S: Budget und NDS im Vergleich</h2>${kopf}${kpis}
    <p class="hint">Budget-Einsätze = J+S-Budget ÷ CHF ${satz.toFixed(2)} (= Faktor ${fak} × Spieler × Einheiten)${per === 'Jahr' ? '' : ', fürs Halbjahr die Hälfte des Jahresbudgets'}. Ist = alle Anwesenheiten der Teilnehmenden aus den NDS-Anwesenheitslisten × CHF ${satz.toFixed(2)}. Die Zahlen kommen aus dem NDS-Import unter Entschädigung. Ein neuer Import des Halbjahrs ersetzt die Werte des Kurses.${hjLaeuft ? ' <b>Das 1. Halbjahr läuft noch bis 31.12.</b>, die Ist-Werte sind also noch nicht vollständig.' : ''}</p>${tab}</div>${balken}`;
}

/* ---------- Symbole: eigene Linien-Icons (24×24), Schlüssel = Ansicht bzw. Hilfe-Thema ---------- */
const ICONS = {
  platzplan: 'M3 5h18v14H3zM12 5v14M3 9.5h3v5H3M21 9.5h-3v5h3M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  mein: 'M3 10.5 12 3l9 7.5M5 9.5V20h14V9.5M10 20v-6h4v6',
  dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  statistik: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  teamseite: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM5.3 11h13.4',
  bewertung: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z',
  teambudget: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 8l3.3 2.4-1.3 3.9h-4l-1.3-3.9zM12 3v5M15.3 10.4l4.5-1.6M14 14.3l2.8 3.8M10 14.3l-2.8 3.8M8.7 10.4 4.2 8.8',
  budgetmatrix: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  budgetlog: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7v5l3.5 2',
  personenbudget: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7zM3 20c0-3.3 2.7-6 6-6M17 13a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM17 15.5v3',
  erfassung: 'M8 3.5h8v3H8zM6.5 5H5v15.5h14V5h-1.5M8.5 13l2.5 2.5 4.5-5',
  zutun: 'M4 6.5l1.5 1.5L8.5 5M4 12.5l1.5 1.5 3-3M4 18.5l1.5 1.5 3-3M11.5 7H20M11.5 13H20M11.5 19H20',
  spesen: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  zahlungslauf: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5zM6 10v4M18 10v4',
  auszahlung: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  abschluss: 'M5 21V4M5 4h11l-2 3.5 2 3.5H5M9 15.5l2 2 4-4',
  sponsoren: 'M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M3 21h18M8 8h3M8 12h3M8 16h3',
  material: 'M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9',
  ausstattung: 'M8 3 4 5.5 2.5 10l3 1.2V21h13V11.2l3-1.2L20 5.5 16 3c-.5 1.7-2 2.8-4 2.8S8.5 4.7 8 3z',
  einloesen: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 6v2M14 11v2M14 16v2',
  defekt: 'M14.5 4a4.5 4.5 0 0 0-4.2 6.1L4 16.4 7.6 20l6.3-6.3A4.5 4.5 0 0 0 20 9.5l-2.8 2.8-3-.5-.5-3L16.5 6A4.5 4.5 0 0 0 14.5 4z',
  defekte: 'M8 3.5h8v3H8zM6.5 5H5v15.5h14V5h-1.5M9 11h6M9 15h6',
  patronate: 'M12 13a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM8.6 11.6 7 21l5-2.8 5 2.8-1.6-9.4',
  abmelden: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M10 13l4 4M14 13l-4 4',
  personen: 'M12 11a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM4.5 21c0-4.1 3.4-7.5 7.5-7.5s7.5 3.4 7.5 7.5',
  teams: 'M6 21V3M6 4h12l-3 4.5 3 4.5H6',
  funktionen: 'M4 9h9.5a5.5 5.5 0 1 1-5.5 5.5V12H4zM13.5 9 20 6v3',
  training: 'M8 4v16M16 4v16M8 8h8M8 12h8M8 16h8M5 20h6M13 20h6',
  spiele: 'M4 3h16v18H4zM4 12h16M8.5 3v3h7V3M8.5 21v-3h7v3M9 9h.01M15 9h.01M12 15.5h.01',
  aufstellung: 'M4 3h16v18H4zM4 12h16M8.5 3v3h7V3M8.5 21v-3h7v3M9 9h.01M15 9h.01M12 15.5h.01',
  namen: 'M3 5.5h18v13H3zM9 12.5a2.25 2.25 0 1 0 0-4.5a2.25 2.25 0 1 0 0 4.5zM5.5 16.5c.6-2 1.9-2.8 3.5-2.8s2.9.8 3.5 2.8M14.5 9.5h4M14.5 12.5h4M14.5 15.5h2.5',
  teamzuordnung: 'M3 6h6v4H3zM15 6h6v4h-6zM3 14h6v4H3zM15 14h6v4h-6zM9 8h6M9 16h6M12 8v8',
  mitglieder: 'M4 7.5h3l1.5-2h7l1.5 2h3v11.5H4zM12 16.5a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7z',
  anmeldungen: 'M10 11a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM3 21c0-3.9 3.1-7 7-7 1.4 0 2.6.4 3.7 1M18 14v6M15 17h6',
  benutzer: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7zM2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 13.8c2 .9 3.5 3 3.5 5.7',
  einstellungen: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  webseite: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3c-5 5.5-5 12.5 0 18M12 3c5 5.5 5 12.5 0 18',
  clubcorner: 'M12 3l7.5 2.5v6c0 4.5-3 7.5-7.5 9.5c-4.5-2-7.5-5-7.5-9.5v-6zM9 12l2 2l4-4',
  smlink: 'M9 11a3 3 0 1 0 0-6a3 3 0 1 0 0 6zM3 19c0-3.5 2.5-5.5 6-5.5s6 2 6 5.5M16 5.300a3 3 0 0 1 0 5.400M17.5 14c2.200.7 3.5 2.5 3.5 5',
  matchcenter: 'M4 5h16v14H4zM12 5v14M4 9.5h3v5H4M20 9.5h-3v5h3M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5',
  nds: 'M5 5h14v15H5zM9 3v4M15 3v4M5 10h14M9 15l2 2l4-4',
  nextcloud: 'M7 18.5a4 4 0 0 1-.5-8a5.5 5.5 0 0 1 10.7-1a4.5 4.5 0 0 1 .3 9z',
  bexio: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 15h7M9 18h4',
  hilfe: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01',
  start: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM10 8.5v7l5.5-3.5z',
  menue: 'M4 7h16M4 12h16M4 17h16',
  sportchef: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9zM12 11.5v1',
  zahlungen: 'M3 9.5 12 4l9 5.5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18',
  nachtrag: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM12 8v6M9 11h6',
  lohnausweis: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
  belegezip: 'M4 4h16v5H4zM5 9v11h14V9M10 13h4',
  rueckmeldung: 'M4 5h16v11H9l-5 4z',
  ansicht: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  app: 'M7 3h10v18H7zM11 18h2',
  mehr: 'M4 7h16M4 12h16M4 17h16',
  reload: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5',
  hell: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  dunkel: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  logout: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
  ueberblick: 'M5 4h14v16H5zM8.5 8h7M8.5 12h7M8.5 16h4',
  vorschau: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z'
};
ICONS.gutschein = ICONS.schuhgeld = ICONS.konsum = ICONS.einloesen;
ICONS.person = 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM4.5 20.5c.9-3.6 3.9-6 7.5-6s6.6 2.4 7.5 6M17 4.5h4M17 8h4';
ICONS.importe = ICONS.mitgliederabgleich || ICONS.einstellungen;
ICONS.vereinbarungen = 'M6 3h9l4 4v5M15 3v4h4M9 11h6M9 15h3M6 3v18h6M14 21l.8-2.8 5-5 2 2-5 5z';
ICONS.berichte = 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 8.5h7M7 12h7M7 15.5h4';
ICONS.newsneu = 'M4 10v4h3l8 4.5v-13L7 10zM18 9.5a3.5 3.5 0 0 1 0 5M8 14.5V19h3v-3';
ICONS.newsvideo = 'M3 6h12v12H3zM15 10.5l6-3.5v10l-6-3.5M7.5 9.5v5l4-2.5z';
ICONS.newsweb = 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17zM3.5 12h17M12 3.5c3 2.6 3 14.4 0 17M12 3.5c-3 2.6-3 14.4 0 17';
ICONS.medienstart = 'M5 4h14v16H5zM9 8.5h6M9 12h6M9 15.5h3';
ICONS.newsadmin = ICONS.einstellungen;
ICONS.whatsapp = 'M4 5h16v11H10l-5 4v-4H4zM8 9.5h8M8 12.5h5';
ICONS.buchungen = 'M4 6h16v14H4zM4 10h16M8 3.5v4M16 3.5v4M8.5 15l2.3 2.3 4.7-4.6';
ICONS.fussball = ICONS.angebote = 'M4 4.5h16v15H4zM8 4.5v15M11.5 9h5M11.5 12.5h5M11.5 16h3';
ICONS.ffkurse = 'M4 6h16v14H4zM4 10h16M8 3.5v4M16 3.5v4M8 14h2M14 14h2M8 17h2';
ICONS.ffwarte = 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM12 8v4.5l3 2';
ICONS.ffverkauf = 'M3 6h18v12H3zM3 10h18M6.5 14.5h4';
ICONS.bus = 'M3 6h14l4 6v5H3zM3 12h18M8 6v6M13 6v6M7 17a1.7 1.7 0 1 0 .01 0M17 17a1.7 1.7 0 1 0 .01 0';
ICONS.hallen = 'M3 20V9l9-5 9 5v11M3 20h18M7 20v-8h10v8M7 16h10';
ICONS.kontakte = 'M4 5h16v14H4zM9 12a2 2 0 1 0 0-4a2 2 0 1 0 0 4zM5.8 16.5c.5-1.6 1.7-2.5 3.2-2.5s2.7.9 3.2 2.5M14.5 9.5h3.5M14.5 13h3.5';
ICONS.sponsoringpakete = 'M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8a1.4 1.4 0 0 1 0 2l-7 7a1.4 1.4 0 0 1-2 0zM8 8h.01';
ICONS.tagesplan = 'M4 5h16v14H4zM12 5v14M4 9.5h3v5H4M20 9.5h-3v5h3M12 9.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4';
ICONS.webseite = 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17';
ICONS.sponsorenstart = 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5.5h4V20';
ICONS.nummern = 'M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0M10.5 12l1.5-1v6';
/* Symbol als Inline-SVG, sonst der alte Text (Emoji) als Ersatz */
ICONS.ablauf = 'M5 6.5a2 2 0 1 0 .01 0M19 17.5a2 2 0 1 0 .01 0M7 6.5h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8';
const ico = (id, ersatz = '', inl = false) => ICONS[id] ? `<svg class="ico${inl ? ' inl' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[id]}"/></svg>` : ersatz;
const NAV = [
  ['Start', [['dashboard', '◧', 'Start'], ['statistik', '▤', 'Auswertungen']]],
  ['Teams und Personen', [['teamseite', '▣', 'Teams'], ['personen', '☺', 'Staff'], ['mitglieder', '📷', 'Mitglieder']]],
  ['Saison planen', [['funktionen', '⚙', 'Funktionskatalog'], ['budgetmatrix', '▦', 'Budget-Matrix'], ['personenbudget', '👤', 'Budget Personen'], ['vereinbarungen', '✍', 'Vereinbarungen']]],
  ['Abrechnen', [['erfassung', '✎', 'Entschädigung'], ['spesen', '🧾', 'Teamspesen'], ['zahlungslauf', '₣', 'Zahlungslauf'], ['auszahlung', '📄', 'Belege und Lohnausweise']]],
  ['Sport', [['bewertung', '⭐', 'Spielerbewertung'], ['aufstellung', '⚽', 'Aufstellung'], ['namen', '🎓', 'Namen lernen'], ['platzplan', '⚽', 'Platzplanung'], ['buchungen', '📅', 'Buchungen'], ['nummern', '👕', 'Nummern Mädchen']]],
  ['Material', [['material', '📦', 'Materiallager'], ['ausstattung', '🎽', 'Trainer-Ausstattung'], ['defekte', '📋', 'Defekte']]],
  ['Verein', [['anmeldungen', '📝', 'Neuanmeldungen'], ['sponsoren', '🏢', 'Sponsoring'], ['kontakte', '☎', 'Kontakte Webseite'], ['berichte', '📰', 'News'], ['fussball', '🎫', 'Angebote'], ['whatsapp', '💬', 'WhatsApp-Versand']]],
  ['System', [['benutzer', '👥', 'Benutzer'], ['einstellungen', '⚒', 'Einstellungen'], ['importe', '⇆', 'Importe'], ['hilfe', '?', 'Hilfe']]],
  /* Unterseiten: nicht im Menü, erreichbar über die Reiter (SUBNAV) und «Melden». Gruppe '_' wird nicht angezeigt. */
  ['_', [['person', '☺', 'Person'], ['teams', '⚑', 'Teamliste'], ['budgetlog', '🕘', 'Budget-Protokoll'], ['schuhgeld', '👟', 'Schuhgeld'], ['konsum', '🥤', 'Gutschein Beizli'], ['einloesen', '🎟', 'Gutschein einlösen'], ['defekt', '🛠', 'Defekt melden'], ['abmelden', '🚫', 'Training abmelden'], ['patronate', '🤝', 'Patronate'], ['mitgliederabgleich', '⇆', 'Mitglieder-Abgleich'], ['sportmember', '⇄', 'Sportmember-Teams'], ['teamzuordnung', '⇋', 'Team-Zuordnung'], ['angebote', '🎫', 'Kurse mit Startcode']]],
];
/* Reiter über verwandten Seiten (2.0): je Gruppe die Seiten, die zusammengehören. Gezeigt wird nur, was die Rolle sehen darf. */
const SUBNAV = [
  [['teamseite', 'Team-Seite'], ['teams', 'Teamliste']],
  [['budgetmatrix', 'Budget-Matrix'], ['budgetlog', 'Budget-Protokoll']],
  [['ausstattung', 'Trainer-Ausstattung'], ['schuhgeld', 'Schuhgeld'], ['konsum', 'Beizli'], ['einloesen', 'Gutschein einlösen']],
  [['sponsoren', 'Sponsoren'], ['patronate', 'Patronate']],
  [['defekte', 'Defekte'], ['defekt', 'Defekt melden'], ['abmelden', 'Training abmelden']],
  [['fussball', 'Fussball für Alle'], ['angebote', 'Kurse mit Startcode']],
  [['importe', 'Club Corner und Sportmember'], ['mitgliederabgleich', 'Mitglieder-Abgleich'], ['sportmember', 'Sportmember-Teams'], ['teamzuordnung', 'Team-Zuordnung']],
];
const SUBNAV_TRAINER = [[['spesen', 'Teamspesen'], ['erfassung', 'Einsätze'], ['personenbudget', 'Budget'], ['auszahlung', 'Dokumente']]];
const TR_UNTER = {teamseite: ['namen', 'bewertung'], spiele: ['aufstellung', 'berichte'], erfassung: ['personenbudget', 'auszahlung']};   // Trainer: Seiten ohne eigenen Menüpunkt
const navAn = id => ui.view === id || (id === 'personen' && ui.view === 'person') || (src?.kind === 'sb' && istTrainer() ? !!TR_UNTER[id]?.includes(ui.view) : false) || !(src?.kind === 'sb' && istTrainer()) && SUBNAV.some(g => g.some(x => x[0] === id) && g.some(x => x[0] === ui.view));
const navErlaubt = id => navListe().some(g => g[1].some(x => x[0] === id));
function subnavHTML(){
  if (!src) return '';
  const tr = src.kind === 'sb' && istTrainer(), grp = (tr ? SUBNAV_TRAINER : SUBNAV).find(g => g.some(x => x[0] === ui.view)); if (!grp) return '';
  const l = grp.filter(([id]) => navErlaubt(id)); if (l.length < 2) return '';
  return `<div class="seg etabs subnav" style="margin:-4px 0 14px">${l.map(([id, n]) => `<button class="${ui.view === id ? 'on' : ''}" data-act="nav" data-v="${id}">${esc(n)}</button>`).join('')}</div>`;
}
/* «Melden» oben: Defekt melden oder Training abmelden, für alle Rollen, die das dürfen */
const meldenDarf = () => !!src && (navErlaubt('defekt') || navErlaubt('abmelden'));
function meldenDialog(){
  const k = [['defekt', '🛠', 'Defekt melden', 'Etwas kaputt? Mit Foto an Anlage oder Material.'], ['abmelden', '🚫', 'Training abmelden', 'Fällt ein Training aus? Platz und Licht frei geben.']].filter(([id]) => navErlaubt(id));
  dialog('Melden', `<div style="display:grid;gap:10px">${k.map(([id, ic, l, h]) => `<button class="btn" value="${id}" style="text-align:left;padding:12px 14px;font-size:16px"><span style="display:inline-flex;vertical-align:-4px;margin-right:6px">${ico(id, ic)}</span><b>${l}</b><br><span class="hint">${h}</span></button>`).join('')}</div>`,
    `<button class="btn" value="cancel">Abbrechen</button>`, v => { if (v && v !== 'cancel') { ui.view = v; ui.sheet = false; render(); window.scrollTo(0, 0); } });
}
const ROLLEN = {admin: 'Admin', sportchef: 'Sportchef', vorstand: 'Vorstand', trainer: 'Trainer', funktionaer: 'Funktionär', shop: 'Shop', geschaeftsstelle: 'Geschäftsstelle', medien: 'Medien & Matchberichte'};
const ROLLEN_WAHL = [['trainer', 'Trainer'], ['funktionaer', 'Funktionär'], ['sportchef', 'Sportchef'], ['vorstand', 'Vorstand'], ['admin', 'Admin'], ['shop', 'Shop'], ['geschaeftsstelle', 'Geschäftsstelle'], ['medien', 'Medien & Matchberichte']];
const MB_ROLLEN = ['admin', 'geschaeftsstelle', 'sportchef', 'vorstand'];   // schreiben News für den ganzen Verein, gleich wie mb_leitung() in der Datenbank
const TRAINER_VIEWS = ['training', 'nummern', 'berichte', 'spiele', 'fussball', 'buchungen', 'aufstellung', 'namen', 'platzplan', 'patronate', 'sponsoren', 'kontakte', 'mein', 'defekt', 'defekte', 'abmelden', 'hilfe', 'bewertung', 'teamseite', 'spesen', 'material', 'personenbudget', 'erfassung', 'auszahlung', 'personen', 'teams', 'teambudget'];
const TRAINER_LABEL = {personenbudget: 'Mein Budget', erfassung: 'Meine Entschädigung', auszahlung: 'Meine Dokumente', personen: 'Mein Profil'};
const TRAINER_EDIT = ['training', 'nummern', 'berichte', 'spiele', 'fussball', 'buchungen', 'aufstellung', 'platzplan', 'patronate', 'sponsoren', 'kontakte', 'mein', 'defekt', 'defekte', 'abmelden', 'bewertung', 'erfassung', 'personen', 'spesen', 'material', 'teamseite'];

/* Suche nach Person oder Team (Leitung): Desktop oben im Menü, Handy über 🔍 */
function sucheListe(){
  const s = S(), aktiv = new Set(s.zuordnungen.map(z => z.personId));
  return [...D.personen.filter(p => p.aktiv !== false || aktiv.has(p.id)).map(p => [pname(p) + ' · Person', 'p', p.id]),
    ...D.teams.filter(t => t.aktiv !== false && ansImBereich(t)).map(t => [t.name + ' · Team', 't', t.id])];
}
const sucheDatalist = () => `<datalist id="sucheListe">${sucheListe().map(([l]) => `<option value="${esc(l)}">`).join('')}</datalist>`;
function sucheGo(v){
  const q = String(v || '').trim().toLowerCase(); if (!q) return false;
  const l = sucheListe(), hit = l.find(x => x[0].toLowerCase() === q) || l.find(x => x[0].toLowerCase().startsWith(q)) || l.find(x => x[0].toLowerCase().includes(q));
  if (!hit) { toast('Nichts gefunden'); return false; }
  if (hit[1] === 't') { ui.tsTeam = hit[2]; ui.view = 'teamseite'; ui.sheet = false; render(); window.scrollTo(0, 0); }
  else setTimeout(() => personDetail(hit[2]), 0);
  return true;
}
function sucheDialog(){
  dialog('Suchen', `<input id="sucheMob" list="sucheListe" placeholder="Person oder Team" style="width:100%;font-size:16px;padding:10px" autofocus>${sucheDatalist()}`,
    `<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Öffnen</button>`, () => {});
  const i = $('#sucheMob'), go = () => { const v = i.value; $('#dlg').close('cancel'); sucheGo(v); };
  i.addEventListener('change', () => { if (sucheListe().some(x => x[0] === i.value)) go(); });
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); go(); };
  setTimeout(() => i.focus(), 50);
}
