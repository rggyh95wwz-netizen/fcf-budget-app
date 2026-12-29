"use strict";
/* ===== Mitgliederbeiträge: Beträge einstellen, Liste pro Spieler/in, Datei für Club Corner (Reiter in «Mitglieder») =====
   Beitrag = Grundbetrag der Gruppe + Zuschlag Trainings pro Woche + Zuschlag Spiele/Turniere - Abzug für ein eigenes Tenü (pro Team oder Person).
   Beträge pro Saison in einstellungen.beitraege[saisonId] = {g, t, s, r, team: {teamId: {t, s, e, n}}}. Ohne Eintrag gilt btStd(): bis 2026/27 BT_ALT (ergibt die Ansätze aus dem Anmeldeformular), ab BT_AB BT_STD
   mit der Struktur von «Kosten pro Saison» auf der Webseite der Juniorinnen, die Junioren G mit tieferem Grundbetrag. Das dritte Training kostet nichts extra: alle Teams zahlen gleich viel wie bisher, nur Spezialfälle (ein Training, ohne Spiele) rechnen anders.
   BT_FRUEH: Teams, die schon vor BT_AB nach dem neuen Aufbau rechnen, pro Team umschaltbar (n). btAnsatz() gibt dafür die Saison mit vor: true.
   Trainings und Spiele kommen aus den Eckdaten des Teams, hier pro Team übersteuerbar.
   Wer spielt, zahlt, auch als Trainer/in oder Funktionär/in (die Funktion wird über den Lohn entschädigt), und zwar für das Team, in dem die Person spielt.
   Periode: 1. August bis 31. Juli. Wer später eintritt, zahlt anteilig nach Tagen ab Eintritt, gerundet auf ganze Franken.
   Ausnahmen pro Person und Saison (Art, Trainings, Spiele, eigenes Tenü, Eintritt, Rechnung an, nicht auf die Liste) stehen in der Tabelle beitrag_person, nie in einstellungen: die lesen auch Trainer. */
