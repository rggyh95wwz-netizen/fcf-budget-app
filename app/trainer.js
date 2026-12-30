"use strict";
/* ---------- Trainer: Mein Bereich, Mein Profil, Meine Belege ---------- */
/* Halbjahr und Saison nach Datum: Juli bis Dezember = 1. HJ, Januar bis Juni = 2. HJ */
function hjNachDatum(){
  const d = new Date(), m = d.getMonth() + 1, y = d.getFullYear(), sy = m >= 7 ? y : y - 1;
  ui.hj = m >= 7 ? 'H1' : 'H2';
  const sid = `${sy}-${String(sy + 1).slice(2)}`; if (D?.saisons?.some(x => x.id === sid)) ui.saison = sid;
}
const PROFIL_PFLICHT = [['iban', 'IBAN'], ['adresse', 'Adresse'], ['plz', 'PLZ'], ['ort', 'Ort']];
const profilFehlt = p => src?.mfaSperre ? [] : PROFIL_PFLICHT.filter(([k]) => !String(p?.[k] || '').trim()).map(x => x[1]);
function profilHinweis(){
  const p = idx.p[src?.personId]; if (!p || src?.vorschau) return;
  const f = profilFehlt(p); if (!f.length) return;
  try { if (sessionStorage.getItem('fcf_profil_hinweis')) return; sessionStorage.setItem('fcf_profil_hinweis', '1'); } catch(e){}
  dialog('Fast fertig 👋', `<p>Damit der Verein dir auszahlen kann, fehlen in deinem Profil noch: <b>${esc(f.join(', '))}</b>.</p><p class="hint">Das dauert eine Minute. Deine Daten sehen nur du und die Vereinsadministration.</p>`,
    `<button class="btn" value="cancel">Später</button><button class="btn pri" value="ok">Jetzt ergänzen</button>`,
    () => { ui.view = 'personen'; render(); window.scrollTo(0, 0); });
}
/* IBAN prüfen (Länge und Prüfsumme), Schweiz/Liechtenstein 21 Zeichen */
function ibanOk(v){
  const i = String(v || '').replace(/\s+/g, '').toUpperCase(); if (!i) return true;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(i)) return false;
  if (/^(CH|LI)/.test(i) && i.length !== 21) return false;
  const r = (i.slice(4) + i.slice(0, 4)).replace(/[A-Z]/g, c => c.charCodeAt(0) - 55);
  let m = 0; for (const ch of r) m = (m * 10 + +ch) % 97; return m === 1;
}
const ibanFormat = v => String(v || '').replace(/\s+/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
const karte = (titel, inhalt, extra = '') => `<div class="card mk"${extra}><h2>${titel}</h2>${inhalt}</div>`;
/* «Heute» auf dem Start (2.0): Training oder Heimspiel der eigenen Teams aus der Platzplanung (pp_infoscreen, nur bestätigte Tage), mit Lageplan. */
async function heuteLaden(datum){
  const h = ui.heute = {datum, laden: true};
  try { const [j, g] = await Promise.all([sbRpc('pp_infoscreen', {datum}), sb('pp_garderoben?select=id,name').catch(() => [])]); h.j = j; h.g = Object.fromEntries((g || []).map(x => [x.id, x.name])); }
  catch(e){ h.err = e.message; }
  h.laden = false; if (['mein', 'dashboard'].includes(ui.view)) render();
}
function heuteKarte(teamIds, klapp){
  if (src?.kind !== 'sb' || !teamIds.length) return '';
  const datum = ppIso(new Date()), h = ui.heute;
  if (!h || h.datum !== datum) { setTimeout(() => heuteLaden(datum), 0); return ''; }
  if (!h.j) return '';
  const pl = Object.fromEntries((h.j.plaetze || []).map(p => [p.id, p])), gn = l => (l || []).map(id => h.g?.[id] || id).join(', ') || '–';
  const pn = id => pl[id]?.name || id || '–', tag = new Date().toLocaleDateString('de-CH', {weekday: 'short', day: 'numeric', month: 'numeric'});
  const zeit = (hm, plus) => { const [a, b] = String(hm).split(':').map(Number), m = a * 60 + b + plus; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`; };
  const karte = (platz, teil) => { const p = plan(platz, teil); return klapp ? `<details><summary>Lageplan anzeigen</summary>${p}</details>` : p; };
  const plan = (platz, teil) => {
    const S = 1, R = v => v * S; let s = '';
    for (const [id, [x, y, w, hh, o]] of Object.entries(PP_GEO)) { if (!pl[id] && id !== platz) continue; const on = id === platz;
      s += `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="2" fill="${on ? (pl[id]?.belag === 'Kunstrasen' ? '#2f8a6a' : '#5a9e55') : '#cfd8cc'}" stroke="#fff" stroke-width="1.2"/>`;
      if (on && teil && teil !== 'ganz') { const k = PP_TEILE[teil][2]; let r;
        if (k.length === 2) r = o === 'v' ? [x, y + (k[0] === 1 ? 0 : hh / 2), w, hh / 2] : [x + (k[0] === 1 ? 0 : w / 2), y, w / 2, hh];
        else { const i = k[0] - 1; r = [x + (i % 2) * w / 2, y + Math.floor(i / 2) * hh / 2, w / 2, hh / 2]; }
        s += `<rect x="${r[0] + 1.5}" y="${r[1] + 1.5}" width="${r[2] - 3}" height="${r[3] - 3}" rx="2" fill="#c8102e" opacity=".9"/>`; }
      s += `<text x="${x + w / 2}" y="${y + hh / 2 + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="${on ? '#fff' : '#59636e'}">${esc(String(pl[id]?.name || id).replace(/^Platz\s*/, ''))}</text>`; }
    return `<svg viewBox="-4 -4 383 223" role="img" aria-label="Lageplan, ${esc(pn(platz))} markiert" font-family="system-ui,sans-serif"><rect x="-4" y="-4" width="383" height="223" rx="8" fill="#eef3ec"/>${s}</svg>`; };
  const k = [];
  (h.j.spiele || []).filter(x => teamIds.includes(x.teamId)).forEach(x => k.push(`<div class="card heute"><div class="hk"><span class="tag pau">Heute · Heimspiel</span><span class="hint">${esc(tag)}</span></div>
    <h2 style="margin:8px 0 2px">${esc(x.anstoss)} ${x.gegner ? 'gegen ' + esc(x.gegner) : ''}</h2><div class="hint">${esc(x.team)}</div>
    <div class="hz"><span class="muted">Platz</span><b>${esc(pn(x.platz))}</b><span class="muted">Garderobe</span><b>${esc(gn(x.garderoben))}</b><span class="muted">Platz belegt</span><b>ab ${esc(zeit(x.anstoss, -num(x.vorher || 0)))}</b></div>${x.platz ? karte(x.platz, 'ganz') : ''}
    <div class="toolbar" style="margin-top:10px"><button class="btn" data-act="meinSpesen" data-id="${esc(x.teamId)}">Nach dem Spiel: Spesen erfassen</button></div></div>`));
  (h.j.training || []).filter(x => teamIds.includes(x.teamId)).forEach(x => { const sl = PP_SLOTS.find(y => y[0] === x.slot) || [x.slot, '', ''];
    k.push(`<div class="card heute"><div class="hk"><span class="tag pau">Heute · Training</span><span class="hint">${esc(tag)}</span></div>
    <h2 style="margin:8px 0 2px">${esc(sl[1])} bis ${esc(sl[2])}</h2><div class="hint">${esc(x.team)}</div>
    <div class="hz"><span class="muted">Platz</span><b>${esc(pn(x.platz))}${x.teil && x.teil !== 'ganz' ? ', ' + esc(PP_TEILE[x.teil]?.[0] || x.teil) : ''}${pl[x.platz]?.belag ? ` <span class="muted">(${esc(pl[x.platz].belag)})</span>` : ''}</b><span class="muted">Garderobe</span><b>${esc(gn(x.garderoben))}</b></div>${karte(x.platz, x.teil)}${taHeute(x.teamId)}</div>`); });
  return k.join('');
}
