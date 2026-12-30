"use strict";
if (window.FCF_STOPP) throw new Error('App nicht vollständig geladen');
/* Importe › Alles aus Club Corner holen (Admin): ein Lesezeichen holt neue und geänderte Fotos als ZIP, hier hochladen.
   Übernommen werden nur Fotos von Personen in «mitglieder» (Name + Geburtsdatum), die übrigen werden nur angezeigt. */
function mgImportCard(){
  const r = ui.mgZipErg, zt = z => new Date(z).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'});
  return `<h2>Alles aus Club Corner holen <small>3 CSV-Exporte und neue oder geänderte Fotos mit einem Lesezeichen</small></h2>
    <ol class="hint" style="margin:0 0 10px;padding-left:18px"><li>Einmalig: den Knopf «📦 FCF: Club Corner holen» in die Lesezeichenleiste ziehen (ein altes FCF-Lesezeichen löschen).</li>
      <li>«1 · Club Corner öffnen» öffnet Club Corner in einem neuen Tab. Dort das Lesezeichen in der Leiste klicken (direkt in Club Corner reicht ein Klick). Es holt mit deinem Login die CSV-Exporte Mitgliederverzeichnis, Trainer und Funktionäre und alle Fotos, die seit dem letzten Lauf neu oder geändert sind, und speichert alles als ein ZIP in die Downloads. Es schickt nichts weg.</li>
      <li>Zuerst oben mit 🔒 freischalten, dann hier «ZIP hochladen». Die CSV erscheinen oben im Club Corner Import zum Abgleich wie bisher. Fotos werden nur für Mitglieder übernommen (Name und Geburtsdatum wie im Export), alle anderen nur angezeigt. Fotos von neuen Mitgliedern ordnet die App nach «Übernehmen» im Import zu.</li></ol>
    <div class="toolbar" style="margin:0"><a class="btn pri" style="text-decoration:none" href="${MG_CC}" target="_blank" rel="noopener">1 · Club Corner öffnen ↗</a><a class="btn" style="text-decoration:none" href="${esc(MG_LESEZEICHEN_ZIP)}" onclick="event.preventDefault();toast('In die Lesezeichenleiste ziehen, nicht klicken')" draggable="true">📦 FCF: Club Corner holen</a>
      <label class="btn pri" style="cursor:pointer">3 · ZIP hochladen<input type="file" accept=".zip,application/zip" data-mgzip hidden></label>${ui.mgLauf ? `<span class="tag red">Foto ${ui.mgLauf.i} von ${ui.mgLauf.n} …</span>` : ''}</div>
    ${r ? `<div class="notice ok" style="margin-top:12px"><b>Letzter Upload ${esc(zt(r.zeit))}:</b> ${r.csv ? `${r.csv} CSV an den Import oben, ` : ''}${r.n} Fotos im ZIP, <b>${r.ok} gespeichert</b>, ${r.gleich} schon aktuell${r.fehlt.length ? `, ${r.fehlt.length} nicht übernommen (nicht in der Mitgliederliste)` : ''}${r.fehler ? `, ${r.fehler} mit Fehler` : ''}.</div>
      ${r.fehlt.length ? `<details style="margin-top:8px"><summary class="hint" style="cursor:pointer">Nicht übernommen (${r.fehlt.length}), nur zur Info</summary><div class="hint" style="margin-top:6px;columns:2">${r.fehlt.map(x => `<div>${esc(x)}</div>`).join('')}</div></details>` : ''}` : ''}`;
}

function mgDetail(m, basis){
  mgUrls([m]); const p = mgPerson(m), g = mgGrund(m, basis);
  const z = (l, v) => `<span class="muted">${l}</span><span>${v}</span>`;
  return `<div style="margin:-6px 0 12px"><a data-act="mgZurueck">‹ Alle Mitglieder</a></div>
  <div class="mgdet"><div class="card" style="text-align:center"><div style="display:flex;justify-content:center;margin:4px 0 10px">${mgBild(m, 150)}</div>
    <div class="hint">${m.foto ? `Foto vom ${esc(new Date(m.fotoAm).toLocaleDateString('de-CH'))}${m.fotoVon ? ' · ' + esc(String(m.fotoVon).split('@')[0]) : ''}` : 'Noch kein Foto'}${g ? `<br><span class="tag red">${esc(g)}</span>` : mgNurApp(m) ? '<br><span class="tag eins" title="Verschwindet, sobald das neue Foto aus Club Corner geholt ist">Club Corner noch nicht abgeglichen</span>' : ''}</div>
    <div class="toolbar" style="justify-content:center;margin-top:10px;flex-wrap:wrap"><button class="btn pri" data-act="mgFotoNeu" data-id="${esc(m.ccId)}">Foto ändern</button>${m.foto ? `<button class="btn sm ghost" data-act="mgFotoWeg" data-id="${esc(m.ccId)}">Löschen</button>` : ''}</div></div>
  <div><div class="card"><h3 style="margin:0 0 10px;font-size:15px">Stammdaten</h3><div class="mgkv">
    ${z('PersonID', esc(m.ccId))}${z('Geburtsdatum', esc(mgGebTxt(m.geburtstag)))}${z('Rollen', mgRollen(m).map(([t, c]) => `<span class="tag ${c}">${t}</span>`).join(' ') || '–')}${z('Teams in Club Corner', esc((m.teams || []).join(', ') || '–'))}${z('Spielt anderswo', anderswo(m) ? anderswoTag(m.ccId, anderswo(m)) : anderswoKnopf(m.ccId) || '–')}${m.smId ? z('Sportmember-ID', esc(m.smId)) : ''}
    ${z('Im Export', m.aktiv ? `ja, zuletzt ${m.zuletztImport ? esc(new Date(m.zuletztImport).toLocaleDateString('de-CH')) : '–'}` : 'nicht mehr im letzten Export')}${z('Erstmals erfasst', esc(new Date(m.erstImport).toLocaleDateString('de-CH')))}
    ${m.spielerSeit ? z('Spieler aktiv seit', esc(new Date(m.spielerSeit).toLocaleDateString('de-CH'))) : ''}</div>
    <p class="hint" style="margin:10px 0 0">Name und Geburtsdatum kommen aus Club Corner und werden dort geändert.</p></div>
  <div class="card"><h3 style="margin:0 0 10px;font-size:15px">Wo die Person vorkommt</h3><div class="tw"><table><thead><tr><th class="ns">Bereich</th><th class="ns">Was</th></tr></thead><tbody>
    <tr><td>Club Corner</td><td>${mgRollen(m).map(([t]) => t).join(', ') || '–'}</td></tr>
    <tr><td>FCF Staff › Staff</td><td>${p ? `<a data-act="mgPerson" data-id="${esc(p.id)}">${esc(pname(p))} ›</a>` : '<span class="muted">keine Trainer- oder Funktionärsperson</span>'}</td></tr>
  </tbody></table></div></div></div></div>`;
}

