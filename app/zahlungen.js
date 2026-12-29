"use strict";
/* ---------- Zahlungslauf: alles Freigegebene aus beiden Spuren bezahlen ---------- */
const zlDarf = () => src?.kind !== 'sb' || ((istAdmin() || istGS()) && !src.vorschau);
const abBox = (nr, name, wert, sub, o = {}) => `<${o.go ? 'a' : 'div'} class="hjs${o.aus ? ' aus' : ''}${o.warn ? ' warn' : ''}"${o.go ? ` data-act="abGo" ${o.go}` : ''}><span class="hjk">${nr} · ${name}</span><b>${wert}</b><span class="hjk">${sub}</span></${o.go ? 'a' : 'div'}>`;
V.abschluss = () => {
  const head = pageTop(`Halbjahresabschluss`, true, true);
  if (src?.kind === 'sb' && istTrainer()) return head + '<div class="card"><p class="muted">Nur für Sportchef, Geschäftsstelle und Admin.</p></div>';
  const s = S(), hj = ui.hj, et = erfTeams(s, hj), nZ = et.reduce((a, r) => a + r.n, 0), nOff = et.reduce((a, r) => a + r.offen, 0), tL = et.filter(r => r.offen);
  const pm = personenMitBetrag(s, hj), bst = pid => s.belege[hj]?.[pid]?.status, aus = pm.filter(x => bst(x.p.id) === 'ausbezahlt'), bereit = pm.filter(x => bst(x.p.id) !== 'ausbezahlt' && !s.belege[hj]?.[x.p.id]?.nachtrag && entFreiPerson(s, hj, x.p.id));
  const ez = entZuord(s, hj), eN = k => ez.filter(z => entSt(s, hj, z) === k).length, eGo = k => `data-v="erfassung" data-tab="${k}"`, sGo = k => `data-v="spesen" data-tab="${k}"`;
  const spR = spMeineTeams(s).map(t => ({t, a: spAbr(s, t.id, hj) || {}, c: spCalc(s, t.id, hj)})), spN = st => spR.filter(r => (r.a.status || 'offen') === st);
  const spBeg = spN('offen').filter(r => r.c.ein.length).length, spFrei = spN('geprueft'), zl = zlDarf() ? 'data-v="zahlungslauf"' : '';
  const spur = (farbe, titel, sub, boxen) => `<div class="card"><h2><span><span class="hjdot" style="background:${farbe}"></span>${titel}</span> <small>${sub}</small></h2><div class="hjl">${boxen}</div></div>`;
  const tids = [...new Set(et.map(r => r.t.id).concat(spR.map(r => r.t.id)))].map(id => idx.t[id]).filter(Boolean).sort((a, b) => num(a.pos) - num(b.pos));
  const rows = tids.map(t => ({t, e: et.find(r => r.t.id === t.id), sp: spR.find(r => r.t.id === t.id)}));
  return head + spur('#5b8def', 'Entschädigung', 'pro Person, Lohn- und Spesenanteil',
      abBox(1, 'Erfassen', `${ez.length - eN('fehlt')} / ${ez.length}`, 'Funktionen erfasst', {warn: eN('fehlt'), go: eGo('fehlt')}) +
      abBox(2, 'Bestätigen', eN('erfasst'), 'erfasst, beim Bereich', {warn: eN('erfasst'), go: eGo('erfasst')}) + abBox(3, 'Freigeben', eN('bestaetigt'), 'bestätigt, beim Vorstand', {warn: eN('bestaetigt'), go: eGo('bestaetigt')}) +
      abBox(4, 'Zahlungslauf', bereit.length, `bereit · ${chf0(bereit.reduce((a, x) => a + x.a.netto, 0))} netto`, {go: zl}) +
      abBox(5, 'Ausbezahlt', `${aus.length} / ${pm.length}`, 'Personen', {go: 'data-v="auszahlung"'})) +
    spur('#e8913a', 'Teamspesen', 'pro Team, eine Zahlung',
      abBox(1, 'Erfassen', spN('offen').length, `offen, ${spBeg} begonnen`, {warn: spN('offen').length, go: sGo('offen')}) +
      abBox(2, 'Eingereicht', spN('eingereicht').length, 'zu prüfen', {warn: spN('eingereicht').length, go: sGo('eingereicht')}) +
      abBox(3, 'Freigegeben', spFrei.length, 'bereit zur Zahlung', {go: sGo('geprueft')}) +
      abBox(4, 'Zahlungslauf', chf0(spFrei.reduce((a, r) => a + r.c.auszahlung, 0)), 'im nächsten Lauf', {go: zl}) +
      abBox(5, 'Ausbezahlt', `${spN('ausbezahlt').length} / ${spR.length}`, 'Teams', {go: sGo('ausbezahlt')})) +
    `<div class="card"><h2>Pro Team</h2>${table('ab', [
      {key: 't', label: 'Team', v: r => r.t.name, h: r => `<b>${esc(r.t.name)}</b>`},
      {key: 'e', label: 'Entschädigung', v: r => r.e ? r.e.offen : -1, h: r => { if (!r.e) return '<span class="muted">–</span>'; const l = ez.filter(z => z.teamId === r.t.id), m = ['fehlt', ...ENT_STUFEN].find(k => l.some(z => entSt(s, hj, z) === k)); return m ? `<a data-act="erTeamOpen" data-id="${r.t.id}" style="cursor:pointer">${entZelle(m)}</a>` : '<span class="muted">–</span>'; }},
      {key: 'b', label: `Entschädigung ${HJk[hj]}`, n: 1, v: r => r.e?.ist || 0, h: r => r.e ? chf0(r.e.ist) : ''},
      {key: 's', label: 'Teamspesen', v: r => r.sp ? r.sp.a.status || 'offen' : '', h: r => !r.sp ? '<span class="muted">–</span>' : `<a data-act="spOpen" data-id="${r.t.id}" style="cursor:pointer"><span class="tag ${SP_STATUS[r.sp.a.status || 'offen'][1]}">${SP_STATUS[r.sp.a.status || 'offen'][0]}</span></a>${r.sp.c.ein.length ? ` <span class="muted">${chf0(r.sp.c.auszahlung)}</span>` : ''}`}
    ], rows)}<p class="hint">Entschädigung: Einsätze erfassen, Person sagt «Stimmt», Bereich bestätigt, Vorstand gibt frei. In den Zahlungslauf kommt eine Person, wenn alle ihre Funktionen freigegeben sind.</p></div>` + ztListe(s, hj);
};