const BT_STD = {g: {juniorenG: 75, jugend: 150, aktive: 200, senioren: 175}, t: {1: 75, 2: 150, 3: 150}, s: {mit: 150, ohne: 0}, r: {tenue: 50}};
const BT_ALT = {g: {juniorenG: 100, jugend: 100, aktive: 150, senioren: 200}, t: {1: 100, 2: 250, 3: 250}, s: {mit: 100, ohne: 0}, r: {tenue: 50}}, BT_AB = 2027, BT_FRUEH = ['FF11', 'FF14'];
const btNeu = s => +String(s.id).slice(0, 4) >= BT_AB, btStd = s => btNeu(s) ? BT_STD : BT_ALT;
const BT_GRUPPE = {juniorenG: 'Junioren G', jugend: 'Kinder und Jugend', aktive: 'Aktive', senioren: 'Senioren'};
const btSaison = s => D.einstellungen.beitraege?.[s.id] || {};
const btWert = (s, a, k) => { if (s.vor && a !== 'r') return BT_STD[a][k]; const v = btSaison(s)[a]?.[k]; return isSet(v) ? num(v) : btStd(s)[a][k]; };
const btJung = g => ['juniorenG', 'jugend'].includes(g);
const btGruppe = t => /^Junioren G\b/.test(t.name) ? 'juniorenG' : t.kategorie === 'Senioren' ? 'senioren' : t.kategorie === 'Herren' || /^Frauen/.test(t.name) ? 'aktive' : ['Kinderfussball', 'Junioren'].includes(t.kategorie) || /^Juniorinnen/.test(t.name) ? 'jugend' : '';
const btFrueh = (s, id) => !btNeu(s) && (btSaison(s).team?.[id]?.n ?? BT_FRUEH.includes(id)), btAnsatz = (s, id) => btFrueh(s, id) ? {id: s.id, vor: true} : s;
function btTeam(s, t){
  const e = s.teamEckdaten[t.id] || {}, u = btSaison(s).team?.[t.id] || {}, g = btGruppe(t), n = num(e.trainingsProWoche);
  const tr = u.t || (n > 0 ? Math.min(3, Math.max(1, Math.round(n))) : 0), sp = u.s || (['meisterschaft', 'testspiele', 'turniere', 'turniereMannschaft'].some(k => num(e[k]) > 0) ? 'mit' : 'ohne');
  const an = btAnsatz(s, t.id); return {t, g, tr, sp, an, eig: !!u.e, betrag: btRechnen(an, g, tr, sp, !!u.e)};
}
/* Jahresbeitrag. tr 0 heisst: Trainings unbekannt. nurGrund: Zuschläge weglassen */
function btRechnen(s, g, tr, sp, eig, nurGrund){
  if (!g || !(tr || nurGrund)) return null;
  return Math.max(0, btWert(s, 'g', g) + (nurGrund ? 0 : btWert(s, 't', tr) + btWert(s, 's', sp)) - (eig ? btWert(s, 'r', 'tenue') : 0));
}
/* Anteil der Periode ab Eintritt. Ohne Datum oder Eintritt vor der Periode: ganzer Beitrag, Eintritt nach der Periode: 0. */
const btJahr = iso => +iso.slice(0, 4) - (iso.slice(5, 7) < '08' ? 1 : 0);
function btAnteil(jahr, iso, betrag){
  const von = Date.UTC(jahr, 7, 1), bis = Date.UTC(jahr + 1, 7, 1), total = Math.round((bis - von) / 864e5), e = iso ? Date.parse(iso + 'T00:00:00Z') : NaN;
  const tage = isNaN(e) ? total : Math.min(total, Math.max(0, Math.round((bis - e) / 864e5)));
  return {tage, total, teil: tage < total, betrag: betrag === null ? null : Math.round(betrag * tage / total)};
}
/* Ausnahmen pro Person. Fehlt die Tabelle noch, gelten sie nur bis zum Neuladen. */
const BT_ART = {'': 'wie Team', verletzt: 'Langzeit verletzt', leistung: 'U-Team', eigen: 'eigene Einstellung'};
/* Gilt für die Person: von Hand gewählt, sonst «U-Team», wenn sie unter «Spielt anderswo» so markiert ist (clubcorner.js). U-Team = nur Grundbetrag. */
const btUAuto = (p, id) => !p.art && anderswo(id)?.art === 'U-Team', btArt = (p, id) => btUAuto(p, id) ? 'leistung' : p.art || '';
const BT_ZAHLER = {selber: 'Person selber oder Familie', spieler: 'Spieler-Patronat, Sponsor hat noch nicht bezahlt', spieler_ok: 'Spieler-Patronat, Sponsor hat bezahlt', gemeinde: 'Gemeinde', patronat: 'Kinder-Patronat', andere: 'andere Person oder Stelle'};
const btKey = (s, id) => s.id + '|' + id, btP = (s, id) => ui.btPers?.[btKey(s, id)] || {};
function btPSetzen(s, id, felder){
  const k = btKey(s, id), alt = ui.btPers[k], n = {art: '', trainings: null, spiele: null, tenue: null, eintritt: null, zahler: '', rechnung: null, weg: false, ...alt, ...felder, saisonId: s.id, ccId: String(id)};
  if (n.art !== 'eigen') n.trainings = n.spiele = null;
  if (!['gemeinde', 'andere'].includes(n.zahler)) n.rechnung = null;
  const leer = !n.art && typeof n.tenue !== 'boolean' && !n.eintritt && !n.weg && !n.zahler; if (leer) delete ui.btPers[k]; else ui.btPers[k] = n;
  render(); if (ui.btPFehlt) return;
  const q = `beitrag_person?saisonId=eq.${encodeURIComponent(s.id)}&ccId=eq.${encodeURIComponent(id)}`;
  ui.btQ = (ui.btQ || Promise.resolve()).then(() => leer ? sb(q, {method: 'DELETE', headers: {Prefer: 'return=minimal'}}) : sbUpsert('beitrag_person', [{...n, geaendertAm: new Date().toISOString(), geaendertVon: src.user}], ['saisonId', 'ccId'])).then(() => true)
    .catch(e => { toast('Nicht gespeichert: ' + e.message); ui.btEin = null; if (ui.view === 'mitglieder' && ui.mgTab === 'beitraege') render(); });   // neu laden zeigt den gespeicherten Stand
}
/* Beitrag einer Person: Team als Basis, darüber die Ausnahme. Ohne Team (spielt anderswo) kommt die Gruppe bei einer Ausnahme aus dem Jahrgang. */
function btPersonBetrag(s, b, p, m){
  const an = b?.an || s;
  const alter = +String(s.id).slice(0, 4) - mgJahr(m.geburtstag), g = b?.g || (p.art && +mgJahr(m.geburtstag) ? (alter < 20 ? 'jugend' : 'aktive') : '');
  const eig = typeof p.tenue === 'boolean' ? p.tenue : !!b?.eig;
  if (['verletzt', 'leistung'].includes(p.art)) return {g, tr: 0, sp: '', eig, betrag: btRechnen(an, g, 0, '', eig, true)};
  if (p.art !== 'eigen') return {g, tr: b?.tr || 0, sp: b?.sp || '', eig, betrag: b ? btRechnen(an, g, b.tr, b.sp, eig) : null};
  const tr = p.trainings || b?.tr || 0, sp = p.spiele || b?.sp || 'ohne';
  return {g, tr, sp, eig, betrag: btRechnen(an, g, tr, sp, eig)};
}
const btDat = iso => iso.split('-').reverse().join('.');
const btDatOk = v => /^20\d\d-\d\d-\d\d$/.test(v);
/* Eintritt: von Hand in der Liste, sonst aus der Neuanmeldung, sonst neu im Import aus Club Corner (Näherung, darum «bitte prüfen») */
async function btEintritteLaden(){
  ui.btEin = {}; ui.btEinFehler = ''; ui.btLaed = true;
  try { await ui.btQ; const n = {}; for (let o = 0; ; o += 1000) { const l = await sb('beitrag_person?select=*&order=saisonId,ccId', {headers: {Range: `${o}-${o + 999}`, 'Range-Unit': 'items'}}); l.forEach(x => { n[x.saisonId + '|' + x.ccId] = x; }); if (l.length < 1000) break; } ui.btPers = n; ui.btPFehlt = ''; }
  catch(e){ ui.btPers ||= {}; ui.btPFehlt = e.message || 'Fehler'; }
  try { ui.btKarten = await sb('patronate?select=name,teamId,patron&patron=not.is.null&limit=2000'); ui.btKFehler = ''; } catch(e){ ui.btKarten = []; ui.btKFehler = e.message || 'Fehler'; }
  ui.btTopf = await sb('rpc/kinder_topf', {method: 'POST', body: '{}'}).catch(() => null);
  try { (await sb('anmeldungen?select=ccNr,eintritt:daten->>eintritt')).forEach(a => { const e = a.eintritt || a.daten?.eintritt; if (a.ccNr && e) ui.btEin[String(a.ccNr).trim()] = e; }); }
  catch(e){ ui.btEinFehler = e.message; }
  ui.btLaed = false;
  if (ui.view === 'mitglieder' && ui.mgTab === 'beitraege') render();
}
function btEintritt(s, m, basis){
  const id = String(m.ccId), hand = btP(s, id).eintritt; if (hand) return [hand, ''];
  if (ui.btEin?.[id]) return [ui.btEin[id], ''];
  const spaeter = x => x && new Date(x) - new Date(basis) > 864e5, z = spaeter(m.erstImport) ? m.erstImport : spaeter(m.spielerSeit) ? m.spielerSeit : '';
  return z ? [ppIso(new Date(z)), 'Eintritt aus dem Import'] : ['', ''];
}
/* Teams, in denen eine Trainerin oder ein Trainer selber spielt: ohne die Teams, die sie trainieren. In Club Corner stehen beide Arten zusammen.
   Bleibt nur das trainierte Team: Erwachsenenteam = spielt dort mit, Juniorenteam = spielt nur, wer im Alter der Junioren ist. */
function btSpieltIn(alle, m, trainiert, jahr){
  const gross = alle.filter(x => !btJung(x.g)), jung = !(jahr - mgJahr(m.geburtstag) > 21), l = jung ? alle : gross, ohne = l.filter(x => !trainiert.has(x.t.id));
  return ohne.length ? ohne : l;
}
/* Spielerkarten mit Patron (Sponsoring › Patronate) haben keine PersonID: Zuordnung über Name und Team.
   Auf der Karte fehlen oft zweite Vornamen. Dann zählt sie, wenn alle ihre Namensteile genau bei einer Person im Team vorkommen. */
