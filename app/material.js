"use strict";
/* ---------- Materiallager: Einkauf ins Depot (mit Quittung), Abgabe an Teams = Belastung Teambudget (ohne Auszahlung), Inventur ----------
   Materialchef = Person mit Zuordnung im Team MATERIAL. Bestand und Wert über alle Saisons. */
const MAT_TYP = {ein: ['Einkauf', 'pau'], aus: ['Abgabe Team', 'eins'], korr: ['Inventur', '']};
const matChef = () => spLeitung() || (!!src?.personId && D.saisons.some(s => s.zuordnungen.some(z => z.teamId === 'MATERIAL' && z.personId === src.personId)));
function matSaisonHJ(datum){ const y = +String(datum).slice(0, 4), m = +String(datum).slice(5, 7); return m >= 7 ? [`${y}-${String(y + 1).slice(2)}`, 'H1'] : [`${y - 1}-${String(y).slice(2)}`, 'H2']; }
const matArt = id => (D.matArtikel || []).find(a => a.id === id);
function matBestand(){
  /* Bestand = Eingänge (auch Schenkungen) − Abgaben ± Inventur. Preis = Durchschnitt der bezahlten Einkäufe, Schenkungen beeinflussen ihn nicht. */
  const b = {}, neu = () => ({menge: 0, pm: 0, pb: 0}); (D.matArtikel || []).forEach(a => b[a.id] = neu());
  (D.matBuchungen || []).forEach(x => { const r = b[x.artikelId] ||= neu(), m = num(x.menge);
    if (x.typ === 'ein') { r.menge += m; if (!x.gratis) { r.pm += m; r.pb += num(x.betrag); } }
    else if (x.typ === 'aus') r.menge -= m; else r.menge += m; });
  Object.values(b).forEach(r => { r.preis = r.pm > 0 ? r.pb / r.pm : 0; r.wert = Math.max(0, r.menge) * r.preis; });
  return b;
}
/* Abgaben an ein Team in Saison/HJ als Team-Ist (gleiches Format wie ausgaben) */
const matTeamIst = (s, tid, hj) => (D.matBuchungen || []).filter(x => x.typ === 'aus' && x.teamId === tid && x.saison === s.id && (!hj || x.halbjahr === hj))
  .map(x => ({id: x.id, datum: x.datum, positionId: x.positionId || 'material', betrag: x.gratis ? 0 : num(x.betrag), gratis: !!x.gratis, wert: num(x.betrag), text: `Material: ${num(x.menge)} × ${matArt(x.artikelId)?.name || x.artikelId}${x.text ? ' · ' + x.text : ''}`, beleg: x.beleg, mat: 1}));
/* Budget und bereits Bezogenes (Teamspesen + Material) eines Teams pro Position, in der Saison des Datums */
function matBudgetInfo(tid, pos, datum){
  const s = D.saisons.find(x => x.id === matSaisonHJ(datum)[0]) || S();
  return {s, budget: num((s.teamBudget[tid] || {})[pos]), ist: tsAusg(s, tid).filter(a => (a.positionId || '') === pos).reduce((a, x) => a + num(x.betrag), 0)};
}
function matBudgetHTML(){
  const f = $('#matAus'); if (!f) return '';
  const g = n => f.querySelector(`[name=${n}]`)?.value || '', tid = g('teamId'), pos = g('positionId');
  if (!tid) return '<span class="muted">Team wählen, dann siehst du das Budget.</span>';
  const {s, budget, ist} = matBudgetInfo(tid, pos, g('datum')), best = matBestand();
  const neu = matZeilen(f).reduce((a, x) => { const ar = matFind(x.name); return a + (ar ? x.menge * (best[ar.id]?.preis || 0) : 0); }, 0);
  const pn = D.budgetPositionen.find(p => p.id === pos)?.name || pos;
  if (f.querySelector('[name=gratis]')?.checked) return `<b>${esc(tname(tid))}</b> · Umlagerung / Schenkung: wird dokumentiert, belastet das Budget nicht${neu ? ` (Warenwert ${chf(neu)})` : ''} · ${esc(pn)}: Budget ${chf0(budget)}, bezogen ${chf0(ist)}`;
  const rest = budget - ist - neu;
  return `<b>${esc(tname(tid))}</b> · ${esc(pn)} ${esc(s.name)}: Budget <b>${chf0(budget)}</b> · bereits bezogen ${chf0(ist)}${neu ? ` · diese Abgabe ${chf(neu)}` : ''} · <span class="${rest < 0 ? 'neg' : 'pos'}"><b>${rest < 0 ? 'überschritten um ' + chf0(-rest) : 'verfügbar ' + chf0(rest)}</b></span>`;
}
const matBudgetUpd = () => { const el = $('#matBud'); if (el) el.innerHTML = matBudgetHTML(); };
const matPositionen = () => D.budgetPositionen.filter(p => p.art === 'aufwand' && (p.gruppe === 'Material' || p.id === 'material'));
const matArtOpts = aus => { const best = matBestand(); return [...(D.matArtikel || [])].filter(a => a.aktiv !== false || best[a.id]?.menge > 0).sort((a, b) => (aus ? ((best[b.id]?.menge || 0) > 0) - ((best[a.id]?.menge || 0) > 0) : 0) || String(a.name).localeCompare(String(b.name), 'de'))
  .map(a => `<option value="${esc(a.name)}">${esc(a.name)}${aus ? ` · Lager ${best[a.id]?.menge || 0}` : ''}</option>`).join(''); };