V.zahlungslauf = () => {
  const head = pageTop('Zahlungslauf', true, true);
  if (!zlDarf()) return head + '<div class="card"><p class="muted">Nur für Admin und Geschäftsstelle.</p></div>';
  if (src?.kind === 'sb' && src.mfaSperre) return head + '<div class="card"><p>Der Zahlungslauf braucht IBAN und Adressen. Bitte zuerst oben mit 🔒 Freischalten entsperren.</p></div>';
  const s = S(), hj = ui.hj, alle = painZeilen(s, hj, {belege: true, spesen: true, nurOffen: true});
  const ok = alle.filter(z => !z.fehler), err = alle.filter(z => z.fehler), sum = l => l.reduce((a, z) => a + z.betrag, 0);
  const okE = ok.filter(z => z.art === 'beleg'), okS = ok.filter(z => z.art === 'spesen');
  const pm = personenMitBetrag(s, hj), ausN = pm.filter(x => s.belege[hj]?.[x.p.id]?.status === 'ausbezahlt').length;
  const abr = (s.spesenAbr || []).filter(a => a.halbjahr === hj && scOk(a.teamId)), spAus = abr.filter(a => a.status === 'ausbezahlt').length, spEin = abr.filter(a => a.status === 'eingereicht').length;
  const nSel = azSel(s, hj).size, nNichtFrei = pm.filter(x => { const b = s.belege[hj]?.[x.p.id]; return b?.status !== 'ausbezahlt' && !b?.nachtrag && !entFreiPerson(s, hj, x.p.id); }).length;
  const schritt = (nr, titel, inhalt) => `<div class="card"><h2><span><span class="zlnr">${nr}</span>${titel}</span></h2>${inhalt}</div>`;
  const filter = (nSel || ui.q.azTeam) ? `<div class="notice">Eingegrenzt${nSel ? ` auf ${nSel} ausgewählte Personen` : ''}${ui.q.azTeam ? ` auf ${esc(tname(ui.q.azTeam))}` : ''} (aus «Belege und Lohnausweise»). <a class="btn sm" data-act="zlFilterWeg">Alle zeigen</a></div>` : '';
  return head + filter +
    schritt(1, 'Was kommt in den Lauf', `<div class="kpis" style="margin-bottom:8px"><div class="kpi"><div class="l">Entschädigungen</div><div class="v">${okE.length}</div><div class="s">${chf(sum(okE))} netto</div></div><div class="kpi"><div class="l">Teamspesen bestätigt</div><div class="v">${okS.length}</div><div class="s">${chf(sum(okS))}</div></div><div class="kpi"><div class="l">Total</div><div class="v">${chf0(sum(ok))}</div><div class="s">${ok.length} Zahlungen</div></div></div>
      <p class="hint">Entschädigungen: Personen, deren Einsätze alle vom Vorstand freigegeben sind und die noch nicht ausbezahlt sind (Nachträge ausgenommen). Teamspesen: nur bestätigte.${nNichtFrei ? ` <b>${nNichtFrei} ${nNichtFrei === 1 ? 'Person wartet' : 'Personen warten'} noch auf Freigabe</b> <a class="btn sm" data-act="abGo" data-v="erfassung">Entschädigung</a>` : ''}${spEin ? ` <b>${spEin} Teamspesen eingereicht, aber noch nicht bestätigt.</b>` : ''}</p>`) +
    schritt(2, 'Prüfen', err.length ? `<p>${err.length} ${err.length === 1 ? 'Zahlung kann' : 'Zahlungen können'} nicht in die Datei. Sie bleiben offen und kommen in einen späteren Lauf, sobald die Angaben stimmen.</p>${table('zl', [
        {key: 'a', label: 'Art', v: r => r.art === 'spesen' ? 'Teamspesen ' + tname(r.tid) : 'Entschädigung'},
        {key: 'p', label: 'Empfänger', v: r => r.p ? pnameRev(r.p) : '', h: r => r.p ? `<a data-act="personDetail" data-id="${r.p.id}" style="cursor:pointer">${esc(pname(r.p))}</a>` : '<span class="muted">–</span>'},
        {key: 'b', label: 'CHF', n: 1, v: r => r.betrag, h: r => chf(r.betrag)},
        {key: 'f', label: 'Grund', v: r => r.fehler, h: r => `<span class="tag red">${esc(r.fehler)}</span>`}], err)}` : '<p><span class="tag pau">alles bereit</span> Alle Zahlungen haben IBAN und Adresse.</p>') +
    schritt(3, 'Dateien erstellen', `<p class="hint" style="margin-top:0">In der TKB-Datei kannst du einzelne Zahlungen abwählen. Hochladen im TKB E-Banking unter Zahlungen → Datei hochladen.</p><div class="toolbar"><button class="btn pri" data-act="painDatei">🏦 Zahlungsdatei TKB</button><button class="btn" data-act="bxDatei">📒 Buchungen Bexio</button></div>`) +
    schritt(4, 'Als bezahlt markieren', `<p class="hint" style="margin-top:0">Nach der Freigabe im E-Banking. Setzt Belege und Teamspesen der Datei auf «ausbezahlt» mit dem Ausführungsdatum. Stand: ${ausN} von ${pm.length} Personen und ${spAus} Teamspesen ausbezahlt.</p><div class="toolbar"><button class="btn" data-act="zlMarkieren" ${ok.length ? '' : 'disabled'}>✓ ${ok.length} Zahlungen als ausbezahlt markieren</button></div>${zlLaeufe(s, hj).map(l => `<div class="toolbar" style="margin-top:6px"><span class="tag pau">ausbezahlt</span><span>${zlDatum(l.datum)}: ${l.belege.length + l.spesen.length} Zahlungen, CHF ${chf(l.total)}</span><button class="btn sm" data-act="zlRueck" data-id="${esc(l.datum)}" title="Zu früh markiert? Zurück auf offen bzw. freigegeben">↺ Rückgängig</button></div>`).join('')}`) +
    schritt(5, 'Informieren', src?.kind === 'sb' && istAdmin() ? `<p class="hint" style="margin-top:0">Mail an alle mit Status «ausbezahlt», die noch keine Info haben. Ohne IBAN, AHV und Adresse im Mail. Die zuständige Bereichsleitung ist im CC, im Mail steht, wem man Fehler meldet. Die Teamspesen-Abrechnung sieht die Empfängerin in «Meine Entschädigung › Dokumente».</p><div class="toolbar"><button class="btn" data-act="belegInfoAlle">✉ Ausbezahlte informieren</button></div>` : '<p class="hint" style="margin-top:0">Info-Mails versendet der Admin. Belege und Abrechnungen liegen für alle in «Meine Entschädigung › Dokumente».</p>');
};
/* Eine Stufe zurück: ausbezahlt → freigegeben → eingereicht (eingereicht → offen ist «Zurück an Trainer») */
async function spStufeZurueck(tids){
  const s = S(), hj = ui.hj || 'H1'; tids = [].concat(tids).filter(t => t && spStatus(s, t, hj) !== 'offen');
  if (!tids.length) return;
  const aus = tids.filter(t => spStatus(s, t, hj) === 'ausbezahlt');
  if (aus.length && !await frage(`${aus.length === 1 ? `Teamspesen ${tname(aus[0])}` : `${aus.length} Teamspesen`} zurück auf «bestätigt»? Sie kommen dann wieder in den nächsten Zahlungslauf. Eine schon versandte Info-Mail bleibt versandt.`, 'Zurück auf freigegeben')) return;
  tids.forEach(t => { const a = spAbrSet(s, t, hj), st = a.status;
    if (st === 'ausbezahlt') { a.status = 'geprueft'; a.ausbezahltAm = ''; }
    else if (st === 'geprueft') { a.status = 'eingereicht'; a.geprueftAm = ''; a.geprueftVon = ''; }
    else if (st === 'eingereicht') a.status = 'offen'; });
  selSet('spTab').clear(); persist(); render();
  toast(tids.length === 1 ? `${tname(tids[0])}: zurück auf «${SP_STATUS[spStatus(s, tids[0], hj)][0]}»` : `${tids.length} Teams eine Stufe zurück`);
}
/* Bereits markierte Zahlungen eines Halbjahres, gruppiert nach Ausführungsdatum (ohne Nachträge) */
function zlLaeufe(s, hj){
  const m = {}, g = d => m[d] ||= {datum: d, belege: [], spesen: [], total: 0};
  personenMitBetrag(s, hj).forEach(({p, a}) => { const b = s.belege[hj]?.[p.id]; if (b?.status !== 'ausbezahlt' || b.nachtrag) return; const x = g(String(b.datum || '').slice(0, 10) || '–'); x.belege.push(p.id); x.total += a.netto; });
  (s.spesenAbr || []).filter(a => a.halbjahr === hj && a.status === 'ausbezahlt' && scOk(a.teamId)).forEach(a => { const x = g(String(a.ausbezahltAm || '').slice(0, 10) || '–'); x.spesen.push(a.teamId); x.total += spCalc(s, a.teamId, hj).auszahlung; });
  return Object.values(m).sort((x, y) => y.datum.localeCompare(x.datum));
}
const zlDatum = d => /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + 'T12:00').toLocaleDateString('de-CH') : 'ohne Datum';
async function zlRueck(datum){
  const s = S(), hj = ui.hj, l = zlLaeufe(s, hj).find(x => x.datum === datum); if (!l) return;
  const n = l.belege.length + l.spesen.length;
  if (!await frage(`Markierung vom ${zlDatum(datum)} rückgängig machen? ${n} Zahlungen (CHF ${chf(l.total)}) gehen zurück: Entschädigungen auf «offen», Teamspesen auf «bestätigt». Sie kommen dann wieder in den Zahlungslauf. Schon versandte Info-Mails bleiben versandt. Nur machen, wenn die Zahlung bei der Bank nicht ausgeführt wurde.`, 'Rückgängig machen', true)) return;
  l.belege.forEach(pid => { const b = s.belege[hj][pid]; b.status = 'offen'; delete b.datum; });
  l.spesen.forEach(tid => { const a = spAbr(s, tid, hj); if (a) { a.status = 'geprueft'; a.ausbezahltAm = ''; } });
  persist(); render(); toast(`${n} Zahlungen zurück auf offen bzw. freigegeben`);
}
function zlMarkieren(){
  const s = S(), hj = ui.hj, weg = ui.painWeg || new Set(), ok = painZeilen(s, hj, {belege: true, spesen: true, nurOffen: true}).filter(z => !z.fehler && !weg.has(z.ref));
  if (!ok.length) return toast('Keine offenen Zahlungen');
  dialog('Als ausbezahlt markieren', `<p>${ok.length} Zahlungen, total <b>${chf(ok.reduce((a, z) => a + z.betrag, 0))}</b>${weg.size ? ` (ohne ${weg.size} in der TKB-Datei abgewählte)` : ''}.</p><div class="form">${ff('datum', 'Ausführungsdatum', ui.painDatum || painNaechsterTag(), 'date')}</div>`,
    '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Markieren</button>', (rv, f) => {
      if (rv !== 'ok') return; const datum = f.datum || painNaechsterTag(); ui.painDatum = datum;
      ok.forEach(z => { if (z.art === 'beleg') { const b = (s.belege[hj] ||= {})[z.id] ||= {}; b.status = 'ausbezahlt'; b.datum = datum; } else { const a = spAbr(s, z.tid, hj); if (a) { a.status = 'ausbezahlt'; a.ausbezahltAm = new Date(datum).toISOString(); } } });
      persist(); render(); toast(`${ok.length} Zahlungen als ausbezahlt markiert`); lgNachAuszahlung(s, hj, ok.filter(z => z.art === 'beleg').map(z => z.id));
    });
}