V.mitglieder = () => {
  const top = pageTop('Mitglieder', ui.mgTab === 'beitraege', false, mgDarf() ? '<button class="btn sm" data-act="mgNeuLaden" title="Neu laden">↻</button>' : '');
  if (!mgDarf()) return top + '<div class="card empty">Nur für Admins und die Geschäftsstelle.</div>';
  if (!ui.mgRows) { mgLaden(); return top + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (ui.mgFehler) return top + `<div class="card empty">${esc(ui.mgFehler)}</div>`;
  const rows = ui.mgRows, basis = mgBasis(rows), akt = rows.filter(m => m.aktiv), holen = rows.filter(m => mgGrund(m, basis)).length;
  const m = ui.mgId && rows.find(x => String(x.ccId) === String(ui.mgId));
  if (m) return pageTop(`${esc(m.nachname)} ${esc(m.vorname)}`, false) + mgDetail(m, basis);
  const kpi = (l, v, s, cls = '') => `<div class="kpi"><div class="l">${l}</div><div class="v ${cls}">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
  const imp = rows.reduce((a, x) => x.zuletztImport > a ? x.zuletztImport : a, '');
  const mitF = akt.filter(x => x.foto).length, tab = ['holen', 'beitraege'].includes(ui.mgTab) ? ui.mgTab : 'liste';
  return top + `<div class="kpis">${kpi('Mitglieder', akt.length, imp ? 'Club Corner, Import ' + new Date(imp).toLocaleDateString('de-CH') : 'aus Club Corner')}${kpi('mit Foto', mitF, akt.length ? Math.round(mitF / akt.length * 100) + ' %' : '')}${kpi('Foto holen', holen, 'neu, neu Spieler oder neues Foto', holen ? 'red' : '')}</div>
    <div class="tabs" style="margin-bottom:12px"><a class="${tab === 'liste' ? 'on' : ''}" data-act="mgTab" data-id="liste">Alle Mitglieder</a><a class="${tab === 'holen' ? 'on' : ''}" data-act="mgTab" data-id="holen">📷 Foto holen${holen ? ` (${holen})` : ''}</a><a class="${tab === 'beitraege' ? 'on' : ''}" data-act="mgTab" data-id="beitraege">Beiträge</a></div>
    ${tab === 'beitraege' ? btReiter() : tab === 'holen' ? mgHolen(rows, basis) : mgListe(rows, basis)}`;
};
document.addEventListener('change', e => { const s = e.target.closest?.('select[data-mgf]'); if (s) { ui[s.dataset.mgf] = s.value; render(); } if (e.target.matches?.('input[data-mgalle]')) { ui.mgAlleOhne = e.target.checked; render(); } });
/* Neuanmeldung: Profilfoto direkt als Mitglieder-Foto übernehmen (Club-Corner-Nr. = PersonID) */
/* Zeile in «mitglieder» zur PersonID der Anmeldung, wird angelegt, wenn sie noch fehlt */
async function mgZeileAusAnm(a){
  const cc = String(a.ccNr || '').replace(/\s/g, ''), finde = () => ui.mgRows?.find(x => String(x.ccId) === cc);
  for (let i = 0; ui.mgLaedt && i < 100; i++) await new Promise(f => setTimeout(f, 100));   // mgLaden kehrt sofort zurück, wenn es schon läuft
  await mgLaden(true); if (ui.mgFehler || !ui.mgRows) throw new Error(ui.mgFehler || 'Mitgliederliste nicht geladen');
  if (!finde()) {
    const d = a.daten || {}, row = {ccId: cc, nachname: d.nachname || a.nachname || '', vorname: d.vorname || a.vorname || '', geburtstag: d.geburtsdatum || a.geburtsdatum || '', spieler: a.rolle === 'mitglied', trainer: a.rolle === 'trainer', funktionaer: a.rolle === 'funktionaer'};
    await sbUpsert('mitglieder', [row], ['ccId']); await mgLaden(true);
  }
  const m = finde(); if (!m) throw new Error('Mitglied nicht gefunden');
  if (!anmGleich(a, m) && ccNorm(m.nachname) !== ccNorm(a.daten?.nachname || a.nachname)) throw new Error(`die PersonID ${cc} gehört zu ${m.vorname} ${m.nachname}`);
  return m;
}
const anmFoto = a => (a.dateien || []).find(x => x.typ === 'foto');
async function anmFotoBlob(a){ const r = await fetch(await anmDateiUrl(anmFoto(a).pfad)); if (!r.ok) throw new Error('Foto nicht geladen'); return r.blob(); }
async function mgFotoAusAnm(a){
  if (!anmFoto(a) || !String(a.ccNr || '').trim()) return toast('Zuerst die Club-Corner-Nummer eintragen');
  try { const m = await mgZeileAusAnm(a); await mgFotoHoch(m, await anmFotoBlob(a)); ui.foRows = null; (ui.anmFotoSt ||= {})[anmFotoKey(a)] = {art: 'neu'}; toast('Foto übernommen'); anmDetail(a.id); }
  catch(e){ toast('Foto nicht übernommen: ' + e.message); }
}
/* Vor dem Löschen der Dateien: Profilfoto unter «Mitglieder» sichern. Ein Foto, das dort schon liegt, bleibt. '' = nichts zu sichern. */
async function mgFotoSichern(a){
  if (!anmFoto(a) || a.status === 'abgelehnt') return '';
  if (!String(a.ccNr || '').trim()) throw new Error('die PersonID fehlt noch');
  const m = await mgZeileAusAnm(a); if (m.foto) return 'da';
  await mgFotoHoch(m, await anmFotoBlob(a)); const fo = foM(m.ccId); if (fo) fo.foto = m.foto; else ui.foRows = null;
  return 'neu';
}
/* Foto von selber übernehmen, sobald die Angaben geprüft sind und die PersonID da ist. Eines nach dem anderen, pro Anmeldung und PersonID einmal. */
const anmFotoKey = a => `${a.id}|${String(a.ccNr || '').trim()}`;
function anmFotoAuto(l){
  if (!anmDarf() || src.mfaSperre) return;
  const st = ui.anmFotoSt ||= {}, dran = l.filter(a => !anmSp(a) && anmOffen(a) && anmFoto(a) && String(a.ccNr || '').trim() && a.checkliste?.geprueft && !st[anmFotoKey(a)]);
  dran.forEach(a => { const k = anmFotoKey(a); st[k] = {art: 'laeuft'};
    ui.anmFotoKette = (ui.anmFotoKette || Promise.resolve()).then(async () => {
      try { st[k] = {art: await mgFotoSichern(a)}; if (st[k].art === 'neu') toast(`Foto von ${a.vorname} ${a.nachname} übernommen`); }
      catch(e){ st[k] = {art: 'fehler', text: e.message}; }
      const el = $(`#dlg[open] [data-fotost="${CSS.escape(a.id)}"]`); if (el) el.innerHTML = anmFotoStand(a); }); });
}
function anmFotoStand(a){
  if (!anmFoto(a) || a.status === 'abgelehnt') return '';
  const x = ui.anmFotoSt?.[anmFotoKey(a)], anderes = ' <button type="button" class="btn sm" data-ab="mgfoto">Dieses Foto nehmen</button>';
  if (x?.art === 'neu') return '✓ Das Foto ist übernommen (Mitglieder und Person).';
  if (x?.art === 'da') return 'Von dieser Person gibt es schon ein Foto, es bleibt.' + anderes;
  if (x?.art === 'fehler') return `<span class="neg">Foto nicht übernommen: ${esc(x.text)}.</span>`;
  if (x?.art === 'laeuft') return 'Foto wird übernommen …';
  return 'Das Foto wird von selber übernommen, sobald «Angaben und Ausweis geprüft» abgehakt und die PersonID eingetragen ist.';
}

function render(){
  if (ANM !== null) return anmRender();
  const fragt = !!src && !!ui.ansFrage && !ui.mfa; document.documentElement.classList.toggle('ansfragt', fragt);
  aufZeigen(!fragt);
  if (fragt) { $('#main').className = ''; $('#main').innerHTML = ansFrageKarte(); return; }
  saveUi(); renderNav();
  const scroll = $('.tw')?.scrollTop;
  const ro = src?.kind === 'sb' && ((istTrainer() && !TRAINER_EDIT.includes(ui.view)));
  $('#main').classList.toggle('ro', ro); $('#main').classList.toggle('r-trainer', src?.kind === 'sb' && istTrainer()); $('#main').classList.toggle('r-sportchef', src?.kind === 'sb' && rolle() === 'sportchef'); $('#main').classList.toggle('r-vorstand', istVorstand());
  $('#main').innerHTML = !src ? (ui.mfa && sbSess ? mfaCard() : sbCfg() || ui.sbSetup ? sbLoginCard() : connectCard()) : ui.mfa ? mfaCard() : (conflict ? conflictCard() : '') + (src.mfaSperre && MFA_VIEWS.includes(ui.view) ? mfaSchloss() : '') + (src.vorschau ? vorschauBanner() : readOnly() ? '<div class="notice">Nur-Lesen-Modus: Änderungen werden nicht gespeichert. Zum Bearbeiten Chrome oder Edge verwenden.</div>' : '') + ansRahmen(() => (V[ui.view] || V.dashboard)());
  if (scroll) { const t = $('.tw'); if (t) t.scrollTop = scroll; }
  document.querySelectorAll('#main .tabs').forEach(t => { const a = t.querySelector('a.on'); if (a && t.scrollWidth > t.clientWidth) { const ra = a.getBoundingClientRect(), rt = t.getBoundingClientRect(); t.scrollLeft += ra.left - rt.left - (rt.width - ra.width) / 2; } });
  if (src?.kind === 'sb' && istAdmin() && ['einstellungen', 'importe', 'benutzer'].includes(ui.view)) { benutzerLaden(); mailLaden(); }
  ccStandBalken(); mailWarnung();
  if (ui.view === 'anmeldungen' && anmDarf()) anmLaden();
  if (ui.view === 'bewertung' && bwDarf()) bwLaden(ui.bwVorher !== 'bewertung'); ui.bwVorher = ui.view;
  if (ui.view === 'hilfe' && ui.hilfeQ && !ui.hilfeZiel) hilfeSuche(ui.hilfeQ);
  if (ui.hilfeZiel && src && !ui.mfa && D && ui.view === 'hilfe') { const z = ui.hilfeZiel; ui.hilfeZiel = null; const el = z !== '-' && document.getElementById('h-' + z);
    if (el) setTimeout(() => { el.scrollIntoView({block: 'start'}); el.classList.add('hblink'); setTimeout(() => el.classList.remove('hblink'), 2200); }, 60); }
}
document.addEventListener('click', e => { const d = document.querySelector('.tspick[open]'); if (d && !e.target.closest('.tspick')) { ui.tsPick = false; d.open = false; } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest?.('#mfaForm')) { e.preventDefault(); mfaVerify(); return; } if (e.key === 'Escape') { const d = document.querySelector('.tspick[open]'); if (d) { ui.tsPick = false; d.open = false; } } if (e.key === 'Enter' && e.target.dataset?.q === 'ts') { const a = document.querySelector('.tslist .tsitem'); if (a) a.click(); } });
/* Ganze Tabellenzeile klickbar: Klick neben den Link öffnet dasselbe wie der erste Link der Zeile */
const ZEILE_LINK = 'a[data-act]', ZEILE_EDIT = 'input:not([type=checkbox]),select,textarea';
document.addEventListener('click', e => {
  if (e.target.closest('a,button,input,select,textarea,label,[data-act],[data-psu]')) return;
  const tr = e.target.closest('#main table tbody tr'); if (!tr || tr.classList.contains('tgrp') || tr.querySelector(ZEILE_EDIT)) return;
  if (getSelection?.().toString()) return;   // Text markieren soll nichts öffnen
  tr.querySelector(ZEILE_LINK)?.click();
});
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, id = el.dataset.id;
  if (el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  if (el.closest('dialog') && !['beleg', 'treueCalc', 'hsDialog', 'hsTeilen', 'hsSichern'].includes(a)) return;
  const acts = {
    nav: () => { ui.view = el.dataset.v; ui.sheet = false; ui.taId = ''; if (ui.view === 'budgetlog') ui.blog = null; if (ui.view === 'budgetmatrix') { ui.bmTeam = ''; ui.bmZurueck = null; } render(); window.scrollTo(0, 0); },
    navRail: () => { const on = document.documentElement.classList.toggle('rail'); try { localStorage.setItem('fcf_nav_rail', on ? '1' : '0'); } catch(e){} $('#navtip').style.display = 'none'; renderNav(); },
    appMehr: () => { ui.sheet = !ui.sheet; renderAppNav(); },
    meldenDialog: () => meldenDialog(), ansDialog: () => ansDialog(), ansWaehlen: () => ansWaehlen(el.dataset.v),
    appUpdate: () => location.reload(),
    theme: () => { const h = document.documentElement, dunkel = h.dataset.theme === 'dark' || (!h.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); h.dataset.theme = dunkel ? 'light' : 'dark'; try { localStorage.setItem('fcf_theme', h.dataset.theme); } catch(e){} aufFarbe(); renderAppNav(); },
    spOpen: () => { trMit(id); ui.spTeam = id; if (ui.view === 'teamseite' && ['H1', 'H2'].includes(ui.tsMode)) ui.hj = ui.tsMode; if (ui.view !== 'spesen') ui.view = 'spesen'; render(); },
    spBeleg: () => spBelegOeffnen(id),
    ...Object.fromEntries(Object.entries(MAT_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(PT_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(PP_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(MH_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(BU_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(HP_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(SO_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(KX_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(MG_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(NL_ACTS).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(window.fcfBerichte?.acts || {}).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(TM_ACTS).map(([k, f]) => [k, () => f(id)])),
    mailTest: async () => { toast('Testmail wird verschickt …'); const j = await mailSenden('test'); toast(j.ok ? `Testmail an ${j.an || src.user} gesendet` : 'Fehler: ' + j.error); mailLaden(); },
    ...Object.fromEntries(Object.entries({...GS_ACTS, ...SG_ACTS, ...KG_ACTS}).map(([k, f]) => [k, () => f(id)])),
    ...Object.fromEntries(Object.entries(LG_ACTS).map(([k, f]) => [k, () => f(id, el)])),
    spDel: () => { const s = S(); s.ausgaben = (s.ausgaben || []).filter(a => a.id !== id); persist(); render(); },
    spEdit: () => { ui.spEdit = ui.spEdit === id ? null : id; render(); setTimeout(() => { const f = $('#spForm'); f?.scrollIntoView({block: 'nearest', behavior: 'smooth'}); f?.querySelector('[name=betrag]:not([hidden]),[name=anzahl]:not([hidden])')?.focus(); }, 30); },
    spEditAbbr: () => { ui.spEdit = null; render(); },
    spAdd: async () => { const f = $('#spForm'), g = n => f.querySelector(`[name=${n}]`), s = S(), tid = f.dataset.team, hj = f.dataset.hj, alt = f.dataset.edit ? (s.ausgaben || []).find(a => a.id === f.dataset.edit) : null;
      const art = g('art').value, wa = spWa({art}), c0 = spCalc(s, tid, hj);
      if (wa ? !(num(g('anzahl').value) > 0) : !isSet(g('betrag').value)) return toast(wa ? 'Anzahl Spiele fehlt' : 'Betrag fehlt');
      const bu = buAb(s) && art === 'busse', rgV = bu || spRgArt(s, art) && !!f.querySelector('[name=zahlweg][value=verein]')?.checked;
      if (bu && !g('text').value.trim()) return toast('Bitte eintragen, wofür die Busse ist');
      if (rgV && !bu && !g('absprache').value.trim()) return toast('Bitte eintragen, mit wem es abgesprochen ist');
      if (!rgV && !g('personId').value) return toast('Bitte wählen, wer Anrecht auf den Betrag hat');
      const nid = alt ? alt.id : uid('a'), file = g('beleg')?.files?.[0]; let beleg = alt?.beleg || '';
      const anz = wa ? Math.round(num(g('anzahl').value)) : '';
      let neu = {datum: g('datum').value, art, positionId: spArtDef(s, art)[2], text: g('text').value || (wa ? `Wäsche ${anz} ${anz === 1 ? 'Spiel' : 'Spiele'}` : ''), betrag: wa ? Math.round(anz * c0.satzW * 100) / 100 : num(g('betrag').value), beleg, personId: rgV ? '' : g('personId').value, anzahl: anz, ...(buAb(s) ? {zahlweg: rgV ? 'verein' : '', absprache: rgV && !bu ? g('absprache').value.trim() : '', ...(bu ? {} : {weiter: '', weiterAn: ''})} : {})};
      if (bu && num(alt?.weiter) > neu.betrag) return toast(`Davon sind schon CHF ${chf(alt.weiter)} weiterverrechnet`);
      if (tkNeu(s)) {   // Obergrenze Teamkasse und Wäsche
        await bkLaden(s); const k = tkKuerzen(s, tid, neu, c0.satzW, nid);
        if (!k.x) return hinweis(art === 'waesche' ? 'Das Maximum für die Wäsche ist erreicht. Weitere Wäschen kannst du als «Zusätzliche Wäsche» aus der Teamkasse bezahlen.' : wa && k.rest > 0 ? `In der Teamkasse sind nur noch CHF ${chf(k.rest)} frei. Das reicht nicht für eine Wäsche.` : 'Die Teamkasse ist aufgebraucht. Mehr kann der Verein in dieser Saison nicht bezahlen.');
        if (k.gekuerzt && !await frage(art === 'waesche' ? `Bis zum Maximum sind noch ${k.x.anzahl} ${k.x.anzahl === 1 ? 'Wäsche' : 'Wäschen'} frei. ${k.x.anzahl} statt ${anz} speichern? Weitere kannst du als «Zusätzliche Wäsche» aus der Teamkasse bezahlen.` : `In der Teamkasse sind noch CHF ${chf(k.rest)} frei. Von CHF ${chf(neu.betrag)} werden CHF ${chf(k.x.betrag)} ausbezahlt, den Rest bezahlt das Team.`, `Mit CHF ${chf(k.x.betrag)} speichern`)) return;
        neu = k.x;
      }
      if (file) { if (file.size > 10485760) return toast('Beleg ist grösser als 10 MB'); const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, ''); beleg = alt ? `${s.id}/${tid}/${nid}_${Date.now().toString(36)}.${ext}` : `${s.id}/${tid}/${nid}.${ext}`;
        try { toast('Beleg wird hochgeladen …'); await spUpload(beleg, file); } catch(e){ return toast('Upload fehlgeschlagen: ' + e.message); } }
      neu.beleg = beleg;
      if (alt) { const geaendert = Object.keys(neu).some(k => String(neu[k] ?? '') !== String(alt[k] ?? '')); Object.assign(alt, neu); if (geaendert) alt.pruefung = null; ui.spEdit = null; toast(geaendert ? 'Eintrag geändert' : 'Keine Änderung'); }   // jede Änderung: Leitung prüft neu
      else (s.ausgaben ||= []).push({id: nid, teamId: tid, halbjahr: hj, erfasstVon: src?.user || '', ...neu});
      persist(); render();
      if (tkNeu(s) && SP_EIGEN.includes(art) && !(bu && !num((s.teamBudget[tid] || {}).bussen))) { const c1 = spCalc(s, tid, hj), d = num(c1.perArt[art]) - num(c1.budget[art]); if (d > 0.04) hinweis(`${spArtDef(s, art)[1]}: Das Budget ist um CHF ${chf(d)} überschritten. Der Eintrag ist gespeichert, der Bereich sieht das beim Prüfen.`); } },
    spImport: () => spImportStart(),
    painDatei: () => painDialog(),
    lwDatei: () => lwDialog(),
    zipDatei: () => zipDialog(),
    ntImport: () => ntImport(),
    ntAnteilAlle: async () => { const s = S(), hj = ui.hj, l = ntPersonen(s, hj).filter(x => x.st === 'erfasst'); if (!l.length) return;
      const f = ntFixAnteil(); if (!await frage(`Spesenanteil bei ${l.length} erfassten Personen neu berechnen (${f === null ? 'nach Funktion' : Math.round(f * 100) + ' % vom Brutto'})? Der AHV-Abzug bleibt wie eingetragen.`, 'Neu berechnen')) return;
      l.forEach(x => { x.b.spesen = r05(num(x.b.brutto) * x.anteil); }); persist(); render(); toast('Spesenanteil neu berechnet'); },
    ntPerson: () => ntPersonDialog(),
    ntGeplant: () => { const s = S(), r = ntPersonen(s, ui.hj).find(x => x.p.id === id); if (r?.plan) { ntSetzen(s, ui.hj, id, {brutto: r.plan}); persist(); render(); } },
    ntInaktiv: () => { ntSetzen(S(), ui.hj, id, {inaktiv: 1}); persist(); render(); },
    ntReset: () => { ntSetzen(S(), ui.hj, id, {reset: 1}); persist(); render(); },
    ntAlleGeplant: async () => { const s = S(), hj = ui.hj, ft = ui.q.ntTeam || ''; const l = ntPersonen(s, hj).filter(x => x.st === 'offen' && x.plan > 0 && match('nt', pname(x.p)) && (!ft || x.zs.some(z => z.teamId === ft)));
      if (!l.length) return toast('Keine offenen Personen mit geplantem Betrag');
      if (!await frage(`${l.length} offene Personen${ft ? ' in ' + tname(ft) : ''} mit dem geplanten Betrag übernehmen (total ${chf(l.reduce((a, x) => a + x.plan, 0))})? Einzelne kannst du danach noch ändern.`, 'Übernehmen')) return;
      l.forEach(x => ntSetzen(s, hj, x.p.id, {brutto: x.plan})); persist(); render(); toast(`${l.length} übernommen`); },
    dokPdf: () => dokPdf(el.dataset.k),
    dkTyp: () => { (ui.dk ||= {}).typ = +id; render(); },
    dkZiel: () => { (ui.dk ||= {}).ziel = id; render(); },
    dkBildWeg: () => { delete ui.dk.bild; render(); },
    dkSenden: () => dkSenden(el),
    dkNeu: () => { ui.dk = {}; render(); },
    dfFilter: () => { ui.dfFilter = id; render(); },
    abGrund: () => { const d = ui.ab ||= {}; d.grund = d.grund === +id ? null : +id; render(); },
    abSenden: () => abSenden(el),
    abNeu: () => { ui.ab = {}; render(); },
    dfNeu: () => { if (ui.df) ui.df.l = null; render(); },
    dfFoto: () => dfFoto(id),
    dfInfo: () => { const d = ui.df?.l?.find(x => x.id === id); if (d) dfInfoFrage(d); },
    dkPNeu: () => { const d = D.einstellungen.defekt ||= {}, g = d[id] ||= {}; (g.an ||= []).push({name: '', email: ''}); persist(); render(); setTimeout(() => [...document.querySelectorAll(`[data-dkp^="${id}|"][data-dkp$="|name"]`)].pop()?.focus(), 30); },
    dkPWeg: () => { const [k, i] = id.split('|'), l = D.einstellungen.defekt?.[k]?.an; if (l) { l.splice(+i, 1); persist(); render(); } },
    ueberblick: () => ueberblickZeigen(),
    ueberblickPdf: () => ueberblickPdf(),
    technikPdf: () => technikPdf(),
    dokZip: () => dokZip(),
    lwMein: () => { const p = idx.p[src?.personId], j = +el.dataset.jahr; if (p) lwPdf([{p, d: lwDaten(p.id, j)}], j, `Lohnausweis ${j} ${pname(p)}`); },
    wdKopieren: () => buCopy(wdCode(+id), 'Text kopiert'),
    hilfeLink: () => hilfeLink(id),
    hilfePdf: () => hilfePdf(id),
    funktionenPdf,
    azSelCb: () => {},
    azSelLeer: () => { azSel().clear(); render(); },
    ...TR_ACTS(el),
    ...TA_ACTS(el),
    abGo: () => { const v = el.dataset.v; if (!v) return; if (v === 'erfassung') { ui.q.erTeam = ''; ui.q.erArt = ''; ui.q.er = ''; ui.erListe = 0; ui.erTab = el.dataset.tab || ''; } if (v === 'spesen') { ui.spTeam = ''; ui.spTab = el.dataset.tab || ''; } ui.view = v; render(); window.scrollTo(0, 0); },
    erPersonOpen: () => { ui.q.erPerson = id; ui.q.erTeam = ''; ui.q.er = ''; ui.view = 'erfassung'; render(); window.scrollTo(0, 0); },
    erTeamOpen: () => { ui.erAuf = {}; ui.q.erTeam = id; ui.q.erPerson = ''; ui.q.er = ''; ui.view = 'erfassung'; render(); window.scrollTo(0, 0); },
    psTab: () => { ui.psTab = el.dataset.id; render(); },
    psEnt: () => { ui.q.erPerson = id; ui.q.erTeam = ''; ui.view = 'erfassung'; render(); window.scrollTo(0, 0); },
    erAlle: () => { ui.q.erTeam = ''; ui.q.erPerson = ''; ui.q.erArt = ''; ui.erListe = 0; ui.erAuf = {}; render(); },
    erAuf: () => { const cur = ui.erAuf?.[id] ?? true; (ui.erAuf ||= {})[id] = !cur; render(); },
    erListe: () => { ui.erListe = 1; render(); },
    zlMarkieren: () => zlMarkieren(),
    zlRueck: () => zlRueck(id),
    zlFilterWeg: () => { azSel().clear(); ui.q.azTeam = ''; render(); },
    bxDatei: () => bxDialog(),
    spEinreichen: async () => { const s = S(); await bkLaden(s); const zv = tkZuviel(s, ui.spTeam, ui.hj || 'H1'); if (zv) return hinweis(zv); const a = spAbrSet(s, ui.spTeam, ui.hj || 'H1'); if (!a.empfaengerId && !spNurVerein(s, ui.spTeam, ui.hj || 'H1')) return toast('Bitte zuerst wählen, an wen ausbezahlt wird'); if (!tkNeu(s) && !isSet(a.spiele)) a.spiele = spCalc(s, ui.spTeam, ui.hj || 'H1').spieleVorschlag; a.status = 'eingereicht'; a.eingereichtAm = new Date().toISOString(); a.eingereichtVon = src?.user || ''; persist(); render(); toast('Zur Prüfung eingereicht'); },
    spFreigeben: () => spFreigeben([id || ui.spTeam]),
    stTab: () => { ui[el.dataset.k] = id || ''; selSet(el.dataset.k).clear(); render(); },
    spMehr: () => { const v = el.dataset.v, ids = [...selSet('spTab')]; if (v === 'leer') { selSet('spTab').clear(); render(); } else if (v === 'frei') spFreigeben(ids); else if (v === 'zurueck') spStufeZurueck(ids); else if (v === 'erinnern') spesenErinnerung(ids); },
    spErinnern: () => spesenErinnerung([id]),
    spWeiter: () => spWeiter(id),
    spPruef: () => spPruefen(id, el.dataset.v),
    entSet: () => entAktion([id], el.dataset.v),
    entMehr: () => { const v = el.dataset.v; if (v === 'leer') { selSet('erTab').clear(); render(); } else entAktion(el.dataset.ids ? el.dataset.ids.split(',') : [...selSet('erTab')], v); },
    entTeam: () => entTeamAktion(id, el.dataset.v),
    ztTyp: () => { ui.ztTyp = id || ''; render(); },
    spZurueck: () => { const s = S(), a = spAbrSet(s, ui.spTeam, ui.hj || 'H1'); a.status = 'offen'; persist(); render(); toast('Zurück an Trainer, Status offen'); },
    spStufeZurueck: () => spStufeZurueck(id || ui.spTeam),
    spAusbezahlt: () => { const s = S(), a = spAbrSet(s, ui.spTeam, ui.hj || 'H1'); a.status = 'ausbezahlt'; a.ausbezahltAm = new Date().toISOString(); persist(); render(); toast('Als ausbezahlt markiert'); if (D.einstellungen.mailSpesen !== false) mailNachher('spesen_status', {saisonId: s.id, teamId: ui.spTeam, halbjahr: ui.hj || 'H1', betrag: spCalc(s, ui.spTeam, ui.hj || 'H1').auszahlung}, 'Ausbezahlt, Trainer per Mail informiert'); },
    spDruck: () => pdfZeigen(spesenHTML(S(), ui.spTeam, ui.hj || 'H1'), `Teamspesen ${tname(ui.spTeam)} ${ui.hj || 'H1'} ${S().name}`),
    bmThema: () => { ui.bmThema = id; render(); },
    bmParam: () => { ui.bmParam = !ui.bmParam; render(); },
    bFreigeben: () => budgetFreigeben(), bAufheben: () => budgetFreigabeAufheben(), anpStart: () => anpassungStarten(S().id, ui.view === 'budgetmatrix' ? bmRender : null), anpEnde: () => anpassungAbschliessen(),
    blTab: () => { ui.blTab = el.dataset.v; render(); }, blNeu: () => { ui.blog = null; render(); },
    bmReset: () => { const [tid, k] = id.split('|'), s = S(); delete (s.teamEckdaten[tid] || {})['m:' + k]; bmRecalc(s, tid); persist(); bmRender(); },
    bmUndo: () => { const s = S(), sn = ui.bmSnap; if (!sn || sn.saison !== s.id) return; s.teamBudget = JSON.parse(sn.tb); s.teamEckdaten = JSON.parse(sn.ek); persist(); bmRender(); toast('Auf Stand beim Öffnen zurückgesetzt'); },
    tsOpen: () => { trMit(id); ui.tsTeam = id; ui.view = 'teamseite'; saveUi(); render(); },
    tsTeam: () => { if (!id) return; ui.tsTeam = id; ui.tsPick = false; ui.q.ts = ''; render(); },
    tsMode: () => { ui.tsMode = id; render(); },
    einTab: () => { ui.einTab = id; render(); },
    ccStandGehe: () => { ui.view = 'importe'; ui.einTab = 'import'; render(); window.scrollTo(0, 0); },
    mwZeigen: () => { ui.view = 'einstellungen'; ui.einTab = 'mail'; render(); window.scrollTo(0, 0); },
    mwGesehen: () => { try { localStorage.setItem(MW_KEY, (ui.mw?.l || [])[0]?.zeit || new Date().toISOString()); } catch(e){} $('#mailWarn')?.remove(); },
    sucheDialog, spesenErinnerung, pbExcel, pbPdf, entVorstandPdf,
    feedback: () => feedbackDialog(el.dataset.art || 'vorschlag'),
    belegInfo: async () => { if (await frage(`Info-Mail an ${pname(idx.p[id])} schicken (Beleg ${HJ[ui.hj]})?`, 'Senden')) belegInfo([id], true); },
    belegInfoAlle: async () => { const s = S(), l = azExport(s, ui.hj).filter(x => s.belege[ui.hj]?.[x.p.id]?.status === 'ausbezahlt').map(x => x.p.id); if (!l.length) return toast('Noch niemand mit Status «ausbezahlt»'); if (await frage(`Info-Mail an ${l.length} Personen mit Status «ausbezahlt»? Wer die Info schon bekommen hat, wird übersprungen.`, 'Senden')) belegInfo(l); },
    mailSpesenSet: () => { D.einstellungen.mailSpesen = el.checked; persist(); toast('Gespeichert'); },
    go: () => { ui.view = el.dataset.v; if (el.dataset.hj) ui.hj = el.dataset.hj; if (el.dataset.v === 'spesen') ui.spTeam = ''; if (el.dataset.tab) ui.einTab = el.dataset.tab; render(); window.scrollTo(0, 0); },
    goIban: () => { ui.view = 'personen'; ui.q.peIban = true; render(); window.scrollTo(0, 0); },
    sort: () => { const t = el.dataset.t, k = el.dataset.k; const cur = ui.sort[t] || {}; ui.sort[t] = {key: k, dir: cur.key === k && cur.dir !== 'desc' ? 'desc' : 'asc'}; render(); },
    stat: () => { ui.stat = el.dataset.v; render(); },
    anwTeam: () => { ui.q.anwTeam = el.dataset.id; render(); },
    tbKat: () => { ui.tbKat = el.dataset.v; render(); window.scrollTo(0, 0); },
    profSave, meinSpesen: () => { trMit(id); ui.spTeam = id; ui.view = 'spesen'; render(); window.scrollTo(0, 0); },
    personEdit: () => personEdit(id), personDetail: () => personDetail(id), zuEdit: () => zuEdit(id, el.dataset.team, el.dataset.person), aushilfe: () => aushilfeDialog(el.dataset.team),
    teamsOpen: () => { const v = !!el.dataset.v; D.teams.forEach(t => { ui.open[t.id] = v; ui.open['__kat_' + (t.kategorie || 'Ohne Kategorie')] = v; }); render(); }, teamEdit: () => teamEdit(id), teamDetail: () => { if (!budgetDarf()) return toast('Budget bearbeiten dürfen nur Sportchefs und Admins'); ui.bmZurueck = {view: ui.view}; ui.bmTeam = id; ui.bmThema = ''; ui.view = 'budgetmatrix'; if (ui.bmZurueck.view === 'teamseite') ui.tsTeam = id; saveUi(); render(); window.scrollTo(0, 0); },
    bmZurueck: () => { const z = ui.bmZurueck; ui.bmZurueck = null; ui.bmTeam = ''; ui.view = z?.view || 'teamseite'; saveUi(); render(); window.scrollTo(0, 0); }, fktEdit: () => fktEdit(id), fbEdit: () => fbEdit(id), fbKatalogPdf, fbMeinePdf, vbErstellen, vbAlleZurFreigabe, vbPdf: () => vbPdf(id), vbAktualisieren: () => vbAktualisieren(id), vbZurFreigabe: () => vbZurFreigabe(id), vbFreigeben: () => vbFreigeben(id), vbZurueck: () => vbZurueck(id), vbLoeschen: () => vbLoeschen(id), vbSenden: () => vbSenden(id), vbPapier: () => vbPapier(id), vbPapierZeigen: () => vbPapierZeigen(id), vbKlaeren: () => vbKlaeren(id), vbJa: () => vbJa(id), vbFrage: () => vbFrage(id),
    saisonEdit: () => saisonEdit(id), saisonNeu, treueCalc,
    beleg: () => { if (el.closest('dialog')) { $('#dlg').close('cancel'); } setTimeout(() => showBeleg(id, el.dataset.s, el.dataset.hj), 0); },
    printAlle: () => { const s = S(); const l = azSel(s).size ? azExport(s, ui.hj) : azListe(s, ui.hj); if (!l.length) return toast('Keine Belege'); pdfZeigen(l.map(x => belegHTML(s, x.p.id, ui.hj)).join(''), `Belege ${ui.hj} ${s.name}`); },
    printListe: () => { const s = S(), ft = ui.q.azTeam || ''; const l = azExport(s, ui.hj); pdfZeigen(`<div class="printlist fcfdoc dliste">${docKopf('Auszahlungsliste', esc(hjKurz(s, ui.hj)), `<span class="dlab">Zahlungslauf</span> · Stand ${esc(new Date().toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}))} · ${l.length} ${l.length === 1 ? 'Person' : 'Personen'}${ft ? ' · ' + esc(tname(ft)) : ''}`, '')}<table style="table-layout:fixed"><colgroup><col style="width:19%"><col style="width:21%"><col style="width:26%"><col style="width:9%"><col style="width:7%"><col style="width:9%"><col></colgroup><thead><tr><th>Beleg</th><th>Person</th><th>IBAN</th><th style="text-align:right">Brutto</th><th style="text-align:right">AHV</th><th style="text-align:right">Netto</th><th>Status</th></tr></thead><tbody>${l.map(({p, a}) => `<tr><td style="font-size:7pt;color:#666">${s.id}-${ui.hj}-${p.id}</td><td>${esc(pname(p))}</td><td style="font-size:8pt">${esc(p.iban)}</td><td style="text-align:right">${chf(a.brutto)}</td><td style="text-align:right">${chf(a.ahv)}</td><td style="text-align:right">${chf(a.netto)}</td><td>${s.belege[ui.hj]?.[p.id]?.status || 'offen'}</td></tr>${a.vzPos?.length ? `<tr><td></td><td colspan="6" style="font-size:8pt;color:#555;white-space:normal">${a.verzicht ? `Verzicht CHF ${chf(a.verzicht)}` : ''}${a.verzicht && a.nichtAus ? ', ' : ''}${a.nichtAus ? `nicht ausgeübt CHF ${chf(a.nichtAus)}` : ''}${a.verzicht || a.nichtAus ? ': ' : ''}${esc(a.vzPos.map(x => `${x.z.rolle || fname(x.z.funktionId)}${x.vzArt === 'nicht' ? ' (nicht ausgeübt)' : ''} – «${x.verzicht}»`).join('; '))}</td></tr>` : ''}`).join('')}<tr class="dtot"><td></td><td><b>Total</b></td><td></td><td style="text-align:right"><b>${chf(l.reduce((x, y) => x + y.a.brutto, 0))}</b></td><td style="text-align:right"><b>${chf(l.reduce((x, y) => x + y.a.ahv, 0))}</b></td><td style="text-align:right"><b>${chf(l.reduce((x, y) => x + y.a.netto, 0))}</b></td><td></td></tr></tbody></table></div>`, `Auszahlungsliste ${ui.hj} ${s.name}${ft ? ' ' + tname(ft) : ''}`); },
    pauschOk: () => { const s = S(), hj = ui.hj, jetzt = new Date().toISOString(), ids = el.dataset.ids ? el.dataset.ids.split(',') : null; let c = 0;
      s.zuordnungen.filter(z => (ids ? ids.includes(z.id) : scOk(z.teamId) && (!ui.q.erTeam || z.teamId === ui.q.erTeam)) && art(z) === 'pauschal' && num(z['pauschale' + hj])).forEach(z => { const e = (s.erfassung[hj] ||= {})[z.id] ||= {}; if (!e.ok && !isSet(e.manuell) && e.status !== 'freigegeben') { e.ok = true; if (!e.status) { e.status = 'bestaetigt'; e.statusAm = jetzt; e.statusVon = src?.user || ''; } c++; } });
      persist(); render(); toast(`${c} Pauschalen bestätigt`); },
    erVz: () => vzDialog(id),
    pzOk: () => { const s = S(), hj = ui.hj, t = s.erfassung[hj] ||= {}, e = t[id] ||= {};
      if (e.ok) { delete e.ok; delete e.status; delete e.statusAm; delete e.statusVon; if (!Object.keys(e).length) delete t[id]; toast('Bestätigung zurückgenommen'); }
      else { e.ok = true; e.status = 'bestaetigt'; e.statusAm = new Date().toISOString(); e.statusVon = src?.user || ''; }
      persist(); render(); },
    erKorr: () => { ui.erKorr = !el.textContent.includes('ausblenden'); render(); },
    sbSetup: () => { ui.sbSetup = true; render(); }, sbSendCode, sbVerify, mfaVerify, mfaStart: () => { ui.mfa = {laden: true}; render(); mfaStart(); }, mfaFreischalten: () => { ui.mfa = {laden: true}; render(); scrollTo(0, 0); mfaStart(); }, mfaAbbrechen: () => { ui.mfa = null; render(); }, sbBack: () => { ui.sbEmail = null; ui.sbT = null; ui.sbNeu = true; otpMerken(null); render(); }, sbResend, codeEingeben, sbLogout: () => sbLogout(), benNeu, benMb: () => benMb(id), benAlle, benEinladen, benDel: () => benDel(id), ccApply, ccReset: () => { ui.cc = null; render(); }, smLaden: () => smLaden(false), smDemo: () => smLaden(true), smReset: () => { ui.sm = null; render(); }, smTab: () => { ui.sm.tab = id; render(); }, smCsv, maStatus: () => { (ui.ma ||= {}).status = id; render(); }, maDetail: () => maDetail(id), maCsv, maNdsTeams, maTeams: () => { ui.view = 'importe'; ui.einTab = 'import'; (ui.sm ||= {}).tab = 'teams'; render(); setTimeout(() => $('#smCard')?.scrollIntoView(), 50); }, smTeamWahl: () => { ui.smTeam = +id; render(); }, ...Object.fromEntries(Object.entries(WA_ACTS).map(([k, f]) => [k, () => f(id)])), smTeamAuto: () => { const [t, ...w] = id.split('|'); smTeamSetzen(t, w.join('|')); }, benAls: () => benAls(id), benMfaReset: () => benMfaReset(id), ansichtEnde,
    ndsImport, saveNow, ghLogout, ghLogin: () => { const f = $('#ghForm'); ghLogin({token: f.token.value, repo: f.repo.value, merken: f.merken.checked}); }, connect: connectFolder, reconnect, mdExport, reloadData, forceSave: () => saveAll(true),
    import: () => { $('#fileIn').value = ''; $('#fileIn').click(); },
    ...EXP,
  };
  if (acts[a]) { e.preventDefault(); acts[a](); }
});
document.addEventListener('input', e => { if (e.target.closest?.('#matAus .matzeile')) matBudgetUpd(); });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.closest('dialog')) return;
  if ('pbgruppe' in el.dataset) { ui.pbGruppe = el.checked; render(); return; }
  if ('stsel' in el.dataset) { const set = selSet(el.dataset.stsel); (el.dataset.ids !== undefined ? el.dataset.ids.split(',').filter(Boolean) : [el.dataset.id]).forEach(i => el.checked ? set.add(i) : set.delete(i)); render(); return; }
  if ('azsel' in el.dataset || 'azselalle' in el.dataset) { const s = S(), sel = azSel(s);
    if ('azselalle' in el.dataset) azListe(s, ui.hj).forEach(x => el.checked ? sel.add(x.p.id) : sel.delete(x.p.id));
    else el.checked ? sel.add(el.dataset.azsel) : sel.delete(el.dataset.azsel);
    render(); return; }
  if (el.dataset.auszart) { (D.einstellungen.auszahlungArt ||= {})[el.dataset.auszart] = el.value; persist(); render(); toast('Gilt für alle Teams'); return; }
  if ('matf' in el.dataset) { ui.matF = el.value; render(); return; }
  if ('shopmail' in el.dataset) { D.einstellungen.shopEmail = el.value.trim(); persist(); toast('Shop-E-Mail gespeichert'); return; }
  if ('gsf' in el.dataset) { const n = el.name, v = el.value;
    if (n === 'setId') { ui.gsSet = v; ui.gsB = gsSet(v)?.betrag ?? ''; }
    else if (n === 'personId') { ui.gsP = v; ui.gsT = gsTeamsVon(S(), v)[0] || ''; }
    else { if (n === 'teamId') ui.gsT = v; else ui.gsB = v; $('#gsBud').innerHTML = gsBudgetHTML(); return; }
    render(); return; }
  if (el.closest('#matAus')) { matBudgetUpd(); return; }
  if ('bsel' in el.dataset) { const e = el.closest('tr').dataset.email; ui.benSel ||= new Set(); el.checked ? ui.benSel.add(e) : ui.benSel.delete(e); benSelUpd(); return; }
  if ('bselall' in el.dataset) { ui.benSel ||= new Set(); document.querySelectorAll('#benutzerCard [data-bsel]').forEach(c => { c.checked = el.checked; const e = c.closest('tr').dataset.email; el.checked ? ui.benSel.add(e) : ui.benSel.delete(e); }); benSelUpd(); return; }
  if ('benf' in el.dataset) { ui.benF = el.value; benutzerLaden(); return; }
  if (el.dataset.ben) { const email = el.closest('tr').dataset.email; benSet(email, {[el.dataset.ben]: el.type === 'checkbox' ? el.checked : (el.value || null)}); return; }
  if (el.dataset.benq !== undefined) { ui.q.ben = el.value; benutzerLaden(); return; }
  if (el.dataset.act === 'saison') { ui.saison = el.value; render(); return; }
  if ('vbfil' in el.dataset) { ui.vbFil = el.value; render(); return; }
  if (el.dataset.act === 'sc') { ui.sc = el.value; if (src?.modus !== 'sportchef') try { localStorage.setItem('fcf_sc', el.value); } catch(e){} render(); return; }
  if (el.dataset.bart) { const ba = D.einstellungen.bereichArt ||= {}; if (el.value === 'ressort') ba[el.dataset.bart] = 'ressort'; else delete ba[el.dataset.bart]; persist(); render(); toast('Art gespeichert'); return; }
  if (el.dataset.zust || el.dataset.zustkat) { const z = D.einstellungen.zustaendig ||= {}, v = el.value === '__leer' ? '' : el.value;
    if (el.dataset.zustkat && el.value === '' && el.options[0].text.startsWith('(gemischt')) return;
    const ids = el.dataset.zust ? [el.dataset.zust] : D.teams.filter(t => t.aktiv !== false && (t.kategorie || 'Ohne Kategorie') === el.dataset.zustkat).map(t => t.id);
    ids.forEach(id => { if (v) z[id] = v; else delete z[id]; }); persist(); render(); toast('Zuständigkeit gespeichert'); return; }
  if (el.dataset.act === 'hj') { ui.hj = el.value; render(); return; }
  if (el.dataset.qs) { ui.q[el.dataset.qs] = el.value; render(); return; }
  if (el.dataset.qcheck) { ui.q[el.dataset.qcheck] = el.checked; render(); return; }
  if (el.dataset.spteam !== undefined) { ui.spTeam = el.value; render(); return; }
  if (el.dataset.bmteam !== undefined) { ui.bmTeam = el.value; if (!el.value) ui.bmZurueck = null; render(); return; }
  if (el.dataset.spperson) { const x = (S().ausgaben || []).find(a => a.id === el.dataset.spperson); if (x) { x.personId = el.value; persist(); render(); } return; }
  if (el.dataset.sppers) { const a = spAbrSet(S(), el.dataset.team, el.dataset.hj); if (el.value) a[el.dataset.sppers] = el.value; else delete a[el.dataset.sppers]; persist(); render(); return; }
  if (el.dataset.spabr) { const s = S(), a = spAbrSet(s, ui.spTeam, ui.hj || 'H1'), f = el.dataset.spabr; if (f === 'empfaengerId') a[f] = el.value; else if (isSet(el.value)) { a[f] = num(el.value); if (el.dataset.max != null) { const mx = num(el.dataset.max); if (a[f] < 0) a[f] = 0; if (a[f] >= mx) { if (a[f] > mx) toast(`Höchstens die Pauschale (${chf(mx)})`); delete a[f]; } } } else delete a[f]; persist(); render(); return; }
  if (el.dataset.bmp) { const s = S(), P = s.teamEckdaten[BM_P] ||= {}; if (isSet(el.value)) P[el.dataset.bmp] = num(el.value); else delete P[el.dataset.bmp]; bmRecalcAll(s); persist(); bmRender(); return; }
  if (el.dataset.bmsel) { const s = S(), e = s.teamEckdaten[el.dataset.bmsel] ||= {}; if (el.value) e.spielform = num(el.value); else delete e.spielform; bmRecalc(s, el.dataset.bmsel); persist(); bmRender(); return; }
  if (el.dataset.bmflag) { const s = S(), e = s.teamEckdaten[el.dataset.bmflag] ||= {}; if (el.checked) e[el.dataset.k] = 1; else delete e[el.dataset.k]; bmRecalc(s, el.dataset.bmflag); persist(); bmRender(); return; }
  if (el.dataset.bm) {
    const s = S(), tid = el.dataset.bm, k = el.dataset.k, e = s.teamEckdaten[tid] ||= {}, tgt = el.dataset.src === 'ek' ? e : (s.teamBudget[tid] ||= {});
    if (isSet(el.value)) tgt[k] = num(el.value); else delete tgt[k];
    if (bmIstFormel(k)) { if (isSet(el.value)) e['m:' + k] = 1; else delete e['m:' + k]; }
    bmRecalc(s, tid); persist(); bmRender(); return;
  }
  if (el.dataset.erf) {
    const s = S(), zid = el.dataset.erf, f = el.dataset.f, ehj = el.dataset.hj || ui.hj; const tgt = s.erfassung[ehj] ||= {};
    const zz = s.zuordnungen.find(z => z.id === zid), stVor = zz ? entSt(s, ehj, zz) : '';
    const e2 = tgt[zid] ||= {}, hatteSt = f !== 'bemerkung' && e2.status;
    if (el.type === 'checkbox') e2[f] = el.checked; else if (f === 'bemerkung') e2[f] = el.value; else e2[f] = isSet(el.value) ? num(el.value) : '';
    if (hatteSt) { delete e2.status; delete e2.statusAm; delete e2.statusVon; }
    if (f !== 'bemerkung') delete e2.stimmt;   // geänderter Wert: die Person muss neu zustimmen
    Object.keys(e2).forEach(k => { if (e2[k] === '' || e2[k] === false) delete e2[k]; });
    if (!Object.keys(e2).length) delete tgt[zid];
    persist();
    if (hatteSt) { render(); toast('Geändert: Status zurück auf «erfasst», braucht wieder Bestätigung (Bereich) und Freigabe (Vorstand)'); return; }
    if (zz && entSt(s, ehj, zz) !== stVor) { render(); return; }
    const z = s.zuordnungen.find(z => z.id === zid); const c = document.querySelector(`[data-istcell="${zid}"]`); if (c) c.textContent = chf0(ist(s, z, ehj));
    if (z) document.querySelectorAll(`[data-istp="${z.personId}"],[data-istp="${z.personId}@${z.teamId}"]`).forEach(pc => { const nurT = pc.dataset.istp.includes('@') ? z.teamId : ui.q.erTeam; pc.textContent = chf0(s.zuordnungen.filter(y => y.personId === z.personId && (!nurT || y.teamId === nurT) && entRelevant(s, ehj, y)).reduce((a, y) => a + ist(s, y, ehj), 0)); });
    const t = $('#erTotal'); if (t) t.textContent = chf(s.zuordnungen.reduce((a, z) => a + ist(s, z, ui.hj), 0));
    return;
  }
  if (el.dataset.nt) { const s = S(), f = el.dataset.f; ntSetzen(s, ui.hj, el.dataset.nt, {[f]: f === 'datum' ? el.value : (el.value === '' ? '' : num(el.value))}); persist(); render(); return; }
  if ('ntdatum' in el.dataset) { ui.ntDatum = el.value; render(); return; }
  if ('dokjahr' in el.dataset) { ui.dokJahr = el.value; render(); return; }
  if ('dfstatus' in el.dataset) { dfStatus(el.dataset.dfstatus, el.value); return; }
  if ('dfnotiz' in el.dataset) { dfAendern(el.dataset.dfnotiz, {notiz: el.value.trim()}).then(d => d && toast('Notiz gespeichert')); return; }
  if ('abdatum' in el.dataset) { (ui.ab ||= {}).datum = el.value; render(); return; }
  if ('dfziel' in el.dataset) { ui.dfZiel = el.value; render(); return; }
  if (el.id === 'dkFoto') { const f = el.files[0]; if (f) bildVerkleinern(f).then(u => { (ui.dk ||= {}).bild = u; render(); }, e => toast(e.message)); return; }
  if ('dkname' in el.dataset) { const d = D.einstellungen.defekt ||= {}; (d[el.dataset.dkname] ||= {}).name = el.value.trim(); persist(); toast('Gespeichert'); return; }
  if ('dkp' in el.dataset) { const [k, i, f] = el.dataset.dkp.split('|'), d = D.einstellungen.defekt ||= {}, g = d[k] ||= {}, l = g.an ||= []; (l[+i] ||= {})[f] = el.value.trim();
    if (f === 'email' && el.value.trim() && !mailOk(el.value)) { el.style.borderColor = 'var(--accent)'; toast('E-Mail stimmt nicht'); } else el.style.borderColor = ''; persist(); toast('Gespeichert'); return; }
  if ('dktypen' in el.dataset) { const l = el.value.split('\n').map(x => x.trim()).filter(Boolean); (D.einstellungen.defekt ||= {}).typen = l; persist(); toast('Materialtypen gespeichert'); return; }
  if ('ntanteil' in el.dataset) { D.einstellungen.ntSpesenAnteil = el.value === '' ? '' : Math.max(0, Math.min(100, num(el.value))); persist(); render(); toast(el.value === '' ? 'Spesenanteil nach Funktion' : `Spesenanteil Nachtrag ${D.einstellungen.ntSpesenAnteil} %`); return; }
  if (el.dataset.beleg) { const s = S(); const b = (s.belege[ui.hj] ||= {})[el.dataset.beleg] ||= {}; b[el.dataset.f] = el.value; if (el.dataset.f === 'status' && el.value === 'ausbezahlt' && !b.datum) b.datum = new Date().toISOString().slice(0, 10); persist(); render(); if (el.dataset.f === 'status' && el.value === 'ausbezahlt') lgNachAuszahlung(s, ui.hj, [el.dataset.beleg]); return; }
  if (el.id === 'smCc') { if (el.files[0]) smCcLaden(el.files[0]).catch(e => toast('Lesen fehlgeschlagen: ' + e.message)); return; }
  if ('mafilter' in el.dataset) { const f = ui.ma ||= {}; f[el.dataset.mafilter] = el.type === 'checkbox' ? el.checked : el.value; render(); return; }
  if ('smteam' in el.dataset) { smTeamSetzen(el.dataset.smteam, el.value); return; }
  if (el.id === 'ccFiles') { if (el.files.length) ccLaden([...el.files]).catch(e => toast('Import fehlgeschlagen: ' + e.message)); return; }
  if (el.dataset.liste) { D.einstellungen[el.dataset.liste] = [...new Set(el.value.split('\n').map(x => x.trim()).filter(Boolean))]; persist(); render(); return; }
  if (el.dataset.set) {
    const [o, k] = el.dataset.set.split('.'); const obj = o === 'v' ? D.verein : D.einstellungen;
    obj[k] = el.type === 'number' ? num(el.value) : el.value; if (o === 'v' && k === 'iban') { obj[k] = el.value.replace(/\s+/g, '').toUpperCase(); if (obj[k] && !ibanOk(obj[k])) toast('Diese IBAN stimmt nicht, bitte prüfen'); } persist(); if (o === 'v') renderNav(); if (k.startsWith('js')) render(); return;
  }
});
document.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details[data-team]')) { ui.open ||= {}; ui.open[d.dataset.team] = d.open; saveUi(); } }, true);
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset.q) return;
  ui.q[el.dataset.q] = el.value; const pos = el.selectionStart; render();
  const n = document.querySelector(`[data-q="${el.dataset.q}"]`); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
});
$('#fileIn').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const d = parseDataText(await f.text()); if (!confirm(`Daten aus "${f.name}" laden? Stand: ${d.geaendert || 'unbekannt'}. Die Daten im Repo-Ordner werden ersetzt.`)) return; if (!src || readOnly()) { alert('Zuerst den Repo-Ordner verbinden (Chrome/Edge).'); return; } D = d; migrate(); persist(); render(); toast('Daten übernommen und als CSV gespeichert'); }
  catch(err){ alert('Datei konnte nicht gelesen werden: ' + err.message); }
});
$('#csvIn').addEventListener('change', async e => {
  const files = [...e.target.files]; if (!files.length) return;
  try {
    if (files.every(f => /\.xlsx$/i.test(f.name))) return ndsXlsx(files);
    ndsLoaded(await files[0].text(), files[0].name);
  } catch(err){ alert('Datei konnte nicht gelesen werden: ' + err.message); }
});
$('#dirIn').addEventListener('change', async e => {
  const files = {}; let name = '';
  for (const f of e.target.files) { const parts = f.webkitRelativePath.split('/'); name = parts[0]; files[parts.slice(1).join('/')] = f; }
  if (Object.keys(files).length) await openSource({kind: 'files', files, name});
});
window.addEventListener('beforeunload', e => { if (dirty || conflict) { e.preventDefault(); e.returnValue = ''; } });

