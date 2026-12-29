"use strict";
/* ---------- Teamspesen: laufend erfassen, pro Halbjahr zur Prüfung einreichen, freigeben, auszahlen ---------- */
const SP_ART = [['schiri', 'Schiedsrichter', 'sr'], ['turnier', 'Turniergebühr', 'turnierspesen'], ['teamapp', 'Team-App', 'apps'], ['veo', 'VEO Video-Analyse', 'veo'], ['teamkasse', 'Teamkasse', 'teamkasse'], ['ueberzieher', 'Wäsche Überzieher', ''], ['diverses', 'Diverses (Weiterbildung etc.)', ''], ['waesche', 'Wäsche Spiele', 'tenue']];
/* Ab Saison 2027/28 (tkNeu): Turniere, Teamanlässe und zusätzliche Wäsche gehen zulasten der Teamkasse, die Team-App fällt weg */
const SP_ART_NEU = [['schiri', 'Schiedsrichter', 'sr'], ['turnier', 'Turnier', 'teamkasse'], ['teamkasse', 'Teamanlass', 'teamkasse'], ['waeschetk', 'Zusätzliche Wäsche', 'teamkasse'], ['veo', 'Video-Analyse', 'veo'], ['ueberzieher', 'Wäsche Überzieher', 'ueberzieher'], ['lager', 'Trainingslager', 'trainingslager'], ['ausruestung', 'Ausrüstung neu', 'ausruestung'], ['busse', 'Verbandsbusse', 'bussen'], ['verpflegung', 'Verpflegung', 'verpflegung'], ['diverses', 'Diverses (Weiterbildung etc.)', ''], ['waesche', 'Wäsche Spiele', 'tenue']];
/* Arten mit eigenem Saisonbudget: nur bei Teams wählbar, die dafür ein Budget haben. Ausnahme Verbandsbussen: die bezahlt immer der Verein, darum bei allen Teams */
const SP_EIGEN = ['lager', 'ausruestung', 'busse', 'verpflegung'];
/* «Rechnung geht an den Verein» (zahlweg 'verein'): zählt zum Teambudget, wird aber niemandem ausbezahlt. Bei diesen Arten vorgewählt. Verpflegung bleibt einfach (Betrag und Quittung). */
const SP_RG = ['lager', 'ausruestung', 'busse'], spVerein = x => x.zahlweg === 'verein', spRgArt = (s, k) => k === 'busse' ? buAb(s) : tkNeu(s) && !spWa({art: k}) && k !== 'verpflegung';
const TK_ARTEN = ['turnier', 'teamkasse', 'waeschetk'];
const SP_BUSSE = SP_ART_NEU.find(x => x[0] === 'busse'), SP_ART_26 = [...SP_ART, SP_BUSSE];   // 2026/27: alte Regeln, dazu die Verbandsbussen
const spArten = s => tkNeu(s) ? SP_ART_NEU : buAb(s) ? SP_ART_26 : SP_ART;
const spArtDef = (s, k) => spArten(s).find(x => x[0] === (k || 'diverses')) || SP_ART.find(x => x[0] === k) || SP_ART.find(x => x[0] === 'diverses');
const spWa = x => x.art === 'waesche' || x.art === 'waeschetk';   // Einträge mit Anzahl Spiele statt Quittung
const SP_STATUS = {offen: ['offen', ''], eingereicht: ['eingereicht', 'ein'], geprueft: ['bestätigt', 'vio'], ausbezahlt: ['ausbezahlt', 'pau']};
const SP_PARAMS = [['spAdmin', 'Teamspesen: Administration pro HJ', 50], ['abschluss5', 'Halbjahres-Abschluss Kinderfussball', 75], ['abschluss7', 'Halbjahres-Abschluss 7er', 100], ['abschluss9', 'Halbjahres-Abschluss 9er', 125], ['abschluss11', 'Halbjahres-Abschluss 11er', 150]];
BM_PARAMS.push(...SP_PARAMS);
const spAbr = (s, tid, hj) => (s.spesenAbr ||= []).find(a => a.teamId === tid && a.halbjahr === hj);
const spAbrSet = (s, tid, hj) => spAbr(s, tid, hj) || (s.spesenAbr.push({teamId: tid, halbjahr: hj, status: 'offen'}), spAbr(s, tid, hj));
const spStatus = (s, tid, hj) => spAbr(s, tid, hj)?.status || 'offen';
const spLeitung = () => !(src?.kind === 'sb') || ['admin', 'sportchef', 'vorstand', 'geschaeftsstelle'].includes(rolle());
const spMeineTeams = s => spLeitung() ? bmTeams(s).filter(t => scOk(t.id)) : [trTeam(s)].filter(Boolean);   // Trainer: nur das gewählte Team, alle eigenen liefert trAlle(s)
const spEintraege = (s, tid, hj) => (s.ausgaben || []).filter(a => a.teamId === tid && a.halbjahr === hj).sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
function spCalc(s, tid, hj){
  bmS = s; const e = s.teamEckdaten[tid] || {}, a = spAbr(s, tid, hj) || {}, sf = num(e.spielform), tb = s.teamBudget[tid] || {};
  const ein = spEintraege(s, tid, hj), perArt = Object.fromEntries(spArten(s).map(([k]) => [k, ein.filter(x => (x.art || 'diverses') === k).reduce((t, x) => t + num(x.betrag), 0)]));
  const belege = ein.filter(x => x.art !== 'waesche').reduce((t, x) => t + num(x.betrag), 0);
  const pausch = !!num(e.waeschePauschale), spieleVorschlag = Math.round(bmSpiele(e) / 2), satzW = sf ? bmPar('waesche' + sf) : 0;
  /* Wäsche: Einträge mit Anzahl Spiele und Person. Alte Abrechnungen (nur «Spiele» in der Abrechnung, z. B. Spesenblatt-Import) rechnen weiter wie bisher. */
  const neu = tkNeu(s), wEin = ein.filter(x => x.art === 'waesche'), wAlt = !neu && !pausch && !wEin.length && isSet(a.spiele);
  const spiele = wEin.length ? wEin.reduce((t, x) => t + num(x.anzahl), 0) : wAlt ? num(a.spiele) : 0;
  /* Administration (jetzt Pauschale im Lohn) und Halbjahres-Abschluss (jetzt Teamkasse/Teamevent aus dem Budget) gibt es seit 4.12.2026 nicht mehr in den Teamspesen */
  const waesche = pausch ? 0 : wEin.length ? perArt.waesche : wAlt ? spiele * satzW : 0;
  const total = belege + waesche, vorschuss = num(a.vorschuss);
  /* Budget pro Halbjahr = Saisonbudget der Position / 2. Administration und Abschluss: die Pauschale. */
  const budget = Object.fromEntries(spArten(s).map(([k, , pos]) => [k, pos ? num(tb[pos]) / 2 : null]));
  /* Neue Regeln: Teamkasse und Wäsche gelten für die ganze Saison. Budget = was in diesem Halbjahr noch zur Verfügung steht. */
  const tk = neu ? tkStand(s, tid) : null;
  if (tk) { TK_ARTEN.forEach(k => { budget[k] = null; }); const hier = TK_ARTEN.reduce((t, k) => t + num(perArt[k]), 0); budget.teamkasse = tk.frei + hier; budget.waesche = tk.wFrei + num(perArt.waesche); tk.hier = hier; }
  if (neu) { const st = tk; SP_EIGEN.forEach(k => { const pos = spArtDef(s, k)[2]; budget[k] = Math.round((num(tb[pos]) - (s.ausgaben || []).filter(x => x.teamId === tid && x.halbjahr !== hj && x.art === k).reduce((t, x) => t + num(x.betrag), 0) - (k === 'lager' ? st.lagerBrauch : k === 'verpflegung' ? kgTeamIst(s, tid).reduce((t, x) => t + x.betrag, 0) : 0)) * 100) / 100; }); }
  if (buAb(s) && (!neu || !num(tb.bussen))) budget.busse = null;   // ohne Budget kein Vergleich, der Verein bezahlt
  if (srVerein(s, tid)) budget.schiri = null;
  if (pausch) budget.waesche = null;
  const budgetTotal = Object.values(budget).reduce((t, v) => t + num(v), 0);
  /* Anrecht pro Person: Einträge ohne Person und Pauschalen ohne Person zählen für den Empfänger der Auszahlung */
  const emp = a.empfaengerId || '', pp = new Map(), zu = (pid, l, b) => { if (!b) return; const k = pid || emp; const o = pp.get(k) || {pid: k, betrag: 0, posten: []}; o.betrag += b; o.posten.push(l); pp.set(k, o); };
  const artL = k => spArtDef(s, k)[1];
  const rgVerein = Math.round(ein.filter(spVerein).reduce((t, x) => t + num(x.betrag), 0) * 100) / 100, rgFehlt = ein.filter(x => spVerein(x) && !x.beleg).length;
  ein.filter(x => !spVerein(x)).forEach(x => zu(x.personId, spWa(x) ? `Wäsche ${num(x.anzahl)} ${num(x.anzahl) === 1 ? 'Spiel' : 'Spiele'}` : artL(x.art), x.art === 'waesche' && pausch ? 0 : num(x.betrag)));
  if (wAlt) zu('', `Wäsche ${spiele} Spiele`, waesche);
  const proPerson = [...pp.values()].map(o => ({...o, betrag: Math.round(o.betrag * 100) / 100, posten: [...new Set(o.posten)]})).sort((x, y) => (y.pid === emp) - (x.pid === emp) || pnameRev(idx.p[x.pid] || {}).localeCompare(pnameRev(idx.p[y.pid] || {}), 'de'));
  bmS = null;
  return {ein, perArt, belege, pausch, spiele, spieleVorschlag, satzW, waesche, wAlt, wEin, total, vorschuss, rgVerein, rgFehlt, auszahlung: total - vorschuss - rgVerein, sf, budget, budgetTotal, proPerson, emp, tk};
}
/* Busfahrten, die das Team bezahlt: bus_kosten() liefert Zweck und Kilometer pro Saison. Fehlt die Funktion in der Datenbank, bleibt die Liste leer. */
const bkSaison = d => { const x = new Date(d), y = x.getFullYear() - (x.getMonth() < 6 ? 1 : 0); return `${y}-${String(y + 1).slice(2)}`; };
function bkLaden(s){
  if (!tkNeu(s) || src?.kind !== 'sb') return Promise.resolve(); const y = +String(s.id).slice(0, 4), c = ui.bk ||= {};
  return c[s.id]?.p || (c[s.id] = {l: [], p: sbRpc('bus_kosten', {von: `${y}-07-01`, bis: `${y + 1}-06-30`}).catch(() => []).then(l => { c[s.id].l = Array.isArray(l) ? l : []; c[s.id].ok = true; })}).p;
}
const bkBereit = s => { if (tkNeu(s) && src?.kind === 'sb' && !ui.bk?.[s.id]) setTimeout(() => bkLaden(s).then(render), 0); };
const bkSatz = s => { const alt = bmS; bmS = s; try { return bmPar('busKm'); } finally { bmS = alt; } };
const bkTeam = (s, tid) => !tkNeu(s) ? [] : (ui.bk?.[s.id]?.l || []).filter(x => x.teamId === tid).map(x => ({...x, betrag: r05(num(x.km ?? x.kmPlan) * bkSatz(s))}));
const bkText = x => x.km == null && x.kmPlan == null ? 'km fehlen noch' : `${chf0(x.km ?? x.kmPlan)} km, ${x.km == null ? 'geschätzt' : 'aus dem Logbuch'}`;
/* Stand der Teamkasse und der Wäsche über die ganze Saison. Der Bus wird belastet, aber nicht ausbezahlt (bus_kosten() in der Datenbank). */
function tkStand(s, tid, ohne){
  const tb = s.teamBudget[tid] || {}, alle = (s.ausgaben || []).filter(a => a.teamId === tid && a.id !== ohne).sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
  const sum = l => Math.round(l.reduce((t, x) => t + num(x.betrag), 0) * 100) / 100, ein = alle.filter(x => TK_ARTEN.includes(x.art));
  const fahrten = bkTeam(s, tid), bus = fahrten.filter(x => x.zweck !== 'trainingslager'), lager = fahrten.filter(x => x.zweck === 'trainingslager');
  const max = num(tb.teamkasse) + num(tb.turnierspesen), brauch = Math.round((sum(ein) + sum(bus)) * 100) / 100, wMax = num(tb.tenue), wBrauch = sum(alle.filter(x => x.art === 'waesche'));
  return {max, ein, bus, lager, brauch, frei: Math.round((max - brauch) * 100) / 100, wMax, wBrauch, wFrei: Math.round((wMax - wBrauch) * 100) / 100, wAnz: alle.filter(x => x.art === 'waesche').reduce((t, x) => t + num(x.anzahl), 0), lagerMax: num(tb.trainingslager), lagerBrauch: sum(lager)};
}
/* Schiedsrichter: Unter den Junioren C (kleineres Feld, ohne Senioren) regelt der Verein die Spielleitung direkt. Diese Teams rechnen dafür nichts ab, das Budget bleibt beim Verein. Ab 2027/28. */
const srVerein = (s, tid) => { const sf = num((s.teamEckdaten[tid] || {}).spielform); return tkNeu(s) && sf > 0 && sf < 11 && idx.t[tid]?.kategorie !== 'Senioren'; };
/* Reglemente als PDF, verlinkt in Vereinbarung, Teamspesen, Busanfrage und Dokumente. «ab» = erste Saison der Fassung. Eine Fassung erscheint nur mit frei: true. entwurf: true zeigt «Entwurf» dazu, bis der Vorstand sie genehmigt hat. */
const REGLEMENTE = [
  {id: 'trainer', ab: '2027-28', name: 'Entschädigungs- und Spesenreglement', info: 'für Trainerinnen und Trainer, gültig ab 1.7.2027', datei: 'reglement-trainer-2027.pdf', frei: true, entwurf: true},
  {id: 'bus', ab: '', name: 'Busreglement', info: 'gültig seit 1.8.2021', datei: 'busreglement.pdf', frei: true},
  {id: 'bus', ab: '2027-28', name: 'Busreglement', info: 'gültig ab 1.7.2027', datei: 'busreglement-2027.pdf', frei: true, entwurf: true}];
