"use strict";
/* ----- Namen lernen: Zuordnen, Karteikarten, Memory, Übersicht (nach der Vorlage der Sportleitung) ----- */
const nlDarf = () => foDarf() && (foLeitung() || trSport(trTeam()));
const nlTeams = () => foLeitung() ? D.teams.filter(t => t.aktiv !== false) : spMeineTeams(S());
function nlSpieler(tid){
  const sp = new Set((ui.nlSp || []).filter(x => x.teamId === tid && x.aktiv !== false).map(x => String(x.id)));
  // Teams der Spielerbewertung (G bis D): deren Spielerliste gilt, sie ist von der Sportleitung geprüft
  if (sp.size) return (ui.foRows || []).filter(m => sp.has(String(m.ccId)));
  const l = (ui.foRows || []).filter(m => m.spieler !== false && (m.appTeams || []).includes(tid));
  // Trainer/Funktionäre, die anderswo spielen, stehen in Club Corner auch bei ihrem Team: weglassen, wenn sie über 5 Jahre vom Team-Median abweichen
  const jg = l.filter(m => !m.trainer && !m.funktionaer).map(m => +mgJahr(m.geburtstag)).filter(Boolean).sort((a, b) => a - b), med = jg[Math.floor(jg.length / 2)];
  return med ? l.filter(m => sp.has(String(m.ccId)) || !(m.trainer || m.funktionaer) || Math.abs(+mgJahr(m.geburtstag) - med) <= 5) : l;
}
const nlMit = tid => nlSpieler(tid).filter(m => m.foto);
const nlMisch = a => { a = a.slice(); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
const nlName = m => ui.nl?.vn ? m.vorname : `${m.vorname} ${m.nachname}`;
async function nlLaden(){
  if (ui.nlLaedt || (ui.foRows && ui.nlSp)) return; ui.nlLaedt = true;
  try { await foLaden(); ui.nlSp = await sbAll('spieler').catch(() => []); } finally { ui.nlLaedt = false; }
  if (ui.view === 'namen') { nlStart(); render(); }
}
function nlStart(liste){
  const n = ui.nl ||= {mode: 'quiz', vn: false, memN: 8};
  const teams = nlTeams().filter(t => nlSpieler(t.id).length);
  if (!teams.some(t => t.id === n.team)) n.team = teams[0]?.id || nlTeams()[0]?.id || '';
  Object.assign(n, {deck: nlMisch(liste || nlMit(n.team)).map(m => String(m.ccId)), i: 0, r: 0, f: 0, miss: [], ans: null, opts: null, auf: false, mem: null});
  if (n.mode === 'memo') nlMemo();
}
function nlMemo(){
  const n = ui.nl, src2 = nlMisch(nlMit(n.team)).slice(0, n.memN);
  n.mem = {cards: nlMisch(src2.flatMap((m, k) => [{k, typ: 'bild', id: String(m.ccId)}, {k, typ: 'name', id: String(m.ccId)}])), offen: [], fertig: [], zuege: 0, paare: src2.length, sperre: false, t0: Date.now(), falsch: []};
}
V.namen = () => {
  const top = pageTop('Namen lernen', false);
  if (!nlDarf()) return top + '<div class="card empty">Namen lernen gibt es für Trainer mit Team und für die Sportleitung.</div>';
  if (!ui.foRows || !ui.nlSp) { nlLaden(); return top + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (!ui.nl) nlStart();
  const n = ui.nl, teams = nlTeams().filter(t => nlSpieler(t.id).length), alle = nlSpieler(n.team), mit = alle.filter(m => m.foto);
  if (!teams.length) return top + `<div class="card empty">Noch keine Spielerinnen und Spieler gefunden.${foLeitung() ? ' Die Teams kommen aus dem Club Corner Import und der Team-Zuordnung (Mitglieder-Abgleich › «Teams für NDS zuordnen»).' : ' Die Geschäftsstelle importiert sie aus Club Corner.'}</div>`;
  const kopf = (trAn() ? '' : teams.length > 3 ? `<div class="nlteamsel"><select data-nlteam aria-label="Team">${teams.map(t => `<option value="${esc(t.id)}" ${t.id === n.team ? 'selected' : ''}>${esc(t.name)} (${nlSpieler(t.id).length})</option>`).join('')}</select></div>`
      : `<div class="nlteams">${teams.map(t => `<button class="${t.id === n.team ? 'on' : ''}" data-act="nlTeam" data-id="${esc(t.id)}">${esc(t.name)}<small>${nlSpieler(t.id).length}</small></button>`).join('')}</div>`) + `
    <div class="nltabs">${[['quiz', 'Zuordnen'], ['flash', 'Karteikarten'], ['memo', 'Memory'], ['list', 'Übersicht']].map(([k, l]) => `<button class="${n.mode === k ? 'on' : ''}" data-act="nlModus" data-id="${k}">${l}</button>`).join('')}</div>`;
  let body = '', stand = '';
  if (n.mode === 'list') { foUrls(alle.map(m => m.ccId)); stand = `${alle.length} Spieler/innen, ${mit.length} mit Foto`;
    body = `<div class="nlgrid">${alle.map(m => { const u = foUrl(m); return `<figure>${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : `<div class="nlph">${esc((m.vorname || '')[0] || '')}${esc((m.nachname || '')[0] || '')}</div>`}<figcaption><b>${esc(m.vorname)}</b>${n.vn ? '' : ' ' + esc(m.nachname)}<br><small>Jg. ${esc(mgJahr(m.geburtstag))}</small></figcaption></figure>`; }).join('')}</div>`; }
  else if (!mit.length) body = '<div class="card empty">In diesem Team hat noch niemand ein Foto. Die Übersicht zeigt alle Namen.</div>';
  else if (n.mode === 'memo') { const g = n.mem; foUrls(g.cards.map(c => c.id)); stand = `Züge ${g.zuege} · Paare ${g.fertig.length / 2}/${g.paare}`;
    body = `<div class="nlmembar"><span>${stand}</span><label>Paare <select data-nlpaare>${[4, 6, 8, 10, 12].map(k => `<option ${k === n.memN ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
      <div class="nlmem" style="grid-template-columns:repeat(${g.cards.length > 16 ? 5 : 4},1fr)">${g.cards.map((c, ix) => { const m = foM(c.id), auf = g.offen.includes(ix) || g.fertig.includes(ix), u = foUrl(m);
        return `<button class="nlmc${g.fertig.includes(ix) ? ' done' : ''}${g.falsch.includes(ix) ? ' miss' : ''}" data-act="nlKarte" data-id="${ix}">${auf ? (c.typ === 'bild' ? (u ? `<img src="${esc(u)}" alt="">` : '…') : `<span>${esc(nlName(m))}</span>`) : '<b>FCF</b>'}</button>`; }).join('')}</div>
      ${g.fertig.length / 2 === g.paare ? `<div class="card nldone"><b>${g.zuege} Züge</b>alle ${g.paare} Paare in ${Math.round((Date.now() - g.t0) / 1000)} Sekunden<div class="nlrow"><button class="btn pri" data-act="nlNochmal">Neues Spiel</button></div></div>` : ''}`; }
  else if (n.i >= n.deck.length) { stand = `${n.r}/${n.deck.length}`;
    body = `<div class="card nldone"><b>${n.r}/${n.deck.length}</b>${n.r === n.deck.length ? 'Alle gewusst, super!' : 'richtig erkannt'}<div class="nlrow">${n.miss.length ? `<button class="btn pri" data-act="nlFehler">Fehler wiederholen (${n.miss.length})</button>` : ''}<button class="btn" data-act="nlNochmal">Nochmals alle</button></div></div>`; }
  else { const m = foM(n.deck[n.i]), u = foUrl(m); foUrls(n.deck.slice(n.i, n.i + 6)); stand = `${n.i + 1}/${n.deck.length} · ✓ ${n.r} · ✗ ${n.f}`;
    const bild = u ? `<img class="nlfoto" src="${esc(u)}" alt="Wer ist das?">` : '<div class="nlfoto nlph">…</div>';
    if (n.mode === 'quiz') {
      if (!n.opts || n.opts[0] !== '#' + n.i) { const andere = nlMisch((mit.length >= 4 ? mit : (ui.foRows || []).filter(x => x.foto)).filter(x => String(x.ccId) !== n.deck[n.i])).slice(0, 3); n.opts = ['#' + n.i, ...nlMisch([m, ...andere]).map(x => String(x.ccId))]; }
      body = `<div class="card nlcard">${bild}<div class="nlhint">Wer ist das?</div><div class="nlchoices">${n.opts.slice(1).map(id => `<button class="btn${n.ans ? (id === n.deck[n.i] ? ' ok' : id === n.ans ? ' bad' : '') : ''}" data-act="nlWahl" data-id="${esc(id)}">${esc(nlName(foM(id)))}</button>`).join('')}</div>${n.ans ? `<div class="nlhint">Jg. ${esc(mgJahr(m.geburtstag))}</div>` : ''}</div>`;
    } else body = `<div class="card nlcard">${bild}<div class="nlname">${n.auf ? esc(nlName(m)) : ''}</div><div class="nlhint">${n.auf ? 'Jg. ' + esc(mgJahr(m.geburtstag)) : 'Name laut sagen, dann aufdecken'}</div>
      <div class="nlrow">${n.auf ? '<button class="btn bad" data-act="nlNein">Nicht gewusst</button><button class="btn ok" data-act="nlJa">Gewusst</button>' : '<button class="btn pri" data-act="nlAuf">Aufdecken</button>'}</div></div>`;
  }
  return top + `<div class="nlwrap">${kopf}${stand && n.mode !== 'memo' ? `<div class="nlstand">${stand}</div>` : ''}${body}<label class="nlopt"><input type="checkbox" data-nlvn ${n.vn ? 'checked' : ''}> nur Vornamen</label></div>`;
};
const NL_ACTS = {
  nlTeam: id => { ui.nl.team = id; nlStart(); render(); },
  nlModus: id => { ui.nl.mode = id; nlStart(); render(); },
  nlNochmal: () => { nlStart(); render(); },
  nlFehler: () => { nlStart(ui.nl.miss.map(foM).filter(Boolean)); render(); },
  nlWahl: id => { const n = ui.nl; if (n.ans) return; n.ans = id; const ok = id === n.deck[n.i]; ok ? n.r++ : (n.f++, n.miss.push(n.deck[n.i])); render();
    setTimeout(() => { if (ui.nl !== n || n.ans !== id) return; n.i++; n.ans = null; if (ui.view === 'namen') render(); }, ok ? 1100 : 1800); },
  nlAuf: () => { ui.nl.auf = true; render(); },
  nlJa: () => { const n = ui.nl; n.r++; n.i++; n.auf = false; render(); },
  nlNein: () => { const n = ui.nl; n.f++; n.miss.push(n.deck[n.i]); n.i++; n.auf = false; render(); },
  nlKarte: ix => { const g = ui.nl.mem; ix = +ix; if (!g || g.sperre || g.offen.includes(ix) || g.fertig.includes(ix)) return; g.offen.push(ix);
    if (g.offen.length === 2) { g.zuege++; const [a, b] = g.offen.map(k => g.cards[k]);
      if (a.k === b.k && a.typ !== b.typ) { g.fertig.push(...g.offen); g.offen = []; }
      else { g.sperre = true; g.falsch = [...g.offen]; setTimeout(() => { g.offen = []; g.falsch = []; g.sperre = false; if (ui.view === 'namen') render(); }, 1100); } }
    render(); }
};
document.addEventListener('change', e => {
  if (e.target.matches?.('[data-nlvn]')) { ui.nl.vn = e.target.checked; render(); }
  if (e.target.matches?.('[data-nlteam]')) { ui.nl.team = e.target.value; nlStart(); render(); }
  if (e.target.matches?.('[data-nlpaare]')) { ui.nl.memN = +e.target.value; nlMemo(); render(); }
});

const MG_ACTS = {
  mgImporte: () => { ui.view = 'importe'; ui.einTab = 'import'; render(); window.scrollTo(0, 0); },
  btOk: () => btOk(), btCsv: () => btCsv(), btCsvAndere: () => btCsvAndere(), btZahler: id => btZahlerDialog(id), btExcel: () => btExcel(),
  mgTab: id => { ui.mgTab = id; ui.mgId = null; ui.mgAktiv = null; render(); window.scrollTo(0, 0); },
  mgOpen: id => { ui.mgId = id; ui.mgAktiv = null; render(); window.scrollTo(0, 0); },
  mgZurueck: () => { ui.mgId = null; render(); },
  mgCc: id => { const m = ui.mgRows?.find(x => String(x.ccId) === String(id)); if (!m) return; ui.mgAktiv = id; window.open(mgCcBild(m) || mgCcLink(m), '_blank', 'noopener'); render(); },
  mgEinf: id => { ui.mgAktiv = ui.mgAktiv === id ? null : id; render(); if (ui.mgAktiv) toast('Jetzt ⌘V drücken (Ctrl+V)'); },
  mgSpaeter: id => { (ui.mgSpaeter ||= []).push(String(id)); if (ui.mgAktiv === id) ui.mgAktiv = null; render(); },
  mgAnderswo: id => anderswoDialog(id), mgAnderswoWeg: id => anderswoSetzen(String(id), null),
  smExFilter: id => { ui.smExF = id; ui.smExAuf = null; render(); }, smGruppeAuf: id => { smAuf(id); render(); }, smGruppeZu: id => { ui.smExAuf?.delete(String(id)); render(); },
  smPause: id => { smGruppeSetzen(id, {seit: new Date().toLocaleDateString('sv-SE'), art: 'Pause'}); toast('Pause gemerkt'); },
  smGruppeAn: id => smGruppeSetzen(id, {seit: new Date().toLocaleDateString('sv-SE')}), smGruppeWeg: id => smGruppeSetzen(id, null),
  smTransferAn: id => smTransferSetzen(id, true), smTransferWeg: id => smTransferSetzen(id, false),
  smSchnuppern: id => smSchnupperSetzen(id, {seit: new Date().toLocaleDateString('sv-SE')}), smSchnupperWeg: id => smSchnupperSetzen(id, smSchnuppert(id)?.am ? {seit: ''} : null),
  smGleich: id => smGleichSetzen(id, true), smAnders: id => smGleichSetzen(id, false),
  mgFotoWeg: id => mgFotoLoeschen(id),
  mgFotoNeu: id => mgFotoAendern(id),
  mgPerson: id => personDetail(id),
  mgNeuLaden: () => { ui.mgUrls = {}; ui.btEin = null; mgLaden(true); },
};

/* Ohne Team: passiert beim Saisonwechsel oder Teamumbau in Club Corner. «Jung» = unter 23, also wohl Spieler/in, die ein Team braucht */
const mgJungAb = () => new Date().getFullYear() - 22;
function mgListe(rows, basis){
  const q = ccNorm(ui.q?.mg || ''), ft = ui.mgFTeam || '', fr = ui.mgFRolle || '', ff = ui.mgFFoto || '', fa = ui.mgFAktiv || 'aktiv', fsy = ui.mgFSys || '', sk = sysKontext(rows);
  const sysF = m => sysTeams(m).map(t => ({t, ...sysFlags(m, t, sk)})), sysFehlt = (m, w) => sysF(m).some(f => w === 'cc' ? !f.cc : w ? f[w] === false : !f.cc || f.sm === false || f.nds === false);
  const teams = [...new Set(rows.flatMap(m => m.teams || []))].sort((a, b) => a.localeCompare(b, 'de')), ohne = m => !(m.teams || []).length && !anderswo(m);
  const l = rows.filter(m => (fa === 'alle' || (fa === 'aktiv') === !!m.aktiv) && (!q || ccNorm(m.nachname + m.vorname).includes(q) || ccNorm(m.vorname + m.nachname).includes(q) || String(m.ccId).includes(ui.q.mg.trim()))
    && (!ft || (ft === '_ohne' ? ohne(m) : ft === '_anderswo' ? !!anderswo(m) : ft === '_jung' ? ohne(m) && +mgJahr(m.geburtstag) >= mgJungAb() : (m.teams || []).includes(ft))) && (!fr || m[fr]) && (!ff || (ff === 'mit' ? !!m.foto : ff === 'ohne' ? !m.foto : !!mgGrund(m, basis))) && (!fsy || sysFehlt(m, fsy === 'fehlt' ? '' : fsy)));
  const sel = (k, v, opts) => `<select data-mgf="${k}" aria-label="Filter">${opts.map(([w, t]) => `<option value="${esc(w)}" ${v === w ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const sicht = l.slice(0, 300); mgUrls(sicht);
  return `<div class="toolbar" style="flex-wrap:wrap"><input type="search" placeholder="🔍 Name oder PersonID" data-q="mg" value="${esc(ui.q?.mg || '')}" style="width:220px">
    ${sel('mgFTeam', ft, [['', 'Alle Teams'], ['_ohne', `Ohne Team (${rows.filter(m => m.aktiv && ohne(m)).length})`], ['_jung', `Ohne Team, Jg. ${mgJungAb()} und jünger (${rows.filter(m => m.aktiv && ohne(m) && +mgJahr(m.geburtstag) >= mgJungAb()).length})`], ['_anderswo', `Spielt anderswo (${rows.filter(m => m.aktiv && anderswo(m)).length})`], ...teams.map(t => [t, t])])}${sel('mgFRolle', fr, [['', 'Alle Rollen'], ['spieler', 'Spieler/innen'], ['trainer', 'Trainer/innen'], ['funktionaer', 'Funktionär/innen'], ['schiri', 'Schiris']])}
    ${sel('mgFFoto', ff, [['', 'Foto: alle'], ['mit', 'mit Foto'], ['ohne', 'ohne Foto'], ['holen', 'Foto holen']])}${sel('mgFAktiv', fa, [['aktiv', 'Aktive'], ['inaktiv', 'Nicht mehr im Export'], ['alle', 'Alle']])}${sel('mgFSys', fsy, [['', 'CC · SM · NDS: alle'], ['fehlt', 'Fehlt irgendwo'], ['cc', 'Nicht im CC-Team'], ['sm', 'Fehlt in Sportmember'], ['nds', 'Fehlt in NDS']])}
    <span class="muted" style="margin-left:auto">${l.length} von ${rows.length}</span></div>
  <div class="card" style="padding:0"><div class="tw"><table class="mgtab"><thead><tr><th class="ns" style="width:48px"></th><th class="ns">Name</th><th class="ns">Jahrgang</th><th class="ns">Rollen und Teams</th><th class="ns" title="${esc(sysStand())}">CC · SM · NDS</th><th class="ns">FCF Staff</th><th class="ns">Foto</th></tr></thead><tbody>
  ${sicht.map(m => { const g = mgGrund(m, basis), p = mgPerson(m);
    return `<tr${m.aktiv ? '' : ' class="muted"'}><td>${mgBild(m)}</td><td><a data-act="mgOpen" data-id="${esc(m.ccId)}"><b>${esc(m.nachname)}</b> ${esc(m.vorname)}</a>${mgNeu(m, basis) ? ' <span class="tag red">neu</span>' : ''}${m.aktiv ? '' : ' <span class="tag">nicht mehr im Export</span>'}${anderswo(m) ? ' ' + anderswoTag(m.ccId, anderswo(m)) : m.aktiv && ohne(m) ? ` <span class="tag eins">ohne Team</span>${['_ohne', '_jung'].includes(ft) ? ' ' + anderswoKnopf(m.ccId) : ''}` : ''}</td><td>${esc(mgJahr(m.geburtstag))}</td>
      <td>${mgRollen(m).map(([t, c]) => `<span class="tag ${c}">${t}</span>`).join(' ')} <span class="muted" style="font-size:12px">${esc((m.teams || []).join(', '))}</span></td>
      <td style="white-space:nowrap">${sysF(m).map(f => `<div class="sysrow"><span>${esc(f.t)}</span>${sysFl(f.cc, 'Club Corner')}${sysFl(f.sm, 'Sportmember')}${sysFl(f.nds, 'NDS')}</div>`).join('') || '<span class="muted">–</span>'}</td>
      <td>${p ? `<a data-act="mgPerson" data-id="${esc(p.id)}">Person ›</a>` : '<span class="muted">–</span>'}</td>
      <td>${m.foto ? (g ? '<span class="tag eins">neues Foto</span>' : '<span class="tag pau">vorhanden</span>') : g ? '<span class="tag red">holen</span>' : '<span class="tag">fehlt</span>'}</td></tr>`; }).join('')}
  </tbody></table></div></div>${l.length > 300 ? `<p class="hint">Die ersten 300 von ${l.length} werden gezeigt. Suche oder Filter grenzen ein.</p>` : ''}`;
}

function mgHolen(rows, basis){
  const sp = new Set(ui.mgSpaeter || []), alle = !!ui.mgAlleOhne, gr = m => mgGrund(m, basis) || (alle && m.aktiv && !m.foto ? 'noch kein Foto' : '');
  const l = rows.filter(m => gr(m) && !sp.has(String(m.ccId))).sort((a, b) => a.nachname.localeCompare(b.nachname, 'de')), sicht = l.slice(0, 40);
  mgUrls(sicht);
  const karte = m => { const on = String(ui.mgAktiv) === String(m.ccId);
    return `<div class="card mgholen${on ? ' on' : ''}"><div class="mgdrop">${on ? '<span>⌘V<br>Bild hier<br>einfügen</span>' : m.foto ? mgBild(m, 84) : '<span style="font-size:26px">📷</span>'}</div>
      <div style="flex:1;min-width:0"><div style="font-weight:600;font-size:15px">${esc(m.nachname)} ${esc(m.vorname)}</div><div class="muted" style="font-size:13px;margin:2px 0 6px">Jahrgang ${esc(mgJahr(m.geburtstag))} · PersonID ${esc(m.ccId)}</div>
        ${mgRollen(m).map(([t, c]) => `<span class="tag ${c}">${t}</span>`).join(' ')} <span class="tag eins">${esc(gr(m))}</span></div>
      <div class="mgknoepfe"><button class="btn ${on ? '' : 'pri'}" data-act="mgCc" data-id="${esc(m.ccId)}">1 · In Club Corner öffnen ↗</button><button class="btn ${on ? 'pri' : ''}" data-act="mgEinf" data-id="${esc(m.ccId)}">2 · Kopiertes Bild einfügen (⌘V)</button>
        <div style="display:flex;gap:6px"><label class="btn sm ghost" style="cursor:pointer;flex:1;text-align:center">Datei …<input type="file" accept="image/*" data-mgdatei="${esc(m.ccId)}" hidden></label><button class="btn sm ghost" style="flex:1" data-act="mgSpaeter" data-id="${esc(m.ccId)}">Später</button></div></div></div>`; };
  return `<div class="card mghow"><b>So geht es:</b><span>1 · Person in Club Corner öffnen</span><span>2 · Rechtsklick aufs Foto, «Bild kopieren»</span><span>3 · zurück hierher und ⌘V</span><label style="margin-left:auto;display:flex;gap:6px;align-items:center"><input type="checkbox" data-mgalle ${alle ? 'checked' : ''}> auch alle übrigen ohne Foto (für den Start)</label></div>
    ${l.length ? sicht.map(karte).join('') + (l.length > 40 ? `<p class="hint">Die ersten 40 von ${l.length}.</p>` : '') : `<div class="card empty">Keine Fotos zu holen. Neue Mitglieder erscheinen hier nach dem nächsten Club-Corner-Import, geänderte Fotos nach dem Lauf unter Importe › Alles aus Club Corner holen.</div>`}
    <p class="hint">Neue und geänderte Fotos aus Club Corner holst du alle auf einmal unter ${istAdmin() ? '<a data-act="mgImporte">Importe › Alles aus Club Corner holen</a>' : 'Importe › Alles aus Club Corner holen (Admin)'}. Hier holst du einzelne Fotos von Hand.</p>
    ${sp.size ? `<p class="hint">${sp.size} auf später verschoben (bis zum Neuladen).</p>` : ''}`;
}
