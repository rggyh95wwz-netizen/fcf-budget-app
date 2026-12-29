"use strict";
/* Sponsoren: Sponsoren mit Kontakt, Verträge mit Laufzeit, Rechnungsliste pro Periode für Bexio (Rechnung selbst in Bexio). Logos öffentlich (Bucket patronate, Ordner sponsoren/). */
const SO_RHYTHMUS = {saison: 'pro Saison (Juli–Juni)', jahr: 'pro Kalenderjahr', halbjahr: 'pro Halbjahr (Hin- / Rückrunde)', einmalig: 'einmalig'};
const SO_RSTATUS = {offen: ['Offen', 'red'], bexio: ['In Bexio erstellt', 'eins'], bezahlt: ['Bezahlt', 'pau'], storniert: ['Storniert', '']};
const SO_LEISTUNGEN = ['Platin-Sponsor', 'Gold-Sponsor', 'Silber-Sponsor', 'Spieler-Patronat', 'Teampatronat Junior*innen', 'Teampatronat Kinderfussball', 'Tenuesponsor', 'Trainingslager', 'Matchball', 'Matchbericht', 'Matchprogramm-Sponsor', 'Nachwuchsturnier', 'Sponsoring-Screen Beizli', 'Bandenwerbung', 'Donator'];
const soDarf = () => ptDarf();
const soHeute = () => new Date().toISOString().slice(0, 10);
const soDatum = d => d ? new Date(d + 'T12:00').toLocaleDateString('de-CH') : '';
function soStatus(v){
  const h = soHeute();
  if (v.beginn && v.beginn > h) return ['künftig', ''];
  if (v.ende && v.ende < h) return ['abgelaufen', ''];
  if (v.ende && (new Date(v.ende) - new Date(h)) / 864e5 <= 90) return ['endet bald', 'eins'];
  return ['läuft', 'pau'];
}
const soLaeuft = v => ['läuft', 'endet bald'].includes(soStatus(v)[0]);
async function soLaden(){
  const so = ui.so ||= {}; if (so.laden) return; so.laden = true;
  try { const [s, v, r, p] = await Promise.all([sb('sponsoren?select=*&order=firma.asc'), sb('sponsor_vertraege?select=*&order=beginn.desc.nullslast'), sb('sponsor_rechnungen?select=*&order=erstelltAm.desc'), sb('sponsor_pakete?select=*&order=pos.asc').catch(() => null)]); Object.assign(so, {s, v, r, p, err: ''}); await kpLaden(); }
  catch(e){ Object.assign(so, {s: [], v: [], r: [], p: null, err: e.status === 404 || /schema cache|does not exist/i.test(e.message) ? 'fehlt' : e.message}); }
  so.laden = false; if (ui.view === 'sponsoren') render();
}
const soS = id => ui.so?.s?.find(x => x.id === id);
const soTeams = v => (v.teams || []).length ? v.teams.map(tname).join(', ') : 'Verein';
const soJahr = v => { const b = +v.betrag || 0; return v.rhythmus === 'halbjahr' ? b * 2 : v.rhythmus === 'einmalig' ? 0 : b; };

/* Perioden: Saison 2026/27 (1.7.–30.6.), Hinrunde (1.7.–31.12.), Rückrunde (1.1.–30.6.), Kalenderjahr */
function soPerioden(){
  const j = new Date().getFullYear(), m = new Date().getMonth() + 1, s0 = m >= 7 ? j : j - 1, l = [];
  for (const s of [s0 + 1, s0, s0 - 1]) { const k = `${s}/${String(s + 1).slice(2)}`;
    l.push([`S ${k}`, `Saison ${k}`, `${s}-07-01`, `${s + 1}-06-30`, 'saison'], [`H ${k}`, `Hinrunde ${k}`, `${s}-07-01`, `${s}-12-31`, 'halbjahr'], [`R ${k}`, `Rückrunde ${k}`, `${s + 1}-01-01`, `${s + 1}-06-30`, 'halbjahr']); }
  for (const y of [j + 1, j, j - 1]) l.push([`J ${y}`, `Jahr ${y}`, `${y}-01-01`, `${y}-12-31`, 'jahr']);
  return l;
}
const soPeriode = id => { const l = soPerioden(), j = new Date().getFullYear(), s0 = new Date().getMonth() >= 6 ? j : j - 1; return l.find(p => p[0] === id) || l.find(p => p[0] === `S ${s0}/${String(s0 + 1).slice(2)}`); };
function soFaellig(pid){
  const [id, , von, bis, art] = soPeriode(pid), so = ui.so, schon = new Set(so.r.filter(r => r.status !== 'storniert').map(r => r.vertragId + '|' + r.periode));
  const einmalSchon = new Set(so.r.filter(r => r.status !== 'storniert').map(r => r.vertragId));
  return so.v.filter(v => soS(v.sponsorId)?.aktiv !== false && +v.betrag > 0 && (!v.beginn || v.beginn <= bis) && (!v.ende || v.ende >= von))
    .filter(v => v.rhythmus === 'einmalig' ? !einmalSchon.has(v.id) : v.rhythmus === art && !schon.has(v.id + '|' + id));
}