const regl = (id, sid) => REGLEMENTE.filter(x => x.id === id && x.frei && x.ab <= String(sid || '')).sort((a, b) => b.ab.localeCompare(a.ab))[0] || null;
const reglLink = (r, text, stil = '') => r ? `<a href="${r.datei}" target="_blank" rel="noopener"${stil}>${text}</a>` : '';
function reglKarte(s){
  const l = ['trainer', 'bus'].map(k => regl(k, s.id)).filter(Boolean); if (!l.length) return '';
  return `<div class="card"><h2>Reglemente <small>${esc(s.name)}</small></h2>${l.map(r => `<div class="mein-zeile" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><b>${esc(r.name)}</b><div class="hint">${r.entwurf ? 'Entwurf, ' : ''}${esc(r.info)}</div></div>${reglLink(r, '📄 PDF', ' class="btn" style="flex:none;width:auto;text-decoration:none;color:var(--text)"')}</div>`).join('')}</div>`;
}
/* Obergrenze beim Erfassen: höchstens der Rest wird gebucht. Liefert den gekürzten Eintrag, null = nichts mehr frei. */
function tkKuerzen(s, tid, x, satz, ohne){
  if (!tkNeu(s) || !(x.art === 'waesche' || TK_ARTEN.includes(x.art))) return {x};
  const st = tkStand(s, tid, ohne), rest = Math.max(0, x.art === 'waesche' ? st.wFrei : st.frei);
  if (num(x.betrag) <= rest + 0.001) return {x, rest};
  if (!spWa(x)) return rest > 0 ? {x: {...x, betrag: rest, text: `${x.text ? x.text + ' ' : ''}(Quittung CHF ${chf(x.betrag)})`}, rest, gekuerzt: 1} : {x: null, rest};
  const n = satz ? Math.floor((rest + 0.001) / satz) : 0;
  return n > 0 ? {x: {...x, anzahl: n, betrag: Math.round(n * satz * 100) / 100, text: /^Wäsche \d/.test(x.text || '') ? `Wäsche ${n} ${n === 1 ? 'Spiel' : 'Spiele'}` : x.text}, rest, gekuerzt: 1} : {x: null, rest};
}
/* Vor dem Einreichen und Bestätigen: Hat das Team in diesem Halbjahr mehr erfasst, als noch frei ist? */
function tkZuviel(s, tid, hj){
  if (!tkNeu(s)) return ''; const st = tkStand(s, tid), ein = spEintraege(s, tid, hj);
  if (st.frei < -0.04 && ein.some(x => TK_ARTEN.includes(x.art))) return `${tname(tid)}: Die Teamkasse ist um CHF ${chf(-st.frei)} überzogen. Bitte einen Eintrag kürzen.`;
  if (st.wFrei < -0.04 && ein.some(x => x.art === 'waesche')) return `${tname(tid)}: Die Wäsche ist um CHF ${chf(-st.wFrei)} über dem Maximum. Bitte einen Eintrag kürzen.`;
  return '';
}
/* Karte Teamkasse: was ist noch frei, wofür wurde das Geld gebraucht */
function tkKarte(s, tid){
  if (!tkNeu(s)) return ''; bkBereit(s);
  const st = tkStand(s, tid), pr = (a, b) => b > 0 ? Math.min(100, Math.max(0, a / b * 100)) : a > 0 ? 100 : 0; if (!st.max && !st.wMax) return '';
  const balken = (a, b) => `<div class="tkbar"><i style="width:${pr(a, b).toFixed(1)}%"></i></div>`, dat = d => d ? new Date(d).toLocaleDateString('de-CH', {day: 'numeric', month: 'numeric'}) : '';
  const zl = st.ein.map(x => [String(x.datum || ''), x.text || spArtDef(s, x.art)[1], `${dat(x.datum)} ${spArtDef(s, x.art)[1]}${spWa(x) ? `, ${num(x.anzahl)} ${num(x.anzahl) === 1 ? 'Wäsche' : 'Wäschen'}` : x.beleg ? ', Quittung vorhanden' : ''}`, x.betrag])
    .concat(st.bus.map(x => [String(x.von).slice(0, 10), `Bus, ${x.gegner || x.ort || ''}`, `${dat(x.von)} ${bkText(x)}`, x.betrag])).sort((a, b) => a[0].localeCompare(b[0]));
  return `<div class="card tkk"><h2>Teamkasse <small>${esc(tname(tid))}, ganze Saison</small></h2><div class="tkfrei${st.frei < 0 ? ' neg' : ''}">CHF ${chf0(Math.abs(st.frei))} ${st.frei < 0 ? 'überzogen' : 'frei'}</div>${balken(st.brauch, st.max)}
    <p class="hint" style="margin:0 0 8px">CHF ${chf0(st.brauch)} von CHF ${chf0(st.max)} gebraucht. Das Team entscheidet: Turniere, Teamanlässe, Bus für Testspiele und Anlässe, zusätzliche Wäsche.</p>
    ${zl.length ? `<details class="tkliste"${zl.length <= 6 ? ' open' : ''}><summary>${zl.length} ${zl.length === 1 ? 'Eintrag' : 'Einträge'}</summary>${zl.map(([, a, b, c]) => `<div class="mein-zeile"><div><b>${esc(a)}</b><div class="hint">${esc(b)}</div></div><b>${chf(c)}</b></div>`).join('')}</details>` : ''}
    <div class="tkw"><b>Wäsche Spiele</b><span>CHF ${chf0(st.wBrauch)} von höchstens CHF ${chf0(st.wMax)}</span></div>${balken(st.wBrauch, st.wMax)}
    ${st.lagerMax || st.lager.length ? `<div class="tkw"><b>Trainingslager</b><span>eigenes Budget CHF ${chf0(st.lagerMax)}${st.lagerBrauch ? `, Bus CHF ${chf(st.lagerBrauch)}` : ''}</span></div>` : ''}</div>`;
}
/* Aufteilung nach Anrecht: wer hat Anspruch auf welchen Betrag, und was gibt der Empfänger weiter */
function spAufteilungHTML(c, pdf){
  const nm = pid => pid && idx.p[pid] ? pname(idx.p[pid]) : 'Empfänger noch offen';
  const weiter = c.proPerson.filter(o => o.pid && o.pid !== c.emp && o.betrag);
  const st = pdf ? ' style="text-align:right"' : ' class="n"';
  return `<table${pdf ? '' : ' class="spauf"'}><thead><tr><th${pdf ? '' : ' class="ns"'}>Anrecht</th><th${pdf ? '' : ' class="ns"'}>Posten</th><th${pdf ? ' style="text-align:right"' : ' class="ns n"'}>CHF</th></tr></thead><tbody>
    ${c.proPerson.map(o => `<tr><td>${esc(nm(o.pid))}${o.pid && o.pid === c.emp ? ' <span class="' + (pdf ? '' : 'tag') + '">(Empfänger)</span>' : ''}</td><td>${esc(o.posten.join(', '))}</td><td${st}>${chf(o.betrag)}</td></tr>`).join('') || '<tr><td colspan="3">nichts erfasst</td></tr>'}
    ${c.vorschuss ? `<tr><td colspan="2">abzüglich Vorschuss (Empfänger)</td><td${st}>${chf(-c.vorschuss)}</td></tr>` : ''}
    </tbody></table>${c.emp && weiter.length ? `<p${pdf ? '' : ' class="hint"'}>Die Auszahlung geht an <b>${esc(nm(c.emp))}</b>. ${esc(nm(c.emp))} gibt weiter: ${weiter.map(o => `<b>${esc(nm(o.pid))} ${chf(o.betrag)}</b>`).join(', ')}.</p>` : ''}`;
}
async function sbStorage(method, path, body, headers = {}){
  const c = sbCfg(), t = await sbToken();
  const r = await fetch(`${c.url}/storage/v1/${path}`, {method, headers: {apikey: c.key, Authorization: `Bearer ${t}`, ...headers}, body});
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.message || j.error || r.statusText); }
  return r.json().catch(() => ({}));
}
const spUpload = (path, file) => sbStorage('POST', `object/belege/${path}`, file, {'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'true'});
async function spBelegOeffnen(path, bucket = 'belege'){
  try { const j = await sbStorage('POST', `object/sign/${bucket}/${path}`, JSON.stringify({expiresIn: 600}), {'Content-Type': 'application/json'}); window.open(sbCfg().url + '/storage/v1' + j.signedURL, '_blank', 'noopener'); }
  catch(e){ toast('Quittung konnte nicht geöffnet werden: ' + e.message); }
}
const spPers = (pid, a) => pid && idx.p[pid] ? pname(idx.p[pid]) : a?.empfaengerId && idx.p[a.empfaengerId] ? pname(idx.p[a.empfaengerId]) + ' (Empfänger)' : '–';
const spTeamPers = (s, tid) => [...new Set(s.zuordnungen.filter(z => z.teamId === tid && z.personId).map(z => z.personId))].map(id => idx.p[id]).filter(Boolean).sort((x, y) => pnameRev(x).localeCompare(pnameRev(y), 'de'));
function spArtWechsel(sel){ const f = sel.closest('.spform'), w = spWa({art: sel.value}); f.querySelector('[name=betrag]').hidden = w; f.querySelector('[name=anzahl]').hidden = !w;
  const z = f.querySelector('[name=zahlweg][value=verein]'); if (z) { (SP_RG.includes(sel.value) ? z : f.querySelector('[name=zahlweg][value=""]')).checked = true; spWegWechsel(f); } }
/* Form an die Bezahlung anpassen: Anrecht oder Absprache, Quittung oder Rechnung */
function spWegWechsel(f){
  const da = spRgArt(S(), f.querySelector('[name=art]').value), v = da && f.querySelector('[name=zahlweg][value=verein]').checked, foto = f.querySelector('.spfoto');
  const bu = f.querySelector('[name=art]').value === 'busse';
  f.querySelector('.spweg').hidden = !da || bu; f.querySelector('[name=personId]').hidden = v; f.querySelector('.spabs').hidden = !v || bu; f.querySelector('.sprg:not(.spbu)').hidden = !v || bu; f.querySelector('.spbu').hidden = !bu;
  if (foto && !foto.querySelector('input').files.length && !f.dataset.edit) foto.firstChild.textContent = v ? '📷 Rechnung' : '📷 Quittung fotografieren';
}
/* Wer für das Team zuständig ist, als Vorschlag bei «Abgesprochen mit» */
const spAbsprachen = tid => { const p = idx.p[zustaendig()[tid]], k = (src?.scKontakt || []).find(x => x.teamId === tid), alle = [p ? pname(p) : k ? `${k.vorname || ''} ${k.nachname || ''}`.trim() : '', ...Object.values(zustaendig()).map(id => idx.p[id] ? pname(idx.p[id]) : '')]; return [...new Set(alle.filter(Boolean))]; };
/* Alle Rechnungen an den Verein in einem Halbjahr, für die Leitung und die Geschäftsstelle */
function spRechnungen(s, hj, teams){
  if (!tkNeu(s)) return ''; const ids = new Set(teams.map(t => t.id)), l = (s.ausgaben || []).filter(x => spVerein(x) && x.art !== 'busse' && x.halbjahr === hj && ids.has(x.teamId)).sort((a, b) => String(a.datum).localeCompare(String(b.datum))); if (!l.length) return '';
  return `<div class="card"><h2>Rechnungen an den Verein <small>${esc(HJ[hj] || hj)}, total CHF ${chf(l.reduce((a, x) => a + num(x.betrag), 0))}</small></h2><div class="tw" style="max-height:none"><table><thead><tr><th class="ns">Datum</th><th class="ns">Team</th><th class="ns">Wofür</th><th class="ns">Abgesprochen mit</th><th class="ns">Rechnung</th><th class="ns n">CHF</th></tr></thead><tbody>${l.map(x => `<tr><td class="muted">${esc(x.datum ? new Date(x.datum).toLocaleDateString('de-CH') : '')}</td><td><a data-act="spOpen" data-id="${esc(x.teamId)}" style="cursor:pointer">${esc(tname(x.teamId))}</a></td><td>${esc(spArtDef(s, x.art)[1])}${x.text ? `, ${esc(x.text)}` : ''}</td><td>${esc(x.absprache || '–')}</td><td>${x.beleg ? `<a data-act="spBeleg" data-id="${esc(x.beleg)}" style="cursor:pointer">📎 öffnen</a>` : '<span class="neg">fehlt noch</span>'}${x.pruefung === 'ok' ? ' <span class="tag pau">✓ geprüft</span>' : x.pruefung === 'frage' ? ' <span class="tag eins">? Rückfrage</span>' : ''}</td><td class="n">${chf(x.betrag)}</td></tr>`).join('')}</tbody></table></div><p class="hint">Der Verein bezahlt diese Rechnungen direkt. Sie zählen zum Budget des Teams und sind in keiner Auszahlung enthalten.</p></div>`;
}
/* Protokoll der Verbandsbussen über die ganze Saison: Der Verein bezahlt immer, die Leitung hält fest, was weiterverrechnet wird. Jede Änderung steht im Protokoll der Datenbank. */
const buRest = x => Math.round((num(x.betrag) - num(x.weiter)) * 100) / 100;
function spBussen(s, teams, eins){
  if (!buAb(s)) return ''; const ids = new Set(teams.map(t => t.id)), l = (s.ausgaben || []).filter(x => x.art === 'busse' && ids.has(x.teamId)).sort((a, b) => String(a.datum).localeCompare(String(b.datum))); if (!l.length) return '';
  const darf = spLeitung() && !readOnly(), sum = (a, f) => a.reduce((t, x) => t + f(x), 0), gr = teams.map(t => ({t, l: l.filter(x => x.teamId === t.id)})).filter(g => g.l.length).sort((a, b) => sum(b.l, buRest) - sum(a.l, buRest));
  const zahl = a => `<td class="n">${chf(sum(a, x => num(x.betrag)))}</td><td class="n">${chf(sum(a, x => num(x.weiter)))}</td><td class="n"><b>${chf(sum(a, buRest))}</b></td>`;
  const zeile = x => `<tr><td class="muted" style="padding-left:26px">${esc(x.datum ? new Date(x.datum).toLocaleDateString('de-CH') : '')}</td><td>${esc(x.text || 'Busse')}${x.weiterAn ? `<br><span class="hint">weiterverrechnet an ${esc(x.weiterAn)}</span>` : ''}</td><td class="n">${chf(x.betrag)}</td><td class="n">${num(x.weiter) ? chf(x.weiter) : '–'}</td><td class="n">${chf(buRest(x))}</td><td style="white-space:nowrap;text-align:right">${x.beleg ? `<a data-act="spBeleg" data-id="${esc(x.beleg)}" style="cursor:pointer;margin-right:8px">📎 öffnen</a>` : ''}${darf ? `<button class="btn sm" data-act="spWeiter" data-id="${esc(x.id)}">${num(x.weiter) ? 'ändern' : 'Weiterverrechnen'}</button>` : ''}</td></tr>`;
  const kopf = g => { const b = num((s.teamBudget[g.t.id] || {}).bussen), rest = sum(g.l, buRest); return `<tr class="grp"><td colspan="2"><b>${esc(g.t.name)}</b> <span class="muted">${g.l.length} ${g.l.length === 1 ? 'Busse' : 'Bussen'}</span></td>${zahl(g.l)}<td class="hint" style="text-align:right">${b ? `<span class="${rest > b ? 'neg' : ''}">Budget ${chf0(b)}</span>` : 'kein Budget'}</td></tr>`; };
  const fuss = `<p class="hint">Der Verein bezahlt alle Verbandsbussen. ${darf ? 'Mit «Weiterverrechnen» hältst du fest, wie viel jemand anderes übernimmt.' : 'Die Leitung hält fest, was weiterverrechnet wird.'}</p></div>`;
  if (eins) return `<div class="card"><h2>Verbandsbussen <small>ganze Saison</small></h2><p style="margin:0 0 8px"><b>CHF ${chf(sum(l, x => num(x.betrag)))}</b> aufgelaufen, CHF ${chf(sum(l, x => num(x.weiter)))} weiterverrechnet, <b>CHF ${chf(sum(l, buRest))}</b> bleiben beim Verein.</p>${l.map(x => `<div class="mein-zeile" style="flex-wrap:nowrap"><div style="flex:1;min-width:0"><b>${esc(x.text || 'Busse')}</b><div class="hint">${esc(x.datum ? new Date(x.datum).toLocaleDateString('de-CH') : '')}${num(x.weiter) ? `, CHF ${chf(x.weiter)} weiterverrechnet an ${esc(x.weiterAn)}` : ''}</div></div><div style="text-align:right;white-space:nowrap"><b>${chf(x.betrag)}</b>${darf ? ` <button class="btn sm" data-act="spWeiter" data-id="${esc(x.id)}" style="margin-left:8px">${num(x.weiter) ? 'ändern' : 'Weiterverrechnen'}</button>` : ''}</div></div>`).join('')}${fuss}`;
  return `<div class="card"><h2>Verbandsbussen <small>pro Team, ${esc(s.name || s.id)}</small></h2><div class="tw" style="max-height:none"><table class="nort"><thead><tr><th class="ns">Datum</th><th class="ns">Wofür</th><th class="ns n">Kosten</th><th class="ns n">Weiterverrechnet</th><th class="ns n">Bleibt beim Verein</th><th class="ns"></th></tr></thead><tbody>${gr.map(g => kopf(g) + g.l.map(zeile).join('')).join('')}</tbody><tfoot><tr><td>Total</td><td>${l.length} ${l.length === 1 ? 'Busse' : 'Bussen'}</td>${zahl(l)}<td></td></tr></tfoot></table></div>${fuss}`;
}
function spWeiter(id){
  const s = S(), x = (s.ausgaben || []).find(a => a.id === id); if (!x) return;
  dialog('Busse weiterverrechnen', `<p>${esc(tname(x.teamId))}: ${esc(x.text || 'Busse')}, CHF ${chf(x.betrag)}</p><div class="form">${ff('weiter', 'Betrag CHF, leer = nichts', num(x.weiter) || x.betrag, 'number')}${ff('weiterAn', 'An wen? Zum Beispiel Mannschaftskasse oder Name', x.weiterAn || '')}</div>`,
    '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Speichern</button>', (rv, f) => {
      if (rv !== 'ok') return; const b = Math.round(num(f.weiter) * 100) / 100, an = String(f.weiterAn || '').trim(); if (b < 0 || b > num(x.betrag)) return toast(`Betrag zwischen 0 und ${chf(x.betrag)} eintragen`); if (b && !an) return toast('Bitte eintragen, an wen die Busse geht');
      x.weiter = b || ''; x.weiterAn = b ? an : ''; persist(); render(); toast(b ? 'Weiterverrechnung gespeichert' : 'Weiterverrechnung entfernt'); });
}
function spesenHTML(s, tid, hj){
  const t = idx.t[tid], c = spCalc(s, tid, hj), a = spAbr(s, tid, hj) || {}, v = D.verein, emp = idx.p[a.empfaengerId];
  return `<div class="beleg fcfdoc">
    ${docKopf('Abrechnung', 'Teamspesen', `<span class="dlab">${esc(t.name)}</span> · ${esc(hjKurz(s, hj))}${bmSpielform(s.teamEckdaten[tid] || {}) ? ' · ' + esc(bmSpielform(s.teamEckdaten[tid] || {})) : ''}`, `Abrechnung <b>${esc(`${s.id}-${hj}-${tid}`)}</b><br>Status: ${esc(SP_STATUS[a.status || 'offen'][0])}${a.eingereichtAm ? `<br>eingereicht ${esc(new Date(a.eingereichtAm).toLocaleDateString('de-CH'))}` : ''}`)}
    <p>Auszahlung an: <b>${esc(emp ? pname(emp) : '–')}</b>${emp?.iban ? ` · IBAN ${esc(ibanMaske(emp.iban))}` : ''}</p>
    ${spBelegTabelle(c, s)}</div>`;
}
/* Tabellen für die Spesen-Abrechnung (PDF). Anrecht-Spalte und Aufteilung nur, wenn Geld an andere als den Empfänger geht. */
function spBelegTabelle(c, s = S()){
  const r = ' style="text-align:right;white-space:nowrap"', nw = ' style="white-space:nowrap"';
  const andere = c.proPerson.some(o => o.pid && o.pid !== c.emp && o.betrag);
  const wer = x => spVerein(x) ? 'Verein' : !x.personId || x.personId === c.emp ? 'Empfänger' : idx.p[x.personId] ? pname(idx.p[x.personId]) : '–';
  const text = x => spWa(x) ? [`${num(x.anzahl)} ${num(x.anzahl) === 1 ? 'Spiel' : 'Spiele'}${c.pausch ? '' : ` × ${chf(c.satzW)}`}`, /^Wäsche \d/.test(x.text || '') ? '' : x.text].filter(Boolean).join(' · ') : x.text || '';
  const betrag = x => x.art === 'waesche' && c.pausch ? '<span style="color:#777">Pauschale</span>' : chf(x.betrag);
  const zeilen = [];
  if (c.waesche) zeilen.push(['Spesen mit Quittungen', c.belege], [c.wAlt ? `Wäsche (${c.spiele} Spiele × ${chf(c.satzW)})` : 'Wäsche', c.waesche]);
  if (c.vorschuss || c.rgVerein) zeilen.push(['<b>Total Teamspesen</b>', c.total, 1]);
  if (c.rgVerein) zeilen.push(['Rechnungen an den Verein', -c.rgVerein]);
  if (c.vorschuss) zeilen.push(['Vorschuss', -c.vorschuss]);
  return `<table><thead><tr><th>Datum</th><th>Art</th><th>Text</th>${andere ? '<th>Anrecht</th>' : ''}<th style="text-align:center">Quittung</th><th style="text-align:right">CHF</th></tr></thead><tbody>
      ${c.ein.map(x => `<tr><td${nw}>${esc(x.datum ? new Date(x.datum).toLocaleDateString('de-CH') : '')}</td><td${nw}>${esc(spArtDef(s, x.art)[1])}</td><td>${esc(text(x))}${spVerein(x) ? `<br><span style="color:#555">Rechnung an den Verein${x.absprache ? `, abgesprochen mit ${esc(x.absprache)}` : ''}</span>` : ''}</td>${andere ? `<td${nw}>${esc(wer(x))}</td>` : ''}<td style="text-align:center">${x.beleg ? 'ja' : '–'}</td><td${r}>${betrag(x)}</td></tr>`).join('') || `<tr><td colspan="${andere ? 6 : 5}">keine Einträge</td></tr>`}
    </tbody></table>
    <table class="tot" style="width:60%;margin-left:auto"><tbody>
      ${zeilen.map(([l, v, b]) => `<tr><td>${l}</td><td${r}>${b ? `<b>${chf(v)}</b>` : chf(v)}</td></tr>`).join('')}
      <tr class="net"><td>Total Auszahlung</td><td${r}>${chf(c.auszahlung)}</td></tr></tbody></table>
    ${c.pausch && c.wEin.length ? '<p style="font-size:9pt;color:#555">Wäsche: das Team hat eine Pauschale, sie wird separat ausbezahlt und ist hier nicht enthalten.</p>' : ''}
    ${andere ? `<h3 style="margin-top:14px">Aufteilung nach Anrecht</h3>${spAufteilungHTML(c, true)}` : ''}`;
}
/* ---------- Status pro Einsatz und pro Spese: gleiche Wörter, Farben und Knöpfe in Entschädigung und Teamspesen ---------- */
const ST_FARBE = {alle: 'var(--text)', fehlt: 'var(--accent)', offen: '#8a93a3', erfasst: '#8a93a3', eingereicht: '#5b8def', bestaetigt: '#5b8def', geprueft: '#9b7bf0', freigegeben: '#9b7bf0', ausbezahlt: '#2f9e6e'};
const ST_WER = {fehlt: 'beim Trainer', erfasst: 'beim Bereich', offen: 'beim Trainer', bestaetigt: 'beim Vorstand', eingereicht: 'beim Bereich', freigegeben: 'bei der Geschäftsstelle', geprueft: 'bei der Geschäftsstelle', ausbezahlt: 'erledigt'};
const SP_STUFEN = ['offen', 'eingereicht', 'geprueft', 'ausbezahlt'];
const selSet = k => (ui.sel ||= {})[k] ||= new Set();
const stPunkte = (stufen, st) => { const i = stufen.indexOf(st); return `<span class="stp" aria-hidden="true">${stufen.map((k, j) => `<i style="background:${i >= 0 && j <= i ? ST_FARBE[st] : 'var(--line)'}"></i>`).join('')}</span>`; };
const stZelle = (stufen, st, l, cls) => `<span class="stz">${stPunkte(stufen, st)}<span class="tag ${cls}">${esc(l)}</span></span>`;
const stTabs = (key, tabs) => `<div class="sttabs">${tabs.map(([k, l, n, sub]) => `<button type="button" class="sttab${(ui[key] || '') === k ? ' on' : ''}" data-act="stTab" data-k="${key}" data-id="${k}"><span class="stl"><span class="stdot" style="background:${ST_FARBE[k || 'alle']}"></span>${esc(l)}</span><b>${n}</b><small>${esc(sub)}</small></button>`).join('')}</div>`;
const stBar = (text, knoepfe, an) => `<div class="bulkbar${an ? ' on' : ''}"><span>${text}</span>${knoepfe.filter(Boolean).join('')}</div>`;
const stCb = (key, id, on, l) => `<input type="checkbox" class="azcb" data-act="azSelCb" data-stsel="${key}" data-id="${esc(id)}" aria-label="${esc(l)} auswählen" ${on ? 'checked' : ''}>`;
const stCbAlle = (key, ids, on) => `<input type="checkbox" class="azcb" data-act="azSelCb" data-stsel="${key}" data-ids="${esc(ids.join(','))}" aria-label="Alle auswählen" title="Alle angezeigten auswählen" ${on ? 'checked' : ''}>`;
const stKnopf = (act, l, pri, extra = '', sm) => `<button class="btn${sm ? ' sm' : ''}${pri ? ' pri' : ''}" data-act="${act}" ${extra}>${l}</button>`;

/* Nur Rechnungen an den Verein: Die Abrechnung braucht keinen Empfänger und keinen Zahlungslauf */
const spNurVerein = (s, tid, hj) => { const c = spCalc(s, tid, hj); return c.rgVerein > 0 && Math.abs(c.auszahlung) < 0.005; };
/* Teamspesen freigeben, eines oder mehrere Teams. Offene Rückfrage zu einer Quittung blockiert. Nicht einzeln geprüfte Quittungen gelten danach als geprüft. */
async function spFreigeben(tids){
  const s = S(), hj = ui.hj || 'H1'; tids = tids.filter(t => t && spStatus(s, t, hj) === 'eingereicht');
  if (!tids.length) return toast('Nichts zu bestätigen');
  const rf = tids.filter(t => spEintraege(s, t, hj).some(x => x.pruefung === 'frage'));
  if (rf.length) return toast(`Offene Rückfrage zu einer Quittung: ${rf.map(tname).join(', ')}. Erst klären (✓ setzen), dann bestätigen.`);
  const zuviel = tids.map(t => tkZuviel(s, t, hj)).filter(Boolean); if (zuviel.length) return toast(zuviel.join(' '));
  const off = tids.flatMap(t => spEintraege(s, t, hj).filter(x => !spWa(x) && !x.pruefung));
  if (off.length && !await frage(`${off.length} ${off.length === 1 ? 'Quittung ist' : 'Quittungen sind'} noch nicht einzeln geprüft. Mit «Bestätigen» ${off.length === 1 ? 'gilt sie' : 'gelten sie'} als geprüft.`, tids.length > 1 ? `${tids.length} Teams bestätigen` : 'Bestätigen')) return;
  const jetzt = new Date().toISOString();
  off.forEach(x => { x.pruefung = 'ok'; });
  tids.forEach(t => { const a = spAbrSet(s, t, hj); a.status = 'geprueft'; a.geprueftAm = jetzt; a.geprueftVon = src?.user || ''; if (spNurVerein(s, t, hj)) { a.status = 'ausbezahlt'; a.ausbezahltAm = jetzt; } });   // nur Rechnungen an den Verein: nichts auszuzahlen
  selSet('spTab').clear(); persist(); render(); toast(tids.length > 1 ? `${tids.length} Teams bestätigt` : 'Bestätigt');
  if (D.einstellungen.mailSpesen !== false) for (const t of tids) await mailNachher('spesen_status', {saisonId: s.id, teamId: t, halbjahr: hj, betrag: spCalc(s, t, hj).auszahlung}, tids.length > 1 ? `Mail an ${tname(t)} gesendet` : 'Bestätigt, Trainer per Mail informiert');
}
/* Quittung prüfen: ✓ geprüft oder ? Rückfrage mit Notiz (sieht der Trainer) */
function spPruefen(xid, v){
  const s = S(), x = (s.ausgaben || []).find(a => a.id === xid); if (!x) return;
  if (v !== 'frage') { x.pruefung = x.pruefung === 'ok' ? '' : 'ok'; x.pruefNotiz = ''; persist(); render(); return; }
  dialog('Rückfrage zur Quittung', `<p>${esc(x.text || spArtDef(s, x.art)[1])} · CHF ${chf(x.betrag)}</p><div class="form">${ff('notiz', 'Was ist unklar? Das sieht der Trainer.', x.pruefNotiz || '')}</div>`,
    '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Rückfrage setzen</button>', (rv, f) => {
      if (rv !== 'ok') return; x.pruefung = 'frage'; x.pruefNotiz = String(f.notiz || '').trim(); persist(); render(); toast('Rückfrage gesetzt. Bestätigen geht erst, wenn sie geklärt ist.'); });
}
const spPruefHTML = (x, darf) => spWa(x) ? '' : darf
  ? `<span class="pruef"><button class="btn sm${x.pruefung === 'ok' ? ' ok' : ''}" data-act="spPruef" data-id="${x.id}" data-v="ok" title="Quittung geprüft">✓</button><button class="btn sm${x.pruefung === 'frage' ? ' warn' : ''}" data-act="spPruef" data-id="${x.id}" data-v="frage" title="Rückfrage an den Trainer">?</button></span>`
  : x.pruefung === 'ok' ? '<span class="tag pau">✓ geprüft</span>' : x.pruefung === 'frage' ? `<span class="tag eins" title="${esc(x.pruefNotiz || '')}">? Rückfrage</span>` : '';

/* Teamspesen-Übersicht: Status-Reiter mit Anzahl und CHF, nächster Schritt direkt in der Zeile (bewusst keine Mehrfachauswahl) */
function spListe(s, hj, teams){
  const lt = spLeitung(), ro = readOnly(), zl = zlDarf(), tab = ui.spTab || '', mail = src?.kind === 'sb' && !src.vorschau;
  const rows = teams.map(t => { const a = spAbr(s, t.id, hj) || {}, c = spCalc(s, t.id, hj), bel = c.ein.filter(x => !spWa(x));
    return {t, a, c, st: a.status || 'offen', bel, ok: bel.filter(x => x.pruefung === 'ok').length, rf: bel.filter(x => x.pruefung === 'frage').length}; });
  const sum = l => l.reduce((x, r) => x + r.c.auszahlung, 0);
  const tabs = [['', 'Alle', rows.length, chf0(sum(rows))]].concat(SP_STUFEN.map(k => { const l = rows.filter(r => r.st === k); return [k, SP_STATUS[k][0], l.length, `${chf0(sum(l))} · ${ST_WER[k]}`]; }));
  const sicht = rows.filter(r => !tab || r.st === tab);
  const ne = rows.filter(r => r.st === 'eingereicht').length;   // keine Mehrfachauswahl: jedes Team wird einzeln entschieden
  const bar = stBar(lt && ne ? `<b>${ne} ${ne === 1 ? 'Team wartet' : 'Teams warten'} auf deine Freigabe.</b> «Prüfen ›» öffnet das Team, bestätigt wird dort.` : 'Den nächsten Schritt machst du pro Team mit dem Knopf in der Zeile.',
    [mail ? stKnopf('spesenErinnerung', '✉ Erinnerung an alle offenen') : '', ro ? '' : stKnopf('spImport', '📥 Spesenblätter importieren', 0, 'title="Excel-Spesenblätter «Abrechnung Teamspesen» einlesen und mit den Stammdaten abgleichen"')]);
  const naechst = r => {   // Übersicht: keine Freigabe, dafür «Prüfen ›» ins Team
    if (ro || !lt) return '';
    const k = r.st === 'eingereicht' ? stKnopf('spOpen', 'Prüfen ›', 1, `data-id="${r.t.id}"`, 1)
      : r.st === 'geprueft' && zl ? stKnopf('go', 'Zahlungslauf ›', 0, 'data-v="zahlungslauf"', 1)
      : r.st === 'offen' && mail ? stKnopf('spErinnern', 'Erinnern', 0, `data-id="${r.t.id}" title="Erinnerung «Spesen einreichen» an die Trainer dieses Teams"`, 1) : '';
    return `<span class="stakt">${k}</span>`; };
  return stTabs('spTab', tabs) + bar + `<div class="card">${table('sp', [
    {key: 't', label: 'Team', v: r => r.t.name, h: r => `<a data-act="spOpen" data-id="${r.t.id}" style="cursor:pointer"><b>${esc(r.t.name)}</b></a>`},
    {key: 'n', label: 'Quittungen', n: 1, v: r => r.bel.length, h: r => `${r.bel.length}${r.rf ? ` <span class="tag eins" title="Rückfrage offen">? ${r.rf}</span>` : r.st === 'eingereicht' && r.bel.length ? ` <span class="muted" title="einzeln geprüft">${r.ok} ✓</span>` : ''}`},
    {key: 'tot', label: 'Total', n: 1, v: r => r.c.total, h: r => chf0(r.c.total)},
    {key: 'ab', label: 'Abw. Budget', n: 1, v: r => r.c.total - r.c.budgetTotal, h: r => { const d = r.c.total - r.c.budgetTotal; return `<span class="${d > 0.5 ? 'neg' : d < -0.5 ? 'pos' : 'muted'}" title="Budget HJ ${chf0(r.c.budgetTotal)}">${d > 0 ? '+' : ''}${chf0(d)}</span>`; }},
    {key: 'a', label: 'Auszahlung', n: 1, v: r => r.c.auszahlung, h: r => `<b>${chf0(r.c.auszahlung)}</b>`},
    {key: 'e', label: 'Empfänger', v: r => r.a.empfaengerId ? pname(idx.p[r.a.empfaengerId]) : '', h: r => r.a.empfaengerId && idx.p[r.a.empfaengerId] ? esc(pname(idx.p[r.a.empfaengerId])) : '<span class="muted">–</span>'},
    {key: 's', label: 'Fortschritt', v: r => SP_STUFEN.indexOf(r.st), h: r => `<span class="rndz">${stRunden(SP_STUFEN, r.st, SP_STATUS[r.st][0])}<span><span style="color:${ST_FARBE[r.st]};font-weight:600">${esc(SP_STATUS[r.st][0])}</span><span class="entpsub">${esc(ST_WER[r.st])}</span></span></span>`},
    {key: 'x', label: '', ns: 1, h: naechst}
  ], sicht, {foot: {t: `${sicht.length} Teams`, tot: chf0(sicht.reduce((x, r) => x + r.c.total, 0)), a: chf0(sum(sicht))}})}
  <p class="hint">Ablauf: Trainer erfasst Quittungen und reicht ein → Bereich prüft jede Quittung (✓ oder ? Rückfrage) und bestätigt → Geschäftsstelle zahlt im Zahlungslauf. Zeile antippen öffnet das Team.</p></div>${spRechnungen(s, hj, teams)}${spBussen(s, teams)}`;
}

/* Kopf einer Team-Ansicht: beide Abläufe mit Status und dem nächsten Knopf oben */
/* Teamspesen-Kopf als Stepper (Mockup N1): 4 Schritte mit Datum und wer, darunter «Jetzt» */
const stWerName = v => { if (!v) return ''; const p = D.personen.find(x => x.email && String(x.email).toLowerCase() === String(v).toLowerCase()); return p ? pname(p) : String(v).includes('@') ? String(v).split('@')[0] : String(v); };
/* Gemeinsame Bausteine: 4 Schritte (fertig ✓ / jetzt farbig / später grau) und die Zeile «Jetzt» mit Knöpfen */
const stpHTML = l => `<div class="stp4">${l.map(({k, label, i, fertig, jetzt, sub, farbe}) => { const f = farbe || ST_FARBE[k];
  return `<div class="stp${jetzt ? ' jetzt' : ''}"><div class="stpk"><span class="stpc" style="${fertig ? `background:${f};border-color:${f};color:#fff` : jetzt ? `background:${f};border-color:${f};color:#fff;box-shadow:0 0 0 4px color-mix(in srgb, ${f} 25%, transparent)` : ''}">${fertig ? '✓' : i + 1}</span><span class="stpl" style="${fertig ? `background:${f}` : ''}"></span></div><b>${esc(label)}</b><span class="hint">${sub}</span></div>`; }).join('')}</div>`;
const jetztHTML = (haupt, hint, kn = []) => `<div class="stpjetzt"><div><b>Jetzt:</b> ${haupt}<div class="hint">${hint}</div></div>${kn.length ? `<div class="toolbar">${kn.join('')}</div>` : ''}</div>`;
function spStepper(s, hj, tid, a, st, c, bel, nOk, nRf, kn = []){
  const i0 = SP_STUFEN.indexOf(st), d = v => v ? kurzDatum(v) : '';
  const emp = a.empfaengerId && idx.p[a.empfaengerId] ? pname(idx.p[a.empfaengerId]) : '';
  const info = [['', ''], [d(a.eingereichtAm), stWerName(a.eingereichtVon)], [d(a.geprueftAm), stWerName(a.geprueftVon)], [d(a.ausbezahltAm), emp ? 'an ' + emp : '']];
  const dann = ['', 'dann Bereich', 'dann Geschäftsstelle', 'im Zahlungslauf'];
  const schritte = SP_STUFEN.map((k, i) => ({k, i, label: SP_STATUS[k][0], fertig: i < i0, jetzt: i === i0,
    sub: esc(i === 0 ? (i < i0 ? 'erfasst vom Trainer' : 'beim Trainer') : i <= i0 ? info[i].filter(Boolean).join(' · ') || ST_WER[k] : dann[i])}));
  const jetzt = st === 'offen' ? 'Der Trainer erfasst Quittungen' : st === 'eingereicht' ? 'Der Bereich prüft die Quittungen' : st === 'geprueft' ? 'Wartet auf den Zahlungslauf' : 'Erledigt';
  const hint = st === 'offen' ? (emp ? `Auszahlung an ${emp}. Wenn alles erfasst ist: «Zur Prüfung einreichen».` : '<span class="neg">Noch nicht gewählt, an wen ausbezahlt wird.</span> Das braucht es zum Einreichen.')
    : st === 'eingereicht' ? `${bel.length ? `${nOk} von ${bel.length} Quittungen geprüft` : 'Keine Quittungen, nur Pauschalen'}${nRf ? `, <b class="neg">${nRf} Rückfrage offen</b>` : ''}. Auszahlung an ${esc(emp || '–')}.`
    : st === 'geprueft' ? `Bestätigt, kommt in den nächsten Zahlungslauf. Auszahlung an ${esc(emp || '–')}.` : `Ausbezahlt${a.ausbezahltAm ? ' am ' + kurzDatum(a.ausbezahltAm) : ''} an ${esc(emp || '–')}.`;
  return stpHTML(schritte) + jetztHTML(`${esc(jetzt)} · CHF ${chf0(c.auszahlung)} · ${bel.length} ${bel.length === 1 ? 'Quittung' : 'Quittungen'}`, hint, kn);
}
/* Entschädigung als Stepper: für ein Team (alle Funktionen) oder eine Person (alle ihre Funktionen, über Teams). Aktueller Schritt = tiefster Status. */
function entStepper(s, hj, zs, kn = [], pid = ''){
  const N = zs.length; if (!N) return jetztHTML('Nichts abzurechnen in diesem Halbjahr', pid ? 'Keine Funktion mit Budget oder Einsätzen.' : 'Keine Funktion mit Budget oder Einsätzen in diesem Team.', kn);
  const KS = ['fehlt', ...ENT_STUFEN], rg = zs.map(z => KS.indexOf(entSt(s, hj, z))), min = Math.min(...rg), cur = Math.max(0, min - 1);
  const nAb = i => rg.filter(r => r >= i + 1).length, nFehlt = rg.filter(r => r === 0).length, sum = zs.reduce((a, z) => a + ist(s, z, hj), 0);
  const b = pid ? s.belege[hj]?.[pid] : null, e1 = N === 1 ? erf(s, hj, zs[0].id) : null, wer = v => stWerName(v);
  const ich = !!pid && src?.kind === 'sb' && istTrainer() && pid === src.personId;
  const dann = ['', 'dann Bereich', 'dann Vorstand', 'dann Geschäftsstelle'];
  const steps = ENT_STUFEN.map((k, i) => { const fertig = i < cur || (i === cur && min - 1 > i), jetzt = i === cur && !fertig, n = nAb(i);
    let sub = n === N ? (N === 1 ? 'erledigt' : `alle ${N}`) : n ? `${n} von ${N}` : i > cur ? dann[i] : '';
    if (i === 0 && nFehlt) sub = `${N - nFehlt} von ${N} · <span class="neg">${nFehlt} ${nFehlt === 1 ? 'fehlt' : 'fehlen'}</span>`;
    else if (N === 1 && e1?.statusAm && (k === 'bestaetigt' || k === 'freigegeben') && e1.status === k) sub = `${kurzDatum(e1.statusAm)}${e1.statusVon ? ' · ' + esc(wer(e1.statusVon)) : ''}`;
    else if (k === 'ausbezahlt' && b?.status === 'ausbezahlt') sub = b.datum ? kurzDatum(b.datum) : 'ausbezahlt';
    else sub = esc(sub).replace('&lt;span class=&quot;neg&quot;&gt;', '<span class="neg">');
    if (jetzt && ST_WER[k] && k !== 'ausbezahlt') sub += ` · ${ich && ST_WER[k] === 'beim Trainer' ? 'bei dir' : ST_WER[k]}`;
    return {k, i, label: ENT_ST[k][0], fertig, jetzt, sub, farbe: i === 0 && nFehlt ? 'var(--accent)' : ''}; });
  const wem = pid && idx.p[pid] ? pname(idx.p[pid]) : '';
  const fehltWer = [...new Set(zs.filter((z, i) => rg[i] === 0).map(z => pid ? (z.rolle || fname(z.funktionId)) + ' · ' + tname(z.teamId) : pname(idx.p[z.personId])))];
  const nSt = zs.filter((z, i) => rg[i] === 1 && erf(s, hj, z.id)?.stimmt).length, nE = zs.filter((z, i) => rg[i] === 1).length;
  const jetzt = nFehlt ? 'Einsätze fehlen noch' : min === 1 ? 'Wartet auf die Bestätigung durch den Bereich' : min === 2 ? 'Bereit zur Freigabe durch den Vorstand' : min === 3 ? 'Wartet auf den Zahlungslauf' : 'Erledigt';
  const hint = nFehlt ? `Bei: ${esc(fehltWer.slice(0, 4).join(', '))}${fehltWer.length > 4 ? ` und ${fehltWer.length - 4} weitere` : ''}.`
    : min === 1 ? `${N - nAb(1)} von ${N} noch nicht bestätigt.${nSt ? ` ${nSt === nE ? (pid ? `${esc(wem)} hat` : 'Alle haben') : `${nSt} von ${nE} haben`} mit «Stimmt» zugestimmt.` : ich ? ' Prüfe deine Einsätze und drücke «Stimmt».' : ''}`
    : min === 2 ? 'Vom Bereich bestätigt. Freigeben kann nur der Vorstand.' : min === 3 ? (pid ? `Ausbezahlt wird mit dem Beleg von ${esc(wem)}.` : 'Ausbezahlt wird pro Person im Zahlungslauf.')
    : `Ausbezahlt${b?.datum ? ' am ' + kurzDatum(b.datum) : ''}.`;
  return stpHTML(steps) + jetztHTML(`${esc(jetzt)} · CHF ${chf0(sum)} · ${N} ${N === 1 ? 'Funktion' : 'Funktionen'}`, hint, kn);
}
function entPersonKopf(s, hj, pid, mitKnoepfen = true){
  const p = idx.p[pid]; if (!p) return '';
  const zs = s.zuordnungen.filter(z => z.personId === pid && z.teamId && entRelevant(s, hj, z)), kn = [];
  const best = entBestDarf(), frei = entFreiDarf();
  if (mitKnoepfen && (best || frei)) {
    const ids = k => zs.filter(z => k.includes(entSt(s, hj, z))).map(z => z.id), b = ids(['bestaetigt']), e = ids(['erfasst']), fr = ids(['freigegeben']);
    if (frei && b.length) kn.push(stKnopf('entMehr', b.length === 1 ? 'Freigeben' : `${b.length} freigeben`, 1, `data-ids="${b.join(',')}" data-v="frei"`));
    if (best && e.length) kn.push(stKnopf('entMehr', e.length === 1 ? 'Bestätigen' : `${e.length} bestätigen`, !(frei && b.length), `data-ids="${e.join(',')}" data-v="bestaetigt"`));
    if (fr.length && zlDarf()) kn.push(stKnopf('go', 'Zum Zahlungslauf', 1, 'data-v="zahlungslauf"'));
    kn.push(stKnopf('personDetail', 'Person', 0, `data-id="${pid}"`));
  }
  const teams = [...new Set(zs.map(z => tname(z.teamId)))].join(', ');
  return `<div class="card tkopf"><div class="tkh">${mitKnoepfen ? '<a class="tkback" data-act="erAlle" style="cursor:pointer">‹ Übersicht alle Personen</a>' : ''}<h2>${esc(pname(p))} <small>Entschädigung · ${esc(HJ[hj] || hj)}${teams ? ' · ' + esc(teams) : ''}</small></h2></div>${entStepper(s, hj, zs, kn, pid)}</div>`;
}
function teamStatusKopf(s, hj, tid, aktiv){
  const lt = spLeitung(), ro = readOnly(), ich = src?.kind === 'sb' ? src.personId : null;
  const zs = s.zuordnungen.filter(z => z.teamId === tid && entRelevant(s, hj, z) && (lt || z.personId === ich));
  const g = k => zs.filter(z => entSt(s, hj, z) === k), KS = ['fehlt', ...ENT_STUFEN];
  const eMin = KS.find(k => g(k).length) || '', eSum = zs.reduce((a, z) => a + ist(s, z, hj), 0);
  const eKn = [];
  if (!ro && zs.length) {
    const e = g('erfasst').length;
    // Sportchef: keine Team-Freigabe auf einmal, jede Person wird einzeln entschieden. Trainer bestätigt nur die eigenen Einsätze.
    const eo = g('erfasst').filter(z => !erf(s, hj, z.id)?.stimmt).length;
    if (!lt && eo) eKn.push(stKnopf('entTeam', eo === 1 ? 'Stimmt' : `Alle ${eo} stimmen`, 1, `data-id="${tid}" data-v="stimmt"`));
  }
  if (aktiv !== 'er' && zs.length) eKn.push(stKnopf('erTeamOpen', g('fehlt').length ? 'Einsätze erfassen' : 'Einsätze ansehen', 0, `data-id="${tid}"`));
  const eSub = !zs.length ? (lt ? 'Nichts abzurechnen in diesem Halbjahr' : 'Keine Einsätze von dir in diesem Team') :
    `CHF ${chf0(eSum)} · ${zs.length} ${lt ? (zs.length === 1 ? 'Funktion' : 'Funktionen') : zs.length === 1 ? 'Funktion von dir' : 'Funktionen von dir'}: ${KS.filter(k => g(k).length).map(k => `${g(k).length} ${ENT_ST[k][0]}`).join(', ')}`;
  const a = spAbr(s, tid, hj) || {}, st = a.status || 'offen', c = spCalc(s, tid, hj), bel = c.ein.filter(x => !spWa(x)), spOk = spMeineTeams(s).some(t => t.id === tid);
  const nOk = bel.filter(x => x.pruefung === 'ok').length, nRf = bel.filter(x => x.pruefung === 'frage').length;
  const sKn = [];
  if (aktiv === 'sp') {
    if (!ro) {
      if (st === 'offen') sKn.push(stKnopf('spEinreichen', 'Zur Prüfung einreichen', 1));
      if (lt && st === 'eingereicht') sKn.push(stKnopf('spFreigeben', 'Bestätigen', 1, `data-id="${tid}"`), stKnopf('spZurueck', 'Zurück an Trainer'));
      if (lt && st === 'geprueft') { if (zlDarf()) sKn.push(stKnopf('go', 'Zum Zahlungslauf', 1, 'data-v="zahlungslauf"')); sKn.push(stKnopf('spAusbezahlt', 'Als ausbezahlt markieren'), stKnopf('spStufeZurueck', '‹ Zurück auf eingereicht', 0, `data-id="${tid}"`)); }
      if (lt && st === 'ausbezahlt') sKn.push(stKnopf('spStufeZurueck', '‹ Zurück auf bestätigt', 0, `data-id="${tid}"`));
    }
    if (!ro && ['offen', 'eingereicht'].includes(st)) sKn.push(stKnopf('spImport', '📥 Excel importieren', 0, 'title="Excel-Spesenblatt «Abrechnung Teamspesen» dieses Teams einlesen"'));
    sKn.push(stKnopf('spDruck', '📄 PDF'));
  } else if (spOk) sKn.push(stKnopf('spOpen', st === 'eingereicht' && lt ? 'Prüfen und bestätigen' : 'Teamspesen öffnen', st === 'eingereicht' && lt, `data-id="${tid}"`));
  const sSub = `CHF ${chf0(c.auszahlung)} · ${bel.length} ${bel.length === 1 ? 'Quittung' : 'Quittungen'}${st === 'eingereicht' && bel.length ? ` · ${nOk} von ${bel.length} geprüft` : ''}${nRf ? ` · <b class="neg">${nRf} Rückfrage</b>` : ''}`;
  /* Ein Kopf pro Team: Teamname gross, Knöpfe nur für den gewählten Ablauf. Jede Ansicht zeigt nur ihren eigenen Ablauf (Teamspesen bzw. Entschädigung), nicht den anderen. */
  const reiter = (farbe, titel, zelle, sub, wer, on, act) => `<${on || !act ? 'div' : 'a'} class="tkr${on ? ' on' : ''}"${!on && act ? ` ${act} role="button" title="${titel} von ${esc(tname(tid))} öffnen"` : ''}><span class="tkr1"><span><span class="hjdot" style="background:${farbe}"></span><b>${titel}</b></span>${zelle}</span><span class="tkr2">${sub}${wer ? ` · <span class="muted">${wer}</span>` : ''}</span></${on || !act ? 'div' : 'a'}>`;
  const kn = aktiv === 'sp' ? sKn : eKn.filter(k => !k.includes('erTeamOpen'));
  if (aktiv === 'er') return `<div class="card tkopf"><div class="tkh"><h2>${esc(tname(tid))} <small>Entschädigung · ${esc(HJ[hj] || hj)}${lt ? '' : ' · deine Angaben'}</small></h2></div>${entStepper(s, hj, zs, kn)}</div>`;
  if (aktiv === 'sp') return `<div class="card tkopf"><div class="tkh"><h2>${esc(tname(tid))} <small>Teamspesen · ${esc(HJ[hj] || hj)}${lt ? '' : ' · deine Angaben'}</small></h2></div>${spStepper(s, hj, tid, a, st, c, bel, nOk, nRf, kn)}</div>`;
  return `<div class="card tkopf"><div class="tkh"><h2>${esc(tname(tid))} <small>${esc(HJ[hj] || hj)}${lt ? '' : ' · deine Angaben'}</small></h2></div>
    <div class="tkrs">${aktiv === 'sp' ? '' : reiter('#5b8def', 'Entschädigung', eMin ? stZelle(ENT_STUFEN, eMin, ENT_ST[eMin][0], ENT_ST[eMin][1]) : '', eSub, eMin ? ST_WER[eMin] : '', aktiv === 'er', zs.length ? `data-act="erTeamOpen" data-id="${tid}"` : '')}${aktiv === 'sp' ? reiter('#e8913a', 'Teamspesen', stZelle(SP_STUFEN, st, SP_STATUS[st][0], SP_STATUS[st][1]), sSub, ST_WER[st], aktiv === 'sp', spOk ? `data-act="spOpen" data-id="${tid}"` : '') : ''}</div>
    ${kn.length ? `<div class="toolbar tkkn">${kn.join('')}</div>` : ''}</div>`;
}
/* Quittung am Computer aus der Zwischenablage einfügen (Screenshot, kopiertes Bild oder PDF): Ctrl+V / ⌘V, solange die Spesen-Maske offen ist */
document.addEventListener('paste', e => { const inp = document.querySelector('#spForm input[name=beleg]'); if (!inp) return;
  const f = [...(e.clipboardData?.files || [])].find(x => /^image\/|pdf$/.test(x.type)); if (!f) return;
  e.preventDefault();
  const ext = f.type === 'application/pdf' ? 'pdf' : (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg'), file = new File([f], f.name && f.name !== 'image.png' ? f.name : `eingefuegt.${ext}`, {type: f.type});
  const dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files; inp.dispatchEvent(new Event('change', {bubbles: true}));
  toast('Quittung aus der Zwischenablage übernommen');
});
/* Quittung zu einem bestehenden Eintrag nachreichen oder ersetzen (solange die Abrechnung bearbeitbar ist) */
const spBelegNeuHTML = x => `<label class="${x.beleg ? 'muted' : 'btn sm'}" style="cursor:pointer${x.beleg ? ';margin-left:8px;font-size:12px;text-decoration:underline' : ''}" title="${x.beleg ? 'Quittung ersetzen' : 'Quittung nachträglich anfügen'}">${x.beleg ? 'ersetzen' : '📎 anfügen'}<input type="file" data-spbelegneu="${esc(x.id)}" accept="image/*,application/pdf" style="display:none"></label>`;
document.addEventListener('change', async e => { const el = e.target, id = el.dataset?.spbelegneu; if (!id) return;
  const s = S(), x = (s.ausgaben || []).find(a => a.id === id), file = el.files?.[0]; if (!x || !file) return;
  if (file.size > 10485760) return toast('Quittung ist grösser als 10 MB');
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, ''), pfad = `${s.id}/${x.teamId}/${x.id}_${Date.now().toString(36)}.${ext}`;
  try { toast('Quittung wird hochgeladen …'); await spUpload(pfad, file); } catch(err){ return toast('Upload fehlgeschlagen: ' + err.message); }
  const alt = x.beleg; x.beleg = pfad;
  x.pruefung = null;   // neue Quittung: Leitung prüft neu (eine Rückfrage gilt damit als beantwortet)
  persist(); render(); toast(alt ? 'Quittung ersetzt' : 'Quittung angefügt');
});
/* Spesen-Liste und Erfassungsformular eines Teams/HJ (Teamspesen und Team-Seite) */
function spErfassung(s, tid, hj){
  const lt = spLeitung(), a = spAbr(s, tid, hj) || {status: 'offen'}, st = a.status || 'offen', c = spCalc(s, tid, hj);
  const edit = st === 'offen' || (lt && st === 'eingereicht'), sb = src?.kind === 'sb', pers = spTeamPers(s, tid), pruefDarf = lt && st === 'eingereicht' && !readOnly();
  const artL = k => spArtDef(s, k)[1];
  const opts = sel => `<option value="">Empfänger</option>${pers.concat(sel && !pers.some(p => p.id === sel) && idx.p[sel] ? [idx.p[sel]] : []).map(p => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(pname(p))}</option>`).join('')}`;
  const persZelle = (sel, attr) => edit ? `<select ${attr} aria-label="Anrecht" style="padding:2px 6px;max-width:150px">${opts(sel)}</select>` : esc(spPers(sel, a));
  const fix = (l, sub, sel, f, b) => `<tr class="spfix"><td class="muted">${esc(HJk[hj] || hj)}</td><td>${esc(l)}</td><td class="muted">${esc(sub)}</td><td>${f ? persZelle(sel, `data-sppers="${f}" data-team="${tid}" data-hj="${hj}"`) : esc(spPers('', a))}</td><td><span class="muted">Pauschale</span></td><td class="n">${chf(b)}</td><td></td></tr>`;
  const liste = `<div class="tw" style="max-height:none"><table class="sptab"><thead><tr><th class="ns">Datum</th><th class="ns">Art</th><th class="ns">Text</th><th class="ns">Anrecht</th><th class="ns">Quittung</th><th class="ns n">CHF</th><th class="ns"></th></tr></thead><tbody>` +
    (c.ein.map(x => `<tr${edit && ui.spEdit === x.id ? ' class="spediting"' : ''}><td class="muted">${esc(x.datum ? new Date(x.datum).toLocaleDateString('de-CH') : '')}</td><td>${esc(artL(x.art))}</td><td>${esc(x.text || '')}${spWa(x) ? ` <span class="muted">(${num(x.anzahl)} × ${chf(c.satzW)})</span>` : ''}${x.pruefung === 'frage' && x.pruefNotiz ? `<br><span class="hint neg">Rückfrage: ${esc(x.pruefNotiz)}</span>` : ''}</td><td>${spVerein(x) ? `<span class="tag eins" style="white-space:nowrap">${x.art === 'busse' ? 'bezahlt der Verein' : 'Rechnung an Verein'}</span>${num(x.weiter) ? `<br><span class="hint">CHF ${chf(x.weiter)} weiterverrechnet</span>` : ''}${x.absprache ? `<br><span class="hint" style="display:inline-block;max-width:150px;white-space:normal">mit ${esc(x.absprache)}</span>` : ''}` : persZelle(x.personId || '', `data-spperson="${x.id}"`)}</td><td style="white-space:nowrap">${x.beleg ? `<a data-act="spBeleg" data-id="${esc(x.beleg)}" style="cursor:pointer" title="Quittung öffnen">📎 öffnen</a>` : spVerein(x) ? '<span class="hint neg" style="margin-right:8px">Rechnung fehlt</span>' : edit && sb ? '' : '<span class="muted">–</span>'}${edit && sb && !spWa(x) ? spBelegNeuHTML(x) : !x.beleg && edit && sb ? '<span class="muted">–</span>' : ''}${spPruefHTML(x, pruefDarf)}</td><td class="n">${chf(x.betrag)}</td><td style="white-space:nowrap">${edit ? `<button class="btn sm" data-act="spEdit" data-id="${x.id}" aria-label="Eintrag bearbeiten" title="Bearbeiten">✎</button> <button class="btn sm" data-act="spDel" data-id="${x.id}" aria-label="Eintrag löschen">✕</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Noch nichts erfasst</td></tr>') +
    (c.wAlt ? fix('Wäsche Spiele', `${c.spiele} Spiele aus der Abrechnung`, '', '', c.waesche) : '') +
    `</tbody><tfoot><tr><td>Total</td><td></td><td></td><td></td><td></td><td class="n">${chf(c.total)}</td><td></td></tr></tfoot></table></div>`;
  const ich = sb && pers.some(p => p.id === src.personId) ? src.personId : '';
  const waOk = !c.pausch && c.satzW;
  const ed = edit ? c.ein.find(x => x.id === ui.spEdit) : null, ev = k => ed ? esc(ed[k] ?? '') : '';
  const edV = !!ed && spVerein(ed), nam = spAbsprachen(tid);
  const rg = !buAb(s) ? '' : `<div class="spweg" ${!tkNeu(s) || ed && (!spRgArt(s, ed.art) || ed.art === 'busse') ? 'hidden' : ''} role="radiogroup" aria-label="Bezahlung"><label><input type="radio" name="zahlweg" value="" ${edV ? '' : 'checked'} onchange="spWegWechsel(this.closest('.spform'))"> Selber bezahlt</label><label><input type="radio" name="zahlweg" value="verein" ${edV ? 'checked' : ''} onchange="spWegWechsel(this.closest('.spform'))"> Rechnung geht an den Verein</label></div>
    <p class="hint sprg spbu" ${ed?.art === 'busse' ? '' : 'hidden'}>Verbandsbussen bezahlt der Verein. Trag bei jeder Busse ein, wofür sie ist. Ob der Verein sie weiterverrechnet, entscheidet die Leitung.</p>
    <p class="hint sprg" ${edV && ed.art !== 'busse' ? '' : 'hidden'}>Der Verein bezahlt direkt, du bekommst nichts ausbezahlt. Der Betrag zählt zum Budget des Teams. Die Rechnung kannst du auch später anfügen.</p>
    <label class="spabs" ${edV && ed.art !== 'busse' ? '' : 'hidden'}><span>Abgesprochen mit</span><input name="absprache" list="spAbspr" placeholder="Name" value="${edV ? ev('absprache') : esc(nam[0] || '')}"></label><datalist id="spAbspr">${nam.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
  const form = edit ? `<div class="spform${ed ? ' spedit' : ''}" id="spForm" data-team="${tid}" data-hj="${hj}" data-edit="${ed ? esc(ed.id) : ''}"><div class="hint" style="grid-column:1/-1;margin-bottom:-4px"><b>${ed ? 'Eintrag bearbeiten' : 'Neuer Eintrag'}</b>${sb ? ' <span class="sppaste">· Bild aus der Zwischenablage mit Ctrl+V / ⌘V einfügen</span>' : ''}</div>${sb ? `<label class="btn spfoto" style="cursor:pointer">${ed?.beleg ? '📷 Quittung ersetzen' : edV ? '📷 Rechnung' : '📷 Quittung fotografieren'}<input type="file" name="beleg" accept="image/*,application/pdf" capture="environment" style="display:none" onchange="const l=this.parentNode;l.classList.toggle(\'pri\',!!this.files.length);l.firstChild.textContent=this.files.length?\'✓ Quittung bereit \':\'📷 Quittung fotografieren\'"></label>` : ''}<select name="art" aria-label="Art" onchange="spArtWechsel(this)">${spArten(s).filter(([k, , pos]) => ed?.art === k || !(k === 'schiri' && srVerein(s, tid)) && (SP_EIGEN.includes(k) && k !== 'busse' ? num((s.teamBudget[tid] || {})[pos]) > 0 : !spWa({art: k}) || (k === 'waesche' ? waOk : c.satzW))).map(([k, l]) => `<option value="${k}" ${ed && (ed.art || 'diverses') === k ? 'selected' : ''}>${esc(k === 'waesche' ? `${l} (${chf(c.satzW)} pro Spiel)` : k === 'waeschetk' ? `${l} (Teamkasse)` : l)}</option>`).join('')}</select><input name="betrag" type="number" inputmode="decimal" step="0.05" placeholder="Betrag CHF" aria-label="Betrag" value="${ed && !spWa(ed) ? ev('betrag') : ''}" ${ed && spWa(ed) ? 'hidden' : ''}><input name="anzahl" type="number" inputmode="numeric" min="1" step="1" placeholder="Anzahl Spiele" aria-label="Anzahl Spiele" value="${ed && spWa(ed) ? ev('anzahl') : ''}" ${ed && spWa(ed) ? '' : 'hidden'}>${rg}<select name="personId"${edV ? ' hidden' : ''} aria-label="Anrecht (wer hat Anspruch)"><option value="">– Anrecht: wer? –</option>${pers.concat(ed?.personId && !pers.some(p => p.id === ed.personId) && idx.p[ed.personId] ? [idx.p[ed.personId]] : []).map(p => `<option value="${p.id}" ${(ed ? ed.personId : ich) === p.id ? 'selected' : ''}>${esc(pname(p))}</option>`).join('')}</select><input name="text" placeholder="Text, z.B. Schiri Heimspiel" aria-label="Text" value="${ev('text')}"><input type="date" name="datum" value="${ed ? ev('datum') : new Date().toISOString().slice(0, 10)}" aria-label="Datum">${ed ? '<button class="btn pri" data-act="spAdd">✓ Speichern</button><button class="btn" data-act="spEditAbbr">Abbrechen</button>' : '<button class="btn pri" data-act="spAdd">+ Speichern</button>'}</div>` : `<p class="hint">Die Abrechnung ist ${esc(SP_STATUS[st][0])}. Neue Spesen gehören ins ${hj === 'H1' ? '2.' : 'nächste'} Halbjahr${lt ? ' oder du setzt sie auf «offen» zurück' : ''}.</p>`;
  return {liste, form};
}
V.spesen = () => {
  const s = S(), hj = ui.hj || 'H1', lt = spLeitung(), teams = spMeineTeams(s);
  if (!teams.length) return pageTop('Teamspesen', true, true) + '<div class="card empty">Du bist keinem Team zugeordnet.</div>';
  if (!lt && (!ui.spTeam || !teams.some(t => t.id === ui.spTeam))) ui.spTeam = teams[0].id;
  const pick = !lt ? '' : `<select data-spteam aria-label="Team">${lt ? `<option value="">Übersicht alle Teams</option>` : ''}${teams.map(t => `<option value="${t.id}" ${ui.spTeam === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`;
  const head = pageTop('Teamspesen', true, true, pick);
  if (!ui.spTeam) return head + spListe(s, hj, teams);
  const t = idx.t[ui.spTeam], a = spAbr(s, t.id, hj) || {status: 'offen'}, st = a.status || 'offen', c = spCalc(s, t.id, hj);
  const edit = st === 'offen' || (lt && st === 'eingereicht'), sb = src?.kind === 'sb';
  const pers = [...new Set(s.zuordnungen.filter(z => z.teamId === t.id && z.personId).map(z => z.personId))].map(id => idx.p[id]).filter(Boolean);
  const {liste, form} = spErfassung(s, t.id, hj);
  const dz = (ist, bud) => { if (bud == null) return '<td class="n muted">–</td>'; const d = Math.round((ist - bud) * 100) / 100; return `<td class="n ${d > 0.5 ? 'neg' : d < -0.5 ? 'pos' : 'muted'}">${d > 0 ? '+' : ''}${chf(d)}</td>`; };
  const r = (l, v, sub = '', bud, ist) => `<tr><td>${l}${sub ? `<br><span class="hint">${sub}</span>` : ''}</td><td class="n muted">${bud == null ? (ist === undefined ? '' : '–') : chf(bud)}</td><td class="n">${v}</td>${ist === undefined ? '<td></td>' : dz(ist, bud)}</tr>`;
  const g = (l, bud, ist, fett) => `<tr class="grp"><td>${fett ? `<b>${l}</b>` : l}</td><td class="n">${bud == null ? '' : chf(bud)}</td><td class="n">${fett ? `<b>${chf(ist)}</b>` : chf(ist)}</td>${bud == null ? '<td></td>' : dz(ist, bud)}</tr>`;
  const zBel = spArten(s).filter(([k]) => k !== 'waesche' && !(c.tk && TK_ARTEN.includes(k) && k !== 'teamkasse')).map(([k, l]) => c.tk && k === 'teamkasse' ? ['Teamkasse', c.tk.hier, c.budget.teamkasse] : [l, c.perArt[k], c.budget[k]]);
  const budBel = zBel.reduce((x, [, , b]) => x + num(b), 0);
  const inpA = (f, v, w = 80) => `<input type="number" step="any" data-spabr="${f}" value="${esc(v ?? '')}" style="width:${w}px" ${edit ? '' : 'disabled'}>`;
  const abr = `<div class="tw" style="max-height:none"><table class="spabr nort"><thead><tr><th class="ns"></th><th class="ns n" title="${c.tk ? 'Saisonbudget der Position geteilt durch 2. Teamkasse und Wäsche gelten für die ganze Saison: Hier steht, was in diesem Halbjahr noch zur Verfügung steht.' : 'Saisonbudget der Position geteilt durch 2.'}">${c.tk ? 'Verfügbar' : 'Budget HJ'}</th><th class="ns n">Ist</th><th class="ns n" title="Ist minus Budget. Rot = über Budget.">Abw.</th></tr></thead><tbody>
      ${zBel.filter(([, a, b]) => num(a) || num(b)).map(([l, a, b]) => r(esc(l), chf(a), '', b, a)).join('')}
      ${g('Spesen mit Quittungen', budBel, c.belege)}
      ${c.waesche || num(c.budget.waesche) || c.wAlt ? r('Wäsche Spiele', c.pausch ? '<span class="muted">Pauschale</span>' : chf(c.waesche), c.pausch ? 'läuft als Pauschale, nicht über die Spesen' : c.wAlt ? `${inpA('spiele', a.spiele, 60)} Spiele × ${chf(c.satzW)} · bitte neu als Einträge mit Person erfassen` : `${c.spiele} Spiele × ${chf(c.satzW)} (${esc(bmSpielform(s.teamEckdaten[t.id] || {}))}) aus den Einträgen · budgetiert ${c.spieleVorschlag}`, c.budget.waesche, c.pausch ? undefined : c.waesche) : ''}
      ${g('Total Teamspesen', c.budgetTotal, c.total)}
      ${c.rgVerein ? r('abzüglich Rechnungen an den Verein', chf(-c.rgVerein), `bezahlt der Verein direkt${c.rgFehlt ? `, ${c.rgFehlt === 1 ? 'eine Rechnung fehlt' : `${c.rgFehlt} Rechnungen fehlen`} noch` : ''}`) : ''}${r('abzüglich Spesenvorschuss', inpA('vorschuss', a.vorschuss))}
      ${g('Total Auszahlung', null, c.auszahlung, 1)}</tbody></table></div>
    <label style="display:flex;gap:8px;align-items:center;margin-top:10px">Auszahlung an <select data-spabr="empfaengerId" ${edit ? '' : 'disabled'}><option value="">– wählen –</option>${pers.map(p => `<option value="${p.id}" ${a.empfaengerId === p.id ? 'selected' : ''}>${esc(pname(p))}</option>`).join('')}</select></label>
    ${a.empfaengerId && (lt || a.empfaengerId === src?.personId) && !idx.p[a.empfaengerId]?.iban ? '<p class="hint neg">Für diese Person ist keine IBAN hinterlegt.</p>' : ''}
    <h3 style="margin:14px 0 6px">Aufteilung nach Anrecht</h3>${spAufteilungHTML(c)}`;
  const verlauf = [a.eingereichtAm && `eingereicht ${new Date(a.eingereichtAm).toLocaleDateString('de-CH')} von ${esc(a.eingereichtVon || '')}`, a.geprueftAm && `bestätigt ${new Date(a.geprueftAm).toLocaleDateString('de-CH')} von ${esc(a.geprueftVon || '')}`, a.ausbezahltAm && `ausbezahlt ${new Date(a.ausbezahltAm).toLocaleDateString('de-CH')}`].filter(Boolean).join(' · ');
  return head + `${lt ? '<p><a data-act="spOpen" data-id="" style="cursor:pointer">‹ Übersicht alle Teams</a></p>' : ''}
    ${teamStatusKopf(s, hj, t.id, 'sp')}${tkKarte(s, t.id)}
    <div class="grid2"><div class="card"><h2>Laufende Erfassung ${esc(HJ[hj])} <small>${esc(t.name)}</small></h2>${regl('trainer', s.id) ? `<p style="margin:0 0 12px">${reglLink(regl('trainer', s.id), '📄 Was wird bezahlt? Zum Reglement ›')}</p>` : ''}${liste}${form}</div>
    <div class="card"><h2>Abrechnung ${esc(HJ[hj])} <span class="tag ${SP_STATUS[st][1]}">${esc(SP_STATUS[st][0])}</span></h2>${abr}
      ${verlauf ? `<p class="hint">${verlauf}</p>` : ''}
      <p class="hint">${st === 'offen' ? 'Spesen laufend erfassen. Am Ende des Halbjahres «Zur Prüfung einreichen», danach ist die Abrechnung gesperrt.' : ''}</p></div></div>${spBussen(s, [t], 1)}`;
};

/* ---------- Import Spesenblatt (Excel «Abrechnung Teamspesen» der Geschäftsstelle) mit Stammdaten-Abgleich ----------
   Liest Team, Kategorie, Spiele, Verantwortliche/n, IBAN, Spesen mit Belegen, Vorschuss und Datum. Zeilen werden über den Text in Spalte A gefunden. */
const SPI_ARTEN = [['schiri', 'Schiedsrichterspesen'], ['turnier', 'Turnierteilnahmegebühren'], ['diverses', 'Diverses (Weiterbildung etc.)']];
let spImp = [];
const spiKey = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/promotion/g, 'prom').replace(/[^a-z0-9]+/g, ' ').trim();
const spiSf = k => { const m = String(k || '').match(/(\d+)\s*n?er/i); return m && [5, 7, 9, 11].includes(+m[1]) ? +m[1] : 0; };
const spiIbanKurz = i => { const x = String(i || '').replace(/\s+/g, '').toUpperCase(); return x ? x.replace(/^(.{4}).*(.{3})$/, '$1 … $2') : ''; };
const spiTitel = t => String(t || '').trim().toLowerCase().replace(/(^|[\s-])\S/g, c => c.toUpperCase());
function spiLesen(rows, file){
  const lab = r => String(r?.[0] ?? '').trim(), txt = r => (r || []).map(v => String(v ?? '')).join(' ');
  const find = re => rows.find(r => re.test(lab(r).toLowerCase()));
  const wert = re => { const r = find(re); return r ? r.slice(1).find(v => v !== '' && String(v).trim().toUpperCase() !== 'CHF') ?? '' : ''; };
  const zahl = re => { const v = wert(re); return v === '' ? null : num(v); };
  if (!rows.slice(0, 4).some(r => /teamspesen/i.test(txt(r)))) throw new Error('kein Spesenblatt «Abrechnung Teamspesen»');
  const per = (txt(find(/^für die dauer/)) .match(/\d{1,2}\.\d{1,2}\.\d{4}/g) || []).map(xlDate);
  const ort = find(/^ort\s*\/\s*datum/), datum = ort ? xlDate((txt(ort).match(/\d{1,2}\.\d{1,2}\.\d{4}/) || [''])[0]) : '';
  const vi = rows.findIndex(r => /^team-?verant/i.test(lab(r))), ab = vi >= 0 ? rows.slice(vi) : rows;
  const w2 = re => { const r = ab.find(r => re.test(lab(r).toLowerCase())); return r ? String(r.slice(1).find(v => v !== '') ?? '').trim() : ''; };
  /* Ansätze aus der Tabelle «Kategorien + Ansätze» im Blatt */
  const ki = rows.findIndex(r => /^kategorien\s*\+/i.test(lab(r))), raten = {};
  if (ki >= 0) for (let i = ki + 1; i < rows.length && lab(rows[i]); i++) { const sf = spiSf(lab(rows[i])); if (sf) raten[sf] = [num(rows[i][1]), num(rows[i][2])]; }
  const kat = String(wert(/^kategorie/)).trim(), sf = spiSf(kat), spiele = zahl(/^anzahl spiele/);
  const r = {file, team: String(wert(/^team:/)).trim(), kat, sf, spiele, nachname: w2(/^name:/), vorname: w2(/^vorname:/), bank: w2(/^bank:/), iban: w2(/^iban/).replace(/\s+/g, '').toUpperCase(),
    schiri: zahl(/^schiedsrichter/) || 0, turnier: zahl(/^turnier/) || 0, diverses: zahl(/^diverses/) || 0, vorschuss: zahl(/^abzüglich/) || 0, admin: zahl(/^administration/), von: per[0] || '', bis: per[1] || per[0] || '', datum};
  const [rw, ra] = raten[sf] || [0, 0];
  r.xl = {waesche: rw * num(spiele), admin: r.admin ?? 0, abschluss: ra};
  r.xl.total = r.schiri + r.turnier + r.diverses + r.xl.waesche + r.xl.admin + r.xl.abschluss;
  [r.saisonId, r.hj] = r.von ? matSaisonHJ(r.von) : ['', ''];
  return r;
}
function spiAbgleich(r){
  const s = D.saisons.find(x => x.id === r.saisonId), k = norm(`${r.vorname} ${r.nachname}`);
  let pc = D.personen.filter(p => norm(`${p.vorname} ${p.nachname}`) === k);
  if (!pc.length) pc = D.personen.filter(p => norm(p.nachname) === norm(r.nachname) && norm(p.vorname).charAt(0) === norm(r.vorname).charAt(0));
  const inS = p => s?.zuordnungen.some(z => z.personId === p.id);
  pc.sort((a, b) => inS(b) - inS(a) || (b.aktiv !== false) - (a.aktiv !== false));
  r.pid = pc[0]?.id || ''; r.pVia = pc.length ? (norm(`${pc[0].vorname} ${pc[0].nachname}`) === k ? 'Name' : 'Nachname') : '';
  r.tid = ''; r.tVia = '';
  if (s) {
    const tsf = tid => num((s.teamEckdaten[tid] || {}).spielform), map = D.einstellungen.spesenTeamMap?.[spiKey(r.team)];
    const ptids = r.pid ? [...new Set(s.zuordnungen.filter(z => z.personId === r.pid).map(z => z.teamId))].filter(tsf) : [];
    const pt = ptids.length > 1 && r.sf ? ptids.filter(t => tsf(t) === r.sf) : ptids;
    if (map && idx.t[map]) [r.tid, r.tVia] = [map, 'gespeicherte Zuordnung'];
    else if (pt.length === 1) [r.tid, r.tVia] = [pt[0], 'Team der Person'];
    else { const w = spiKey(r.team).split(' ').filter(x => x.length > 0);
      const sc = D.teams.filter(t => t.aktiv !== false && tsf(t.id)).map(t => { const n = spiKey(t.name + ' ' + t.id); return [t.id, w.filter(x => n.split(' ').includes(x)).length + (r.sf && tsf(t.id) === r.sf ? .5 : 0)]; }).sort((a, b) => b[1] - a[1]);
      if (sc[0] && sc[0][1] >= 2 && !(sc[1] && sc[1][1] === sc[0][1])) [r.tid, r.tVia] = [sc[0][0], 'Teamname']; }
  }
  r.imp = !!(s && r.pid && r.tid);
  return r;
}
function spiApp(r){
  const s = D.saisons.find(x => x.id === r.saisonId); if (!s || !r.tid) return null;
  bmS = s; const e = s.teamEckdaten[r.tid] || {}, sf = num(e.spielform), pausch = !!num(e.waeschePauschale);
  /* Administration aus dem Blatt wird ignoriert (läuft als Pauschale im Lohn), der Halbjahres-Abschluss wird als Teamkasse «Teamevent» gebucht */
  const o = {sf, pausch, waesche: pausch ? 0 : num(r.spiele) * (sf ? bmPar('waesche' + sf) : 0), teamevent: num(r.xl.abschluss)}; bmS = null;
  o.total = r.schiri + r.turnier + r.diverses + o.waesche + o.teamevent; return o;
}
function spiBlock(i){
  const r = spImp[i], s = D.saisons.find(x => x.id === r.saisonId);
  if (r.fehler) return `<div class="spimp-b"><b>${esc(r.file)}</b><p class="neg">Nicht lesbar: ${esc(r.fehler)}</p></div>`;
  const p = idx.p[r.pid], a = s && r.tid ? spAbr(s, r.tid, r.hj) : null, ein = s && r.tid ? spEintraege(s, r.tid, r.hj) : [], app = spiApp(r);
  const darfIban = src?.kind !== 'sb' || ((istAdmin() || istGS()) && !src.mfaSperre), ibanSt = p ? String(p.iban || '').replace(/\s+/g, '').toUpperCase() : '';
  const warn = [];
  if (!s) warn.push(`Die Saison zum Zeitraum ${esc(r.von)} bis ${esc(r.bis)} gibt es in der App nicht.`);
  if (!r.pid) warn.push(`«${esc(spiTitel(r.vorname))} ${esc(spiTitel(r.nachname))}» ist nicht in den Personen. Bitte die Person wählen.`);
  if (!r.tid) warn.push(`Team «${esc(r.team)}» nicht eindeutig zugeordnet. Bitte das Team wählen.`);
  if (app && r.sf && app.sf && r.sf !== app.sf) warn.push(`Kategorie im Blatt: <b>${esc(r.kat)}</b>, in der App hat ${esc(tname(r.tid))} <b>${esc(bmSpielform({spielform: app.sf}))}</b>. Die Wäsche wird mit der App-Spielform gerechnet.`);
  if (app?.pausch) warn.push('Dieses Team hat die Wäsche als Pauschale, sie wird nicht über die Spesen bezahlt.');
  if (a && ['geprueft', 'ausbezahlt'].includes(a.status)) warn.push(`Die Abrechnung ist bereits <b>${esc(SP_STATUS[a.status][0])}</b>. Ein Import überschreibt sie.`);
  if (r.iban && !ibanOk(r.iban)) warn.push('Die IBAN im Blatt ist ungültig.');
  const nurImp = ein.length && ein.every(x => /^Spesenblatt/.test(x.text || ''));
  const persOpts = [...D.personen].filter(x => x.aktiv !== false || x.id === r.pid).sort((x, y) => pnameRev(x).localeCompare(pnameRev(y), 'de')).map(x => `<option value="${x.id}" ${x.id === r.pid ? 'selected' : ''}>${esc(pnameRev(x))}</option>`).join('');
  const teamOpts = s ? D.teams.filter(t => t.aktiv !== false && num((s.teamEckdaten[t.id] || {}).spielform)).sort((x, y) => num(x.pos) - num(y.pos)).map(t => `<option value="${t.id}" ${t.id === r.tid ? 'selected' : ''}>${esc(t.name)}</option>`).join('') : '';
  const zl = (l, x, y, fett) => { const d = y == null ? 0 : Math.round((num(y) - num(x)) * 100) / 100; return `<tr${fett ? ' class="grp"' : ''}><td>${l}</td><td class="n">${x == null ? '–' : chf(x)}</td><td class="n">${y == null ? '–' : chf(y)}</td><td class="n ${d ? 'neg' : 'muted'}">${y == null ? '' : d ? (d > 0 ? '+' : '') + chf(d) : '='}</td></tr>`; };
  const ibanZeile = !r.iban ? '<span class="muted">keine IBAN im Blatt</span>' : !p ? spiIbanKurz(r.iban) : !darfIban ? `${spiIbanKurz(r.iban)} <span class="muted">(${src?.mfaSperre ? 'Stammdaten erst nach 🔒 Freischalten' : 'Stammdaten-Abgleich nur für Admin und Geschäftsstelle'})</span>`
    : ibanSt === r.iban ? `${spiIbanKurz(r.iban)} <span class="tag pau">gleich wie Stammdaten</span>`
    : `${spiIbanKurz(r.iban)} · Stammdaten: ${ibanSt ? spiIbanKurz(ibanSt) : '<span class="tag red">fehlt</span>'}${ibanOk(r.iban) ? ` <label style="display:inline-flex;gap:6px;align-items:center;margin-left:8px"><input type="checkbox" name="iban${i}" ${ibanSt ? '' : 'checked'}> in Stammdaten übernehmen</label>` : ''}`;
  return `<div class="spimp-b" data-i="${i}">
    <div class="spimp-k"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="imp${i}" ${r.imp ? 'checked' : ''}> <b>${esc(r.file)}</b></label><span class="muted">${esc(r.von ? new Date(r.von).toLocaleDateString('de-CH') : '?')} – ${esc(r.bis ? new Date(r.bis).toLocaleDateString('de-CH') : '?')} · ${s ? esc(s.name) + ' · ' + esc(HJ[r.hj]) : 'Saison fehlt'}${r.datum ? ' · abgegeben ' + esc(new Date(r.datum).toLocaleDateString('de-CH')) : ''}</span></div>
    <div class="spimp-g">
      <label><span>Person im Blatt: <b>${esc(spiTitel(r.vorname))} ${esc(spiTitel(r.nachname))}</b>${r.pVia ? ` <span class="tag pau">gefunden über ${r.pVia}</span>` : ' <span class="tag red">nicht gefunden</span>'}</span><select name="p${i}" onchange="spiUpd(${i})"><option value="">– Person wählen –</option>${persOpts}</select></label>
      <label><span>Team im Blatt: <b>${esc(r.team || '–')}</b> · ${esc(r.kat || '–')}${r.tVia ? ` <span class="tag pau">${esc(r.tVia)}</span>` : ' <span class="tag red">bitte wählen</span>'}</span><select name="t${i}" onchange="spiUpd(${i})"><option value="">– Team wählen –</option>${teamOpts}</select></label>
    </div>
    <p style="margin:6px 0">IBAN: ${ibanZeile}${r.bank ? ` <span class="muted">· ${esc(r.bank)}</span>` : ''}</p>
    <table class="spimp-t"><thead><tr><th></th><th class="n">Spesenblatt</th><th class="n">App</th><th class="n">Differenz</th></tr></thead><tbody>
      ${SPI_ARTEN.map(([k, l]) => zl(esc(l), r[k], r[k])).join('')}
      ${zl(`Wäsche (${num(r.spiele)} Spiele)`, r.xl.waesche, app?.waesche)}${zl('Administration <span class="muted">(wird ignoriert)</span>', r.xl.admin, null)}${zl('Halbjahres-Abschluss <span class="muted">→ Teamkasse «Teamevent»</span>', r.xl.abschluss, app?.teamevent)}
      ${zl('<b>Total Teamspesen</b>', r.xl.total, app?.total, 1)}${zl('abzüglich Vorschuss', r.vorschuss, r.vorschuss)}${zl('<b>Total Auszahlung</b>', r.xl.total - r.vorschuss, app ? app.total - r.vorschuss : null, 1)}
    </tbody></table>
    ${ein.length ? `<label style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" name="ers${i}" ${nurImp ? 'checked' : ''}> Bestehende ${ein.length} Spesen-Einträge (${chf(ein.reduce((x, y) => x + num(y.betrag), 0))}) durch das Spesenblatt ersetzen</label>${nurImp ? '' : '<p class="hint" style="margin:2px 0 0">Ohne Häkchen kommen die Beträge aus dem Blatt zu den bestehenden Einträgen dazu.</p>'}` : ''}
    ${app && r.sf && app.sf && r.sf !== app.sf ? `<label style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" name="sf${i}"> Spielform von ${esc(tname(r.tid))} auf ${esc(bmSpielform({spielform: r.sf}))} ändern (gilt auch für die Budget-Matrix)</label>` : ''}
    <label style="display:flex;gap:8px;align-items:center;margin-top:6px">Status nach dem Import <select name="st${i}"><option value="eingereicht" selected>eingereicht (noch freigeben)</option><option value="geprueft">freigegeben</option><option value="offen">offen (Trainer kann noch ändern)</option></select></label>
    ${warn.length ? `<div class="notice" style="margin-top:8px">${warn.map(w => `<div>⚠ ${w}</div>`).join('')}</div>` : ''}</div>`;
}
function spiUpd(i){
  const b = $(`#dlgBody .spimp-b[data-i="${i}"]`); if (!b) return; const r = spImp[i];
  const imp = b.querySelector(`[name=imp${i}]`)?.checked;
  r.pid = b.querySelector(`[name=p${i}]`).value; r.tid = b.querySelector(`[name=t${i}]`).value;
  r.pVia = r.pid ? r.pVia || 'Auswahl' : ''; r.tVia = r.tid ? 'Auswahl' : ''; r.imp = imp || !!(r.pid && r.tid);
  b.outerHTML = spiBlock(i);
}
async function spImportDateien(files){
  spImp = [];
  for (const f of files) { try { spImp.push(spiAbgleich(spiLesen(await readXlsx(f), f.name))); } catch(e){ spImp.push({file: f.name, fehler: e.message}); } }
  const ok = spImp.filter(r => !r.fehler).length;
  dialog(`Spesenblätter prüfen (${ok} von ${spImp.length})`, `<div class="spimp"><p class="hint" style="margin-top:0">Pro Blatt: Person und Team abgleichen, Beträge mit der App-Berechnung vergleichen, dann importieren. Spesen mit Belegen werden als Einträge gespeichert, Spiele, Vorschuss und Empfänger in der Abrechnung.</p>${spImp.map((r, i) => spiBlock(i)).join('')}</div>`,
    `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Importieren</button>`, (rv, v) => { if (rv === 'ok') spImportAnwenden(v); });
}
function spImportAnwenden(v){
  const darfIban = src?.kind !== 'sb' || ((istAdmin() || istGS()) && !src.mfaSperre), map = {}, log = []; let n = 0, ib = 0;
  spImp.forEach((r, i) => {
    if (r.fehler || !v['imp' + i]) return;
    const pid = v['p' + i], tid = v['t' + i], s = D.saisons.find(x => x.id === r.saisonId), hj = r.hj;
    if (!s || !pid || !tid) { log.push(`${r.file}: Person oder Team fehlt, nicht importiert`); return; }
    if (v['ers' + i]) s.ausgaben = (s.ausgaben || []).filter(x => !(x.teamId === tid && x.halbjahr === hj));
    const datum = r.datum || r.bis;
    bmS = s; const neu = tkNeu(s), sf = num((s.teamEckdaten[tid] || {}).spielform), satz = sf ? bmPar('waesche' + sf) : 0; bmS = null;
    const buche = x => { const k = tkKuerzen(s, tid, x, satz); if (k.gekuerzt || !k.x) log.push(`${r.file}: ${spArtDef(s, x.art)[1]} ${k.x ? `gekürzt auf CHF ${chf(k.x.betrag)}` : 'nicht übernommen'}, mehr ist im Budget nicht frei`); if (k.x) (s.ausgaben ||= []).push(k.x); };
    SPI_ARTEN.forEach(([art, l]) => { if (num(r[art])) buche({id: uid('a'), teamId: tid, halbjahr: hj, datum, art, positionId: spArtDef(s, art)[2], text: `Spesenblatt: ${l}`, betrag: num(r[art]), beleg: '', erfasstVon: src?.user || ''}); });
    if (neu && num(r.spiele) && satz && !num((s.teamEckdaten[tid] || {}).waeschePauschale)) buche({id: uid('a'), teamId: tid, halbjahr: hj, datum, art: 'waesche', positionId: 'tenue', text: `Wäsche ${num(r.spiele)} Spiele`, betrag: Math.round(num(r.spiele) * satz * 100) / 100, anzahl: num(r.spiele), personId: pid, beleg: '', erfasstVon: src?.user || ''});
    /* Administration ignorieren (Pauschale im Lohn); Halbjahres-Abschluss als Teamkasse «Teamevent» buchen */
    if (num(r.xl.abschluss)) buche({id: uid('a'), teamId: tid, halbjahr: hj, datum, art: 'teamkasse', positionId: 'teamkasse', text: 'Spesenblatt: Teamevent (Halbjahres-Abschluss)', betrag: num(r.xl.abschluss), beleg: '', erfasstVon: src?.user || ''});
    const a = spAbrSet(s, tid, hj), st = v['st' + i] || 'eingereicht', jetzt = new Date().toISOString();
    Object.assign(a, {spiele: neu ? '' : num(r.spiele), vorschuss: num(r.vorschuss), empfaengerId: pid, status: st, notiz: `Import Spesenblatt «${r.file}» am ${new Date().toLocaleDateString('de-CH')}`});
    if (st !== 'offen') { a.eingereichtAm = datum ? new Date(datum).toISOString() : jetzt; a.eingereichtVon = `Spesenblatt ${spiTitel(r.vorname)} ${spiTitel(r.nachname)}`.trim(); } else { a.eingereichtAm = ''; a.eingereichtVon = ''; }
    if (st === 'geprueft') { a.geprueftAm = jetzt; a.geprueftVon = src?.user || ''; } else { a.geprueftAm = ''; a.geprueftVon = ''; }
    a.ausbezahltAm = '';
    if (v['sf' + i] && r.sf) (s.teamEckdaten[tid] ||= {}).spielform = r.sf;
    if (v['iban' + i] && darfIban && ibanOk(r.iban) && idx.p[pid]) { idx.p[pid].iban = r.iban; ib++; }
    if (r.team) map[spiKey(r.team)] = tid;
    n++;
  });
  if (Object.keys(map).length && (src?.kind !== 'sb' || istAdmin() || istGS())) D.einstellungen.spesenTeamMap = {...(D.einstellungen.spesenTeamMap || {}), ...map};
  if (!n) return toast(log[0] || 'Nichts importiert');
  persist(); render(); toast(`${n} Spesenblatt${n === 1 ? '' : 'blätter'} importiert${ib ? `, ${ib} IBAN aktualisiert` : ''}${log.length ? ` · ${log.length} übersprungen` : ''}`);
}
function spImportStart(){
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx'; inp.multiple = true;
  inp.onchange = () => { if (inp.files.length) spImportDateien([...inp.files]).catch(e => toast('Import fehlgeschlagen: ' + e.message)); };
  inp.click();
}
