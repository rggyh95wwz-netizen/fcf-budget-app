"use strict";
/* Platz- und Trainingsplanung (supabase/platzplanung.sql, Konzept im Vault 03_Zielplattform/konzept-platz-und-trainingsplanung.md).
   Etappe 1: Plätze mit Freigabe-Stufen, Grundplan der Teams, Garderoben mit Perioden, Heimspiele, Tagesplan mit einfachem Vorschlag und Bestätigung.
   Bearbeiten: Leitung (Admin, Sportchef) alles; Personen im Team PLATZWART (Funktion) Tagesplan, Ausnahmen, Heimspiele und Bestätigung. Lesen: alle Angemeldeten. */
const PP_SLOTS = [['S1', '17:30', '19:00'], ['S2', '19:00', '20:30'], ['S3', '20:30', '22:00']];
const PP_TAGE = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const PP_STUFEN = {voll: ['voll belastbar', 'voll'], eins: ['nur 1 Training pro Tag', '1×'], leicht: ['nur leichte Spieler', 'leicht'], gesperrt: ['gesperrt', '–']};
const PP_STUFE_NEXT = {voll: 'eins', eins: 'leicht', leicht: 'gesperrt', gesperrt: 'voll'};
const PP_TEILE = {ganz: ['ganz', 1, [1, 2, 3, 4]], H1: ['½ Hälfte 1', .5, [1, 2]], H2: ['½ Hälfte 2', .5, [3, 4]], V1: ['¼ Viertel 1', .25, [1]], V2: ['¼ Viertel 2', .25, [2]], V3: ['¼ Viertel 3', .25, [3]], V4: ['¼ Viertel 4', .25, [4]]};
const PP_BEDARF = {1: 'ganz', 0.5: '½', 0.25: '¼'};
const PP_GRUPPEN = {frauen: 'Frauen/Juniorinnen', herren: 'Herren/Junioren', kinder: 'Kinder'};
const PP_TABS = [['tag', 'Tagesplan'], ['grundplan', 'Grundplan'], ['winter', 'Winterplan'], ['hallen', 'Hallen'], ['plaetze', 'Plätze & Freigabe'], ['garderoben', 'Garderoben'], ['spiele', 'Heimspiele']];
/* Schema Kleine Allmend (vom Nutzer bestätigt): x, y, Breite, Höhe in Metern, Ausrichtung v = Tore oben/unten, h = Tore links/rechts */
const PP_GEO = {P6: [0, 15, 65, 100, 'v'], P1: [125, 15, 65, 100, 'v'], P5: [232, 0, 60, 45, 'h'], P4: [310, 0, 65, 90, 'v'], P2: [230, 58, 65, 100, 'v'], P3: [310, 103, 65, 100, 'v'], P7: [108, 150, 100, 65, 'h']};
const ppWart = () => !!src?.personId && D.saisons.some(s => s.zuordnungen.some(z => z.teamId === 'PLATZWART' && z.personId === src.personId));
const ppLeitung = () => src?.kind === 'sb' && !src?.vorschau && ['admin', 'sportchef'].includes(rolle());
const ppTagDarf = () => ppLeitung() || (src?.kind === 'sb' && !src?.vorschau && ppWart());
const ppSicht = () => src?.kind === 'sb' && (spLeitung() || ppWart());
const ppIso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ppDat = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const ppWt = s => { const w = ppDat(s).getDay(); return w === 0 ? 7 : w; };
const ppDatTxt = s => `${PP_TAGE[ppWt(s)]} ${ppDat(s).toLocaleDateString('de-CH', {day: '2-digit', month: '2-digit', year: 'numeric'})}`;
const ppPlatz = id => ui.pp?.plaetze?.find(p => p.id === id);
const ppPName = id => ppPlatz(id)?.name || id || '–';
const ppKurz = id => String(ppPName(id)).replace(/^Platz\s*/, '').replace(/\s.*$/, '');
const ppProfil = tid => ui.pp?.profil?.find(p => p.teamId === tid) || {teamId: tid, spielform: '11', bedarf: 1, belastung: 'normal', garderoben: 1, gruppe: 'herren', kunstrasen: true};
const ppTeams = () => D.teams.filter(t => t.aktiv !== false && !OHNE_PLATZ.includes(t.kategorie)).sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9));
async function ppLaden(){
  const pp = ui.pp ||= {}; if (pp.laden) return; pp.laden = true;
  const q = {plaetze: 'pp_plaetze?select=*&order=pos.asc', perioden: 'pp_perioden?select=*&order=von.asc', freigabe: 'pp_freigabe?select=*', ausnahmen: 'pp_ausnahmen?select=*&order=datum.asc',
    profil: 'pp_team_profil?select=*', grundplan: 'pp_grundplan?select=*', garderoben: 'pp_garderoben?select=*&order=pos.asc', gper: 'pp_garderoben_perioden?select=*&order=von.asc',
    spiele: 'pp_heimspiele?select=*&order=datum.asc,anstoss.asc'};
  try { const r = await Promise.all(Object.values(q).map(x => sb(x))); Object.keys(q).forEach((k, i) => { pp[k] = r[i]; }); pp.err = ''; pp.tp = {}; pp.st = {}; }
  catch(e){ pp.err = e.status === 404 || /schema cache|does not exist/i.test(e.message) ? 'fehlt' : e.message; }
  /* Hallenplanung (hallenplanung.sql) getrennt laden: fehlt sie noch, geht die Platzplanung trotzdem */
  try { [pp.hallen, pp.winter, pp.slots] = await Promise.all(['hp_hallen?select=*&order=pos.asc', 'hp_winter?select=*&order=von.asc', 'hp_slots?select=*'].map(x => sb(x))); pp.hpErr = ''; }
  catch(e){ pp.hallen = []; pp.winter = []; pp.slots = []; pp.hpErr = e.status === 404 || /schema cache|does not exist/i.test(e.message) ? 'fehlt' : e.message; }
  try { pp.zusatz = await sb('pp_zusatz?select=*&order=wochentag.asc,von.asc'); pp.zuOk = true; } catch(e){ pp.zusatz = []; }   // sommerplan.sql
  pp.ok = true; pp.laden = false; if (ui.view === 'platzplan') render();
}
async function ppTagLaden(datum, neu){
  const pp = ui.pp; if (!pp || (!neu && pp.tp[datum]) || pp['l' + datum]) return; pp['l' + datum] = true;
  try { const [tp, st] = await Promise.all([sb(`pp_tagesplan?select=*&datum=eq.${datum}`), sb(`pp_tag_status?select=*&datum=eq.${datum}`)]); pp.tp[datum] = tp; pp.st[datum] = st[0] || null; }
  catch(e){ pp.tp[datum] = []; toast('Tagesplan nicht geladen: ' + e.message); }
  pp['l' + datum] = false; if (ui.view === 'platzplan') render();
}
async function ppUp(table, rows, conflict){
  const r = await sb(`${table}${conflict ? `?on_conflict=${conflict}` : ''}`, {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=representation'}, body: JSON.stringify(rows)});
  if (!r?.length) throw new Error('Keine Berechtigung'); return r;
}
async function ppDel(table, filter){ const r = await sb(`${table}?${filter}`, {method: 'DELETE', headers: {Prefer: 'return=representation'}}); if (!r?.length) throw new Error('Keine Berechtigung'); return r; }
const ppErsetzen = (liste, neu, key = r => r.id) => { for (const n of neu) { const i = liste.findIndex(x => key(x) === key(n)); if (i < 0) liste.push(n); else liste[i] = n; } };
/* Periode, Stufe, Grundplan und Garderoben für ein Datum */
const ppPeriode = datum => [...(ui.pp.perioden || [])].reverse().find(p => p.von <= datum && p.bis >= datum) || null;
function ppStufe(platzId, datum, slot){
  const a = [...ui.pp.ausnahmen].reverse().find(x => x.datum === datum && x.platzId === platzId && (!x.slot || x.slot === slot)); if (a) return [a.stufe, a];
  const per = ppPeriode(datum); if (!per) return ['voll', null];
  const f = ui.pp.freigabe.find(x => x.periodeId === per.id && x.platzId === platzId && x.wochentag === ppWt(datum) && x.slot === slot); return [f?.stufe || 'voll', null];
}
const ppGrund = (datum, slot) => { const per = ppPeriode(datum); return per ? ui.pp.grundplan.filter(g => g.periodeId === per.id && g.wochentag === ppWt(datum) && g.slot === slot) : []; };
function ppGardFrei(gid, datum){
  const g = ui.pp.garderoben.find(x => x.id === gid); if (!g || g.aktiv === false) return false;
  let v = g.standard; for (const p of ui.pp.gper) if (p.garderoben.includes(gid) && p.von <= datum && p.bis >= datum) v = p.verfuegbar; return v;
}
const ppSpielSlot = (sp) => { const [h, m] = sp.anstoss.split(':').map(Number), a = h * 60 + m - (sp.vorher ?? 60), e = h * 60 + m + (sp.dauer ?? 90) + (sp.nachher ?? 30), mn = t => { const [x, y] = t.split(':').map(Number); return x * 60 + y; };
  return PP_SLOTS.filter(([, v, b]) => a < mn(b) && e > mn(v)).map(s => s[0]); };
/* Belegung eines Slots: Einträge aus dem Tagesplan plus Heimspiele (ganzer Platz) */
function ppBelegung(datum, slot){
  const tp = (ui.pp.tp[datum] || []).filter(x => x.slot === slot && x.platzId);
  const sp = ui.pp.spiele.filter(s => s.datum === datum && s.platzId && ppSpielSlot(s).includes(slot)).map(s => ({id: 'sp-' + s.id, spiel: s, teamId: s.teamId, platzId: s.platzId, teil: 'ganz', garderoben: s.garderoben || []}));
  return [...sp, ...tp];
}
function ppPruefen(datum, slot){
  const bel = ppBelegung(datum, slot), w = {};
  const add = (id, t) => (w[id] ||= []).push(t);
  for (const e of bel) {
    const p = ppPlatz(e.platzId), [st] = ppStufe(e.platzId, datum, slot), pr = ppProfil(e.teamId);
    if (st === 'gesperrt') add(e.id, `${ppPName(e.platzId)} ist gesperrt`);
    if (st === 'leicht' && pr.belastung !== 'leicht' && !e.spiel) add(e.id, 'Platz nur für leichte Spieler');
    if (p && p.teilbar < 4 && /^V/.test(e.teil) || p && p.teilbar < 2 && e.teil !== 'ganz') add(e.id, `${ppPName(e.platzId)} ist nicht so teilbar`);
    if (!e.spiel && p && !p.eignung?.[pr.spielform]) add(e.id, `${pr.spielform}er passt nicht auf ${ppPName(e.platzId)}`);
    if (!e.spiel && ui.pp.spiele.some(s => s.datum === datum && s.teamId === e.teamId)) add(e.id, 'Team hat heute ein Heimspiel');
    if (!e.spiel && p?.belag === 'Kunstrasen' && pr.kunstrasen === false) add(e.id, 'Team will nicht auf Kunstrasen');
    for (const o of bel) if (o !== e && o.platzId === e.platzId && PP_TEILE[o.teil][2].some(x => PP_TEILE[e.teil][2].includes(x))) add(e.id, `überschneidet sich mit ${tname(o.teamId)}`);
    for (const g of e.garderoben || []) {
      if (!ppGardFrei(g, datum)) add(e.id, `Garderobe ${g} ist nicht verfügbar`);
      for (const o of bel) if (o !== e && (o.garderoben || []).includes(g) && ppProfil(o.teamId).gruppe !== pr.gruppe) add(e.id, `Garderobe ${g} gemischt mit ${tname(o.teamId)}`);
    }
  }
  for (const pl of ui.pp.plaetze) {   // Höchstzahl pro Tag und «nur 1 Training»
    const tag = [...new Map(PP_SLOTS.flatMap(([s]) => ppBelegung(datum, s).filter(e => e.platzId === pl.id)).map(e => [e.id, e])).values()], last = tag.reduce((m, e) => m + PP_TEILE[e.teil][1], 0);
    if (last > pl.maxTag) tag.forEach(e => add(e.id, `${pl.name}: ${last} von max. ${pl.maxTag} Einheiten heute`));
    const eins = PP_SLOTS.some(([s]) => ppStufe(pl.id, datum, s)[0] === 'eins');
    if (eins && new Set(tag.map(e => e.slot || 'sp')).size > 1) tag.forEach(e => add(e.id, `${pl.name}: heute nur 1 Training`));
  }
  return w;
}
/* Einfacher Vorschlag: freie Teams des Grundplans auf den bestgeeigneten freien Platzteil, Belastung gleichmässig verteilen, Garderoben nach Gruppe */
function ppVorschlag(datum){
  const neu = [], tp = ui.pp.tp[datum] || [], last = {};
  const gezaehlt = new Set();   // Heimspiele über mehrere Slots nur einmal zählen
  for (const [slot] of PP_SLOTS) for (const e of ppBelegung(datum, slot)) if (!gezaehlt.has(e.id)) { gezaehlt.add(e.id); last[e.platzId] = (last[e.platzId] || 0) + PP_TEILE[e.teil][1]; }
  const spielt = tid => ui.pp.spiele.some(s => s.datum === datum && s.teamId === tid);
  for (const [slot] of PP_SLOTS) {
    const offen = ppGrund(datum, slot).filter(g => !spielt(g.teamId) && !tp.some(x => x.slot === slot && x.teamId === g.teamId && x.platzId)).sort((a, b) => !!b.platzId - !!a.platzId || (b.bedarf ?? ppProfil(b.teamId).bedarf) - (a.bedarf ?? ppProfil(a.teamId).bedarf));
    const bel = () => [...ppBelegung(datum, slot), ...neu.filter(n => n.slot === slot)];
    for (const g of offen) {
      const pr = ppProfil(g.teamId), bedarf = +(g.bedarf ?? pr.bedarf), teile = bedarf === 1 ? ['ganz'] : bedarf === .5 ? ['H1', 'H2'] : ['V1', 'V2', 'V3', 'V4'];
      let best = null;
      for (const p of ui.pp.plaetze.filter(p => p.aktiv !== false)) {
        const [st] = ppStufe(p.id, datum, slot), eig = p.eignung?.[pr.spielform];
        if (!eig || st === 'gesperrt' || (st === 'leicht' && pr.belastung !== 'leicht') || (p.belag === 'Kunstrasen' && pr.kunstrasen === false)) continue;
        if (st === 'eins' && (last[p.id] || 0) > 0) continue;
        if ((last[p.id] || 0) + bedarf > p.maxTag) continue;
        for (const t of teile) {
          if ((p.teilbar < 2 && t !== 'ganz') || (p.teilbar < 4 && /^V/.test(t))) continue;
          if (bel().some(o => o.platzId === p.id && PP_TEILE[o.teil][2].some(x => PP_TEILE[t][2].includes(x)))) continue;
          const score = (p.id === g.platzId ? -100 : 0) + eig * 10 + (last[p.id] || 0) * 3 / p.maxTag * 3 + (p.belag === 'Kunstrasen' ? 1 : 0);
          if (!best || score < best.score) best = {score, p, t, eig};
          break;
        }
      }
      const alt = tp.find(x => x.slot === slot && x.teamId === g.teamId);
      if (!best) { neu.push({...(alt || {}), id: alt?.id || uid('tp'), datum, slot, teamId: g.teamId, platzId: null, teil: 'ganz', garderoben: alt?.garderoben || [], quelle: 'auto', begruendung: 'Kein passender Platz frei'}); continue; }
      last[best.p.id] = (last[best.p.id] || 0) + bedarf;
      const belegtG = [...bel().flatMap(o => o.garderoben || []), ...offen.filter(o => o !== g).flatMap(o => o.garderoben || [])], gard = [];
      for (const x of g.garderoben || []) if (ppGardFrei(x, datum)) gard.push(x);   // im Grundplan festgelegt, auch zu zweit in einer Garderobe
      if (!gard.length && pr.fixGarderobe && ppGardFrei(pr.fixGarderobe, datum) && !belegtG.includes(pr.fixGarderobe)) gard.push(pr.fixGarderobe);
      if (!g.garderoben?.length || !gard.length) for (const gg of ui.pp.garderoben) { if (gard.length >= pr.garderoben) break; if (!gard.includes(gg.id) && !belegtG.includes(gg.id) && ppGardFrei(gg.id, datum)) gard.push(gg.id); }
      neu.push({...(alt || {}), id: alt?.id || uid('tp'), datum, slot, teamId: g.teamId, platzId: best.p.id, teil: best.t, garderoben: gard, quelle: 'auto',
        begruendung: `Eignung ${best.eig} für ${pr.spielform}er · ${best.p.name} heute ${last[best.p.id]} von ${best.p.maxTag} Einheiten`});
    }
  }
  return neu;
}
/* Lageplan (Schema) mit Belegung eines Slots */
function ppPlan(datum, slot, klein){
  const S = 2.75, OX = 8, OY = 8, R = v => v * S, W = R(375) + 16, H = R(215) + 16, bel = ppBelegung(datum, slot);
  const box = (x, y, w, h, o, t) => { const k = PP_TEILE[t][2]; if (t === 'ganz') return [x, y, w, h];
    if (k.length === 2) return o === 'v' ? [x, y + (k[0] === 1 ? 0 : h / 2), w, h / 2] : [x + (k[0] === 1 ? 0 : w / 2), y, w / 2, h];
    const i = k[0] - 1; return [x + (i % 2) * w / 2, y + Math.floor(i / 2) * h / 2, w / 2, h / 2]; };
  let s = `<rect x="${OX + R(113)}" y="${OY + R(3)}" width="${R(89)}" height="${R(124)}" rx="${R(44)}" fill="#e8b7a8"/>`;
  for (const [id, [x0, y0, w0, h0, o]] of Object.entries(PP_GEO)) {
    const p = ppPlatz(id); if (!p) continue;
    const [st] = ppStufe(id, datum, slot), x = OX + R(x0), y = OY + R(y0), w = R(w0), h = R(h0);
    const fill = st === 'gesperrt' ? '#a9b0ba' : p.belag === 'Kunstrasen' ? '#2f8a6a' : '#5a9e55';
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}"/><rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="1.4"/>`;
    s += o === 'v' ? `<line x1="${x + 3}" y1="${y + h / 2}" x2="${x + w - 3}" y2="${y + h / 2}" stroke="rgba(255,255,255,.7)" stroke-width="1.4"/>` : `<line x1="${x + w / 2}" y1="${y + 3}" x2="${x + w / 2}" y2="${y + h - 3}" stroke="rgba(255,255,255,.7)" stroke-width="1.4"/>`;
    for (const e of bel.filter(e => e.platzId === id)) { const [a, b, c, d] = box(x, y, w, h, o, e.teil), fs = c > 120 ? 30 : 22;
      s += `<rect x="${a + 3}" y="${b + 3}" width="${c - 6}" height="${d - 6}" rx="5" fill="${e.spiel ? '#1c2230' : '#c8102e'}" opacity=".9"/><text x="${a + c / 2}" y="${b + d / 2 + 4}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#fff">${esc(((e.spiel ? '⚽ ' : '') + tname(e.teamId)).slice(0, c > 200 ? 22 : c > 120 ? 12 : 7))}</text>${(e.garderoben || []).length ? `<text x="${a + c / 2}" y="${b + d / 2 + 30}" text-anchor="middle" font-size="19" fill="#fff">${esc(e.garderoben.join('+'))}</text>` : ''}`; }
    s += `<circle cx="${x + 22}" cy="${y + 22}" r="17" fill="#fff"/><text x="${x + 22}" y="${y + 30}" text-anchor="middle" font-size="22" font-weight="800" fill="#1c2230">${esc(ppKurz(id))}</text>`;
    if (st !== 'voll') s += `<text x="${x + w - 6}" y="${y + h - 10}" text-anchor="end" font-size="20" font-weight="700" fill="#fff">${esc(PP_STUFEN[st][1])}</text>`;
  }
  return `<svg class="ppplan" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${klein ? 520 : 760}px;height:auto" font-family="system-ui,sans-serif">${s}</svg>`;
}
const ppSel = (attr, val, opts, leer = '') => `<select ${attr}>${leer !== null ? `<option value="">${esc(leer)}</option>` : ''}${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(val ?? '') === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
function ppStatusTag(st){
  const s = st?.status || 'entwurf', l = {entwurf: ['Entwurf', ''], vorschlag: ['Vorschlag', 'warn'], bestaetigt: ['Bestätigt', 'ok'], geaendert: ['Geändert nach Bestätigung', 'warn']}[s];
  return `<span class="tag pptag ${l[1]}">${l[0]}${st?.bestaetigtVon && s === 'bestaetigt' ? ` · ${esc(st.bestaetigtVon)}` : ''}</span>`;
}
V.platzplan = () => {
  const pp = ui.pp ||= {}, top = pageTop('Platzplanung', false);
  if (src?.kind !== 'sb') return top + '<div class="card empty">Nur mit Anmeldung.</div>';
  if (!pp.ok) { setTimeout(ppLaden, 0); return top + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (pp.err === 'fehlt') return top + '<div class="notice warn">Die Platzplanung ist noch nicht eingerichtet: Der Admin muss einmal das SQL «platzplanung.sql» im Supabase SQL Editor ausführen.</div>';
  if (pp.err) return top + `<div class="notice warn">Fehler beim Laden: ${esc(pp.err)}</div>`;
  const tab = PP_TABS.some(t => t[0] === ui.ppTab) ? ui.ppTab : 'tag';
  return top + `<div class="toolbar" style="margin-bottom:12px;flex-wrap:wrap"><div class="seg etabs">${PP_TABS.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="ppTab" data-id="${k}">${l}</button>`).join('')}</div>
    <span class="sp"></span><a class="btn" href="infoscreen.html${ui.ppDatum ? '?datum=' + ui.ppDatum : ''}" target="_blank" rel="noopener" title="Infoscreen 16:9 in neuem Fenster (zeigt nur bestätigte Tage)">📺 Infoscreen</a><button class="btn" data-act="ppNeuLaden">↻ Neu laden</button></div>` + ({tag: ppTagView, grundplan: ppGrundView, winter: hpWinterView, hallen: hpHallenView, plaetze: ppPlaetzeView, garderoben: ppGardView, spiele: ppSpieleView}[tab])();
};
function ppTagView(){
  const pp = ui.pp, datum = ui.ppDatum ||= (() => { const d = new Date(); while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1); return ppIso(d); })();
  if (!pp.tp[datum]) { setTimeout(() => ppTagLaden(datum), 0); return '<div class="card"><p class="muted">Lade Tagesplan …</p></div>'; }
  const slot = PP_SLOTS.some(s => s[0] === ui.ppSlot) ? ui.ppSlot : 'S1', darf = ppTagDarf(), tp = pp.tp[datum], st = pp.st[datum], per = ppPeriode(datum), warn = ppPruefen(datum, slot);
  const spiele = pp.spiele.filter(s => s.datum === datum), zus = (pp.zusatz || []).filter(z => z.periodeId === per?.id && z.wochentag === ppWt(datum));
  const teams = [...new Set([...ppGrund(datum, slot).map(g => g.teamId), ...tp.filter(x => x.slot === slot).map(x => x.teamId)])];
  const gards = pp.garderoben.filter(g => g.aktiv !== false).map(g => [g.id, g.id + (ppGardFrei(g.id, datum) ? '' : ' (nicht verfügbar)')]);
  const pl = pp.plaetze.filter(p => p.aktiv !== false).map(p => [p.id, `${p.name} · ${PP_STUFEN[ppStufe(p.id, datum, slot)[0]][1]}`]);
  const zeile = tid => { const e = tp.find(x => x.slot === slot && x.teamId === tid), g = ppGrund(datum, slot).find(x => x.teamId === tid), pr = ppProfil(tid), w = e ? warn[e.id] || [] : [];
    const k = `${datum}|${slot}|${tid}`, dis = darf ? '' : 'disabled', teilOpt = Object.entries(PP_TEILE).filter(([t]) => { const p = ppPlatz(e?.platzId); return !p || (p.teilbar >= 4 || !/^V/.test(t)) && (p.teilbar >= 2 || t === 'ganz'); }).map(([t, [l]]) => [t, l]);
    return `<tr class="${w.length ? 'ppwarn' : ''}"><td><b>${esc(tname(tid))}</b><div class="hint">${pr.spielform}er · ${PP_BEDARF[+(g?.bedarf ?? pr.bedarf)] || ''}${pr.belastung === 'leicht' ? ' · leicht' : ''}${g ? '' : ' · nicht im Grundplan'}${spiele.some(s => s.teamId === tid) ? ' · ⚽ Heimspiel heute' : ''}</div></td>
      <td>${ppSel(`data-pptp="${k}|platzId" ${dis}`, e?.platzId, pl, 'noch kein Platz')}</td><td>${ppSel(`data-pptp="${k}|teil" ${dis}`, e?.teil || 'ganz', teilOpt, null)}</td>
      <td>${[0, 1].map(i => ppSel(`data-pptp="${k}|g${i}" ${dis}`, e?.garderoben?.[i], gards, '–')).join(' ')}</td>
      <td>${w.map(x => `<div class="ppw">⚠ ${esc(x)}</div>`).join('')}${e?.begruendung ? `<div class="hint">${esc(e.begruendung)}</div>` : ''}${e?.quelle === 'auto' ? '<span class="tag">Vorschlag</span>' : ''}</td>
      <td>${darf && e ? `<button class="btn sm" data-act="ppTpDel" data-id="${esc(e.id)}" title="Eintrag entfernen">✕</button>` : ''}</td></tr>`; };
  const frei = ppTeams().filter(t => !teams.includes(t.id)).map(t => [t.id, t.name]);
  return `<div class="card"><div class="toolbar" style="flex-wrap:wrap;gap:8px">
      <button class="btn" data-act="ppTagPlus" data-id="-1">‹</button><input type="date" value="${datum}" data-ppdatum style="font-size:15px"><button class="btn" data-act="ppTagPlus" data-id="1">›</button>
      <b>${ppDatTxt(datum)}</b> ${ppStatusTag(st)} <span class="hint">${per ? 'Periode ' + esc(per.name) : 'Keine Periode für dieses Datum, Grundplan leer'}</span><span class="sp"></span>
      ${darf ? `<button class="btn" data-act="ppVorschlag" title="Teams ohne Platz automatisch einteilen">⚙ Vorschlag erstellen</button><button class="btn pri" data-act="ppBestaetigen">✓ Tag bestätigen</button>` : ''}</div>
    ${spiele.length ? `<div class="ppspiele">${spiele.map(s => `<span class="tag">⚽ ${esc(s.anstoss.slice(0, 5))} ${esc(tname(s.teamId))}${s.gegner ? ' – ' + esc(s.gegner) : ''} · ${esc(ppPName(s.platzId))}${s.garderoben?.length ? ' · ' + esc(s.garderoben.join(', ')) : ''}</span>`).join(' ')}</div>` : ''}${zus.length ? `<div class="hint" style="margin-top:8px"><b>Ausserdem:</b> ${zus.map(z => `${esc(z.titel)}, ${ppZuTxt(z)}`).join(' | ')}</div>` : ''}</div>
    <div class="seg etabs" style="margin-bottom:12px">${PP_SLOTS.map(([s, v, b]) => `<button class="${s === slot ? 'on' : ''}" data-act="ppSlot" data-id="${s}">${v}–${b} · ${new Set([...ppGrund(datum, s).map(g => g.teamId), ...tp.filter(x => x.slot === s).map(x => x.teamId)]).size} Teams${Object.keys(ppPruefen(datum, s)).length ? ' ⚠' : ''}</button>`).join('')}</div>
    <div class="ppgrid"><div class="card">${ppPlan(datum, slot)}<p class="hint">Rot = Training, dunkel = Heimspiel, grau = gesperrt. Hälfte 1 = oben bzw. links, Viertel 1–4 = oben links, oben rechts, unten links, unten rechts.</p></div>
    <div class="card"><div class="tw" style="max-height:none"><table><thead><tr><th>Team</th><th>Platz</th><th>Teil</th><th>Garderoben</th><th>Hinweise</th><th></th></tr></thead>
      <tbody>${teams.map(zeile).join('') || '<tr><td colspan="6" class="empty">Kein Team im Grundplan für diesen Slot.</td></tr>'}</tbody></table></div>
      ${darf ? `<div style="margin-top:10px">${ppSel(`data-ppplus="${datum}|${slot}"`, '', frei, '+ weiteres Team einteilen')}</div>` : ''}</div></div>`;
}
function ppPerSel(){
  const pers = ui.pp.perioden, id = pers.some(p => p.id === ui.ppPer) ? ui.ppPer : (ppPeriode(ppIso(new Date())) || pers[pers.length - 1])?.id;
  ui.ppPer = id; return `${ppSel('data-ppper', id, pers.map(p => [p.id, `${p.name} (${ppDat(p.von).toLocaleDateString('de-CH')}–${ppDat(p.bis).toLocaleDateString('de-CH')})`]), null)}${ppLeitung() ? ` <button class="btn" data-act="ppPerNeu">+ Periode</button>` : ''}`;
}
/* Einträge ohne Team (Torhütertraining, Fussball für alle) und Garderobe oder fester Platz pro Training (supabase/sommerplan.sql) */
const ppZuTxt = z => `${z.von.slice(0, 5)} bis ${z.bis.slice(0, 5)}${z.platzId ? ' · Platz ' + esc(ppKurz(z.platzId)) : ''}${z.garderoben?.length ? ' · ' + esc(z.garderoben.join('+')) : ''}`;
const ppGardWahl = l => [0, 1].map(i => fs('g' + i, i ? 'Zweite Garderobe' : 'Garderobe', l?.[i] || '', [['', i ? 'keine' : 'automatisch'], ...ui.pp.garderoben.filter(g => g.aktiv !== false).map(g => [g.id, g.name])])).join('');
const ppPlatzWahl = v => fs('platzId', 'Platz', v || '', [['', 'offen'], ...ui.pp.plaetze.filter(p => p.aktiv !== false).map(p => [p.id, p.name])], 'w2');
function ppGpDialog(id){
  const g = ui.pp.grundplan.find(x => x.id === id), sl = PP_SLOTS.find(s => s[0] === g.slot);
  dialog(tname(g.teamId), `<p style="margin-top:0"><b>${PP_TAGE[g.wochentag]}, ${sl[1]} bis ${sl[2]}</b></p><div class="form">${ppPlatzWahl(g.platzId)}${ppGardWahl(g.garderoben)}</div><p class="hint">Der Vorschlag im Tagesplan übernimmt diese Angaben, wenn Platz und Garderobe frei sind.</p>`);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData();
    try { ppErsetzen(ui.pp.grundplan, await ppUp('pp_grundplan', [{...g, platzId: f.platzId || null, garderoben: [...new Set([f.g0, f.g1].filter(Boolean))]}], 'id')); $('#dlg').close('cancel'); render(); } catch(err){ toast('Nicht gespeichert: ' + err.message); } };
}
function ppZuDialog(z){
  const neu = !z.id;
  dialog(neu ? 'Eintrag ohne Team' : 'Eintrag ändern', `<div class="form">${ff('titel', 'Was?', z.titel, 'text', 'w2')}${fs('wochentag', 'Tag', z.wochentag, [1, 2, 3, 4, 5].map(d => [d, PP_TAGE[d]]), 'w2')}${ff('von', 'Von', z.von?.slice(0, 5) || '17:30', 'time')}${ff('bis', 'Bis', z.bis?.slice(0, 5) || '19:00', 'time')}${ppPlatzWahl(z.platzId)}${ppGardWahl(z.garderoben)}</div>`,
    `${neu ? '' : '<button class="btn" value="del" formnovalidate style="margin-right:auto">Löschen</button>'}<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData(); if (!f.titel.trim() || !f.von || !(f.bis > f.von)) { toast('Bezeichnung, von und bis angeben'); return; }
    try { ppErsetzen(ui.pp.zusatz, await ppUp('pp_zusatz', [{id: z.id || uid('zu'), periodeId: z.periodeId || ui.ppPer, wochentag: +f.wochentag, von: f.von, bis: f.bis, titel: f.titel.trim().slice(0, 80), platzId: f.platzId || null, garderoben: [...new Set([f.g0, f.g1].filter(Boolean))]}], 'id'));
      ui.pp.zusatz.sort((a, b) => a.wochentag - b.wochentag || a.von.localeCompare(b.von)); $('#dlg').close('cancel'); render(); } catch(err){ toast('Nicht gespeichert: ' + err.message); } };
  const del = $('#dlgFoot [value=del]'); if (del) del.onclick = async e => { e.preventDefault(); try { await ppDel('pp_zusatz', `id=eq.${encodeURIComponent(z.id)}`); ui.pp.zusatz = ui.pp.zusatz.filter(x => x.id !== z.id); $('#dlg').close('cancel'); render(); } catch(err){ toast('Nicht gelöscht: ' + err.message); } };
}
function ppGrundView(){
  const pp = ui.pp; if (!pp.perioden.length) return `<div class="card">Noch keine Periode. ${ppLeitung() ? '<button class="btn pri" data-act="ppPerNeu">+ Periode</button>' : ''}</div>`;
  const per = ppPerSel(), pid = ui.ppPer, darf = ppLeitung(), teams = ppTeams();
  const kap = (d, s) => pp.plaetze.filter(p => p.aktiv !== false).reduce((m, p) => { const st = pp.freigabe.find(f => f.periodeId === pid && f.platzId === p.id && f.wochentag === d && f.slot === s)?.stufe || 'voll'; return m + (st === 'gesperrt' ? 0 : 1); }, 0);
  const zelle = (d, s) => { const l = pp.grundplan.filter(g => g.periodeId === pid && g.wochentag === d && g.slot === s).sort((a, b) => (idx.t[a.teamId]?.pos ?? 99) - (idx.t[b.teamId]?.pos ?? 99));
    const n = l.reduce((m, g) => m + +(g.bedarf ?? ppProfil(g.teamId).bedarf), 0), k = kap(d, s), pc = k ? Math.min(100, n / k * 100) : 100;
    return `<td class="ppzelle">${l.map(g => `<span class="ppchip pp-${ppProfil(g.teamId).gruppe}"><span>${esc(tname(g.teamId))} <small>${PP_BEDARF[+(g.bedarf ?? ppProfil(g.teamId).bedarf)]}${g.garderoben?.length ? ' · ' + esc(g.garderoben.join('+')) : ''}${g.platzId ? ' · Platz ' + esc(ppKurz(g.platzId)) : ''}</small></span>${darf && pp.zuOk ? `<button data-act="ppGpEdit" data-id="${esc(g.id)}" title="Garderobe und Platz festlegen" aria-label="${esc(tname(g.teamId))}: Garderobe und Platz festlegen">✎</button>` : ''}${darf ? `<button data-act="ppGpDel" data-id="${esc(g.id)}" title="entfernen">×</button>` : ''}</span>`).join('')}
      ${darf ? ppSel(`data-ppgp="${d}|${s}" class="ppadd"`, '', teams.filter(t => !l.some(g => g.teamId === t.id)).map(t => [t.id, t.name]), '+ Team') : ''}
      <div class="ppbar"><i style="width:${pc}%;background:${n > k ? 'var(--accent)' : n > k * .85 ? 'var(--warn)' : 'var(--ok)'}"></i></div><div class="hint">${n} / ${k} Plätze</div></td>`; };
  const prof = t => { const p = ppProfil(t.id), k = f => `data-ppprof="${t.id}|${f}" ${darf ? '' : 'disabled'}`;
    return `<tr><td>${esc(t.name)}</td><td>${ppSel(k('spielform'), p.spielform, [['11', '11er'], ['9', '9er'], ['7', '7er'], ['5', '5er']], null)}</td><td>${ppSel(k('bedarf'), p.bedarf, [[1, 'ganz'], [0.5, '½'], [0.25, '¼']], null)}</td>
      <td>${ppSel(k('belastung'), p.belastung, [['normal', 'normal'], ['leicht', 'leicht']], null)}</td><td>${ppSel(k('gruppe'), p.gruppe, Object.entries(PP_GRUPPEN), null)}</td><td>${ppSel(k('garderoben'), p.garderoben, [[0, '0'], [1, '1'], [2, '2'], [3, '3']], null)}</td>
      <td>${ppSel(k('fixGarderobe'), p.fixGarderobe, pp.garderoben.map(g => [g.id, g.id]), '–')}</td><td>${ppSel(k('kunstrasen'), String(p.kunstrasen !== false), [['true', 'ja'], ['false', 'nein']], null)}</td></tr>`; };
  return `<div class="card"><div class="toolbar" style="flex-wrap:wrap;gap:8px"><b>Periode</b> ${per}<span class="sp"></span><span class="hint">Wer trainiert wann. Balken = Platzbedarf gegenüber freien Plätzen (aus der Freigabe).</span></div></div>
    <div class="card"><div class="tw" style="max-height:none"><table class="ppgp"><thead><tr><th></th>${[1, 2, 3, 4, 5].map(d => `<th>${PP_TAGE[d]}</th>`).join('')}</tr></thead>
      <tbody>${PP_SLOTS.map(([s, v, b]) => `<tr><th>${s}<div class="hint">${v}–${b}</div></th>${[1, 2, 3, 4, 5].map(d => zelle(d, s)).join('')}</tr>`).join('')}${pp.zuOk ? `<tr><th>Weitere<div class="hint">eigene Zeit</div></th>${[1, 2, 3, 4, 5].map(d => `<td class="ppzelle">${pp.zusatz.filter(z => z.periodeId === pid && z.wochentag === d).map(z => `<span class="ppchip"><span>${esc(z.titel)} <small>${ppZuTxt(z)}</small></span>${darf ? `<button data-act="ppZuEdit" data-id="${esc(z.id)}" title="ändern" aria-label="${esc(z.titel)} ändern">✎</button>` : ''}</span>`).join('')}${darf ? `<button class="btn sm" data-act="ppZuNeu" data-id="${d}">+ Eintrag</button>` : ''}</td>`).join('')}</tr>` : ''}</tbody></table></div></div>
    <div class="card"><h2>Team-Profile <small>Vorgaben für Grundplan und Vorschlag. Leicht = darf auf Plätze «nur leichte Spieler».</small></h2><div class="tw" style="max-height:none"><table><thead><tr><th>Team</th><th>Spielform</th><th>Bedarf</th><th>Belastung</th><th>Garderoben-Gruppe</th><th>Anz. Garderoben</th><th>Fixe Garderobe</th><th>Kunstrasen ok</th></tr></thead>
      <tbody>${teams.map(prof).join('')}</tbody></table></div></div>`;
}
function ppPlaetzeView(){
  const pp = ui.pp, darf = ppLeitung(), wart = ppTagDarf();
  if (!pp.perioden.length) return `<div class="card">Noch keine Periode. ${darf ? '<button class="btn pri" data-act="ppPerNeu">+ Periode</button>' : ''}</div>`;
  const per = ppPerSel(), pid = ui.ppPer;
  const matrix = `<table class="ppfg"><thead><tr><th rowspan="2">Platz</th>${[1, 2, 3, 4, 5].map(d => `<th colspan="3" style="text-align:center">${PP_TAGE[d]}</th>`).join('')}</tr><tr>${[1, 2, 3, 4, 5].map(() => PP_SLOTS.map(([s]) => `<th>${s}</th>`).join('')).join('')}</tr></thead>
    <tbody>${pp.plaetze.map(p => `<tr><td><b>${esc(p.name)}</b></td>${[1, 2, 3, 4, 5].map(d => PP_SLOTS.map(([s]) => { const st = pp.freigabe.find(f => f.periodeId === pid && f.platzId === p.id && f.wochentag === d && f.slot === s)?.stufe || 'voll';
      return `<td><button class="ppst st-${st}" ${darf ? `data-act="ppStufe" data-id="${esc(p.id)}|${d}|${s}"` : 'disabled'} title="${PP_STUFEN[st][0]}">${PP_STUFEN[st][1]}</button></td>`; }).join('')).join('')}</tr>`).join('')}</tbody></table>`;
  const aus = pp.ausnahmen.filter(a => a.datum >= ppIso(new Date(Date.now() - 864e5 * 7)));
  const pz = p => { const k = f => `data-pppl="${p.id}|${f}" ${darf ? '' : 'disabled'}`;
    return `<tr><td><input ${k('name')} value="${esc(p.name)}"></td><td>${ppSel(k('belag'), p.belag, [['Naturrasen', 'Naturrasen'], ['Kunstrasen', 'Kunstrasen']], null)}</td><td><input ${k('groesse')} value="${esc(p.groesse || '')}"></td>
      <td>${ppSel(k('teilbar'), p.teilbar, [[1, 'nur ganz'], [2, 'ganz, ½'], [4, 'ganz, ½, ¼']], null)}</td><td><input ${k('maxTag')} type="number" step="0.25" min="0" value="${p.maxTag}" style="width:70px"></td>
      ${['11', '9', '7', '5'].map(f => `<td>${ppSel(`data-ppeig="${p.id}|${f}" ${darf ? '' : 'disabled'}`, p.eignung?.[f] ?? '', [[1, '1 ideal'], [2, '2 geht'], [3, '3 Notfall']], '– nie')}</td>`).join('')}</tr>`; };
  return `<div class="card"><div class="toolbar" style="flex-wrap:wrap;gap:8px"><b>Periode</b> ${per}<span class="sp"></span>
      <span class="ppleg">${Object.entries(PP_STUFEN).map(([k, [l]]) => `<span class="ppst st-${k}">${l}</span>`).join(' ')}</span></div>
      <p class="hint">${darf ? 'Klick auf ein Feld wechselt die Stufe: voll → 1 Training → leicht → gesperrt.' : 'Nur Admin und Sportchef ändern die Freigabe.'} Leicht = G, F, E, D-7, FF-9, FF-11, FF-14 (Team-Profil).</p>
      <div class="tw" style="max-height:none">${matrix}</div></div>
    <div class="card"><h2>Ausnahmen <small>einzelne Tage, z. B. Nässe, Pflege, Match</small>${wart ? '<button class="btn sm pri" data-act="ppAusNeu">+ Ausnahme</button>' : ''}</h2>
      <div class="tw" style="max-height:none"><table><thead><tr><th>Datum</th><th>Platz</th><th>Slot</th><th>Stufe</th><th>Grund</th><th>von</th><th></th></tr></thead><tbody>
      ${aus.map(a => `<tr><td>${ppDatTxt(a.datum)}</td><td>${esc(ppPName(a.platzId))}</td><td>${esc(a.slot || 'ganzer Tag')}</td><td><span class="ppst st-${a.stufe}">${PP_STUFEN[a.stufe][0]}</span></td><td>${esc(a.grund || '')}</td><td class="hint">${esc(a.von || '')}</td><td>${wart ? `<button class="btn sm" data-act="ppAusDel" data-id="${esc(a.id)}">✕</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Keine Ausnahmen.</td></tr>'}</tbody></table></div></div>
    <div class="card"><h2>Plätze und Eignung <small>Eignung nach Toren und Grösse: 1 = ideal, 3 = Notfall</small>${darf ? '<button class="btn sm" data-act="ppPlatzNeu">+ Platz</button>' : ''}</h2>
      <div class="tw" style="max-height:none"><table><thead><tr><th>Name</th><th>Belag</th><th>Grösse</th><th>Teilbar</th><th>Max. Einheiten/Tag</th><th>11er</th><th>9er</th><th>7er</th><th>5er</th></tr></thead><tbody>${pp.plaetze.map(pz).join('')}</tbody></table></div></div>`;
}
function ppGardView(){
  const pp = ui.pp, darf = ppLeitung(), datum = ui.ppDatum || ppIso(new Date());
  return `<div class="card"><h2>Garderoben <small>Verfügbar am ${ppDatTxt(datum)}: ${pp.garderoben.filter(g => ppGardFrei(g.id, datum)).map(g => g.id).join(', ') || 'keine'}</small></h2>
      <div class="tw" style="max-height:none"><table><thead><tr><th>ID</th><th>Name</th><th>Ort</th><th>Grundsätzlich verfügbar</th><th>Aktiv</th></tr></thead><tbody>
      ${pp.garderoben.map(g => `<tr><td><b>${esc(g.id)}</b></td><td><input data-ppgd="${g.id}|name" value="${esc(g.name)}" ${darf ? '' : 'disabled'}></td><td><input data-ppgd="${g.id}|ort" value="${esc(g.ort)}" ${darf ? '' : 'disabled'}></td>
        <td><input type="checkbox" data-ppgd="${g.id}|standard" ${g.standard ? 'checked' : ''} ${darf ? '' : 'disabled'}></td><td><input type="checkbox" data-ppgd="${g.id}|aktiv" ${g.aktiv !== false ? 'checked' : ''} ${darf ? '' : 'disabled'}></td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h2>Perioden <small>übersteuern «grundsätzlich verfügbar», z. B. Eishockey oder Eishalle ausserhalb der Eissaison</small>${darf ? '<button class="btn sm pri" data-act="ppGperNeu">+ Periode</button>' : ''}</h2>
      <div class="tw" style="max-height:none"><table><thead><tr><th>Garderoben</th><th>von</th><th>bis</th><th>Status</th><th>Grund</th><th></th></tr></thead><tbody>
      ${pp.gper.map(p => `<tr><td>${esc(p.garderoben.join(', '))}</td><td>${ppDatTxt(p.von)}</td><td>${ppDatTxt(p.bis)}</td><td>${p.verfuegbar ? '<span class="tag ok">verfügbar</span>' : '<span class="tag">nicht verfügbar</span>'}</td><td>${esc(p.grund || '')}</td>
        <td>${darf ? `<button class="btn sm" data-act="ppGperEdit" data-id="${esc(p.id)}">✎</button> <button class="btn sm" data-act="ppGperDel" data-id="${esc(p.id)}">✕</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Keine Perioden.</td></tr>'}</tbody></table></div></div>`;
}
function ppSpieleView(){
  const pp = ui.pp, darf = ppTagDarf(), heute = ppIso(new Date()), alle = ui.ppSpAlle, l = pp.spiele.filter(s => alle || s.datum >= heute);
  return `<div class="card"><h2>Heimspiele <small>blockieren Platz und Garderoben (60 min vor bis 30 min nach dem Spiel), bevor Trainings verteilt werden</small>
      <span><label class="chk" style="display:inline-flex"><input type="checkbox" data-ppspalle ${alle ? 'checked' : ''}> auch vergangene</label> ${darf ? '<button class="btn sm pri" data-act="ppSpNeu">+ Heimspiel</button>' : ''}</span></h2>
    <div class="tw" style="max-height:none"><table><thead><tr><th>Datum</th><th>Anstoss</th><th>Team</th><th>Gegner</th><th>Platz</th><th>Garderoben</th><th>Slots</th><th></th></tr></thead><tbody>
    ${l.map(s => `<tr><td>${ppDatTxt(s.datum)}</td><td>${esc(s.anstoss.slice(0, 5))}</td><td>${esc(tname(s.teamId))}</td><td>${esc(s.gegner || '')}</td><td>${esc(ppPName(s.platzId))}</td><td>${esc((s.garderoben || []).join(', '))}</td><td class="hint">${ppSpielSlot(s).join(', ') || 'ausserhalb'}</td>
      <td>${darf ? `<button class="btn sm" data-act="ppSpEdit" data-id="${esc(s.id)}">✎</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Keine Heimspiele erfasst.</td></tr>'}</tbody></table></div></div>`;
}
/* Speichern */
async function ppTpSetzen(datum, slot, teamId, feld, wert){
  const pp = ui.pp, l = pp.tp[datum] ||= [], alt = l.find(x => x.slot === slot && x.teamId === teamId);
  const e = {...(alt || {id: uid('tp'), datum, slot, teamId, teil: 'ganz', garderoben: []}), quelle: 'manuell', begruendung: null, geaendertAm: new Date().toISOString(), geaendertVon: src.user};
  if (feld === 'platzId') e.platzId = wert || null; else if (feld === 'teil') e.teil = wert; else { const g = [...(e.garderoben || [])], i = +feld.slice(1); g[i] = wert; e.garderoben = g.filter(Boolean); }
  if (!alt && !e.platzId && !e.garderoben.length && feld !== 'teil') return;
  if (e.platzId && ppPlatz(e.platzId)) { const p = ppPlatz(e.platzId); if (p.teilbar < 2) e.teil = 'ganz'; else if (p.teilbar < 4 && /^V/.test(e.teil)) e.teil = 'H1'; }
  try { const r = await ppUp('pp_tagesplan', [e], 'datum,slot,teamId'); ppErsetzen(l, r); await ppStatusNachAenderung(datum); render(); }
  catch(err){ toast('Nicht gespeichert: ' + err.message); render(); }
}
async function ppStatusNachAenderung(datum){
  const st = ui.pp.st[datum]; if (st?.status !== 'bestaetigt') return;
  try { const r = await ppUp('pp_tag_status', [{...st, status: 'geaendert', geaendertAm: new Date().toISOString()}], 'datum'); ui.pp.st[datum] = r[0]; } catch(e){}
}
function ppPerDialog(){
  const pp = ui.pp; dialog('Neue Periode', `<div class="grid2">${ff('name', 'Name', '')}<span></span>${ff('von', 'von', '', 'date')}${ff('bis', 'bis', '', 'date')}
    ${fs('kopie', 'Freigabe und Grundplan übernehmen von', ui.ppPer || '', [['', '– leer (alle voll belastbar)'], ...pp.perioden.map(p => [p.id, p.name])])}</div>`);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData(); if (!f.name.trim() || !f.von || !f.bis || f.bis < f.von) { toast('Name, von und bis angeben'); return; }
    try { const id = uid('per'), [per] = await ppUp('pp_perioden', [{id, name: f.name.trim(), von: f.von, bis: f.bis}]);
      const fg = f.kopie ? pp.freigabe.filter(x => x.periodeId === f.kopie).map(x => ({...x, periodeId: id})) : pp.plaetze.flatMap(p => [1, 2, 3, 4, 5].flatMap(d => PP_SLOTS.map(([s]) => ({periodeId: id, platzId: p.id, wochentag: d, slot: s, stufe: 'voll'}))));
      const gp = f.kopie ? pp.grundplan.filter(x => x.periodeId === f.kopie).map(x => ({...x, id: uid('gp'), periodeId: id})) : [], zu = f.kopie ? (pp.zusatz || []).filter(x => x.periodeId === f.kopie).map(x => ({...x, id: uid('zu'), periodeId: id})) : [];
      pp.perioden.push(per); if (fg.length) pp.freigabe.push(...await ppUp('pp_freigabe', fg, 'periodeId,platzId,wochentag,slot')); if (gp.length) pp.grundplan.push(...await ppUp('pp_grundplan', gp)); if (zu.length) pp.zusatz.push(...await ppUp('pp_zusatz', zu));
      pp.perioden.sort((a, b) => a.von.localeCompare(b.von)); ui.ppPer = id; $('#dlg').close('cancel'); render(); toast('Periode angelegt');
    } catch(err){ toast('Nicht gespeichert: ' + err.message); } };
}
function ppAusDialog(){
  const pp = ui.pp; dialog('Ausnahme für einen Tag', `<div class="grid2">${ff('datum', 'Datum', ui.ppDatum || ppIso(new Date()), 'date')}${fs('platzId', 'Platz', '', pp.plaetze.map(p => [p.id, p.name]))}
    ${fs('slot', 'Slot', '', [['', 'ganzer Tag'], ...PP_SLOTS.map(([s, v, b]) => [s, `${s} ${v}–${b}`])])}${fs('stufe', 'Stufe', 'gesperrt', Object.entries(PP_STUFEN).map(([k, [l]]) => [k, l]))}
    ${fs('grund', 'Grund', 'Nässe', [['Nässe', 'Nässe'], ['Pflege', 'Pflege'], ['Match', 'Match'], ['Anlass', 'Anlass'], ['Andere', 'Andere']])}</div>`);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData();
    try { const r = await ppUp('pp_ausnahmen', [{id: uid('aus'), datum: f.datum, platzId: f.platzId, slot: f.slot || null, stufe: f.stufe, grund: f.grund, von: src.user}]); pp.ausnahmen.push(...r);
      pp.ausnahmen.sort((a, b) => a.datum.localeCompare(b.datum)); await ppStatusNachAenderung(f.datum); $('#dlg').close('cancel'); render();
      const betroffen = PP_SLOTS.filter(([s]) => !f.slot || s === f.slot).flatMap(([s]) => (pp.tp[f.datum] || []).filter(x => x.slot === s && x.platzId === f.platzId));
      toast(betroffen.length ? `${betroffen.length} Team(s) auf diesem Platz: im Tagesplan neu einteilen` : 'Ausnahme gespeichert');
    } catch(err){ toast('Nicht gespeichert: ' + err.message); } };
}
function ppGperDialog(p = {garderoben: [], verfuegbar: false}){
  const pp = ui.pp, neu = !p.id;
  dialog(neu ? 'Garderoben-Periode' : 'Periode bearbeiten', `<div class="ppgsel">${pp.garderoben.map(g => `<label class="chk"><input type="checkbox" name="g_${g.id}" ${p.garderoben.includes(g.id) ? 'checked' : ''}> ${esc(g.id)}</label>`).join('')}</div>
    <div class="grid2">${ff('von', 'von', p.von, 'date')}${ff('bis', 'bis', p.bis, 'date')}${fs('verfuegbar', 'In dieser Zeit', String(!!p.verfuegbar), [['false', 'nicht verfügbar'], ['true', 'verfügbar']])}${ff('grund', 'Grund', p.grund)}</div>`);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData(), g = pp.garderoben.filter(x => f['g_' + x.id]).map(x => x.id);
    if (!g.length || !f.von || !f.bis) { toast('Garderoben, von und bis angeben'); return; }
    try { const r = await ppUp('pp_garderoben_perioden', [{id: p.id || uid('gp'), garderoben: g, von: f.von, bis: f.bis, verfuegbar: f.verfuegbar === 'true', grund: f.grund.trim() || null}], 'id'); ppErsetzen(pp.gper, r);
      $('#dlg').close('cancel'); render(); } catch(err){ toast('Nicht gespeichert: ' + err.message); } };
}
function ppSpielDialog(s = {}){
  const pp = ui.pp, neu = !s.id, g = pp.garderoben.map(x => [x.id, x.id]);
  dialog(neu ? 'Heimspiel erfassen' : 'Heimspiel bearbeiten', `<div class="grid2">${ff('datum', 'Datum', s.datum || ui.ppDatum, 'date')}${ff('anstoss', 'Anstoss', s.anstoss?.slice(0, 5) || '19:30', 'time')}
    ${fs('teamId', 'Team', s.teamId || '', ppTeams().map(t => [t.id, t.name]))}${ff('gegner', 'Gegner', s.gegner)}
    ${fs('platzId', 'Platz', s.platzId || 'P1', pp.plaetze.map(p => [p.id, p.name]))}${ff('dauer', 'Spieldauer (min)', s.dauer ?? 90, 'number')}
    ${fs('gh', 'Garderobe Heim', s.garderoben?.[0] || '', [['', '–'], ...g])}${fs('gg', 'Garderobe Gast', s.garderoben?.[1] || '', [['', '–'], ...g])}${fs('gs', 'Garderobe Schiedsrichter', s.garderoben?.[2] || '', [['', '–'], ...g])}${ff('notiz', 'Notiz', s.notiz)}</div>`,
    `${neu ? '' : '<button class="btn" value="del" formnovalidate style="margin-right:auto">🗑 Löschen</button>'}<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData(); if (!f.datum || !f.anstoss || !f.teamId) { toast('Datum, Anstoss und Team angeben'); return; }
    try { const r = await ppUp('pp_heimspiele', [{id: s.id || uid('sp'), datum: f.datum, anstoss: f.anstoss, teamId: f.teamId, gegner: f.gegner.trim() || null, platzId: f.platzId || null,
        garderoben: [f.gh, f.gg, f.gs].filter(Boolean), dauer: +f.dauer || 90, vorher: s.vorher ?? 60, nachher: s.nachher ?? 30, notiz: f.notiz.trim() || null}], 'id');
      ppErsetzen(pp.spiele, r); pp.spiele.sort((a, b) => (a.datum + a.anstoss).localeCompare(b.datum + b.anstoss)); await ppStatusNachAenderung(f.datum); $('#dlg').close('cancel'); render(); toast('Heimspiel gespeichert');
    } catch(err){ toast('Nicht gespeichert: ' + err.message); } };
  const del = $('#dlgFoot [value=del]'); if (del) del.onclick = async e => { e.preventDefault(); if (!confirm('Heimspiel löschen?')) return;
    try { await ppDel('pp_heimspiele', `id=eq.${encodeURIComponent(s.id)}`); pp.spiele = pp.spiele.filter(x => x.id !== s.id); $('#dlg').close('cancel'); render(); } catch(err){ toast('Nicht gelöscht: ' + err.message); } };
}
function ppPlatzDialog(){
  dialog('Neuer Platz', `<div class="grid2">${ff('name', 'Name', '')}${fs('belag', 'Belag', 'Naturrasen', ['Naturrasen', 'Kunstrasen'])}${ff('groesse', 'Grösse', '')}${fs('teilbar', 'Teilbar', '4', [['1', 'nur ganz'], ['2', 'ganz, ½'], ['4', 'ganz, ½, ¼']])}</div>`);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData(); if (!f.name.trim()) { toast('Name fehlt'); return; }
    try { const id = uid('P'), r = await ppUp('pp_plaetze', [{id, name: f.name.trim(), belag: f.belag, groesse: f.groesse.trim() || null, teilbar: +f.teilbar, maxTag: 3, eignung: {'11': 2, '9': 2, '7': 2, '5': 2}, pos: ui.pp.plaetze.length + 1}]);
      ui.pp.plaetze.push(...r); const fg = ui.pp.perioden.flatMap(per => [1, 2, 3, 4, 5].flatMap(d => PP_SLOTS.map(([s]) => ({periodeId: per.id, platzId: id, wochentag: d, slot: s, stufe: 'voll'}))));
      if (fg.length) ui.pp.freigabe.push(...await ppUp('pp_freigabe', fg, 'periodeId,platzId,wochentag,slot')); $('#dlg').close('cancel'); render(); } catch(err){ toast('Nicht gespeichert: ' + err.message); } };
}
const PP_ACTS = {
  ppTab: id => { ui.ppTab = id; render(); },
  ppSlot: id => { ui.ppSlot = id; render(); },
  ppNeuLaden: () => { ui.pp = null; render(); },
  ppTagPlus: id => { const d = ppDat(ui.ppDatum); do d.setDate(d.getDate() + +id); while ([0, 6].includes(d.getDay()) && !ui.pp.spiele.some(s => s.datum === ppIso(d))); ui.ppDatum = ppIso(d); render(); },
  ppTpDel: async id => { const d = ui.ppDatum, l = ui.pp.tp[d] || []; try { await ppDel('pp_tagesplan', `id=eq.${encodeURIComponent(id)}`); ui.pp.tp[d] = l.filter(x => x.id !== id); await ppStatusNachAenderung(d); render(); } catch(e){ toast('Nicht gelöscht: ' + e.message); } },
  ppVorschlag: async () => { const d = ui.ppDatum, neu = ppVorschlag(d); if (!neu.length) { toast('Alle Teams sind schon eingeteilt'); return; }
    try { ppErsetzen(ui.pp.tp[d], await ppUp('pp_tagesplan', neu.map(n => ({...n, geaendertAm: new Date().toISOString(), geaendertVon: src.user})), 'datum,slot,teamId'));
      const st = ui.pp.st[d]; if (!st || st.status === 'entwurf') ui.pp.st[d] = (await ppUp('pp_tag_status', [{datum: d, status: 'vorschlag', geaendertAm: new Date().toISOString()}], 'datum'))[0];
      render(); const ohne = neu.filter(n => !n.platzId).length; toast(`${neu.length - ohne} Teams eingeteilt${ohne ? `, ${ohne} ohne Platz` : ''}`); } catch(e){ toast('Vorschlag nicht gespeichert: ' + e.message); } },
  ppBestaetigen: async () => { const d = ui.ppDatum, w = PP_SLOTS.reduce((m, [s]) => m + Object.keys(ppPruefen(d, s)).length, 0), ohne = PP_SLOTS.reduce((m, [s]) => m + ppGrund(d, s).filter(g => !(ui.pp.tp[d] || []).some(x => x.slot === s && x.teamId === g.teamId && x.platzId)).length, 0);
    if ((w || ohne) && !confirm(`${w ? w + ' Einträge mit Hinweis' : ''}${w && ohne ? ' und ' : ''}${ohne ? ohne + ' Teams ohne Platz' : ''}. Trotzdem bestätigen?`)) return;
    try { ui.pp.st[d] = (await ppUp('pp_tag_status', [{datum: d, status: 'bestaetigt', bestaetigtVon: src.user, bestaetigtAm: new Date().toISOString(), geaendertAm: new Date().toISOString()}], 'datum'))[0]; render(); toast('Tag bestätigt'); }
    catch(e){ toast('Nicht bestätigt: ' + e.message); } },
  ppGpEdit: ppGpDialog, ppZuNeu: d => ppZuDialog({wochentag: +d}), ppZuEdit: id => ppZuDialog(ui.pp.zusatz.find(z => z.id === id)),
  ppGpDel: async id => { try { await ppDel('pp_grundplan', `id=eq.${encodeURIComponent(id)}`); ui.pp.grundplan = ui.pp.grundplan.filter(x => x.id !== id); render(); } catch(e){ toast('Nicht gelöscht: ' + e.message); } },
  ppStufe: async id => { const [platzId, d, slot] = id.split('|'), pid = ui.ppPer, f = ui.pp.freigabe.find(x => x.periodeId === pid && x.platzId === platzId && x.wochentag === +d && x.slot === slot);
    const neu = {periodeId: pid, platzId, wochentag: +d, slot, stufe: PP_STUFE_NEXT[f?.stufe || 'voll']};
    try { ppErsetzen(ui.pp.freigabe, await ppUp('pp_freigabe', [neu], 'periodeId,platzId,wochentag,slot'), r => [r.periodeId, r.platzId, r.wochentag, r.slot].join('|')); render(); } catch(e){ toast('Nicht gespeichert: ' + e.message); } },
  ppPerNeu: () => ppPerDialog(),
  ppAusNeu: () => ppAusDialog(),
  ppAusDel: async id => { try { const r = await ppDel('pp_ausnahmen', `id=eq.${encodeURIComponent(id)}`); ui.pp.ausnahmen = ui.pp.ausnahmen.filter(x => x.id !== id); await ppStatusNachAenderung(r[0].datum); render(); } catch(e){ toast('Nicht gelöscht: ' + e.message); } },
  ppPlatzNeu: () => ppPlatzDialog(),
  ppGperNeu: () => ppGperDialog(),
  ppGperEdit: id => { const p = ui.pp.gper.find(x => x.id === id); if (p) ppGperDialog(p); },
  ppGperDel: async id => { if (!confirm('Periode löschen?')) return; try { await ppDel('pp_garderoben_perioden', `id=eq.${encodeURIComponent(id)}`); ui.pp.gper = ui.pp.gper.filter(x => x.id !== id); render(); } catch(e){ toast('Nicht gelöscht: ' + e.message); } },
  ppSpNeu: () => ppSpielDialog(),
  ppSpEdit: id => { const s = ui.pp.spiele.find(x => x.id === id); if (s) ppSpielDialog(s); },
};
document.addEventListener('change', async e => { const t = e.target, pp = ui.pp; if (!pp || ui.view !== 'platzplan') return;
  const d = t.dataset || {};
  if ('ppdatum' in d) { if (t.value) { ui.ppDatum = t.value; render(); } }
  else if ('ppper' in d) { ui.ppPer = t.value; render(); }
  else if ('ppspalle' in d) { ui.ppSpAlle = t.checked; render(); }
  else if (d.pptp) { const [datum, slot, teamId, feld] = d.pptp.split('|'); ppTpSetzen(datum, slot, teamId, feld, t.value); }
  else if (d.ppplus) { const [datum, slot] = d.ppplus.split('|'); if (!t.value) return; const tid = t.value;
    try { ppErsetzen(pp.tp[datum] ||= [], await ppUp('pp_tagesplan', [{id: uid('tp'), datum, slot, teamId: tid, teil: ppProfil(tid).bedarf == 1 ? 'ganz' : ppProfil(tid).bedarf == .5 ? 'H1' : 'V1', garderoben: [], quelle: 'manuell', geaendertAm: new Date().toISOString(), geaendertVon: src.user}], 'datum,slot,teamId')); render(); }
    catch(err){ toast('Nicht gespeichert: ' + err.message); render(); } }
  else if (d.ppgp) { const [w, slot] = d.ppgp.split('|'); if (!t.value) return;
    try { pp.grundplan.push(...await ppUp('pp_grundplan', [{id: uid('gp'), periodeId: ui.ppPer, wochentag: +w, slot, teamId: t.value}])); render(); } catch(err){ toast('Nicht gespeichert: ' + err.message); render(); } }
  else if (d.ppprof) { const [tid, f] = d.ppprof.split('|'), p = {...ppProfil(tid)}, v = t.value;
    p[f] = f === 'bedarf' ? +v : f === 'garderoben' ? +v : f === 'kunstrasen' ? v === 'true' : f === 'fixGarderobe' ? v || null : v;
    try { ppErsetzen(pp.profil, await ppUp('pp_team_profil', [p], 'teamId'), r => r.teamId); render(); } catch(err){ toast('Nicht gespeichert: ' + err.message); render(); } }
  else if (d.pppl || d.ppeig) { const [id, f] = (d.pppl || d.ppeig).split('|'), p = {...ppPlatz(id)};
    if (d.ppeig) { const eg = {...(p.eignung || {})}; if (t.value) eg[f] = +t.value; else delete eg[f]; p.eignung = eg; }
    else p[f] = f === 'teilbar' || f === 'maxTag' ? +t.value : t.value.trim();
    try { ppErsetzen(pp.plaetze, await ppUp('pp_plaetze', [p], 'id')); render(); } catch(err){ toast('Nicht gespeichert: ' + err.message); render(); } }
  else if (d.ppgd) { const [id, f] = d.ppgd.split('|'), g = {...pp.garderoben.find(x => x.id === id)}; g[f] = t.type === 'checkbox' ? t.checked : t.value.trim();
    try { ppErsetzen(pp.garderoben, await ppUp('pp_garderoben', [g], 'id')); render(); } catch(err){ toast('Nicht gespeichert: ' + err.message); render(); } }
});

/* Hallenplanung Winter (supabase/hallenplanung.sql): Hallen mit Kontaktperson und fixe Wochen-Slots pro Winter. Kein Tagesplan, weil die Stadt die Slots fix vergibt.
   Kontaktdaten stehen nur in der Datenbank (dieses Repo ist öffentlich). Bearbeiten: Leitung (Admin, Sportchef). */
const hpZeit = t => String(t || '').slice(0, 5);
const hpDat = s => s ? ppDat(s).toLocaleDateString('de-CH') : '';
const hpHalle = id => ui.pp.hallen.find(h => h.id === id);
const hpWinter = () => { const l = ui.pp.winter, heute = ppIso(new Date()); return l.find(w => w.id === ui.hpW) || l.find(w => w.von <= heute && w.bis >= heute) || l[l.length - 1] || null; };
const hpFrei = s => !s.teamId && !s.bezeichnung;
const hpLabel = s => s.bezeichnung || (s.teamId ? tname(s.teamId) : 'frei');
/* Kunstrasen (art = platz): Viertel stehen als «1» oder zusammen als «1+2». Leerer Raum = alles. */
const hpFeld = h => h?.art === 'platz';
const hpTeile = (s, h) => s.raum ? (hpFeld(h) ? s.raum.split('+') : [s.raum]) : (h?.raeume?.length ? h.raeume : ['']);
const hpRaumTxt = (raum, h) => { if (!hpFeld(h)) return raum || ''; const t = raum ? raum.split('+') : []; return !t.length || t.length === h.raeume.length ? 'ganz' : 'Viertel ' + t.join(' und '); };
const hpRaumWahl = h => { const r = h.raeume?.length ? h.raeume : ['']; if (!hpFeld(h) || r.length < 2) return r; return [...r, ...(r.length === 4 ? [r.slice(0, 2).join('+'), r.slice(2).join('+')] : []), r.join('+')]; };
const hpGruppe = s => /st[üu]e?t?zp|spez/i.test(s.bezeichnung || '') ? 'spez' : idx.t[s.teamId] ? ui.pp.profil.find(p => p.teamId === s.teamId)?.gruppe || ({Kinderfussball: 'kinder', 'Juniorinnen und Frauen': 'frauen'})[idx.t[s.teamId].kategorie] || 'herren' : /^FF|^F[12]\b|frauen|damen/i.test(s.bezeichnung || '') ? 'frauen' : /^[EFG]([ab-z]|\d)?$/i.test(s.bezeichnung || '') ? 'kinder' : 'herren';
const hpSort = (a, b) => a.von.localeCompare(b.von) || hpLabel(a).localeCompare(hpLabel(b));
/* Eine Zeile pro Raum. Slots mit einem Raum, den die Halle nicht mehr führt, bleiben sichtbar. */
const hpZeilen = slots => ui.pp.hallen.filter(h => !hpFeld(h)).map(h => { const eig = slots.filter(s => s.halleId === h.id), r = [...(h.raeume?.length ? h.raeume : [''])];
  eig.forEach(s => { if (!r.includes(s.raum || '')) r.push(s.raum || ''); }); return {h, r, eig}; }).filter(x => x.eig.length || x.h.aktiv !== false);
/* Hinweise: Raum doppelt belegt, Team gleichzeitig an zwei Orten (ohne Kinderfussball: dort trainieren mehrere Gruppen unter dem gleichen Team) */
/* Kunstrasen: eine Zeile pro Trainingszeit, im Tag vier Spalten für die Viertel */
const hpFeldZeiten = eig => [...new Set(eig.map(s => `${hpZeit(s.von)}–${hpZeit(s.bis)}`))].sort();
const hpFeldSpalte = (s, h) => { const i = hpTeile(s, h).map(x => h.raeume.indexOf(x)).filter(x => x >= 0); return i.length ? `${Math.min(...i) + 1} / ${Math.max(...i) + 2}` : '1 / -1'; };
function hpPruefen(slots){
  const w = {}, add = (s, t) => { const l = w[s.id] ||= []; if (!l.includes(t)) l.push(t); };
  for (const a of slots) for (const b of slots) {
    if (a === b || a.wochentag !== b.wochentag || a.von >= b.bis || b.von >= a.bis) continue;
    const ha = hpHalle(a.halleId); if (a.halleId === b.halleId && hpTeile(a, ha).some(x => hpTeile(b, ha).includes(x))) add(a, `${hpFeld(ha) ? 'Platz' : 'Raum'} doppelt belegt (${hpLabel(b)})`);
    if (!hpFrei(a) && (a.teamId || '') === (b.teamId || '') && (a.bezeichnung || '') === (b.bezeichnung || '') && hpGruppe(a) !== 'kinder') add(a, `${hpLabel(a)} ist gleichzeitig in ${hpHalle(b.halleId)?.name || '–'}`);
  }
  return w;
}
const hpTel = t => t ? `<a class="hptel" href="tel:${esc(String(t).replace(/[^\d+]/g, ''))}">☎ ${esc(t)}</a>` : '';
const hpFehlt = () => '<div class="notice warn">Die Hallenplanung ist noch nicht eingerichtet: Der Admin muss einmal das SQL «hallenplanung.sql» im Supabase SQL Editor ausführen.</div>';
function hpWinterView(){
  const pp = ui.pp, darf = ppLeitung(); if (pp.hpErr) return pp.hpErr === 'fehlt' ? hpFehlt() : `<div class="notice warn">Fehler beim Laden: ${esc(pp.hpErr)}</div>`;
  const w = hpWinter();
  if (!w) return `<div class="card empty">Noch kein Winter erfasst. ${darf ? '<button class="btn pri" data-act="hpWNeu">+ Winter</button>' : ''}</div>`;
  const alle = pp.slots.filter(s => s.winterId === w.id), warn = hpPruefen(alle), hs = alle.filter(s => !hpFeld(hpHalle(s.halleId))), frei = hs.filter(hpFrei).length, prov = hs.filter(s => !hpFrei(s) && s.provisorisch).length;
  const namen = [...new Set(alle.filter(s => !hpFrei(s)).map(hpLabel))].sort((a, b) => a.localeCompare(b, 'de', {numeric: true})), filter = namen.includes(ui.hpTeam) || ui.hpTeam === '__frei' ? ui.hpTeam : '';
  const slots = alle.filter(s => !filter || (filter === '__frei' ? hpFrei(s) : hpLabel(s) === filter)), tage = alle.some(s => s.wochentag > 5) ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
  const chip = s => { const f = hpFrei(s), ws = warn[s.id] || [], inh = `<small>${hpZeit(s.von)}–${hpZeit(s.bis)}</small><b>${s.provisorisch && !f ? '<i>prov.</i> ' : ''}${esc(hpLabel(s))}</b>`;
    const tip = [s.teamId ? tname(s.teamId) : '', s.ab ? 'ab ' + hpDat(s.ab) : '', s.notiz || '', ...ws].filter(Boolean).join(' · ');
    const kl = `hpslot ${f ? 'frei' : `pp-${hpGruppe(s)}${s.provisorisch ? ' prov' : ''}`}`;
    return `${darf ? `<button class="${kl}" data-act="hpSEdit" data-id="${esc(s.id)}" title="${esc(tip || 'Slot bearbeiten')}">${inh}</button>` : `<div class="${kl}" title="${esc(tip)}">${inh}</div>`}${s.ab ? `<div class="hint">ab ${hpDat(s.ab)}</div>` : ''}${ws.map(x => `<div class="ppw">⚠ ${esc(x)}</div>`).join('')}`; };
  const plaetze = pp.hallen.filter(hpFeld).map(h => { const eig = slots.filter(s => s.halleId === h.id); if (!eig.length && (filter || h.aktiv === false)) return '';
    const mini = s => { const f = hpFrei(s), ws = warn[s.id] || [], tip = [s.teamId ? tname(s.teamId) : '', hpRaumTxt(s.raum, h), s.ab ? 'ab ' + hpDat(s.ab) : '', s.notiz || '', ...ws].filter(Boolean).join(' · ');
      const kl = `hpslot mini ${f ? 'frei' : `pp-${hpGruppe(s)}${s.provisorisch ? ' prov' : ''}`}`, inh = `<b>${ws.length ? '⚠ ' : ''}${esc(hpLabel(s))}</b>${s.ab ? `<small>ab ${hpDat(s.ab)}</small>` : ''}`, st = `style="grid-column:${hpFeldSpalte(s, h)}" title="${esc(tip)}"`;
      return darf ? `<button class="${kl}" ${st} data-act="hpSEdit" data-id="${esc(s.id)}">${inh}</button>` : `<div class="${kl}" ${st}>${inh}</div>`; };
    const ws = [...new Set(eig.flatMap(s => (warn[s.id] || []).map(x => `${PP_TAGE[s.wochentag]} ${hpZeit(s.von)} ${hpLabel(s)}: ${x}`)))];
    return `<div class="card hpbreitkarte"><h2>${esc(h.name)} <small>${esc([h.kontakt, h.telefon].filter(Boolean).join(', '))}${h.kontakt || h.telefon ? ' · ' : ''}${alle.filter(s => s.halleId === h.id).length} Slots pro Woche</small></h2>
      <div class="tw" style="max-height:none"><table class="hpplan hpfeld"><colgroup><col style="width:96px"></colgroup><thead><tr><th>Zeit</th>${tage.map(d => `<th>${HP_TAG[d]}<div class="hpviertel" style="grid-template-columns:repeat(${h.raeume.length},1fr)">${h.raeume.map(x => `<span>${esc(x)}</span>`).join('')}</div></th>`).join('')}</tr></thead><tbody>
      ${hpFeldZeiten(eig).map(z => `<tr><td class="hpraum">${z}</td>${tage.map(d => { const l = eig.filter(s => s.wochentag === d && `${hpZeit(s.von)}–${hpZeit(s.bis)}` === z);
        return `<td><div class="hpfeldzelle" style="grid-template-columns:repeat(${h.raeume.length},minmax(0,1fr))">${l.sort((a, b) => hpFeldSpalte(a, h).localeCompare(hpFeldSpalte(b, h))).map(mini).join('')}</div>${darf && !filter ? `<button class="hpplus" data-act="hpSNeu" data-id="${esc(h.id)}|${d}|${esc(h.raeume[0] || '')}|${z}" title="Slot ${PP_TAGE[d]} ${z}" aria-label="Slot hinzufügen: ${esc(h.name)} ${PP_TAGE[d]} ${z}">+</button>` : ''}</td>`; }).join('')}</tr>`).join('') || `<tr><td colspan="${tage.length + 1}" class="empty">Noch kein Slot.</td></tr>`}</tbody></table></div>
      ${ws.map(x => `<div class="ppw">⚠ ${esc(x)}</div>`).join('')}</div>`; }).join('');
  const zeilen = hpZeilen(slots).filter(x => !filter || x.eig.length).map(({h, r, eig}) => r.map((raum, i) => `<tr class="${i ? 'hpfort' : ''}">${i ? '' : `<td class="hphalle" rowspan="${r.length}"><b>${esc(h.name)}</b><div class="hint">${esc(h.kontakt || 'Kontaktperson fehlt')}</div>${hpTel(h.telefon)}</td>`}<td class="hpraum">${esc(raum)}</td>${tage.map(d => {
    const l = eig.filter(s => (s.raum || '') === raum && s.wochentag === d).sort(hpSort); return `<td>${l.map(chip).join('')}${darf && !filter ? `<button class="hpplus" data-act="hpSNeu" data-id="${esc(h.id)}|${d}|${esc(raum)}" title="Slot ${PP_TAGE[d]} ${esc(h.name)} ${esc(raum)}" aria-label="Slot hinzufügen: ${PP_TAGE[d]} ${esc(h.name)} ${esc(raum)}">+</button>` : ''}</td>`; }).join('')}</tr>`).join('')).join('');
  /* Handy: pro Halle eine Liste statt der breiten Wochentabelle */
  const liste = pp.hallen.map(h => ({h, eig: slots.filter(s => s.halleId === h.id)})).filter(x => x.eig.length).map(({h, eig}) => `<div class="hpblock"><div class="hpkopf"><div><b>${esc(h.name)}</b><div class="hint">${esc(h.kontakt || 'Kontaktperson fehlt')}</div></div>${hpTel(h.telefon)}</div>
    ${eig.sort((a, b) => a.wochentag - b.wochentag || hpSort(a, b)).map(s => `<div class="hpzeile"><span>${PP_TAGE[s.wochentag]} <span class="muted">${esc(s.raum || '')}</span></span><div>${chip(s)}</div></div>`).join('')}</div>`).join('');
  return `<div class="card"><div class="toolbar" style="flex-wrap:wrap;gap:8px"><b>Winter</b>${ppSel('data-hpw', w.id, pp.winter.map(x => [x.id, `${x.name} (${hpDat(x.von)} bis ${hpDat(x.bis)})`]), null)}
      ${darf ? '<button class="btn" data-act="hpWEdit" title="Zeitraum und Pausen bearbeiten">✎</button><button class="btn" data-act="hpWNeu">+ Winter</button>' : ''}
      <span class="sp"></span>
      ${ppSel('data-hpteam', filter, [['', 'Alle Teams'], ['__frei', 'Nur freie Slots'], ...namen.map(n => [n, n])], null)}
      <button class="btn" data-act="hpPdf">⇩ PDF</button>${darf ? '<button class="btn pri" data-act="hpSNeu">+ Slot</button>' : ''}</div>
      <div class="hpinfo">${darf ? `<label class="chk" title="Eingeschaltet sehen Trainer ihre Hallenzeiten und die Kontaktperson auf dem Start. Die Webseite zeigt Team, Tag, Zeit und Ort, ohne Kontaktperson."><input type="checkbox" data-hpfrei ${w.freigegeben ? 'checked' : ''}> Für Trainer und auf der Webseite sichtbar</label>` : ''}${(w.pausen || []).map(p => `<span class="tag">${esc(p.grund || 'Pause')} ${hpDat(p.von)} bis ${hpDat(p.bis)}</span>`).join(' ')}</div></div>
    ${plaetze}<div class="card"><h2>Hallen <small>${hs.length} Slots pro Woche · ${hs.length - frei - prov} vergeben${prov ? ` · ${prov} provisorisch` : ''} · ${frei} frei</small></h2>
      ${pp.hallen.length ? `<div class="hpliste">${liste || '<p class="muted">Kein Slot für diese Auswahl.</p>'}</div><div class="tw hpbreit" style="max-height:none"><table class="hpplan"><colgroup><col style="width:164px"><col style="width:56px"></colgroup><thead><tr><th colspan="2">Halle</th>${tage.map(d => `<th>${HP_TAG[d]}</th>`).join('')}</tr></thead><tbody>${zeilen || `<tr><td colspan="${tage.length + 2}" class="empty">Kein Slot für diese Auswahl.</td></tr>`}</tbody></table></div>
      <div class="ppleg"><span class="ppchip pp-frauen">Frauen/Juniorinnen&nbsp;</span><span class="ppchip pp-herren">Herren/Junioren&nbsp;</span><span class="ppchip pp-kinder">Kinder&nbsp;</span><span class="hint">Gestrichelt = frei oder provisorisch${darf ? '. Klick auf einen Slot bearbeitet ihn' : ''}.</span></div>` : `<p class="muted">Zuerst unter «Hallen» die Hallen mit Kontaktperson erfassen.</p>`}</div>`;
}
const HP_TAG = ['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
function hpHallenView(){
  const pp = ui.pp, darf = ppLeitung(); if (pp.hpErr) return pp.hpErr === 'fehlt' ? hpFehlt() : `<div class="notice warn">Fehler beim Laden: ${esc(pp.hpErr)}</div>`;
  const w = hpWinter(), n = id => w ? pp.slots.filter(s => s.winterId === w.id && s.halleId === id).length : 0;
  return `<div class="card"><h2>Hallen, Kunstrasen und Kontaktpersonen <small>nur mit Anmeldung sichtbar</small>${darf ? '<button class="btn sm pri" data-act="hpHNeu">+ Halle</button>' : ''}</h2>
    <div class="tw" style="max-height:none"><table><thead><tr><th>Halle</th><th>Räume</th><th>Kontaktperson</th><th>Telefon</th><th>Hinweis für Trainer</th><th class="num">Slots${w ? ' ' + esc(w.name) : ''}</th><th></th></tr></thead><tbody>
    ${pp.hallen.map(h => `<tr${h.aktiv === false ? ' style="opacity:.55"' : ''}><td><b>${esc(h.name)}</b>${h.aktiv === false ? ' <span class="tag">nicht aktiv</span>' : ''}${h.adresse ? `<div class="hint"><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.adresse)}" target="_blank" rel="noopener">${esc(h.adresse)}</a></div>` : ''}</td>
      <td>${esc((h.raeume || []).join(', ') || '–')}</td><td>${h.kontakt ? esc(h.kontakt) : '<span class="tag warn">fehlt</span>'}${h.email ? `<div class="hint"><a href="mailto:${esc(h.email)}">${esc(h.email)}</a></div>` : ''}</td><td>${hpTel(h.telefon) || '–'}</td><td>${esc(h.hinweis || '')}</td><td class="num">${n(h.id)}</td>
      <td>${darf ? `<button class="btn sm" data-act="hpHEdit" data-id="${esc(h.id)}" title="${esc(h.name)} bearbeiten">✎</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Noch keine Halle erfasst.</td></tr>'}</tbody></table></div></div>`;
}
const hpDelBtn = neu => `${neu ? '' : '<button class="btn" value="del" formnovalidate style="margin-right:auto">🗑 Löschen</button>'}<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`;
/* Speichern und Löschen im Dialog: bleibt offen, wenn etwas schiefgeht */
function hpDialogTun(speichern, loeschen){
  const tun = f => async e => { e.preventDefault(); const b = e.currentTarget; b.disabled = true; try { if (await f() !== false) { $('#dlg').close('cancel'); render(); } } catch(err){ toast('Nicht gespeichert: ' + err.message); } finally { b.disabled = false; } };
  $('#dlgFoot .pri').onclick = tun(speichern); const del = $('#dlgFoot [value=del]'); if (del && loeschen) del.onclick = tun(loeschen);
}
function hpHalleDialog(h = {}){
  const pp = ui.pp, neu = !h.id;
  dialog(neu ? 'Neue Halle' : 'Halle bearbeiten', `<div class="grid2">${ff('name', 'Halle', h.name)}${ff('raeume', 'Räume oder Viertel (mit Komma trennen)', (h.raeume || []).join(', '))}${ff('kontakt', 'Kontaktperson', h.kontakt)}${ff('telefon', 'Telefon', h.telefon, 'tel')}
    ${ff('email', 'E-Mail (freiwillig)', h.email, 'email')}${ff('adresse', 'Adresse (freiwillig)', h.adresse)}${ff('hinweis', 'Hinweis für Trainer (freiwillig), z. B. Schlüssel oder Schuhe', h.hinweis, 'text', 'full')}
    ${fs('art', 'Art', h.art || 'halle', [['halle', 'Halle (Räume)'], ['platz', 'Platz (Teile kombinierbar)']])}<span></span>
    <label class="chk full"><input type="checkbox" name="aktiv" ${h.aktiv === false ? '' : 'checked'}> aktiv</label></div>`, hpDelBtn(neu));
  hpDialogTun(async () => { const f = formData(), t = k => f[k].trim() || null; if (!t('name')) { toast('Name der Halle fehlt'); return false; }
    ppErsetzen(pp.hallen, await ppUp('hp_hallen', [{id: h.id || uid('ha'), name: t('name'), art: f.art, raeume: [...new Set(f.raeume.split(',').map(x => x.trim()).filter(Boolean))], kontakt: t('kontakt'), telefon: t('telefon'), email: t('email'), adresse: t('adresse'), hinweis: t('hinweis'),
      pos: h.pos ?? Math.max(0, ...pp.hallen.map(x => x.pos || 0)) + 1, aktiv: f.aktiv}], 'id')); toast('Halle gespeichert');
  }, async () => { if (pp.slots.some(s => s.halleId === h.id)) { toast('Die Halle hat noch Slots. Zuerst diese löschen oder die Halle auf nicht aktiv setzen.'); return false; }
    if (!confirm(`${h.name} löschen?`)) return false; await ppDel('hp_hallen', `id=eq.${encodeURIComponent(h.id)}`); pp.hallen = pp.hallen.filter(x => x.id !== h.id); });
}
function hpWinterDialog(w = {}){
  const pp = ui.pp, neu = !w.id, alt = pp.winter[pp.winter.length - 1], p = [...(w.pausen || []), {}, {}].slice(0, Math.max(3, (w.pausen || []).length + 1));
  const jahr = new Date().getFullYear() + (new Date().getMonth() < 4 ? -1 : 0), j = neu ? (alt ? +alt.von.slice(0, 4) + 1 : jahr) : 0;
  dialog(neu ? 'Neuer Winter' : 'Winter bearbeiten', `<div class="grid2">${ff('name', 'Name', w.name ?? `${j}/${String(j + 1).slice(2)}`)}${neu ? fs('kopie', 'Slots übernehmen von', alt?.id || '', [['', '– leer'], ...pp.winter.map(x => [x.id, x.name])]) : '<span></span>'}
    ${ff('von', 'von', w.von ?? `${j}-11-01`, 'date')}${ff('bis', 'bis', w.bis ?? `${j + 1}-03-31`, 'date')}</div>
    ${neu ? '<label class="chk" style="margin:8px 0"><input type="checkbox" name="mitTeams" checked> Teams auch übernehmen (sonst sind alle Slots frei)</label>' : ''}
    <p class="hint" style="margin:12px 0 4px">Pausen ohne Training (leer lassen, wenn nicht nötig)</p>${p.map((x, i) => `<div class="hppause">${ff('pv' + i, 'von', x.von, 'date')}${ff('pb' + i, 'bis', x.bis, 'date')}${ff('pg' + i, 'Grund', x.grund)}</div>`).join('')}
    <label style="display:grid;gap:4px;margin-top:10px">Hinweise unten auf dem Aushang (eine Zeile pro Hinweis)<textarea name="hinweise" rows="5" style="width:100%;font-size:16px">${esc(w.hinweise ?? alt?.hinweise ?? '')}</textarea></label>`, hpDelBtn(neu));
  hpDialogTun(async () => { const f = formData(); if (!f.name.trim() || !f.von || !f.bis || f.bis < f.von) { toast('Name, von und bis angeben'); return false; }
    const roh = p.map((_, i) => ({von: f['pv' + i], bis: f['pb' + i], grund: f['pg' + i].trim() || 'Pause'})).filter(x => x.von || x.bis);
    if (roh.some(x => !x.von || !x.bis || x.bis < x.von)) { toast('Bei jeder Pause von und bis angeben'); return false; }
    const id = w.id || uid('wi'), r = await ppUp('hp_winter', [{id, name: f.name.trim(), von: f.von, bis: f.bis, hinweise: f.hinweise.trim() || null, pausen: roh.sort((a, b) => a.von.localeCompare(b.von)), freigegeben: w.freigegeben || false}], 'id');
    ppErsetzen(pp.winter, r); pp.winter.sort((a, b) => a.von.localeCompare(b.von)); ui.hpW = id;
    const kop = neu && f.kopie ? pp.slots.filter(s => s.winterId === f.kopie).map(s => ({...s, id: uid('hs'), winterId: id, ab: null, ...(f.mitTeams ? {} : {teamId: null, bezeichnung: null, provisorisch: false, notiz: null})})) : [];
    if (kop.length) pp.slots.push(...await ppUp('hp_slots', kop, 'id')); toast(neu ? `Winter angelegt${kop.length ? `, ${kop.length} Slots übernommen` : ''}` : 'Winter gespeichert');
  }, async () => { const n = pp.slots.filter(s => s.winterId === w.id).length; if (!confirm(`Winter ${w.name} mit ${n} Slots löschen?`)) return false;
    await ppDel('hp_winter', `id=eq.${encodeURIComponent(w.id)}`); pp.winter = pp.winter.filter(x => x.id !== w.id); pp.slots = pp.slots.filter(s => s.winterId !== w.id); ui.hpW = ''; });
}
function hpSlotDialog(s = {}){
  const pp = ui.pp, neu = !s.id, w = hpWinter(); if (!pp.hallen.length) { toast('Zuerst eine Halle erfassen'); return; }
  const orte = pp.hallen.filter(h => h.aktiv !== false || h.id === s.halleId).flatMap(h => { const r = [...hpRaumWahl(h)]; if (h.id === s.halleId && !r.includes(s.raum || '')) r.push(s.raum || ''); return r.map(x => [`${h.id}|${x}`, `${h.name}${x ? ' ' + hpRaumTxt(x, h) : ''}`]); });
  dialog(neu ? 'Neuer Slot' : 'Slot bearbeiten', `<div class="grid2">${fs('ort', 'Halle', s.halleId ? `${s.halleId}|${s.raum || ''}` : '', orte)}${fs('wochentag', 'Wochentag', s.wochentag || 1, [1, 2, 3, 4, 5, 6, 7].map(d => [d, HP_TAG[d]]))}
    ${ff('von', 'von', hpZeit(s.von) || '17:30', 'time')}${ff('bis', 'bis', hpZeit(s.bis) || '19:00', 'time')}
    ${fs('teamId', 'Team', s.teamId || '', [['', '– frei oder nur Bezeichnung'], ...ppTeams().map(t => [t.id, t.name])])}${ff('bezeichnung', 'Bezeichnung im Plan, z. B. D9c', s.bezeichnung)}
    ${ff('ab', 'gilt erst ab (freiwillig)', s.ab, 'date')}${ff('notiz', 'Notiz', s.notiz)}<label class="chk full"><input type="checkbox" name="provisorisch" ${s.provisorisch ? 'checked' : ''}> provisorisch</label></div>
    <p class="hint">Ohne Team und ohne Bezeichnung ist der Slot frei.</p>`, hpDelBtn(neu));
  hpDialogTun(async () => { const f = formData(); if (!f.von || !f.bis || f.bis <= f.von) { toast('Zeit von und bis angeben'); return false; }
    const i = f.ort.indexOf('|'), r = await ppUp('hp_slots', [{id: s.id || uid('hs'), winterId: s.winterId || w.id, halleId: f.ort.slice(0, i), raum: f.ort.slice(i + 1) || null, wochentag: +f.wochentag, von: f.von, bis: f.bis,
      teamId: f.teamId || null, bezeichnung: f.bezeichnung.trim() || null, provisorisch: f.provisorisch, ab: f.ab || null, notiz: f.notiz.trim() || null}], 'id'); ppErsetzen(pp.slots, r); toast('Slot gespeichert');
  }, async () => { if (!confirm('Slot löschen?')) return false; await ppDel('hp_slots', `id=eq.${encodeURIComponent(s.id)}`); pp.slots = pp.slots.filter(x => x.id !== s.id); });
}
/* Aushang: Kunstrasen und Hallen auf einer Seite A4 quer (auf A3 vergrössert drucken geht auch). Ohne Kontaktpersonen und Telefon, das Blatt hängt öffentlich. */
function hpPdfHTML(w){
  const slots = ui.pp.slots.filter(s => s.winterId === w.id), tage = slots.some(s => s.wochentag > 5) ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5], F = {frauen: '#c8102e', herren: '#1f4e8c', kinder: '#2f8a4a', spez: '#59636e'};
  const stil = s => { const f = hpFrei(s), hell = f || s.provisorisch, c = f ? '#8a5200' : F[hpGruppe(s)]; return `box-sizing:border-box;border-radius:4px;border:1px ${hell ? 'dashed' : 'solid'} ${c};background:${hell ? '#fff' : c};color:${hell ? c : '#fff'};font-size:10px;line-height:1.25`; };
  const ab = s => s.ab ? ` (ab ${esc(hpDat(s.ab))})` : '';
  const chip = s => `<div style="display:flex;justify-content:space-between;gap:4px;margin:1px 0;padding:2px 6px;${stil(s)}"><span>${hpZeit(s.von)}–${hpZeit(s.bis)}</span><b>${s.provisorisch && !hpFrei(s) ? 'prov. ' : ''}${esc(hpLabel(s))}${ab(s)}</b></div>`;
  const td = 'border:1px solid #c9ced6;padding:1.5px 4px;vertical-align:middle;font-size:10px;line-height:1.25', th = `${td};text-align:left;background:#f0f2f5;font-weight:700`, kopf = '<colgroup><col style="width:27mm"><col style="width:12mm">' + tage.map(() => '<col>').join('') + '</colgroup>', tab = 'width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:6px';
  const feld = h => { const eig = slots.filter(s => s.halleId === h.id), n = h.raeume.length || 1; if (!eig.length) return '';
    return `<table style="${tab}">${kopf}<thead><tr><th colspan="2" style="${th}">${esc(h.name)}</th>${tage.map(d => `<th style="${th}">${HP_TAG[d]}</th>`).join('')}</tr></thead><tbody>
      <tr><td colspan="2" style="${td};color:#444"></td>${tage.map(() => `<td style="${td}"><div style="display:flex;text-align:center;font-size:8.5px;color:#444">${h.raeume.map(x => `<span style="flex:1">${esc(x)}</span>`).join('')}</div></td>`).join('')}</tr>
      ${hpFeldZeiten(eig).map(z => `<tr><td colspan="2" style="${td}"><b>${z}</b></td>${tage.map(d => { const l = eig.filter(s => s.wochentag === d && `${hpZeit(s.von)}–${hpZeit(s.bis)}` === z), reihen = [];
        /* absolute Lage statt CSS-Grid: html2canvas (PDF in Chrome) kennt kein Grid. Überschneidungen kommen in eine weitere Reihe. */
        l.forEach(s => { const i = hpTeile(s, h).map(x => h.raeume.indexOf(x)).filter(x => x >= 0), v = i.length ? Math.min(...i) : 0, e = i.length ? Math.max(...i) : n - 1; let k = reihen.findIndex(r => r.every(x => x.e < v || x.v > e)); if (k < 0) k = reihen.push([]) - 1; reihen[k].push({s, v, e}); });
        return `<td style="${td}">${reihen.map(r => `<div style="position:relative;height:19px">${r.map(({s, v, e}) => `<div style="position:absolute;top:1px;height:17px;left:${v / n * 100}%;width:${(e - v + 1) / n * 100}%;padding:0 1px;box-sizing:border-box"><div style="${stil(s)};height:17px;line-height:15px;text-align:center;white-space:nowrap;overflow:hidden"><b>${esc(hpLabel(s))}${s.ab ? ` <span style="font-weight:400;font-size:8.5px">ab ${esc(hpDat(s.ab))}</span>` : ''}</b></div></div>`).join('')}</div>`).join('')}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`; };
  const hallen = hpZeilen(slots).filter(x => x.eig.length), titel = ui.pp.hallen.filter(h => hpFeld(h) && slots.some(s => s.halleId === h.id)).map(h => h.name);
  const leg = [['frauen', 'Frauen/Juniorinnen'], ['herren', 'Herren/Junioren'], ['kinder', 'Kinder'], ['spez', 'Spez. Training']].filter(([k]) => slots.some(s => !hpFrei(s) && hpGruppe(s) === k));
  return `<div class="printlist" style="width:297mm;box-sizing:border-box;padding:7mm 10mm 5mm;background:#fff;color:#111;font-family:Roboto,Inter,Arial,sans-serif">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px"><div><div style="font-size:20px;font-weight:700">Winter-Trainingsplan ${esc(w.name)}</div><div style="font-size:11px;color:#444">${esc([...titel, ...(hallen.length ? ['Hallen'] : [])].join(' und '))} · ${hpDat(w.von)} bis ${hpDat(w.bis)} · Stand ${new Date().toLocaleDateString('de-CH')}</div>${(w.pausen || []).map(p => `<div style="font-size:11px;font-weight:700">${esc(p.grund || 'Pause')}: ${hpDat(p.von)} bis ${hpDat(p.bis)}</div>`).join('')}</div><img src="logo.png" style="height:42px"></div>
    ${ui.pp.hallen.filter(hpFeld).map(feld).join('')}
    ${hallen.length ? `<table style="${tab}">${kopf}<thead><tr><th colspan="2" style="${th}">Halle</th>${tage.map(d => `<th style="${th}">${HP_TAG[d]}</th>`).join('')}</tr></thead><tbody>
    ${hallen.map(({h, r, eig}) => r.map((raum, i) => `<tr>${i ? '' : `<td rowspan="${r.length}" style="${td}"><b style="font-size:11px">${esc(h.name)}</b></td>`}<td style="${td}">${esc(raum)}</td>${tage.map(d => `<td style="${td}">${eig.filter(s => (s.raum || '') === raum && s.wochentag === d).sort(hpSort).map(chip).join('')}</td>`).join('')}</tr>`).join('')).join('')}</tbody></table>` : ''}
    <div style="font-size:9.5px;line-height:1.4">${leg.map(([k, l]) => `<span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${F[k]};margin-right:4px"></span><span style="margin-right:12px">${l}</span>`).join('')}<span>Gestrichelt = frei oder provisorisch</span></div>
    ${w.hinweise ? `<div style="font-size:9.5px;line-height:1.4;margin-top:4px">${w.hinweise.split('\n').map(esc).join('<br>')}</div>` : ''}</div>`;
}
const HP_ACTS = {
  hpHNeu: () => hpHalleDialog(), hpHEdit: id => { const h = hpHalle(id); if (h) hpHalleDialog(h); },
  hpWNeu: () => hpWinterDialog(), hpWEdit: () => { const w = hpWinter(); if (w) hpWinterDialog(w); },
  hpSNeu: id => { const [halleId, d, raum, z] = String(id || '').split('|'), [von, bis] = (z || '').split('–'); hpSlotDialog(halleId ? {halleId, wochentag: +d, raum, von, bis} : {}); },
  hpSEdit: id => { const s = ui.pp.slots.find(x => x.id === id); if (s) hpSlotDialog(s); },
  hpPdf: () => { const w = hpWinter(); if (w) pdfZeigen(hpPdfHTML(w), `Winter-Trainingsplan ${w.name}`, true); },
};
document.addEventListener('change', async e => { const t = e.target, d = t.dataset || {}; if (ui.view !== 'platzplan') return;
  if ('hpfrei' in d) { const w = hpWinter(); if (!w) return; t.disabled = true;
    try { ppErsetzen(ui.pp.winter, await ppUp('hp_winter', [{...w, freigegeben: t.checked}], 'id')); ui.hpStart = null; toast(t.checked ? 'Trainer sehen den Winterplan jetzt' : 'Winterplan für Trainer ausgeblendet'); } catch(err){ toast('Nicht gespeichert: ' + err.message); }
    render(); return; }
  if ('hpw' in d) { ui.hpW = t.value; ui.hpTeam = ''; render(); } else if ('hpteam' in d) { ui.hpTeam = t.value; render(); } });
