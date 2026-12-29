"use strict";
/* ---------- Team-Zuordnung (eine für alle Systeme, pro Saison) ----------
   einstellungen.teamMap[saisonId] = {cc: {Club-Corner-Team: teamId}, sm: {smTeamId: teamId}, nds: {J+S-Kurs: teamId}, smNamen: {smTeamId: Name}, konflikte: []}
   Wert = App-Team-ID, TM_AUS = «nicht nötig» (kein App-Team), '' oder fehlt = offen, dann schlägt die App über den Namen vor.
   Mitglieder (appTeams, Trainer-Rechte), Spielerbewertung, Namen lernen, NDS-Import und Sportmember-Abgleich lesen nur hier.
   Löst die alten ccAppTeams, bewertung.ccMap und smTeams ab (einmalige Übernahme in tmAlt). */
const TM_AUS = '__aus';
const TM_SYS = [['cc', 'Club Corner'], ['sm', 'Sportmember'], ['nds', 'NDS (J+S-Kurs)']];
/* Welche Zuordnung gilt: die Saison nach Datum, sobald dort etwas zugeordnet ist, sonst die laufende. Gleich in functions/abgleich (zuordnungsSaison). */
const saisonHeute = () => { const d = new Date(), j = d.getFullYear() - (d.getMonth() < 6 ? 1 : 0); return `${j}-${String(j + 1).slice(2)}`; };
const tmBelegt = id => ['cc', 'sm'].some(k => Object.values(D.einstellungen.teamMap?.[id]?.[k] || {}).some(v => idx.t[v]));
const tmSid = () => (D.saisons.find(s => s.id === saisonHeute() && tmBelegt(s.id)) || D.saisons.find(s => s.status === 'laufend') || S())?.id;
function tmAlt(){
  const cc = {...(D.einstellungen.ccAppTeams || {})}, konflikte = [];
  Object.entries(bwCfg().ccMap || {}).forEach(([k, v]) => {
    const n = String(k).replace(/^FC Frauenfeld\s+/i, ''); if (!v || !idx.t[v]) return;
    if (cc[n] && cc[n] !== v) konflikte.push({name: n, mitglieder: cc[n], bewertung: v});
    cc[n] = v;
  });
  const sm = {}; Object.entries(D.einstellungen.smTeams || {}).forEach(([id, v]) => { sm[id] = v === TM_AUS ? TM_AUS : (cc[v] && idx.t[cc[v]] ? cc[v] : maAppTeamRaten(v)) || ''; });
  return {cc, sm, nds: {}, smNamen: {}, konflikte};
}
function tmS(sid = tmSid()){
  const a = D.einstellungen.teamMap || {};
  if (a[sid]) return a[sid];
  if (!Object.keys(a).length && sid === tmSid()) return ui.tmAlt ||= tmAlt();
  return {cc: {}, sm: {}, nds: {}, smNamen: {}};
}
/* Schreibbare Zuordnung einer Saison (legt beim ersten Mal auch die laufende aus den alten Zuordnungen an) */
function tmM(sid){
  const a = D.einstellungen.teamMap ||= {};
  if (!Object.keys(a).length) a[tmSid()] = JSON.parse(JSON.stringify(tmAlt()));
  const m = a[sid] ||= {cc: {}, sm: {}, nds: {}, smNamen: {}};
  ['cc', 'sm', 'nds', 'smNamen'].forEach(k => { m[k] ||= {}; });
  return m;
}
const tmWert = (sys, key, sid) => (tmS(sid)[sys] || {})[String(key)];
function tmRaten(sys, key, sid){
  if (sys === 'cc') return maAppTeamRaten(key);
  if (sys === 'nds') return ndsRaten(key)?.id || '';
  const n = tmS(sid).smNamen?.[key] || ui.sm?.data?.teams?.find(t => String(t.smTeamId) === String(key))?.name || '';
  return n ? maAppTeamRaten(smTeamName(n)) : '';
}
/* App-Team zu einem Namen in einem System: gespeichert, sonst Vorschlag. '' = keins. */
function tmTeam(sys, key, sid){
  const v = tmWert(sys, key, sid);
  if (v === TM_AUS) return '';
  if (v && idx.t[v]) return v;
  return sys === 'sm' && twSmTeam(tmS(sid).smNamen?.[key] || ui.sm?.data?.teams?.find(t => String(t.smTeamId) === String(key))?.name) ? '' : tmRaten(sys, key, sid);
}
/* Das Sportmember-Team «Warteliste» gehört zu keinem App-Team. Abgeglichen wird es in der Spielerbewertung, Reiter «Warteliste». */
const twSmTeam = name => /warteliste/i.test(name || '');
const smTeamsOffen = d => d.teams.filter(t => { const v = tmWert('sm', t.smTeamId); return !(v === TM_AUS || idx.t[v]) && !twSmTeam(t.name); });
const tmLabel = cc => { const t = maAppTeam(cc); return t ? idx.t[t].name : cc; };
const tmSmLabel = id => { const t = tmTeam('sm', String(id)); return t ? idx.t[t].name : ''; };
/* Namen merken, den ein Import bringt (erscheint dann unter «Noch nicht zugeordnet») */
function tmMerk(sys, key, sid = tmSid()){
  if (!key || !(src?.kind !== 'sb' || istAdmin() || istGS())) return;
  const m = tmM(sid); if (!(String(key) in m[sys])) m[sys][String(key)] = '';
}
function tmSet(sid, sys, key, val){
  const m = tmM(sid);
  if (sys === 'konflikte') m.konflikte = val; else m[sys][String(key)] = val || '';
  persist(); tmGeaendert(); render();
}
/* Nach einer Änderung: Mitglieder (appTeams) und Spielerliste der Bewertung nachführen, gebündelt */
function tmGeaendert(){
  clearTimeout(ui.tmT);
  ui.tmT = setTimeout(() => {
    if (src?.kind !== 'sb' || !istAdmin()) return;
    ui.mgAtOk = false; ui.mgRows ? mgAppTeamsNachfuehren() : mgLaden(true);
    bwSync().then(n => { if (n) toast(`Spielerbewertung: ${n} Spieler/innen nachgeführt`); });
    mgSystemeNachfuehren();
  }, 1500);
}
/* Alle Namen eines Systems, die die App kennt: gespeicherte und aus den Daten (Mitgliederliste, Sportmember) */
function tmNamen(sys, sid){
  const m = tmS(sid), n = new Map();
  Object.keys(m[sys] || {}).forEach(k => n.set(k, {key: k, name: sys === 'sm' ? m.smNamen?.[k] || `Team ${k}` : k, anzahl: null}));
  if (sys === 'cc') (ui.foRows || []).forEach(r => (r.teams || []).forEach(t => { const x = n.get(t) || {key: t, name: t, anzahl: 0}; x.anzahl = (x.anzahl || 0) + 1; n.set(t, x); }));
  if (sys === 'sm') (ui.sm?.data?.teams || []).forEach(t => n.set(String(t.smTeamId), {key: String(t.smTeamId), name: t.name, anzahl: t.anzahl}));
  return [...n.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
V.teamzuordnung = () => {
  const s = S(), sid = s.id, top = pageTop('Team-Zuordnung');
  if (src?.kind === 'sb' && !istAdmin()) return top + '<div class="card empty">Nur für Admins.</div>';
  if (src?.kind === 'sb' && !ui.foRows && !ui.foLaedt && foDarf()) foLaden().then(() => { if (ui.view === 'teamzuordnung') render(); });
  // Sportmember-Namen merken, solange die Daten geladen sind
  if (ui.sm?.data?.teams && istAdmin()) { const sn = tmS(sid).smNamen || {}; if (ui.sm.data.teams.some(t => sn[t.smTeamId] !== t.name)) { const m = tmM(sid); ui.sm.data.teams.forEach(t => { m.smNamen[t.smTeamId] = t.name; }); } }
  const m = tmS(sid), lauf = tmSid(), namen = Object.fromEntries(TM_SYS.map(([k]) => [k, tmNamen(k, sid)]));
  const nm = (sys, key) => namen[sys].find(x => x.key === key)?.name || key;
  const vor = D.saisons.filter(x => x.id < sid && D.einstellungen.teamMap?.[x.id]).pop();
  const chip = (sys, key, tid) => { const fest = tmWert(sys, key, sid) === tid;
    return `<button class="tag tmchip ${fest ? '' : 'tmvor'}" data-act="tmWahl" data-id="${esc(sid + '|' + sys + '|' + key)}" title="${fest ? 'Tippen zum Ändern' : 'Vorschlag über den Namen. Tippen zum Festlegen oder Ändern.'}">${esc(nm(sys, key))}${fest ? '' : ' ?'}</button>`; };
  const zelle = (sys, tid) => namen[sys].filter(x => tmTeam(sys, x.key, sid) === tid).map(x => chip(sys, x.key, tid)).join('') + `<button class="tmplus" data-act="tmPlus" data-id="${esc(sid + '|' + sys + '|' + tid)}" title="Namen hinzufügen">＋</button>`;
  const relevant = t => t.aktiv !== false && (!/funktion|schiri|schiedsrichter/i.test(t.kategorie || '') || TM_SYS.some(([k]) => namen[k].some(x => tmTeam(k, x.key, sid) === t.id)));
  const teams = D.teams.filter(relevant), kats = [...new Set(teams.map(t => t.kategorie || 'Ohne Kategorie'))];
  const zeilen = kats.map(k => `<tr class="tmkat"><td colspan="5">${esc(k)}</td></tr>` + teams.filter(t => (t.kategorie || 'Ohne Kategorie') === k).map(t => `<tr><td><b>${esc(t.name)}</b><br><span class="muted">${esc(t.id)}</span></td><td class="c"><input type="checkbox" data-tmsm="${esc(t.id)}" ${teamSys(t.id, 'sm') !== false ? 'checked' : ''} title="Arbeitet das Team mit Mitgliedern in Sportmember? Nur dann wird voll abgeglichen."></td>${TM_SYS.map(([k]) => `<td class="tmzelle">${k === 'cc' && ohneCc(t.id) ? `<button class="tag tmchip" data-act="tmVerein" data-id="${esc(t.id)}" title="Tippen zum Ändern">${esc(ohneCcTxt(t.id))}</button>` : zelle(k, t.id) + (k === 'cc' && !namen.cc.some(x => tmTeam('cc', x.key, sid) === t.id) ? ` <button class="btn sm ghost" data-act="tmVerein" data-id="${esc(t.id)}" style="white-space:nowrap;color:var(--muted)">läuft über anderen Verein ›</button>` : '')}</td>`).join('')}</tr>`).join('')).join('');
  const offen = TM_SYS.flatMap(([k, l]) => namen[k].filter(x => { const v = tmWert(k, x.key, sid); return (!v || !(v === TM_AUS || idx.t[v])) && !(k === 'sm' && twSmTeam(x.name)); }).map(x => ({sys: k, l, ...x, vorschlag: tmRaten(k, x.key, sid)})));
  const opts = (v) => `<option value="">– offen –</option><option value="${TM_AUS}" ${v === TM_AUS ? 'selected' : ''}>✕ nicht nötig</option>` + D.teams.filter(t => t.aktiv !== false).map(t => `<option value="${esc(t.id)}" ${v === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  const konf = (m.konflikte || []).filter(x => idx.t[x.mitglieder] && idx.t[x.bewertung]);
  return top + `${sid !== lauf ? `<div class="notice warn">Die App nutzt im Moment die Zuordnung der ${esc(D.saisons.find(x => x.id === lauf)?.name || lauf)}. ${sid > lauf ? `Diese hier gilt ab dem 1. Juli ${esc(sid.slice(0, 4))}.` : 'Diese hier ist nur noch zum Nachschauen.'}</div>` : ''}
    ${konf.length ? `<div class="card tmkonf"><h2>⚠ ${konf.length === 1 ? '1 Widerspruch' : konf.length + ' Widersprüche'} aus den alten Zuordnungen</h2>
      ${konf.map(x => `<p><b>${esc(x.name)}</b> war in Mitglieder/NDS <b>${esc(idx.t[x.mitglieder].name)}</b>, in der Spielerbewertung <b>${esc(idx.t[x.bewertung].name)}</b>. Übernommen ist <b>${esc(idx.t[x.bewertung].name)}</b>.</p>`).join('')}
      <p class="hint">Ab jetzt gilt nur noch die Tabelle unten. Bitte einmal prüfen. <button class="btn sm" data-act="tmKonfliktOk" data-id="${esc(sid)}">Geprüft, ausblenden</button></p></div>` : ''}
    <div class="card"><h2>Welches Team heisst wo wie? <small>${esc(s.name)} · gilt für Mitglieder, Spielerbewertung, Namen lernen, NDS-Import und Sportmember-Abgleich</small></h2>
      <p class="hint">Ein App-Team kann in jedem System mehrere Namen haben (z. B. Junioren E mit «a (Jun.E)» und «d (Jun.E)»). ＋ fügt einen Namen hinzu, ein Tipp auf einen Namen ändert oder entfernt ihn. Namen mit ? sind Vorschläge über den Namen und gelten, bis du sie festlegst.
      ${vor ? `<button class="btn sm" data-act="tmVorsaison" data-id="${esc(sid + '|' + vor.id)}">Aus ${esc(vor.name)} übernehmen</button>` : ''}</p>
      <div class="tw" style="max-height:none"><table class="tmtab"><thead><tr><th class="ns">Team in der App</th><th class="ns c">Mit Sport&shy;member</th>${TM_SYS.map(([, l]) => `<th class="ns">${l}</th>`).join('')}</tr></thead><tbody>${zeilen}</tbody></table></div></div>
    <div class="card"><h2>Noch nicht zugeordnet <small>${offen.length}</small></h2>
      ${offen.length ? `${offen.some(x => x.vorschlag) ? `<p><button class="btn blau" data-act="tmVorschlaege" data-id="${esc(sid)}">Alle Vorschläge übernehmen (${offen.filter(x => x.vorschlag).length})</button></p>` : ''}<div class="tw"><table><thead><tr><th class="ns">System</th><th class="ns">Name dort</th><th class="ns n">Personen</th><th class="ns">Team in der App</th></tr></thead><tbody>
      ${offen.map(x => `<tr><td>${esc(x.l)}</td><td>${esc(x.name)}</td><td class="n">${x.anzahl ?? ''}</td><td><select data-tmsel="${esc(sid + '|' + x.sys + '|' + x.key)}">${opts(tmWert(x.sys, x.key, sid) || '')}</select>${x.vorschlag ? ` <span class="muted">Vorschlag: ${esc(idx.t[x.vorschlag]?.name || x.vorschlag)}</span>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Alles zugeordnet.</p>'}
      <p class="hint">Neue Namen erscheinen hier, sobald ein Import sie bringt: Club Corner (Importe), Sportmember (Sportmember laden), NDS (Anwesenheitslisten importieren). «nicht nötig» heisst: gehört zu keinem App-Team (z. B. Eltern-Gruppen in Sportmember).${src?.kind === 'sb' && !ui.sm?.data ? ' Sportmember ist in dieser Sitzung nicht geladen, darum fehlen neue Sportmember-Teams.' : ''}</p></div>`;
};
function tmWahl(id){
  const [sid, sys, ...r] = id.split('|'), key = r.join('|'), v = tmWert(sys, key, sid) || '', vs = tmRaten(sys, key, sid);
  const n = tmNamen(sys, sid).find(x => x.key === key)?.name || key, sl = TM_SYS.find(x => x[0] === sys)[1];
  dialog(`${sl}: ${n}`, `<p class="hint">Zu welchem Team in der App gehört «${esc(n)}»?${vs ? ` Vorschlag über den Namen: ${esc(idx.t[vs]?.name || vs)}.` : ''}</p>
    <div class="form"><label class="full">Team in der App<select name="t"><option value="">– offen (Vorschlag gilt) –</option><option value="${TM_AUS}" ${v === TM_AUS ? 'selected' : ''}>✕ nicht nötig</option>${D.teams.filter(t => t.aktiv !== false).map(t => `<option value="${esc(t.id)}" ${(v || vs) === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label></div>`,
    '<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>', (rv, f) => { if (rv === 'ok') { tmSet(sid, sys, key, f.t); toast('Team-Zuordnung gespeichert'); } });
}
function tmPlus(id){
  const [sid, sys, tid] = id.split('|'), sl = TM_SYS.find(x => x[0] === sys)[1];
  const frei = tmNamen(sys, sid).filter(x => tmTeam(sys, x.key, sid) !== tid);
  dialog(`${sl} → ${idx.t[tid]?.name || tid}`, `<p class="hint">Welcher Name aus ${sl} gehört zu ${esc(idx.t[tid]?.name || tid)}?</p>
    <div class="form">${frei.length ? `<label class="full">Aus der Liste<select name="k"><option value="">– wählen –</option>${frei.map(x => `<option value="${esc(x.key)}">${esc(x.name)}${tmTeam(sys, x.key, sid) ? ` (jetzt ${esc(idx.t[tmTeam(sys, x.key, sid)]?.name || '')})` : ''}</option>`).join('')}</select></label>` : ''}
    ${sys === 'sm' ? '' : `<label class="full">Oder Namen eintippen (genau wie in ${sl})<input name="neu" autocomplete="off"></label>`}</div>`,
    '<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Hinzufügen</button>', (rv, f) => {
      const k = (f.neu || '').trim() || f.k; if (rv !== 'ok' || !k) return;
      tmSet(sid, sys, k, tid); toast('Team-Zuordnung gespeichert');
    });
}
function tmVerein(tid){
  const a = D.einstellungen.teamSysteme?.[tid] || {}, alt = [...new Set([...Object.values(D.einstellungen.teamSysteme || {}).map(x => x.ccVerein), ...Object.values(D.einstellungen.smGruppe || {}).filter(x => x.art === 'Gruppierung').map(x => x.verein)].filter(Boolean))].sort();
  dialog(`${idx.t[tid]?.name || tid}: Club Corner`, `<div class="form"><label class="full">Läuft über diesen Verein<input name="verein" list="tmVereine" autocomplete="off" placeholder="z. B. Verein der Gruppierung" value="${esc(a.ccVerein || '')}"></label></div><datalist id="tmVereine">${alt.map(v => `<option value="${esc(v)}">`).join('')}</datalist>
    <p class="hint">Für Teams einer Gruppierung, die in Club Corner beim anderen Verein geführt werden. Die App verlangt dann für dieses Team nichts aus Club Corner: Wer in Sportmember im Team steht, muss nicht einzeln markiert werden, und Trainer des anderen Vereins gelten nicht als «zu viel». Das gilt für alle Saisons.</p>`,
    `${a.cc === false ? '<button class="btn" value="weg" formnovalidate style="margin-right:auto">Läuft wieder bei uns</button>' : ''}<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`, (rv, f) => {
      const v = String(f.verein || '').trim(); if (rv !== 'weg' && (rv !== 'ok' || !v)) return;
      const ts = D.einstellungen.teamSysteme ||= {}, e = {...(ts[tid] || {})}; delete e.cc; delete e.ccVerein;
      if (rv === 'ok') { e.cc = false; e.ccVerein = v; }
      if (Object.keys(e).length) ts[tid] = e; else delete ts[tid];
      persist(); render(); toast('Team-Zuordnung gespeichert');
    });
}
function tmMerkCc(rows){ const n = new Set(rows.flatMap(r => r.teams || [])); n.forEach(t => tmMerk('cc', t)); if (n.size) persist(); }
const TM_ACTS = {
  tmWahl, tmPlus, tmVerein, smDateiLaden: (...a) => smDatei(...a), smAlleZip: (...a) => smAlleZip(...a),   /* beide stehen in app/mitglieder.js, das später lädt */
  tmOeffnen: () => { ui.view = 'teamzuordnung'; const l = tmSid(); if (l) ui.saison = l; render(); },
  tmKonfliktOk: sid => tmSet(sid, 'konflikte', '', []),
  tmVorschlaege: async sid => { if (src?.kind === 'sb' && !ui.foRows) await foLaden(); const m = tmM(sid); let n = 0; TM_SYS.forEach(([k]) => tmNamen(k, sid).forEach(x => { const v = m[k][x.key]; if (!v || !(v === TM_AUS || idx.t[v])) { const r = tmRaten(k, x.key, sid); if (r) { m[k][x.key] = r; n++; } } })); persist(); tmGeaendert(); render(); toast(n === 1 ? '1 Vorschlag übernommen' : `${n} Vorschläge übernommen`); },
  tmVorsaison: id => { const [sid, vid] = id.split('|'), q = D.einstellungen.teamMap?.[vid]; if (!q) return;
    if (!confirm(`Zuordnung aus ${D.saisons.find(x => x.id === vid)?.name || vid} übernehmen? Was hier schon steht, wird ergänzt, nicht gelöscht.`)) return;
    const m = tmM(sid); ['cc', 'sm', 'nds', 'smNamen'].forEach(k => Object.entries(q[k] || {}).forEach(([a, b]) => { if (!m[k][a]) m[k][a] = b; }));
    persist(); tmGeaendert(); render(); toast('Übernommen'); },
};
document.addEventListener('change', e => {
  const cb = e.target.closest?.('input[data-tmsm]');
  if (cb) { const ts = D.einstellungen.teamSysteme ||= {}; ts[cb.dataset.tmsm] = {...(ts[cb.dataset.tmsm] || {}), sm: cb.checked}; persist(); toast(`${idx.t[cb.dataset.tmsm]?.name || ''}: Sportmember ${cb.checked ? 'ein' : 'aus'}`); return; }
  const el = e.target.closest?.('select[data-tmsel]'); if (!el) return;
  const [sid, sys, ...r] = el.dataset.tmsel.split('|'); tmSet(sid, sys, r.join('|'), el.value);
});
/* Spielerliste der Spielerbewertung aus der Mitgliederliste nachführen (Team über die Team-Zuordnung).
   Inaktiv wird nur, wer in einem Bewertungs-Team war, das in Club Corner zugeordnet ist, und dort nicht mehr steht. Bewertungen bleiben immer. */
async function bwSync(){
  if (src?.kind !== 'sb' || !spLeitung() || !foDarf() || ui.bwSyncLaeuft) return 0;
  ui.bwSyncLaeuft = true;
  try {
    const [mit, alt] = await Promise.all([foLaden(true), sbAll('spieler')]);
    if (!mit.length) return 0;
    const neu = new Map(), gedeckt = new Set(), jetzt = new Date().toISOString();
    mit.forEach(m => (m.teams || []).forEach(t => { const tid = maAppTeam(t); if (!tid || !bwArt(tid)) return; gedeckt.add(tid);
      if (m.spieler && !neu.has(String(m.ccId))) neu.set(String(m.ccId), {id: String(m.ccId), vorname: m.vorname || '', nachname: m.nachname || '', geb: String(m.geburtstag || '').slice(0, 7), ccTeam: t, teamId: tid, aktiv: true}); }));
    const am = new Map(alt.map(p => [String(p.id), p]));
    const rows = [...neu.values()].filter(r => { const a = am.get(r.id); return !a || a.aktiv === false || ['vorname', 'nachname', 'geb', 'ccTeam', 'teamId'].some(k => String(a[k] || '') !== r[k]); }).map(r => ({...r, geaendert: jetzt}));
    const weg = alt.filter(p => p.aktiv !== false && gedeckt.has(p.teamId) && !neu.has(String(p.id)));
    for (let i = 0; i < rows.length; i += 200) await sbUpsert('spieler', rows.slice(i, i + 200), ['id']);
    for (let i = 0; i < weg.length; i += 150) await sb(`spieler?id=in.(${weg.slice(i, i + 150).map(p => encodeURIComponent(p.id)).join(',')})`, {method: 'PATCH', headers: {Prefer: 'return=minimal'}, body: JSON.stringify({aktiv: false, geaendert: jetzt})});
    if (rows.length || weg.length) { ui.bw = null; if (ui.view === 'bewertung') bwLaden(true); }
    return rows.length + weg.length;
  } catch(e){ console.warn('Spielerbewertung nicht nachgeführt', e); return 0; }
  finally { ui.bwSyncLaeuft = false; }
}
function maAppTeamRaten(cc){
  const v = bwTeamRaten(cc); if (v && idx.t[v]) return v;
  const n = maTn(cc); return D.teams.find(t => t.aktiv !== false && (maTn(t.name) === n || maTn(t.id) === n))?.id || '';
}
const maAppTeam = cc => tmTeam('cc', cc);
function maNds(){
  const s = S(); if (!s || src?.kind !== 'sb') return null;
  if (!ui.anw || ui.anw.sid !== s.id) { anwLaden(s.id); return null; }
  if (ui.anw.laedt || ui.anw.fehler) return null;
  const pers = new Map(), teams = new Set(), add = (k, tid) => { pers.set(k, (pers.get(k) || new Set()).add(tid)); teams.add(tid); };
  ui.anw.rows.forEach(r => add(ccNorm(r.nachname) + '|' + ccNorm(r.vorname), r.teamId));
  const lt = new Map(); ['H1', 'H2'].forEach(h => Object.entries(s.erfassung?.[h] || {}).forEach(([zid, e]) => { if (num(e.einheiten) > 0) lt.set(zid, 1); }));
  (s.zuordnungen || []).filter(z => lt.has(z.id)).forEach(z => { const p = idx.p[z.personId]; if (p) add(ccNorm(p.nachname) + '|' + ccNorm(p.vorname), z.teamId); });
  Object.entries(s.teamEckdaten || {}).forEach(([tid, e]) => { if (Object.keys(e).some(k => k.startsWith('nds:'))) teams.add(tid); });
  return {pers, teams};
}
function maDaten(){
  const s = ui.sm || {}, d = smDaten(); if (!d || !s.cc) return null;
  const a = smAbgleich(); if (!a) return null;
  const zt = new Map(); (S()?.zuordnungen || []).forEach(z => { const t = idx.t[z.teamId]; zt.set(z.personId, [...(zt.get(z.personId) || []), t?.name || z.teamId]); });
  const appCc = new Map(D.personen.filter(p => p.ccId).map(p => [String(p.ccId), p]));
  const usedApp = new Set(), rows = [];
  const appZu = (c, p) => { let x = c && appCc.get(String(c.ccId)); if (!x && p) x = D.personen.find(q => !usedApp.has(q.id) && ccNorm(q.nachname) === ccNorm(p.nachname) && ccNorm(q.vorname) === ccNorm(p.vorname) && (!p.geburtstag || !q.geburtsdatum || smDat(q.geburtsdatum) === p.geburtstag)); if (x) usedApp.add(x.id); return x || null; };
  const teamDiff = new Map(a.teamDiff.map(x => [x.c.ccId, x])), datenDiff = new Map(a.datenDiff.map(x => [x.c.ccId, x]));
  const zeile = (c, p, ms, wie) => {
    const app = appZu(c, p), staffCc = !!(c && (c.trainer || c.funktionaer));
    const smStaff = ms.some(m => SM_STAFF.includes(m.rolle));
    const st = [];
    if (wie === 'nur E-Mail' || wie === 'nur Name') st.push('unsicher');
    if (c && !p && (!c.teams.size || [...c.teams].some(t => { const a = maAppTeam(t); return !a || teamSys(a, 'sm') !== false; }))) st.push('fehltSm');
    if (p && !c) st.push('fehltCc');
    if (c && teamDiff.has(c.ccId)) st.push('team');
    if (c && p && c.trainer !== smStaff && (c.trainer || ms.some(m => m.rolle === 'trainer'))) st.push('rolle');
    if (c && datenDiff.has(c.ccId)) st.push('daten');
    if (staffCc && !app) st.push('app');
    if (!st.length) st.push('ok');
    const geb = c?.geburtstag || p?.geburtstag || (app?.geburtsdatum ? smDat(app.geburtsdatum) : '');
    rows.push({c, p, ms, app, wie, st, haupt: st[0], appTeams: app ? zt.get(app.id) || [] : [],
      nachname: c?.nachname || p?.nachname || app?.nachname || '', vorname: c?.vorname || p?.vorname || app?.vorname || '', jg: geb.slice(0, 4),
      teams: new Set([...(c ? [...c.teams].map(tmLabel) : []), ...ms.map(m => tmSmLabel(m.smTeamId) || m.team)]), df: datenDiff.get(c?.ccId)?.df || [], td: teamDiff.get(c?.ccId) || null});
  };
  a.paare.forEach(x => zeile(x.c, x.p, x.ms, x.wie));
  a.unsicher.forEach(x => zeile(x.c, x.p, x.ms, 'nur E-Mail'));
  a.nurCc.forEach(c => zeile(c, null, [], ''));
  a.nurSm.forEach(x => zeile(null, x.p, x.ms, ''));
  // Staff nur in der App (weder in Club Corner noch in Sportmember gefunden)
  const ztId = new Map(); (S()?.zuordnungen || []).forEach(z => ztId.set(z.personId, [...(ztId.get(z.personId) || []), z.teamId]));
  D.personen.filter(p => p.aktiv !== false && !usedApp.has(p.id) && (zt.get(p.id) || []).length).forEach(p => { const st = (ztId.get(p.id) || []).some(tid => teamSys(tid, 'cc') !== false) ? 'fehltCc' : 'ok'; rows.push({c: null, p: null, ms: [], app: p, wie: '', st: [st], haupt: st, appTeams: zt.get(p.id), nachname: p.nachname, vorname: p.vorname, jg: smDat(p.geburtsdatum).slice(0, 4), teams: new Set(), df: [], td: null}); });
  const nds = maNds();
  rows.forEach(r => {
    const keys = [[r.nachname, r.vorname], [r.p?.nachname, r.p?.vorname], [r.app?.nachname, r.app?.vorname]].filter(k => k[0]).map(([n, v]) => ccNorm(n) + '|' + ccNorm(v));
    const ndsT = new Set(nds ? keys.flatMap(k => [...(nds.pers.get(k) || [])]) : []);
    ndsT.forEach(tid => r.teams.add(idx.t[tid]?.name || tid));
    if (r.app) (S()?.zuordnungen || []).filter(z => z.personId === r.app.id && z.teamId && idx.t[z.teamId]).forEach(z => r.teams.add(idx.t[z.teamId].name));
    r.flags = [...r.teams].sort((a, b) => a.localeCompare(b, 'de')).map(t => {
      const tid = D.teams.find(x => x.name === t)?.id || maAppTeam(t) || '';
      const sm = r.ms.filter(m => (tmSmLabel(m.smTeamId) || m.team) === t), brauchtSm = !tid || teamSys(tid, 'sm') !== false, brauchtJs = !!tid && teamSys(tid, 'js') !== false;
      const nd = !nds ? null : tid && ndsT.has(tid) ? true : tid && nds.teams.has(tid) && brauchtJs ? false : null;
      const brauchtCc = !tid || teamSys(tid, 'cc') !== false;
      return {t, cc: r.c && [...r.c.teams].some(x => tmLabel(x) === t) ? true : brauchtCc ? false : null, ohneCc: !brauchtCc, sm: sm.length > 0 ? true : brauchtSm ? false : null, smRolle: sm.find(m => SM_STAFF.includes(m.rolle))?.rolle || '',
        nds: nd, ohneSm: !brauchtSm, ohneJs: !!tid && !brauchtJs};
    });
  });
  rows.sort((x, y) => `${x.nachname} ${x.vorname}`.localeCompare(`${y.nachname} ${y.vorname}`, 'de'));
  const unzugeordnet = smTeamsOffen(d).length;
  return {rows, unzugeordnet, nds: !!nds, ndsFehler: ui.anw?.fehler || '', ccTeams: [...new Set(s.cc.flatMap(c => [...c.teams]))].sort((a, b) => a.localeCompare(b, 'de')), teams: [...new Set(rows.flatMap(r => [...r.teams]))].sort((x, y) => x.localeCompare(y, 'de'))};
}
V.mitgliederabgleich = () => {
  const top = pageTop('Mitglieder-Abgleich', false);
  if (src?.kind !== 'sb' || !istAdmin() || src.vorschau) return top + '<div class="card empty">Nur für Admins.</div>';
  ccMvAuto();
  const s = ui.sm || {}, d = smDaten();
  const quelle = `<div class="toolbar" style="flex-wrap:wrap">
      <button class="btn ${d ? '' : 'pri'}" data-act="smLaden" ${s.laden ? 'disabled' : ''}>${s.laden ? 'Lädt …' : d && !d.demo ? '✓ Sportmember neu laden' : 'Sportmember laden'}</button>
      <label class="btn ${s.cc ? '' : 'pri'}" style="cursor:pointer">${s.cc ? (s.ccImport ? 'Club Corner: Datei wählen (mit Kontaktdaten)' : '✓ Club Corner: anderes Verzeichnis') : 'Club Corner Mitgliederverzeichnis wählen'}<input type="file" id="smCc" accept=".csv,text/csv" hidden></label>
      <span class="muted">${d ? `Sportmember${d.demo ? ' (Demo)' : ''}: ${d.personen.length} Personen in ${d.teams.length} Teams` : 'Sportmember: noch nicht geladen'} · ${s.cc ? `Club Corner (${ccMvStand(s)}): ${s.cc.length} Personen` : 'Club Corner: noch nicht gewählt'} · FCF Staff: ${D.personen.filter(p => p.aktiv !== false).length} Personen</span></div>
    <p class="hint" style="margin:6px 0 0">Ohne Datei nimmt der Abgleich die Mitgliederliste vom letzten normalen Club-Corner-Import (ID, Name, Geburtsdatum, Teams, Rollen). Für den Vergleich von E-Mail, Handy und Adresse wählst du das Mitgliederverzeichnis aus <a href="https://www.clubcorner.ch/vereine/1784/mitgliederverzeichnis" target="_blank" rel="noopener">Club Corner ↗</a> als CSV, es wird nur im Browser gelesen.</p>${smFehlerHTML(s)}`;
  const x = maDaten();
  if (!x) return top + `<div class="card">${quelle}<p style="margin-top:12px">Lade Sportmember und wähle das Club-Corner-Mitgliederverzeichnis. Dann erscheint pro Mitglied eine Zeile mit Club Corner, Sportmember und FCF Staff und dem Status.</p></div>`;
  const f = ui.ma ||= {status: '', team: '', q: '', staff: false};
  const n = k => x.rows.filter(r => k === 'alle' ? true : r.haupt === k).length;
  const kacheln = [['', 'Alle', x.rows.length, '']].concat(MA_STATUS.map(([k, l, c]) => [k, l, n(k), c])).filter(k => k[2] || k[0] === '' || k[0] === 'ok')
    .map(([k, l, z, c]) => `<button class="makachel ${f.status === k ? 'on' : ''} ${c}" data-act="maStatus" data-id="${k}"><b>${z}</b><span>${l}</span></button>`).join('');
  const q = ccNorm(f.q);
  const rows = x.rows.filter(r => (!f.status || r.haupt === f.status) && (!f.team || r.teams.has(f.team)) && (!f.flag || r.flags.some(x => (!f.team || x.t === f.team) && x[f.flag] === false)) && (!f.staff || r.app || r.c?.trainer || r.c?.funktionaer || r.ms.some(m => SM_STAFF.includes(m.rolle))) && (!q || ccNorm(`${r.nachname}${r.vorname}`).includes(q) || ccNorm(`${r.vorname}${r.nachname}`).includes(q)));
  ui.maRows = rows;
  const fl = (on, l, tip) => `<span class="maflag ${on === true ? 'ja' : on === false ? 'nein' : 'leer'}" title="${tip}">${l}</span>`;
  const teamsZ = r => r.flags.length ? r.flags.map(x => `<div class="mateam"><span>${esc(x.t)}${x.smRolle ? ` <span class="muted">(${esc(SM_ROLLE[x.smRolle])})</span>` : ''}</span><span class="maflags">${fl(x.cc, 'CC', x.cc ? 'In Club Corner' : x.ohneCc ? 'Team ist nicht in Club Corner' : 'Fehlt in Club Corner')}${fl(x.sm, 'SM', x.sm ? 'In Sportmember' : x.ohneSm ? 'Team ist nicht in Sportmember' : 'Fehlt in Sportmember')}${fl(x.nds, 'NDS', x.nds === true ? 'In der NDS (J+S-Kurs)' : x.nds === false ? 'Fehlt im NDS-Kurs des Teams' : x.ohneJs ? 'Team ohne J+S' : 'Kein NDS-Import für dieses Team')}</span></div>`).join('')
    : `<span class="muted">${r.c ? 'in Club Corner ohne Team' : r.p ? 'in Sportmember ohne Team' : 'kein Team'}</span>`;
  const appZ = r => r.app ? '✓ ' + (esc(r.appTeams.join(', ')) || '<span class="muted">ohne Zuordnung</span>') : '<span class="muted">–</span>';
  const tag = r => { const [, l, c] = MA_ST[r.haupt]; return `<span class="tag ${c}">${l}</span>${r.st.length > 1 ? ` <span class="muted" title="${esc(r.st.slice(1).map(k => MA_ST[k][1]).join(', '))}">+${r.st.length - 1}</span>` : ''}`; };
  const MAX = 400;
  return top + `<div class="card">${quelle}</div>
    ${x.unzugeordnet ? `<div class="notice warn" style="margin-top:12px">${x.unzugeordnet === 1 ? '1 Sportmember-Team ist' : x.unzugeordnet + ' Sportmember-Teams sind'} noch keinem App-Team zugeordnet. Ohne Zuordnung wird «Team verschieden» bei diesen Teams nicht geprüft. Teams ohne App-Team (z. B. Eltern-Gruppen) stellst du auf «nicht nötig». <button class="btn sm" data-act="tmOeffnen">Team-Zuordnung</button></div>` : ''}
    <p class="hint" style="margin:10px 0 0">Pro Team zeigen die Flags, wo das Mitglied steht: <span class="maflag ja">CC</span> Club Corner, <span class="maflag ja">SM</span> Sportmember, <span class="maflag ja">NDS</span> J+S-Kurs der aktuellen Saison (aus dem NDS-Import). Rot = fehlt dort, grau = für dieses Team nicht nötig (Systeme pro Team unter Stammdaten → Teams) oder noch kein NDS-Import. ${x.nds ? '' : x.ndsFehler ? `<span class="neg">NDS nicht geladen: ${esc(x.ndsFehler)}</span>` : 'NDS wird geladen …'} <button class="btn sm" data-act="tmOeffnen">Team-Zuordnung</button></p>
    <div class="makacheln">${kacheln}</div>
    <div class="card"><div class="toolbar" style="flex-wrap:wrap;margin-bottom:10px">
      <input type="search" id="maSuche" placeholder="Name suchen" value="${esc(f.q)}" style="min-width:200px">
      <select data-mafilter="team"><option value="">Alle Teams</option>${x.teams.map(t => `<option ${f.team === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <label class="hint" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-mafilter="staff" ${f.staff ? 'checked' : ''}> nur Staff</label>
      <select data-mafilter="flag"><option value="">Alle Flags</option>${[['cc', 'Fehlt in Club Corner'], ['sm', 'Fehlt in Sportmember'], ['nds', 'Fehlt in der NDS']].map(([k, l]) => `<option value="${k}" ${f.flag === k ? 'selected' : ''}>Team: ${l}</option>`).join('')}</select>
      <span class="sp"></span><span class="muted">${rows.length} Mitglieder</span><button class="btn" data-act="maCsv">Liste als CSV</button></div>
      <div class="tw" style="max-height:70vh"><table class="matab"><thead><tr><th class="ns">Mitglied</th><th class="ns">Jg.</th><th class="ns">Teams <small class="muted">CC · SM · NDS</small></th><th class="ns">FCF Staff</th><th class="ns">Status</th></tr></thead><tbody>
      ${rows.slice(0, MAX).map((r, i) => `<tr data-act="maDetail" data-id="${i}" style="cursor:pointer"><td><b>${esc(r.nachname)}</b> ${esc(r.vorname)}</td><td>${esc(r.jg)}</td><td style="white-space:normal;min-width:300px">${teamsZ(r)}</td><td style="white-space:normal">${appZ(r)}</td><td>${tag(r)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Keine Mitglieder für diesen Filter</td></tr>'}
      </tbody></table></div>${rows.length > MAX ? `<p class="hint">Es werden die ersten ${MAX} von ${rows.length} gezeigt. Filtere oder suche, um die übrigen zu sehen, oder exportiere die Liste.</p>` : ''}</div>`;
};
function maNdsTeams(){ ui.view = 'teamzuordnung'; render(); }
function maDetail(i){
  const r = ui.maRows?.[+i]; if (!r) return;
  const c = r.c || {}, p = r.p || {}, a = r.app || {};
  const zeilen = [
    ['Name', `${c.nachname || ''} ${c.vorname || ''}`, `${p.nachname || ''} ${p.vorname || ''}`, `${a.nachname || ''} ${a.vorname || ''}`],
    ['Geburtstag', smDatTxt(c.geburtstag), smDatTxt(p.geburtstag), a.geburtsdatum || ''],
    ['E-Mail', (c.mails || []).join(', '), [p.email, p.email2].filter(Boolean).join(', '), a.email || ''],
    ['Handy', c.handy || '', p.handy || '', a.telefon || ''],
    ['Adresse', c.adresse || '', p.adresse || '', a.adresse || ''],
    ['PLZ / Ort', [c.plz, c.ort].filter(Boolean).join(' '), [p.plz, p.ort].filter(Boolean).join(' '), [a.plz, a.ort].filter(Boolean).join(' ')],
    ['Kontaktperson', '', [p.kontaktperson, p.kontaktEmail, p.kontaktHandy].filter(Boolean).join(', '), ''],
    ['Teams (CC · SM · NDS)', r.flags.map(x => `${x.t}: CC ${x.cc ? '✓' : x.cc === false ? '✗' : '–'} · SM ${x.sm ? '✓' : x.sm === false ? '✗' : '–'} · NDS ${x.nds === true ? '✓' : x.nds === false ? '✗' : '–'}`).join('\n'), '', ''],
    ['Teams', r.c ? [...c.teams].join(', ') : '', r.ms.map(m => `${m.team}${m.rolle !== 'spieler' ? ` (${SM_ROLLE[m.rolle] || m.rolle})` : ''}`).join(', '), r.appTeams.join(', ')],
    ['Rolle', [c.trainer && 'Trainer', c.funktionaer && 'Funktionär', c.schiri && 'Schiedsrichter'].filter(Boolean).join(', '), [...new Set(r.ms.map(m => SM_ROLLE[m.rolle] || m.rolle))].join(', '), r.app ? 'Staff' : ''],
    ['ID', c.ccId ? `PersonID ${c.ccId}` : '', p.smId ? `ID ${p.smId}` : '', a.id || ''],
  ];
  const abw = new Set(r.df.map(f => f[0] === 'PLZ/Ort' ? 'PLZ / Ort' : f[0]));
  if (r.td) abw.add('Teams'); if (r.st.includes('rolle')) abw.add('Rolle');
  const body = `<div style="margin-bottom:10px">${r.st.map(k => `<span class="tag ${MA_ST[k][2]}">${MA_ST[k][1]}</span>`).join(' ')}${r.wie ? ` <span class="muted">· zugeordnet über ${esc(r.wie)}</span>` : ''}</div>
    ${r.st.filter(k => MA_ST[k][3]).map(k => `<p class="hint" style="margin:2px 0">→ ${MA_ST[k][3]}${k === 'team' && r.td ? `: fehlt in Sportmember ${esc(r.td.fehltSm.join(', ') || '–')}, fehlt in Club Corner ${esc(r.td.fehltCc.join(', ') || '–')}` : ''}</p>`).join('')}
    <div class="tw" style="margin-top:10px"><table><thead><tr><th class="ns">Feld</th><th class="ns">Club Corner (Master)</th><th class="ns">Sportmember</th><th class="ns">FCF Staff</th></tr></thead><tbody>
    ${zeilen.map(([l, cc, sm, ap]) => `<tr${abw.has(l) ? ' style="background:var(--warnSoft)"' : ''}><td><b>${l}</b></td><td style="white-space:normal">${esc(cc) || '<span class="muted">–</span>'}</td><td style="white-space:normal">${esc(sm) || '<span class="muted">–</span>'}</td><td style="white-space:normal">${esc(ap) || '<span class="muted">–</span>'}</td></tr>`).join('')}
    </tbody></table></div>`;
  dialog(`${r.nachname} ${r.vorname}`, body, `${r.app ? `<button class="btn" value="person" style="margin-right:auto">Person in FCF Staff öffnen</button>` : ''}<button class="btn pri" value="cancel">Schliessen</button>`, rv => { if (rv === 'person' && r.app) { ui.view = 'personen'; ui.q = pname(r.app); render(); } });
}
function maCsv(){
  const rows = ui.maRows || []; if (!rows.length) return toast('Keine Zeilen');
  const z = [['Name', 'Vorname', 'Jahrgang', 'Status', 'Weitere', 'Club Corner', 'CC-PersonID', 'Teams CC', 'Sportmember', 'Sportmember-ID', 'Teams Sportmember', 'FCF Staff', 'Teams FCF Staff', 'Team-Flags (CC/SM/NDS)', 'Abweichungen']];
  rows.forEach(r => z.push([r.nachname, r.vorname, r.jg, MA_ST[r.haupt][1], r.st.slice(1).map(k => MA_ST[k][1]).join(', '), r.c ? 'ja' : 'nein', r.c?.ccId || '', r.c ? [...r.c.teams].join(', ') : '', r.p ? 'ja' : 'nein', r.p?.smId || '', r.ms.map(m => `${m.team}${m.rolle !== 'spieler' ? ` (${SM_ROLLE[m.rolle] || m.rolle})` : ''}`).join(', '), r.app ? 'ja' : 'nein', r.appTeams.join(', '), r.flags.map(x => `${x.t}: CC ${x.cc ? 'ja' : x.cc === false ? 'nein' : 'nicht nötig'}, SM ${x.sm ? 'ja' : x.sm === false ? 'nein' : 'nicht nötig'}, NDS ${x.nds === true ? 'ja' : x.nds === false ? 'nein' : 'kein Import'}`).join(' | '), r.df.map(f => `${f[0]}: CC ${f[1]} / SM ${f[2]}`).join('; ')]));
  const csv = '﻿' + z.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const u = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})), l = document.createElement('a');
  l.href = u; l.download = `Mitglieder-Abgleich_${new Date().toISOString().slice(0, 10)}.csv`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
}

/* Eigene Seite «Sportmember-Teams» (nur Admin): alle Teams aus Sportmember mit Mitgliedern, Rollen und Notizen.
   Nutzt dieselbe Abfrage wie die Abgleich-Karte (ui.sm.data), nichts wird gespeichert. */
const SM_ROLLE_ORD = {trainer: 0, assistenz: 1, teamleiter: 2, spieler: 3, verletzt: 4, inaktiv: 5};
const smFehlerHTML = s => !s?.fehler ? '' : `<div class="notice warn" style="margin-top:10px">${s.mfa ? mfaSchloss('Sportmember liefert Kontaktdaten von Kindern, darum ist die Abfrage gesperrt.') : `<b>Sportmember:</b> ${esc(s.fehler)}${s.setup ? '<br>Im Supabase-Dashboard unter Edge Functions → Secrets die Werte SM_USER (Benutzername oder E-Mail) und SM_PASS (Passwort) eines Sportmember-Logins mit Klub-Admin-Rechten eintragen.' : ''}`}</div>`;
V.sportmember = () => {
  const top = pageTop('Sportmember-Teams', false);
  if (src?.kind !== 'sb' || !istAdmin() || src.vorschau) return top + '<div class="card empty">Nur für Admins.</div>';
  const s = ui.sm || {}, d = s.data;
  const leiste = `<div class="toolbar" style="flex-wrap:wrap;margin-bottom:12px"><button class="btn pri" data-act="smLaden" ${s.laden ? 'disabled' : ''}>${s.laden ? 'Lädt …' : d && !d.demo ? 'Neu laden' : 'Aus Sportmember laden'}</button>
    <button class="btn" data-act="smDemo" ${s.laden ? 'disabled' : ''}>Mit Demo-Konto testen</button>
    ${d ? `<span class="muted">${d.demo ? 'Demo-Konto · ' : ''}${d.zeit ? `Stand ${esc(new Date(d.zeit).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}))} · ` : ''}${d.teams.length} Teams · ${d.personen.length} Personen</span>` : ''}</div>`;
  if (!d) return top + `<div class="card">${leiste}<p class="hint">Lädt alle Teams aus Sportmember mit ihren Mitgliedern, Rollen und Notizen. Nur lesen, nichts wird gespeichert.</p>${smFehlerHTML(s)}</div>`;
  const P = new Map(d.personen.map(p => [p.smId, p])), notiz = d.notizen || [];
  const q = ccNorm(ui.smSuche || '');
  const teams = d.teams.filter(t => !q || ccNorm(t.name).includes(q) || d.mitgliedschaften.some(m => m.smTeamId === t.smTeamId && ccNorm(`${P.get(m.smId)?.vorname} ${P.get(m.smId)?.nachname}`).includes(q)));
  const akt = teams.find(t => t.smTeamId === ui.smTeam) || teams[0];
  const liste = teams.map(t => { const tr = d.mitgliedschaften.filter(m => m.smTeamId === t.smTeamId && m.rolle !== 'spieler').length, nn = notiz.filter(n => n.smTeamId === t.smTeamId).length;
    return `<button class="smteam ${t === akt ? 'on' : ''}" data-act="smTeamWahl" data-id="${t.smTeamId}"><b>${esc(t.name)}</b><span class="muted">${t.anzahl} Mitglieder${tr ? ` · ${tr} Staff` : ''}${nn ? ` · ${nn} Notizen` : ''}</span></button>`; }).join('') || '<p class="empty">Kein Team gefunden</p>';
  let rechts = '<p class="empty">Kein Team gewählt</p>';
  if (akt) {
    const ms = d.mitgliedschaften.filter(m => m.smTeamId === akt.smTeamId).map(m => ({m, p: P.get(m.smId) || {}}))
      .sort((x, y) => (SM_ROLLE_ORD[x.m.rolle] ?? 9) - (SM_ROLLE_ORD[y.m.rolle] ?? 9) || `${x.p.nachname} ${x.p.vorname}`.localeCompare(`${y.p.nachname} ${y.p.vorname}`, 'de'));
    const zaehl = Object.entries(ms.reduce((o, x) => (o[x.m.rolle] = (o[x.m.rolle] || 0) + 1, o), {})).sort((a, b) => (SM_ROLLE_ORD[a[0]] ?? 9) - (SM_ROLLE_ORD[b[0]] ?? 9)).map(([r, n]) => `${n} ${SM_ROLLE[r] || r}`).join(' · ');
    const tel = v => v ? `<a href="tel:${esc(String(v).replace(/[^\d+]/g, ''))}">${esc(v)}</a>` : '';
    const mail = v => v ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : '';
    const nl = notiz.filter(n => n.smTeamId === akt.smTeamId).sort((x, y) => String(y.zeit).localeCompare(String(x.zeit)));
    rechts = `<h2>${esc(akt.name)} <small>${zaehl}</small></h2>
      <div class="tw smkader" style="max-height:560px"><table><thead><tr><th class="ns">Name</th><th class="ns">Rolle</th><th class="ns">Geburtstag</th><th class="ns">E-Mail</th><th class="ns">Handy</th><th class="ns">Kontaktperson</th></tr></thead><tbody>
      ${ms.map(({m, p}) => `<tr><td><b>${esc(p.nachname)}</b> ${esc(p.vorname)}</td><td>${m.rolle === 'spieler' ? '<span class="muted">Spieler</span>' : `<span class="tag ein">${esc(SM_ROLLE[m.rolle] || m.rolle)}</span>`}</td><td>${esc(smDatTxt(p.geburtstag))}</td><td>${mail(p.email)}</td><td>${tel(p.handy)}</td><td style="white-space:normal">${esc(p.kontaktperson || '')}${p.kontaktEmail ? `<br>${mail(p.kontaktEmail)}` : ''}${p.kontaktHandy ? `<br>${tel(p.kontaktHandy)}` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Keine aktiven Mitglieder</td></tr>'}
      </tbody></table></div>
      <h3 style="margin-top:16px">Notizen (${nl.length})</h3>
      ${nl.map(n => `<div style="border-top:1px solid var(--line);padding:8px 0 6px"><b>${esc(n.titel || 'ohne Titel')}</b> <span class="muted">· ${esc(new Date(n.zeit).toLocaleDateString('de-CH'))} · ${esc(n.von)}</span>${n.text ? `<div style="white-space:pre-line;margin-top:3px">${esc(n.text)}</div>` : ''}${/^https:\/\/api\.holdsport\.dk\//.test(n.anhang) ? `<div style="margin-top:3px"><a href="${esc(n.anhang)}" target="_blank" rel="noopener noreferrer">📎 ${esc(n.anhangName || 'Anhang')}</a></div>` : ''}</div>`).join('') || `<p class="muted">${akt.meineRolle === 'admin' ? 'Notizen sieht nur, wer im Team ist. Der Sportmember-Login ist hier nur Admin.' : 'Keine Notizen'}</p>`}`;
  }
  return top + `<div class="card">${leiste}${smFehlerHTML(s)}</div>
    <div class="smgrid"><div class="card smliste"><input type="search" id="smSuche" placeholder="Team oder Person suchen" value="${esc(ui.smSuche || '')}" style="width:100%;margin-bottom:8px">${liste}</div><div class="card">${rechts}</div></div>`;
};

/* WhatsApp-Versand (Admin und Geschäftsstelle): pro Mitglied ein Link wa.me/<Nummer>?text=<Text>.
   Gesendet wird von Hand aus dem eigenen WhatsApp (ein Tipp auf Senden pro Person). Kein Versand über Meta, keine Kosten.
   Empfänger kommen aus Sportmember (ui.sm.data), dem Club-Corner-Mitgliederverzeichnis (ui.sm.cc) oder den Personen in FCF Staff.
   Gespeichert wird nur im Browser: Text, Filter und welche Nummern (als Prüfsumme) schon geöffnet wurden. */
const WA_LS = 'fcf_wa';
const WA_PH = [['{Vorname}', 'Vorname des Mitglieds (bei gleicher Nummer «Anna und Ben»)'], ['{Nachname}', 'Nachname'], ['{Team}', 'Team(s)'], ['{Kontaktperson}', 'Name der Kontaktperson (Eltern), nur Sportmember']];
const WA_TEXT = 'Hallo {Vorname}\n\n\n\nSportliche Grüsse\nFC Frauenfeld';
function waState(){
  if (!ui.wa) { let s = {}; try { s = JSON.parse(localStorage.getItem(WA_LS) || '{}'); } catch(e){}
    ui.wa = {quelle: 'sm', teams: [], rolle: 'alle', an: 'auto', zusammen: true, text: WA_TEXT, gesendet: {}, ...s}; }
  return ui.wa;
}
function waSave(){ const w = waState(); try { localStorage.setItem(WA_LS, JSON.stringify({quelle: w.quelle, teams: w.teams, rolle: w.rolle, an: w.an, zusammen: w.zusammen, text: w.text, gesendet: w.gesendet})); } catch(e){} }
/* Nummer international ohne + (z. B. 41791234567). Schweizer Nummern ohne Vorwahl bekommen 41. */
function waNr(s){
  let t = String(s || '').trim(); if (!t) return '';
  const plus = t.startsWith('+'); t = t.replace(/\D/g, '');
  if (!plus) { if (t.startsWith('00')) t = t.slice(2); else if (/^0\d{9}$/.test(t)) t = '41' + t.slice(1); else if (/^7\d{8}$/.test(t)) t = '41' + t; }
  if (t.startsWith('410')) t = '41' + t.slice(3);   // +41 (0)79 …
  return t.length >= 10 && t.length <= 15 ? t : '';
}
const waNrTxt = n => n.startsWith('41') && n.length === 11 ? `+41 ${n.slice(2, 4)} ${n.slice(4, 7)} ${n.slice(7, 9)} ${n.slice(9)}` : '+' + n;
const waMobil = n => !n.startsWith('41') || /^417[5-9]/.test(n);
const waHash = n => { let h = 5381; for (const c of n) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h.toString(36); };
const waAlter = g => { const m = String(g || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const h = new Date(), a = h.getFullYear() - m[1]; return h.getMonth() + 1 < +m[2] || (h.getMonth() + 1 === +m[2] && h.getDate() < +m[3]) ? a - 1 : a; };
/* Alle Personen der gewählten Quelle in einheitlicher Form */
function waBasis(){
  const w = waState();
  if (w.quelle === 'sm') {
    const d = ui.sm?.data; if (!d) return null;
    const mem = new Map(); d.mitgliedschaften.forEach(m => mem.set(m.smId, [...(mem.get(m.smId) || []), m]));
    return d.personen.map(p => { const ms = mem.get(p.smId) || [];
      return {id: 'sm' + p.smId, vorname: p.vorname, nachname: p.nachname, geb: p.geburtstag, teams: [...new Set(ms.map(m => smTeamName(m.team) || m.team))], staff: ms.some(m => ['trainer', 'assistenz', 'teamleiter'].includes(m.rolle)), handy: p.handy || p.telefon, kName: p.kontaktperson, kHandy: p.kontaktHandy}; });
  }
  if (w.quelle === 'cc') return ui.sm?.cc ? ui.sm.cc.map(c => ({id: 'cc' + c.ccId, vorname: c.vorname, nachname: c.nachname, geb: c.geburtstag, teams: [...c.teams], staff: !!c.trainer, handy: c.handy})) : null;
  const s = S(), tz = new Map(); s.zuordnungen.forEach(z => { const t = idx.t[z.teamId]?.name; if (t) tz.set(z.personId, [...new Set([...(tz.get(z.personId) || []), t])]); });
  return D.personen.filter(p => p.aktiv !== false && tz.has(p.id)).map(p => ({id: 'p' + p.id, vorname: p.vorname, nachname: p.nachname, geb: p.geburtsdatum, teams: tz.get(p.id), staff: true, handy: p.telefon}));
}
/* Empfängerliste nach Filter, eine Zeile pro Nummer (wenn «zusammen») */
function waListe(){
  const w = waState(), b = waBasis(); if (!b) return null;
  const alleTeams = [...new Set(b.flatMap(x => x.teams))].sort((a, c) => a.localeCompare(c, 'de'));
  const teams = w.teams.filter(t => alleTeams.includes(t));
  const pers = b.filter(x => (!teams.length || x.teams.some(t => teams.includes(t))) && (w.rolle === 'alle' || (w.rolle === 'staff') === x.staff))
    .sort((x, y) => `${x.nachname} ${x.vorname}`.localeCompare(`${y.nachname} ${y.vorname}`, 'de'));
  const zeilen = [], ohne = [], byNr = new Map();
  pers.forEach(x => {
    const alt = waAlter(x.geb), kind = alt !== null && alt < 18, sm = w.quelle === 'sm';
    const anK = sm && (w.an === 'kontakt' || (w.an === 'auto' && kind && waNr(x.kHandy))) , roh = anK ? x.kHandy : (x.handy || (sm && w.an === 'auto' ? x.kHandy : ''));
    const an = anK || (!x.handy && roh) ? 'kontakt' : 'mitglied', nr = waNr(roh);
    if (!nr) { ohne.push({x, roh, an}); return; }
    const z = w.zusammen && byNr.get(nr);
    if (z) { z.pers.push(x); return; }
    const neu = {nr, an, pers: [x]}; zeilen.push(neu); byNr.set(nr, neu);
  });
  zeilen.forEach(z => { const tt = teams.length ? z.pers.flatMap(x => x.teams).filter(t => teams.includes(t)) : z.pers.flatMap(x => x.teams);
    z.teams = [...new Set(tt)]; z.h = waHash(z.nr); z.text = waText(w.text, z); z.link = `https://wa.me/${z.nr}?text=${encodeURIComponent(z.text)}`; });
  return {zeilen, ohne, alleTeams, teams, n: pers.length};
}
function waText(t, z){
  const vn = z.pers.map(x => x.vorname).filter(Boolean), nn = [...new Set(z.pers.map(x => x.nachname).filter(Boolean))];
  const und = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1] : l[0] || '';
  const k = z.an === 'kontakt' ? z.pers.map(x => x.kName).find(Boolean) || '' : '';
  return String(t || '').replace(/\{Vorname\}/gi, und(vn)).replace(/\{Nachname\}/gi, und(nn)).replace(/\{Team\}/gi, z.teams.join(', ')).replace(/\{Kontaktperson\}/gi, k).trim();
}
function waOffen(z){ const w = waState(); w.gesendet[z.h] = Date.now(); waSave(); }
V.whatsapp = () => {
  const top = pageTop('WhatsApp-Versand', false);
  if (!src || src.vorschau || (src.kind === 'sb' && !(istAdmin() || istGS()))) return top + '<div class="card empty">Nur für Admin und Geschäftsstelle.</div>';
  const w = waState(), s = ui.sm || {}, l = waListe();
  const qBtn = (k, t) => `<button class="${w.quelle === k ? 'on' : ''}" data-act="waQuelle" data-id="${k}">${t}</button>`;
  let quelle = '';
  if (w.quelle === 'sm') quelle = src.kind !== 'sb' ? '<p class="hint">Sportmember geht nur mit Login (Supabase).</p>' : `<div class="toolbar" style="flex-wrap:wrap"><button class="btn" data-act="smLaden" ${s.laden ? 'disabled' : ''}>${s.laden ? 'Lädt …' : s.data && !s.data.demo ? 'Sportmember neu laden' : 'Aus Sportmember laden'}</button><button class="btn" data-act="smDemo" ${s.laden ? 'disabled' : ''}>Mit Demo-Konto testen</button>${s.data ? `<span class="muted">${s.data.demo ? 'Demo-Konto · ' : ''}${s.data.personen.length} Personen in ${s.data.teams.length} Teams</span>` : ''}</div>${smFehlerHTML(s)}`;
  else if (w.quelle === 'cc') quelle = `<div class="toolbar" style="flex-wrap:wrap"><label class="btn" style="cursor:pointer">Club Corner Mitgliederverzeichnis wählen<input type="file" id="smCc" accept=".csv,text/csv" hidden></label>${s.cc ? `<span class="muted">${s.cc.length} Personen aus ${esc(s.ccDatei)}</span>` : ''}</div><p class="hint">Export «Mitgliederverzeichnis» aus Club Corner (CSV). Die Datei wird nur im Browser gelesen. Club Corner hat keine Handynummer der Eltern, es zählt «Tel. Mobil».</p>`;
  else quelle = '<p class="hint">Alle aktiven Personen mit Zuordnung in der Saison ' + esc(S().id) + ', also Trainer und Funktionäre. Nummer aus dem Feld Handynummer.</p>';
  let out = top + `<div class="card"><h2>1. Empfänger</h2>
    <p class="hint">Pro Person öffnet ein Knopf WhatsApp mit Nummer und fertigem Text. Du tippst dort nur noch Senden. Es geht von deiner eigenen WhatsApp-Nummer aus und kostet nichts.</p>
    <div class="seg etabs" style="margin:6px 0 10px;flex-wrap:wrap">${qBtn('sm', 'Sportmember')}${qBtn('cc', 'Club Corner')}${qBtn('personen', 'Personen in FCF Staff')}</div>${quelle}`;
  if (l) {
    const sel = new Set(l.teams);
    out += `<div class="form" style="margin-top:12px">
      <details class="wateams w2" ${ui.waTeamsOffen ? 'open' : ''}><summary class="btn">Teams: ${l.teams.length ? esc(l.teams.length > 3 ? `${l.teams.length} gewählt` : l.teams.join(', ')) : 'alle'}</summary><div class="wateamliste">
        <div class="toolbar"><button class="btn sm" data-act="waTeamsAlle">Alle</button><button class="btn sm" data-act="waTeamsKeine">Keine (= alle)</button></div>
        ${l.alleTeams.map(t => `<label><input type="checkbox" data-wateam="${esc(t)}" ${sel.has(t) ? 'checked' : ''}> ${esc(t)}</label>`).join('') || '<p class="muted">Keine Teams</p>'}</div></details>
      <label><span>Wer</span><select data-waf="rolle"><option value="alle">Alle</option><option value="spieler" ${w.rolle === 'spieler' ? 'selected' : ''}>Nur Spielerinnen und Spieler</option><option value="staff" ${w.rolle === 'staff' ? 'selected' : ''}>Nur Trainer und Staff</option></select></label>
      ${w.quelle === 'sm' ? `<label><span>An welche Nummer</span><select data-waf="an"><option value="auto">Unter 18: Eltern, sonst Mitglied</option><option value="mitglied" ${w.an === 'mitglied' ? 'selected' : ''}>Immer Mitglied</option><option value="kontakt" ${w.an === 'kontakt' ? 'selected' : ''}>Immer Kontaktperson (Eltern)</option></select></label>` : ''}
      <label class="chk w2"><input type="checkbox" data-waf="zusammen" ${w.zusammen ? 'checked' : ''}> Gleiche Nummer nur einmal anschreiben (z. B. Eltern von Geschwistern)</label></div>`;
  }
  out += '</div>';
  out += `<div class="card"><h2>2. Nachricht</h2>
    <p class="hint">Platzhalter werden pro Empfänger ersetzt: ${WA_PH.map(([p, t]) => `<button class="btn sm" data-act="waPh" data-id="${p}" title="${esc(t)}">${p}</button>`).join(' ')}</p>
    <textarea id="waText" rows="8" style="width:100%;font:inherit">${esc(w.text)}</textarea>
    <div id="waVorschau">${waVorschau(l)}</div></div>`;
  if (!l) return out + `<div class="card empty">${w.quelle === 'sm' ? 'Zuerst Sportmember laden.' : 'Zuerst das Mitgliederverzeichnis wählen.'}</div>`;
  const offen = l.zeilen.filter(z => !w.gesendet[z.h]), fertig = l.zeilen.length - offen.length;
  const zt = t => new Date(t).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'});
  out += `<div class="card"><h2>3. Senden <small>${l.zeilen.length} Nummern für ${l.n} Personen</small></h2>
    <div class="toolbar" style="flex-wrap:wrap"><button class="btn pri" data-act="waNext" ${offen.length && w.text.trim() ? '' : 'disabled'}>${offen.length ? `Nächste öffnen (${esc(offen[0].pers.map(x => x.vorname).join(', '))})` : 'Alle geöffnet'}</button>
      <span class="muted">${fertig} von ${l.zeilen.length} geöffnet</span><span class="sp"></span>${fertig ? '<button class="btn" data-act="waReset">Markierungen zurücksetzen</button>' : ''}</div>
    <div class="wabar"><i style="width:${l.zeilen.length ? Math.round(fertig / l.zeilen.length * 100) : 0}%"></i></div>
    <div class="tw" style="max-height:560px"><table class="watab"><thead><tr><th class="ns">Name</th><th class="ns">Team</th><th class="ns">Nummer</th><th class="ns"></th></tr></thead><tbody>
    ${l.zeilen.map(z => { const g = w.gesendet[z.h];
      return `<tr class="${g ? 'wadone' : ''}"><td>${z.pers.map(x => `<b>${esc(x.nachname)}</b> ${esc(x.vorname)}`).join('<br>')}</td><td style="white-space:normal">${esc(z.teams.join(', '))}</td>
        <td>${esc(waNrTxt(z.nr))}${z.an === 'kontakt' ? `<br><span class="muted">Eltern${z.pers[0].kName ? ': ' + esc(z.pers[0].kName) : ''}</span>` : ''}${waMobil(z.nr) ? '' : ' <span class="tag eins" title="Keine Handynummer, WhatsApp geht evtl. nicht">Festnetz?</span>'}</td>
        <td style="white-space:nowrap">${g ? `<span class="tag ein">✓ ${esc(zt(g))}</span> <a href="${esc(z.link)}" target="_blank" rel="noopener" data-wa="${z.h}">nochmals</a> · <button class="btn sm" data-act="waUndo" data-id="${z.h}" title="Wieder als offen markieren">↺</button>` : `<a class="btn sm pri" href="${esc(z.link)}" target="_blank" rel="noopener" data-wa="${z.h}">WhatsApp öffnen</a>`}</td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">Keine Empfänger mit Nummer</td></tr>'}
    </tbody></table></div>
    ${l.ohne.length ? `<details style="margin-top:12px"><summary style="cursor:pointer"><b>${l.ohne.length} ohne gültige Handynummer</b> <span class="muted">(nicht in der Liste)</span></summary><div class="tw" style="max-height:300px;margin-top:6px"><table><tbody>${l.ohne.map(o => `<tr><td><b>${esc(o.x.nachname)}</b> ${esc(o.x.vorname)}</td><td>${esc(o.x.teams.join(', '))}</td><td class="muted">${o.roh ? `«${esc(o.roh)}» ungültig` : o.an === 'kontakt' ? 'keine Nummer der Eltern' : 'keine Nummer'}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
    <p class="hint" style="margin-top:10px">Tipp: Am Computer öffnet sich WhatsApp Web oder die WhatsApp-App. Wer den Verein nicht als Kontakt gespeichert hat, sieht die Nachricht als Anfrage von deiner Nummer. Für viele Nachrichten auf einmal ist der automatische Versand über Meta nötig (siehe Konzept an den Vorstand).</p></div>`;
  return out;
};
function waVorschau(l){
  const w = waState(), z = l?.zeilen[0] || {pers: [{vorname: 'Anna', nachname: 'Muster', kName: 'Eva Muster'}], teams: ['FF-14'], an: 'mitglied'};
  return `<div class="muted" style="margin:8px 0 4px">Vorschau${l?.zeilen[0] ? ` für ${esc(z.pers.map(x => x.vorname).join(', '))}` : ' (Beispiel)'}:</div><div class="wabubble">${esc(waText(w.text, z)) || '<span class="muted">Noch kein Text</span>'}</div>`;
}
function waPlatzhalter(p){
  const t = $('#waText'), w = waState(); if (!t) return;
  const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? a;
  w.text = t.value.slice(0, a) + p + t.value.slice(b); waSave(); render();
  const n = $('#waText'); if (n) { n.focus(); n.setSelectionRange(a + p.length, a + p.length); }
}
const WA_ACTS = {
  waQuelle: id => { waState().quelle = id; waSave(); render(); },
  waTeamsAlle: () => { const l = waListe(); if (l) { waState().teams = [...l.alleTeams]; waSave(); render(); } },
  waTeamsKeine: () => { waState().teams = []; waSave(); render(); },
  waPh: id => waPlatzhalter(id),
  waUndo: id => { delete waState().gesendet[id]; waSave(); render(); },
  waReset: () => { const l = waListe(); l?.zeilen.forEach(z => delete waState().gesendet[z.h]); waSave(); render(); },
  waNext: () => { const w = waState(), z = waListe()?.zeilen.find(z => !w.gesendet[z.h]); if (!z) return; window.open(z.link, '_blank', 'noopener'); waOffen(z); render(); },
};
document.addEventListener('click', e => { const a = e.target.closest?.('a[data-wa]'); if (!a) return; const z = waListe()?.zeilen.find(z => z.h === a.dataset.wa); if (z) { a.href = z.link; waOffen(z); setTimeout(render, 0); } });   // href frisch, falls der Text seit dem Zeichnen geändert wurde
document.addEventListener('toggle', e => { if (e.target.classList?.contains('wateams')) ui.waTeamsOffen = e.target.open; }, true);
document.addEventListener('input', e => { if (e.target.id !== 'waText') return; waState().text = e.target.value; waSave(); const v = $('#waVorschau'); if (v) v.innerHTML = waVorschau(waListe()); });
document.addEventListener('change', e => { const el = e.target;
  if ('waf' in el.dataset) { waState()[el.dataset.waf] = el.type === 'checkbox' ? el.checked : el.value; waSave(); render(); return; }
  if ('wateam' in el.dataset) { const w = waState(), t = el.dataset.wateam; w.teams = el.checked ? [...new Set([...w.teams, t])] : w.teams.filter(x => x !== t); waSave(); ui.waTeamsOffen = true; render(); }
});

/* Systeme pro Team: braucht das Team J+S/NDS bzw. Sportmember? einstellungen.teamSysteme[teamId] = {js, sm} (true/false),
   ohne Eintrag gilt die Regel: J+S = Kinder- und Juniorenteams, Sportmember = Juniorinnen und Frauen. Nur Admins ändern es. */
const TEAM_SYS = [['cc', 'Club Corner', 'alle Teams'], ['js', 'J+S / NDS', 'Kinder- und Juniorenteams'], ['sm', 'Sportmember', 'Juniorinnen und Frauen']];
const teamSysStd = (t, k) => { const n = `${t?.name || ''} ${t?.kategorie || ''}`; return k === 'cc' ? true : k === 'js' ? /junior|kinderfussball/i.test(n) : /juniorinnen|frauen|damen|\bFF\d/i.test(n); };
const teamSys = (tid, k) => { const t = idx.t[tid]; if (!t) return null; const v = D.einstellungen.teamSysteme?.[tid]?.[k]; return typeof v === 'boolean' ? v : teamSysStd(t, k); };
/* Team ohne Spieler in unserem Club Corner, z. B. eine Gruppierung unter einem anderen Verein: teamSysteme[teamId] = {cc: false, ccVerein}.
   Wer dort in Sportmember steht, braucht nichts in Club Corner, Trainer des anderen Vereins sind nicht «zu viel». Gleich in vergleich.ts. */
const ohneCc = tid => teamSys(tid, 'cc') === false, ohneCcTxt = tid => { const v = D.einstellungen.teamSysteme?.[tid]?.ccVerein; return v ? `läuft über ${v}` : 'nicht in Club Corner'; };
const teamSysTags = tid => TEAM_SYS.filter(([k]) => teamSys(tid, k)).map(([k, l]) => `<span class="tag ${k === 'js' ? 'pau' : k === 'cc' ? '' : 'eins'}">${k === 'js' ? 'J+S' : k === 'cc' ? 'CC' : 'SM'}</span>`).join(' ');
function teamEdit(id){
  const t = id ? idx.t[id] : {id: '', name: '', kategorie: '', aktiv: true};
  dialog(id ? 'Team bearbeiten' : 'Neues Team', `<div class="form">${ff('id', 'Kürzel (eindeutig)', t.id)}${ff('name', 'Name', t.name, 'text', 'w2')}
    ${listSel('kategorie', 'Kategorie', 'kategorien', t.kategorie)}
    <label>Status<select name="aktiv"><option value="1">aktiv</option><option value="" ${t.aktiv === false ? 'selected' : ''}>inaktiv</option></select></label>
    ${ff('ccTeamId', 'Teamnummer beim Verband', t.ccTeamId, 'text', 'full')}<p class="hint full" style="margin:0">Steht auf football.ch in der Adresse der Teamseite nach «t=». Mehrere Mannschaften mit Komma trennen. Ohne Nummer fehlen auf der Webseite Resultate, Rangliste und Staff.</p></div>
    ${istAdmin() ? `<div style="margin-top:12px"><b>Systeme</b> <span class="hint">Wo die Spielerinnen und Spieler dieses Teams sein müssen. Der Mitglieder-Abgleich prüft nur diese.</span>
      ${TEAM_SYS.map(([k, l, std]) => { const v = D.einstellungen.teamSysteme?.[t.id]?.[k]; return `<label style="display:flex;gap:8px;align-items:center;margin-top:6px">${l}<select name="sys_${k}"><option value="">Regel (${teamSysStd(t, k) ? 'ja' : 'nein'}: ${std})</option><option value="1" ${v === true ? 'selected' : ''}>ja</option><option value="0" ${v === false ? 'selected' : ''}>nein</option></select></label>`; }).join('')}</div>` : ''}`,
    (id ? `<button class="btn" value="del" formnovalidate style="margin-right:auto">Löschen</button>` : '') + `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`,
    async (rv, f) => {
      if (rv === 'del') {
        if (D.saisons.some(s => s.zuordnungen.some(z => z.teamId === t.id))) { hinweis('Das Team hat Zuordnungen und kann nicht gelöscht werden. Setze es auf inaktiv.'); return; }
        D.teams = D.teams.filter(x => x.id !== t.id);
      } else {
        const nid = f.id.trim() || f.name.trim().slice(0, 8);
        if (nid !== t.id && idx.t[nid]) { hinweis('Kürzel existiert schon'); return; }
        const nr = f.ccTeamId.replace(/[\s,;]+/g, ',').replace(/^,|,$/g, ''); if (nr && !/^\d+(,\d+)*$/.test(nr)) { hinweis('Die Teamnummer besteht nur aus Ziffern'); return; }
        if (id && nid !== id) D.saisons.forEach(s => { s.zuordnungen.forEach(z => { if (z.teamId === id) z.teamId = nid; }); if (s.teamBudget[id]) { s.teamBudget[nid] = s.teamBudget[id]; delete s.teamBudget[id]; } if (s.teamEckdaten[id]) { s.teamEckdaten[nid] = s.teamEckdaten[id]; delete s.teamEckdaten[id]; } });
        Object.assign(t, {id: nid, name: f.name, kategorie: f.kategorie, aktiv: !!f.aktiv, ccTeamId: nr});
        if (!id) D.teams.push(t);
        if (istAdmin() && 'sys_cc' in f) {
          const alle = {...(D.einstellungen.teamSysteme || {})}; delete alle[id || nid];
          const e = {}, ccV = D.einstellungen.teamSysteme?.[id || nid]?.ccVerein; if (ccV && f.sys_cc === '0') e.ccVerein = ccV; TEAM_SYS.forEach(([k]) => { if (f['sys_' + k] !== '') e[k] = f['sys_' + k] === '1'; });
          if (Object.keys(e).length) alle[nid] = e;
          if (JSON.stringify(alle) !== JSON.stringify(D.einstellungen.teamSysteme || {})) D.einstellungen.teamSysteme = alle;
        }
      }
      reindex(); persist(); render();
    });
}

const ECK = [['spieler', 'Spieler/innen'], ['teams', 'Anzahl Teams'], ['beitrag', 'Mitgliederbeitrag'], ['meisterschaft', 'Meisterschaftsspiele'], ['testspiele', 'Testspiele'], ['turniere', 'PMF Turniere'], ['trainingsProWoche', 'Trainings / Woche'], ['wochen', 'Trainingswochen / Jahr'], ['atTt', 'AT/TT pro Woche'], ['einheiten', 'Einheiten / Jahr'], ['staff', 'Staff pro Einheit']];
/* Teambudget ändern: nur Sportchef und Admin (DB: ist_leitung()). Trainer, Funktionäre und Vorstand nie. */
const budgetDarf = () => src?.kind !== 'sb' || ['admin', 'sportchef', 'vorstand', 'geschaeftsstelle'].includes(rolle());
function teamDetail(id){
  if (!budgetDarf()) return toast('Budget bearbeiten dürfen nur Sportchefs und Admins');
  if (budgetGesperrt()) return budgetFrei(() => teamDetail(id));
  const s = S(), t = idx.t[id]; const tb = s.teamBudget[id] || {}, ek = s.teamEckdaten[id] || {};
  const groups = bGruppen(s);
  const zs = s.zuordnungen.filter(z => z.teamId === id);
  dialog(`${t.name} – ${s.name}`, `<h4 style="margin-top:0">Eckdaten</h4><div class="form">${ECK.map(([k, l]) => ff('eck.' + k, l, ek[k] ?? '', 'number')).join('')}</div>
    ${groups.map(g => `<h4>${esc(g)}</h4><div class="form">${bPos(s).filter(p => p.gruppe === g && !(tkNeu(s) && TK_POS_WEG[p.id])).map(p => ff('pos.' + p.id, p.name, tb[p.id] ?? '', 'number')).join('')}</div>`).join('')}
    <h4>Personen (${zs.length})</h4>${table('td', [{key: 'p', label: 'Person', v: r => pnameRev(idx.p[r.personId]), h: r => esc(pname(idx.p[r.personId])) + jsBadge(idx.p[r.personId], s, r)}, {key: 'f', label: 'Funktion', v: r => r.rolle || fname(r.funktionId)}, {key: 'b', label: 'Budget', n: 1, v: r => budget(r), h: r => chf0(budget(r))}, {key: 'i', label: 'Ist', n: 1, v: r => istJahr(s, r), h: r => chf0(istJahr(s, r))}], zs)}`,
    null, async (rv, f) => {
      const nb = {}, ne = Object.fromEntries(Object.entries(ek).filter(([k]) => !ECK.some(x => x[0] === k)));
      Object.entries(f).forEach(([k, v]) => { if (!isSet(v)) return; if (k.startsWith('pos.')) nb[k.slice(4)] = num(v); if (k.startsWith('eck.')) ne[k.slice(4)] = num(v); });
      if (s.teamEckdaten[BM_P]) { Object.keys(BM_F).forEach(k => { const alt = BM_F[k][0] === 'ek' ? ek[k] : tb[k], neu = BM_F[k][0] === 'ek' ? ne[k] : nb[k]; if (num(alt) !== num(neu)) ne['m:' + k] = 1; }); }
      s.teamBudget[id] = nb; s.teamEckdaten[id] = ne; if (s.teamEckdaten[BM_P]) bmRecalc(s, id); persist(); render();
    });
}

function fktEdit(id){
  const f = id ? idx.f[id] : {id: '', name: '', bereich: '', abrechnung: 'pauschal', spesenanteil: 0, pauschaleHJ: 0, ansatzEinsatz: 0, bonusAb: 0, bonus: 0};
  dialog(id ? 'Funktion bearbeiten' : 'Neue Funktion', `<div class="form">${ff('id', 'Kürzel', f.id)}${ff('name', 'Name', f.name, 'text', 'w2')}
    ${listSel('bereich', 'Bereich', 'bereiche', f.bereich)}
    ${fs('abrechnung', 'Abrechnung', f.abrechnung, Object.entries(ART))}${ff('spesenanteil', 'Spesenanteil % (nicht AHV-pflichtig)', f.spesenanteil, 'number')}
    ${ff('pauschaleHJ', 'Standard-Pauschale pro HJ', f.pauschaleHJ, 'number')}${ff('ansatzEinsatz', 'Ansatz pro Einsatz', f.ansatzEinsatz, 'number')}
    ${ff('bonusAb', 'Zusatzpauschale ab Einsätzen', f.bonusAb, 'number')}${ff('bonus', 'Zusatzpauschale CHF', f.bonus, 'number')}</div>`,
    (id ? `<button class="btn" value="del" formnovalidate style="margin-right:auto">Löschen</button>` : '') + `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`,
    (rv, v) => {
      if (rv === 'del') { if (D.saisons.some(s => s.zuordnungen.some(z => z.funktionId === f.id))) { hinweis('Funktion wird verwendet und kann nicht gelöscht werden.'); return; } D.funktionen = D.funktionen.filter(x => x.id !== f.id); }
      else {
        const nid = v.id.trim() || uid('f');
        if (nid !== f.id && idx.f[nid]) { hinweis('Kürzel existiert schon'); return; }
        if (id && nid !== id) D.saisons.forEach(s => s.zuordnungen.forEach(z => { if (z.funktionId === id) z.funktionId = nid; }));
        Object.assign(f, {id: nid, name: v.name, bereich: v.bereich, abrechnung: v.abrechnung, spesenanteil: num(v.spesenanteil), pauschaleHJ: num(v.pauschaleHJ), ansatzEinsatz: num(v.ansatzEinsatz), bonusAb: num(v.bonusAb), bonus: num(v.bonus)});
        if (!id) D.funktionen.push(f);
      }
      reindex(); persist(); render();
    });
}

/* Funktionskatalog: Beschrieb pro Funktion (Tabelle funktion_beschrieb, supabase/funktion_beschrieb.sql).
   Ein Beschrieb gilt ab einer Saison und hat eine Version. Beschriebe nennen keine Beträge: die Entschädigung steht pro Person in der Funktionsvereinbarung.
   Pflege: Admin und Geschäftsstelle. Lesen: alle Angemeldeten. Direkt über REST gelesen und geschrieben (wie Patronate). */
const FB_FELDER = [['zweck', 'Zweck', 44], ['aufgaben', 'Aufgaben', 140], ['erwartungen', 'Erwartungen', 44], ['voraussetzungen', 'Voraussetzungen', 44], ['kompetenzen', 'Kompetenzen', 34],
  ['bestaetigt', 'Bestätigt durch', 0], ['stellvertretung', 'Stellvertretung', 34], ['umfang', 'Umfang', 34], ['nachweis', 'Nachweis', 34], ['arbeitsmittel', 'Arbeitsmittel', 34]];
const fbDarf = () => src?.kind === 'sb' && !src?.vorschau && (istAdmin() || istGS());
const fbSK = sid => String(sid || '').replace('-', '/');
const fbNaechste = () => { const m = Math.max(...D.saisons.map(s => +String(s.id).slice(0, 4)).filter(n => n > 2000)); return m > 2000 ? `${m + 1}-${String(m + 2).slice(2)}` : ''; };
async function fbLaden(){
  const fb = ui.fb ||= {}; if (fb.laden || src?.kind !== 'sb') return; fb.laden = true;
  try { fb.l = await sb('funktion_beschrieb?select=*&limit=5000'); fb.err = ''; } catch(e){ fb.l = []; fb.err = e.status === 404 || /schema cache|does not exist/i.test(e.message) ? 'fehlt' : e.message; }
  fb.laden = false; if (['funktionen', 'auszahlung'].includes(ui.view)) render();
}
const fbBereit = () => { const fb = ui.fb ||= {}; if (src?.kind !== 'sb') return false; if (!fb.l && !fb.laden) setTimeout(fbLaden, 0); return !!fb.l; };
/* gültiger Beschrieb: höchste Version, die bis zur Saison sid gilt (ohne sid: die neuste) */
const fbAkt = (fid, sid) => (ui.fb?.l || []).filter(b => b.funktionId === fid && (!sid || String(b.saisonAb) <= String(sid))).sort((a, b) => b.version - a.version)[0] || null;
const fbNeuste = fid => fbAkt(fid, '');
function fbBlock(f, b, unter = ''){
  const zeilen = FB_FELDER.filter(([k]) => b[k]).map(([k, l]) => `<tr><td style="width:32mm;color:#666">${esc(l)}</td><td>${k === 'aufgaben' ? `<ul style="margin:0">${String(b[k]).split('\n').map(x => x.trim()).filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : esc(b[k])}</td></tr>`).join('');
  return `<div class="vfb pdfstelle" style="margin-bottom:5mm"><h3>${esc(f?.name || b.funktionId)}${unter ? ` <span class="vmu" style="font-weight:400">· ${esc(unter)}</span>` : ''}</h3><table>${zeilen}</table>
    <div class="vsm">${esc(ART[f?.abrechnung] || '')}${f?.abrechnung ? ' · ' : ''}gültig ab ${esc(fbSK(b.saisonAb))} · Version ${esc(b.version)}</div></div>`;
}
function fbPdfHTML(titel, unter, bloecke){
  return `<div class="printlist vspdf"><div class="vkopf"><img src="logo.png" class="vlogo"><div class="vt"><h2><span class="vd">${esc(titel)}</span><span class="vf">${esc(D.verein?.name || 'FC Frauenfeld')}</span></h2><div class="vsub">${unter}</div></div></div>
    ${bloecke.join('')}<div class="vfnl">Der Beschrieb nennt keine Beträge. Die Entschädigung steht pro Person in der Funktionsvereinbarung. Stand ${esc(new Date().toLocaleDateString('de-CH'))}.</div></div>`;
}
function fbKatalogPdf(){
  if (!fbBereit()) return toast('Katalog wird geladen …');
  const l = [...D.funktionen].sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9) || String(a.id).localeCompare(String(b.id))).map(f => [f, fbNeuste(f.id)]).filter(([, b]) => b);
  if (!l.length) return toast('Noch keine Beschriebe erfasst');
  pdfZeigen(fbPdfHTML('Funktionskatalog', `<span class="vlab">Funktionsbeschriebe</span> · ${l.length} Funktionen`, l.map(([f, b]) => fbBlock(f, b))), 'Funktionskatalog');
}
function fbEdit(fid){
  const f = idx.f[fid]; if (!f) return;
  const alt = fbNeuste(fid), darf = fbDarf(), b = alt || {funktionId: fid, version: 1, saisonAb: fbNaechste() || S().id};
  if (!darf) { if (!alt) return toast('Für diese Funktion gibt es noch keinen Beschrieb'); return pdfZeigen(fbPdfHTML('Funktionsbeschrieb', `<span class="vlab">${esc(f.name)}</span>`, [fbBlock(f, alt)]), `Beschrieb ${f.name}`); }
  const saisons = [...new Set([...D.saisons.map(s => s.id), fbNaechste(), b.saisonAb].filter(Boolean))].sort();
  const feld = ([k, l, h]) => h ? `<label class="full">${esc(l)}${k === 'aufgaben' ? ' <span class="hint">(eine pro Zeile)</span>' : ''}<textarea name="${k}" style="min-height:${h}px">${esc(b[k] || '')}</textarea></label>` : ff(k, l, b[k] || '', 'text', 'w2');
  dialog(`Beschrieb ${f.name}`, `<p class="hint" style="margin:0 0 10px">${esc(ART[f.abrechnung] || '')} · ${alt ? `Version ${alt.version}${alt.geaendertVon ? `, zuletzt ${esc(alt.geaendertVon)}` : ''}` : 'noch kein Beschrieb'}. Leere Felder erscheinen nicht im PDF. Keine Beträge: die stehen in der Funktionsvereinbarung.</p>
    <div class="form">${fs('saisonAb', 'Gültig ab Saison', b.saisonAb, saisons.map(id => [id, fbSK(id)]))}${FB_FELDER.map(feld).join('')}</div>`,
    `<button class="btn" value="vorschau" formnovalidate style="margin-right:auto">📄 Vorschau</button><button class="btn" value="cancel" formnovalidate>Abbrechen</button>${alt ? '<button class="btn" value="neu" title="Alte Version bleibt für bestehende Vereinbarungen erhalten">Als neue Version</button>' : ''}<button class="btn pri" value="ok">Speichern</button>`,
    async (rv, v) => {
      const zeile = {funktionId: fid, version: rv === 'neu' ? (alt?.version || 0) + 1 : b.version, saisonAb: v.saisonAb};
      FB_FELDER.forEach(([k]) => { zeile[k] = String(v[k] || '').trim() || null; });
      if (rv === 'vorschau') return pdfZeigen(fbPdfHTML('Funktionsbeschrieb', `<span class="vlab">${esc(f.name)}</span> · Vorschau, nicht gespeichert`, [fbBlock(f, zeile)]), `Beschrieb ${f.name}`);
      try {
        const r = await sb('funktion_beschrieb?on_conflict=funktionId,version', {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=representation'}, body: JSON.stringify({...zeile, geaendertAm: new Date().toISOString(), geaendertVon: src.user})});
        if (!r?.length) throw new Error('Keine Berechtigung');
        ui.fb.l = ui.fb.l.filter(x => !(x.funktionId === fid && x.version === zeile.version)).concat(r); toast(rv === 'neu' ? `Version ${zeile.version} gespeichert` : 'Beschrieb gespeichert'); render();
      } catch(e){ hinweis('Speichern nicht möglich: ' + e.message); }
    });
}
/* Meine Dokumente: Beschriebe der eigenen Funktionen in der neusten Saison, in der die Person eine Funktion hat */
function fbMeineDaten(){
  const pid = src?.personId; if (!pid || !fbBereit()) return null;
  const s = [...D.saisons].sort((a, b) => String(b.id).localeCompare(String(a.id))).find(s => s.zuordnungen.some(z => z.personId === pid)); if (!s) return null;
  const l = s.zuordnungen.filter(z => z.personId === pid).map(z => ({z, f: idx.f[z.funktionId], b: fbAkt(z.funktionId, s.id) || fbNeuste(z.funktionId)})).filter(x => x.f && x.b);
  return l.length ? {s, l} : null;
}
function fbMeineKarte(){
  const d = fbMeineDaten(); if (!d) return '';
  const zeile = ({z, f, b}) => `<details class="fn"><summary><b>${esc(z.rolle || f.name)}</b> · ${esc(tname(z.teamId))}</summary><dl>${FB_FELDER.filter(([k]) => b[k]).map(([k, l]) => `<dt>${esc(l)}</dt><dd>${k === 'aufgaben' ? String(b[k]).split('\n').filter(x => x.trim()).map(esc).join(' · ') : esc(b[k])}</dd>`).join('')}</dl></details>`;
  return `<div class="card"><h2>📋 Meine Funktionen <small>${esc(d.s.name)} · was wir von dir erwarten</small><button class="btn sm" data-act="fbMeinePdf">📄 PDF</button></h2>${d.l.map(zeile).join('')}
    <p class="hint" style="margin-bottom:0">${vbMeine() ? '' : 'Ab der Saison 2027/28 erscheint hier auch deine Funktionsvereinbarung. '}Fragen zu deinen Aufgaben? Melde dich bei deiner Bereichsleitung.</p></div>`;
}
function fbMeinePdf(){
  const d = fbMeineDaten(); if (!d) return toast('Keine Beschriebe gefunden');
  pdfZeigen(fbPdfHTML('Meine Funktionen', `<span class="vlab">${esc(pname(idx.p[src.personId]) || '')}</span> · ${esc(d.s.name)}`, d.l.map(({z, f, b}) => fbBlock(f, b, `${z.rolle || ''} ${tname(z.teamId)}`.trim()))), `Meine Funktionen ${d.s.name}`);
}