/* Auszahlung: Suche und Teamfilter (Person erscheint, wenn sie eine Funktion im Team hat; Beträge bleiben pro Person über alle Funktionen) */
const azListe = (s, hj, suche = true) => { const ft = ui.q.azTeam || ''; return personenMitBetrag(s, hj).filter(x => (!suche || match('az', pname(x.p), x.p.ort)) && (!ft || x.a.pos.some(y => y.z.teamId === ft))); };
/* Auswahl per Häkchen (pro Saison und Halbjahr). Leer = alle. Exporte, PDFs, Zahlungsdatei und Bexio nehmen nur die Ausgewählten. */
const azSel = (s = S(), hj = ui.hj) => (ui.azSel ||= {})[`${s.id}|${hj}`] ||= new Set();
const azAus = (l, s = S(), hj = ui.hj) => { const sel = azSel(s, hj); return sel.size ? l.filter(x => sel.has(x.p.id)) : l; };
const azExport = (s, hj, suche = false) => azAus(azListe(s, hj, suche), s, hj);
V.auszahlung = () => {
  if (src?.kind === 'sb' && istTrainer()) return meineBelege();
  const s = S(), hj = ui.hj, ft = ui.q.azTeam || '';
  const alle = personenMitBetrag(s, hj), tids = new Set(alle.flatMap(x => x.a.pos.map(y => y.z.teamId)));
  const list = azListe(s, hj), sel = azSel(s, hj);
  [...sel].forEach(id => { if (!alle.some(x => x.p.id === id)) sel.delete(id); });
  const nSel = sel.size, sichtbarSel = list.filter(x => sel.has(x.p.id)).length, alleSel = list.length > 0 && sichtbarSel === list.length;
  const st = pid => s.belege[hj]?.[pid] || {};
  const tot = k => chf(list.reduce((a, x) => a + x.a[k], 0));
  const totSel = k => chf(azAus(list).reduce((a, x) => a + x.a[k], 0));
  return pageTop('Belege und Lohnausweise', true, true) + (zlDarf() ? `<div class="notice">Bezahlen (TKB-Datei, Bexio, als ausbezahlt markieren, Info-Mails) geht neu über den <a data-act="nav" data-v="zahlungslauf" style="cursor:pointer;text-decoration:underline">Zahlungslauf</a>.</div>` : '') +
    `<div class="card"><h2>${HJ[hj]} – ${esc(s.name)} <small>Ein Beleg pro Person und Halbjahr</small></h2>
    <div class="toolbar">${searchBox('az')}<select data-qs="azTeam" aria-label="Team"><option value="">Alle Teams</option>${D.teams.filter(t => tids.has(t.id)).sort((a, b) => num(a.pos) - num(b.pos)).map(t => `<option value="${t.id}" ${ft === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>${nSel ? `<span class="azselinfo"><b>${nSel} ausgewählt</b> <button class="btn sm" data-act="azSelLeer">Auswahl aufheben</button></span>` : '<span class="hint">Häkchen setzen, um nur einzelne Personen zu exportieren</span>'}<span class="sp"></span>
      <button class="btn" data-act="csvAuszahlung">Auszahlungsliste CSV${nSel ? ` (${nSel})` : ''}</button>
      <button class="btn" data-act="printListe">📄 Liste als PDF${nSel ? ` (${nSel})` : ''}</button>
      <button class="btn pri" data-act="printAlle">📄 ${nSel ? `Belege der Auswahl (${nSel})` : 'Alle Belege'} als PDF</button>${(src?.kind !== 'sb' || istAdmin() || istGS()) && !src?.vorschau ? '<button class="btn" data-act="nav" data-v="nachtrag" title="Bereits bezahlte Entschädigungen früherer Halbjahre nachtragen (für Belege und Lohnausweis)">📝 Nachtrag</button><button class="btn" data-act="zipDatei" title="Alle Belege dieses Halbjahres als ZIP (Datum_Art_Name)">🗜 Belege als ZIP</button><button class="btn" data-act="lwDatei" title="Lohnausweis pro Person und Kalenderjahr (Aufbau Formular 11) für die Steuererklärung">🧾 Lohnausweise</button>' : ''}</div>
    ${table('az', [
      {key: 'person', label: 'Person', lh: `<input type="checkbox" class="azcb" data-act="azSelCb" data-azselalle aria-label="Alle auswählen" title="Alle angezeigten auswählen" ${alleSel ? 'checked' : ''}> Person`, v: r => pnameRev(r.p), h: r => `<input type="checkbox" class="azcb" data-act="azSelCb" data-azsel="${r.p.id}" aria-label="${esc(pname(r.p))} auswählen" ${sel.has(r.p.id) ? 'checked' : ''}> <a data-act="personDetail" data-id="${r.p.id}" style="cursor:pointer">${esc(pname(r.p))}</a>`},
      {key: 'fkt', label: 'Funktionen', kurz: 1, v: r => r.a.pos.map(x => x.z.rolle || fname(x.z.funktionId)).join(', '), h: r => `<span class="muted">${esc(r.a.pos.map(x => `${x.z.rolle || fname(x.z.funktionId)} (${idx.t[x.z.teamId]?.id || ''})`).join(', ').slice(0, 60))}</span>`},
      {key: 'brutto', label: 'Brutto', n: 1, v: r => r.a.brutto, h: r => chf(r.a.brutto)},
      {key: 'spesen', label: 'Spesenanteil', n: 1, v: r => r.a.spesen, h: r => chf(r.a.spesen)},
      {key: 'ahv', label: 'AHV/ALV', n: 1, v: r => r.a.ahv, h: r => r.a.pflicht ? chf(r.a.ahv) : '<span class="muted">–</span>'},
      ...(lgAktiv() ? [{key: 'gutschein', label: 'Gutschein', n: 1, v: r => r.a.gutschein, h: r => { const g = lgGutschein(s, r.p.id, hj), adm = src?.kind !== 'sb' || istAdmin();
        return g ? `<span title="${esc(g.code)}">${chf(r.a.gutschein)} <span class="tag ${GS_STATUS[gsStatus(g)]?.[1] || ''}">${esc(GS_STATUS[gsStatus(g)]?.[0] || '')}</span></span>`
          : `<span style="white-space:nowrap">${adm && st(r.p.id).status !== 'ausbezahlt' ? `<input type="number" min="0" step="10" data-beleg="${r.p.id}" data-f="gutschein" value="${esc(lgWahl(s, r.p.id, hj) || '')}" placeholder="0" style="width:80px" title="Gewählter Betrag (Person wählt selbst auf «Start»)">` : (r.a.gutschein ? chf(r.a.gutschein) : '<span class="muted">–</span>')}${adm && r.a.gutschein > 0 && !src?.vorschau ? ` <button class="btn sm" data-act="lgErstellen" data-id="${r.p.id}" title="Gutschein mit Code erstellen und per Mail schicken">🎟</button>` : ''}</span>`; }}] : []),
      ...(list.some(x => x.a.vzPos?.length) ? [{key: 'verzicht', label: 'Verzicht / nicht ausgeübt', n: 1, v: r => r.a.verzicht + num(r.a.nichtAus), h: r => r.a.vzPos?.length ? `<span title="${esc(vzListeText(r.a.vzPos).join(' · '))}">${chf(r.a.verzicht + num(r.a.nichtAus))}</span><div class="hint" style="max-width:180px;white-space:normal;text-align:left">${esc(r.a.vzPos.map(x => `${x.vzArt === 'nicht' ? 'nicht ausgeübt: ' : ''}«${x.verzicht}»`).join(', '))}</div>` : '<span class="muted">–</span>'}] : []),
      {key: 'netto', label: 'Netto', n: 1, v: r => r.a.netto, h: r => `<b>${chf(r.a.netto)}</b>`},
      {key: 'iban', label: 'IBAN', v: r => r.p.iban, h: r => r.p.iban ? `<span class="muted" title="${esc(ibanFormat(r.p.iban))}">${esc(String(r.p.iban).replace(/\s+/g, '').replace(/^(.{4}).*(.{3})$/, '$1 … $2'))}</span>` : '<span class="tag red">fehlt</span>'},
      {key: 'status', label: 'Status', v: r => st(r.p.id).status || 'offen', h: r => st(r.p.id).status === 'ausbezahlt' && (src?.kind !== 'sb' || istAdmin()) && !readOnly() ? `<select data-beleg="${r.p.id}" data-f="status" title="Ausbezahlt wird nur über den Zahlungslauf. Hier nur zurückstellen."><option value="ausbezahlt" selected>ausbezahlt</option><option value="offen">zurück auf offen</option></select>` : `<span class="tag ${st(r.p.id).status === 'ausbezahlt' ? 'pau' : ''}">${esc(st(r.p.id).status || 'offen')}</span>`},
      {key: 'datum', label: 'Datum', ns: 1, v: r => st(r.p.id).datum || '', h: r => st(r.p.id).datum ? kurzDatum(st(r.p.id).datum) : '<span class="muted">–</span>'},
      {key: 'x', label: '', ns: 1, h: r => `<button class="btn sm" data-act="beleg" data-id="${r.p.id}">Beleg</button>${src?.kind === 'sb' && istAdmin() && !src.vorschau ? ` <button class="btn sm" data-act="belegInfo" data-id="${r.p.id}" title="Info-Mail an die Person">✉</button>` : ''}`},
    ], list.map(x => ({p: x.p, a: x.a})), {rowAttr: r => sel.has(r.p.id) ? 'class="azsel"' : '', foot: nSel ? {person: `${nSel} ausgewählt${ft ? ' · ' + esc(tname(ft)) : ''}`, brutto: totSel('brutto'), spesen: totSel('spesen'), ahv: totSel('ahv'), netto: totSel('netto')} : {person: `${list.length} Personen${ft ? ' · ' + esc(tname(ft)) : ''}`, brutto: tot('brutto'), spesen: tot('spesen'), ahv: tot('ahv'), gutschein: tot('gutschein'), verzicht: tot('verzicht'), netto: tot('netto')}})}
    <p class="hint">AHV/IV/EO/ALV ${chf(D.einstellungen.ahvSatz, 1)} % auf ${D.einstellungen.ahvBasis === 'lohn' ? 'dem Lohnanteil' : 'dem Bruttobetrag'}, wenn der Jahres-Lohnanteil über CHF ${chf0(D.einstellungen.ahvFreigrenze)} liegt oder bei der Person "AHV-pflichtig: ja" gesetzt ist. Einstellbar unter Einstellungen.${nSel ? ` <b>Auswahl aktiv:</b> CSV, PDFs, Zahlungsdatei TKB und Buchungen Bexio nehmen nur die ${nSel} ausgewählten Personen (Teamspesen in der Zahlungsdatei separat wählbar). Ohne Häkchen gelten alle.` : ''}${ft ? ` Mit Teamfilter: Personen mit einer Funktion in ${esc(tname(ft))}, Beträge pro Person über alle ihre Funktionen. Exporte und PDFs nehmen den Filter mit.` : ''}</p></div>`;
};

/* ---------- Nachtrag früherer Auszahlungen (z. B. Rückrunde 25/26 aus der Excel-Zeit) ----------
   Pro Person und Halbjahr direkt beim Beleg: brutto, spesen, ahv, nachtrag. Zählt für Belege und Lohnausweis, nicht für TKB-Datei und Bexio (schon bezahlt und verbucht).
   «nicht aktiv» = Status inaktiv, kein Betrag. */
const ntDarf = () => src?.kind !== 'sb' || ((istAdmin() || istGS()) && !src.vorschau);
const ntSpalten = () => src?.kind !== 'sb' || !!src.bnOk;
const ntStdDatum = (s, hj) => hjRange(s, hj)[1];
/* Spesenanteil im Nachtrag: fest für alle (Standard 25 %), leer = Anteil der Funktion */
const ntFixAnteil = () => { const v = D.einstellungen.ntSpesenAnteil; return v === undefined ? 0.25 : isSet(v) ? num(v) / 100 : null; };
function ntPersonen(s, hj){
  const ids = new Set(s.zuordnungen.filter(z => z.personId).map(z => z.personId)); Object.keys(s.belege[hj] || {}).forEach(id => { const b = s.belege[hj][id]; if (isSet(b.brutto) || b.status === 'inaktiv') ids.add(id); });
  return [...ids].map(id => idx.p[id]).filter(Boolean).map(p => { const zs = s.zuordnungen.filter(z => z.personId === p.id), plan = zs.reduce((a, z) => a + budgetHJ(z, hj), 0);
    const anteil = plan > 0 ? zs.reduce((a, z) => a + budgetHJ(z, hj) * spesenAnteil(z) / 100, 0) / plan : (zs.length ? zs.reduce((a, z) => a + spesenAnteil(z), 0) / zs.length / 100 : 0);
    const b = s.belege[hj]?.[p.id] || {}, st = b.status === 'inaktiv' ? 'inaktiv' : isSet(b.brutto) ? 'erfasst' : 'offen', fix = ntFixAnteil();
    return {p, zs, plan: Math.round(plan * 20) / 20, anteil: fix ?? anteil, b, st}; }).sort((a, b) => pnameRev(a.p).localeCompare(pnameRev(b.p), 'de'));
}
function ntAhv(s, pid, brutto, spesen){ const E = D.einstellungen; if (!ahvPflichtig(s, pid)) return 0; return r05((E.ahvBasis === 'lohn' ? brutto - spesen : brutto) * num(E.ahvSatz) / 100); }
/* Werte setzen: brutto (Spesen und AHV werden vorgeschlagen), oder einzelne Felder */
function ntSetzen(s, hj, pid, werte){
  const b = (s.belege[hj] ||= {})[pid] ||= {}, r = ntPersonen(s, hj).find(x => x.p.id === pid) || {anteil: 0};
  if ('inaktiv' in werte) { Object.assign(b, {status: 'inaktiv', brutto: '', spesen: '', ahv: '', nachtrag: true, datum: ''}); return; }
  if ('reset' in werte) { Object.assign(b, {status: '', brutto: '', spesen: '', ahv: '', nachtrag: false, datum: ''}); return; }
  if ('brutto' in werte) { const v = werte.brutto; if (!isSet(v)) return ntSetzen(s, hj, pid, {reset: 1});
    b.brutto = r05(num(v)); b.spesen = isSet(werte.spesen) ? num(werte.spesen) : r05(b.brutto * r.anteil); b.ahv = isSet(werte.ahv) ? num(werte.ahv) : ntAhv(s, pid, b.brutto, b.spesen); }
  else { if ('spesen' in werte) b.spesen = isSet(werte.spesen) ? Math.min(num(werte.spesen), num(b.brutto)) : ''; if ('ahv' in werte) b.ahv = isSet(werte.ahv) ? num(werte.ahv) : ''; }
  if ('datum' in werte) b.datum = werte.datum;
  b.nachtrag = true; b.status = 'ausbezahlt'; if (!b.datum) b.datum = ui.ntDatum || ntStdDatum(s, hj);
}
V.nachtrag = () => {
  if (!ntDarf()) return pageTop('Nachtrag Auszahlungen', true, true) + '<div class="card"><p class="muted">Nur für Admin und Geschäftsstelle.</p></div>';
  const s = S(), hj = ui.hj, alle = ntPersonen(s, hj), ft = ui.q.ntTeam || '', fs = ui.q.ntStatus || '', ok = ntSpalten(), datum = ui.ntDatum ||= ntStdDatum(s, hj);
  const list = alle.filter(x => match('nt', pname(x.p)) && (!ft || x.zs.some(z => z.teamId === ft)) && (!fs || x.st === fs));
  const n = k => alle.filter(x => x.st === k).length, fertig = n('erfasst') + n('inaktiv');
  const tids = new Set(alle.flatMap(x => x.zs.map(z => z.teamId))), sum = k => list.reduce((a, x) => a + (x.st === 'erfasst' ? num(x.b[k]) : 0), 0);
  const inp = (x, f, w = 82, t = 'number') => `<input type="${t}" ${t === 'number' ? 'step="0.05" min="0"' : ''} data-nt="${x.p.id}" data-f="${f}" value="${esc(x.b[f] ?? '')}" style="width:${w}px" ${ok ? '' : 'disabled'}>`;
  const tag = {offen: '<span class="tag">offen</span>', erfasst: '<span class="tag pau">erfasst</span>', inaktiv: '<span class="tag eins">nicht aktiv</span>'};
  return pageTop('Nachtrag Auszahlungen', true, true) + (ok ? '' : `<div class="notice">Für den Nachtrag fehlen in der Datenbank noch die Felder beim Beleg. Bitte einmal das SQL «belege_nachtrag.sql» im Supabase SQL Editor ausführen, dann die App neu laden.</div>`) +
    `<div class="card"><h2>${HJ[hj]} – ${esc(s.name)} <small>bereits bezahlte Entschädigungen nachtragen</small></h2>
    <p class="hint" style="margin-top:0">Für Halbjahre, die noch ausserhalb der App abgerechnet wurden. Pro Person: «✓ wie geplant» übernimmt den Betrag aus dem Budget, «nicht aktiv» heisst kein Geld in diesem Halbjahr, sonst Brutto eintragen (Spesenanteil und AHV werden vorgeschlagen und sind änderbar). Nachträge zählen für Belege und Lohnausweis, kommen aber nicht in die TKB-Datei und nicht in die Bexio-Buchungen, weil sie schon bezahlt und verbucht sind.</p>
    <div class="toolbar" style="flex-wrap:wrap">${searchBox('nt')}<select data-qs="ntTeam" aria-label="Team"><option value="">Alle Teams</option>${D.teams.filter(t => tids.has(t.id)).sort((a, b) => num(a.pos) - num(b.pos)).map(t => `<option value="${t.id}" ${ft === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      <select data-qs="ntStatus" aria-label="Status"><option value="">Alle (${alle.length})</option><option value="offen" ${fs === 'offen' ? 'selected' : ''}>offen (${n('offen')})</option><option value="erfasst" ${fs === 'erfasst' ? 'selected' : ''}>erfasst (${n('erfasst')})</option><option value="inaktiv" ${fs === 'inaktiv' ? 'selected' : ''}>nicht aktiv (${n('inaktiv')})</option></select>
      <label style="display:flex;gap:6px;align-items:center">Auszahlungsdatum <input type="date" data-ntdatum value="${esc(datum)}"></label>
      <label style="display:flex;gap:6px;align-items:center" title="Fester Spesenanteil für alle Nachträge. Leer = Anteil der Funktion (Stammdaten → Funktionen)">Spesenanteil <input type="number" min="0" max="100" step="1" data-ntanteil value="${esc(ntFixAnteil() === null ? '' : Math.round(ntFixAnteil() * 100))}" placeholder="Funktion" style="width:76px"> %</label>${ok && alle.some(x => x.st === 'erfasst') ? '<button class="btn sm" data-act="ntAnteilAlle" title="Spesenanteil bei allen bereits erfassten Personen neu berechnen">auf alle Erfassten anwenden</button>' : ''}<span class="sp"></span>
      <button class="btn" data-act="ntImport" ${ok ? '' : 'disabled'}>📥 Auszahlungsliste importieren</button><button class="btn" data-act="ntAlleGeplant" ${ok ? '' : 'disabled'} title="Alle angezeigten offenen Personen mit dem geplanten Betrag übernehmen">✓ Alle offenen wie geplant</button><button class="btn" data-act="ntPerson" ${ok ? '' : 'disabled'}>＋ Person</button></div>
    <div class="ntfort"><div style="width:${alle.length ? Math.round(fertig / alle.length * 100) : 0}%"></div></div><p class="hint" style="margin:4px 0 10px"><b>${fertig} von ${alle.length} erledigt</b> · ${n('erfasst')} erfasst, ${n('inaktiv')} nicht aktiv, ${n('offen')} offen</p>
    ${table('nt', [
      {key: 'person', label: 'Person', v: r => pnameRev(r.p), h: r => `<b>${esc(pname(r.p))}</b><div class="hint" style="font-size:11px">${esc(r.zs.map(z => `${z.rolle || fname(z.funktionId)} (${idx.t[z.teamId]?.id || ''})`).join(', ').slice(0, 70) || 'ohne Funktion in dieser Saison')}</div>`},
      {key: 'plan', label: 'Geplant', n: 1, v: r => r.plan, h: r => `<span class="muted">${chf(r.plan)}</span>`},
      {key: 'st', label: 'Status', v: r => r.st, h: r => tag[r.st]},
      {key: 'x', label: '', ns: 1, h: r => ok ? `<span style="display:inline-flex;gap:4px">${r.st !== 'erfasst' || num(r.b.brutto) !== r.plan ? `<button class="btn sm" data-act="ntGeplant" data-id="${r.p.id}" ${r.plan ? '' : 'disabled'} title="Geplanten Betrag übernehmen">✓ wie geplant</button>` : ''}${r.st !== 'inaktiv' ? `<button class="btn sm" data-act="ntInaktiv" data-id="${r.p.id}">nicht aktiv</button>` : ''}${r.st !== 'offen' ? `<button class="btn sm" data-act="ntReset" data-id="${r.p.id}" title="Zurück auf offen">↺</button>` : ''}</span>` : ''},
      {key: 'brutto', label: 'Brutto', ns: 1, h: r => r.st === 'inaktiv' ? '' : inp(r, 'brutto', 92)},
      {key: 'spesen', label: 'Spesenanteil', ns: 1, h: r => r.st === 'erfasst' ? inp(r, 'spesen', 92) : ''},
      {key: 'ahv', label: 'AHV-Abzug', ns: 1, h: r => r.st === 'erfasst' ? inp(r, 'ahv', 70) : ''},
      {key: 'netto', label: 'Netto', n: 1, v: r => r.st === 'erfasst' ? num(r.b.brutto) - num(r.b.ahv) : 0, h: r => r.st === 'erfasst' ? `<b>${chf(num(r.b.brutto) - num(r.b.ahv))}</b>` : ''},
      {key: 'datum', label: 'Datum', ns: 1, h: r => r.st === 'erfasst' ? inp(r, 'datum', 130, 'date') : ''},
    ], list, {rowAttr: r => r.st === 'offen' ? '' : `class="nt-${r.st}"`, foot: {person: `${list.length} Personen`, plan: chf(list.reduce((a, x) => a + x.plan, 0)), brutto: `<b>${chf(sum('brutto'))}</b>`, spesen: chf(sum('spesen')), ahv: chf(sum('ahv')), netto: `<b>${chf(sum('brutto') - sum('ahv'))}</b>`}})}
    <p class="hint">Geplant = Budget der Funktionen für dieses Halbjahr. Den AHV-Abzug so eintragen, wie er damals wirklich abgezogen wurde. Danach sind die Personen unter «Belege und Lohnausweise» als «ausbezahlt» sichtbar und erscheinen im Lohnausweis.</p></div>`;
};
/* Import der damaligen Auszahlungsliste (Excel oder CSV): Spalten erkennen, Namen abgleichen, Abweichungen zeigen */
const NT_FELDER = [['name', 'Name / Nachname', /^(name|nachname|familienname|person|empf(ä|a)nger|mitarbeiter|trainer|funktion(ä|a)r)\b/], ['vorname', 'Vorname', /vorname/], ['brutto', 'Brutto', /brutto|entsch(ä|a)digung|total|betrag|lohn/], ['spesen', 'Spesen', /spesen/], ['ahv', 'AHV-Abzug', /ahv|alv|abzug/], ['netto', 'Netto / ausbezahlt', /netto|auszahl|ausbezahlt|zahlung/], ['datum', 'Datum', /datum|valuta/]];
function ntKopf(rows){
  let best = {i: 0, n: -1, map: {}};
  rows.slice(0, 20).forEach((r, i) => { const map = {}; (r || []).forEach((c, ci) => { const t = String(c ?? '').toLowerCase().trim(); if (!t) return;
    NT_FELDER.forEach(([k, , re]) => { if (map[k] === undefined && re.test(t) && !(k === 'name' && /vorname/.test(t)) && !(k === 'brutto' && /netto|spesen|ahv/.test(t))) map[k] = ci; }); });
    const n = Object.keys(map).length; if (n > best.n) best = {i, n, map}; });
  return best;
}
function ntZuordnen(s, hj, rows, kopf, map){
  const pers = ntPersonen(s, hj), alleP = D.personen, byNorm = new Map(); alleP.forEach(p => { byNorm.set(norm(`${p.vorname} ${p.nachname}`), p); });
  const zahl = v => typeof v === 'number' ? v : num(String(v ?? '').replace(/['’\s]/g, '').replace(/CHF/i, '').replace(',', '.'));
  const out = new Map(), ohne = [];
  rows.slice(kopf + 1).forEach((r, i) => { if (!r || !r.some(c => String(c ?? '').trim())) return;
    const g = k => map[k] !== undefined && map[k] !== '' ? r[map[k]] : '';
    const nm = `${g('vorname')} ${g('name')}`.trim(); if (!nm) return;
    let brutto = zahl(g('brutto')), ahv = zahl(g('ahv')), netto = zahl(g('netto')), spesen = isSet(g('spesen')) ? zahl(g('spesen')) : '';
    if (!brutto && netto) brutto = netto + ahv; if (!brutto) return;
    const p = byNorm.get(norm(nm)) || alleP.find(x => norm(`${x.nachname} ${x.vorname}`) === norm(nm));
    const e = {zeile: kopf + i + 2, nm, pid: p?.id || '', brutto, ahv: isSet(g('ahv')) ? ahv : '', spesen, datum: map.datum !== undefined && map.datum !== '' ? xlDate(g('datum')) : ''};
    if (!p) return ohne.push(e);
    const x = out.get(p.id); if (x) { x.brutto += e.brutto; if (isSet(e.ahv)) x.ahv = num(x.ahv) + num(e.ahv); if (isSet(e.spesen)) x.spesen = num(x.spesen) + num(e.spesen); x.zeile += ', ' + e.zeile; } else out.set(p.id, e); });
  return {treffer: [...out.values()].map(e => ({...e, plan: pers.find(x => x.p.id === e.pid)?.plan ?? null})), ohne};
}
function ntImport(){
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.csv,.txt';
  inp.onchange = async () => { const f = inp.files[0]; if (!f) return;
    try { const rows = /\.xlsx$/i.test(f.name) ? await readXlsx(f) : parseCSV(await f.text()); ntImportDialog(f.name, rows); } catch(e){ toast('Datei nicht lesbar: ' + e.message); } };
  inp.click();
}
function ntImportDialog(datei, rows){
  const s = S(), hj = ui.hj, k = ntKopf(rows), map = {...k.map}, kopf = k.i, head = rows[kopf] || [], manuell = {};
  const opt = {inaktiv: false};
  const body = () => { const {treffer, ohne} = ntZuordnen(s, hj, rows, kopf, map); ohne.forEach(e => { if (manuell[e.zeile]) e.pid = manuell[e.zeile]; });
    const alle = treffer.concat(ohne.filter(e => e.pid)), dif = alle.filter(e => e.plan !== null && Math.abs(e.brutto - e.plan) > 0.5).length, pers = ntPersonen(s, hj);
    const nichtDrin = pers.filter(x => x.st === 'offen' && !alle.some(e => e.pid === x.p.id)).length;
    const sel = kk => `<label>${esc(NT_FELDER.find(x => x[0] === kk)[1])}<select data-ntmap="${kk}"><option value="">–</option>${head.map((h, i) => `<option value="${i}" ${String(map[kk]) === String(i) ? 'selected' : ''}>${esc(String(h || `Spalte ${i + 1}`))}</option>`).join('')}</select></label>`;
    return `<p style="margin-top:0"><b>${esc(datei)}</b> · Kopfzeile ${kopf + 1} · ${rows.length - kopf - 1} Zeilen</p>
      <div class="form" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${NT_FELDER.map(x => sel(x[0])).join('')}</div>
      <p><b>${alle.length} Personen erkannt</b>${dif ? ` · <span class="neg">${dif} weichen vom Plan ab</span>` : ''}${ohne.filter(e => !e.pid).length ? ` · <span class="neg">${ohne.filter(e => !e.pid).length} Namen nicht gefunden</span> (unten zuordnen)` : ''}</p>
      <div class="tw" style="max-height:38vh"><table><thead><tr><th>Zeile</th><th>Name in der Datei</th><th>Person in der App</th><th class="n">Brutto</th><th class="n">Geplant</th><th class="n">AHV</th><th>Datum</th></tr></thead><tbody>
      ${ohne.filter(e => !manuell[e.zeile]).map(e => `<tr><td>${e.zeile}</td><td>${esc(e.nm)}</td><td><select data-ntpers="${e.zeile}"><option value="">– nicht übernehmen –</option>${pers.map(x => `<option value="${x.p.id}">${esc(pnameRev(x.p))}</option>`).join('')}</select></td><td class="n">${chf(e.brutto)}</td><td></td><td class="n">${isSet(e.ahv) ? chf(e.ahv) : ''}</td><td>${esc(e.datum)}</td></tr>`).join('')}
      ${alle.map(e => `<tr><td>${e.zeile}</td><td>${esc(e.nm)}</td><td>${esc(pname(idx.p[e.pid]))}</td><td class="n"><b>${chf(e.brutto)}</b></td><td class="n ${e.plan !== null && Math.abs(e.brutto - e.plan) > 0.5 ? 'neg' : 'muted'}">${e.plan === null ? '–' : chf(e.plan)}</td><td class="n">${isSet(e.ahv) ? chf(e.ahv) : '<span class="muted">Regel</span>'}</td><td>${esc(e.datum || '')}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Keine Beträge erkannt. Spalten oben zuordnen.</td></tr>'}</tbody></table></div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" data-ntinaktiv ${opt.inaktiv ? 'checked' : ''}> Wer noch offen ist und nicht in der Datei steht, als «nicht aktiv» markieren (${nichtDrin} Personen)</label>
      <p class="hint">Fehlt in der Datei der AHV-Abzug, rechnet die App ihn nach der heutigen Regel. Fehlt der Spesenanteil, nimmt sie den Anteil oben in der Liste (Standard 25 %). Ohne Datum gilt das Auszahlungsdatum oben in der Liste. Alles bleibt danach in der Liste änderbar.</p>`; };
  dialog(`Auszahlungsliste importieren · ${HJ[hj]} ${s.name}`, `<div id="ntBox">${body()}</div>`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Übernehmen</button>', rv => {
    if (rv !== 'ok') return;
    const {treffer, ohne} = ntZuordnen(s, hj, rows, kopf, map); ohne.forEach(e => { if (manuell[e.zeile]) e.pid = manuell[e.zeile]; });
    const alle = treffer.concat(ohne.filter(e => e.pid)); let ina = 0;
    alle.forEach(e => ntSetzen(s, hj, e.pid, {brutto: e.brutto, spesen: e.spesen, ahv: e.ahv, ...(e.datum ? {datum: e.datum} : {})}));
    if (opt.inaktiv) ntPersonen(s, hj).filter(x => x.st === 'offen').forEach(x => { ntSetzen(s, hj, x.p.id, {inaktiv: 1}); ina++; });
    persist(); render(); toast(`${alle.length} Personen übernommen${ina ? `, ${ina} als nicht aktiv` : ''}`);
  });
  $('#dlg').style.width = 'min(1000px,96vw)'; $('#dlg').addEventListener('close', () => $('#dlg').style.width = '', {once: true});
  $('#ntBox').addEventListener('change', e => { const t = e.target;
    if ('ntmap' in t.dataset) map[t.dataset.ntmap] = t.value === '' ? '' : +t.value;
    else if ('ntpers' in t.dataset) manuell[t.dataset.ntpers] = t.value;
    else if ('ntinaktiv' in t.dataset) opt.inaktiv = t.checked;
    $('#ntBox').innerHTML = body(); });
}
function ntPersonDialog(){
  const s = S(), hj = ui.hj, drin = new Set(ntPersonen(s, hj).map(x => x.p.id)), l = D.personen.filter(p => !drin.has(p.id)).sort((a, b) => pnameRev(a).localeCompare(pnameRev(b), 'de'));
  dialog('Person nachtragen', `<p class="hint" style="margin-top:0">Für Personen, die in diesem Halbjahr Geld bekommen haben, aber keine Funktion in der Saison haben.</p><div class="form"><label class="full">Person<select name="pid">${l.map(p => `<option value="${p.id}">${esc(pnameRev(p))}</option>`).join('')}</select></label>${ff('brutto', 'Brutto CHF', '', 'number')}${ff('spesen', 'davon Spesenanteil CHF', '', 'number')}${ff('ahv', 'AHV-Abzug CHF (leer = nach Regel)', '', 'number')}</div>`,
    '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Nachtragen</button>', (rv, v) => { if (rv !== 'ok' || !v.pid || !num(v.brutto)) return; ntSetzen(s, hj, v.pid, {brutto: num(v.brutto), spesen: isSet(v.spesen) ? num(v.spesen) : 0, ahv: v.ahv}); persist(); render(); });
}
