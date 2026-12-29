"use strict";
/* Feste Nummern der Mädchenteams FF09, FF11 und FF14 (supabase/tenue_nummern.sql). Mit der Nummer bestellt jede Spielerin ihre beiden Tenüs als Set im Shop.
   Vergabe, Regeln und Rechte stehen in der Datenbank (tn_*). tnZiel() rechnet dieselbe Regel nur nach, damit die Auswahl zeigt, was geht. */
const TN_TEAMS = ['FF11', 'FF14'], TN_FARBE = {FF14: '#c8102e', FF11: '#1f6fb2', FF09: '#1f7a4c'}, TN_ABSTAND = 4;
const tnDarf = () => src?.kind === 'sb' && (['admin', 'geschaeftsstelle', 'sportchef', 'shop'].includes(rolle()) || istTrainer() && !!D && trAlle().some(t => TN_TEAMS.includes(t.id)));
const tnName = p => `${p.vorname || ''} ${p.nachname || ''}`.trim(), tnFind = id => ui.tn?.spieler?.find(p => p.id === id);
const tnBeisst = (a, b) => a !== b && Math.abs(a.jahr - b.jahr) < TN_ABSTAND;
/* null = geht nicht, sonst die Spielerinnen, die im Tausch die alte Nummer bekommen */
function tnZiel(p, k){
  const l = ui.tn.spieler; if (!p || p.gedruckt || k === p.nr) return null;
  const weg = l.filter(o => o.nr === k && tnBeisst(o, p)), rest = l.filter(o => o.nr === p.nr && o !== p);
  return weg.some(o => o.gedruckt) || weg.some(o => rest.some(q => tnBeisst(o, q))) ? null : weg;
}
async function tnLaden(){
  if (ui.tn?.laden) return; ui.tn = {...(ui.tn || {}), laden: true};
  try { ui.tn = {...await sbRpc('tn_liste'), ok: true}; }
  catch(e){ ui.tn = {ok: true, spieler: [], err: e.status === 404 || /schema cache|does not exist|Could not find/i.test(e.message) ? 'fehlt' : e.message}; }
  if (ui.view === 'nummern') render();
}
V.nummern = () => {
  const top = pageTop('Nummern Mädchen', false), g = ui.tn;
  if (!tnDarf()) return top + '<div class="card empty">Nur für Shop, Leitung und das Trainerteam von FF11 und FF14.</div>';
  if (!g?.ok) { setTimeout(tnLaden, 0); return top + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (g.err === 'fehlt') return top + '<div class="notice warn">Die Nummern sind noch nicht eingerichtet: Der Admin muss einmal das SQL «tenue_nummern.sql» in Supabase ausführen.</div>';
  if (g.err) return top + `<div class="notice warn">Fehler beim Laden: ${esc(g.err)}</div>`;
  const l = g.spieler; if (!l.length) return top + '<div class="card empty">Im Kader von FF11 und FF14 ist noch niemand erfasst.</div>';
  const jahre = [...new Set(l.map(p => p.jahr))].sort((a, b) => a - b), voll = Array.from({length: jahre[jahre.length - 1] - jahre[0] + 1}, (_, i) => jahre[0] + i), bis = Math.min(99, Math.max(...l.map(p => p.nr)) + 3);
  const zelle = (k, j) => { const da = l.filter(p => p.nr === k && p.jahr === j), frei = !da.length && !l.some(p => p.nr === k && Math.abs(p.jahr - j) < TN_ABSTAND);
    return `<td class="${da.length ? '' : frei ? 'tnfrei' : 'tnzu'}">${da.map(p => `<button type="button" class="tnp" style="background:${TN_FARBE[p.team]}" data-act="tnOeffnen" data-id="${esc(p.id)}" ${g.schieben && !p.gedruckt ? 'draggable="true" ondragstart="tnZieh(event)" ondragend="tnZiehEnde()"' : ''}>${esc(tnName(p))}${p.gedruckt ? '<span class="tnge">gedruckt</span>' : ''}</button>`).join('')}${frei ? 'frei' : ''}</td>`; };
  return top + `<div class="card"><p style="margin-top:0">Jede Spielerin hat eine feste Nummer und bestellt damit im Shop ihre beiden Tenüs. ${g.schieben ? 'Tippe auf einen Namen, um die Nummer zu ändern.' : ''} ${g.drucken ? 'Nach dem Druck auf den Namen tippen und die Nummer sperren.' : 'Nach dem Druck ist die Nummer gesperrt.'}</p>
    <div class="tnleg">${Object.entries(TN_FARBE).map(([t, f]) => `<span><i style="background:${f}"></i>${t}</span>`).join('')}<span><i class="tnfrei"></i>frei</span><span><i class="tnzu"></i>besetzt</span><span><b>${l.filter(p => p.gedruckt).length} von ${l.length}</b> gedruckt</span><button class="btn sm" data-act="tnNeuLaden">↻ Neu laden</button></div>
    <div class="tw tnw"><table class="tnt nort" style="min-width:${52 + voll.length * 118}px"><thead><tr><th>Nr.</th>${voll.map(j => `<th>${j}</th>`).join('')}</tr></thead><tbody>${Array.from({length: bis - 1}, (_, i) => i + 2).map(k => `<tr data-k="${k}" ondragover="if (this.classList.contains('tnok')) event.preventDefault()" ondrop="tnAblegen(event, ${k})"><th scope="row">${k}</th>${voll.map(j => zelle(k, j)).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="hint">Die gleiche Nummer gibt es nur zweimal, wenn die Jahrgänge mindestens 4 Jahre auseinanderliegen. Die 1 bleibt frei. Wer aufhört oder das FF14 verlässt, gibt die Nummer frei.</p></div>`;
};
function tnZieh(e){
  const p = tnFind(e.target.closest('[data-id]').dataset.id); ui.tnZug = p?.id; e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move';
  setTimeout(() => document.querySelectorAll('.tnt tbody tr').forEach(r => { const k = +r.dataset.k; r.classList.add(k === p.nr ? 'tnhier' : tnZiel(p, k) ? 'tnok' : 'tnnein'); }), 0);
}
const tnZiehEnde = () => { ui.tnZug = null; document.querySelectorAll('.tnt tbody tr').forEach(r => r.classList.remove('tnhier', 'tnok', 'tnnein')); };
function tnAblegen(e, k){ e.preventDefault(); const p = tnFind(ui.tnZug); tnZiehEnde(); if (p && tnZiel(p, k)) tnSetzen(p, k); }
async function tnTun(fn, args, ok){
  const k = $('#dlgFoot .pri'); if (k) k.disabled = true;
  try { await sbRpc(fn, args); if ($('#dlg').open) $('#dlg').close('cancel'); toast(ok); } catch(e){ if ($('#dlg').open) $('#dlg').close('cancel'); toast(e.message); }
  await tnLaden();
}
const tnSetzen = (p, k) => { const w = tnZiel(p, k); return tnTun('tn_setzen', {sid: p.id, alt: p.nr, neu: k}, `${tnName(p)} hat die ${k}${w?.length ? `, ${w.map(tnName).join(' und ')} die ${p.nr}` : ''}`); };
function tnOeffnen(id){
  const p = tnFind(id), g = ui.tn; if (!p) return;
  const wahl = g.schieben && !p.gedruckt ? Array.from({length: 98}, (_, i) => i + 2).map(k => [k, tnZiel(p, k)]).filter(x => x[1]) : [];
  dialog(tnName(p), `<p style="margin-top:0"><span style="font-size:34px;font-weight:700;line-height:1">${p.nr}</span><br>${esc(p.team)}, Jahrgang ${p.jahr}</p>
    ${p.gedruckt ? `<p>Gedruckt am ${new Date(p.gedruckt).toLocaleDateString('de-CH')}. Die Nummer ist gesperrt.${g.entsperren || g.drucken ? '' : ' Aufheben kann das der Sportchef.'}</p>` : ''}
    ${wahl.length ? `<div class="form"><label class="w2">Neue Nummer<select id="tnWahl" style="font-size:16px"><option value="">bleibt bei ${p.nr}</option>${wahl.map(([k, w]) => `<option value="${k}">${k}${w.length ? ` (Tausch mit ${esc(w.map(tnName).join(' und '))})` : ''}</option>`).join('')}</select></label></div>` : ''}`,
    `<button class="btn" value="cancel">Schliessen</button>${p.gedruckt ? (g.entsperren || g.drucken ? '<button class="btn" value="auf">Sperre aufheben</button>' : '') : g.drucken ? `<button class="btn${wahl.length ? '' : ' pri'}" value="zu">Gedruckt, sperren</button>` : ''}${wahl.length ? '<button class="btn pri" value="neu">Nummer ändern</button>' : ''}`, v => {
      if (v === 'neu') { const k = +$('#tnWahl').value; if (k) tnSetzen(p, k); }
      if (v === 'zu') { if (+$('#tnWahl')?.value) return toast('Zuerst die neue Nummer speichern, dann sperren'); tnTun('tn_gedruckt', {sid: p.id, k: p.nr, an: true}, `Nummer ${p.nr} ist gesperrt`); }
      if (v === 'auf') tnTun('tn_gedruckt', {sid: p.id, k: p.nr, an: false}, 'Sperre aufgehoben'); });
}
const TN_ACTS = {tnOeffnen, tnNeuLaden: () => tnLaden()};