V.sponsoren = () => {
  const so = ui.so ||= {}, top = pageTop('Sponsoren', false);
  if (src?.kind !== 'sb') return top + '<div class="card empty">Nur mit Anmeldung.</div>';
  if (!soDarf()) return top + '<div class="card empty">Nur für Admin, Geschäftsstelle, Sportchef und das Team «Sponsoring».</div>';
  if (!so.s) { setTimeout(soLaden, 0); return top + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (so.err === 'fehlt') return top + '<div class="notice warn">Sponsoren sind noch nicht eingerichtet: Der Admin muss einmal das SQL «sponsoren.sql» im Supabase SQL Editor ausführen.</div>';
  if (so.err) return top + `<div class="notice warn">Fehler beim Laden: ${esc(so.err)}</div>`;
  const tab = ui.soTab || 'sponsoren', q = (ui.soQ || '').toLowerCase();
  const tabs = `<div class="seg etabs">${[['sponsoren', `Sponsoren (${so.s.length})`], ['vertraege', `Verträge (${so.v.filter(soLaeuft).length} laufend)`], ['rechnungen', 'Rechnungen'], ['pakete', `Pakete${so.p ? ` (${so.p.filter(p => p.status === 'aktiv').length} aktiv)` : ''}`], ...(so.topf ? [['kinder', 'Kinder-Patronate']] : []), ['startseite', 'Startseite']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="soTab" data-id="${k}">${l}</button>`).join('')}</div>`;
  let html = '';
  if (tab === 'sponsoren') {
    const l = so.s.filter(s => !q || `${s.firma} ${s.kontakt} ${s.ort} ${s.email}`.toLowerCase().includes(q));
    html = `<div class="card"><div class="tw"><table><thead><tr><th class="ns">Logo</th><th class="ns">Firma</th><th class="ns">Kontakt</th><th class="ns">Ort</th><th class="ns">Laufende Verträge</th><th class="ns n">CHF pro Jahr</th></tr></thead><tbody>
      ${l.map(s => { const vs = so.v.filter(v => v.sponsorId === s.id && soLaeuft(v)); return `<tr data-act="soEdit" data-id="${esc(s.id)}" style="cursor:pointer${s.aktiv === false ? ';opacity:.5' : ''}"><td>${s.logo ? `<img src="${esc(ptBild(s.logo))}" alt="" referrerpolicy="no-referrer" style="height:30px;max-width:90px;object-fit:contain;background:#fff">` : ''}</td><td><b>${esc(s.firma)}</b>${s.aktiv === false ? ' <span class="hint">inaktiv</span>' : ''}</td><td>${esc(s.kontakt || '')}</td><td>${esc(s.ort || '')}</td><td>${vs.map(v => esc(v.leistung)).join(', ') || '<span class="muted">–</span>'}</td><td class="n">${chf0(vs.reduce((a, v) => a + soJahr(v), 0))}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Noch keine Sponsoren.</td></tr>'}
      </tbody></table></div></div>`;
  }
  if (tab === 'vertraege') {
    const f = ui.soVf || 'laufend', l = so.v.filter(v => f === 'alle' || (f === 'laufend' ? soLaeuft(v) : soStatus(v)[0] === f)).filter(v => !q || `${soS(v.sponsorId)?.firma} ${v.leistung} ${soTeams(v)}`.toLowerCase().includes(q));
    html = `<div class="toolbar" style="margin-bottom:8px">${[['laufend', 'Laufend'], ['endet bald', 'Endet in 90 Tagen'], ['künftig', 'Künftig'], ['abgelaufen', 'Abgelaufen'], ['alle', 'Alle']].map(([k, t]) => `<button class="btn sm ${f === k ? 'pri' : ''}" data-act="soVf" data-id="${k}">${t}</button>`).join('')}</div>
      <div class="card"><div class="tw"><table><thead><tr><th class="ns">Sponsor</th><th class="ns">Leistung</th><th class="ns">Team</th><th class="ns n">CHF</th><th class="ns">Rhythmus</th><th class="ns">Laufzeit</th><th class="ns">Webseite</th><th class="ns">Status</th></tr></thead><tbody>
      ${l.map(v => { const st = soStatus(v); return `<tr data-act="soVEdit" data-id="${esc(v.id)}" style="cursor:pointer"><td><b>${esc(soS(v.sponsorId)?.firma || '?')}</b></td><td>${esc(v.leistung)}</td><td>${esc(soTeams(v))}</td><td class="n">${v.betrag != null ? chf(v.betrag) : ''}</td><td>${esc((SO_RHYTHMUS[v.rhythmus] || '').split(' (')[0])}</td><td>${esc(soDatum(v.beginn) || 'offen')} – ${esc(soDatum(v.ende) || 'unbefristet')}</td><td>${v.aufWebseite ? '✓' : ''}</td><td><span class="tag ${st[1]}">${st[0]}</span></td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Keine Verträge in dieser Auswahl.</td></tr>'}
      </tbody></table></div><p class="hint">Summe laufend pro Jahr: CHF ${chf0(so.v.filter(soLaeuft).reduce((a, v) => a + soJahr(v), 0))}</p></div>`;
  }
  if (tab === 'rechnungen') {
    const p = soPeriode(ui.soPer), fa = soFaellig(p[0]), rs = so.r.filter(r => r.periode === p[0]);
    html = `<div class="card"><div class="toolbar" style="flex-wrap:wrap">Periode <select data-act="soPer">${soPerioden().map(x => `<option value="${esc(x[0])}" ${x[0] === p[0] ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</select>
        <span class="sp"></span>${fa.length ? `<button class="btn pri" data-act="soRechnen" data-id="${esc(p[0])}">+ ${fa.length} fällige Rechnung${fa.length > 1 ? 'en' : ''} erfassen</button>` : '<span class="hint">Keine neuen fälligen Verträge</span>'}
        ${rs.length ? `<button class="btn" data-act="soCsv" data-id="${esc(p[0])}">📒 Liste für Bexio (CSV)</button>` : ''}</div>
      <p class="hint">Fällig sind Verträge mit Betrag, deren Laufzeit die Periode berührt und deren Rhythmus passt (Saison, Halbjahr, Jahr; einmalige nur einmal). Die Rechnung selbst erstellst du in Bexio, hier hältst du fest, was verrechnet und bezahlt ist.</p>
      <div class="tw"><table><thead><tr><th class="ns">Sponsor</th><th class="ns">Text</th><th class="ns n">CHF</th><th class="ns">Bexio-Nr.</th><th class="ns">Status</th><th></th></tr></thead><tbody>
      ${rs.map(r => `<tr><td><b>${esc(soS(r.sponsorId)?.firma || '?')}</b></td><td>${esc(r.text || '')}</td><td class="n">${chf(r.betrag)}</td>
        <td><input data-sor="bexioNr" data-id="${esc(r.id)}" value="${esc(r.bexioNr || '')}" style="width:110px" placeholder="z. B. RE-00123"></td>
        <td><select data-sor="status" data-id="${esc(r.id)}">${Object.entries(SO_RSTATUS).map(([k, [l]]) => `<option value="${k}" ${r.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
        <td><span class="tag ${SO_RSTATUS[r.status]?.[1] || ''}">${esc(SO_RSTATUS[r.status]?.[0] || r.status)}</span></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Für diese Periode ist noch nichts erfasst.</td></tr>'}
      </tbody></table></div>
      ${rs.length ? `<p class="hint">Total CHF ${chf(rs.filter(r => r.status !== 'storniert').reduce((a, r) => a + (+r.betrag || 0), 0))} · offen ${rs.filter(r => r.status === 'offen').length} · in Bexio ${rs.filter(r => r.status === 'bexio').length} · bezahlt ${rs.filter(r => r.status === 'bezahlt').length}</p>` : ''}</div>`;
  }
  if (tab === 'pakete') html = pkListe();
  if (tab === 'kinder' && so.topf) html = kpListe();
  if (tab === 'startseite') html = soStartListe();
  return top + `<div class="toolbar" style="margin-bottom:12px;flex-wrap:wrap">${tabs}<span class="sp"></span>
      ${!['rechnungen', 'pakete', 'startseite', 'kinder'].includes(tab) ? `<input type="search" id="soQ" placeholder="Suchen" value="${esc(ui.soQ || '')}" style="width:170px">` : ''}<button class="btn" data-act="soNeuLaden">↻</button>${istAdmin() || istGS() ? '<button class="btn" data-act="soCode">⧉ Code für Webseite</button>' : ''}
      ${tab === 'vertraege' ? '<button class="btn pri" data-act="soVNeu">+ Vertrag</button>' : tab === 'pakete' ? (so.p ? '<button class="btn pri" data-act="pkNeu">+ Paket</button>' : '') : tab === 'kinder' ? '' : '<button class="btn pri" data-act="soNeu">+ Sponsor</button>'}</div>${html}`;
};
/* Sponsoring-Pakete: Paket mit Optionen (Betrag, Verwendung, unbegrenzt oder Anzahl), Bildern und WhatsApp-Bild. Öffentlich: Prospekt sponsoring.html und Formular (Funktion sponsor_pakete_web). */
const PK_PROSPEKT = 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/sponsoring.html';
const PK_FORM = 'https://www.holdsport.net/klub/fc-frauenfeld--2/sider/sponsoring';
const PK_STATUS = {entwurf: ['Entwurf', ''], aktiv: ['Aktiv', 'pau'], archiv: ['Archiv', '']};
const pkBild = p => /^https:\/\//i.test(p || '') ? p : ptBild(p);
const pkVergeben = o => (ui.so?.v || []).filter(v => v.paket === o.id && (!v.ende || v.ende >= soHeute())).length;
const pkFrei = o => o.unbegrenzt !== false ? Infinity : Math.max(0, (+o.anzahl || 0) - pkVergeben(o));
const pkSlug = t => psuNorm(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'option';
function pkOptZeile(o, i, neueBilder = {}){
  const f = (k, l, v, st = '', typ = 'text') => `<label style="display:flex;flex-direction:column;gap:2px;font-size:12px;color:#6b7280;${st}">${l}<input data-f="${k}" type="${typ}" ${typ === 'number' ? 'step="any"' : ''} value="${esc(v ?? '')}" style="width:100%"></label>`;
  return `<div data-pko="${i}" style="border:1px solid #e5e7eb;border-radius:8px;padding:10px 12px;margin:0 0 8px;display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px 12px;align-items:end"><input type="hidden" data-f="id" value="${esc(o.id || '')}">
    ${f('name', 'Option', o.name)}${f('betrag', 'CHF', o.betrag, '', 'number')}${f('preisText', 'Preis-Text (z. B. CHF 2\'000 pro Jahr)', o.preisText)}
    ${f('aufteilung', 'Verwendung (z. B. 500.– Logodruck / 1000.– an FCF)', o.aufteilung, 'grid-column:1/3')}${f('hinweis', 'Hinweis (freiwillig)', o.hinweis)}
    ${f('ende', 'Ende (leer = wie Paket)', o.ende, '', 'date')}
    ${f('kurz', 'Satz fürs WhatsApp-Bild (freiwillig, z. B. Ihr Logo vorne auf dem Tenü aller Mädchenteams)', o.kurz, 'grid-column:1/-1')}
    <label style="display:flex;flex-direction:column;gap:2px;font-size:12px;color:#6b7280">Rhythmus<select data-f="rhythmus"><option value="">wie Paket</option>${Object.entries(SO_RHYTHMUS).map(([k, l]) => `<option value="${k}" ${o.rhythmus === k ? 'selected' : ''}>${esc(l.split(' (')[0])}</option>`).join('')}</select></label>
    <div style="display:flex;gap:8px;align-items:center"><label class="chk" style="margin:0"><input type="checkbox" data-f="unbegrenzt" ${o.unbegrenzt !== false ? 'checked' : ''}> unbegrenzt</label><span style="font-size:12px;color:#6b7280">sonst Anzahl</span><input data-f="anzahl" type="number" min="1" value="${esc(o.anzahl ?? 1)}" style="width:60px"></div>
    <div style="display:flex;gap:8px;align-items:center;justify-content:flex-end">${o.id && o.unbegrenzt === false ? `<span class="tag ${pkFrei(o) ? 'eins' : ''}">${pkVergeben(o)} vergeben</span>` : ''}<button type="button" class="btn sm" data-pkweg="${i}" title="Option entfernen">✕ entfernen</button></div>
    <div style="grid-column:1/-1;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12px;color:#6b7280"><input type="hidden" data-f="bild" value="${esc(o.bild || '')}">Bild zur Option (freiwillig)
      ${o.bild ? `<img src="${esc(neueBilder[o.bild]?.url || pkBild(o.bild))}" alt="" style="height:54px;background:#fff;border:1px solid #ddd;border-radius:4px"><button type="button" class="btn sm" data-pkobweg="${i}">✕ Bild entfernen</button>` : `<input type="file" accept="image/*" data-pkobild="${i}">`}</div></div>`;
}
function pkDialog(p){
  const neu = !p.id, tids = D.teams.filter(t => t.aktiv !== false && !['VORSTAND', 'KOORD', 'EVENTS', 'MATERIAL', 'SPEZIAL', 'MEDIEN', 'SPONSORING', 'SCHIRI', 'MINISCHIRI'].includes(t.id)).map(t => t.id);
  const gruppen = [...new Set((ui.so.p || []).map(x => x.gruppe).filter(Boolean))];
  let opt = (p.optionen || []).map(o => ({...o})), bilder = [...(p.bilder || [])], waBild = p.waBild || null;
  const optBild = {};   // neu gewählte Bilder der Optionen, werden erst beim Speichern hochgeladen
  const optHtml = () => opt.map((o, i) => pkOptZeile(o, i, optBild)).join('');
  const bilderHtml = () => bilder.map((b, i) => `<span style="display:inline-block;position:relative;margin:0 6px 6px 0"><img src="${esc(pkBild(b))}" alt="" style="height:70px;background:#fff;border:1px solid #ddd"><button type="button" class="btn sm" data-pkbweg="${i}" style="position:absolute;top:2px;right:2px;padding:0 5px">✕</button></span>`).join('');
  dialog(neu ? 'Neues Sponsoring-Paket' : p.titel, `<div class="grid2">
    ${ff('titel', 'Titel', p.titel)}<label>Gruppe (Rubrik im Prospekt)<input name="gruppe" list="pkGr" value="${esc(p.gruppe || '')}"><datalist id="pkGr">${gruppen.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
    ${ff('untertitel', 'Untertitel', p.untertitel, 'text', 'full')}
    <label class="full">Beschreibung (Leerzeile = neuer Absatz; Zeilen mit «+ Titel: Text» werden Kacheln)<textarea name="beschreibung" rows="7">${esc(p.beschreibung || '')}</textarea></label>
    <label class="full">Das erhalten Sie (Gegenleistungen)<textarea name="leistungen" rows="2">${esc(p.leistungen || '')}</textarea></label>
    ${ff('laufzeit', 'Laufzeit (Text)', p.laufzeit, 'text', 'full')}
    ${ff('beginn', 'Beginn (für Verträge)', p.beginn, 'date')}${ff('ende', 'Ende (leer = offen)', p.ende, 'date')}
    <label>Rhythmus<select name="rhythmus">${Object.entries(SO_RHYTHMUS).map(([k, l]) => `<option value="${k}" ${(p.rhythmus || 'einmalig') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${fs('status', 'Status', p.status || 'entwurf', Object.entries(PK_STATUS).map(([k, [l]]) => [k, l]))}
    ${ff('pos', 'Reihenfolge im Prospekt', p.pos ?? ((ui.so.p || []).length + 1) * 10, 'number')}
    <div><label class="chk"><input type="checkbox" name="teamWahl" ${p.teamWahl ? 'checked' : ''}> Team im Formular wählen lassen</label><label class="chk"><input type="checkbox" name="spieler" ${p.spieler ? 'checked' : ''}> Spieler/in im Formular angeben</label></div>
    <div class="full"><b style="font-size:13px">Teams</b> <span class="hint">werden in die Verträge übernommen; keins = Verein</span>
      <div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:4px">${tids.map(id => `<label class="chk" style="margin:0"><input type="checkbox" data-pkteam="${esc(id)}" ${(p.teams || []).includes(id) ? 'checked' : ''}> ${esc(tname(id))}</label>`).join('')}</div></div>
    <div class="full"><b style="font-size:13px">Bilder im Prospekt</b><div id="pkBilder" style="margin-top:4px">${bilderHtml()}</div><input type="file" id="pkBildNeu" accept="image/*" multiple></div>
    <div class="full"><b style="font-size:13px">Bild für WhatsApp</b> <span class="hint">z. B. ein Plakat; freiwillig; die App erstellt immer ein Hochkantbild pro Element und fürs ganze Paket</span>
      <div id="pkWa" style="margin-top:4px">${waBild ? `<img src="${esc(pkBild(waBild))}" alt="" style="height:90px;background:#fff;border:1px solid #ddd"> <button type="button" class="btn sm" data-pkwaweg="1">✕ entfernen</button>` : ''}</div><input type="file" id="pkWaNeu" accept="image/*"></div></div>
    <h3 style="margin:14px 0 4px">Optionen</h3><p class="hint" style="margin:0 0 6px">Jede Option ist einzeln buchbar. «unbegrenzt» = beliebig oft (z. B. Gold-Sponsor). Ohne Haken gilt die Anzahl: sind alle mit laufendem Vertrag vergeben, verschwindet die Option aus Prospekt und Formular.</p>
    <div id="pkOpt">${optHtml()}</div>
    <button type="button" class="btn sm" data-pkoneu="1" style="margin-top:6px">+ Option</button>`,
    `${neu ? '' : '<button type="button" class="btn gefahr" data-pkdel="1" style="margin-right:auto">🗑 Löschen</button>'}<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`);
  const body = $('#dlgBody');
  const optLesen = () => [...body.querySelectorAll('#pkOpt [data-pko]')].map(tr => { const o = {}; tr.querySelectorAll('[data-f]').forEach(el => { o[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value.trim(); }); return o; });
  body.onclick = e => {
    const t = e.target;
    if (t.dataset.pkoneu) { opt = optLesen(); opt.push({unbegrenzt: true}); $('#pkOpt').innerHTML = optHtml(); }
    else if (t.dataset.pkweg != null) { opt = optLesen(); opt.splice(+t.dataset.pkweg, 1); $('#pkOpt').innerHTML = optHtml(); }
    else if (t.dataset.pkobweg != null) { opt = optLesen(); opt[+t.dataset.pkobweg].bild = ''; $('#pkOpt').innerHTML = optHtml(); }
    else if (t.dataset.pkbweg != null) { bilder.splice(+t.dataset.pkbweg, 1); $('#pkBilder').innerHTML = bilderHtml(); }
    else if (t.dataset.pkwaweg) { waBild = null; $('#pkWa').innerHTML = ''; }
  };
  body.onchange = e => { const t = e.target; if (t.dataset.pkobild == null || !t.files[0]) return;
    const k = 'neu:' + uid('b'); optBild[k] = {datei: t.files[0], url: URL.createObjectURL(t.files[0])}; opt = optLesen(); opt[+t.dataset.pkobild].bild = k; $('#pkOpt').innerHTML = optHtml(); };
  const hoch = async (file, art) => { const blob = await ptBlob(file, art === 'wa' ? 1600 : 1400), pfad = `pakete/${p.id || 'neu'}-${art}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.jpg`;
    await sbStorage('POST', `object/${PT_BUCKET}/${pfad}`, blob, {'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000'}); return pfad; };
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData(), b = e.currentTarget;
    if (!f.titel.trim()) return toast('Titel fehlt');
    const id = p.id || pkSlug(f.titel), ids = new Set((ui.so.p || []).filter(x => x.id !== p.id).flatMap(x => (x.optionen || []).map(o => o.id)));
    if (neu && (ui.so.p || []).some(x => x.id === id)) return toast('Ein Paket mit diesem Titel gibt es schon');
    const os = optLesen().filter(o => o.name);
    if (!os.length) return toast('Mindestens eine Option erfassen');
    for (const o of os) { if (!o.id) { let k = `${id}-${pkSlug(o.name)}`, n = 2; while (ids.has(k)) k = `${id}-${pkSlug(o.name)}-${n++}`; o.id = k; } if (ids.has(o.id)) return toast(`Options-Kennung ${o.id} gibt es schon in einem anderen Paket`); ids.add(o.id);
      o.betrag = o.betrag === '' ? null : +o.betrag; o.anzahl = o.unbegrenzt ? null : Math.max(1, +o.anzahl || 1); if (!o.preisText && o.betrag) o.preisText = `CHF ${chf0(o.betrag)}`;
      for (const k of ['rhythmus', 'aufteilung', 'hinweis', 'kurz', 'bild', 'ende']) if (!o[k]) delete o[k]; if (o.anzahl == null) delete o.anzahl; }
    if (f.beginn && [f.ende, ...os.map(o => o.ende)].some(x => x && x < f.beginn)) return toast('Ende liegt vor dem Beginn');
    b.disabled = true; b.textContent = 'Speichere …';
    try {
      p = {...p, id};
      for (const file of $('#pkBildNeu').files) bilder.push(await hoch(file, 'bild'));
      for (const o of os) if (optBild[o.bild]) { const n = optBild[o.bild]; n.pfad = n.pfad || await hoch(n.datei, 'option'); o.bild = n.pfad; }
      if ($('#pkWaNeu').files[0]) waBild = await hoch($('#pkWaNeu').files[0], 'wa');
      await soSpeichern('sponsor_pakete', {id, titel: f.titel.trim(), untertitel: f.untertitel.trim() || null, gruppe: f.gruppe.trim() || null, beschreibung: f.beschreibung.trim() || null, leistungen: f.leistungen.trim() || null,
        laufzeit: f.laufzeit.trim() || null, beginn: f.beginn || null, ende: f.ende || null, rhythmus: f.rhythmus, status: f.status, pos: f.pos === '' ? 0 : +f.pos, teamWahl: f.teamWahl, spieler: f.spieler,
        teams: [...body.querySelectorAll('[data-pkteam]:checked')].map(x => x.dataset.pkteam), bilder, waBild, optionen: os});
      ui.so.p.sort((a, c) => (a.pos || 0) - (c.pos || 0));
      $('#dlg').close('cancel'); toast('Paket gespeichert'); render();
    } catch(err){ b.disabled = false; b.textContent = 'Speichern'; toast('Nicht gespeichert: ' + err.message); } };
  const del = $('#dlgFoot [data-pkdel]'); if (del) del.onclick = async () => { $('#dlg').close('cancel');
    if (!await frage(`Paket «${p.titel}» löschen? Besser auf «Archiv» stellen, dann bleibt es erhalten. Verträge bleiben in jedem Fall bestehen.`, 'Löschen', true)) return pkDialog(p);
    try { await sbDelete('sponsor_pakete', ['id'], {id: p.id}); ui.so.p = ui.so.p.filter(x => x.id !== p.id); toast('Gelöscht'); render(); } catch(err){ toast('Nicht gelöscht: ' + err.message); } };
}
/* Bild und Text für WhatsApp kommen aus pakete-bild.js, dieselbe Datei nutzen Webseite und Prospekt («Weitersagen») */
const pkBildModul = () => gsLadeJs('pakete-bild.js?v=' + APP_VERSION.replace(/\D/g, ''), () => window.FCFPaketBild).then(() => window.FCFPaketBild);
const pkNurFrei = p => ({...p, optionen: (p.optionen || []).filter(o => pkFrei(o) > 0)});
const PK_ARTEN = [['angebot', 'Angebot'], ['frage', 'Frage']];
async function pkWhatsapp(p, o, art = 'angebot'){
  let M; try { M = await pkBildModul(); } catch(e){ return toast('Das Bild konnte nicht geladen werden: ' + e.message); }
  const q = pkNurFrei(p);
  const arten = [...PK_ARTEN, ...(!o && p.waBild ? [['eigen', 'Eigenes Bild']] : [])], fertig = {};
  dialog(`WhatsApp: ${o ? o.name.split(': ')[0] : p.titel}`, `<div style="display:flex;gap:14px;flex-wrap:wrap"><div style="flex:0 0 220px"><div id="pkWaArt" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px"></div><div id="pkWaVor"><p class="muted">Bild wird erstellt …</p></div></div>
    <label style="flex:1;min-width:240px">Text<textarea id="pkWaText" rows="${o ? 11 : 14}" style="width:100%;font-size:14px">${esc(M.text(q, o))}</textarea></label></div>
    <p class="hint"><b id="pkWaTipp"></b> «Teilen» öffnet auf dem Handy direkt WhatsApp mit Bild und Text, dort den Chat wählen. Am Computer öffnet sich WhatsApp mit dem Text, das Bild ist kopiert: im Chat ins Textfeld klicken und einfügen (Cmd+V oder Ctrl+V).${p.status !== 'aktiv' ? ' <b>Achtung: Das Paket ist noch nicht aktiv, der Link zeigt es erst, wenn es aktiv ist.</b>' : ''}</p>`,
    `<button class="btn" value="cancel">Schliessen</button><button type="button" class="btn" data-pkw="bild" disabled>⬇ Bild</button><button type="button" class="btn" data-pkw="text">⧉ Text kopieren</button><button type="button" class="btn pri" data-pkw="teilen" disabled>Teilen</button>`);
  let datei = null, url = null; const box = $('#pkWaVor');
  const zeigen = async a => { art = a; datei = null; $('#pkWaArt').innerHTML = arten.map(([k, l]) => `<button type="button" class="btn sm ${k === a ? 'pri' : ''}" data-pkart="${k}">${l}</button>`).join('');
    $('#dlgFoot').querySelectorAll('[data-pkw=bild],[data-pkw=teilen]').forEach(b => { b.disabled = true; });
    try { fertig[a] = fertig[a] || (a === 'eigen' ? await fetch(pkBild(p.waBild)).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }) : await M.bild(q, o, a)); }
    catch(e){ if (box.isConnected && art === a) box.innerHTML = '<p class="muted">Das Bild konnte nicht geladen werden.</p>'; return; }
    if (!box.isConnected || art !== a) return;
    datei = new File([fertig[a]], `FCF-${o ? o.id : p.id}-${a}.jpg`, {type: fertig[a].type || 'image/jpeg'}); M.bereit(datei); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(fertig[a]);
    box.innerHTML = `<img src="${url}" alt="" style="width:220px;border:1px solid #ddd;border-radius:4px">`; $('#dlgFoot').querySelectorAll('[data-pkw]').forEach(b => { b.disabled = false; }); };
  $('#pkWaArt').onclick = e => { const a = e.target.dataset.pkart; if (a && a !== art) zeigen(a); };
  $('#dlgFoot').onclick = async e => { const w = e.target.dataset.pkw; if (!w) return; const t = $('#pkWaText').value;
    if (w === 'text') { try { await navigator.clipboard.writeText(t); toast('Text kopiert'); } catch(err){ $('#pkWaText').select(); toast('Text markiert, mit Ctrl+C kopieren'); } }
    if (!datei) return;
    if (w === 'bild') { const a = document.createElement('a'); a.href = url; a.download = datei.name; a.click(); }
    if (w === 'teilen') { const m = await M.senden(datei, t); if (m) { toast(m); const h = $('#pkWaTipp'); if (h) h.textContent = m; } } };
  zeigen(art);
}
async function pkLink(p){
  const url = `${PK_PROSPEKT}#${p.id}`;
  try { await navigator.clipboard.writeText(url); toast('Link zum Paket kopiert'); } catch(e){ dialog('Link zum Paket', `<input readonly value="${esc(url)}" style="width:100%" onfocus="this.select()">`, '<button class="btn pri" value="cancel">Schliessen</button>'); }
}
function pkListe(){
  const so = ui.so;
  if (so.p == null) return '<div class="notice warn">Pakete sind noch nicht eingerichtet: Der Admin muss einmal das SQL «sponsor_pakete.sql» im Supabase SQL Editor ausführen.</div>';
  const f = ui.pkF || 'aktiv', l = so.p.filter(p => f === 'alle' || (p.status || 'entwurf') === f);
  return `<div class="toolbar" style="margin-bottom:8px;flex-wrap:wrap">${[['aktiv', 'Aktiv'], ['entwurf', 'Entwürfe'], ['archiv', 'Archiv'], ['alle', 'Alle']].map(([k, t]) => `<button class="btn sm ${f === k ? 'pri' : ''}" data-act="pkF" data-id="${k}">${t}</button>`).join('')}
      <span class="sp"></span><a class="btn sm" href="${PK_PROSPEKT}" target="_blank" rel="noopener">📖 Prospekt öffnen</a></div>
    <div class="card"><div class="tw"><table class="pktab"><thead><tr><th class="ns"></th><th class="ns">Paket</th><th class="ns">Optionen</th></tr></thead><tbody>
    ${l.map(p => { const st = PK_STATUS[p.status] || PK_STATUS.entwurf, b = p.waBild || (p.bilder || [])[0];
      return `<tr><td>${b ? `<img src="${esc(pkBild(b))}" alt="" style="height:44px;width:44px;object-fit:cover;border-radius:4px">` : ''}</td>
        <td><div data-act="pkEdit" data-id="${esc(p.id)}" style="cursor:pointer"><span class="hint">${esc(p.gruppe || '')}</span><br><b>${esc(p.titel)}</b> <span class="tag ${st[1]}">${st[0]}</span></div>
          <div style="margin-top:6px;white-space:nowrap"><button class="btn sm" data-act="pkEdit" data-id="${esc(p.id)}">✎ Bearbeiten</button> <button class="btn sm" data-act="pkWa" data-id="${esc(p.id)}" title="WhatsApp-Post mit Bild">💬 WhatsApp</button> <a class="btn sm" href="${PK_PROSPEKT}#${esc(p.id)}" target="_blank" rel="noopener" title="Im Prospekt ansehen (nur aktive Pakete)">👁</a> <button class="btn sm" data-act="pkLink" data-id="${esc(p.id)}" title="Link kopieren">🔗</button></div></td>
        <td style="font-size:13px;white-space:normal;min-width:300px">${(p.optionen || []).map(o => { const fr = pkFrei(o); return `<div style="display:flex;gap:6px 12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:4px 0"><span${fr === 0 ? ' style="opacity:.5;text-decoration:line-through"' : ''}>${esc(o.name)} <span class="muted">${esc(o.preisText || '')}</span>${o.unbegrenzt === false ? ` <span class="tag ${fr ? 'eins' : ''}">${fr ? `${fr} frei` : 'vergeben'}</span>` : ''}</span>${fr === 0 ? '' : `<span style="white-space:nowrap">${PK_ARTEN.map(([k, l]) => `<button class="btn sm" data-act="pkWaOpt" data-id="${esc(p.id)}|${esc(o.id)}|${k}" title="Hochkantbild für WhatsApp">💬 ${l}</button>`).join(' ')}</span>`}</div>`; }).join('')}</td>
</tr>`; }).join('') || '<tr><td colspan="3" class="muted">Keine Pakete in dieser Auswahl.</td></tr>'}
    </tbody></table></div><p class="hint">Aktive Pakete erscheinen im Prospekt und im Formular «Sponsor werden». Begrenzte Optionen verschwinden, sobald alle mit laufendem Vertrag vergeben sind (Vertrag mit dieser Option erfassen).</p></div>`;
}
async function soSpeichern(tab, o){
  const r = await sb(`${tab}?on_conflict=id`, {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=representation'}, body: JSON.stringify({...o, geaendertAm: new Date().toISOString(), geaendertVon: src.user})});
  if (!r?.length) throw new Error('Keine Berechtigung');
  const key = {sponsoren: 's', sponsor_vertraege: 'v', sponsor_rechnungen: 'r', sponsor_pakete: 'p', kinder_beitraege: 'k'}[tab], l = ui.so[key], i = l.findIndex(x => x.id === r[0].id); if (i < 0) l.push(r[0]); else l[i] = r[0];
  return r[0];
}
async function soLogoHoch(s, file){
  const blob = await ptBlob(file, 600, true), pfad = `sponsoren/${s.id}-${Date.now().toString(36)}.png`;
  await sbStorage('POST', `object/${PT_BUCKET}/${pfad}`, blob, {'Content-Type': 'image/png', 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000'});
  if (s.logo && s.logo.startsWith('sponsoren/')) sbStorage('DELETE', `object/${PT_BUCKET}/${s.logo}`).catch(() => {});
  return pfad;
}
function soDialog(s){
  const neu = !s.id, vs = neu ? [] : ui.so.v.filter(v => v.sponsorId === s.id);
  dialog(neu ? 'Neuer Sponsor' : s.firma, `<div class="grid2">
    ${ff('firma', 'Firma bzw. Name', s.firma)}${ff('logoText', 'Name auf der Webseite (falls anders)', s.logoText)}
    ${ff('kontakt', 'Kontaktperson', s.kontakt)}${ff('email', 'E-Mail', s.email, 'email')}
    ${ff('telefon', 'Telefon', s.telefon)}${ff('webseite', 'Webseite', s.webseite, 'url')}
    ${ff('adresse', 'Adresse', s.adresse)}<div class="grid2" style="gap:8px">${ff('plz', 'PLZ', s.plz)}${ff('ort', 'Ort', s.ort)}</div>
    ${ff('bexioNr', 'Kontakt-Nr. in Bexio', s.bexioNr)}<label>Logo${s.logo ? ` <img src="${esc(ptBild(s.logo))}" alt="" style="height:26px;vertical-align:middle;background:#fff">` : ''}<input type="file" name="logoDatei" accept="image/*"></label>
    <label class="full">Notiz<textarea name="notiz" rows="2">${esc(s.notiz || '')}</textarea></label>
    <label class="chk"><input type="checkbox" name="aktiv" ${s.aktiv !== false ? 'checked' : ''}> Aktiv (inaktive erscheinen nie auf der Webseite)</label></div>
    ${neu ? '' : `<h3 style="margin:14px 0 6px">Verträge</h3><div class="tw"><table><tbody>${vs.map(v => { const st = soStatus(v); return `<tr><td>${esc(v.leistung)}</td><td>${esc(soTeams(v))}</td><td class="n">${v.betrag != null ? chf(v.betrag) : ''}</td><td>${esc(soDatum(v.beginn) || 'offen')} – ${esc(soDatum(v.ende) || 'unbefristet')}</td><td><span class="tag ${st[1]}">${st[0]}</span></td><td><button type="button" class="btn sm" data-sov="${esc(v.id)}">✎</button></td></tr>`; }).join('') || '<tr><td class="muted">Noch kein Vertrag.</td></tr>'}</tbody></table></div><button type="button" class="btn sm" data-sov="neu" style="margin-top:6px">+ Vertrag</button>`}`,
    `${neu ? '' : '<button type="button" class="btn gefahr" data-sodel="1" style="margin-right:auto">🗑 Löschen</button>'}<button class="btn" value="cancel" formnovalidate>Schliessen</button><button class="btn pri" value="ok">Speichern</button>`);
  const speichern = async () => { const f = formData(); if (!f.firma.trim()) { toast('Firma fehlt'); return null; }
    const o = {id: s.id || uid('so'), firma: f.firma.trim(), logoText: f.logoText.trim() || null, kontakt: f.kontakt.trim() || null, email: f.email.trim() || null, telefon: f.telefon.trim() || null, webseite: f.webseite.trim() || null, adresse: f.adresse.trim() || null, plz: f.plz.trim() || null, ort: f.ort.trim() || null, bexioNr: f.bexioNr.trim() || null, notiz: f.notiz.trim() || null, aktiv: f.aktiv, logo: s.logo || null, anmeldungId: s.anmeldungId || null};
    const file = $('#dlgBody [name=logoDatei]').files[0]; if (file) o.logo = await soLogoHoch(o, file);
    return soSpeichern('sponsoren', o); };
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const b = e.currentTarget; b.disabled = true; b.textContent = 'Speichere …';
    try { const r = await speichern(); if (!r) { b.disabled = false; b.textContent = 'Speichern'; return; } $('#dlg').close('cancel'); toast('Gespeichert'); render(); } catch(err){ b.disabled = false; b.textContent = 'Speichern'; toast('Nicht gespeichert: ' + err.message); } };
  $('#dlgBody').onclick = async e => { const v = e.target.closest('[data-sov]')?.dataset.sov; if (!v) return; $('#dlg').close('cancel'); soVDialog(v === 'neu' ? {sponsorId: s.id, rhythmus: 'saison', aufWebseite: true, teams: []} : ui.so.v.find(x => x.id === v)); };
  const del = $('#dlgFoot [data-sodel]'); if (del) del.onclick = async () => { $('#dlg').close('cancel');
    if (!await frage(`${s.firma} mit allen Verträgen und Rechnungseinträgen endgültig löschen? Besser «Aktiv» ausschalten, dann bleibt die Geschichte erhalten.`, 'Löschen', true)) return soDialog(s);
    try { await sbDelete('sponsoren', ['id'], {id: s.id}); ui.so.s = ui.so.s.filter(x => x.id !== s.id); ui.so.v = ui.so.v.filter(x => x.sponsorId !== s.id); ui.so.r = ui.so.r.filter(x => x.sponsorId !== s.id); toast('Gelöscht'); render(); } catch(err){ toast('Nicht gelöscht: ' + err.message); } };
}
function soVDialog(v){
  if (v.paket === 'kind') return kpDialog(v);
  const neu = !v.id, so = ui.so, tids = D.teams.filter(t => t.aktiv !== false && !['VORSTAND', 'KOORD', 'EVENTS', 'MATERIAL', 'SPEZIAL', 'MEDIEN', 'SPONSORING', 'SCHIRI', 'MINISCHIRI'].includes(t.id)).map(t => t.id);
  dialog(neu ? 'Neuer Vertrag' : 'Vertrag bearbeiten', `<div class="grid2">
    <label class="full">Paket / Option <span class="hint">füllt die Felder aus; begrenzte Optionen gelten damit als vergeben</span><select name="paketOpt"><option value="">– ohne Paket –</option>${(so.p || []).filter(p => p.id !== 'kind').map(p => `<optgroup label="${esc(p.titel)}${p.status !== 'aktiv' ? ' (' + esc(PK_STATUS[p.status]?.[0] || p.status) + ')' : ''}">${(p.optionen || []).map(o => { const fr = pkFrei(o); return `<option value="${esc(o.id)}" ${v.paket === o.id ? 'selected' : ''}>${esc(o.name)}${o.preisText ? ' · ' + esc(o.preisText) : ''}${fr === Infinity ? '' : fr ? ` · ${fr} frei` : ' · vergeben'}</option>`; }).join('')}</optgroup>`).join('')}</select></label>
    <label class="full">Sponsor<select name="sponsorId">${so.s.filter(s => s.aktiv !== false || s.id === v.sponsorId).map(s => `<option value="${esc(s.id)}" ${s.id === v.sponsorId ? 'selected' : ''}>${esc(s.firma)}</option>`).join('')}</select></label>
    <label>Leistung<input name="leistung" list="soLeist" value="${esc(v.leistung || '')}"><datalist id="soLeist">${SO_LEISTUNGEN.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
    ${ff('betrag', 'Betrag CHF (pro Rhythmus)', v.betrag, 'number')}
    <label>Rhythmus<select name="rhythmus">${Object.entries(SO_RHYTHMUS).map(([k, l]) => `<option value="${k}" ${v.rhythmus === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" name="aufWebseite" ${v.aufWebseite !== false ? 'checked' : ''}> Logo auf der Webseite zeigen</label>
    ${ff('beginn', 'Beginn', v.beginn, 'date')}${ff('ende', 'Ende (leer = unbefristet)', v.ende, 'date')}
    <p class="full hint" id="soMatchball" style="margin:0" hidden>Matchball: Für ein einzelnes Spiel Rhythmus «einmalig» und als Beginn das Spieldatum wählen. Das Logo erscheint dann auf der Startseite der Webseite beim nächsten Heimspiel und danach im Matchbericht. Ohne Team gilt es für die Herren 1. Mannschaft, für die Frauen das Team wählen.</p>
    <p class="full hint" id="soMatchbericht" style="margin:0" hidden>Matchbericht: Das Logo steht bei jedem Matchbericht des gewählten Teams mit «präsentiert von», auf der Teamseite, der Startseite und im Bericht. Es zählt der Vertrag am Spieltag. Ohne Team erscheint nichts.</p>
    <div class="full"><b style="font-size:13px">Teams</b> <span class="hint">keins gewählt = Vereinssponsor (Seite «Sponsoren»)</span>
      <div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:4px">${tids.map(id => `<label class="chk" style="margin:0"><input type="checkbox" data-soteam="${esc(id)}" ${(v.teams || []).includes(id) ? 'checked' : ''}> ${esc(tname(id))}</label>`).join('')}</div></div>
    <label class="full">Notiz (z. B. Kündigungsfrist, Gegenleistung)<textarea name="notiz" rows="2">${esc(v.notiz || '')}</textarea></label></div>`,
    `${neu ? '' : '<button type="button" class="btn gefahr" data-sovdel="1" style="margin-right:auto">🗑 Löschen</button>'}<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`);
  const mbHinweis = () => { const l = $('#dlgBody [name=leistung]').value.trim(); $('#soMatchball').hidden = !/^matchball/i.test(l); $('#soMatchbericht').hidden = !/^matchbericht/i.test(l); }; $('#dlgBody [name=leistung]').oninput = mbHinweis; mbHinweis();
  const pkVon = id => { for (const p of so.p || []) { const o = (p.optionen || []).find(x => x.id === id); if (o) return [p, o]; } return []; };
  $('#dlgBody [name=paketOpt]').onchange = e => { const [p, o] = pkVon(e.target.value), F = n => $(`#dlgBody [name=${n}]`); if (!o) return;
    F('leistung').value = `${o.name}${p.titel !== o.name ? ' · ' + p.titel : ''}`; if (o.betrag != null) F('betrag').value = o.betrag; F('rhythmus').value = o.rhythmus || p.rhythmus || 'einmalig';
    if (!F('beginn').value) F('beginn').value = p.beginn && p.beginn > soHeute() ? p.beginn : soHeute(); if (o.ende || p.ende) F('ende').value = o.ende || p.ende;
    if ((p.teams || []).length) $('#dlgBody').querySelectorAll('[data-soteam]').forEach(x => { x.checked = p.teams.includes(x.dataset.soteam); }); mbHinweis(); };
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData(), b = e.currentTarget;
    if (!f.sponsorId) return toast('Zuerst einen Sponsor erfassen'); if (!f.leistung.trim()) return toast('Leistung fehlt');
    if (/^matchbericht/i.test(f.leistung.trim()) && !$('#dlgBody').querySelector('[data-soteam]:checked')) return toast('Matchbericht: bitte das Team wählen');
    if (f.beginn && f.ende && f.ende < f.beginn) return toast('Ende liegt vor dem Beginn');
    b.disabled = true;
    try { await soSpeichern('sponsor_vertraege', {id: v.id || uid('sv'), sponsorId: f.sponsorId, leistung: f.leistung.trim(), paket: f.paketOpt || null, paketId: (f.paketOpt && pkVon(f.paketOpt)[0]?.id) || null, betrag: f.betrag === '' ? null : +f.betrag, rhythmus: f.rhythmus, aufWebseite: f.aufWebseite, beginn: f.beginn || null, ende: f.ende || null, notiz: f.notiz.trim() || null,
        teams: [...$('#dlgBody').querySelectorAll('[data-soteam]:checked')].map(x => x.dataset.soteam)});
      $('#dlg').close('cancel'); toast('Vertrag gespeichert'); render(); } catch(err){ b.disabled = false; toast('Nicht gespeichert: ' + err.message); } };
  const del = $('#dlgFoot [data-sovdel]'); if (del) del.onclick = async () => { $('#dlg').close('cancel');
    if (!await frage(`Vertrag «${v.leistung}» löschen? Erfasste Rechnungen bleiben ohne Vertragsbezug erhalten.`, 'Löschen', true)) return soVDialog(v);
    try { await sbDelete('sponsor_vertraege', ['id'], {id: v.id}); ui.so.v = ui.so.v.filter(x => x.id !== v.id); toast('Gelöscht'); render(); } catch(err){ toast('Nicht gelöscht: ' + err.message); } };
}
/* Kinder-Patronate: Topf pro Saison (supabase/kinder_patronat.sql). Patrone sind Verträge mit paket «kind», ihre Rechnung zählt erst bezahlt.
   Einsätze (Mitgliederbeitrag oder Fussballcamp) sehen nur Admin und Geschäftsstelle, ohne Namen, nur mit der Rechnungsnummer aus Bexio. */
const KP_BETRAG = 450, KP_AB = 2027, KP_DANK = {anonym: 'anonym', name: 'Name', logo: 'Logo'}, KP_ART = {beitrag: 'Mitgliederbeitrag', camp: 'Fussballcamp'};
const kpDarfEinsatz = () => istAdmin() || istGS();
const kpName = j => `${j}/${String(j + 1).slice(2)}`;
const kpJahrVon = d => +d.slice(0, 4) - (+d.slice(5, 7) >= 7 ? 0 : 1);
const kpSaisonVon = d => kpName(kpJahrVon(d));
const kpStartJahr = () => { const h = soHeute(); return Math.max(KP_AB, +h.slice(0, 4) - (+h.slice(5, 7) >= 4 ? 0 : 1)); };   /* ab April zählt ein neues Patronat für die nächste Saison */
const kpLaufend = () => kpName(Math.max(KP_AB, kpJahrVon(soHeute())));
const kpSaisons = () => { const j = kpJahrVon(soHeute()), n = Math.max(KP_AB, j + 1), s = new Set((ui.so.topf || []).map(t => t.saison).concat(ui.so.v.filter(v => v.paket === 'kind').map(v => kpSaisonVon(v.beginn)))); for (let i = Math.max(KP_AB, j); i <= n; i++) s.add(kpName(i)); return [...s].sort().reverse(); };
async function kpLaden(){
  const [topf, k] = await Promise.all([sb('rpc/kinder_topf', {method: 'POST', body: '{}'}).catch(() => null), kpDarfEinsatz() ? sb('kinder_beitraege?select=*&order=datum.desc').catch(() => []) : []]);
  Object.assign(ui.so, {topf, k: k || []});
}
/* Stand einer Saison: Übertrag aus allen früheren, bezahlt, eingesetzt, frei */
function kpStand(sa){
  const l = ui.so.topf || [], t = l.find(x => x.saison === sa) || {}, n = x => +x || 0, vor = l.filter(x => x.saison < sa).reduce((a, x) => a + n(x.bezahlt) - n(x.eingesetzt), 0);
  return {vor, bezahlt: n(t.bezahlt), eingesetzt: n(t.eingesetzt), camp: n(t.camp), anzahl: n(t.anzahl), frei: vor + n(t.bezahlt) - n(t.eingesetzt)};
}
const kpKinder = n => n === 1 ? '1 Kind' : `${n} Kinder`;
const kpRechnung = v => { const l = ui.so.r.filter(r => r.vertragId === v.id); return l.find(r => r.status !== 'storniert') || l[0]; };
function kpListe(){
  const so = ui.so, sa = ui.kpS ||= kpLaufend(), t = kpStand(sa), vs = so.v.filter(v => v.paket === 'kind' && kpSaisonVon(v.beginn) === sa), ein = so.k.filter(k => k.saison === sa), darf = kpDarfEinsatz();
  const kpi = (l, v, sub, st = '') => `<div class="kpi"${st}><div class="l">${l}</div><div class="v">CHF ${chf0(v)}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
  const nKind = Math.floor(t.frei / KP_BETRAG);
  return `<div class="toolbar" style="margin-bottom:10px">Saison <select data-kps>${kpSaisons().map(x => `<option ${x === sa ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
    <div class="kpis">${kpi('Übertrag aus der letzten Saison', t.vor)}${kpi('Bezahlt', t.bezahlt)}${kpi('Eingesetzt', t.eingesetzt, [t.anzahl ? kpKinder(t.anzahl) : '', t.camp ? `CHF ${chf0(t.camp)} fürs Fussballcamp` : ''].filter(Boolean).join(', '))}${kpi('Frei im Topf', t.frei, t.frei < 0 ? 'mehr eingesetzt als bezahlt, bitte prüfen' : nKind ? `reicht noch für ${kpKinder(nKind)}` : 'reicht nicht für ein ganzes Kind', ` style="border-color:var(--${t.frei < 0 ? 'accent' : 'ok'})"`)}</div>
    <div class="kpgrid"><div class="card"><div class="toolbar" style="margin-bottom:6px"><b>Patrone</b><span class="sp"></span><button class="btn pri" data-act="kpNeu">+ Patron</button></div>
      <div class="tw"><table><thead><tr><th class="ns">Patron</th><th class="ns n">CHF</th><th class="ns">Rechnung</th><th class="ns">Dank</th></tr></thead><tbody>
      ${vs.map(v => { const s = soS(v.sponsorId), r = kpRechnung(v); return `<tr><td data-act="soVEdit" data-id="${esc(v.id)}" style="cursor:pointer" title="Bearbeiten"><b>${esc(s?.firma || '?')}</b></td><td class="n">${chf0(v.betrag)}</td>
        <td><select data-kpr="${esc(v.id)}" aria-label="Stand der Rechnung">${r ? '' : '<option value="">noch keine</option>'}${Object.entries(SO_RSTATUS).map(([k, [l]]) => `<option value="${k}" ${r?.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
        <td>${KP_DANK[v.dank] || 'anonym'}${v.dank === 'logo' && !s?.logo ? ' <span class="hint">Logo fehlt</span>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="4" class="muted">Noch keine Patrone in dieser Saison.</td></tr>'}
      </tbody></table></div><p class="hint">Erst bezahlte Beträge zählen für den Topf. Auf der Webseite steht nur, wer es wünscht und bezahlt hat.</p></div>
    <div class="card"><div class="toolbar" style="margin-bottom:6px"><b>Eingesetzt</b><span class="sp"></span>${darf ? `<button class="btn pri" data-act="kpEinsatz" ${t.frei > 0 ? '' : 'disabled title="Im Topf liegt nichts mehr"'}>+ Einsatz</button>` : ''}</div>
      ${darf ? `<div class="tw"><table><thead><tr><th class="ns">Datum</th><th class="ns n">CHF</th><th class="ns">Wofür</th><th class="ns">Rechnung in Bexio</th></tr></thead><tbody>
      ${ein.map(k => `<tr data-act="kpEinsatzEdit" data-id="${esc(k.id)}" style="cursor:pointer"><td>${esc(soDatum(k.datum))}</td><td class="n">${chf(k.betrag)}</td><td>${KP_ART[k.art] || ''}</td><td>${esc(k.bexioNr || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Noch nichts eingesetzt.</td></tr>'}
      </tbody></table></div><p class="hint">Bitte keinen Namen eintragen. Die Nummer führt nur in Bexio zur Familie. Diese Liste sehen nur Admins und die Geschäftsstelle. Was Ende Saison übrig bleibt, geht in die nächste Saison oder ans Fussballcamp.</p>` : '<p class="hint">Die einzelnen Einsätze sehen nur Admins und die Geschäftsstelle.</p>'}</div></div>`;
}
async function kpStatus(id, st){
  const v = ui.so.v.find(x => x.id === id), r = v && kpRechnung(v); if (!v || !st) return;
  try { await soSpeichern('sponsor_rechnungen', r ? {...r, status: st} : {id: 'sr-' + v.id, vertragId: v.id, sponsorId: v.sponsorId, periode: `S ${kpSaisonVon(v.beginn)}`, betrag: +v.betrag, status: st, text: `Kinder-Patronat, Saison ${kpSaisonVon(v.beginn)}`}); await kpLaden(); toast('Gespeichert'); }
  catch(e){ toast('Nicht gespeichert: ' + e.message); }
  render();
}
const kpZeit = sa => ({beginn: `${sa.slice(0, 4)}-07-01`, ende: `${+sa.slice(0, 4) + 1}-06-30`});
const kpVertrag = (a, x, sponsorId) => ({id: 'sv-' + a.id, sponsorId, leistung: 'Kinder-Patronat', paket: 'kind', paketId: 'kind', betrag: x.betrag ?? KP_BETRAG, rhythmus: 'einmalig', aufWebseite: false, dank: KP_DANK[x.dank] ? x.dank : 'anonym', teams: [], notiz: 'Aus Online-Anfrage', ...kpZeit(kpName(kpStartJahr()))});
function kpDialog(v){
  const neu = !v.id, so = ui.so, r = neu ? null : kpRechnung(v), bez = r?.status === 'bezahlt', sa = neu ? ui.kpS || kpLaufend() : kpSaisonVon(v.beginn);
  dialog(neu ? 'Neues Kinder-Patronat' : 'Kinder-Patronat bearbeiten', `<div class="form">
    <label class="full">Patron<select name="sponsorId" ${bez ? 'disabled' : ''}>${neu ? '<option value="">– neu erfassen –</option>' : ''}${so.s.filter(s => s.aktiv !== false || s.id === v.sponsorId).map(s => `<option value="${esc(s.id)}" ${s.id === v.sponsorId ? 'selected' : ''}>${esc(s.firma)}</option>`).join('')}</select></label>
    ${neu ? `<div class="full form" id="kpNeuP">${ff('firma', 'Name der Person oder Firma', '')}${ff('email', 'E-Mail', '', 'email')}${ff('adresse', 'Adresse', '')}${ff('plz', 'PLZ', '')}${ff('ort', 'Ort', '')}</div>` : ''}
    <label>Betrag CHF<input name="betrag" type="number" step="any" min="1" value="${esc(v.betrag ?? KP_BETRAG)}" ${bez ? 'disabled' : ''}></label>
    <label>Saison<select name="saison" ${bez ? 'disabled' : ''}>${[...new Set([sa, ...kpSaisons()])].map(x => `<option ${x === sa ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
    <label class="full">Dank auf der Webseite<select name="dank"><option value="anonym">Nein, anonym</option><option value="name" ${v.dank === 'name' ? 'selected' : ''}>Ja, mit Namen</option><option value="logo" ${v.dank === 'logo' ? 'selected' : ''}>Ja, mit Logo (Firmen)</option></select></label>
    <p class="full hint" style="margin:0">Nur nennen, wer es ausdrücklich wünscht. Logo und «Name auf der Webseite» stehen beim Sponsor.${bez ? ' Das Patronat ist bezahlt, darum sind Patron, Betrag und Saison fest.' : ''}</p>
    <label class="full">Notiz<textarea name="notiz" rows="2">${esc(v.notiz || '')}</textarea></label></div>`,
    `${neu || bez ? '' : '<button type="button" class="btn gefahr" data-kpdel="1" style="margin-right:auto">🗑 Löschen</button>'}${neu ? '' : '<button type="button" class="btn" data-kpso="1">Sponsor öffnen</button>'}<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`);
  const wahl = $('#dlgBody [name=sponsorId]'); if (neu) wahl.onchange = () => { $('#kpNeuP').hidden = !!wahl.value; $('#kpNeuP').style.display = wahl.value ? 'none' : ''; };
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const F = n => $(`#dlgBody [name=${n}]`)?.value.trim() || '', b = e.currentTarget, betrag = +F('betrag'); let sid = F('sponsorId');
    if (!sid && !F('firma')) return toast('Name fehlt'); if (!(betrag > 0)) return toast('Betrag fehlt');
    b.disabled = true;
    try {
      if (!sid) { const s = await soSpeichern('sponsoren', {id: uid('so'), firma: F('firma'), email: F('email') || null, adresse: F('adresse') || null, plz: F('plz') || null, ort: F('ort') || null, aktiv: true}); sid = s.id; wahl.insertAdjacentHTML('beforeend', `<option value="${esc(sid)}">${esc(s.firma)}</option>`); wahl.value = sid; }
      await soSpeichern('sponsor_vertraege', {id: v.id || uid('sv'), sponsorId: sid, leistung: v.leistung || 'Kinder-Patronat', paket: 'kind', paketId: 'kind', betrag, rhythmus: 'einmalig', aufWebseite: false, dank: F('dank'), teams: [], notiz: F('notiz') || null, ...kpZeit(F('saison'))});
      if (r && !bez && (+r.betrag !== betrag || r.sponsorId !== sid || r.periode !== `S ${F('saison')}`)) await soSpeichern('sponsor_rechnungen', {...r, betrag, sponsorId: sid, periode: `S ${F('saison')}`, text: `Kinder-Patronat, Saison ${F('saison')}`});
      ui.kpS = F('saison'); $('#dlg').close('cancel'); toast('Gespeichert'); render();
    } catch(err){ b.disabled = false; toast('Nicht gespeichert: ' + err.message); } };
  const auf = $('#dlgFoot [data-kpso]'); if (auf) auf.onclick = () => { $('#dlg').close('cancel'); const s = soS(v.sponsorId); if (s) soDialog(s); };
  const del = $('#dlgFoot [data-kpdel]'); if (del) del.onclick = async () => { $('#dlg').close('cancel');
    if (!await frage('Dieses Kinder-Patronat löschen? Der Sponsor bleibt erhalten.', 'Löschen', true)) return kpDialog(v);
    try { await sbDelete('sponsor_vertraege', ['id'], {id: v.id}); ui.so.v = ui.so.v.filter(x => x.id !== v.id); toast('Gelöscht'); render(); } catch(err){ toast('Nicht gelöscht: ' + err.message); } };
}
function kpEinsatz(k){
  const neu = !k.id, sa = k.saison || ui.kpS, frei = kpStand(sa).frei + (neu ? 0 : +k.betrag);
  dialog(neu ? 'Aus dem Topf einsetzen' : 'Einsatz bearbeiten', `<div class="form">
    <p class="full" style="margin:0">Saison ${esc(sa)}, frei im Topf: <b>CHF ${chf(frei)}</b></p>
    <label class="full">Wofür<select name="art"><option value="beitrag">Mitgliederbeitrag eines Kindes</option><option value="camp" ${k.art === 'camp' ? 'selected' : ''}>Fussballcamp, günstiger für alle Kinder</option></select></label>
    ${ff('betrag', 'Betrag CHF', k.betrag ?? Math.min(KP_BETRAG, frei), 'number')}${ff('datum', 'Datum', k.datum || soHeute(), 'date')}
    <label class="full"><span id="kpNrL"></span><input name="bexioNr" value="${esc(k.bexioNr || '')}" placeholder="z. B. RE-10234"></label>
    <p class="full hint" style="margin:0">Bitte keinen Namen eintragen, nur die Nummer aus Bexio.</p></div>`,
    `${neu ? '' : '<button type="button" class="btn gefahr" data-kpdel="1" style="margin-right:auto">🗑 Löschen</button>'}<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`);
  const art = $('#dlgBody [name=art]'), l = () => { $('#kpNrL').textContent = art.value === 'camp' ? 'Rechnung in Bexio (freiwillig)' : 'Rechnung in Bexio'; }; art.onchange = l; l();
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const f = formData(), b = e.currentTarget, betrag = +f.betrag;
    if (!(betrag > 0)) return toast('Betrag fehlt'); if (betrag > frei + .001) return toast(`Der Topf reicht nicht, frei sind CHF ${chf(frei)}`);
    if (f.art !== 'camp' && !f.bexioNr.trim()) return toast('Rechnungsnummer aus Bexio fehlt'); if (!f.datum) return toast('Datum fehlt');
    b.disabled = true;
    try { await soSpeichern('kinder_beitraege', {id: k.id || uid('kb'), saison: sa, datum: f.datum, betrag, art: f.art, bexioNr: f.bexioNr.trim() || null}); await kpLaden(); $('#dlg').close('cancel'); toast('Gespeichert'); render(); }
    catch(err){ b.disabled = false; toast(/duplicate|unique/i.test(err.message) ? 'Diese Rechnungsnummer ist schon erfasst' : 'Nicht gespeichert: ' + err.message); } };
  const del = $('#dlgFoot [data-kpdel]'); if (del) del.onclick = async () => { $('#dlg').close('cancel');
    if (!await frage('Diesen Einsatz löschen? Der Betrag liegt danach wieder im Topf.', 'Löschen', true)) return kpEinsatz(k);
    try { await sbDelete('kinder_beitraege', ['id'], {id: k.id}); await kpLaden(); toast('Gelöscht'); render(); } catch(err){ toast('Nicht gelöscht: ' + err.message); } };
}
document.addEventListener('change', e => { const t = e.target; if (t.dataset?.kps !== undefined) { ui.kpS = t.value; render(); } else if (t.dataset?.kpr) kpStatus(t.dataset.kpr, t.value); });
async function soRechnen(pid){
  const p = soPeriode(pid), fa = soFaellig(pid);
  if (!fa.length) return toast('Nichts fällig');
  if (!await frage(`${fa.length} Rechnung(en) für ${p[1]} erfassen, total CHF ${chf(fa.reduce((a, v) => a + (+v.betrag || 0), 0))}? Danach in Bexio erstellen.`, 'Erfassen')) return;
  try { for (const v of fa) await soSpeichern('sponsor_rechnungen', {id: uid('sr'), vertragId: v.id, sponsorId: v.sponsorId, periode: p[0], betrag: +v.betrag, status: 'offen', text: `${v.leistung}${(v.teams || []).length ? ' ' + soTeams(v) : ''}, ${p[1]}`});
    toast(`${fa.length} Rechnung(en) erfasst`); } catch(e){ toast('Fehler: ' + e.message); }
  render();
}
function soCsv(pid){
  const p = soPeriode(pid), rs = ui.so.r.filter(r => r.periode === p[0] && r.status !== 'storniert');
  const rows = [['Bexio-Kontakt-Nr', 'Firma', 'Kontaktperson', 'Adresse', 'PLZ', 'Ort', 'E-Mail', 'Text', 'Betrag', 'Periode', 'Status', 'Bexio-Rechnungs-Nr', 'Referenz']]
    .concat(rs.map(r => { const s = soS(r.sponsorId) || {}; return [s.bexioNr, s.firma, s.kontakt, s.adresse, s.plz, s.ort, s.email, r.text, (+r.betrag || 0).toFixed(2), p[1], SO_RSTATUS[r.status]?.[0], r.bexioNr, r.id]; }));
  download(`Sponsoring_Rechnungen_${p[1].replace(/[^\w]+/g, '_')}.csv`, csv(rows), 'text/csv'); toast(`${rs.length} Zeilen exportiert`);
}
async function soRPatch(id, feld, wert){
  const r = ui.so.r.find(x => x.id === id); if (!r) return;
  try { await soSpeichern('sponsor_rechnungen', {...r, [feld]: wert || null, ...(feld === 'status' ? {status: wert} : {})}); if (feld === 'status') await kpLaden(); toast('Gespeichert'); if (feld === 'status') render(); } catch(e){ toast('Nicht gespeichert: ' + e.message); }
}
/* Aus einer Sponsoring-Anfrage (Neuanmeldungen) einen Sponsor mit Vertragsentwürfen anlegen; Logo wird ins öffentliche Logo-Verzeichnis kopiert */
async function soAusAnfrage(a){
  const d = a.daten || {};
  if (!ui.so?.s) { ui.so = {}; await soLaden(); }
  if (ui.so.err) return toast(ui.so.err === 'fehlt' ? 'Sponsoren sind noch nicht eingerichtet' : ui.so.err);
  const gleich = (x, y) => String(x || '').trim().toLowerCase() === String(y || '').trim().toLowerCase(), kind = (d.paketeDetails || []).find(x => x.id === 'kind');
  const da = ui.so.s.find(s => s.anmeldungId === a.id) || ui.so.s.find(s => gleich(s.firma, d.firma) && (d.kinder?.art !== 'privat' || gleich(s.email, d.email || a.email)));
  if (da && kind) {
    try {
      const f = (a.dateien || []).find(x => x.typ === 'logo');
      if (f && !da.logo) await soSpeichern('sponsoren', {...da, logo: await soLogoHoch(da, await (await fetch(await anmDateiUrl(f.pfad))).blob())});
      if (!ui.so.v.some(v => v.id === 'sv-' + a.id)) await soSpeichern('sponsor_vertraege', kpVertrag(a, kind, da.id));
      await anmPatch(a, {checkliste: anmHaken(a, 'sponsor')}).catch(() => {});
    } catch(e){ return toast('Nicht übernommen: ' + e.message); }
    anmZu(); toast(`${da.firma} gibt es schon, Kinder-Patronat ergänzt`); ui.view = 'sponsoren'; if (ui.so.topf) { ui.soTab = 'kinder'; ui.kpS = null; } render(); return;
  }
  if (da) { anmZu(); toast(`${da.firma} gibt es schon`); ui.view = 'sponsoren'; ui.soTab = 'sponsoren'; render(); return soDialog(da); }
  const s = {id: uid('so'), firma: d.firma || a.nachname, logoText: d.logoText || null, kontakt: `${d.vorname || ''} ${d.nachname || ''}`.trim() || null, email: d.email || a.email, telefon: d.telefon || null, webseite: d.webseite || null, adresse: d.adresse || null, plz: d.plz || null, ort: d.ort || null, aktiv: true, anmeldungId: a.id, notiz: d.bemerkung ? 'Anfrage: ' + d.bemerkung : null, logo: null};
  try {
    const f = (a.dateien || []).find(x => x.typ === 'logo');
    if (f) s.logo = await soLogoHoch(s, await (await fetch(await anmDateiUrl(f.pfad))).blob());
    await soSpeichern('sponsoren', s);
    const start = soHeute(), optEnde = id => (ui.so.p || []).flatMap(p => p.optionen || []).find(o => o.id === id)?.ende;   // eigenes Ende der Option geht dem Ende des Pakets vor
    for (const x of (d.paketeDetails || [])) await soSpeichern('sponsor_vertraege', x.id === 'kind' ? kpVertrag(a, x, s.id) : {id: uid('sv'), sponsorId: s.id, leistung: `${x.option}${x.paket && x.paket !== x.option ? ' · ' + x.paket : ''}${x.spieler && d.spieler ? ' ' + d.spieler : ''}`, paket: x.id, paketId: x.paketId || null,
      betrag: x.betrag ?? null, rhythmus: SO_RHYTHMUS[x.rhythmus] ? x.rhythmus : 'einmalig', aufWebseite: !x.spieler, beginn: x.beginn && x.beginn > start ? x.beginn : start, ende: optEnde(x.id) || x.ende || null,
      teams: (x.teams || []).length ? x.teams : a.teamId && x.team ? [a.teamId] : [], notiz: `Aus Online-Anfrage (${x.preis || 'Preis offen'}), Betrag und Laufzeit prüfen`});
    if (!(d.paketeDetails || []).length) for (const t of (d.paketeText || [])) { const m = t.match(/CHF ([\d']+)/), betrag = m ? +m[1].replace(/'/g, '') : null, lst = t.replace(/\s*\(.*\)$/, '').split(':')[0];
      await soSpeichern('sponsor_vertraege', {id: uid('sv'), sponsorId: s.id, leistung: lst + (d.spieler && /Spieler/.test(lst) ? ' ' + d.spieler : ''), betrag, rhythmus: /pro Jahr/.test(t) ? 'jahr' : /einmalig|ab CHF|Heimspiel/.test(t) && !/Saison/.test(t) ? 'einmalig' : 'saison', aufWebseite: !/Spieler/.test(lst), beginn: start, ende: null, teams: a.teamId && !/Spieler/.test(lst) ? [a.teamId] : [], notiz: 'Aus Online-Anfrage, Betrag und Laufzeit prüfen'}); }
    await anmPatch(a, {checkliste: anmHaken(a, 'sponsor')}).catch(() => {});
    anmZu(); toast(`${s.firma} als Sponsor angelegt, Verträge prüfen`); ui.view = 'sponsoren'; ui.soTab = 'sponsoren'; render(); soDialog(s);
  } catch(e){ toast('Nicht übernommen: ' + e.message); }
}
function soCode(){
  const code = t => `<div class="fcf-sponsoren" data-team="${t}" data-titel="Unsere Sponsoren" data-link="https://www.holdsport.net/klub/fc-frauenfeld--2/sider/sponsoring"></div>\n<script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/sponsoren-widget.js"><\/script>`;
  dialog('Code für die Webseite', `<p class="hint" style="margin-top:0">In Holdsport einen Einbettungs-Block einfügen. data-team = Team-ID (leer = Vereinssponsoren ohne Team). Es erscheinen nur Sponsoren mit laufendem Vertrag und «Logo auf der Webseite». data-verein="ja" zeigt zusätzlich die Vereinssponsoren, data-link den Knopf «Sponsor werden».</p><textarea rows="4" style="width:100%;font-family:monospace;font-size:12px" readonly>${esc(code('DAMEN1'))}</textarea>`, '<button class="btn pri" value="cancel">OK</button>');
}
document.addEventListener('change', e => { const t = e.target;
  if (t.matches?.('select[data-act=soPer]')) { ui.soPer = t.value; render(); }
  else if (t.dataset?.sor) soRPatch(t.dataset.id, t.dataset.sor, t.value.trim());
});
document.addEventListener('input', e => { if (e.target.id === 'soQ') { ui.soQ = e.target.value; const p = e.target.selectionStart; render(); const i = $('#soQ'); if (i) { i.focus(); i.setSelectionRange(p, p); } } });
/* Startseite: Stufe pro Sponsor (Hauptsponsor, Goldpartner, Partner), leer = automatisch aus dem laufenden Vertrag (Platin, Gold, Silber), und Reihenfolge.
   Öffentlich über sponsoren_start() und das Widget sponsoren-widget.js mit data-ansicht="start". Sponsor ohne jeden Vertrag erscheint nur mit gesetzter Stufe. */
const SO_STUFEN = {haupt: 'Hauptsponsor', gold: 'Goldpartner', partner: 'Partner', aus: 'nicht auf Startseite'};
const SO_STUFE_ORD = ['haupt', 'gold', 'partner', 'aus'];
const soLaufendWeb = s => ui.so.v.filter(v => v.sponsorId === s.id && v.aufWebseite && soLaeuft(v));
function soAutoStufe(s){
  const r = Math.max(0, ...soLaufendWeb(s).map(v => v.paket === 'platin' || /^platin/i.test(v.leistung) ? 3 : v.paket === 'gold' || /^gold/i.test(v.leistung) ? 2 : v.paket === 'silber' || /^silber/i.test(v.leistung) ? 1 : 0));
  return ['aus', 'partner', 'gold', 'haupt'][r];
}
const soStartMoeglich = s => s.aktiv !== false && (soLaufendWeb(s).length > 0 || !ui.so.v.some(v => v.sponsorId === s.id && v.paket !== 'kind'));
const soStufe = s => soStartMoeglich(s) ? s.startStufe || soAutoStufe(s) : 'aus';
const soStartSort = l => l.slice().sort((a, b) => (a.startPos ?? 999) - (b.startPos ?? 999) || String(a.firma).localeCompare(String(b.firma), 'de'));
function soStartListe(){
  const so = ui.so, gr = SO_STUFE_ORD.map(k => [k, soStartSort(so.s.filter(s => soStufe(s) === k))]);
  const zeile = (s, i, n) => { const vs = soLaufendWeb(s), auto = soAutoStufe(s), ok = soStartMoeglich(s);
    return `<tr${ok ? '' : ' style="opacity:.55"'}><td style="white-space:nowrap">${soStufe(s) !== 'aus' ? `<button class="btn sm" data-act="soStartPos" data-id="${esc(s.id)}|-1" ${i ? '' : 'disabled'} title="nach vorne">↑</button><button class="btn sm" data-act="soStartPos" data-id="${esc(s.id)}|1" ${i < n - 1 ? '' : 'disabled'} title="nach hinten">↓</button>` : ''}</td>
      <td>${s.logo ? `<img src="${esc(ptBild(s.logo))}" alt="" referrerpolicy="no-referrer" style="height:30px;max-width:90px;object-fit:contain;background:#fff">` : ''}</td>
      <td><a data-act="soEdit" data-id="${esc(s.id)}" style="cursor:pointer"><b>${esc(s.firma)}</b></a></td>
      <td>${vs.length ? esc(vs.map(v => v.leistung + (v.ende ? ` · bis ${soDatum(v.ende)}` : '')).join(', ')) : ok ? '<span class="hint">ohne Vertrag</span>' : s.aktiv === false ? '<span class="hint">inaktiv</span>' : '<span class="hint">kein laufender Vertrag mit Logo auf der Webseite</span>'}</td>
      <td>${ok ? `<select data-sostufe="${esc(s.id)}"><option value="">automatisch (${esc(SO_STUFEN[auto])})</option>${SO_STUFE_ORD.map(k => `<option value="${k}" ${s.startStufe === k ? 'selected' : ''}>${esc(SO_STUFEN[k])}</option>`).join('')}</select>` : ''}</td></tr>`; };
  return `<div class="card"><div class="toolbar" style="flex-wrap:wrap;margin-bottom:6px"><b>Sponsoren auf der Startseite</b><span class="sp"></span><button class="btn" data-act="soStartVorschau">👁 Vorschau</button>${istAdmin() || istGS() ? '<button class="btn" data-act="soStartCode">⧉ Code</button>' : ''}</div>
    <p class="hint" style="margin-top:0">Hauptsponsoren erscheinen gross, Goldpartner mittel, Partner als Band, das bei vielen Logos langsam durchläuft. «automatisch» nimmt die Stufe aus dem laufenden Vertrag (Platin → Hauptsponsor, Gold → Goldpartner, Silber → Partner). Ein Sponsor ohne Vertrag (z. B. Donatoren) erscheint, sobald du eine Stufe wählst. Abgelaufene Verträge verschwinden von selbst. Mit ↑ ↓ legst du die Reihenfolge fest.</p>
    <div class="tw"><table><thead><tr><th class="ns" style="width:76px"></th><th class="ns">Logo</th><th class="ns">Sponsor</th><th class="ns">Laufender Vertrag</th><th class="ns">Stufe auf der Startseite</th></tr></thead>
    ${gr.map(([k, l]) => `<tbody><tr><td colspan="5" style="background:var(--panel2);font-weight:700">${esc(k === 'aus' ? 'Nicht auf der Startseite' : SO_STUFEN[k])} <span class="hint">(${l.length})</span></td></tr>${l.map((s, i) => zeile(s, i, k === 'aus' ? 0 : l.length)).join('') || '<tr><td colspan="5" class="muted">keine</td></tr>'}</tbody>`).join('')}</table></div></div>`;
}
async function soPatch(id, o){
  const r = await sb(`sponsoren?id=eq.${encodeURIComponent(id)}`, {method: 'PATCH', headers: {Prefer: 'return=representation'}, body: JSON.stringify({...o, geaendertAm: new Date().toISOString(), geaendertVon: src.user})});
  if (!r?.length) throw new Error('Keine Berechtigung');
  const l = ui.so.s, i = l.findIndex(x => x.id === id); if (i >= 0) l[i] = r[0]; return r[0];
}
async function soStufeSetzen(id, v){
  const s = soS(id); if (!s) return;
  const st = v || null, neu = st || soAutoStufe(s), pos = soStartSort(ui.so.s.filter(x => x.id !== id && soStufe(x) === neu)).reduce((m, x) => Math.max(m, x.startPos || 0), 0) + 1;
  try { await soPatch(id, {startStufe: st, startPos: pos}); toast(`${s.firma}: ${SO_STUFEN[soStufe(soS(id))]}`); } catch(e){ toast('Nicht gespeichert: ' + e.message); }
  render();
}
async function soStartPos(id, dir){
  const s = soS(id), l = soStartSort(ui.so.s.filter(x => soStufe(x) === soStufe(s))), i = l.indexOf(s), j = i + dir;
  if (!s || j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]];
  try { for (const [k, x] of l.entries()) if (x.startPos !== k + 1) await soPatch(x.id, {startPos: k + 1}); } catch(e){ toast('Nicht gespeichert: ' + e.message); }
  render();
}
const SO_START_CODE = '<div class="fcf-sponsoren" data-ansicht="start" data-link="https://www.holdsport.net/klub/fc-frauenfeld--2/sider/sponsoring"></div>\n<script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/sponsoren-widget.js"><\/script>';
function soStartVorschau(){
  dialog('Vorschau Startseite', '<div style="background:#fff;color:#111;padding:16px;border-radius:8px"><div class="fcf-sponsoren" data-ansicht="start" data-link="#"></div></div><p class="hint">So erscheinen die Sponsoren auf der Startseite der Webseite. Änderungen sind sofort live.</p>', '<button class="btn pri" value="cancel">Schliessen</button>');
  $('#dlg').style.width = 'min(1000px,96vw)'; $('#dlg').addEventListener('close', () => $('#dlg').style.width = '', {once: true});
  const sc = document.createElement('script'); sc.src = 'sponsoren-widget.js?v=' + Date.now(); document.body.appendChild(sc);
}
function soStartCode(){
  dialog('Code für die Startseite', `<p class="hint" style="margin-top:0">In Holdsport auf der Startseite einen Einbettungs-Block einfügen und diesen Code einsetzen. Die Logos kommen live aus diesem Tab.</p><textarea readonly rows="4" style="width:100%;font-family:monospace;font-size:12px" onfocus="this.select()">${esc(SO_START_CODE)}</textarea>`, '<button class="btn pri" value="cancel">Schliessen</button>');
}
document.addEventListener('change', e => { const t = e.target; if (t.dataset?.sostufe) soStufeSetzen(t.dataset.sostufe, t.value); });
const SO_ACTS = {
  soTab: id => { ui.soTab = id; render(); },
  soVf: id => { ui.soVf = id; render(); },
  soNeuLaden: () => { if (ui.so) ui.so.s = null; render(); },
  soNeu: () => soDialog({aktiv: true}),
  soEdit: id => { const s = soS(id); if (s) soDialog(s); },
  soVNeu: () => { if (!ui.so.s.length) return toast('Zuerst einen Sponsor erfassen'); soVDialog({sponsorId: ui.so.s[0].id, rhythmus: 'saison', aufWebseite: true, teams: []}); },
  soVEdit: id => { const v = ui.so.v.find(x => x.id === id); if (v) soVDialog(v); },
  soRechnen: id => soRechnen(id),
  soCsv: id => soCsv(id),
  soCode: () => soCode(),
  soStartPos: x => { const [id, d] = String(x).split('|'); soStartPos(id, +d); },
  soStartVorschau: () => soStartVorschau(),
  soStartCode: () => soStartCode(),
  kpNeu: () => kpDialog({}),
  kpEinsatz: () => kpEinsatz({}),
  kpEinsatzEdit: id => { const k = ui.so.k.find(x => x.id === id); if (k) kpEinsatz(k); },
  pkF: id => { ui.pkF = id; render(); },
  pkNeu: () => pkDialog({status: 'entwurf', rhythmus: 'einmalig', optionen: [{unbegrenzt: true}], teams: []}),
  pkEdit: id => { const p = ui.so.p.find(x => x.id === id); if (p) pkDialog(p); },
  pkWaOpt: id => { const [pid, oid, art] = id.split('|'), p = ui.so.p.find(x => x.id === pid), o = (p?.optionen || []).find(x => x.id === oid); if (o) pkWhatsapp(p, o, art); },
  pkWa: id => { const p = ui.so.p.find(x => x.id === id); if (p) pkWhatsapp(p); },
  pkLink: id => { const p = ui.so.p.find(x => x.id === id); if (p) pkLink(p); },
};