function btKarten(){
  const teile = n => String(n || '').split(/[\s-]+/).map(ccNorm).filter(Boolean), team = new Map(), patron = new Map(), ohne = [];
  (ui.mgRows || []).filter(m => m.aktiv && m.spieler).forEach(m => { const x = {id: String(m.ccId), n: teile(m.vorname + ' ' + m.nachname)}; (m.appTeams?.length ? m.appTeams : mgAppTeams(m.teams)).forEach(t => (team.get(t) || team.set(t, []).get(t)).push(x)); });
  (ui.btKarten || []).filter(k => String(k.patron || '').trim()).forEach(k => {
    const n = teile(k.name), l = (team.get(k.teamId) || []).filter(x => n.length && n.every(w => x.n.includes(w))), g = l.filter(x => x.n.length === n.length), wer = g.length === 1 ? g[0] : l.length === 1 ? l[0] : null;
    if (wer) patron.set(wer.id, k.patron.trim()); else ohne.push(k);
  });
  return {patron, ohne};
}
/* Eine Zeile pro Spieler/in. Mehrere Teams: der höchste Beitrag, einmal. */
function btZeilen(s){
  const jahr = +String(s.id).slice(0, 4), T = new Map(), basis = mgBasis(ui.mgRows || []), pcc = new Map(D.personen.filter(p => p.ccId).map(p => [p.id, String(p.ccId)])), tr = new Map(), karten = btKarten().patron;
  s.zuordnungen.forEach(z => { const c = pcc.get(z.personId); if (c && z.teamId) (tr.get(c) || tr.set(c, new Set()).get(c)).add(z.teamId); });
  const team = id => { if (!T.has(id)) T.set(id, idx.t[id] ? btTeam(s, idx.t[id]) : null); return T.get(id); };
  return (ui.mgRows || []).filter(m => m.aktiv && m.spieler).map(m => {
    const inCC = (m.appTeams?.length ? m.appTeams : mgAppTeams(m.teams)).map(team).filter(x => x && x.g), alle = m.trainer || m.funktionaer ? btSpieltIn(inCC, m, tr.get(String(m.ccId)) || new Set(), jahr) : inCC, b = [...alle].sort((x, y) => num(y.betrag) - num(x.betrag))[0], p = [];
    const frei = inCC.length && !alle.length ? (m.trainer ? 'Trainer/in' : 'Funktionär/in') + ', spielt nicht selber' : '';
    if (frei) return {m, b, per: {}, x: null, wer: '', patron: '', frei, voll: 0, betrag: 0, ein: '', a: null, p};
    const per = btP(s, m.ccId), art = btArt(per, m.ccId), x = btPersonBetrag(s, b, {...per, art}, m), [ein, woher] = btEintritt(s, m, basis), a = btAnteil(jahr, ein, x.betrag);
    if (!art && anderswo(m)) p.push(['spielt anderswo', anderswo(m).art, anderswo(m).verein].filter(Boolean).join(', '));
    if (!b && !art) p.push('ohne Team'); else if (x.betrag === null) p.push('Trainings pro Woche fehlen beim Team');
    if (alle.length > 1) p.push('mehrere Teams: ' + alle.map(x => x.t.name).join(', '));
    if (woher && a.teil) p.push(woher); if (!a.tage) p.push('Eintritt erst nach dieser Periode');
    if (inCC.length > alle.length) p.push((m.trainer ? 'auch Trainer/in' : 'auch Funktionär/in') + ', in Club Corner auch bei ' + inCC.filter(x => !alle.includes(x)).map(x => x.t.name).join(', '));
    if (m.schiri) p.push('auch Schiedsrichter/in');
    if (btJung(b?.g) && +mgJahr(m.geburtstag) && jahr - mgJahr(m.geburtstag) > 21) p.push('Alter passt nicht zum Team');
    const patron = karten.get(String(m.ccId)) || '', wer = per.zahler || (patron ? 'spieler' : 'selber'); return {m, b, per, art, x, wer, patron, frei, voll: x.betrag, betrag: a.betrag, ein, a, p};
  });
}
/* Neuanmeldung: Eintritt eintragen, Knopf rechnet den Beitrag bis zum nächsten 1. August */
function btAnmBlock(a){
  const d = a.daten || {}, ein = d.eintritt || '', jahr = ein ? btJahr(ein) : 0;
  let txt = 'Rechnet vom Eintritt bis zur neuen Rechnungsperiode am 1. August.';
  if (ein) { const s = D.saisons.find(x => +String(x.id).slice(0, 4) === jahr), t = a.teamId && idx.t[a.teamId], b = s && t ? btTeam(s, t).betrag : null, x = btAnteil(jahr, ein, b);
    txt = !t ? 'Eintritt gespeichert. Der Betrag folgt, sobald ein Team bekannt ist: siehe Mitglieder › Beiträge.' : b === null ? 'Eintritt gespeichert. Für dieses Team fehlen in dieser Saison die Angaben, darum gibt es noch keinen Betrag.'
      : `<b style="font-size:17px;color:var(--text)">CHF ${chf0(x.betrag)}</b><br>${btDat(ein)} bis 31.07.${jahr + 1}: ${x.tage} von ${x.total} Tagen, ganzes Jahr CHF ${chf0(b)}`; }
  return `<h3>Mitgliederbeitrag</h3><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><label>Eintritt<br><input type="date" id="btAnmEin" value="${esc(ein || ppIso(new Date()))}"></label><button type="button" class="btn pri" data-ab="beitrag">Beitrag berechnen</button></div><p class="hint" id="btAnmTxt">${txt}</p>`;
}
async function btAnmRechnen(a){
  const v = $('#btAnmEin').value; if (!btDatOk(v)) return toast('Bitte das Datum des Eintritts eingeben');
  const alt = a.daten; try { await anmPatch(a, {daten: {...(a.daten || {}), eintritt: v}, status: a.status}); } catch(e){ a.daten = alt; return toast('Nicht gespeichert: ' + e.message); }
  ui.btEin = null; const el = $('#anmBtr'); if (el) el.innerHTML = btAnmBlock(a);
}
const btZahlt = z => num(z.betrag) > 0 && !z.per.weg, btDrauf = z => btZahlt(z) && z.wer === 'selber';   /* Liste für Club Corner: nur, wer selber zahlt */
const btAndere = z => btZahlt(z) && ['gemeinde', 'patronat', 'andere'].includes(z.wer), btNichtBezahlt = z => btZahlt(z) && z.wer === 'selber' && !!z.patron, btSumme = l => l.reduce((a, x) => a + x.betrag, 0);
/* Was im Topf der Kinder-Patronate für Beiträge dieser Saison da ist, schon gebuchte Einsätze eingerechnet */
function btTopfDa(s){
  const l = ui.btTopf, sa = kpName(+String(s.id).slice(0, 4)), n = x => +x || 0; if (!l) return null;
  const t = l.find(x => x.saison === sa) || {}; return l.filter(x => x.saison < sa).reduce((a, x) => a + n(x.bezahlt) - n(x.eingesetzt), 0) + n(t.bezahlt) - n(t.camp);
}
/* Anhänge zur anderen Rechnungsadresse: privater Bucket «beitraege», Liste in rechnung.dateien = [{pfad, name}]. Fotos werden verkleinert, PDF und Mails bleiben unverändert. */
const BT_MAIL = {eml: 'message/rfc822', msg: 'application/vnd.ms-outlook'}, btEndung = n => String(n).split('.').pop().toLowerCase();
const btDateiArt = d => d.type === 'application/pdf' || btEndung(d.name) === 'pdf' ? 'pdf' : BT_MAIL[btEndung(d.name)] ? btEndung(d.name) : /^image\//.test(d.type) ? 'jpg' : '';
async function btDateiHoch(s, d){
  const art = btDateiArt(d), b = art === 'jpg' ? await ptBlob(d, 1800, false) : d; if (b.size > 8388608) throw new Error(`${d.name} ist grösser als 8 MB`);
  const pfad = `${s.id}/${crypto.randomUUID()}.${art}`; await sbStorage('POST', `object/beitraege/${pfad}`, b, {'Content-Type': BT_MAIL[art] || (art === 'pdf' ? 'application/pdf' : 'image/jpeg')}); return {pfad, name: d.name};
}
const btDateiWeg = l => l.length ? sbStorage('DELETE', 'object/beitraege', JSON.stringify({prefixes: l.map(x => x.pfad)}), {'Content-Type': 'application/json'}).catch(e => toast('Anhang nicht gelöscht: ' + e.message)) : null;
function btZahlerDialog(id){
  const s = S(), z = btZeilen(s).find(x => String(x.m.ccId) === String(id)); if (!z) return;
  const r = z.per.rechnung || {}, f = [['name', 'Name'], ['zusatz', 'Abteilung oder Zusatz'], ['adresse', 'Adresse'], ['plz', 'PLZ'], ['ort', 'Ort'], ['email', 'E-Mail'], ['referenz', 'Referenz oder Zeichen']];
  const alt = [...new Map(Object.values(ui.btPers || {}).filter(p => p.rechnung?.name).map(p => [[p.rechnung.name, p.rechnung.zusatz, p.rechnung.adresse, p.rechnung.plz].join('|'), p.rechnung])).values()];
  dialog(`Rechnung an: ${z.m.vorname} ${z.m.nachname}`, `<div class="form"><label class="full">Wer zahlt den Beitrag?<select name="zahler">${Object.entries(BT_ZAHLER).map(([k, l]) => `<option value="${k}" ${k === z.wer ? 'selected' : ''}>${k === 'selber' && z.patron ? 'Person selber oder Familie, der Sponsor zahlt nicht' : l}</option>`).join('')}</select></label>
    <p class="full hint" id="btZHint" style="margin:0"></p>
    <div class="full form" id="btZAdr">${alt.length ? `<label class="full">Adresse übernehmen<select id="btZAlt"><option value="">– schon erfasste Adresse wählen –</option>${alt.map((x, i) => `<option value="${i}">${esc([x.name, x.zusatz, x.ort].filter(Boolean).join(', '))}</option>`).join('')}</select></label>` : ''}
      ${f.map(([k, l]) => ff(k, l, r[k] || '', k === 'email' ? 'email' : 'text')).join('')}
      <div class="full"><div class="hint" style="margin:0 0 6px">Anhänge, zum Beispiel die Kostengutsprache oder die E-Mail</div><div id="btZDat"></div><label class="btn sm" style="cursor:pointer">📎 Datei anhängen<input type="file" id="btZFile" accept="image/*,application/pdf,.eml,.msg" multiple hidden></label> <small class="hint">PDF, Bild oder E-Mail (.eml, .msg), bis 8 MB</small></div></div></div>`,
    '<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>');
  const F = k => $(`#dlgBody [name=${k}]`), zeig = () => { const v = F('zahler').value; $('#btZAdr').style.display = ['gemeinde', 'andere'].includes(v) ? '' : 'none';
    const da = btTopfDa(s), l = btZeilen(s).filter(x => btAndere(x) && x.wer === 'patronat' && String(x.m.ccId) !== String(id));
    $('#btZHint').textContent = v === 'patronat' ? `${da === null ? 'Der Stand des Topfs ist gerade nicht bekannt.' : `Im Topf ${kpName(+String(s.id).slice(0, 4))}: CHF ${chf0(da)}, davon schon vorgesehen: CHF ${chf0(btSumme(l))}. Dieser Beitrag: CHF ${chf0(num(z.betrag))}.`} Den Einsatz danach unter Sponsoring › Kinder-Patronate buchen, ohne Namen.` : v.startsWith('spieler') ? `${z.patron ? `Patron auf der Spielerkarte: ${z.patron}. ` : 'Auf keiner Spielerkarte steht ein Patron für diese Person. '}Die Person bekommt keine Rechnung. Zahlt der Sponsor doch nicht, hier «Person selber» wählen, dann kommt sie auf die Liste für Club Corner.` : v !== 'selber' ? 'Die Person kommt nicht auf die Liste für Club Corner, sondern in die Datei «Andere Rechnungsadressen».' : ''; };
  const dateien = [...(r.dateien || [])], weg = [], url = {};
  const datZeig = () => { $('#btZDat').innerHTML = dateien.map((x, i) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span style="flex:1;min-width:0;overflow-wrap:anywhere">${url[x.pfad] ? `<a href="${esc(url[x.pfad])}" target="_blank" rel="noopener">${esc(x.name)}</a>` : esc(x.name)}${x.pfad ? '' : ' <small class="hint">wird beim Speichern hochgeladen</small>'}</span><button type="button" class="btn sm ghost" data-i="${i}" aria-label="${esc(x.name)} entfernen">✕</button></div>`).join(''); };
  $('#btZDat').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const [x] = dateien.splice(+b.dataset.i, 1); if (x.pfad) weg.push(x); datZeig(); };
  $('#btZFile').onchange = e => { for (const d of e.target.files) { if (!btDateiArt(d)) toast(`${d.name}: nur PDF, Bild oder E-Mail`); else dateien.push({name: d.name, datei: d}); } e.target.value = ''; datZeig(); };
  datZeig();
  if (dateien.length) sbStorage('POST', 'object/sign/beitraege', JSON.stringify({expiresIn: 3600, paths: dateien.map(x => x.pfad)}), {'Content-Type': 'application/json'}).then(l => { (l || []).forEach(x => { const n = dateien.find(d => d.pfad === x.path)?.name; if (x.signedURL) url[x.path] = sbCfg().url + '/storage/v1' + x.signedURL + (BT_MAIL[btEndung(x.path)] ? '&download=' + encodeURIComponent(n || '') : ''); }); if ($('#btZDat')) datZeig(); }).catch(() => {});
  F('zahler').onchange = zeig; zeig();
  if ($('#btZAlt')) $('#btZAlt').onchange = e => { const x = alt[+e.target.value]; if (e.target.value !== '' && x) f.forEach(([k]) => { if (k !== 'referenz') F(k).value = x[k] || ''; }); };
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const v = F('zahler').value, adr = ['gemeinde', 'andere'].includes(v), knopf = e.currentTarget, x = Object.fromEntries(f.map(([k]) => [k, F(k).value.trim()]));
    if (adr && !(x.name && x.adresse && x.plz && x.ort)) return toast('Name, Adresse, PLZ und Ort ausfüllen');
    const neu = adr ? dateien.filter(d => d.datei) : [], hoch = [], bleibt = adr ? dateien.filter(d => d.pfad) : [], alle = r.dateien || [];
    if (neu.length && ui.btPFehlt) return toast('Anhänge können gerade nicht gespeichert werden');
    if (!adr && alle.length && !await frage(`${alle.length === 1 ? 'Der Anhang wird' : `Die ${alle.length} Anhänge werden`} gelöscht, weil keine andere Adresse mehr zahlt.`, 'Löschen und speichern')) return;
    knopf.disabled = true; if (neu.length) knopf.textContent = 'Lädt hoch …';
    try { for (const d of neu) hoch.push(await btDateiHoch(s, d.datei)); }
    catch(err){ btDateiWeg(hoch); knopf.disabled = false; knopf.textContent = 'Speichern'; return toast('Anhang nicht hochgeladen: ' + err.message); }
    if (neu.length && (!knopf.isConnected || !$('#dlg').open)) return btDateiWeg(hoch);   // inzwischen abgebrochen
    if (bleibt.length + hoch.length) x.dateien = [...bleibt, ...hoch];
    $('#dlg').close('cancel'); btPSetzen(s, id, {zahler: v === (z.patron ? 'spieler' : 'selber') ? '' : v, rechnung: x});
    if (!ui.btPFehlt) ui.btQ.then(ok => btDateiWeg(ok ? (adr ? weg : alle) : hoch)); };
}
/* Filter der Liste. Die Dateien enthalten, was der Filter zeigt: so lässt sich auch nur ein Nachlauf ausgeben */
const BT_FILTER = {pruefen: ['Bitte prüfen', x => x.p.length], spieler: ['Spieler-Patronat offen', x => btZahlt(x) && x.wer === 'spieler'], spieler_ok: ['Spieler-Patronat bezahlt', x => btZahlt(x) && x.wer === 'spieler_ok'], spieler_nein: ['Sponsor zahlt nicht, selber', btNichtBezahlt],
  zahler: ['Gemeinde, Kinder-Patronat, andere', btAndere], ausnahme: ['Ausnahmen', x => x.art || x.per.weg || typeof x.per.tenue === 'boolean'], tenue: ['Eigenes Tenü', x => x.x?.eig], anteil: ['Anteilig', x => x.a?.teil], frei: ['Spielt nicht selber', x => x.frei]};
const btGefiltert = z => { const f = ui.btF || ''; return z.filter(x => !f || (BT_FILTER[f] ? BT_FILTER[f][1](x) : x.b?.t.id === f)); };
/* Suche in der Liste: über alle Teams, unabhängig vom Filter. Die Dateien richten sich weiter nur nach dem Filter. */
function btGesucht(z, text){
  const q = String(text || '').trim(), w = q.split(/[\s,]+/).map(ccNorm).filter(Boolean); if (/^\d+$/.test(q)) return z.filter(x => String(x.m.ccId).includes(q));
  return z.filter(x => { const n = ccNorm(x.m.nachname + x.m.vorname + (x.per.rechnung?.name || '')); return w.length && w.every(t => n.includes(t)); });
}
const btExport = s => btGefiltert(btZeilen(s)).filter(btDrauf);
const btText = (s, x) => `Mitgliederbeitrag ${s.name.replace(/^Saison /, '')}${x.a.teil ? `, anteilig ab ${btDat(x.ein)}` : ''}`;
const btFr = n => 'CHF ' + chf0(n);
function btReiter(){
  if (!ui.btEin) btEintritteLaden();
  if (ui.btLaed) return '<div class="card"><p class="muted">Lade …</p></div>';
  const s = S(), z = btZeilen(s), f = ui.btF || '', ok = z.filter(btDrauf), summe = ok.reduce((a, x) => a + x.betrag, 0), pr = z.filter(x => x.p.length).length, fr = z.filter(x => x.frei).length, an = z.filter(btAndere), pat = an.filter(x => x.wer === 'patronat'), da = btTopfDa(s), sp = z.filter(x => btZahlt(x) && x.wer.startsWith('spieler')), spOk = sp.filter(x => x.wer === 'spieler_ok'), nein = z.filter(btNichtBezahlt), ohneK = btKarten().ohne, gefiltert = btGefiltert(z), sucht = (ui.q.bt || '').trim(), zeig = sucht ? btGesucht(z, sucht) : gefiltert, nCsv = gefiltert.filter(btDrauf).length, nAnd = gefiltert.filter(btAndere).length;
  const feld = (a, k, l) => `<label class="btf"><span>${esc(l)}</span><input type="number" min="0" step="10" inputmode="numeric" data-bt="${a}" data-k="${k}" value="${btWert(s, a, k)}"></label>`;
  const karte = (t, h, i) => `<div class="card"><h3 style="margin:0">${t}</h3><p class="hint" style="margin:2px 0 8px">${h}</p>${i}</div>`;
  const teams = D.teams.filter(t => t.aktiv !== false && btGruppe(t)).map(t => ({...btTeam(s, t), n: z.filter(x => x.b?.t.id === t.id).length})).filter(x => x.n);
  const kpi = (l, v, i) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${i}</div></div>`;
  return `<div class="btk">${karte('1. Grundbetrag', 'Pro Jahr', Object.entries(BT_GRUPPE).map(([k, l]) => feld('g', k, l)).join(''))}
      ${karte('2. Trainings pro Woche', 'Zuschlag', feld('t', 1, '1 Training') + feld('t', 2, '2 Trainings') + feld('t', 3, '3 Trainings'))}
      ${karte('3. Spiele und Turniere', 'Zuschlag', feld('s', 'mit', 'mit') + feld('s', 'ohne', 'ohne'))}
      ${karte('4. Eigenes Tenü', 'Abzug pro Jahr', feld('r', 'tenue', 'Abzug'))}</div>
    <div class="kpis">${kpi('Auf der Liste', ok.length, `von ${z.length}, ${fr} Trainer oder Funktionäre spielen nicht selber`)}${kpi('Total', btFr(summe), esc(s.name))}${kpi('Spieler-Patronat', sp.length, `${spOk.length} bezahlt, ${sp.length - spOk.length} offen${nein.length ? `, ${nein.length} zahlen doch selber` : ''}`)}${kpi('Andere zahlen', btFr(btSumme(an)), `${an.length} Personen: Gemeinde, Kinder-Patronat, andere`)}${kpi('Bitte prüfen', pr, 'mehrere Teams, Eintritt, Alter')}</div>
    <div class="card"><h2 style="margin-top:0">Beitrag pro Team <small>Basis für alle im Team</small></h2><div class="tw"><table><thead><tr><th>Team</th><th class="n">Grundbetrag</th><th>Trainings</th><th>Spiele, Turniere</th><th>Eigenes Tenü</th><th class="n">Beitrag</th><th class="n">Spieler</th><th class="n">Total</th></tr></thead><tbody>
      ${teams.map(x => `<tr><td>${esc(x.t.name)}<br><small class="hint">${BT_GRUPPE[x.g]}</small>${btNeu(s) ? '' : `<label class="hint" style="display:flex;gap:6px;align-items:center;font-size:12px"><input type="checkbox" class="azcb" data-btt="n" data-k="${esc(x.t.id)}" ${x.an.vor ? 'checked' : ''}> neuer Aufbau</label>`}</td><td class="n">${chf0(btWert(x.an, 'g', x.g))}</td><td><select data-btt="t" data-k="${esc(x.t.id)}" aria-label="Trainings ${esc(x.t.name)}">${x.tr ? '' : '<option value="">fehlt</option>'}${[1, 2, 3].map(n => `<option ${n === x.tr ? 'selected' : ''}>${n}</option>`).join('')}</select> ${x.tr ? `<small class="hint">+ ${chf0(btWert(x.an, 't', x.tr))}</small>` : ''}</td>
        <td><select data-btt="s" data-k="${esc(x.t.id)}" aria-label="Spiele ${esc(x.t.name)}">${['mit', 'ohne'].map(n => `<option ${n === x.sp ? 'selected' : ''}>${n}</option>`).join('')}</select> <small class="hint">+ ${chf0(btWert(x.an, 's', x.sp))}</small></td><td><input type="checkbox" class="azcb" data-btt="e" data-k="${esc(x.t.id)}" aria-label="Eigenes Tenü ${esc(x.t.name)}" ${x.eig ? 'checked' : ''}>${x.eig ? ` <small class="hint">- ${chf0(btWert(s, 'r', 'tenue'))}</small>` : ''}</td><td class="n"><b>${x.betrag === null ? '–' : chf0(x.betrag)}</b></td><td class="n">${x.n}</td><td class="n">${x.betrag === null ? '–' : chf0(x.betrag * x.n)}</td></tr>`).join('')}</tbody><tfoot><tr><th>Total Basis</th><th></th><th></th><th></th><th></th><th></th><th class="n">${teams.reduce((a, x) => a + x.n, 0)}</th><th class="n">${chf0(teams.reduce((a, x) => a + num(x.betrag) * x.n, 0))}</th></tr></tfoot></table></div>
      <p class="hint">Total Basis: ganzes Jahr, ohne Ausnahmen, anteilige Beiträge und Patronate. Trainings und Spiele kommen aus den Eckdaten des Teams in der Budget-Matrix. Was du hier änderst, gilt für alle im Team, aber nur für die Beiträge. Einzelne Personen stellst du unten in der Liste ein. Die Beträge im Anmeldeformular ändern sich dadurch nicht.${btNeu(s) ? '' : ' «Neuer Aufbau» rechnet das Team schon jetzt mit den Ansätzen ab 2027/28.'}</p></div>
    <div class="card"><div class="toolbar" style="flex-wrap:wrap"><h2 style="margin:0;flex:1 1 220px">Liste für Club Corner</h2>
      <input type="search" placeholder="🔍 Name oder PersonID" aria-label="Person suchen" data-q="bt" value="${esc(ui.q.bt || '')}" style="width:200px">
      <select id="btFilter" aria-label="Filter" style="max-width:230px"><option value="">Alle (${z.length})</option>${Object.entries(BT_FILTER).map(([k, [l, w]]) => `<option value="${k}" ${f === k ? 'selected' : ''}>${l} (${z.filter(w).length})</option>`).join('')}${teams.map(x => `<option value="${esc(x.t.id)}" ${f === x.t.id ? 'selected' : ''}>${esc(x.t.name)} (${x.n})</option>`).join('')}</select>
      <button class="btn" data-act="btExcel">⇩ Excel zum Prüfen</button><button class="btn pri" data-act="btCsv">⇩ CSV für Club Corner (${nCsv})</button>${an.length ? `<button class="btn" data-act="btCsvAndere">⇩ Andere Rechnungsadressen (${nAnd})</button>` : ''}</div>
      ${ui.btKFehler ? '<div class="notice">Die Spieler-Patronate konnten nicht geladen werden. Spieler mit Patron stehen darum vielleicht als «selber» da.</div>' : ''}${ohneK.length ? `<div class="notice">Spielerkarten mit Patron, die zu niemandem im Team eindeutig passen: ${esc(ohneK.map(k => k.name).join(', '))}. Bitte «Rechnung an» von Hand setzen.</div>` : ''}
      ${pat.length && da !== null && btSumme(pat) > da ? `<div class="notice">Für Kinder-Patronate sind ${btFr(btSumme(pat))} vorgesehen, im Topf sind ${btFr(da)}.</div>` : ''}
      ${ui.btPFehlt ? '<div class="notice">Ausnahmen pro Person können gerade nicht gespeichert werden. Was du in der Liste änderst, gilt nur, bis du die App neu lädst.</div>' : ''}
      ${ui.btEinFehler ? `<div class="notice">Die Eintritte aus den Neuanmeldungen konnten nicht geladen werden (${esc(ui.btEinFehler)}). Neue Mitglieder stehen darum vielleicht mit dem ganzen Beitrag da.</div>` : ''}
      <p class="hint">Rechnungsperiode 1. August bis 31. Juli. Mit einem Eintritt nach dem 1. August rechnet die App anteilig nach Tagen. Das Datum kommt aus der Neuanmeldung, du kannst es hier ändern. Unter «Einstellung» weicht eine Person von ihrem Team ab. Hat die Spielerkarte einen Patron, gilt das Spieler-Patronat. Zahlt der Sponsor nicht oder jemand anders, klicke auf «Rechnung an». Haken weg = kommt nicht in die Dateien. Die Dateien enthalten, was der Filter zeigt.</p>
      ${sucht ? `<p class="hint"><b>${zeig.length} gefunden</b> in allen Teams. Die Dateien enthalten weiterhin, was der Filter zeigt, nicht das Ergebnis der Suche.</p>` : ''}<div class="tw" style="max-height:65vh${sucht ? ';min-height:65vh' : ''}"><table><thead><tr><th></th><th>Name</th><th>Team</th><th class="n">Beitrag</th><th>Einstellung</th><th>Eintritt</th><th>Rechnung an</th></tr></thead><tbody>
      ${zeig.map(x => { const id = String(x.m.ccId), da = num(x.betrag) > 0; return `<tr${x.per.weg ? ' class="muted"' : ''}><td><input type="checkbox" class="azcb" data-btweg="${esc(id)}" aria-label="${esc(x.m.nachname)} ${esc(x.m.vorname)} auf die Liste" ${da && !x.per.weg ? 'checked' : ''} ${da ? '' : 'disabled'}></td><td style="white-space:normal"><b>${esc(x.m.nachname)}</b> ${esc(x.m.vorname)}<br><small class="hint">${esc(id)} · ${mgGebTxt(x.m.geburtstag)}</small>${x.p.length ? `<br><small style="color:var(--accent)">${esc(x.p.join(', '))}</small>` : ''}</td><td>${esc(x.b?.t.name || '')}</td><td class="n">${x.betrag === null ? '–' : chf0(x.betrag)}${x.a?.teil && x.voll !== null ? `<br><small class="hint">von ${chf0(x.voll)}</small>` : ''}${['verletzt', 'leistung'].includes(x.art) ? '<br><small class="hint">Grundbetrag</small>' : ''}</td><td>${x.frei ? '' : `<select data-btp="art" data-k="${esc(id)}" style="max-width:165px" aria-label="Einstellung ${esc(x.m.nachname)} ${esc(x.m.vorname)}">${Object.entries(BT_ART).filter(([k]) => k !== 'leistung' || !btUAuto(x.per, id)).map(([k, l]) => `<option value="${k}" ${k === (x.per.art || '') ? 'selected' : ''}>${!k && anderswo(id)?.art === 'U-Team' ? 'U-Team (markiert)' : l}</option>`).join('')}</select>${x.per.art === 'eigen' ? `<div style="display:flex;gap:6px;margin-top:6px"><select data-btp="trainings" data-k="${esc(id)}" aria-label="Trainings">${x.x.tr ? '' : '<option value="">Trainings?</option>'}${[1, 2, 3].map(n => `<option value="${n}" ${n === x.x.tr ? 'selected' : ''}>${n} Tr.</option>`).join('')}</select><select data-btp="spiele" data-k="${esc(id)}" aria-label="Spiele">${['mit', 'ohne'].map(n => `<option value="${n}" ${n === x.x.sp ? 'selected' : ''}>${n === 'mit' ? 'mit Spielen' : 'ohne Spiele'}</option>`).join('')}</select></div>` : ''}<label style="display:flex;gap:6px;align-items:center;margin-top:4px;font-size:12px"><input type="checkbox" class="azcb" data-btten="${esc(id)}" ${x.x.eig ? 'checked' : ''}> eigenes Tenü</label>`}</td><td>${x.frei ? '' : `<input type="date" data-btein="${esc(id)}" value="${esc(x.ein)}" aria-label="Eintritt ${esc(x.m.nachname)} ${esc(x.m.vorname)}">`}</td><td>${x.frei ? `<span class="muted">${x.frei}, zahlt nichts</span>` : `<button type="button" class="btn sm${x.wer === 'selber' && !x.patron ? ' ghost' : ''}" data-act="btZahler" data-id="${esc(id)}" style="max-width:150px;overflow:hidden;text-overflow:ellipsis" title="Rechnung an ändern">${esc({selber: 'selber', spieler: 'Patronat offen', spieler_ok: 'Patronat bezahlt', patronat: 'Kinder-Patronat'}[x.wer] || x.per.rechnung?.name || BT_ZAHLER[x.wer])}</button>${x.per.rechnung?.dateien?.length ? ` <small class="hint" title="Anhänge">📎 ${x.per.rechnung.dateien.length}</small>` : ''}${x.patron ? `<br><small class="hint">${x.wer === 'selber' ? 'zahlt nicht: ' : ''}${esc(x.patron)}</small>` : ''}`}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Niemand in dieser Auswahl</td></tr>'}</tbody></table></div></div>`;
}
const btCsvKopf = ['PersonID', 'Name', 'Vorname', 'Geburtsdatum', 'Team', 'Betrag', 'Text'], btCsvZeile = (s, x) => [x.m.ccId, x.m.nachname, x.m.vorname, mgGebTxt(x.m.geburtstag), x.b?.t.name || '', x.betrag.toFixed(2), btText(s, x)];
function btCsvLaden(name, z, zeilen){
  const q = v => { const t = String(v ?? ''); return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  download(name, '\ufeff' + zeilen.map(r => r.map(q).join(';')).join('\r\n') + '\r\n', 'text/csv');
  toast(`${z.length} Personen, ${btFr(btSumme(z))}`);
}
function btCsv(){
  const s = S(), z = btExport(s); if (!z.length) return toast('Niemand auf der Liste');
  btCsvLaden(`Mitgliederbeitraege_${s.id}.csv`, z, [btCsvKopf, ...z.map(x => btCsvZeile(s, x))]);
}
/* Rechnungen an andere: eigene Datei mit der Adresse, sie kommt nicht nach Club Corner */
function btCsvAndere(){
  const s = S(), z = btGefiltert(btZeilen(s)).filter(btAndere); if (!z.length) return toast('Niemand auf der Liste');
  btCsvLaden(`Mitgliederbeitraege_${s.id}_andere_Adressen.csv`, z, [[...btCsvKopf, 'Zahler', 'Rechnung an', 'Zusatz', 'Adresse', 'PLZ', 'Ort', 'E-Mail', 'Referenz', 'Anhänge'],
    ...z.map(x => { const r = x.per.rechnung || {}; return [...btCsvZeile(s, x), BT_ZAHLER[x.wer], r.name, r.zusatz, r.adresse, r.plz, r.ort, r.email, r.referenz, (r.dateien || []).map(d => d.name).join(', ')]; })]);
}
async function btExcel(){
  const s = S(), z = btGefiltert(btZeilen(s)).filter(btZahlt); if (!z.length) return toast('Niemand auf der Liste');   // alle Zahler, mit Spalte «Wer zahlt»
  try { xlLib ||= gsLadeJs('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', () => window.ExcelJS).catch(e => { xlLib = null; throw e; }); await xlLib; } catch(e){ return toast('Excel konnte nicht geladen werden'); }
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Beiträge', {views: [{state: 'frozen', ySplit: 1}]});
  ws.columns = [['PersonID', 11], ['Name', 22], ['Vorname', 22], ['Geburtsdatum', 14], ['Team', 32], ['Gruppe', 18], ['Trainings', 10], ['Spiele, Turniere', 15], ['Grundbetrag', 12], ['Zuschlag Trainings', 17], ['Zuschlag Spiele', 15], ['Abzug Tenü', 12], ['Jahresbeitrag', 13], ['Eintritt', 12], ['Tage', 8], ['Betrag', 10], ['Wer zahlt', 30], ['Sponsor oder Rechnung an', 28], ['Bitte prüfen', 50]].map(([header, width]) => ({header, width}));
  z.forEach((x, i) => ws.addRow([String(x.m.ccId), x.m.nachname, x.m.vorname, smGeb(x.m.geburtstag), x.b?.t.name || '', BT_GRUPPE[x.x.g], x.x.tr || '', x.x.sp, btWert(x.b?.an || s, 'g', x.x.g), x.x.tr ? btWert(x.b?.an || s, 't', x.x.tr) : 0, x.x.sp ? btWert(x.b?.an || s, 's', x.x.sp) : 0, x.x.eig ? -btWert(s, 'r', 'tenue') : 0, {formula: `MAX(0,SUM(I${i + 2}:L${i + 2}))`, result: x.voll}, x.ein ? btDat(x.ein) : '', x.a.tage, {formula: `ROUND(M${i + 2}*O${i + 2}/${x.a.total},0)`, result: x.betrag}, x.wer === 'selber' && x.patron ? 'selber, Sponsor zahlt nicht' : x.wer === 'selber' ? 'selber' : BT_ZAHLER[x.wer], x.patron || x.per.rechnung?.name || '', [x.art && (x.art === 'eigen' ? 'eigene Einstellung' : 'nur Grundbetrag'), ...x.p].filter(Boolean).join(', ')]));
  ws.getRow(1).font = {bold: true}; ws.getColumn(4).numFmt = 'dd.mm.yyyy'; ws.autoFilter = {from: 'A1', to: 'S1'};
  ws.addRow([]); const n = z.length + 1, t = ws.addRow(['Total', '', '', '', '', '', '', '', '', '', '', '', '', '', '', {formula: `SUM(P2:P${n})`, result: z.reduce((a, x) => a + x.betrag, 0)}]); t.font = {bold: true};
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download = `Mitgliederbeitraege_${s.id}_pruefen.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset || {}; if (ui.view !== 'mitglieder' || ui.mgTab !== 'beitraege' || !mgDarf()) return;
  if (t.id === 'btFilter') { ui.btF = t.value; return render(); }
  if (d.btein) { if (t.value && !btDatOk(t.value)) return; return btPSetzen(S(), d.btein, {eintritt: t.value || null}); }
  if (d.btten) { const z = btZeilen(S()).find(x => String(x.m.ccId) === d.btten); return btPSetzen(S(), d.btten, {tenue: t.checked === !!z?.b?.eig ? null : t.checked}); }
  if (d.btp) return btPSetzen(S(), d.k, {[d.btp]: d.btp === 'trainings' ? +t.value || null : t.value});
  if (d.btweg) return btPSetzen(S(), d.btweg, {weg: !t.checked});
  if (!d.bt && !d.btt) return;
  const s = S(), alle = D.einstellungen.beitraege ||= {}, b = alle[s.id] ||= {};
  if (d.bt) { if (t.value === '' || !(+t.value >= 0)) { toast('Bitte einen Betrag ab 0 eingeben'); return render(); } (b[d.bt] ||= {})[d.k] = +t.value; }
  else { const u = (b.team ||= {})[d.k] ||= {}; u[d.btt] = ['e', 'n'].includes(d.btt) ? t.checked : d.btt === 't' ? +t.value : t.value; }
  persist(); render();
});