/* Auswahlliste statt Vorschlagsliste: iPhone zeigt <datalist> kaum an. Beim Einkauf kann ein neuer Artikel eingetippt werden. */
const matZeile = (aus) => `<div class="toolbar matzeile" style="margin-top:6px;flex-wrap:wrap"><select name="artikel" aria-label="Artikel" style="flex:1;min-width:180px"${aus ? '' : ' onchange="matNeuArt(this)"'}><option value="">${aus ? 'Artikel aus dem Lager wählen …' : 'Artikel wählen …'}</option>${aus ? '' : '<option value="__neu">＋ Neuer Artikel …</option>'}${matArtOpts(aus)}</select><input name="menge" type="number" inputmode="decimal" step="any" placeholder="Menge" aria-label="Menge" style="width:90px">${aus ? '' : '<input name="betrag" type="number" inputmode="decimal" step="0.05" placeholder="CHF total" aria-label="Betrag" style="width:110px">'}</div>`;
function matNeuArt(sel){ if (sel.value !== '__neu') return; sel.insertAdjacentHTML('afterend', '<input name="artikel" placeholder="Neuer Artikel, z. B. Ball Grösse 4" aria-label="Neuer Artikel" style="flex:1;min-width:180px">'); const i = sel.nextElementSibling; sel.remove(); i.focus(); }
const matFoto = (label) => src?.kind === 'sb' ? `<label class="btn sm" style="cursor:pointer">📷 ${label}<input type="file" name="beleg" accept="image/*,application/pdf" capture="environment" style="display:none" onchange="this.parentNode.classList.toggle('pri',!!this.files.length)"></label>` : '';
V.material = () => {
  if (!matChef()) return pageTop('Materiallager', false) + '<div class="card empty">Das Materiallager ist für den Materialchef und die Leitung.</div>';
  const s = S(), best = matBestand(), arts = [...(D.matArtikel || [])].sort((a, b) => String(a.name).localeCompare(String(b.name), 'de'));
  const bu = D.matBuchungen || [], inS = x => x.saison === s.id;
  const lagerwert = Object.values(best).reduce((a, r) => a + Math.max(0, r.wert), 0);
  const heute = new Date().toISOString().slice(0, 10);
  const teams = D.teams.filter(t => t.aktiv !== false && t.id !== 'MATERIAL').sort((a, b) => num(a.pos) - num(b.pos));
  const kpis = `<div class="kpis"><div class="kpi"><div class="l">Lagerwert</div><div class="v">${chf0(lagerwert)}</div><div class="s">${arts.filter(a => best[a.id]?.menge > 0).length} Artikel an Lager</div></div>
    <div class="kpi"><div class="l">Einkäufe ${esc(s.name)}</div><div class="v">${chf0(bu.filter(x => inS(x) && x.typ === 'ein').reduce((a, x) => a + num(x.betrag), 0))}</div></div>
    <div class="kpi"><div class="l">An Teams verteilt ${esc(s.name)}</div><div class="v">${chf0(bu.filter(x => inS(x) && x.typ === 'aus' && !x.gratis).reduce((a, x) => a + num(x.betrag), 0))}</div><div class="s">belastet die Teambudgets${bu.some(x => inS(x) && x.gratis) ? ` · dazu Umlagerungen ${chf0(bu.filter(x => inS(x) && x.gratis).reduce((a, x) => a + num(x.betrag), 0))}` : ''}</div></div></div>`;
  const lager = `<div class="card"><h2>Lager <small>Bestand im Depot, Wert zum Durchschnittspreis</small></h2>${table('matl', [
      {key: 'n', label: 'Artikel', v: r => r.name, h: r => `<b>${esc(r.name)}</b>${r.einheit ? ` <span class="muted">(${esc(r.einheit)})</span>` : ''}`},
      {key: 'm', label: 'Bestand', n: 1, v: r => best[r.id]?.menge || 0, h: r => { const m = best[r.id]?.menge || 0; return `<span class="${m < 0 ? 'neg' : m === 0 ? 'muted' : ''}">${m}</span>`; }},
      {key: 'p', label: 'Ø Preis', n: 1, v: r => best[r.id]?.preis || 0, h: r => chf(best[r.id]?.preis || 0)},
      {key: 'w', label: 'Wert', n: 1, v: r => best[r.id]?.wert || 0, h: r => chf0(Math.max(0, best[r.id]?.wert || 0))},
      {key: 'a', label: '', v: () => '', h: r => `<button class="btn sm" data-act="matInv" data-id="${r.id}">Inventur</button>`}], arts.filter(a => best[a.id]?.menge || best[a.id]?.wert || a.aktiv !== false)) || ''}${arts.length ? '' : '<p class="empty">Noch keine Artikel. Erfasse einen Einkauf, die Artikel entstehen dabei.</p>'}</div>`;
  const ein = `<div class="card"><h2>Einkauf ins Depot <small>Quittung fotografieren, Artikel einbuchen</small></h2>
    <div id="matEin"><div class="toolbar" style="flex-wrap:wrap"><input type="date" name="datum" value="${heute}" aria-label="Datum"><input name="text" placeholder="Lieferant / Spender / Text" aria-label="Text" style="flex:1;min-width:160px">${matFoto('Quittung')}<label style="display:flex;align-items:center;gap:6px"><input type="checkbox" name="gratis" onchange="this.closest('#matEin').querySelectorAll('[name=betrag]').forEach(i=>{i.disabled=this.checked;i.placeholder=this.checked?'gratis':'CHF total'})"> Schenkung (ohne Kosten)</label></div>
    <div class="matzeilen">${matZeile(false)}</div>
    <div class="toolbar" style="margin-top:8px"><button class="btn sm" data-act="matZeile" data-id="matEin">+ Zeile</button><span class="sp"></span><button class="btn pri" data-act="matEinbuchen">Einbuchen</button></div></div></div>`;
  const aus = `<div class="card"><h2>Abgabe an Team <small>geht ins Budget des Teams, ohne Auszahlung</small></h2>
    <div id="matAus"><div class="toolbar" style="flex-wrap:wrap"><input type="date" name="datum" value="${heute}" aria-label="Datum"><select name="teamId" aria-label="Team"><option value="">Team wählen …</option>${teams.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select><select name="positionId" aria-label="Budgetposition">${matPositionen().map(p => `<option value="${p.id}" ${p.id === 'material' ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><label style="display:flex;align-items:center;gap:6px"><input type="checkbox" name="gratis"> Umlagerung / Schenkung (ohne Kosten fürs Team)</label></div>
    <div class="matzeilen">${matZeile(true)}</div>
    <div class="toolbar" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm" data-act="matZeile" data-id="matAus">+ Zeile</button><input name="text" placeholder="Bemerkung (optional)" aria-label="Bemerkung" style="flex:1;min-width:140px">${matFoto('Foto')}<button class="btn pri" data-act="matAbgeben">Abgeben</button></div>
    <div id="matBud" class="notice" style="margin-top:10px">${matBudgetHTML() || '<span class="muted">Team wählen, dann siehst du das Budget.</span>'}</div>
    <p class="hint">Der Betrag ist Menge × Durchschnittspreis der bezahlten Einkäufe. Schenkungen ändern den Preis nicht.</p></div></div>`;
  const ft = ui.matF || '';
  const rows = [...bu].filter(x => !ft || x.typ === ft || x.teamId === ft).sort((a, b) => String(b.datum).localeCompare(String(a.datum)) || String(b.id).localeCompare(String(a.id)));
  const liste = `<div class="card"><h2>Buchungen <small>${rows.length}</small></h2><div class="toolbar"><select data-matf aria-label="Filter"><option value="">Alle</option>${Object.entries(MAT_TYP).map(([k, [l]]) => `<option value="${k}" ${ft === k ? 'selected' : ''}>${l}</option>`).join('')}${teams.filter(t => bu.some(x => x.teamId === t.id)).map(t => `<option value="${t.id}" ${ft === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
    ${table('matb', [
      {key: 'd', label: 'Datum', v: r => r.datum, h: r => esc(r.datum ? new Date(r.datum).toLocaleDateString('de-CH') : '')},
      {key: 't', label: 'Art', v: r => r.gratis ? 'schenkung' : r.typ, h: r => r.gratis ? `<span class="tag">${r.typ === 'ein' ? 'Schenkung Eingang' : 'Umlagerung / Schenkung'}</span>` : `<span class="tag ${MAT_TYP[r.typ]?.[1] || ''}">${MAT_TYP[r.typ]?.[0] || esc(r.typ)}</span>`},
      {key: 'a', label: 'Artikel', v: r => matArt(r.artikelId)?.name || r.artikelId},
      {key: 'm', label: 'Menge', n: 1, v: r => (r.typ === 'aus' ? -1 : 1) * num(r.menge)},
      {key: 'tm', label: 'Team', v: r => r.teamId ? tname(r.teamId) : ''},
      {key: 'b', label: 'CHF', n: 1, v: r => num(r.betrag), h: r => r.gratis ? (r.typ === 'ein' ? '<span class="muted">gratis</span>' : `<span class="muted" title="Warenwert, belastet das Team nicht">(${chf(r.betrag)})</span>`) : chf(r.betrag)},
      {key: 'x', label: 'Text', v: r => r.text || ''},
      {key: 'f', label: 'Beleg', v: r => r.beleg ? 1 : 0, h: r => r.beleg ? `<a data-act="spBeleg" data-id="${esc(r.beleg)}" style="cursor:pointer">📎 öffnen</a>` : '<span class="muted">–</span>'},
      {key: 'del', label: '', v: () => '', h: r => `<span style="white-space:nowrap">${r.typ === 'aus' && r.gruppe ? `<button class="btn sm" data-act="matQuit" data-id="${esc(r.gruppe)}" title="Quittung ansehen, als PDF oder an die Trainer senden">🧾 Quittung</button> ` : ''}<button class="btn sm" data-act="matDel" data-id="${r.id}" aria-label="Buchung löschen">✕</button></span>`}], rows.slice(0, 300))}</div>`;
  return pageTop('Materiallager', true) + kpis + `<div class="grid2">${ein}${aus}</div>` + lager + liste;
};
async function matUpload(form, pfad){
  const file = form.querySelector('[name=beleg]')?.files?.[0]; if (!file) return '';
  if (file.size > 10485760) throw new Error('Datei ist grösser als 10 MB');
  const p = `${pfad}.${(file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  toast('Beleg wird hochgeladen …'); await spUpload(p, file); return p;
}
const matZeilen = f => [...f.querySelectorAll('.matzeile')].map(z => ({name: z.querySelector('[name=artikel]').value.trim(), menge: num(z.querySelector('[name=menge]').value), betrag: z.querySelector('[name=betrag]')?.value})).filter(z => z.name || z.menge);
const matFind = name => (D.matArtikel ||= []).find(a => String(a.name).trim().toLowerCase() === name.toLowerCase());
const MAT_ACTS = {
  matZeile: id => { const f = $('#' + id); f.querySelector('.matzeilen').insertAdjacentHTML('beforeend', matZeile(id === 'matAus')); if (f.querySelector('[name=gratis]')?.checked) f.querySelector('[name=gratis]').dispatchEvent(new Event('change')); f.querySelector('.matzeile:last-child [name=artikel]').focus(); },
  matEinbuchen: async () => { const f = $('#matEin'), g = n => f.querySelector(`[name=${n}]`).value, z = matZeilen(f);
    if (!z.length) return toast('Mindestens einen Artikel erfassen');
    const gratis = !!f.querySelector('[name=gratis]')?.checked;
    const bad = z.find(x => !x.name || !(x.menge > 0) || (!gratis && !isSet(x.betrag))); if (bad) return toast(gratis ? 'Jede Zeile braucht Artikel und Menge' : 'Jede Zeile braucht Artikel, Menge und Betrag');
    const datum = g('datum') || new Date().toISOString().slice(0, 10), [saison, halbjahr] = matSaisonHJ(datum), gid = uid('m');
    let beleg = ''; try { beleg = await matUpload(f, `${saison}/MATERIAL/mat_${gid}`); } catch(e){ return toast('Upload fehlgeschlagen: ' + e.message); }
    z.forEach((x, i) => { let a = matFind(x.name); if (!a) { a = {id: uid('ma'), name: x.name, einheit: '', notiz: '', aktiv: true}; D.matArtikel.push(a); }
      (D.matBuchungen ||= []).push({id: `${gid}_${i}`, datum, typ: 'ein', artikelId: a.id, menge: x.menge, betrag: gratis ? 0 : num(x.betrag), teamId: '', positionId: '', saison, halbjahr, text: g('text'), beleg, gruppe: gid, erfasstVon: src?.user || '', gratis}); });
    persist(); render(); toast(`${z.length} Artikel eingebucht${gratis ? ' (Schenkung)' : ''}`); },
  matAbgeben: async () => { const f = $('#matAus'), g = n => f.querySelector(`[name=${n}]`).value, z = matZeilen(f);
    if (!g('teamId')) return toast('Bitte ein Team wählen');
    if (!z.length) return toast('Mindestens einen Artikel erfassen');
    const best = matBestand(), rows = z.map(x => ({...x, a: matFind(x.name)}));
    const unb = rows.find(x => !x.a); if (unb) return toast(`«${unb.name}» ist nicht im Lager. Zuerst als Einkauf erfassen.`);
    if (rows.some(x => !(x.menge > 0))) return toast('Menge fehlt');
    const datum = g('datum') || new Date().toISOString().slice(0, 10), tid = g('teamId'), pos = g('positionId') || 'material';
    const wert = rows.reduce((a, x) => a + x.menge * (best[x.a.id]?.preis || 0), 0), bi = matBudgetInfo(tid, pos, datum), zu = rows.find(x => x.menge > (best[x.a.id]?.menge || 0));
    const gratis = !!f.querySelector('[name=gratis]')?.checked;
    const warn = [!gratis && bi.ist + wert > bi.budget ? `Das Budget «${esc(D.budgetPositionen.find(p => p.id === pos)?.name || pos)}» von ${esc(tname(tid))} ist ${chf0(bi.budget)}. Bereits bezogen: ${chf0(bi.ist)}, mit dieser Abgabe (${chf(wert)}) total <b>${chf0(bi.ist + wert)}</b>, also <b class="neg">${chf0(bi.ist + wert - bi.budget)} über Budget</b>.` : '', zu ? `Der Bestand von «${esc(zu.a.name)}» reicht nicht (an Lager: ${best[zu.a.id]?.menge || 0}) und wird negativ.` : ''].filter(Boolean);
    if (warn.length && !MAT_ACTS._ok) return dialog('Bitte bestätigen', warn.map(w => `<p>${w}</p>`).join('') + '<p class="hint">Trotzdem abgeben?</p>', '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Trotzdem abgeben</button>', rv => { if (rv === 'ok') { MAT_ACTS._ok = true; MAT_ACTS.matAbgeben().finally(() => { MAT_ACTS._ok = false; }); } });
    const [saison, halbjahr] = matSaisonHJ(datum), gid = uid('m');
    let beleg = ''; try { beleg = await matUpload(f, `${saison}/${g('teamId')}/mat_${gid}`); } catch(e){ return toast('Upload fehlgeschlagen: ' + e.message); }
    rows.forEach((x, i) => (D.matBuchungen ||= []).push({id: `${gid}_${i}`, datum, typ: 'aus', artikelId: x.a.id, menge: x.menge, betrag: Math.round(x.menge * (best[x.a.id]?.preis || 0) * 20) / 20, teamId: g('teamId'), positionId: g('positionId') || 'material', saison, halbjahr, text: g('text'), beleg, gruppe: gid, erfasstVon: src?.user || '', gratis}));
    persist(); render(); toast(gratis ? `Umlagerung an ${tname(g('teamId'))} dokumentiert` : `An ${tname(g('teamId'))} abgegeben`); setTimeout(() => matQuittung(gid), 150); },
  matQuit: id => matQuittung(id),
  matDel: id => { D.matBuchungen = (D.matBuchungen || []).filter(x => x.id !== id); persist(); render(); },
  matInv: id => { const a = matArt(id), r = matBestand()[id] || {menge: 0, preis: 0};
    dialog(`Inventur: ${a.name}`, `<div class="form">${ff('ist', 'Gezählter Bestand', r.menge, 'number')}${ff('einheit', 'Einheit (z. B. Stk, Paar)', a.einheit)}${ff('datum', 'Datum', new Date().toISOString().slice(0, 10), 'date')}</div><p class="hint">Aktuell im System: ${r.menge}. Die Differenz wird als Inventur zum Durchschnittspreis ${chf(r.preis)} gebucht.</p>`, null, (rv, v) => {
      a.einheit = v.einheit; const d = num(v.ist) - r.menge;
      if (isSet(v.ist) && Math.abs(d) > 1e-9) { const [saison, halbjahr] = matSaisonHJ(v.datum); D.matBuchungen.push({id: uid('m'), datum: v.datum, typ: 'korr', artikelId: id, menge: d, betrag: Math.round(d * r.preis * 20) / 20, teamId: '', positionId: '', saison, halbjahr, text: 'Inventur', beleg: '', gruppe: '', erfasstVon: src?.user || ''}); }
      persist(); render(); }); },
};
/* ---------- Quittung Materialabgabe: Ansicht, PDF und Mail an die Personen des Teams ---------- */
const matGruppe = gid => (D.matBuchungen || []).filter(x => x.gruppe === gid && x.typ === 'aus');
const matDarfMail = () => src?.kind === 'sb' && !src.vorschau && !istVorstand() && (['admin', 'sportchef'].includes(rolle()) || matChef());
async function matFotoUrl(path){
  if (!path || src?.kind !== 'sb' || !/\.(jpe?g|png|webp|gif)$/i.test(path)) return '';
  try { const j = await sbStorage('POST', `object/sign/belege/${path}`, JSON.stringify({expiresIn: 900}), {'Content-Type': 'application/json'}); return sbCfg().url + '/storage/v1' + j.signedURL; } catch(e){ return ''; }
}
function matTeamStaff(saisonId, tid){
  const s = D.saisons.find(x => x.id === saisonId), ids = new Set((s?.zuordnungen || []).filter(z => z.teamId === tid && z.personId).map(z => z.personId));
  const namen = [...ids].map(id => idx.p[id]).filter(Boolean).map(pname);
  return namen.length ? namen : [...new Set((src?.besetzung || []).filter(b => b.saisonId === saisonId && b.teamId === tid && b.personId).map(b => `${b.vorname || ''} ${b.nachname || ''}`.trim()))];
}
const matVonName = mail => { const m = String(mail || '').toLowerCase().trim(); if (!m) return ''; const p = D.personen.find(x => String(x.email || '').toLowerCase() === m); return p ? pname(p) : String(mail || '').split('@')[0]; };
function matQuittungDaten(gid){
  const bs = matGruppe(gid); if (!bs.length) return null;
  const b0 = bs[0], t = idx.t[b0.teamId], pos = D.budgetPositionen.find(p => p.id === b0.positionId), sname = D.saisons.find(x => x.id === b0.saison)?.name || b0.saison;
  const zeilen = bs.map(x => { const a = matArt(x.artikelId); return {name: a?.name || x.artikelId, einheit: a?.einheit || '', menge: num(x.menge), preis: num(x.menge) ? num(x.betrag) / num(x.menge) : 0, betrag: num(x.betrag)}; });
  return {gid, b0, t, team: t?.name || b0.teamId, pos: pos?.name || b0.positionId || 'Material', sname, zeilen, total: zeilen.reduce((a, z) => a + z.betrag, 0), gratis: bs.some(x => x.gratis), datum: b0.datum ? new Date(b0.datum).toLocaleDateString('de-CH') : '', von: matVonName(b0.erfasstVon), staff: matTeamStaff(b0.saison, b0.teamId)};
}
function matQuittungHTML(q, foto){
  const v = D.verein;
  return `<div class="beleg fcfdoc">
    ${docKopf('Quittung', 'Materialabgabe', `<span class="dlab">an ${esc(q.team)}</span> · ${esc(q.sname)}${HJ[q.b0.halbjahr] ? ' · ' + esc(HJ[q.b0.halbjahr]) : ''}`, `Quittung <b>${esc(q.gid)}</b><br>Datum ${esc(q.datum)}`)}
    <table><thead><tr><th>Artikel</th><th style="text-align:right">Menge</th><th style="text-align:right">Ø Preis</th><th style="text-align:right">CHF</th></tr></thead><tbody>
      ${q.zeilen.map(z => `<tr><td>${esc(z.name)}</td><td style="text-align:right">${z.menge}${z.einheit ? ' ' + esc(z.einheit) : ''}</td><td style="text-align:right">${chf(z.preis)}</td><td style="text-align:right">${chf(z.betrag)}</td></tr>`).join('')}</tbody></table>
    <table class="tot" style="width:70%;margin-left:auto"><tbody><tr class="net"><td>Total Warenwert</td><td style="text-align:right">${chf(q.total)}</td></tr>
      <tr><td colspan="2" style="text-align:right;color:#555">${q.gratis ? 'Umlagerung / Schenkung: belastet das Teambudget nicht' : `belastet das Teambudget «${esc(q.pos)}»`}</td></tr></tbody></table>
    <p>${q.b0.text ? `Bemerkung: <b>${esc(q.b0.text)}</b><br>` : ''}Abgegeben von: <b>${esc(q.von)}</b>${q.staff.length ? `<br>Team-Staff: ${esc(q.staff.join(', '))}` : ''}</p>
    ${foto ? `<div style="margin-top:12px"><div style="font-size:9pt;color:#555;margin-bottom:4px">Foto der Abgabe</div><img src="${esc(foto)}" alt="" style="max-width:100%;max-height:120mm;border:1px solid #ccc;border-radius:4px"></div>` : ''}
    <p style="margin-top:22px;color:#555">Material erhalten (Team): ______________________________</p></div>`;
}
async function matQuittung(gid){
  const q = matQuittungDaten(gid); if (!q) return toast('Abgabe nicht gefunden');
  const foto = await matFotoUrl(q.b0.beleg), html = matQuittungHTML(q, foto), mail = matDarfMail();
  dialog('Quittung Materialabgabe', `<div class="mq"><p style="margin:0 0 8px"><b>${esc(q.team)}</b> · ${esc(q.datum)}${q.gratis ? ' · <span class="tag">Umlagerung / Schenkung</span>' : ''}</p>
    <div class="tw"><table><thead><tr><th class="ns">Artikel</th><th class="ns n">Menge</th><th class="ns n">CHF</th></tr></thead><tbody>${q.zeilen.map(z => `<tr><td>${esc(z.name)}</td><td class="n">${z.menge}${z.einheit ? ' ' + esc(z.einheit) : ''}</td><td class="n">${chf(z.betrag)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td></td><td class="n"><b>${chf(q.total)}</b></td></tr></tbody></table></div>
    <p class="hint" style="margin:8px 0 0">${q.gratis ? 'Belastet das Teambudget nicht.' : `Belastet das Teambudget «${esc(q.pos)}».`}${q.b0.text ? ` Bemerkung: ${esc(q.b0.text)}.` : ''} Abgegeben von ${esc(q.von)}.</p>
    ${foto ? `<img src="${esc(foto)}" alt="Foto der Abgabe" class="mqfoto">` : q.b0.beleg ? `<p class="hint">📎 <a data-act="spBeleg" data-id="${esc(q.b0.beleg)}" style="cursor:pointer">Beleg öffnen</a></p>` : '<p class="hint">Kein Foto erfasst.</p>'}
    ${mail ? `<p class="hint" style="margin-top:10px">«✉ An Trainer senden» schickt die Quittung als PDF mit allen Angaben an alle Personen von ${esc(q.team)} mit App-Zugang${q.staff.length ? ` (${esc(q.staff.join(', '))})` : ''}. Du bekommst eine Kopie.</p>` : ''}</div>`,
    `<button class="btn" value="cancel">Schliessen</button><button class="btn" value="pdf">📄 PDF</button>${mail ? '<button class="btn pri" value="mail">✉ An Trainer senden</button>' : ''}`,
    rv => { if (rv === 'pdf') pdfZeigen(html, `Quittung_Material_${q.b0.datum}_${q.team}`); if (rv === 'mail') matQuittungSenden(q, html); });
}
async function matQuittungSenden(q, html){
  if (!matDarfMail()) return toast('Senden ist hier nicht möglich');
  toast('Quittung wird erstellt …');
  let pdf = ''; try { const b = await pdfAusHTML(html); pdf = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.readAsDataURL(b); }); } catch(e){ return toast('PDF nicht möglich: ' + e.message); }
  for (let i = 0; i < 40 && (saving || dirty); i++) await new Promise(ok => setTimeout(ok, 250));
  toast('Mail wird verschickt …');
  let j = await mailSenden('material_abgabe', {gruppe: q.gid, pdf, absender: pname(idx.p[src.personId]) || src.user});
  if (j.status === 404) { await new Promise(ok => setTimeout(ok, 1500)); j = await mailSenden('material_abgabe', {gruppe: q.gid, pdf, absender: pname(idx.p[src.personId]) || src.user}); }
  toast(j.ok ? `Quittung an ${j.anzahl || 'die'} Person${j.anzahl === 1 ? '' : 'en'} von ${q.team} gesendet` : 'Nicht gesendet: ' + (j.error || 'Fehler'));
}
/* ---------- Trainer-Ausstattung: Sets und Gutscheine mit Einmalcode ----------
   Sportchef weist ein Set einem Trainer und Team zu → Gutschein (Code FCF-<CC-ID>-<JJMMTT>-<4 Zufallszeichen>), Belastung Position «ausstattung» des Teams.
   Mail an Trainer + Shop über das Mailprogramm (mailto). Shop prüft und löst per QR-Link (?gs=CODE) nach Anmeldung ein (Rolle 'shop', Funktionen gutschein_pruefen/gutschein_einloesen). */
const GS_STATUS = {versendet: ['versendet', 'eins'], eingeloest: ['eingelöst', 'pau'], storniert: ['storniert', ''], abgelaufen: ['abgelaufen', 'red']};
const SG_SET = 'schuh', SG_POS = 'schuhgeld';   // Schuhgeld für Spieler: gleiche Tabelle und gleicher Ablauf, eigene Budgetposition
const GS_POS = 'ausstattung', GS_SHOP_DEFAULT = 'joel.ruh@gmail.com';
const heuteISO = () => new Date().toISOString().slice(0, 10);
const gsStatus = g => g.status === 'versendet' && g.gueltigBis && g.gueltigBis < heuteISO() ? 'abgelaufen' : (g.status || 'versendet');
const gsBelastung = g => { const st = gsStatus(g); return st === 'versendet' ? num(g.betrag) : st === 'eingeloest' ? (isSet(g.betragEff) ? num(g.betragEff) : num(g.betrag)) : 0; };
const gsBis = sid => `${+String(sid).slice(0, 4) + 1}-06-30`;
const gsShopMail = () => D.einstellungen.shopEmail || GS_SHOP_DEFAULT;
const gsSet = id => (D.ausSets || []).find(x => x.id === id) || (id === LG_SET ? {id: LG_SET, name: 'Ausrüstungsgutschein (Lohnanteil)', inhalt: 'Nur für Arbeitsmittel, die du für deine Funktion im Verein brauchst (z. B. Trainerkleider, Schuhe, Material). Kein Bargeld, keine Rückgabe gegen Geld.', betrag: 0, link: '', aktiv: false} : id === SG_SET ? {id: SG_SET, name: 'Schuhgeld', inhalt: 'Fussballschuhe nach Wahl, kein Bargeld', betrag: 0, link: '', aktiv: false} : null);
/* Name auf dem Gutschein: Staff aus den Personen, Spieler aus dem Gutschein selbst (sie sind keine Personen im Staff) */
const gsName = g => g.setId === SG_SET ? g.empfaenger || '' : pname(idx.p[g.personId]);
const gsLink = code => `${location.origin}${location.pathname}?gs=${encodeURIComponent(code)}`;
const gsTitel = g => g?.setId === LG_SET ? 'Ausrüstungsgutschein' : g?.setId === SG_SET ? 'Gutschein Schuhgeld' : 'Gutschein Trainer-Ausstattung';
const gsUntertitel = (g, set) => g?.setId === LG_SET ? 'Für Arbeitsmittel · Teil deiner Entschädigung' : g?.setId === SG_SET ? 'Für Spielerinnen und Spieler' : (set?.name || '');
const gsDatum = d => d ? new Date(String(d).slice(0, 10)).toLocaleDateString('de-CH') : '';
function gsCode(p){
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', alle = new Set(D.saisons.flatMap(s => (s.gutscheine || []).map(g => g.code)));
  const id = String(p?.ccId || '').replace(/\D/g, '') || String(p?.id || 'X').replace(/[^A-Za-z0-9]/g, '').toUpperCase(), d = heuteISO().replace(/-/g, '').slice(2);
  for (;;) { const r = crypto.getRandomValues(new Uint8Array(4)), c = `FCF-${id}-${d}-${[...r].map(x => abc[x % abc.length]).join('')}`; if (!alle.has(c)) return c; }
}
const gsTeamIst = (s, tid, hj) => (s.gutscheine || []).filter(g => g.teamId === tid && g.setId !== LG_SET && gsBelastung(g) > 0).map(g => ({id: g.id, datum: String(g.erstelltAm || '').slice(0, 10), halbjahr: matSaisonHJ(String(g.erstelltAm || heuteISO()).slice(0, 10))[1], positionId: g.setId === SG_SET ? SG_POS : GS_POS, betrag: gsBelastung(g), text: `Gutschein ${gsSet(g.setId)?.name || ''} · ${gsName(g)}`, gs: 1})).filter(x => !hj || x.halbjahr === hj);
let gsQRLib = null;
function gsQR(text){
  gsQRLib ||= new Promise((ok, err) => { if (window.qrcode) return ok(); const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; sc.onload = ok; sc.onerror = () => { gsQRLib = null; err(new Error('QR-Code konnte nicht geladen werden')); }; document.head.appendChild(sc); });
  return gsQRLib.then(() => { const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({cellSize: 5, margin: 2, scalable: true}); });
}
/* Gutschein als PDF (A5 quer) mit jsPDF, QR als Bild; Vorschau im Dialog mit Download */
let gsPdfLib = null, gsLogo = null;
function gsLadeJs(url, test){ return new Promise((ok, err) => { if (test()) return ok(); const sc = document.createElement('script'); sc.src = url; sc.onload = ok; sc.onerror = () => err(new Error('Bibliothek konnte nicht geladen werden (Internet?)')); document.head.appendChild(sc); }); }
const gsUrl = u => !u ? '' : /^https?:\/\//.test(u) ? u : 'https://' + u;
const gsHost = u => { try { return new URL(gsUrl(u)).hostname.replace(/^www\./, ''); } catch(e){ return u; } };
async function gsPDF(g){
  gsPdfLib ||= gsLadeJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', () => window.jspdf).catch(e => { gsPdfLib = null; throw e; });
  await gsPdfLib;
  const set = gsSet(g.setId) || {}, doc = new window.jspdf.jsPDF({orientation: 'landscape', unit: 'mm', format: 'a5'});
  const rot = [200, 16, 46], W = 210, H = 148;
  // Kopf wie die anderen Belege: hellgraues Band, Logo, «GUTSCHEIN» dünn kursiv, Titel rot fett kursiv, Betrag in rotem Feld
  doc.setFillColor(246, 246, 246); doc.rect(0, 0, W, 40, 'F');
  try { gsLogo ||= await fetch('logo.png').then(r => r.ok ? r.blob() : Promise.reject()).then(b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); })); doc.addImage(gsLogo, 'PNG', 14, 8, 19, 23); } catch(e){ gsLogo = null; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); const betragTxt = `CHF ${chf(g.betrag)}`, betragW = doc.getTextWidth(betragTxt) + 10;
  doc.setFillColor(208, 49, 45); doc.rect(W - 14 - betragW, 11, betragW, 15, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bolditalic'); doc.text(betragTxt, W - 14 - betragW / 2, 21.2, {align: 'center'});
  doc.setFont('helvetica', 'oblique'); doc.setFontSize(12); doc.setTextColor(34); doc.setCharSpace(0.6); doc.text('GUTSCHEIN', 38, 15); doc.setCharSpace(0);
  doc.setFont('helvetica', 'bolditalic'); doc.setTextColor(208, 49, 45); const tt = String(gsTitel(g)).toUpperCase();
  let fs = 18; doc.setFontSize(fs); while (fs > 11 && doc.getTextWidth(tt) > W - 14 - betragW - 6 - 40) doc.setFontSize(--fs);   // Titel darf den Betrag nicht überlappen
  doc.text(tt, 40, 24);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(80); doc.text(gsUntertitel(g, set), 40, 31);
  try { await gsQR(gsLink(g.code)); const q = window.qrcode(0, 'M'); q.addData(gsLink(g.code)); q.make(); const n = q.getModuleCount(), z = 44 / n; doc.setFillColor(0, 0, 0);
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) doc.rect(16 + k * z, 46 + r * z, z + 0.02, z + 0.02, 'F'); } catch(e){ doc.setFontSize(8); doc.text('QR nicht verfügbar', 20, 66); }
  const zeilen = [['Für', gsName(g)], ['Team', tname(g.teamId)], ['Inhalt', set.inhalt || ''], ['Gültig bis', gsDatum(g.gueltigBis)]].filter(z => z[1]);
  let y = 53; doc.setFontSize(10.5);
  zeilen.forEach(([l, v]) => { doc.setTextColor(110); doc.text(l, 70, y); doc.setTextColor(17); const t = doc.splitTextToSize(String(v), W - 16 - 96); doc.setFont('helvetica', l === 'Für' ? 'bold' : 'normal'); doc.text(t, 96, y); doc.setFont('helvetica', 'normal'); y += 6.5 * t.length; });
  if (set.link) { const shopTxt = `${g.setId === SG_SET ? 'Zum Shop' : 'Zum Set im Shop'} (${gsHost(set.link)})`; doc.setTextColor(110); doc.text('Shop', 70, y); doc.setTextColor(0, 87, 184); doc.textWithLink(shopTxt, 96, y, {url: gsUrl(set.link)}); const tw = doc.getTextWidth(shopTxt); doc.setDrawColor(0, 87, 184); doc.setLineWidth(0.2); doc.line(96, y + 0.8, 96 + tw, y + 0.8); }
  doc.setFontSize(8.5); doc.setTextColor(110); doc.text('Code', 16, 100);
  doc.setFont('courier', 'bold'); doc.setFontSize(18); doc.setTextColor(17); doc.text(g.code, 16, 108);
  doc.setFillColor(243, 201, 204); doc.rect(14, 113, W - 28, 13, 'F');
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(40);
  doc.text(doc.splitTextToSize('Nur einmal einlösbar, höchstens bis zum Betrag oben. Grössen wählst du im Shop. Der Shop scannt den QR-Code, prüft den Gutschein und markiert ihn als bezogen. Rechnung an den Verein.', W - 34), 17, 118);
  doc.setTextColor(142, 30, 27); doc.textWithLink('Gutschein online prüfen (für den Shop)', 16, 134, {url: gsLink(g.code)});
  return doc.output('blob');
}
async function gsPdfVorschau(g){
  let blob; try { blob = await gsPDF(g); } catch(e){ return toast(e.message); }
  const url = URL.createObjectURL(blob), name = `Gutschein_${g.code}.pdf`;
  dialog(`Gutschein ${g.code}`, `<style>.gsprev td{border:0!important;background:none!important;padding:3px 12px 3px 0!important;color:inherit;vertical-align:top;word-break:break-word}.gsprev table{width:auto!important;min-width:0!important}</style><div class="gsprev" style="background:#e9ebef;padding:14px;border-radius:8px;color:#111">${await gsGutscheinHTML(g).then(x => x.replace('max-width:640px;margin:0 auto;', 'max-width:640px;margin:0 auto;background:#fff;'))}</div>`,
    `<button class="btn" value="cancel">Schliessen</button><a class="btn" href="${url}" target="_blank" rel="noopener" style="text-decoration:none;color:var(--text)">PDF öffnen</a><a class="btn pri" href="${url}" download="${esc(name)}" style="text-decoration:none">PDF herunterladen</a>`);
  const dlg = $('#dlg'), alt = dlg.onclose; dlg.onclose = () => { alt?.(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
}
async function gsGutscheinHTML(g){
  const set = gsSet(g.setId) || {}, qr = await gsQR(gsLink(g.code)).catch(() => '');
  return `<div style="font-family:Inter,system-ui,sans-serif;max-width:640px;margin:0 auto;border:2px solid #c8102e;border-radius:12px;padding:28px;color:#111">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px"><div style="display:flex;gap:16px;align-items:center"><img src="logo.png" alt="" style="height:76px;width:auto"><div><div style="font-size:13px;color:#c8102e;font-weight:700;letter-spacing:.06em">${esc(D.verein.name || 'FC Frauenfeld')}</div><h1 style="margin:4px 0 2px;font-size:26px">${esc(gsTitel(g))}</h1><div style="color:#555">${esc(gsUntertitel(g, set))}</div></div></div><div style="font-size:30px;font-weight:700;white-space:nowrap">CHF ${chf(g.betrag)}</div></div>
    <div style="display:flex;gap:24px;margin-top:22px;align-items:center"><div style="width:170px;height:170px;flex:none">${qr || '<div style="border:1px dashed #999;height:100%;display:flex;align-items:center;justify-content:center;font-size:12px;color:#777;text-align:center">QR nicht verfügbar,<br>Code eingeben</div>'}</div>
      <table style="font-size:14px;border-collapse:collapse"><tr><td style="color:#666;padding:3px 12px 3px 0">Für</td><td><b>${esc(gsName(g))}</b></td></tr><tr><td style="color:#666;padding:3px 12px 3px 0">Team</td><td>${esc(tname(g.teamId))}</td></tr>
      ${set.inhalt ? `<tr><td style="color:#666;padding:3px 12px 3px 0;vertical-align:top">Inhalt</td><td>${esc(set.inhalt)}</td></tr>` : ''}<tr><td style="color:#666;padding:3px 12px 3px 0">Gültig bis</td><td>${esc(gsDatum(g.gueltigBis))}</td></tr>
      ${set.link ? `<tr><td style="color:#666;padding:3px 12px 3px 0">Shop</td><td><a href="${esc(gsUrl(set.link))}" target="_blank" rel="noopener" style="color:#0057b8">${g.setId === SG_SET ? 'Zum Shop' : 'Zum Set im Shop'} (${esc(gsHost(set.link))})</a></td></tr>` : ''}</table></div>
    <div style="margin-top:22px;font-size:12px;color:#666">Code</div><div style="font-family:ui-monospace,Menlo,monospace;font-size:24px;font-weight:700;letter-spacing:.06em">${esc(g.code)}</div>
    <p style="font-size:12px;color:#555;margin-top:18px">Nur einmal einlösbar, höchstens bis zum Betrag oben. Grössen wählst du im Shop. Der Shop scannt den QR-Code, prüft den Gutschein und markiert ihn als bezogen. Rechnung an den Verein.<br><a href="${esc(gsLink(g.code))}" style="color:#0057b8">Gutschein online prüfen (für den Shop)</a></p></div>`;
}
/* Allgemeiner Mailversand über die Supabase-Funktion «mail» (Typen: test, gutschein, …). Liefert {ok} oder {error}. */
async function mailSenden(typ, daten = {}){
  try { const c = sbCfg(), t = await sbToken(); const r = await fetch(`${c.url}/functions/v1/mail`, {method: 'POST', headers: {apikey: c.key, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json'}, body: JSON.stringify({typ, ...daten})});
    const j = await r.json().catch(() => ({})); return r.ok ? {ok: true, ...j} : {ok: false, status: r.status, error: j.error || r.statusText, gespeichert: !!j.gespeichert}; }
  catch(e){ return {ok: false, error: e.message}; }
}

/* Nach dem Speichern eine Mail im Hintergrund schicken (nur Supabase, nicht in der Vorschau) */
async function speichernAbwarten(){ clearTimeout(saveTimer); for (let i = 0; i < 60 && (saving || dirty); i++) { if (!saving && dirty) await saveAll(); else await new Promise(r => setTimeout(r, 250)); } return !conflict; }
async function mailNachher(typ, daten, okText){
  if (src?.kind !== 'sb' || src.vorschau) return;
  if (!await speichernAbwarten()) return;
  const j = await mailSenden(typ, {absender: pname(idx.p[src.personId]) || src.user, ...daten});
  if (j.ok && !j.uebersprungen) toast(okText); else if (!j.ok && j.status !== 503) toast('Mail nicht gesendet: ' + j.error);
}
async function spesenErinnerung(tids){
  const s = S(), hj = ui.hj || 'H1', offen = spMeineTeams(s).filter(t => spStatus(s, t.id, hj) === 'offen' && (!Array.isArray(tids) || tids.includes(t.id)));
  if (!offen.length) return toast('Alle Teams haben eingereicht');
  if (!await frage(`Erinnerung «Spesen einreichen» an die Trainer von ${offen.length} ${offen.length === 1 ? 'Team' : 'Teams'} schicken (${HJ[hj]})? Teams, die schon eingereicht haben, bekommen nichts.`, 'Senden')) return;
  let n = 0, f = 0;
  for (const [i, t] of offen.entries()) { toast(`Sende ${i + 1} von ${offen.length} …`); const j = await mailSenden('spesen_erinnerung', {saisonId: s.id, teamId: t.id, halbjahr: hj, absender: pname(idx.p[src.personId]) || src.user}); if (j.ok && !j.uebersprungen) n++; else if (!j.ok) { f++; if ([401, 403, 503].includes(j.status)) { toast('Fehler: ' + j.error); return; } } }
  toast(`${n} Erinnerungen gesendet${f ? `, ${f} Fehler` : ''}`);
}
async function belegInfo(pids, nochmals){
  const s = S(), hj = ui.hj; let n = 0, u = 0, f = 0;
  for (const [i, pid] of pids.entries()) { toast(`Sende ${i + 1} von ${pids.length} …`); const j = await mailSenden('beleg_info', {personId: pid, saisonId: s.id, halbjahr: hj, netto: abrechnung(s, pid, hj).netto, fehlerAn: belegFehlerAn(s, abrechnung(s, pid, hj), idx.p[pid], `${s.id}-${hj}-${pid}`, hj).map(({wer, name, mail}) => ({wer, name, mail})), nochmals: !!nochmals, absender: pname(idx.p[src.personId]) || src.user});
    if (j.ok && j.uebersprungen) u++; else if (j.ok) n++; else { f++; if ([401, 403, 503].includes(j.status)) { toast('Fehler: ' + j.error); return; } } }
  toast(`${n} informiert${u ? `, ${u} hatten die Info schon` : ''}${f ? `, ${f} ohne E-Mail oder Fehler` : ''}`);
}