load(); render();
// Gespeicherte GitHub-Anmeldung verwenden, sonst zuletzt verbundenen Ordner
(async () => {
  if (ANM !== null) return anmStart();
  if (sbCfg()) { if (nutzPruefen()) { await nutzEnde; return; } if (sbSess) { nutzMerken(); await sbOpen(); } else render(); return; }
  // Über Cloudflare ausgeliefert (Anmeldung mit E-Mail-Code): der Worker hält den GitHub-Schlüssel.
  if (/^https?:$/.test(location.protocol) && !/github\.io$/.test(location.hostname)) {
    try { const r = await fetch('/api/me', {cache: 'no-store'}); if (r.ok) { const me = await r.json(); if (me.email) return openSource({kind: 'gh', proxy: true, repo: me.repo, branch: GH_DEFAULT.branch, user: me.email, push: me.push !== false}); } } catch(e){}
  }
  const c = ghCfg(); if (c?.token) await ghLogin({token: c.token, repo: c.repo, merken: !!localStorage.getItem(GH_KEY)});
})();
window.addEventListener('focus', ghCheckRemote); setInterval(ghCheckRemote, 120000);
window.addEventListener('focus', sbCheckRemote); setInterval(sbCheckRemote, 60000);
if (!ghCfg()?.token && ANM === null)
(async () => { if (sbCfg()) return; try { const h = window.showDirectoryPicker && await idb('readonly', st => st.get('dir')); if (h && (await h.queryPermission({mode: 'readwrite'})) === 'granted') await openSource({kind: 'fs', root: h}, true); } catch(e){} })();
