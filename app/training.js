"use strict";
/* ----- Trainer: Wer kommt ins Training? An- und Abmeldungen aus Sportmember (Function «training», nur lesen, nichts wird gespeichert) ----- */
/* Nur für Teams, die in der Team-Zuordnung ein Sportmember-Team haben. Wer nicht zum Trainerteam gehört, bekommt von der Function «aus». */
const taDa = t => !!t && trAn() && !src.vorschau && trSport(t) && Object.values(D.einstellungen.teamMap?.[tmSid()]?.sm || {}).includes(t.id) && !(ui.ta?.tid === t.id && ui.ta.aus);
function taDaten(tid, neu){
  let d = ui.ta; if (d?.tid !== tid) d = ui.ta = {tid, zeit: 0, l: null};
  if (!d.laden && (neu || Date.now() - d.zeit > 120e3)) {
    d.laden = true;
    (async () => {
      const c = sbCfg(), r = await fetch(`${c.url}/functions/v1/training`, {method: 'POST', headers: {apikey: c.key, Authorization: `Bearer ${await sbToken()}`, 'Content-Type': 'application/json'}, body: JSON.stringify({teamId: tid}), signal: AbortSignal.timeout(30000)}), j = await r.json().catch(() => ({}));
      if (j.aus) { d.aus = true; d.l = []; return; }
      if (!r.ok || !j.trainings) throw new Error(j.error || 'Keine Antwort');
      d.l = j.trainings; d.stand = new Date(); d.fehler = '';
    })().catch(e => { d.fehler = e.message || 'Keine Antwort'; }).finally(() => { d.laden = false; d.zeit = Date.now(); if (ui.ta === d && ['mein', 'training'].includes(ui.view)) render(); });
  }
  return d;
}
const taTag = x => x.start.slice(0, 10), taUhr = s => String(s || '').slice(11, 16);
const taOffen = l => (l || []).filter(x => new Date(x.ende || x.start) >= new Date());   // noch nicht vorbei
/* Zahlen nur für Spielerinnen und Spieler, das Trainerteam steht separat */
function taZahl(x){
  const n = a => x.personen.filter(p => !p.staff && p.antwort === a).length, z = {ja: n('ja'), nein: n('nein'), frei: n('frei'), offen: n('offen') + num(x.weitere), staff: x.personen.filter(p => p.staff && p.antwort === 'ja').length};
  z.alle = z.ja + z.nein + z.frei + z.offen; return z;
}
const TA_ART = [['ja', 'dabei'], ['frei', 'verfügbar'], ['nein', 'abgemeldet'], ['offen', 'offen']];
const taBalken = z => `<span class="tabal" aria-hidden="true">${TA_ART.filter(([k]) => z[k]).map(([k]) => `<i class="${k}" style="flex:${z[k]}"></i>`).join('')}</span>`;
const taSatz = z => `${z.ja} von ${z.alle} kommen`;
const taStreifen = x => { const z = taZahl(x); return `<button type="button" class="tawer" data-act="taZeigen" data-id="${x.id}"><span class="tao"><b>${taSatz(z)}</b><span>Wer kommt? ›</span></span>${taBalken(z)}<span class="taleg">${TA_ART.filter(([k]) => z[k]).map(([k, t]) => `<span class="${k}">${z[k]} ${t}</span>`).join('')}${z.staff ? `<span class="staff">${z.staff} Staff</span>` : ''}</span></button>`; };
/* Zeile in der Karte «Heute · Training» */
function taHeute(teamId){
  const t = trAn() && trTeam(); if (!t || t.id !== teamId || !taDa(t)) return '';
  const heute = ppIso(new Date()); return (taDaten(t.id).l || []).filter(x => taTag(x) === heute).map(taStreifen).join('');
}
/* Eigene Karte auf dem Start, wenn heute kein Training in der App steht */
function taKarte(t){
  if (!taDa(t)) return ''; const x = taOffen(taDaten(t.id).l)[0]; if (!x) return '';
  return `<div class="card"><h2>Nächstes Training<small style="margin-left:auto"><a data-act="taListe" style="cursor:pointer">Alle ›</a></small></h2><div>${taTag(x) === ppIso(new Date()) ? 'Heute' : esc(buKurz(taTag(x)))}, ${esc(taUhr(x.start))}${x.ende ? ' bis ' + esc(taUhr(x.ende)) : ''}${x.ort ? ', ' + esc(x.ort) : ''}</div>${taStreifen(x)}</div>`;
}
V.training = () => {
  const t = trAn() && trTeam(); if (!taDa(t)) return pageTop('Trainings', false) + '<div class="card empty">Trainings gibt es für das Trainerteam, wenn das Team in Sportmember geführt wird.</div>';
  const d = taDaten(t.id), x = ui.taId && (d.l || []).find(y => String(y.id) === String(ui.taId));
  const stand = `<div class="tastand"><span>${d.stand ? `Aus Sportmember, Stand ${d.stand.toLocaleTimeString('de-CH', {hour: '2-digit', minute: '2-digit'})}` : ''}</span><button class="btn sm" data-act="taNeu" ${d.laden ? 'disabled' : ''}>${d.laden ? 'Lädt …' : '↻ Neu laden'}</button></div>`;
  const fehler = d.fehler ? `<div class="notice warn">Die Anmeldungen konnten nicht geladen werden (${esc(d.fehler)}).${d.l ? ' Du siehst den letzten Stand.' : ''}</div>` : '';
  if (!d.l) return pageTop('Trainings', false) + (fehler ? fehler + stand : '<div class="card"><p class="muted">Lade …</p></div>');
  if (x) return taDetail(t, x, fehler, stand);
  const l = taOffen(d.l);
  return pageTop('Trainings', false) + fehler + `<div class="card mhk"><h2>Kommende</h2>${l.map(y => { const z = taZahl(y); return `<button type="button" class="trz" data-act="taZeigen" data-id="${y.id}">${mhTag(taTag(y))}<span><b>${taSatz(z)}</b><small>${esc([taUhr(y.start), y.ort, z.offen ? `${z.offen} offen` : ''].filter(Boolean).join(', '))}</small>${taBalken(z)}</span><span class="muted">›</span></button>`; }).join('') || '<p class="muted" style="margin:0">In Sportmember steht kein Training.</p>'}</div>${stand}
    <p class="hint">An- und Abmelden geht nur in Sportmember. Sagst du dort ein Training ab, steht es hier trotzdem noch: Sportmember meldet die Absage nicht mit.</p>`;
};
function taDetail(t, x, fehler, stand){
  const z = taZahl(x), nr = trDaten(t.id).nr; trKader(t.id); foUrls(x.personen.map(p => p.ccId).filter(Boolean));
  const kreis = p => { const m = p.ccId && ui.foMap?.get(p.ccId), w = p.name.split(/\s+/); return trKreis(m || {vorname: w[0], nachname: w.length > 1 ? w[w.length - 1] : ''}, p.staff ? '' : nr[p.ccId]); };
  const sp = a => x.personen.filter(p => !p.staff && p.antwort === a), wann = p => { if (!p.am) return ''; const d = new Date(p.am); return `${ppIso(d) === ppIso(new Date()) ? 'heute' : buKurz(ppIso(d))} ${d.toLocaleTimeString('de-CH', {hour: '2-digit', minute: '2-digit'})}`; };
  const zeile = (p, rechts = '') => `<div class="trz">${kreis(p)}<span><b>${esc(p.name)}</b>${p.grund ? `<small>«${esc(p.grund)}»</small>` : ''}</span>${rechts}</div>`;
  const liste = (titel, l, n = l.length, extra = '') => n ? `<div class="card mhk"><h2>${titel}<small>${n}</small></h2>${l.map(p => zeile(p, p.am ? `<span class="hint">${esc(wann(p))}</span>` : '')).join('')}${extra}</div>` : '';
  const gitter = (titel, l) => l.length ? `<div class="card"><h2>${titel} <small>${l.length}</small></h2><div class="trp">${l.map(p => `<div>${kreis(p)}${esc((p.ccId && ui.foMap?.get(p.ccId)?.vorname) || p.name.split(/\s+/)[0])}</div>`).join('')}</div></div>` : '';
  const staff = x.personen.filter(p => p.staff), ST = {ja: ['dabei', 'pau'], nein: ['abgemeldet', 'red'], frei: ['verfügbar', 'ein'], offen: ['offen', '']};
  return `<button type="button" class="tazur" data-act="taListe">‹ Alle Trainings</button>${fehler}<div class="trg"><div><div class="card"><h2 style="margin-bottom:2px">${taTag(x) === ppIso(new Date()) ? 'Heute' : esc(buKurz(taTag(x)))}, ${esc(taUhr(x.start))}${x.ende ? ' bis ' + esc(taUhr(x.ende)) : ''}</h2><div class="hint">${esc([x.name, x.ort].filter(Boolean).join(', '))}</div>
    <div class="tazahl">${TA_ART.filter(([k]) => k !== 'frei' || z.frei).map(([k, n]) => `<div class="${k}"><b>${z[k]}</b>${n}</div>`).join('')}</div>${stand}</div>
    ${liste('Abgemeldet', sp('nein'))}${liste('Keine Antwort', sp('offen'), z.offen, x.weitere ? `<p class="hint" style="margin:8px 0 0">und ${x.weitere} weitere, Sportmember nennt nicht alle Namen</p>` : '')}</div>
    <div>${gitter('Dabei', sp('ja'))}${gitter('Verfügbar', sp('frei'))}${staff.length ? `<div class="card mhk tastaff"><h2>Trainer-Staff<small>zählt oben nicht mit</small></h2>${staff.map(p => zeile(p, `<span class="tag ${ST[p.antwort][1]}">${ST[p.antwort][0]}</span>`)).join('')}</div>` : ''}</div></div>
    <p class="hint">Es sind Anmeldungen, keine Präsenzliste. Ist in Sportmember eingestellt, dass alle automatisch teilnehmen, gilt als dabei, wer sich nicht abmeldet.</p>`;
}
const TA_ACTS = el => {
  const auf = id => { ui.taId = id; ui.view = 'training'; ui.sheet = false; render(); window.scrollTo(0, 0); };
  return {taZeigen: () => auf(el.dataset.id), taListe: () => auf(''), taNeu: () => { const t = trTeam(); if (t) { taDaten(t.id, true); render(); } }};
};
