"use strict";
/* ---------- NDS-Import ---------- */
function parseCSV(text){
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
let nds = null;
function ndsImport(){ $('#csvIn').value = ''; $('#csvIn').click(); }
function ndsLoaded(text, fileName){
  const rows = parseCSV(text); if (rows.length < 2) { toast('CSV leer oder nicht lesbar'); return; }
  const head = rows[0].map(h => h.trim());
  const guess = re => { const i = head.findIndex(h => re.test(h)); return i < 0 ? '' : String(i); };
  nds = {rows: rows.slice(1), head, fileName};
  const opts = [['', '–']].concat(head.map((h, i) => [String(i), h || `Spalte ${i + 1}`]));
  dialog('NDS-Import: Spalten zuordnen', `<p class="hint">Datei: ${esc(fileName)} · ${rows.length - 1} Zeilen · Ziel: ${HJ[ui.hj]}, ${esc(S().name)}</p><div class="form">
    ${fs('cName', 'Spalte Name (oder Nachname)', guess(/^(name|nachname|leiter|person)/i), opts)}${fs('cVor', 'Spalte Vorname (optional)', guess(/vorname/i), opts)}
    ${fs('cAnz', 'Spalte Anzahl Einheiten', guess(/anzahl|einheiten|einsätze|total|anwesen/i), opts)}
    <label>Wenn keine Anzahl-Spalte<select name="mode"><option value="count">jede Zeile = 1 Einheit</option></select></label>
    ${fs('cTeam', 'Spalte Gruppe/Team (optional)', guess(/gruppe|team|angebot|kurs/i), opts)}
    ${fs('ziel', 'Eintragen als', 'set', [['set', 'Einheiten ersetzen'], ['add', 'zu bestehenden Einheiten addieren']])}</div>
    <h4>Vorschau</h4>${table('ndsprev', head.map((h, i) => ({key: String(i), label: h || `Spalte ${i + 1}`, v: r => r[i], ns: 1})), rows.slice(1, 6))}`,
    `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Weiter</button>`,
    (rv, f) => setTimeout(() => ndsMatch(f), 0));
}
function ndsMatch(f){
  const agg = {};
  nds.rows.forEach(r => {
    const name = ((f.cVor ? (r[+f.cVor] || '') + ' ' : '') + (r[+f.cName] || '')).trim(); if (!name) return;
    const team = f.cTeam ? (r[+f.cTeam] || '').trim() : '';
    const k = norm(name) + '|' + team;
    agg[k] ||= {name, team, n: 0};
    agg[k].n += f.cAnz ? num(r[+f.cAnz]) : 1;
  });
  ndsAssign(Object.values(agg), f.ziel);
}
const ndsTeam = kurs => idx.t[tmTeam('nds', String(kurs).trim())] || null;
const ndsRaten = kurs => D.teams.find(t => [t.id, t.name].some(x => String(x).toLowerCase().replace(/[^a-z0-9]/g, '').endsWith(String(kurs).toLowerCase().replace(/[^a-z0-9]/g, ''))));
const ndsKurs = k => String(k).replace(/[^A-Za-z0-9]/g, '') || 'Kurs';
/* J+S-Ist aus dem NDS-Import: team_eckdaten 'nds:<HJ>:<Kurs>:tn|n|eh' (Teilnehmer-Einsätze, Teilnehmende, Einheiten). Jahr: Teilnehmende = grösseres Halbjahr. */
function jsIst(s, tid, per){
  const e = s.teamEckdaten[tid] || {}, hjs = per === 'Jahr' ? ['H1', 'H2'] : [per], o = {tn: 0, n: 0, eh: 0, kurse: [], da: false};
  hjs.forEach(h => { const x = {tn: 0, n: 0, eh: 0}; Object.keys(e).forEach(k => { const m = k.match(/^nds:(H[12]):(.+):(tn|n|eh)$/); if (!m || m[1] !== h) return; x[m[3]] += num(e[k]); o.da = true; if (!o.kurse.includes(m[2])) o.kurse.push(m[2]); }); o.tn += x.tn; o.eh += x.eh; o.n = Math.max(o.n, x.n); });
  return o;
}
/* Anwesenheit pro Spieler (Tabelle anwesenheit): ein neuer Import eines Kurses ersetzt dessen Zeilen im Halbjahr */
async function anwSpeichern(sid, hj, js){
  if (src?.kind !== 'sb') return;
  try {
    for (const j of js.filter(j => j.kt)) {
      const q = `anwesenheit?saisonId=eq.${encodeURIComponent(sid)}&halbjahr=eq.${hj}&kurs=eq.${encodeURIComponent(j.kurs)}`;
      await sb(q, {method: 'DELETE'});
      const rows = [...new Map(j.liste.filter(x => x.nachname).map(x => [x.nachname + '|' + x.vorname, {saisonId: sid, halbjahr: hj, kurs: j.kurs, teamId: j.kt.id, nachname: x.nachname, vorname: x.vorname, anwesend: x.anwesend, einheiten: j.eh}])).values()];
      if (rows.length) await sb('anwesenheit', {method: 'POST', body: JSON.stringify(rows), headers: {Prefer: 'return=minimal'}});
    }
    ui.anw = null; toast('Anwesenheit pro Spieler gespeichert'); mgSystemeNachfuehren();
  } catch(e) { toast(/anwesenheit|relation|schema cache/i.test(e.message) ? 'Anwesenheit pro Spieler: Die Tabelle fehlt noch (supabase/anwesenheit.sql ausführen)' : 'Anwesenheit nicht gespeichert: ' + e.message); }
}
async function anwLaden(sid){
  ui.anw = {sid, laedt: true};
  try { ui.anw = {sid, rows: await sb(`anwesenheit?select=*&saisonId=eq.${encodeURIComponent(sid)}`)}; }
  catch(e) { ui.anw = {sid, fehler: e.message}; }
  if ((ui.view === 'statistik' && ui.stat === 'anw') || ui.view === 'mitgliederabgleich') render();
}
function ndsAssign(list, ziel, info = '', nachOk){
  const s = S();
  const byNorm = {}; D.personen.forEach(p => { byNorm[norm(pname(p))] = p; });
  const ein = s.zuordnungen.filter(z => art(z) === 'einheiten' && z.personId);
  const items = list.map(a => {
    let p = byNorm[norm(a.name)];
    if (!p) { const tok = norm(a.name).split(' '); p = D.personen.find(p => { const pt = norm(pname(p)).split(' '); return pt.every(t => tok.includes(t)) || tok.every(t => pt.includes(t)); }); }
    const cand = p ? ein.filter(z => z.personId === p.id) : [];
    let z = cand[0], det = a.det || '', aus = '';
    const kt = a.team && D.teams.find(t => [t.id, t.name].some(x => String(x).toLowerCase().replace(/[^a-z0-9]/g, '').endsWith(String(a.team).toLowerCase().replace(/[^a-z0-9]/g, ''))));
    if (kt) { z = cand.find(z => z.teamId === kt.id); if (!z && p) { aus = `neu|${p.id}|${kt.id}`; det += (det ? ' · ' : '') + `keine Zuordnung im Team ${kt.name}: wird als Aushilfe angelegt (Kosten zu ${kt.name}, Auszahlung an ${pname(p)})`; } }
    else if (cand.length > 1 && a.team) z = cand.find(z => norm(tname(z.teamId)).split(' ').some(t => t.length > 1 && norm(a.team).includes(t))) || cand[0];
    return {...a, det, p, aus, zid: a.n > 0 ? (z?.id || aus) : ''};
  });
  const zOpts = [['', '– nicht übernehmen –']].concat(ein.sort((a, b) => pnameRev(idx.p[a.personId]).localeCompare(pnameRev(idx.p[b.personId]), 'de')).map(z => [z.id, `${pnameRev(idx.p[z.personId])} – ${tname(z.teamId)} (${z.rolle || fname(z.funktionId)})`]));
  const ok = items.filter(i => i.zid).length;
  dialog('NDS-Import: Personen zuordnen', `${info}<p>${ok} von ${items.length} Einträgen automatisch zugeordnet. Bitte prüfen und bei Bedarf anpassen.</p>
    <div class="tw"><table><thead><tr><th class="ns">NDS-Name</th><th class="ns">Gruppe</th><th class="ns n">Einheiten</th><th class="ns">Zuordnung in der App</th></tr></thead><tbody>
    ${items.map((it, i) => `<tr><td>${esc(it.name)}</td><td class="muted" style="white-space:normal;min-width:160px;max-width:240px">${esc(it.team)}${it.det ? '<br><small>' + esc(it.det) + '</small>' : ''}</td><td class="n"><input name="n${i}" type="number" step="any" value="${it.n}" style="width:70px"></td><td><select name="z${i}" style="max-width:300px">${(it.aus ? [[it.aus, `＋ als Aushilfe in ${tname(it.aus.split('|')[2])} anlegen`]] : []).concat(zOpts).map(([k, l]) => `<option value="${esc(k)}" ${k === it.zid ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td></tr>`).join('')}
    </tbody></table></div>`, `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Übernehmen</button>`,
    (rv, v) => {
      const tgt = s.erfassung[ui.hj] ||= {}; const sum = {}, neu = {};
      items.forEach((it, i) => { let zid = v['z' + i]; if (zid?.startsWith('neu|')) zid = neu[zid] ||= ndsAushilfe(s, ...zid.split('|').slice(1)); if (zid) sum[zid] = (sum[zid] || 0) + num(v['n' + i]); });
      if (Object.keys(neu).length) toast(`${Object.keys(neu).length} Aushilfe${Object.keys(neu).length > 1 ? 'n' : ''} angelegt`);
      Object.entries(sum).forEach(([zid, n]) => { const e = tgt[zid] ||= {}; e.einheiten = ziel === 'add' ? num(e.einheiten) + n : n; e.bemerkung = e.bemerkung || 'NDS-Import'; });
      nachOk?.(); persist(); render(); toast(`${Object.keys(sum).length} Zuordnungen aktualisiert`);
    });
}

/* NDS-Anwesenheitsliste (.xlsx, Export pro Kurs) */
async function unzip(buf){
  const u = new Uint8Array(buf), dv = new DataView(buf), out = {};
  let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('keine gültige .xlsx-Datei');
  let n = dv.getUint16(e + 10, true), o = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const m = dv.getUint16(o + 10, true), cs = dv.getUint32(o + 20, true), nl = dv.getUint16(o + 28, true), xl = dv.getUint16(o + 30, true), cl = dv.getUint16(o + 32, true), lo = dv.getUint32(o + 42, true);
    const name = new TextDecoder().decode(u.subarray(o + 46, o + 46 + nl));
    out[name] = {m, cs, lo}; o += 46 + nl + xl + cl;
  }
  return async name => {
    const f = out[name]; if (!f) return null;
    const st = f.lo + 30 + dv.getUint16(f.lo + 26, true) + dv.getUint16(f.lo + 28, true), data = u.subarray(st, st + f.cs);
    if (f.m === 0) return new TextDecoder().decode(data);
    return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}
async function readXlsx(file){
  const get = await unzip(await file.arrayBuffer()), P = t => new DOMParser().parseFromString(t, 'application/xml');
  const ss = await get('xl/sharedStrings.xml'), strs = ss ? [...P(ss).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  let sheet = 'xl/worksheets/sheet1.xml';
  const wb = await get('xl/workbook.xml'), rels = await get('xl/_rels/workbook.xml.rels');
  if (wb && rels) { const first = P(wb).getElementsByTagName('sheet')[0], rid = first?.getAttribute('r:id'); const rel = rid && [...P(rels).getElementsByTagName('Relationship')].find(r => r.getAttribute('Id') === rid); if (rel) sheet = 'xl/' + rel.getAttribute('Target').replace(/^\/?xl\//, ''); }
  const x = await get(sheet); if (!x) throw new Error('Tabellenblatt nicht gefunden');
  const rows = [];
  [...P(x).getElementsByTagName('row')].forEach(r => {
    const ri = +r.getAttribute('r') - 1, row = rows[ri] = [];
    [...r.getElementsByTagName('c')].forEach(c => {
      const ref = c.getAttribute('r').replace(/\d+/g, ''); let ci = 0; for (const ch of ref) ci = ci * 26 + ch.charCodeAt(0) - 64; ci--;
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent;
      row[ci] = t === 's' ? strs[+v] ?? '' : t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(t => t.textContent).join('') : t === 'str' || t === 'b' ? v ?? '' : v === undefined ? '' : +v;
    });
  });
  return Array.from(rows, r => Array.from(r || [], v => v ?? ''));
}
function xlDate(v){
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10);
  const m = String(v).match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const i = String(v).match(/^\d{4}-\d{2}-\d{2}/); return i ? i[0] : '';
}
function hjRange(s, hj){
  const y = +(String(s.id).match(/\d{4}/) || [new Date().getFullYear()])[0];
  return hj === 'H1' ? [`${y}-07-01`, `${y}-12-31`] : [`${y + 1}-01-01`, `${y + 1}-06-30`];
}
/* Aushilfe: Person hat in der NDS Einheiten in einem Team, in dem sie keine Zuordnung hat.
   Neue Zuordnung im Aushilfe-Team (Kosten dort), Budget 0, Ansatz wie in ihrer bisherigen Trainer-Zuordnung. Ausbezahlt wird mit ihrem Beleg. */
function ndsAushilfe(s, pid, teamId, notiz = 'Aushilfe aus NDS-Import'){
  const vor = s.zuordnungen.find(z => z.personId === pid && art(z) === 'einheiten' && !istOffen(z.teamId));
  const z = {id: uid('z'), personId: pid, teamId, funktionId: vor?.funktionId || 'TR', rolle: 'Aushilfe', trainings: 0, spiele: 0, einheitenBudget: 0,
    grund: vor ? num(vor.grund) : (D.einstellungen.ansatzGrund || 10), js: jsAuto() ? jsWert(pid, s) : (vor ? num(vor.js) : 0), treue: vor ? num(vor.treue) : 0, faktor: vor ? num(vor.faktor) || 1 : 1,
    pauschaleH1: 0, pauschaleH2: 0, ansatzEinsatz: 0, budgetEinsaetze: 0, budgetManuell: null, notiz};
  s.zuordnungen.push(z); return z.id;
}
/* Aushilfe auf der Team-Seite: wie beim NDS-Import, aber von Hand. Person wählen, Einheiten eintragen.
   Im Team entsteht eine Zuordnung «Aushilfe» mit Budget 0 (Ansatz wie in ihrer Trainer-Funktion) oder die Einheiten kommen zur bestehenden Aushilfe dazu.
   Trainer dürfen das für ihr eigenes Team (Funktion aushilfe_erfassen, supabase/aushilfe.sql); geprüft wird wie immer vom Sportchef. */
const ausDarf = () => (!readOnly() || !!src?.vorschau) && (   // in der Vorschau sichtbar wie für die Person, Speichern geht dort nicht
  src?.kind !== 'sb' || ['admin', 'sportchef', 'trainer', 'funktionaer'].includes(rolle()));
function ausVor(s, pid){ return s.zuordnungen.filter(z => z.personId === pid && art(z) === 'einheiten' && z.rolle !== 'Aushilfe' && !istOffen(z.teamId)).sort((a, b) => num(b.einheitenBudget) - num(a.einheitenBudget))[0]; }
function ausLokal(s, teamId, hj, pid, n, bem){
  const im = s.zuordnungen.filter(z => z.teamId === teamId && z.personId === pid), alt = im.find(z => z.rolle === 'Aushilfe');
  if (!alt && im.length) throw new Error(`${pname(idx.p[pid])} hat schon eine Funktion in diesem Team. Die Einheiten bitte dort erfassen.`);
  if (s.belege[hj]?.[pid]?.status === 'ausbezahlt') throw new Error(`${pname(idx.p[pid])} ist für dieses Halbjahr schon ausbezahlt.`);
  let zid = alt?.id;
  if (!zid) { zid = ndsAushilfe(s, pid, teamId, 'Aushilfe, erfasst auf der Team-Seite'); const z = s.zuordnungen.find(z => z.id === zid), vor = ausVor(s, pid); if (vor) Object.assign(z, {funktionId: vor.funktionId, grund: num(vor.grund), treue: num(vor.treue), faktor: num(vor.faktor) || 1, js: jsAuto() ? jsWert(pid, s) : num(vor.js)}); }
  const e = (s.erfassung[hj] ||= {})[zid] ||= {};
  e.einheiten = num(e.einheiten) + n; e.bemerkung = [e.bemerkung, bem].filter(Boolean).join(' · ') || 'Aushilfe';
  delete e.status; delete e.statusAm; delete e.statusVon; delete e.stimmt;
  return !alt;
}
async function aushilfeDialog(teamId){
  const s = S(), t = idx.t[teamId]; if (!t) return;
  const tr = src?.kind === 'sb' && istTrainer();
  if (tr) {
    try { ui.ausPers = await sbRpc('aushilfe_personen', {p_saison: s.id}); }
    catch(e) { return toast('Aushilfe erfassen ist noch nicht eingerichtet. Bitte beim Admin melden.'); }
  } else ui.ausPers = D.personen.filter(p => p.aktiv !== false).map(p => ({id: p.id, vorname: p.vorname, nachname: p.nachname, teams: [...new Set(s.zuordnungen.filter(z => z.personId === p.id).map(z => z.teamId))].join(', ')}));
  const hj0 = ['H1', 'H2'].includes(ui.tsMode) ? ui.tsMode : ui.hj || 'H1';
  const zeile = i => `<div class="ausrow" data-ausrow><div class="ausp">${fp('p' + i, 'Person', '', '', '– Person wählen –').replace('data-psu ', 'data-psu data-psuq="aus" ')}<div class="hint" data-ausinfo></div></div><label class="ausn">Einheiten<input name="n${i}" type="number" step="any" min="0" inputmode="decimal" placeholder="0"></label><label class="ausb">Bemerkung<input name="b${i}" placeholder="z. B. Training 14.10."></label></div>`;
  let rows = 1;
  dialog(`Aushilfe erfassen · ${t.name}`, `<p style="margin-top:0">Wer hat in diesem Team ausgeholfen? Person wählen und die geleisteten Einheiten eintragen (jedes Training oder Spiel ist eine Einheit).</p>
    <div class="form"><label>Halbjahr<select name="hj">${['H1', 'H2'].map(h => `<option value="${h}" ${h === hj0 ? 'selected' : ''}>${HJk[h]} ${esc(s.name)}</option>`).join('')}</select></label></div>
    <div id="ausTab">${zeile(0)}</div>
    <button type="button" class="btn sm" id="ausPlus" style="margin-top:6px">＋ weitere Person</button>
    <p class="hint">Im Team entsteht eine Zuordnung «Aushilfe» mit Budget 0 und dem Ansatz aus der Trainer-Funktion der Person. Die Kosten gehen auf ${esc(t.name)}, ausbezahlt wird mit dem normalen Beleg der Person. Hat sie hier schon eine Aushilfe, werden die Einheiten dazugezählt. ${tr ? 'Der Bereich prüft und bestätigt, der Vorstand gibt frei.' : 'Danach wie immer bestätigen und freigeben unter Entschädigung.'}</p>`,
    `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Erfassen</button>`,
    async (rv, v) => {
      const hj = v.hj === 'H2' ? 'H2' : 'H1', list = [];
      for (let i = 0; i < rows; i++) { const pid = v['p' + i], n = num(v['n' + i]); if (pid && n > 0) list.push({pid, n, bem: String(v['b' + i] || '').trim()}); }
      if (!list.length) return toast('Nichts erfasst: Person und Einheiten fehlen');
      if (src?.vorschau) return toast('Vorschau: Änderungen werden nicht gespeichert');
      const fehler = []; let neu = 0, ok = 0;
      if (tr) {
        for (const x of list) { try { await sbRpc('aushilfe_erfassen', {p_saison: s.id, p_team: teamId, p_halbjahr: hj, p_person: x.pid, p_einheiten: x.n, p_bemerkung: x.bem || null}); ok++; } catch(e) { fehler.push(e.message); } }
        if (ok) await openSource(src, true);
      } else {
        list.forEach(x => { try { if (ausLokal(s, teamId, hj, x.pid, x.n, x.bem)) neu++; ok++; } catch(e) { fehler.push(e.message); } });
        if (ok) { persist(); render(); }
      }
      if (fehler.length) toast((ok ? `${ok} erfasst. ` : '') + fehler.join(' · '));
      else toast(`${ok} Aushilfe${ok > 1 ? 'n' : ''} erfasst${neu ? `, ${neu} neu im Team` : ''}${tr ? '. Der Bereich prüft' : ''}`);
    });
  const tab = $('#ausTab'), info = row => {
    const pid = row.querySelector('input[type=hidden]').value, el = row.querySelector('[data-ausinfo]'); if (!pid) { el.textContent = ''; return; }
    const alt = s.zuordnungen.find(z => z.teamId === teamId && z.personId === pid && z.rolle === 'Aushilfe'), andere = s.zuordnungen.find(z => z.teamId === teamId && z.personId === pid && z.rolle !== 'Aushilfe');
    if (andere) { el.innerHTML = '<span class="neg">hat schon eine Funktion in diesem Team, bitte dort erfassen</span>'; return; }
    if (alt) { el.textContent = `schon Aushilfe hier, Einheiten werden dazugezählt · CHF ${chf(ansatzEff(alt))} pro Einheit`; return; }
    const vor = tr ? null : ausVor(s, pid);
    el.textContent = tr ? 'neu als Aushilfe, Ansatz wie in seiner Trainer-Funktion' : vor ? `neu als Aushilfe · CHF ${chf(ansatz({...vor, js: jsAuto() ? jsWert(pid, s) : vor.js}))} pro Einheit wie in ${tname(vor.teamId)}` : `neu als Aushilfe · keine Trainer-Funktion, Standard-Ansatz (bitte prüfen)`;
  };
  tab.addEventListener('change', e => { const r = e.target.closest('[data-ausrow]'); if (r && e.target.type === 'hidden') info(r); });
  $('#ausPlus').onclick = () => { tab.insertAdjacentHTML('beforeend', zeile(rows++)); tab.querySelector(`[data-ausrow]:last-child [data-psu]`).focus(); };
  setTimeout(() => tab.querySelector('[data-psu]')?.focus(), 50);
}
async function ndsXlsx(files){
  const s = S(), hj = ui.hj, [von, bis] = hjRange(s, hj), list = [], js = []; let ausser = 0, kurse = [];
  for (const file of files) {
    const rows = await readXlsx(file), lab = r => String(r?.[0] ?? '').trim();
    const kurs = String(rows.find(r => /^kurs$/i.test(lab(r)))?.[1] ?? '').trim() || file.name;
    const dRow = rows.find(r => /^datum$/i.test(lab(r))), tRow = rows.find(r => /^symbol der tagesaktivit/i.test(lab(r)));
    if (!dRow) throw new Error(`${file.name}: keine Zeile "Datum" gefunden. Ist das eine NDS-Anwesenheitsliste?`);
    const cols = []; dRow.forEach((v, i) => { if (i > 0) { const d = xlDate(v); if (d) { if (d >= von && d <= bis) cols.push(i); else ausser++; } } });
    const li = rows.findIndex(r => /^leiter/i.test(lab(r))); if (li < 0) throw new Error(`${file.name}: Abschnitt "Leiter/-in" nicht gefunden`);
    kurse.push(kurs); tmMerk('nds', kurs);
    /* J+S: Anwesenheiten der Teilnehmer zählen (nur Summen, keine Namen). Eine Einheit zählt, wenn mindestens jemand anwesend war. */
    const ti = rows.findIndex((r, i) => i > li && /^teilnehmer/i.test(lab(r))), da = r => cols.filter(c => String(r?.[c] ?? '').trim());
    if (ti > 0) {
      const tr = []; for (let i = ti + 1; i < rows.length; i++) { const r = rows[i]; if (lab(r) && !/^\d+$/.test(lab(r))) break; if (String(r[1] ?? '').trim()) tr.push(r); }
      const akt = new Set(rows.slice(li + 1).flatMap(r => da(r)));
      js.push({kurs, kt: ndsTeam(kurs), tn: tr.reduce((t, r) => t + da(r).length, 0), n: tr.filter(r => da(r).length).length, eh: akt.size,
        liste: tr.map(r => ({nachname: String(r[1] ?? '').trim(), vorname: String(r[2] ?? '').trim(), anwesend: da(r).length}))});
    }
    for (let i = li + 1; i < rows.length; i++) {
      const r = rows[i]; if (/^teilnehmer/i.test(lab(r))) break;
      const name = `${String(r[2] ?? '').trim()} ${String(r[1] ?? '').trim()}`.trim(); if (!name) continue;
      const da = cols.filter(c => String(r[c] ?? '').trim());
      const wk = da.filter(c => /wettkampf/i.test(String(tRow?.[c] ?? ''))).length;
      list.push({name, team: kurs, n: da.length, det: `${String(r[3] ?? '').trim()} · ${da.length - wk} Trainings, ${wk} Wettkämpfe`});
    }
  }
  const info = `<p class="hint">${files.length === 1 ? 'Kurs' : 'Kurse'} ${esc(kurse.join(', '))} · Ziel: ${HJ[ui.hj]}, ${esc(s.name)} · gezählt werden Daten vom ${von.split('-').reverse().join('.')} bis ${bis.split('-').reverse().join('.')}${ausser ? ` (${ausser} Daten ausserhalb ignoriert)` : ''}. Jede Anwesenheit eines Leiters (Training oder Wettkampf) = 1 Einheit.</p>${js.length ? `<p class="hint">J+S-Teilnehmer (für die Auswertung J+S): ${js.map(j => `${esc(j.kurs)}${j.kt ? ` → ${esc(j.kt.name)}` : ' → <b class="neg">kein Team gefunden</b>'}: ${j.n} Teilnehmende, ${j.tn} Einsätze in ${j.eh} Einheiten`).join(' · ')}</p>` : ''}`;
  ndsAssign(list, 'set', info, () => js.forEach(j => { if (!j.kt) return; const e = s.teamEckdaten[j.kt.id] ||= {}, k = `nds:${hj}:${ndsKurs(j.kurs)}:`; e[k + 'tn'] = j.tn; e[k + 'n'] = j.n; e[k + 'eh'] = j.eh; }) || anwSpeichern(s.id, hj, js));
}
