"use strict";
/* ---------- Alle Belege eines Halbjahres als ZIP (Dateiname Datum_ART_Name) ----------
   Entschädigungen (PDF), Teamspesen-Abrechnungen (PDF), hochgeladene Quittungen der Teamspesen und Material-Belege (Originaldatei).
   ZIP ohne Kompression (PDFs und Fotos sind schon komprimiert). */
const ZIP_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const zipCrc = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = ZIP_CRC[(c ^ u[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipBlob(files){
  const enc = new TextEncoder(), teile = [], zentral = []; let off = 0;
  files.forEach(f => { const n = enc.encode(f.name), d = f.data, c = zipCrc(d), dt = f.date instanceof Date && !isNaN(f.date) ? f.date : new Date();
    const zeit = (dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() >> 1), dat = ((Math.max(1980, dt.getFullYear()) - 1980) << 9) | ((dt.getMonth() + 1) << 5) | dt.getDate();
    const l = new DataView(new ArrayBuffer(30)); l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(6, 0x0800, true); l.setUint16(10, zeit, true); l.setUint16(12, dat, true); l.setUint32(14, c, true); l.setUint32(18, d.length, true); l.setUint32(22, d.length, true); l.setUint16(26, n.length, true);
    const z = new DataView(new ArrayBuffer(46)); z.setUint32(0, 0x02014b50, true); z.setUint16(4, 20, true); z.setUint16(6, 20, true); z.setUint16(8, 0x0800, true); z.setUint16(12, zeit, true); z.setUint16(14, dat, true); z.setUint32(16, c, true); z.setUint32(20, d.length, true); z.setUint32(24, d.length, true); z.setUint16(28, n.length, true); z.setUint32(42, off, true);
    teile.push(l, n, d); zentral.push(z, n); off += 30 + n.length + d.length; });
  const gr = zentral.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, gr, true); e.setUint32(16, off, true);
  return new Blob([...teile, ...zentral, e], {type: 'application/zip'});
}
const zipTeil = x => dateiTeil(String(x || '').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss')) || 'unbekannt';
const zipDatum = x => { const d = String(x || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.replace(/-/g, '') : new Date().toISOString().slice(0, 10).replace(/-/g, ''); };
const zipPName = p => p ? `${p.nachname || ''} ${p.vorname || ''}` : '';
async function sbDatei(path){
  const c = sbCfg(), t = await sbToken();
  const r = await fetch(`${c.url}/storage/v1/object/authenticated/belege/${String(path).split('/').map(encodeURIComponent).join('/')}`, {headers: {apikey: c.key, Authorization: `Bearer ${t}`}});
  if (!r.ok) throw new Error(r.status + ' ' + r.statusText); return new Uint8Array(await r.arrayBuffer());
}
/* Liste der Dateien (noch ohne Inhalt) */
function zipEintraege(s, hj, opt){
  const out = [], ft = ui.q.azTeam || '', teamOk = tid => (!ft || tid === ft) && scOk(tid), nm = pid => zipPName(idx.p[pid]);
  if (opt.ents) azExport(s, hj).forEach(({p, a}) => { const b = s.belege[hj]?.[p.id] || {};
    if (opt.nurAus && b.status !== 'ausbezahlt') return;
    out.push({art: 'Entschaedigung', datum: b.datum, person: zipPName(p), team: [...new Set(a.pos.map(x => idx.t[x.z.teamId]?.id).filter(Boolean))].join(' '), betrag: a.netto, status: b.status || 'offen', pdf: () => belegHTML(s, p.id, hj)}); });
  if (opt.spesen) (s.spesenAbr || []).filter(a => a.halbjahr === hj && a.status && a.status !== 'offen' && teamOk(a.teamId)).forEach(a => {
    if (opt.nurAus && a.status !== 'ausbezahlt') return;
    const c = spCalc(s, a.teamId, hj); out.push({art: 'Teamspesen', datum: a.ausbezahltAm || a.eingereichtAm, person: nm(a.empfaengerId) || tname(a.teamId), team: idx.t[a.teamId]?.id || a.teamId, betrag: c.auszahlung, status: a.status, pdf: () => spesenHTML(s, a.teamId, hj)}); });
  if (opt.quitt && src?.kind === 'sb') (s.ausgaben || []).filter(a => a.halbjahr === hj && a.beleg && teamOk(a.teamId)).forEach(a =>
    out.push({art: 'Quittung', datum: a.datum, person: matVonName(a.erfasstVon) || tname(a.teamId), team: idx.t[a.teamId]?.id || a.teamId, betrag: num(a.betrag), status: a.text || '', pfad: a.beleg}));
  if (opt.mat && src?.kind === 'sb') { const ges = new Set(); (D.matBuchungen || []).filter(b => b.saison === s.id && b.halbjahr === hj && b.beleg && (!ft || !b.teamId || b.teamId === ft)).forEach(b => {
    if (ges.has(b.beleg)) return; ges.add(b.beleg); const grp = b.gruppe ? (D.matBuchungen || []).filter(x => x.gruppe === b.gruppe) : [b];
    out.push({art: 'Material', datum: b.datum, person: matVonName(b.erfasstVon) || 'Materiallager', team: b.teamId ? idx.t[b.teamId]?.id || b.teamId : '', betrag: grp.reduce((x, y) => x + num(y.betrag), 0), status: b.typ === 'ein' ? 'Einkauf' : b.typ === 'aus' ? 'Abgabe' : b.typ, pfad: b.beleg}); }); }
  const namen = new Map();
  out.sort((a, b) => zipDatum(a.datum).localeCompare(zipDatum(b.datum)) || a.art.localeCompare(b.art) || a.person.localeCompare(b.person, 'de')).forEach(e => {
    const ext = e.pdf ? 'pdf' : (String(e.pfad).match(/\.([a-z0-9]{1,5})$/i)?.[1] || 'bin').toLowerCase();
    const basis = `${zipDatum(e.datum)}_${e.art}_${zipTeil(e.person)}`, n = (namen.get(basis) || 0) + 1; namen.set(basis, n);
    e.name = `${basis}${n > 1 ? '_' + n : ''}.${ext}`; });
  return out;
}
function zipDialog(){
  if (src?.kind === 'sb' && src.mfaSperre) return toast('Zuerst mit 🔒 Freischalten entsperren (Belege enthalten IBAN und Adressen)');
  const s = S(), hj = ui.hj, opt = ui.zipOpt ||= {ents: true, spesen: true, quitt: true, mat: true, nurAus: false};
  const body = () => { const l = zipEintraege(s, hj, opt), n = k => l.filter(e => e.art === k).length;
    const cb = (k, t) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-zipopt="${k}" ${opt[k] ? 'checked' : ''}> ${t}</label>`;
    return `<div style="display:grid;gap:6px;margin-bottom:10px">${cb('ents', `Entschädigungen, ein PDF pro Person (${n('Entschaedigung')})`)}${cb('spesen', `Teamspesen-Abrechnungen, PDF pro Team (${n('Teamspesen')})`)}${src?.kind === 'sb' ? cb('quitt', `Quittungen zu den Teamspesen, Originaldatei (${n('Quittung')})`) + cb('mat', `Belege Materiallager (${n('Material')})`) : ''}${cb('nurAus', 'nur als «ausbezahlt» markierte Entschädigungen und Teamspesen')}</div>
      <p><b>${l.length} Dateien</b>${azSel(s, hj).size ? ` · Entschädigungen nur Auswahl (${azSel(s, hj).size})` : ''}${ui.q.azTeam ? ` · nur ${esc(tname(ui.q.azTeam))}` : ''}${scAktiv() ? ' · Bereichsfilter aktiv' : ''}</p>
      <div class="tw" style="max-height:34vh"><table><thead><tr><th>Dateiname</th><th class="n">CHF</th></tr></thead><tbody>${l.slice(0, 300).map(e => `<tr><td style="font-family:ui-monospace,monospace;font-size:12px">${esc(e.name)}</td><td class="n">${chf(e.betrag)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Keine Belege</td></tr>'}</tbody></table></div>
      <p class="hint">Dateiname: Datum (JJJJMMTT, Auszahlungs- bzw. Belegdatum, sonst heute)_Art_Name. Dazu eine Datei Inhalt.csv mit allen Beträgen. PDFs werden in der App erstellt, das dauert etwa eine Sekunde pro Beleg. Die ZIP-Datei enthält IBAN und Adressen: nicht per Mail verschicken.</p>`; };
  dialog(`Belege als ZIP · ${HJ[hj]} ${s.name}`, `<div id="zipBox">${body()}</div>`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">🗜 ZIP erstellen</button>', rv => { if (rv === 'ok') setTimeout(() => zipErstellen(s, hj, zipEintraege(s, hj, opt)), 0); });
  $('#dlg').style.width = 'min(820px,96vw)'; $('#dlg').addEventListener('close', () => $('#dlg').style.width = '', {once: true});
  $('#zipBox').addEventListener('change', e => { const k = e.target.dataset.zipopt; if (!k) return; opt[k] = e.target.checked; $('#zipBox').innerHTML = body(); });
}
async function zipErstellen(s, hj, l, basis){
  if (!l.length) return toast('Keine Belege');
  const files = [], fehler = [], jetzt = new Date();
  for (let i = 0; i < l.length; i++) { const e = l[i]; toast(`ZIP: ${i + 1} von ${l.length} · ${e.name}`);
    try { const data = e.pdf ? new Uint8Array(await (await pdfAusHTML(await e.pdf())).arrayBuffer()) : await sbDatei(e.pfad);
      files.push({name: e.name, data, date: /^\d{4}-\d{2}-\d{2}/.test(String(e.datum || '')) ? new Date(String(e.datum).slice(0, 10) + 'T12:00:00') : jetzt}); }
    catch(err){ fehler.push(`${e.name}: ${err.message}`); } }
  const inhalt = csv([['Datei', 'Art', 'Person', 'Team', 'Datum', 'Betrag CHF', 'Status/Text']].concat(l.filter(e => !fehler.some(f => f.startsWith(e.name + ':'))).map(e => [e.name, e.art, e.person, e.team, String(e.datum || '').slice(0, 10), f2(e.betrag), e.status])));
  files.push({name: 'Inhalt.csv', data: new TextEncoder().encode(inhalt), date: jetzt});
  if (fehler.length) files.push({name: 'Fehler.txt', data: new TextEncoder().encode('Diese Belege konnten nicht geladen werden:\r\n' + fehler.join('\r\n')), date: jetzt});
  const blob = zipBlob(files), url = URL.createObjectURL(blob), stamp = jetzt.toISOString().slice(0, 16).replace(/\D/g, '').replace(/^(\d{8})/, '$1-');
  const datei = basis ? `${basis}_${stamp}.zip` : `Belege_${s.id}_${hj}${ui.q.azTeam ? '_' + ui.q.azTeam : ''}_${stamp}.zip`;
  dialog('ZIP bereit', `<p style="font-size:15px;margin:0 0 6px"><b>${esc(datei)}</b></p><p class="hint" style="margin:0">${files.length - 1 - (fehler.length ? 1 : 0)} ${basis ? (files.length - 1 - (fehler.length ? 1 : 0) === 1 ? 'Dokument' : 'Dokumente') : 'Belege'}, ${(blob.size / 1048576).toFixed(1)} MB.${fehler.length ? ` <span class="neg">${fehler.length} Belege konnten nicht geladen werden (siehe Fehler.txt).</span>` : ''}</p>`,
    `<button class="btn" value="cancel">Schliessen</button><a class="btn pri" href="${url}" download="${esc(datei)}" style="text-decoration:none">⬇ ZIP herunterladen</a>`);
  const dlg = $('#dlg'), alt = dlg.onclose; dlg.onclose = () => { alt?.(); setTimeout(() => URL.revokeObjectURL(url), 300000); };
}

/* ---------- Lohnausweis (Aufbau Formular 11) pro Person und Kalenderjahr ----------
   Kalenderjahr = 2. HJ der Vorsaison (Jan–Jun) + 1. HJ der laufenden Saison (Jul–Dez). Massgebend ist das Auszahlungsdatum, sonst das Halbjahr.
   Ziffer 1/8 Lohnanteil, 9 AHV/ALV-Abzug, 11 Nettolohn, 13.2.3 Spesenanteil (Pauschalspesen). Teamspesen gehören nicht hinein. Beträge in ganzen Franken. */
const lwNatJahr = (s, hj) => +String(s.id).slice(0, 4) + (hj === 'H2' ? 1 : 0);
const lwJahr = (s, hj, pid) => { const b = s.belege?.[hj]?.[pid]; return b?.status === 'ausbezahlt' && b.datum ? +String(b.datum).slice(0, 4) : lwNatJahr(s, hj); };
const lwJahre = () => [...new Set((D.saisons || []).flatMap(s => [lwNatJahr(s, 'H1'), lwNatJahr(s, 'H2')]))].filter(Boolean).sort((a, b) => b - a);
const lwStdJahr = () => { const d = new Date(); return d.getMonth() < 3 ? d.getFullYear() - 1 : d.getFullYear(); };
function lwDaten(pid, jahr){
  const teile = [];
  (D.saisons || []).forEach(s => ['H2', 'H1'].forEach(hj => { if (Math.abs(lwNatJahr(s, hj) - jahr) > 1 || lwJahr(s, hj, pid) !== jahr) return;
    const a = abrechnung(s, pid, hj); if (a.brutto) teile.push({s, hj, a, aus: s.belege?.[hj]?.[pid]?.status === 'ausbezahlt'}); }));
  const sum = k => Math.round(teile.reduce((x, t) => x + t.a[k], 0));
  const gsLA = D.einstellungen.lgLA === 'lohn', gut = Math.round(teile.reduce((x, t) => x + num(t.a.gutschein), 0));
  const lohn = sum('lohn') + (gsLA ? gut : 0), spesen = sum('spesen'), ahv = sum('ahv');
  return {teile, lohn, spesen, ahv, netto: lohn - ahv, gutschein: gut, gsLA, offen: teile.filter(t => !t.aus).length,
    von: teile.some(t => lwNatJahr(t.s, t.hj) === jahr && t.hj === 'H2') || !teile.some(t => t.hj === 'H1') ? `01.01.${jahr}` : `01.07.${jahr}`,
    bis: teile.some(t => lwNatJahr(t.s, t.hj) === jahr && t.hj === 'H1') || !teile.some(t => t.hj === 'H2') ? `31.12.${jahr}` : `30.06.${jahr}`};
}
function lwPersonen(jahr){
  const ids = new Set(); (D.saisons || []).forEach(s => { if (Math.abs(+String(s.id).slice(0, 4) - jahr) <= 1) s.zuordnungen.forEach(z => z.personId && ids.add(z.personId)); });
  return [...ids].map(id => idx.p[id]).filter(Boolean).map(p => ({p, d: lwDaten(p.id, jahr)})).filter(x => x.d.teile.length).sort((a, b) => pnameRev(a.p).localeCompare(pnameRev(b.p), 'de'));
}
const lwMaengel = (p, d) => [!p.ahvNr && 'AHV-Nr. fehlt', !(p.adresse && p.ort) && 'Adresse fehlt', !p.geburtsdatum && 'Geburtsdatum fehlt', d.offen && 'nicht alles ausbezahlt'].filter(Boolean);
function lwHTML(p, d, jahr){
  const v = D.verein, E = D.einstellungen, entwurf = d.offen > 0, b = x => x ? chf0(x) : '';
  const gd = p.geburtsdatum ? new Date(p.geburtsdatum).toLocaleDateString('de-CH') : '';
  const fkt = [...new Set(d.teile.flatMap(t => t.a.pos.map(x => x.z.rolle || fname(x.z.funktionId))))].filter(Boolean).join(', ');
  const herkunft = d.teile.map(t => `${t.s.name} ${HJk[t.hj]}`).join(' und ');
  const bem = [`Entschädigung für nebenamtliche Tätigkeit im Verein${fkt ? ` (${fkt})` : ''}.`, d.spesen ? 'Ziffer 13.2.3: pauschaler Spesenanteil der Entschädigung.' : '',
    d.gutschein && d.gsLA ? `Ziffer 2.3: Gutschein für Arbeitsmittel CHF ${chf0(d.gutschein)}.` : d.gutschein && E.lgLA !== 'nein' ? `Zusätzlich Gutschein für Arbeitsmittel (Berufsausrüstung) im Wert von CHF ${chf0(d.gutschein)}, nicht in Ziffer 1 enthalten.` : '', E.lwBemerkung || ''].filter(Boolean).join(' ');
  const z = (nr, txt, wert, cls = '') => `<tr class="${cls}"><td class="lwnr">${nr}</td><td>${txt}</td><td class="lwbt">${wert}</td></tr>`;
  const kb = x => `<span class="lwkb">${x ? '✕' : ''}</span>`;
  return `<div class="lw">${entwurf ? '<div class="lwentwurf">Entwurf, noch nicht alles ausbezahlt</div>' : ''}
    <div class="lwkopf"><div><b>Lohnausweis</b> – Certificat de salaire – Certificato di salario</div><div class="lwform">Aufbau Formular 11</div></div>
    <div class="lwoben"><div class="lwfelder">
      <div><span class="lwbu">A</span>${kb(1)} Lohnausweis &nbsp; <span class="lwbu">B</span>${kb(0)} Rentenbescheinigung</div>
      <div><span class="lwbu">C</span>AHV-Nr. <b>${esc(p.ahvNr || '–')}</b> &nbsp; Geburtsdatum <b>${esc(gd || '–')}</b></div>
      <div><span class="lwbu">D</span>Jahr <b>${jahr}</b> &nbsp; <span class="lwbu">E</span>von – bis <b>${d.von} – ${d.bis}</b></div>
      <div><span class="lwbu">F</span>${kb(0)} Unentgeltliche Beförderung zwischen Wohn- und Arbeitsort</div>
      <div><span class="lwbu">G</span>${kb(0)} Kantinenverpflegung / Lunch-Checks</div></div>
      <div class="lwadr"><span class="lwbu">H</span><div>${esc(p.anrede || '')}<br><b>${esc(pname(p))}</b><br>${esc(p.adresse || '')}<br>${esc(`${p.plz || ''} ${p.ort || ''}`.trim())}</div></div></div>
    <table class="lwt"><colgroup><col style="width:15mm"><col><col style="width:30mm"></colgroup><thead><tr><th></th><th></th><th class="lwbt">CHF</th></tr></thead><tbody>
      ${z('1.', 'Lohn soweit nicht unter Ziffer 2–7 aufzuführen', b(d.gsLA ? d.lohn - d.gutschein : d.lohn))}
      ${z('2.', 'Gehaltsnebenleistungen &nbsp; 2.1 Verpflegung, Unterkunft · 2.2 Privatanteil Geschäftsfahrzeug · 2.3 Andere', d.gsLA ? b(d.gutschein) : '')}
      ${z('3.', 'Unregelmässige Leistungen', '')}${z('4.', 'Kapitalleistungen', '')}${z('5.', 'Beteiligungsrechte gemäss Beiblatt', '')}${z('6.', 'Verwaltungsratsentschädigungen', '')}${z('7.', 'Andere Leistungen', '')}
      ${z('8.', '<b>Bruttolohn total</b>', `<b>${chf0(d.lohn)}</b>`, 'lwsum')}
      ${z('9.', 'Beiträge AHV/IV/EO/ALV/NBUV', d.ahv ? '– ' + chf0(d.ahv) : '')}
      ${z('10.', 'Berufliche Vorsorge 2. Säule &nbsp; 10.1 Ordentliche Beiträge · 10.2 Beiträge für den Einkauf', '')}
      ${z('11.', '<b>Nettolohn</b> (in die Steuererklärung übertragen)', `<b>${chf0(d.netto)}</b>`, 'lwsum')}
      ${z('12.', 'Quellensteuerabzug', '')}
      ${z('13.', 'Spesenvergütungen (nicht enthalten in Ziffer 1–7)', '', 'lwgr')}
      ${z('13.1', 'Effektive Spesen &nbsp; 13.1.1 Reise, Verpflegung, Übernachtung · 13.1.2 Übrige', '')}
      ${z('13.2', 'Pauschalspesen &nbsp; 13.2.1 Repräsentation · 13.2.2 Auto', '')}
      ${z('13.2.3', 'Pauschalspesen: Übrige', b(d.spesen))}
      ${z('13.3', 'Beiträge an die Weiterbildung', '')}
      ${z('14.', 'Weitere Gehaltsnebenleistungen', '')}
    </tbody></table>
    <div class="lwbem"><span class="lwnr">15.</span><div><b>Bemerkungen</b><br>${esc(bem)}</div></div>
    <div class="lwunten"><div><span class="lwbu">I</span>Ort und Datum<br><b>${esc(v.ort || '')}, ${esc(new Date().toLocaleDateString('de-CH'))}</b></div>
      <div>Die Richtigkeit und Vollständigkeit bestätigt, inkl. genauer Anschrift und Telefonnummer des Arbeitgebers:<br><b>${esc(v.name || '')}</b>, ${esc([v.adresse, `${v.plz || ''} ${v.ort || ''}`.trim(), v.email].filter(Boolean).join(', '))}<div class="lwsig">Unterschrift${v.visum ? ': ' + esc(v.visum) : ''}</div></div></div>
    <div class="lwfuss">Grundlage: Belege ${esc(herkunft)} · Beträge in Franken ohne Rappen · erstellt mit FCF Staff</div></div>`;
}
function lwPdf(liste, jahr, name){ if (!liste.length) return toast('Keine Lohnausweise'); pdfZeigen(liste.map(x => lwHTML(x.p, x.d, jahr)).join(''), name); }
function lwDialog(){
  if (src?.kind === 'sb' && src.mfaSperre) return toast('Zuerst mit 🔒 Freischalten entsperren (AHV-Nr. und Adressen)');
  const jahre = lwJahre(); if (!jahre.length) return toast('Keine Saisons');
  let jahr = jahre.includes(ui.lwJahr) ? ui.lwJahr : jahre.includes(lwStdJahr()) ? lwStdJahr() : jahre[0];
  const sel = azSel(), weg = new Set(); let init = false;
  const liste = () => { const l = lwPersonen(jahr); if (!init) { init = true; if (sel.size) l.forEach(x => !sel.has(x.p.id) && weg.add(x.p.id)); } return l; };
  const body = () => { const l = liste(), ok = l.filter(x => !weg.has(x.p.id)), sum = k => chf0(ok.reduce((a, x) => a + x.d[k], 0)), mng = ok.filter(x => lwMaengel(x.p, x.d).length).length;
    return `<div class="toolbar" style="flex-wrap:wrap;margin-bottom:8px"><label style="display:flex;gap:6px;align-items:center">Kalenderjahr <select data-lwjahr>${jahre.map(j => `<option ${j === jahr ? 'selected' : ''}>${j}</option>`).join('')}</select></label>
      <span class="hint">= 2. Halbjahr ${jahr - 1}/${String(jahr).slice(2)} + 1. Halbjahr ${jahr}/${String(jahr + 1).slice(2)}, nach Auszahlungsdatum</span></div>
      <p><b>${ok.length} Lohnausweise</b> · Lohn ${sum('lohn')} · AHV ${sum('ahv')} · Netto ${sum('netto')} · Spesen ${sum('spesen')}${mng ? ` · <span class="neg">${mng} mit Hinweis</span>` : ''}${l.length > 1 ? ` · <a data-lwalle="${ok.length === l.length ? '0' : '1'}" style="cursor:pointer;text-decoration:underline">${ok.length === l.length ? 'alle abwählen' : 'alle wählen'}</a>` : ''}${sel.size ? ` · <b>vorgewählt: Auswahl aus der Liste</b>` : ''}</p>
      <div class="tw" style="max-height:46vh"><table><thead><tr><th></th><th>Person</th><th>Zeitraum</th><th class="n">1. Lohn</th><th class="n">9. AHV</th><th class="n">11. Netto</th><th class="n">13.2.3 Spesen</th><th>Hinweis</th></tr></thead><tbody>
      ${l.map(x => `<tr${weg.has(x.p.id) ? ' class="muted"' : ''}><td><input type="checkbox" class="azcb" data-lwweg="${x.p.id}" ${weg.has(x.p.id) ? '' : 'checked'}></td><td>${esc(pname(x.p))}</td><td>${x.d.von.slice(0, 6)}–${x.d.bis.slice(0, 6)}</td><td class="n">${chf0(x.d.lohn)}</td><td class="n">${x.d.ahv ? chf0(x.d.ahv) : '–'}</td><td class="n"><b>${chf0(x.d.netto)}</b></td><td class="n">${chf0(x.d.spesen)}</td><td>${lwMaengel(x.p, x.d).map(m => `<span class="tag ${m.startsWith('nicht') ? 'eins' : 'red'}">${m}</span>`).join(' ')}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Keine Auszahlungen in diesem Jahr</td></tr>'}</tbody></table></div>
      <p class="hint">Ein Lohnausweis pro Person im Aufbau von Formular 11. Wer noch nicht alles ausbezahlt hat, bekommt den Vermerk «Entwurf». Bemerkung unter Ziffer 15 (z. B. genehmigtes Spesenreglement) unter Einstellungen → Verein. Die Datei enthält AHV-Nr. und Adressen: nicht per Mail verschicken.</p>`; };
  dialog('Lohnausweise', `<div id="lwBox">${body()}</div>`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn" value="csv">Liste CSV</button><button class="btn pri" value="pdf">📄 PDF erstellen</button>', rv => {
    const ok = lwPersonen(jahr).filter(x => !weg.has(x.p.id)); ui.lwJahr = jahr;
    if (rv === 'csv') download(`Lohnausweise_${jahr}.csv`, csv([['Jahr', 'Nachname', 'Vorname', 'AHV-Nr', 'Geburtsdatum', 'Adresse', 'PLZ', 'Ort', 'von', 'bis', 'Z1 Lohn', 'Z8 Bruttolohn', 'Z9 AHV/ALV', 'Z11 Nettolohn', 'Z13.2.3 Pauschalspesen', 'Hinweis']].concat(ok.map(({p, d}) => [jahr, p.nachname, p.vorname, p.ahvNr, p.geburtsdatum, p.adresse, p.plz, p.ort, d.von, d.bis, d.lohn, d.lohn, d.ahv, d.netto, d.spesen, lwMaengel(p, d).join(', ')]))), 'text/csv');
    if (rv === 'pdf') setTimeout(() => lwPdf(ok, jahr, `Lohnausweise ${jahr}${ok.length === 1 ? ' ' + pname(ok[0].p) : ''}`), 0);
  });
  $('#dlg').style.width = 'min(980px,96vw)'; $('#dlg').addEventListener('close', () => $('#dlg').style.width = '', {once: true});
  const neu = () => { $('#lwBox').innerHTML = body(); };
  $('#lwBox').addEventListener('change', e => { const t = e.target;
    if ('lwjahr' in t.dataset) { jahr = +t.value; weg.clear(); init = false; return neu(); }
    if ('lwweg' in t.dataset) { t.checked ? weg.delete(t.dataset.lwweg) : weg.add(t.dataset.lwweg); neu(); } });
  $('#lwBox').addEventListener('click', e => { const a = e.target.closest('[data-lwalle]'); if (!a) return; e.preventDefault();
    if (a.dataset.lwalle === '1') weg.clear(); else lwPersonen(jahr).forEach(x => weg.add(x.p.id)); neu(); });
}

/* ---------- Zahlungsdatei pain.001 (ISO 20022, Swiss Payment Standards, Version pain.001.001.09) für den Upload im E-Banking (z. B. TKB) ----------
   Ab 14.11.2026 nur noch v09 und strukturierte Adressen (mindestens Ort und Land). IBAN und Adressen sind privat: nur Admin/Geschäftsstelle nach 🔒 Freischalten. */
const PAIN_OK = /[^ -~ -ÿĀ-ſȘ-ț€]/g;
const painTxt = (v, max) => String(v ?? '').normalize('NFC').replace(PAIN_OK, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const painX = (v, max = 140) => painTxt(v, max).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const painRef = (v, max = 35) => String(v || '').replace(/[^A-Za-z0-9\-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, max);
function painAdresse(p){
  const a = painTxt(p.adresse, 140), m = a.match(/^(.*?)[\s,]+(\d+\s?[a-zA-Z]?(?:[\/-]\d+[a-zA-Z]?)?)$/);
  const ctry = /^\d{4}$/.test(String(p.plz || '').trim()) || !p.plz ? 'CH' : (String(p.land || 'CH').toUpperCase().slice(0, 2));
  return {strt: m ? m[1] : a, nr: m ? m[2].replace(/\s/g, '') : '', plz: painTxt(p.plz, 16), ort: painTxt(p.ort, 35), ctry};
}
const painAdrXml = d => `<PstlAdr>${d.strt ? `<StrtNm>${painX(d.strt, 70)}</StrtNm>` : ''}${d.nr ? `<BldgNb>${painX(d.nr, 16)}</BldgNb>` : ''}${d.plz ? `<PstCd>${painX(d.plz, 16)}</PstCd>` : ''}<TwnNm>${painX(d.ort, 35)}</TwnNm><Ctry>${d.ctry}</Ctry></PstlAdr>`;
const painIban = v => String(v || '').replace(/\s+/g, '').toUpperCase();
/* Bank des Vereinskontos: aus der IID im CH-IBAN (Stellen 5–9). TKB = 784 → BIC KBTGCH22 */
function painDbtrAgt(iban){
  const iid = /^(CH|LI)\d{2}/.test(iban) ? String(+iban.slice(4, 9)) : '';
  if (iid === '784') return '<FinInstnId><BICFI>KBTGCH22</BICFI></FinInstnId>';
  return iid ? `<FinInstnId><ClrSysMmbId><ClrSysId><Cd>CHBCC</Cd></ClrSysId><MmbId>${iid}</MmbId></ClrSysMmbId></FinInstnId>` : '<FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId>';
}
/* Zahlungen eines Halbjahres: Personen-Belege (Netto) und freigegebene Teamspesen. Gibt gültige und ausgeschlossene Zeilen zurück. */
function painZeilen(s, hj, opt){
  const out = [], hjT = `${HJ[hj].replace(/\s*\(.*\)/, '')} ${s.name}`;
  if (opt.belege) azExport(s, hj).forEach(({p, a}) => {
    if (s.belege[hj]?.[p.id]?.nachtrag) return;   // Nachtrag: schon bezahlt
    if (!(a.netto > 0)) return;   // z. B. ganz verzichtet: nichts zu überweisen
    const st = s.belege[hj]?.[p.id]?.status || 'offen';
    if (opt.nurOffen && st === 'ausbezahlt') return;
    if (opt.nurOffen && !entFreiPerson(s, hj, p.id)) return;   // erst wenn der Sportchef alle Funktionen der Person freigegeben hat
    out.push({art: 'beleg', id: p.id, p, betrag: Math.round(a.netto * 100) / 100, ref: `${s.id}-${hj}-${p.id}`, text: `${D.verein.kurz || 'FCF'} Entschädigung ${hjT}, Beleg ${s.id}-${hj}-${p.id}`});
  });
  if (opt.spesen) (s.spesenAbr || []).filter(a => a.halbjahr === hj && a.status === 'geprueft' && (!ui.q.azTeam || a.teamId === ui.q.azTeam) && scOk(a.teamId)).forEach(a => {
    const p = idx.p[a.empfaengerId], c = spCalc(s, a.teamId, hj);
    out.push({art: 'spesen', id: a.teamId, p, tid: a.teamId, betrag: Math.round(c.auszahlung * 100) / 100, ref: `${s.id}-${hj}-SP-${a.teamId}`, text: `${D.verein.kurz || 'FCF'} Teamspesen ${hjT}, ${tname(a.teamId)}`});
  });
  out.forEach(z => { const p = z.p, ib = painIban(p?.iban), d = p ? painAdresse(p) : null;
    z.iban = ib; z.adr = d;
    z.fehler = !p ? 'kein Empfänger' : !(z.betrag > 0) ? 'Betrag 0' : !ib ? 'IBAN fehlt' : !ibanOk(ib) ? 'IBAN ungültig' : /^CH\d{2}3[01]/.test(ib) ? 'QR-IBAN, nicht erlaubt' : !d.ort ? 'Ort fehlt (Adresse)' : ''; });
  return out;
}
function painXml(zeilen, datum){
  const v = D.verein, iban = painIban(v.iban), now = new Date(), msg = painRef(`FCF-${now.toISOString().replace(/\D/g, '').slice(0, 14)}`);
  const ok = zeilen.filter(z => !z.fehler), sum = ok.reduce((a, z) => a + z.betrag, 0).toFixed(2);
  const dbtrAdr = v.ort ? painAdrXml(painAdresse(v)) : '';
  const tx = ok.map((z, i) => `
      <CdtTrfTxInf>
        <PmtId><InstrId>${painRef(`${msg}-${i + 1}`)}</InstrId><EndToEndId>${painRef(z.ref)}</EndToEndId></PmtId>
        <Amt><InstdAmt Ccy="CHF">${z.betrag.toFixed(2)}</InstdAmt></Amt>
        <Cdtr><Nm>${painX(pname(z.p), 140)}</Nm>${painAdrXml(z.adr)}</Cdtr>
        <CdtrAcct><Id><IBAN>${z.iban}</IBAN></Id></CdtrAcct>
        <RmtInf><Ustrd>${painX(z.text, 140)}</Ustrd></RmtInf>
      </CdtTrfTxInf>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.09" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="urn:iso:std:iso:20022:tech:xsd:pain.001.001.09 pain.001.001.09.ch.03.xsd">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${msg}</MsgId>
      <CreDtTm>${now.toISOString().slice(0, 19)}</CreDtTm>
      <NbOfTxs>${ok.length}</NbOfTxs>
      <CtrlSum>${sum}</CtrlSum>
      <InitgPty><Nm>${painX(v.name, 140)}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${painRef(msg + '-1')}</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <BtchBookg>true</BtchBookg>
      <NbOfTxs>${ok.length}</NbOfTxs>
      <CtrlSum>${sum}</CtrlSum>
      <ReqdExctnDt><Dt>${datum}</Dt></ReqdExctnDt>
      <Dbtr><Nm>${painX(v.name, 140)}</Nm>${dbtrAdr}</Dbtr>
      <DbtrAcct><Id><IBAN>${iban}</IBAN></Id></DbtrAcct>
      <DbtrAgt>${painDbtrAgt(iban)}</DbtrAgt>
      <ChrgBr>SLEV</ChrgBr>${tx}
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>
`;
}
const painNaechsterTag = () => { const d = new Date(); d.setDate(d.getDate() + 1); while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); };
function painDialog(){
  if (src?.kind === 'sb' && src.mfaSperre) return toast('Zuerst mit 🔒 Freischalten entsperren (IBAN und Adressen)');
  const s = S(), hj = ui.hj, v = D.verein, iban = painIban(v.iban);
  if (!iban || !ibanOk(iban)) return dialog('Vereinskonto fehlt', '<p>Für die Zahlungsdatei braucht es die IBAN des Vereinskontos, von dem bezahlt wird.</p><p>Bitte unter <b>Einstellungen → Verein & Ansätze</b> «IBAN Vereinskonto» eintragen.</p>', '<button class="btn" value="cancel">Schliessen</button><button class="btn pri" value="ok">Zu den Einstellungen</button>', rv => { if (rv === 'ok') { ui.view = 'einstellungen'; ui.einTab = 'verein'; render(); } });
  const opt = ui.painOpt ||= {belege: true, spesen: true, nurOffen: true}, weg = ui.painWeg = new Set();
  const zeilen = () => painZeilen(s, hj, opt).map(z => (!z.fehler && weg.has(z.ref) && (z.fehler = 'abgewählt', z.weg = true), z));
  const zeile = z => `<tr${z.fehler ? ' class="muted"' : ''}><td>${z.weg || !z.fehler ? `<input type="checkbox" class="azcb" data-painweg="${esc(z.ref)}" ${z.weg ? '' : 'checked'} aria-label="in die Datei">` : ''}</td><td>${z.art === 'spesen' ? `Teamspesen ${esc(tname(z.tid))}` : 'Beleg'}</td><td>${esc(z.p ? pname(z.p) : '–')}</td><td>${z.iban ? esc(z.iban.replace(/^(.{4}).*(.{3})$/, '$1 … $2')) : '–'}</td><td class="n">${chf(z.betrag)}</td><td>${z.weg ? '<span class="tag">abgewählt</span>' : z.fehler ? `<span class="tag red">${esc(z.fehler)}</span>` : '<span class="tag pau">ok</span>'}</td></tr>`;
  const body = () => { const zs = zeilen(), ok = zs.filter(z => !z.fehler), nOk = zs.filter(z => !z.fehler || z.weg).length;
    return `<div class="form" style="grid-template-columns:1fr 1fr">${ff('datum', 'Ausführungsdatum', ui.painDatum || painNaechsterTag(), 'date')}<label>Vereinskonto<input value="${esc(ibanFormat(iban))}" disabled></label></div>
      <div class="toolbar" style="flex-wrap:wrap;margin:10px 0">
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-painopt="belege" ${opt.belege ? 'checked' : ''}> Entschädigungen (Belege, Netto)</label>
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-painopt="spesen" ${opt.spesen ? 'checked' : ''}> Teamspesen (bestätigt)</label>
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-painopt="nurOffen" ${opt.nurOffen ? 'checked' : ''}> nur noch nicht ausbezahlte Belege</label></div>
      <p><b>${ok.length} Zahlungen, total ${chf(ok.reduce((a, z) => a + z.betrag, 0))}</b>${nOk > ok.length ? ` · ${nOk - ok.length} abgewählt` : ''}${zs.length > nOk ? ` · <span class="neg">${zs.length - nOk} nicht möglich</span> (Grund in der Liste)` : ''}${nOk > 1 ? ` · <a data-painalle="${ok.length === nOk ? '0' : '1'}" style="cursor:pointer;text-decoration:underline">${ok.length === nOk ? 'alle abwählen' : 'alle wählen'}</a>` : ''}${azSel(s, hj).size ? ` · <b>nur Auswahl (${azSel(s, hj).size} Personen)</b>` : ''}${ui.q.azTeam ? ` · nur ${esc(tname(ui.q.azTeam))}` : ''}${scAktiv() ? ` · nur ${scAktiv() === '-' ? 'ohne Bereich' : esc(bereichTitel(scAktiv()))} (Filter oben)` : ''}</p>
      <div class="tw" style="max-height:40vh"><table><thead><tr><th></th><th>Art</th><th>Empfänger</th><th>IBAN</th><th class="n">CHF</th><th></th></tr></thead><tbody>${zs.sort((a, b) => (!!b.fehler && !b.weg) - (!!a.fehler && !a.weg)).map(zeile).join('') || '<tr><td colspan="6" class="muted">Keine Zahlungen</td></tr>'}</tbody></table></div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" name="markieren"> Danach alle Zahlungen der Datei als «ausbezahlt» markieren (Datum = Ausführungsdatum)</label>
      <p class="hint">Format ISO 20022 pain.001.001.09 (Swiss Payment Standards), im TKB E-Banking unter Zahlungen → Datei hochladen / Dateiübermittlung. Die Datei enthält IBAN und Adressen: nach dem Upload löschen.</p>`; };
  dialog(`Zahlungsdatei ${HJ[hj]} ${s.name}`, `<div id="painBox">${body()}</div>`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">🏦 Datei erstellen</button>', (rv, f) => {
    if (rv !== 'ok') return;
    const datum = f.datum || painNaechsterTag(); ui.painDatum = datum;
    const zs = zeilen(), ok = zs.filter(z => !z.fehler);
    if (!ok.length) return toast('Keine gültigen Zahlungen');
    download(`Zahlungen_${s.id}_${hj}${ui.q.azTeam ? '_' + ui.q.azTeam : ''}${azSel(s, hj).size ? '_auswahl' : ''}_${datum}.xml`, painXml(zs, datum), 'application/xml');
    if (f.markieren) { ok.forEach(z => { if (z.art === 'beleg') { const b = (s.belege[hj] ||= {})[z.id] ||= {}; b.status = 'ausbezahlt'; b.datum = datum; } else { const a = spAbr(s, z.tid, hj); if (a) { a.status = 'ausbezahlt'; a.ausbezahltAm = new Date(datum).toISOString(); } } }); persist(); render(); lgNachAuszahlung(s, hj, ok.filter(z => z.art === 'beleg').map(z => z.id)); }
    toast(`${ok.length} Zahlungen in der Datei${f.markieren ? ', als ausbezahlt markiert' : ''}`);
  });
  const neu = () => { ui.painDatum = $('#painBox [name=datum]').value; $('#painBox').innerHTML = body(); };
  $('#painBox').addEventListener('change', e => { const t = e.target, k = t.dataset.painopt;
    if (k) { opt[k] = t.checked; return neu(); }
    if ('painweg' in t.dataset) { t.checked ? weg.delete(t.dataset.painweg) : weg.add(t.dataset.painweg); return neu(); } });
  $('#painBox').addEventListener('click', e => { const a = e.target.closest('[data-painalle]'); if (!a) return; e.preventDefault();
    if (a.dataset.painalle === '1') weg.clear(); else painZeilen(s, hj, opt).filter(z => !z.fehler).forEach(z => weg.add(z.ref)); neu(); });
}

/* ---------- Buchungsjournal für Bexio (CSV: Datum, Beleg, Soll, Haben, Betrag, Text), Import z. B. über eine Bexio-Import-App ----------
   Pro Beleg: Lohnanteil (Soll Lohn / Haben Bank), Spesenanteil (Soll Spesen / Haben Bank), AHV-Abzug (Soll Bank / Haben AHV). Teamspesen: Soll Teamspesen / Haben Bank. */
const BX_KONTEN = [['bank', 'Bank (Vereinskonto)', '1020'], ['lohn', 'Entschädigungen Lohnanteil', '5000'], ['spesen', 'Entschädigungen Spesenanteil', '5820'], ['ahv', 'AHV/ALV-Abzug (Verbindlichkeit)', '2270'], ['teamspesen', 'Teamspesen', '5820']];
const bxKonto = k => String((D.einstellungen.bexio || {})[k] || BX_KONTEN.find(x => x[0] === k)[2]);
const bxDatum = iso => { const [y, m, d] = String(iso).slice(0, 10).split('-'); return d ? `${d}.${m}.${y}` : ''; };
function bxZeilen(s, hj, opt){
  const z = [], hjT = `${HJ[hj].replace(/\s*\(.*\)/, '')} ${s.name}`, heute = new Date().toISOString().slice(0, 10), K = bxKonto;
  const add = (art, datum, beleg, soll, haben, betrag, text, team) => { const b = Math.round(num(betrag) * 100) / 100; if (b > 0) z.push({art, datum, beleg, soll, haben, betrag: b, text, team}); };
  if (opt.belege) azExport(s, hj).forEach(({p, a}) => {
    const st = s.belege[hj]?.[p.id] || {};
    if (st.nachtrag) return;   // Nachtrag: schon verbucht
    if (opt.nurAusbezahlt && st.status !== 'ausbezahlt') return;
    const d = st.datum || opt.datum || heute, nr = `${s.id}-${hj}-${p.id}`, teams = [...new Set(a.pos.map(x => idx.t[x.z.teamId]?.id).filter(Boolean))].join(', ');
    add('lohn', d, nr, K('lohn'), K('bank'), a.lohn, `Entschädigung Lohnanteil ${pname(p)} ${hjT}`, teams);
    add('spesen', d, nr, K('spesen'), K('bank'), a.spesen, `Entschädigung Spesenanteil ${pname(p)} ${hjT}`, teams);
    add('ahv', d, nr, K('bank'), K('ahv'), a.ahv, `AHV/ALV-Abzug ${pname(p)} ${hjT}`, teams);
  });
  if (opt.spesen) (s.spesenAbr || []).filter(a => a.halbjahr === hj && (opt.nurAusbezahlt ? a.status === 'ausbezahlt' : ['geprueft', 'ausbezahlt'].includes(a.status)) && (!ui.q.azTeam || a.teamId === ui.q.azTeam) && scOk(a.teamId)).forEach(a => {
    const c = spCalc(s, a.teamId, hj), d = (a.ausbezahltAm || '').slice(0, 10) || opt.datum || heute, emp = idx.p[a.empfaengerId];
    add('teamspesen', d, `${s.id}-${hj}-SP-${a.teamId}`, K('teamspesen'), K('bank'), c.auszahlung, `Teamspesen ${tname(a.teamId)} ${hjT}${emp ? ', an ' + pname(emp) : ''}${c.vorschuss ? ` (nach Abzug Vorschuss ${chf(c.vorschuss)})` : ''}`, idx.t[a.teamId]?.id || a.teamId);
  });
  return z.sort((x, y) => x.datum.localeCompare(y.datum) || x.beleg.localeCompare(y.beleg));
}
function bxDialog(){
  const s = S(), hj = ui.hj, darf = src?.kind !== 'sb' || istAdmin() || istGS();
  const opt = ui.bxOpt ||= {belege: true, spesen: true, nurAusbezahlt: true, datum: ''};
  const body = () => { const z = bxZeilen(s, hj, opt), tot = k => z.filter(r => r.art === k).reduce((a, r) => a + r.betrag, 0);
    const bank = z.reduce((a, r) => a + (r.art === 'ahv' ? r.betrag : -r.betrag), 0);
    return `<div class="form" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${BX_KONTEN.map(([k, l]) => `<label>${esc(l)}<input data-bxkonto="${k}" value="${esc(bxKonto(k))}" ${darf ? '' : 'disabled'}></label>`).join('')}</div>
      <div class="toolbar" style="flex-wrap:wrap;margin:10px 0">
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-bxopt="belege" ${opt.belege ? 'checked' : ''}> Entschädigungen (Belege)</label>
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-bxopt="spesen" ${opt.spesen ? 'checked' : ''}> Teamspesen</label>
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-bxopt="nurAusbezahlt" ${opt.nurAusbezahlt ? 'checked' : ''}> nur als «ausbezahlt» markierte</label>
        <label style="display:flex;gap:6px;align-items:center">Buchungsdatum, wo keins erfasst ist <input type="date" data-bxdatum value="${esc(opt.datum || '')}"></label></div>
      <p><b>${z.length} Buchungen</b> · Lohnanteil ${chf(tot('lohn'))} · Spesenanteil ${chf(tot('spesen'))} · AHV-Abzug ${chf(tot('ahv'))}${opt.spesen ? ` · Teamspesen ${chf(tot('teamspesen'))}` : ''} · <b>Bank total ${chf(bank)}</b></p>
      <div class="tw" style="max-height:38vh"><table><thead><tr><th>Datum</th><th>Beleg</th><th>Soll</th><th>Haben</th><th class="n">CHF</th><th>Text</th></tr></thead><tbody>${z.slice(0, 300).map(r => `<tr><td>${esc(bxDatum(r.datum))}</td><td class="muted">${esc(r.beleg)}</td><td>${esc(r.soll)}</td><td>${esc(r.haben)}</td><td class="n">${chf(r.betrag)}</td><td>${esc(r.text)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Keine Buchungen. Häkchen «nur ausbezahlte» entfernen oder zuerst Status setzen.</td></tr>'}</tbody></table></div>
      <p class="hint">CSV mit Semikolon (Datum, Beleg, Soll, Haben, Betrag, Text, Team) für den Import in Bexio, z. B. über die Import-App aus dem Bexio-Marketplace. Kontonummern an euren Kontenplan anpassen, sie werden gespeichert. ${azSel(s, hj).size ? `<b>Nur Auswahl: ${azSel(s, hj).size} Personen.</b> ` : ''}${ui.q.azTeam ? 'Teamfilter aktiv: ' + esc(tname(ui.q.azTeam)) + '. ' : ''}${scAktiv() ? 'Bereichsfilter aktiv. ' : ''}</p>`; };
  dialog(`Buchungen für Bexio ${HJ[hj]} ${s.name}`, `<div id="bxBox">${body()}</div>`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">📒 CSV erstellen</button>', rv => {
    if (rv !== 'ok') return;
    const z = bxZeilen(s, hj, opt); if (!z.length) return toast('Keine Buchungen');
    const q = v => { const t = String(v ?? ''); return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const csvT = '﻿' + [['Datum', 'Beleg', 'Soll', 'Haben', 'Betrag', 'Text', 'Team']].concat(z.map(r => [bxDatum(r.datum), r.beleg, r.soll, r.haben, r.betrag.toFixed(2), r.text, r.team])).map(r => r.map(q).join(';')).join('\r\n') + '\r\n';
    download(`Bexio_Buchungen_${s.id}_${hj}${ui.q.azTeam ? '_' + ui.q.azTeam : ''}${azSel(s, hj).size ? '_auswahl' : ''}.csv`, csvT, 'text/csv');
    toast(`${z.length} Buchungen exportiert`);
  });
  const box = $('#bxBox'), neu = () => { box.innerHTML = body(); };
  box.addEventListener('change', e => { const t = e.target;
    if (t.dataset.bxopt) { opt[t.dataset.bxopt] = t.checked; neu(); }
    else if (t.hasAttribute('data-bxdatum')) { opt.datum = t.value; neu(); }
    else if (t.dataset.bxkonto && darf) { D.einstellungen.bexio = {...(D.einstellungen.bexio || {}), [t.dataset.bxkonto]: t.value.trim()}; persist(); neu(); } });
}
