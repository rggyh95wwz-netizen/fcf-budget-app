"use strict";
/* Direktversand über die Supabase-Funktion «mail» (PDF im Anhang, Shop in CC); sonst Mailprogramm */
async function gsSenden(g){
  if (src?.kind !== 'sb') return gsMail(g);
  if (src.vorschau) return toast('In der Vorschau wird keine Mail verschickt');
  toast('Mail wird verschickt …');
  let pdf = ''; try { const b = await gsPDF(g); pdf = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.readAsDataURL(b); }); } catch(e){}
  for (let i = 0; i < 40 && (saving || dirty); i++) await new Promise(ok => setTimeout(ok, 250));
  let j = await mailSenden('gutschein', {code: g.code, pdf, absender: pname(idx.p[src.personId]) || src.user});
  if (j.status === 404) { await new Promise(ok => setTimeout(ok, 1500)); j = await mailSenden('gutschein', {code: g.code, pdf, absender: pname(idx.p[src.personId]) || src.user}); }
  const r = {ok: j.ok};
  if (r?.ok) { toast(`Mail mit PDF an ${gsName(g)} gesendet, Shop in CC`); setTimeout(sbCheckRemote, 400); return; }
  dialog('Direktversand nicht möglich', `<p>${esc(j.error || 'Unbekannter Fehler')}</p><p class="hint">Du kannst die Mail stattdessen mit deinem Mailprogramm schicken. Das PDF hängst du dann von Hand an (über «Gutschein» herunterladen).</p>`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Mailprogramm öffnen</button>', rv => { if (rv === 'ok') gsMail(g); });
}
function gsMail(g){
  const set = gsSet(g.setId) || {}, schuh = g.setId === SG_SET, p = idx.p[g.personId], to = ((schuh ? g.mail : p?.email) || '').trim();
  const body = [`Hallo ${(schuh ? g.empfaenger : p?.vorname) || ''}`, '', schuh ? `Du erhältst dein Schuhgeld beim ${D.verein.name || 'FC Frauenfeld'} als Gutschein.` : g.setId === LG_SET ? `Du erhältst deinen Ausrüstungsgutschein (Teil deiner Entschädigung) beim ${D.verein.name || 'FC Frauenfeld'}. Einlösbar nur für Arbeitsmittel, kein Bargeld.` : `Du erhältst einen Gutschein für deine Trainer-Ausstattung beim ${D.verein.name || 'FC Frauenfeld'}.`, '',
    `Set: ${set.name || ''}`, set.inhalt ? `Inhalt: ${set.inhalt}` : '', `Betrag: CHF ${chf(g.betrag)}`, `Team: ${tname(g.teamId)}`, `Gültig bis: ${gsDatum(g.gueltigBis)}`, '',
    `Gutschein-Code: ${g.code}`, `Link für den Shop (QR-Code im Gutschein): ${gsLink(g.code)}`, set.link ? `Shop: ${set.link}` : '', '',
    'Der Code gilt nur einmal. Grössen wählst du direkt im Shop. Die Rechnung geht an den Verein.', '', 'Sportliche Grüsse', src?.user || ''].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  const q = `${to ? '' : ''}?cc=${encodeURIComponent(gsShopMail())}&subject=${encodeURIComponent(`${gsTitel(g)} ${g.code}`)}&body=${encodeURIComponent(body)}`;
  location.href = `mailto:${encodeURIComponent(to)}${q}`;
  if (!to) toast('Für diese Person ist keine E-Mail hinterlegt. Bitte im Mail ergänzen.');
}
const gsAlle = () => { const s = S(); return (s.gutscheine ||= []).filter(g => g.setId !== SG_SET).sort((a, b) => String(b.erstelltAm).localeCompare(String(a.erstelltAm))); };
function gsBudgetHTML(){
  const f = $('#gsForm'); if (!f) return '';
  const tid = f.querySelector('[name=teamId]')?.value, b = num(f.querySelector('[name=betrag]')?.value);
  if (!tid) return '<span class="muted">Trainer und Team wählen, dann siehst du das Ausstattungsbudget.</span>';
  const {s, budget, ist} = matBudgetInfo(tid, GS_POS, heuteISO()), rest = budget - ist - b;
  return `<b>${esc(tname(tid))}</b> · Ausstattung ${esc(s.name)}: Budget <b>${chf0(budget)}</b> · bereits vergeben ${chf0(ist)}${b ? ` · dieser Gutschein ${chf0(b)}` : ''} · <span class="${rest < 0 ? 'neg' : 'pos'}"><b>${rest < 0 ? 'überschritten um ' + chf0(-rest) : 'verfügbar ' + chf0(rest)}</b></span>`;
}
const gsTeamsVon = (s, pid) => [...new Set(s.zuordnungen.filter(z => z.personId === pid).map(z => z.teamId))].filter(t => idx.t[t]);
V.ausstattung = () => {
  if (!spLeitung()) return pageTop('Trainer-Ausstattung', false) + '<div class="card empty">Nur für Sportchef und Admin.</div>';
  const s = S(), gs = gsAlle(), sets = (D.ausSets || []).filter(x => x.id !== SG_SET), aktiv = sets.filter(x => x.aktiv !== false), adm = src?.kind !== 'sb' || istAdmin();
  const n = st => gs.filter(g => gsStatus(g) === st), sum = l => l.reduce((a, g) => a + gsBelastung(g), 0);
  const leute = [...new Set(s.zuordnungen.filter(z => z.personId).map(z => z.personId))].map(id => idx.p[id]).filter(Boolean).sort((a, b) => pnameRev(a).localeCompare(pnameRev(b), 'de'));
  const pid = ui.gsP && leute.some(p => p.id === ui.gsP) ? ui.gsP : '', tms = pid ? gsTeamsVon(s, pid) : [];
  const set0 = gsSet(ui.gsSet) || aktiv[0];
  const kpis = `<div class="kpis"><div class="kpi"><div class="l">Versendet, offen</div><div class="v">${n('versendet').length}</div><div class="s">${chf0(sum(n('versendet')))} reserviert</div></div><div class="kpi"><div class="l">Eingelöst</div><div class="v">${n('eingeloest').length}</div><div class="s">${chf0(sum(n('eingeloest')))}</div></div><div class="kpi"><div class="l">Storniert / abgelaufen</div><div class="v">${n('storniert').length + n('abgelaufen').length}</div></div>
    <div class="kpi"><div class="l">Shop-E-Mail</div><div class="v" style="font-size:15px">${adm ? `<input type="email" data-shopmail value="${esc(gsShopMail())}" style="width:100%">` : esc(gsShopMail())}</div><div class="s">bekommt jede Gutschein-Mail in Kopie</div></div></div>`;
  const form = `<div class="card"><h2>Gutschein bereitstellen <small>Set einem Trainer zuweisen, Kosten auf «Ausstattung» des Teams</small></h2>
    ${aktiv.length ? `<div id="gsForm"><div class="toolbar" style="flex-wrap:wrap"><select name="setId" data-gsf aria-label="Set">${aktiv.map(x => `<option value="${x.id}" ${set0?.id === x.id ? 'selected' : ''}>${esc(x.name)} · CHF ${chf0(x.betrag)}</option>`).join('')}</select>
      <select name="personId" data-gsf aria-label="Trainer"><option value="">Trainer wählen …</option>${leute.map(p => `<option value="${p.id}" ${pid === p.id ? 'selected' : ''}>${esc(pname(p))}</option>`).join('')}</select>
      <select name="teamId" data-gsf aria-label="Team">${tms.length ? tms.map(t => `<option value="${t}" ${ui.gsT === t ? 'selected' : ''}>${esc(tname(t))}</option>`).join('') : '<option value="">Team</option>'}</select>
      <input name="betrag" type="number" step="0.05" data-gsf value="${esc(ui.gsB ?? set0?.betrag ?? '')}" aria-label="Betrag" style="width:110px"><button class="btn pri" data-act="gsErstellen">Gutschein erstellen</button></div>
      <div id="gsBud" class="notice" style="margin-top:10px">${pid && tms.length ? '' : '<span class="muted">Trainer und Team wählen, dann siehst du das Ausstattungsbudget.</span>'}</div>
      <p class="hint">Nach dem Erstellen geht die Mail mit dem Gutschein als PDF direkt an den Trainer, der Shop in Kopie. Gültig bis ${esc(gsDatum(gsBis(s.id)))}.</p></div>` : '<p class="empty">Zuerst ein Set erfassen.</p>'}</div>`;
  const setCard = `<div class="card"><h2>Sets <small>${sets.length}</small></h2><div class="toolbar"><span class="sp"></span><button class="btn" data-act="gsSetEdit">+ Set</button></div>${table('gss', [
      {key: 'n', label: 'Set', v: r => r.name, h: r => `<b>${esc(r.name)}</b>${r.aktiv === false ? ' <span class="tag">inaktiv</span>' : ''}`},
      {key: 'i', label: 'Inhalt', v: r => r.inhalt || ''},
      {key: 'b', label: 'CHF', n: 1, v: r => num(r.betrag), h: r => chf0(r.betrag)},
      {key: 'l', label: 'Shop', v: r => r.link || '', h: r => r.link ? `<a href="${esc(/^https?:\/\//.test(r.link) ? r.link : 'https://' + r.link)}" target="_blank" rel="noopener">Link öffnen</a>` : '<span class="muted">–</span>'},
      {key: 'e', label: '', v: () => '', h: r => `<button class="btn sm" data-act="gsSetEdit" data-id="${r.id}">bearbeiten</button>${adm ? ` <button class="btn sm" data-act="gsSetDel" data-id="${r.id}" title="Set löschen">🗑</button>` : ''}`}], sets)}</div>`;
  const liste = `<div class="card"><h2>Gutscheine ${esc(s.name)} <small>${gs.length}</small></h2>${table('gsl', [
      {key: 'd', label: 'Erstellt', v: r => r.erstelltAm, h: r => esc(gsDatum(r.erstelltAm))},
      {key: 'p', label: 'Trainer', v: r => pnameRev(idx.p[r.personId])},
      {key: 't', label: 'Team', v: r => tname(r.teamId)},
      {key: 's', label: 'Set', v: r => gsSet(r.setId)?.name || ''},
      {key: 'c', label: 'Code', v: r => r.code, h: r => `<code>${esc(r.code)}</code>`},
      {key: 'b', label: 'CHF', n: 1, v: r => num(r.betrag), h: r => chf0(r.betrag) + (gsStatus(r) === 'eingeloest' && isSet(r.betragEff) && num(r.betragEff) !== num(r.betrag) ? ` <span class="muted">(eff. ${chf0(r.betragEff)})</span>` : '')},
      {key: 'st', label: 'Status', v: r => gsStatus(r), h: r => `<span class="tag ${GS_STATUS[gsStatus(r)][1]}">${GS_STATUS[gsStatus(r)][0]}</span>${r.eingeloestAm ? ` <span class="hint">${esc(String(r.eingeloestAm).slice(0, 10))}</span>` : ''}`},
      {key: 'a', label: '', v: () => '', h: r => `<span style="white-space:nowrap"><button class="btn sm" data-act="gsZeigen" data-id="${r.id}">Gutschein</button> <button class="btn sm" data-act="gsMailAct" data-id="${r.id}" title="${esc(r.notiz || 'Mail mit PDF an Trainer, Shop in CC')}">${/^Mail gesendet/.test(r.notiz || '') ? '✉ nochmals' : '✉ senden'}</button>${gsStatus(r) === 'versendet' ? ` <button class="btn sm" data-act="gsEinl" data-id="${r.id}">eingelöst</button> <button class="btn sm" data-act="gsStorno" data-id="${r.id}">stornieren</button>` : ''}${adm ? ` <button class="btn sm" data-act="gsDel" data-id="${r.id}" title="Gutschein löschen">🗑</button>` : ''}</span>`}], gs)}</div>`;
  return pageTop('Trainer-Ausstattung', true) + kpis + form + liste + setCard;
};
/* ---------- Schuhgeld als Gutschein für Spieler (ab Saison 2027/28, supabase/schuhgeld.sql) ----------
   Der Sportchef legt pro Spieler den Betrag fest. Code, PDF, Mail mit Shop in Kopie und Einlösen laufen wie bei der Trainer-Ausstattung.
   Spieler kommen aus «mitglieder» (appTeams). Belastet wird die Position «schuhgeld», höchstens bis zum Budget. Eingaben liegen bis zum Erstellen in ui.sgE. */
const sgTeams = s => D.teams.filter(t => scOk(t.id) && num((s.teamBudget[t.id] || {})[SG_POS]) > 0);
const sgListe = (s, tid) => (s.gutscheine || []).filter(g => g.setId === SG_SET && g.teamId === tid);
const sgAktiv = (s, tid, cc) => sgListe(s, tid).find(g => String(g.mitgliedId) === String(cc) && ['versendet', 'eingeloest'].includes(gsStatus(g)));
const sgKey = (s, tid, cc) => `${s.id}|${tid}|${cc}`;
/* E-Mail: Eingabe, sonst die vom letzten Gutschein dieser Person (auch aus einer früheren Saison) */
const sgMail = (s, tid, cc) => ui.sgE?.[sgKey(s, tid, cc)]?.mail ?? D.saisons.flatMap(x => x.gutscheine || []).filter(g => g.setId === SG_SET && String(g.mitgliedId) === String(cc) && g.mail).sort((a, b) => String(b.erstelltAm).localeCompare(String(a.erstelltAm)))[0]?.mail ?? '';
const sgBetrag = (s, tid, cc) => num(ui.sgE?.[sgKey(s, tid, cc)]?.betrag);
const sgNeue = (s, tid) => (ui.sgRows?.[tid] || []).filter(m => !sgAktiv(s, tid, m.ccId) && sgBetrag(s, tid, m.ccId) > 0);
function sgStand(s, tid){
  const budget = num((s.teamBudget[tid] || {})[SG_POS]), weg = sgListe(s, tid).reduce((a, g) => a + gsBelastung(g), 0), neu = sgNeue(s, tid), plan = neu.reduce((a, m) => a + sgBetrag(s, tid, m.ccId), 0);
  return {budget, weg: vbR2(weg), neu, plan: vbR2(plan), frei: vbR2(budget - weg - plan)};
}
async function sgLaden(tid){
  if (ui.sgLaedt === tid) return; ui.sgLaedt = tid; ui.sgFehler = '';
  try { const r = src?.kind === 'sb' ? await sb(`mitglieder?select=ccId,nachname,vorname,appTeams&spieler=is.true&aktiv=is.true&appTeams=cs.{${encodeURIComponent(tid)}}&order=nachname,vorname`) : [];
    (ui.sgRows ||= {})[tid] = r.filter(m => (m.appTeams || []).includes(tid)); } catch(e){ ui.sgFehler = e.message; (ui.sgRows ||= {})[tid] = []; }
  ui.sgLaedt = ''; if (ui.view === 'schuhgeld') render();
}
const sgKpis = (s, t, st) => { const l = sgListe(s, t.id), ein = l.filter(g => gsStatus(g) === 'eingeloest'), off = l.filter(g => gsStatus(g) === 'versendet');
  return `<div class="kpi"><div class="l">Budget Schuhgeld</div><div class="v">${chf0(st.budget)}</div><div class="s">${esc(t.name)}, ${esc(s.name)}</div></div>
    <div class="kpi"><div class="l">Vergeben</div><div class="v">${chf0(st.weg)}</div><div class="s">${off.length} offen, ${ein.length} eingelöst</div></div>
    <div class="kpi"><div class="l">Neu eingetragen</div><div class="v">${chf0(st.plan)}</div><div class="s">${st.neu.length} Spieler</div></div>
    <div class="kpi"><div class="l">Noch frei</div><div class="v ${st.frei < 0 ? 'neg' : 'pos'}">${chf0(st.frei)}</div><div class="s">${st.frei < 0 ? 'über dem Budget, bitte kürzen' : 'vom Budget'}</div></div>`; };
const sgKnopf = st => { const ok = st.neu.length && st.frei >= 0; return `<button class="btn ${ok ? 'pri' : ''}" data-act="sgErstellen" ${ok ? '' : 'disabled style="opacity:.55"'}>${!st.neu.length ? 'Gutscheine' : st.neu.length === 1 ? '1 Gutschein' : `${st.neu.length} Gutscheine`} erstellen</button>`; };
V.schuhgeld = () => {
  if (!spLeitung()) return pageTop('Schuhgeld', false) + '<div class="card empty">Nur für Sportchef und Admin.</div>';
  const s = S(), top = pageTop('Schuhgeld', true);
  if (!tkNeu(s)) return top + '<div class="card empty">Das Schuhgeld läuft ab Saison 2027/28 als Gutschein. Wähle oben rechts die Saison.</div>';
  const teams = sgTeams(s); if (!teams.length) return top + '<div class="card empty">In dieser Saison hat kein Team ein Budget «Schuhgeld». Du trägst es in der Budget-Matrix unter «Zusatzleistungen» ein.</div>';
  const t = teams.find(x => x.id === ui.sgTeam) || teams[0], rows = ui.sgRows?.[t.id]; ui.sgTeam = t.id;
  if (!rows) { sgLaden(t.id); return top + '<div class="card"><p class="muted">Lade Spieler …</p></div>'; }
  const st = sgStand(s, t.id), adm = src?.kind !== 'sb' || istAdmin(), da = new Set(rows.map(m => String(m.ccId)));
  /* Wer einen Gutschein hat, aber nicht mehr im Team ist, bleibt in der Liste */
  const alle = rows.concat([...new Map(sgListe(s, t.id).filter(g => !da.has(String(g.mitgliedId))).map(g => [g.mitgliedId, {ccId: g.mitgliedId, nachname: g.empfaenger, vorname: '', weg: 1}])).values()]);
  const zeile = m => { const g = sgAktiv(s, t.id, m.ccId) || sgListe(s, t.id).filter(x => String(x.mitgliedId) === String(m.ccId)).pop(), a = g && ['versendet', 'eingeloest'].includes(gsStatus(g)), gs = g && gsStatus(g), n = `${m.vorname} ${m.nachname}`.trim();
    return `<tr><td><b>${esc(m.nachname)}</b> ${esc(m.vorname)}${m.weg ? ' <span class="hint">nicht mehr im Team</span>' : ''}</td>
      <td class="n">${a ? chf0(g.betrag) : m.weg ? '' : `<input type="number" min="0" step="5" inputmode="decimal" data-sg="betrag" data-id="${esc(m.ccId)}" value="${esc(ui.sgE?.[sgKey(s, t.id, m.ccId)]?.betrag ?? '')}" aria-label="Betrag für ${esc(n)}" style="width:100px;text-align:right">`}</td>
      <td>${a ? esc(g.mail || '–') : m.weg ? '' : `<input type="email" data-sg="mail" data-id="${esc(m.ccId)}" value="${esc(sgMail(s, t.id, m.ccId))}" placeholder="E-Mail" aria-label="E-Mail von ${esc(n)}" style="width:100%;min-width:190px">`}</td>
      <td>${g ? `<span class="tag ${gs === 'versendet' && !/^Mail gesendet/.test(g.notiz || '') ? 'eins' : GS_STATUS[gs][1]}">${gs === 'versendet' && !/^Mail gesendet/.test(g.notiz || '') ? 'erstellt' : GS_STATUS[gs][0]}</span>${gs === 'eingeloest' && isSet(g.betragEff) && num(g.betragEff) !== num(g.betrag) ? ` <span class="hint">Rechnung ${chf0(g.betragEff)}</span>` : ''}` : ''}</td>
      <td style="text-align:right">${a ? `<span style="white-space:nowrap"><button class="btn sm" data-act="gsZeigen" data-id="${g.id}">Gutschein</button>${gs === 'versendet' ? ` <button class="btn sm" data-act="sgSenden" data-id="${g.id}" title="${esc(g.notiz || 'Mail mit PDF, Shop in CC')}">${/^Mail gesendet/.test(g.notiz || '') ? '✉ nochmals' : '✉ senden'}</button> <button class="btn sm" data-act="sgTeilen" data-id="${g.id}">Teilen</button> <button class="btn sm" data-act="gsEinl" data-id="${g.id}">eingelöst</button> <button class="btn sm" data-act="gsStorno" data-id="${g.id}">stornieren</button>` : ''}${adm ? ` <button class="btn sm" data-act="gsDel" data-id="${g.id}" title="Gutschein löschen" aria-label="Gutschein löschen">🗑</button>` : ''}</span>` : ''}</td></tr>`; };
  return top + `<div class="kpis" id="sgKpi">${sgKpis(s, t, st)}</div>
    <div class="card"><h2>Schuhgeld ${esc(t.name)} <small>${rows.length} Spieler</small></h2>
    <div class="toolbar" style="flex-wrap:wrap">${teams.length > 1 ? `<select data-sgteam aria-label="Team">${teams.map(x => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}
      <label>Gleicher Betrag für alle <input type="number" min="0" step="5" id="sgAlle" style="width:100px"></label><button class="btn" data-act="sgAlle">Übernehmen</button><span class="sp"></span><button class="btn" data-act="gsSetEdit" data-id="${SG_SET}">Text und Shop-Link</button><span id="sgBtn">${sgKnopf(st)}</span></div>
    ${ui.sgFehler ? `<div class="notice">Die Spieler konnten nicht geladen werden: ${esc(ui.sgFehler)}</div>` : !alle.length ? '<p class="empty">Keine aktiven Spieler in diesem Team. Die Liste kommt aus «Mitglieder».</p>' : `<div class="tw" style="max-height:none"><table><thead><tr><th class="ns">Spieler</th><th class="ns n">CHF</th><th class="ns">E-Mail</th><th class="ns">Status</th><th class="ns"></th></tr></thead><tbody>${alle.map(zeile).join('')}</tbody></table></div>`}
    <p class="hint">Trag pro Spieler den Betrag ein. Wer keinen Betrag hat, bekommt keinen Gutschein. Mit E-Mail geht der Gutschein als PDF direkt an den Spieler, der Shop in Kopie. Ohne E-Mail gibst du ihn mit «Teilen» weiter. Gültig bis ${esc(gsDatum(gsBis(s.id)))}.</p></div>`;
};
async function sgPdf64(g){ try { const b = await gsPDF(g); return await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.readAsDataURL(b); }); } catch(e){ return ''; } }
const SG_ACTS = {
  sgAlle: () => { const s = S(), tid = ui.sgTeam, b = num($('#sgAlle').value); if (!(b > 0)) return toast('Betrag eingeben');
    (ui.sgRows?.[tid] || []).forEach(m => { if (!sgAktiv(s, tid, m.ccId)) (ui.sgE ||= {})[sgKey(s, tid, m.ccId)] = {...ui.sgE?.[sgKey(s, tid, m.ccId)], betrag: b}; }); render(); },
  sgErstellen: async () => { const s = S(), tid = ui.sgTeam, st = sgStand(s, tid);
    if (src?.vorschau) return toast('In der Vorschau wird nichts erstellt');
    if (!st.neu.length) return toast('Zuerst Beträge eintragen'); if (st.frei < 0) return toast(`Das Budget reicht nicht, es fehlen CHF ${chf0(-st.frei)}`);
    const falsch = st.neu.filter(m => { const x = String(sgMail(s, tid, m.ccId)).trim(); return x && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(x); });
    if (falsch.length) return toast(`E-Mail prüfen: ${falsch.map(m => `${m.vorname} ${m.nachname}`).join(', ')}`);
    const mit = st.neu.filter(m => String(sgMail(s, tid, m.ccId)).trim()).length;
    if (!await frage(`${st.neu.length === 1 ? '1 Gutschein' : st.neu.length + ' Gutscheine'} über total CHF ${chf0(st.plan)} für ${tname(tid)} erstellen? ${mit ? `${mit} gehen sofort per Mail raus, der Shop in Kopie.` : 'Es ist keine E-Mail eingetragen, du gibst sie mit «Teilen» weiter.'}`, 'Erstellen')) return;
    const neu = st.neu.map(m => { const g = {id: uid('g'), code: gsCode({ccId: m.ccId, id: m.ccId}), personId: '', teamId: tid, setId: SG_SET, betrag: sgBetrag(s, tid, m.ccId), betragEff: '', status: 'versendet', gueltigBis: gsBis(s.id), erstelltAm: new Date().toISOString().slice(0, 16).replace('T', ' '), erstelltVon: src?.user || '', eingeloestAm: '', eingeloestVon: '', notiz: '',
      mitgliedId: String(m.ccId), empfaenger: `${m.vorname} ${m.nachname}`.trim(), mail: String(sgMail(s, tid, m.ccId)).trim()}; (s.gutscheine ||= []).push(g); return g; });
    neu.forEach(g => { delete ui.sgE[sgKey(s, tid, g.mitgliedId)]; });
    persist(); render(); toast(`${neu.length === 1 ? '1 Gutschein' : neu.length + ' Gutscheine'} erstellt`);
    clearTimeout(saveTimer); for (let i = 0; i < 40 && (saving || dirty); i++) { if (!saving) await saveAll(); else await new Promise(r => setTimeout(r, 250)); }
    if (conflict || dirty) return toast('Gutscheine noch nicht gespeichert, es ging keine Mail raus');
    const senden = neu.filter(g => g.mail); if (!senden.length || src?.kind !== 'sb') return;
    const fehler = []; for (const g of senden) { const j = await mailSenden('gutschein', {code: g.code, pdf: await sgPdf64(g), absender: pname(idx.p[src.personId]) || src.user}).catch(e => ({error: e.message})); if (!j.ok) fehler.push(`${g.empfaenger}: ${j.error || 'unbekannter Fehler'}`); }
    setTimeout(sbCheckRemote, 400);
    if (fehler.length) dialog('Nicht alle Mails verschickt', `<p>Die Gutscheine sind erstellt. Diese Mails gingen nicht raus:</p><ul>${fehler.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="hint">In der Liste kannst du sie mit «✉ senden» nochmals schicken oder mit «Teilen» weitergeben.</p>`, '<button class="btn pri" value="cancel">Schliessen</button>');
    else toast(`${senden.length === 1 ? '1 Mail' : senden.length + ' Mails'} verschickt, Shop in Kopie`); },
  sgSenden: id => { const g = S().gutscheine.find(x => x.id === id); if (!g) return; if (g.mail) return gsSenden(g);
    dialog('E-Mail des Spielers', `<div class="form">${ff('mail', `E-Mail von ${g.empfaenger}`, '', 'email', 'full')}</div>`, '<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Senden</button>', (rv, v) => {
      if (rv !== 'ok') return; const m = String(v.mail || '').trim(); if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(m)) return toast('Bitte eine gültige E-Mail eingeben');
      g.mail = m; persist(); render(); (async () => { clearTimeout(saveTimer); for (let i = 0; i < 40 && (saving || dirty); i++) { if (!saving) await saveAll(); else await new Promise(r => setTimeout(r, 250)); } if (!conflict && !dirty) gsSenden(g); })(); }); },
  sgTeilen: async id => { const g = S().gutscheine.find(x => x.id === id); if (!g) return;
    let b; try { b = await gsPDF(g); } catch(e){ return toast(e.message); }
    const datei = new File([b], `Gutschein_${g.code}.pdf`, {type: 'application/pdf'});
    if (navigator.canShare?.({files: [datei]})) { try { await navigator.share({files: [datei], title: gsTitel(g)}); return; } catch(e){ if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = datei.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('PDF heruntergeladen, du kannst es im Chat anhängen'); },
};
document.addEventListener('input', e => { const el = e.target; if (!el.dataset?.sg) return; const s = S(), tid = ui.sgTeam, k = sgKey(s, tid, el.dataset.id);
  (ui.sgE ||= {})[k] = {...ui.sgE[k], [el.dataset.sg]: el.value}; const st = sgStand(s, tid); $('#sgKpi').innerHTML = sgKpis(s, idx.t[tid], st); $('#sgBtn').innerHTML = sgKnopf(st); });
document.addEventListener('change', e => { if (e.target.dataset?.sgteam === undefined) return; ui.sgTeam = e.target.value; render(); });
/* ---------- Gutschein für eine Konsumation im Beizli (supabase/konsumation.sql, Seite beizli.html) ----------
   Gebunden an Spieler und Heimspieltag: Trainer oder Sportchef geben pro Heimspiel das Aufgebot frei. Jeder Spieler hat einen festen QR-Code, der nur an diesen Tagen einmal gilt und danach verfällt.
   Belastet wird die Position «Verpflegung», und zwar nur, was eingelöst wurde. Alles läuft über die Funktionen kg_*, dort stehen Rechte und Budgetgrenze. */
const kgHat = (s, tid) => num((s?.teamBudget?.[tid] || {}).verpflegung) > 0;
const kgLink = code => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}beizli.html?c=${encodeURIComponent(code)}`;
function kgLaden(s, neu){
  if (src?.kind !== 'sb' || ['shop', 'medien'].includes(rolle())) return Promise.resolve(); const c = ui.kg ||= {}; if (c.src !== src) { Object.keys(c).forEach(k => delete c[k]); Object.defineProperty(c, 'src', {value: src, configurable: true, writable: true}); }
  return !neu && c[s.id]?.p || (c[s.id] = {tage: c[s.id]?.tage || [], p: sbRpc('kg_stand', {p_saison: s.id}).catch(() => null).then(r => { Object.assign(c[s.id], r || {}, {ok: !!r}); if (r?.tage?.length) setTimeout(render, 0); })}).p;
}
/* Eingelöste Konsumationen als Ist, eine Zeile pro Spieltag */
function kgTeamIst(s, tid, hj){
  if (!kgHat(s, tid)) return []; if (src?.kind === 'sb' && (!ui.kg?.[s.id] || ui.kg.src !== src)) kgLaden(s);
  return (ui.kg?.[s.id]?.tage || []).filter(x => x.teamId === tid && num(x.chf) > 0).map(x => ({id: 'kg' + x.datum, datum: x.datum, halbjahr: matSaisonHJ(x.datum)[1], positionId: 'verpflegung', betrag: num(x.chf), text: `Beizli: ${x.ein} ${x.ein === 1 ? 'Konsumation' : 'Konsumationen'}, ${x.gegner || ''}`, gs: 1})).filter(x => !hj || x.halbjahr === hj);
}
const kgTeams = s => (src?.kind === 'sb' && istTrainer() ? [trTeam(s)].filter(Boolean) : D.teams.filter(t => scOk(t.id))).filter(t => kgHat(s, t.id));
const kgDarf = () => !readOnly() && (istAdmin() || rolle() === 'sportchef' || istTrainer());
const kgTag = d => new Date(d + 'T12:00').toLocaleDateString('de-CH', {weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric'});
async function kgTeamLaden(s, tid, neu){
  const k = s.id + '|' + tid, c = ui.kgT ||= {}; if (c[k]?.laedt || c[k] && !neu) return; c[k] = {...c[k], laedt: true};
  const [r, plan] = await Promise.all([sbRpc('kg_team', {p_team: tid, p_saison: s.id}).catch(e => ({fehler: e.message})), c[k].plan || fcfAuf.spielplan(tid)]);
  c[k] = {...r, plan}; if (ui.view === 'konsum') render();
}
const kgSpiele = (s, tid, d) => { const h = heuteISO(), m = new Map(); (d.plan || []).filter(x => x.heim && x.art !== 'test' && x.d >= h && bkSaison(x.d) === s.id).forEach(x => m.set(x.d, {datum: x.d, zeit: x.z, gegner: x.g}));
  (ui.kg?.[s.id]?.tage || []).filter(x => x.teamId === tid).forEach(x => m.set(x.datum, {...m.get(x.datum), ...x})); return [...m.values()].sort((a, b) => a.datum.localeCompare(b.datum)); };
V.konsum = () => {
  const s = S(), top = pageTop('Gutschein Beizli', true), tr = src?.kind === 'sb' && istTrainer();
  if (src?.kind !== 'sb') return top + '<div class="card empty">Nur mit Anmeldung verfügbar.</div>';
  const teams = kgTeams(s); if (!teams.length) return top + '<div class="card empty">In dieser Saison hat kein Team ein Budget «Verpflegung».</div>';
  const t = teams.find(x => x.id === ui.kgTeam) || teams[0]; ui.kgTeam = t.id; const g = ui.kg?.[s.id], d = ui.kgT?.[s.id + '|' + t.id];
  if (!g?.p || ui.kg.src !== src) kgLaden(s).then(render); if (!d) kgTeamLaden(s, t.id);
  if (!g || !d || d.laedt && !d.spieler || g.ok === undefined) return top + '<div class="card"><p class="muted">Lade Heimspiele …</p></div>';
  if (!g.ok || d.fehler) return top + `<div class="notice">Die Gutscheine konnten nicht geladen werden. ${esc(d.fehler || '')}</div>`;
  const darf = kgDarf(), lt = darf && !tr, mx = num(g.max), h = heuteISO(), sp = kgSpiele(s, t.id, d), tage = g.tage.filter(x => x.teamId === t.id), bud = num((s.teamBudget[t.id] || {}).verpflegung);
  const ein = tage.reduce((a, x) => a + num(x.chf), 0), off = tage.reduce((a, x) => a + num(x.offen), 0), spes = (s.ausgaben || []).filter(x => x.teamId === t.id && x.positionId === 'verpflegung').reduce((a, x) => a + num(x.betrag), 0), frei = vbR2(bud - ein - off - spes);
  const kpi = (l, v, sub, c = '') => `<div class="kpi"><div class="l">${l}</div><div class="v ${c}">${v}</div><div class="s">${sub}</div></div>`;
  const zeile = x => { const vorbei = x.datum < h, auf = d.aufgebot.filter(a => a.datum === x.datum), wahl = ui.kgSpiel === x.datum && darf && !vorbei;
    const letzt = [...d.aufgebot].reverse().find(a => a.datum < x.datum)?.datum, vor = new Set((auf.length ? auf : d.aufgebot.filter(a => a.datum === letzt)).map(a => a.id)), n = auf.length;
    return `<div class="kgz"><div><b>${esc(kgTag(x.datum))}</b>${x.zeit ? ` <span class="muted">${esc(x.zeit)}</span>` : ''}<br>gegen ${esc(x.gegner || '–')}</div><div>${n ? `<span class="tag ${vorbei ? 'pau' : 'eins'}">${vorbei ? `${x.ein} von ${n} eingelöst` : `${n} freigegeben${x.ein ? `, ${x.ein} eingelöst` : ''}`}</span>${vorbei && n > x.ein ? ` <span class="hint">${n - x.ein} verfallen</span>` : ''}` : '<span class="muted">noch nicht freigegeben</span>'}${num(x.chf) ? ` <b style="white-space:nowrap">CHF ${chf(x.chf)}</b>` : ''}</div>${darf && !vorbei ? `<button class="btn sm ${n || wahl ? '' : 'pri'}" data-act="kgWahl" data-id="${x.datum}">${wahl ? 'schliessen' : n ? 'ändern' : 'Aufgebot wählen'}</button>` : '<span></span>'}</div>` +
      (wahl ? `<div id="kgForm" data-datum="${x.datum}" data-gegner="${esc(x.gegner || '')}" data-zeit="${esc(x.zeit || '')}"><p class="hint" style="margin:4px 0 10px">${n ? '' : letzt ? 'Das letzte Aufgebot ist vorausgewählt. ' : ''}Wer angekreuzt ist, bekommt an diesem Tag eine Konsumation bis CHF ${chf(mx)}.</p><div class="kgsp">${d.spieler.map(p => { const e = auf.find(a => a.id === p.id && a.betrag != null); return `<label><input type="checkbox" value="${esc(p.id)}" ${vor.has(p.id) ? 'checked' : ''} ${e ? 'disabled' : ''}> ${esc(p.vn)} ${esc(p.nn)}${e ? ' <span class="hint">eingelöst</span>' : ''}</label>`; }).join('')}</div><div class="toolbar" style="margin-top:12px"><button class="btn sm" data-act="kgAlle">Alle</button><button class="btn sm" data-act="kgAlle" data-id="0">Keine</button><span class="sp"></span><button class="btn pri" data-act="kgFrei">Freigeben</button></div></div>` : ''); };
  const komm = sp.filter(x => x.datum >= h), alt = sp.filter(x => x.datum < h).reverse(), tab = l => l.map(zeile).join('');
  const mitM = d.spieler.filter(p => p.mail && !p.gesendet).length;
  const monate = !tr ? [...g.tage.filter(x => x.ein && scOk(x.teamId)).reduce((m, x) => { const k = x.datum.slice(0, 7) + '|' + x.teamId, o = m.get(k) || {m: x.datum.slice(0, 7), t: x.teamId, n: 0, b: 0}; o.n += x.ein; o.b += num(x.chf); return m.set(k, o); }, new Map()).values()] : [];
  return top + `${teams.length > 1 ? `<div class="toolbar"><select data-kgteam aria-label="Team">${teams.map(x => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}
    <div class="kpis">${kpi('Budget Verpflegung', chf0(bud), `${esc(t.name)}`)}${kpi('Eingelöst', chf0(ein), `${tage.reduce((a, x) => a + x.ein, 0)} Konsumationen${spes ? `, dazu ${chf0(spes)} Spesen` : ''}`)}${kpi('Freigegeben, offen', chf0(off), 'kommende Heimspiele')}${kpi('Noch frei', chf0(frei), mx ? `reicht für ${Math.max(0, Math.floor(frei / mx))} Konsumationen` : '', frei < 0 ? 'neg' : 'pos')}</div>
    <div class="card"><h2>Heimspiele <small>eine Konsumation pro Spieler bis CHF ${chf(mx)}</small></h2>${komm.length ? tab(komm) : '<p class="empty">Im Spielplan steht noch kein kommendes Heimspiel für diese Saison.</p>'}${alt.length ? `<details style="margin-top:12px"><summary>Vergangene Heimspiele (${alt.length})</summary>${tab(alt)}</details>` : ''}
    <p class="hint">Gib vor dem Spiel das Aufgebot frei. Der Gutschein gilt nur an diesem Tag. Was nicht eingelöst wird, verfällt und kostet nichts.</p></div>
    <div class="card"><h2>QR-Codes der Spieler <small>einmal schicken, gilt für jedes Heimspiel</small></h2>${lt && mitM ? `<div class="toolbar"><span class="sp"></span><button class="btn pri" data-act="kgMailAlle">✉ An ${mitM} mit E-Mail senden</button></div>` : ''}
    <div class="tw" style="max-height:none"><table><thead><tr><th class="ns">Spieler</th><th class="ns">E-Mail</th><th class="ns"></th></tr></thead><tbody>${d.spieler.map(p => `<tr><td><b>${esc(p.nn)}</b> ${esc(p.vn)}</td><td>${darf ? `<input type="email" data-kgmail="${esc(p.id)}" value="${esc(p.mail || '')}" placeholder="E-Mail" aria-label="E-Mail von ${esc(p.vn)} ${esc(p.nn)}" style="width:100%;min-width:190px">` : esc(p.mail || '–')}</td><td style="text-align:right;white-space:nowrap">${p.gesendet ? `<span class="hint" style="margin-right:8px">gesendet ${esc(new Date(p.gesendet).toLocaleDateString('de-CH'))}</span>` : ''}${p.code ? `<a class="btn sm" href="${esc(kgLink(p.code))}" target="_blank" rel="noopener" style="text-decoration:none">QR-Code</a> ` : ''}${darf ? `${lt && p.mail ? `<button class="btn sm" data-act="kgSenden" data-id="${esc(p.id)}">✉ ${p.gesendet ? 'nochmals' : 'senden'}</button> ` : ''}<button class="btn sm" data-act="kgTeilen" data-id="${esc(p.id)}">Teilen</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">Keine aktiven Spieler in diesem Team</td></tr>'}</tbody></table></div><p class="hint">Hat ein Spieler seinen Code nicht dabei, findet ihn das Beizli auch über den Namen.</p></div>
    ${lt ? `<div class="card"><h2>Beizli einrichten <small>gilt für alle Teams</small></h2><p>Das Beizli braucht kein Login. Schick ihm diesen Link, am besten als Lesezeichen auf das Handy an der Kasse. Wer den Link hat, kann einlösen, gib ihn also nur dem Beizli.</p><div class="toolbar" style="flex-wrap:wrap"><button class="btn pri" data-act="kgKasse">Link fürs Beizli teilen</button><button class="btn" data-act="kgNeuLink">Neuer Link</button><span class="sp"></span><label>Höchstbetrag pro Konsumation CHF <input type="number" id="kgMax" min="1" max="100" step="0.5" value="${mx}" style="width:90px"></label><button class="btn" data-act="kgMaxSetz">Speichern</button></div></div>` : ''}
    ${monate.length ? `<div class="card"><h2>Rechnung des Beizli prüfen <small>eingelöste Konsumationen pro Monat</small></h2><div class="tw" style="max-height:none"><table><thead><tr><th class="ns">Monat</th><th class="ns">Team</th><th class="ns n">Anzahl</th><th class="ns n">CHF</th></tr></thead><tbody>${monate.map(o => `<tr><td>${esc(new Date(o.m + '-15').toLocaleDateString('de-CH', {month: 'long', year: 'numeric'}))}</td><td>${esc(tname(o.t))}</td><td class="n">${o.n}</td><td class="n">${chf(o.b)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td></td><td class="n">${monate.reduce((a, o) => a + o.n, 0)}</td><td class="n">${chf(monate.reduce((a, o) => a + o.b, 0))}</td></tr></tfoot></table></div></div>` : ''}`;
};
const kgNeu = async () => { const s = S(); await Promise.all([kgLaden(s, true), kgTeamLaden(s, ui.kgTeam, true)]); render(); };
const kgD = () => ui.kgT?.[S().id + '|' + ui.kgTeam];
async function kgTun(f, ok){ if (src?.vorschau) return toast('In der Vorschau wird nichts gespeichert'); try { await f(); } catch(e){ return toast(e.message); } await kgNeu(); if (ok) toast(ok); return true; }
/* Den Code gibt es ab der ersten Freigabe oder beim ersten Teilen */
async function kgCode(p){ if (!p.code) { await sbRpc('kg_mail', {p_team: ui.kgTeam, p_mitglied: p.id, p_mail: p.mail || ''}); await kgTeamLaden(S(), ui.kgTeam, true); } return kgD().spieler.find(x => x.id === p.id)?.code; }
async function kgTeilen(titel, text, url){ if (navigator.share) { try { await navigator.share({title: titel, text, url}); return; } catch(e){ if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link kopiert, du kannst ihn im Chat einfügen'); } catch(e){ dialog(titel, `<p>${esc(text)}</p><p style="word-break:break-all"><b>${esc(url)}</b></p>`, '<button class="btn pri" value="cancel">Schliessen</button>'); } }
const KG_ACTS = {
  kgWahl: id => { ui.kgSpiel = ui.kgSpiel === id ? '' : id; render(); },
  kgAlle: id => { document.querySelectorAll('#kgForm input:not(:disabled)').forEach(x => { x.checked = id !== '0'; }); },
  kgFrei: async () => { const f = $('#kgForm'), ids = [...f.querySelectorAll('input:checked')].map(x => x.value), t = ui.kgTeam;
    if (await kgTun(() => sbRpc('kg_freigeben', {p_team: t, p_datum: f.dataset.datum, p_gegner: f.dataset.gegner, p_zeit: f.dataset.zeit, p_ids: ids}), ids.length ? `${ids.length} ${ids.length === 1 ? 'Gutschein' : 'Gutscheine'} freigegeben` : 'Freigabe entfernt')) { ui.kgSpiel = ''; render(); } },
  kgTeilen: async id => { const p = kgD().spieler.find(x => x.id === id); if (!p) return; if (!p.code && src?.vorschau) return toast('In der Vorschau wird nichts gespeichert'); let c; try { c = await kgCode(p); } catch(e){ return toast(e.message); }
    render(); kgTeilen('Gutschein Beizli', `Hallo ${p.vn}, das ist dein Gutschein für eine Konsumation im Beizli an jedem Heimspiel, bei dem du im Aufgebot bist:`, kgLink(c)); },
  kgSenden: id => kgMails([id]),
  kgMailAlle: () => kgMails(kgD().spieler.filter(p => p.mail && !p.gesendet).map(p => p.id)),
  kgKasse: () => kgTeilen('Gutscheine im Beizli einlösen', 'Seite fürs Beizli, um die Gutscheine der Spieler einzulösen. Bitte nicht weitergeben:', kgLink('').replace(/\?.*$/, '') + '#k=' + ui.kg[S().id].schluessel),
  kgNeuLink: async () => { if (await frage('Einen neuen Link fürs Beizli machen? Der alte Link gilt sofort nicht mehr, du musst dem Beizli den neuen schicken.', 'Neuer Link')) kgTun(() => sbRpc('kg_einstellen', {p_neuer_link: true}), 'Neuer Link ist bereit'); },
  kgMaxSetz: () => { const b = num($('#kgMax').value); if (!(b > 0 && b <= 100)) return toast('Betrag zwischen 1 und 100 wählen'); kgTun(() => sbRpc('kg_einstellen', {p_max: b}), 'Gespeichert, gilt für neue Freigaben'); },
};
async function kgMails(ids){
  if (src?.vorschau) return toast('In der Vorschau wird nichts verschickt'); if (!ids.length) return;
  if (ids.length > 1 && !await frage(`${ids.length} Spielern ihren QR-Code per Mail schicken?`, 'Senden')) return;
  const l = kgD().spieler, fehler = []; toast('Mails werden verschickt …');
  for (const id of ids) { const p = l.find(x => x.id === id), j = await mailSenden('konsumation', {mitglied: id, absender: pname(idx.p[src.personId]) || src.user}); if (!j.ok) fehler.push(`${p.vn} ${p.nn}: ${j.error || 'unbekannter Fehler'}`); }
  await kgNeu(); if (fehler.length) dialog('Nicht alle Mails verschickt', `<ul>${fehler.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`, '<button class="btn pri" value="cancel">Schliessen</button>'); else toast(ids.length === 1 ? 'Mail verschickt' : `${ids.length} Mails verschickt`);
}
document.addEventListener('change', async e => { const el = e.target; if (el.dataset?.kgteam !== undefined) { ui.kgTeam = el.value; ui.kgSpiel = ''; return render(); }
  if (!el.dataset?.kgmail) return; const p = kgD()?.spieler.find(x => x.id === el.dataset.kgmail); if (!p) return; if (src?.vorschau) return toast('In der Vorschau wird nichts gespeichert');
  try { await sbRpc('kg_mail', {p_team: ui.kgTeam, p_mitglied: p.id, p_mail: el.value.trim()}); p.mail = el.value.trim(); if (!p.code) await kgTeamLaden(S(), ui.kgTeam, true); toast('E-Mail gespeichert'); } catch(err){ toast(err.message); } });
/* Shop: Gutschein prüfen und als bezogen markieren (Rolle shop, auch Leitung) */
V.einloesen = () => {
  const r = ui.gsRes, st = r?.status;
  const det = !r ? '' : !r.gefunden ? `<div class="notice">Kein Gutschein mit dem Code <b>${esc(ui.gsCode || '')}</b> gefunden.</div>` : `<div class="card"><h2>${esc(r.set || 'Gutschein')} <small>${esc(r.code)}</small></h2>
    <div class="kpis"><div class="kpi"><div class="l">Status</div><div class="v"><span class="tag ${GS_STATUS[st]?.[1] || ''}" style="font-size:16px">${GS_STATUS[st]?.[0] || esc(st)}</span></div>${r.eingeloestAm ? `<div class="s">bezogen am ${esc(r.eingeloestAm)}${isSet(r.betragEff) ? `, CHF ${chf(r.betragEff)}` : ''}</div>` : ''}</div>
      <div class="kpi"><div class="l">Betrag maximal</div><div class="v">CHF ${chf(r.betrag)}</div></div><div class="kpi"><div class="l">Für</div><div class="v" style="font-size:18px">${esc(r.trainer || '')}</div><div class="s">${esc(r.team || '')}</div></div><div class="kpi"><div class="l">Gültig bis</div><div class="v" style="font-size:18px">${esc(gsDatum(r.gueltigBis))}</div></div></div>
    ${r.inhalt ? `<p><b>Inhalt:</b> ${esc(r.inhalt)}</p>` : ''}
    ${st === 'versendet' ? `<div class="toolbar" id="gsEinlForm" style="margin-top:10px;flex-wrap:wrap"><label>Bezogener Betrag CHF <input name="betrag" type="number" step="0.05" min="0" max="${num(r.betrag)}" value="${num(r.betrag)}" style="width:120px"></label><button class="btn pri" data-act="gsBezogen">Als bezogen markieren</button></div><p class="hint">Bitte den Namen prüfen. Der Gutschein gilt danach als eingelöst und kann nicht nochmals verwendet werden.</p>` : st === 'eingeloest' ? '<div class="notice">Dieser Gutschein wurde bereits eingelöst.</div>' : `<div class="notice">Dieser Gutschein ist ${esc(GS_STATUS[st]?.[0] || st)} und kann nicht eingelöst werden.</div>`}</div>`;
  return pageTop('Gutschein einlösen', false) + `<div class="card"><h2>Code prüfen <small>QR-Code scannen oder Code eingeben</small></h2><div class="toolbar" id="gsPruefForm"><input name="code" value="${esc(ui.gsCode || '')}" placeholder="FCF-…" style="flex:1;min-width:220px;font-family:ui-monospace,monospace;text-transform:uppercase" aria-label="Code"><button class="btn pri" data-act="gsPruefen">Prüfen</button></div></div>` + det;
};
async function gsPruefen(code){
  ui.gsCode = (code || '').trim().toUpperCase(); if (!ui.gsCode) return toast('Code eingeben');
  try { ui.gsRes = src?.kind === 'sb' ? await sbRpc('gutschein_pruefen', {p_code: ui.gsCode}) : gsLokalPruefen(ui.gsCode); } catch(e){ ui.gsRes = null; toast(e.message); }
  render();
}
function gsLokalPruefen(code){ const g = D.saisons.flatMap(s => s.gutscheine || []).find(x => x.code.toUpperCase() === code); if (!g) return {gefunden: false}; const set = gsSet(g.setId) || {}; return {gefunden: true, code: g.code, status: gsStatus(g), betrag: g.betrag, betragEff: g.betragEff, gueltigBis: g.gueltigBis, eingeloestAm: g.eingeloestAm, trainer: gsName(g), team: tname(g.teamId), set: set.name, inhalt: set.inhalt}; }
const LG_ACTS = {
  /* Person wählt selbst (Mein Bereich). In der Datenbank über die Funktion lohn_gutschein_waehlen, weil Trainer belege nicht direkt schreiben dürfen. */
  lgWaehlen: async (id, el) => { const s = S(), hj = el.dataset.hj, pid = src?.personId, mx = lgMax();
    const b = el.dataset.null ? 0 : Math.round(num($('#lgForm [name=betrag]')?.value) * 20) / 20;
    if (b < 0 || b > mx) return toast(`Betrag zwischen 0 und ${chf0(mx)} wählen`);
    if (src?.vorschau) return toast('In der Vorschau wird nichts gespeichert');
    if (src?.kind === 'sb') { try { await sbRpc('lohn_gutschein_waehlen', {p_saison: s.id, p_halbjahr: hj, p_betrag: b}); await openSource(src, true); toast(b ? `CHF ${chf(b)} als Gutschein gewählt` : 'Ganze Entschädigung wird ausbezahlt'); } catch(e){ toast(e.message); } return; }
    if (!pid) return; const bo = (s.belege[hj] ||= {})[pid] ||= {}; bo.gutschein = b || ''; persist(); render(); },
  /* Leitung erstellt den Gutschein (Code, PDF, Mail wie bei der Trainer-Ausstattung). Belastet nicht die Team-Position «Ausstattung». */
  lgErstellen: async (pid) => { const s = S(), hj = ui.hj, a = abrechnung(s, pid, hj), p = idx.p[pid];
    if (!(a.gutschein > 0)) return toast('Keine Gutschein-Wahl'); if (lgGutschein(s, pid, hj)) return toast('Gutschein ist schon erstellt');
    if (!await frage(`Gutschein über CHF ${chf(a.gutschein)} für ${pname(p)} (${HJk[hj]}) erstellen und per Mail schicken? Danach kann die Person ihre Wahl für dieses Halbjahr nicht mehr ändern.`, 'Erstellen')) return;
    const gsn = lgNeu(s, pid, hj); if (!gsn) return; persist(); render(); toast(`Gutschein ${gsn.code} erstellt`);
    clearTimeout(saveTimer); for (let i = 0; i < 40 && (saving || dirty); i++) { if (!saving) await saveAll(); else await new Promise(r => setTimeout(r, 250)); } if (!conflict) gsSenden(gsn); },
};
const GS_ACTS = {
  gsPruefen: () => gsPruefen($('#gsPruefForm [name=code]').value),
  gsBezogen: async () => { const b = num($('#gsEinlForm [name=betrag]').value);
    if (src?.vorschau) return toast('In der Vorschau wird nichts eingelöst');
    if (src?.kind === 'sb') { try { ui.gsRes = await sbRpc('gutschein_einloesen', {p_code: ui.gsCode, p_betrag: b}); toast('Als bezogen markiert'); if (spLeitung()) setTimeout(sbCheckRemote, 300); } catch(e){ toast(e.message); } render(); return; }
    const g = D.saisons.flatMap(s => s.gutscheine || []).find(x => x.code === ui.gsCode); if (g) { g.status = 'eingeloest'; g.betragEff = b; g.eingeloestAm = new Date().toISOString().slice(0, 16).replace('T', ' '); g.eingeloestVon = 'lokal'; persist(); } ui.gsRes = gsLokalPruefen(ui.gsCode); render(); },
  gsErstellen: () => { const f = $('#gsForm'), g = n => f.querySelector(`[name=${n}]`).value, s = S();
    const set = gsSet(g('setId')), pid = g('personId'), tid = g('teamId'), b = num(g('betrag'));
    if (!set) return toast('Set wählen'); if (!pid) return toast('Trainer wählen'); if (!tid) return toast('Diese Person hat in der Saison kein Team'); if (!(b > 0)) return toast('Betrag fehlt');
    const los = () => { const gsn = {id: uid('g'), code: gsCode(idx.p[pid]), personId: pid, teamId: tid, setId: set.id, betrag: b, betragEff: '', status: 'versendet', gueltigBis: gsBis(s.id), erstelltAm: new Date().toISOString().slice(0, 16).replace('T', ' '), erstelltVon: src?.user || '', eingeloestAm: '', eingeloestVon: '', notiz: ''};
      (s.gutscheine ||= []).push(gsn); ui.gsP = ''; ui.gsB = null; persist(); render(); toast(`Gutschein ${gsn.code} erstellt`);
      (async () => { clearTimeout(saveTimer); for (let i = 0; i < 40 && (saving || dirty); i++) { if (!saving) await saveAll(); else await new Promise(r => setTimeout(r, 250)); } if (!conflict) gsSenden(gsn); })(); };
    const bi = matBudgetInfo(tid, GS_POS, heuteISO());
    if (bi.ist + b > bi.budget) return dialog('Bitte bestätigen', `<p>Das Ausstattungsbudget von ${esc(tname(tid))} ist ${chf0(bi.budget)}. Bereits vergeben: ${chf0(bi.ist)}, mit diesem Gutschein total <b>${chf0(bi.ist + b)}</b>, also <b class="neg">${chf0(bi.ist + b - bi.budget)} über Budget</b>.</p><p class="hint">Trotzdem erstellen?</p>`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Trotzdem erstellen</button>', rv => { if (rv === 'ok') los(); });
    los(); },
  gsZeigen: id => { const g = S().gutscheine.find(x => x.id === id); if (g) gsPdfVorschau(g); },
  gsMailAct: id => { const g = S().gutscheine.find(x => x.id === id); if (g) gsSenden(g); },
  gsDel: id => { const s = S(), g = (s.gutscheine || []).find(x => x.id === id); if (!g || !(src?.kind !== 'sb' || istAdmin())) return;
    dialog('Gutschein löschen', `<p>Gutschein <b>${esc(g.code)}</b> für ${esc(gsName(g))} (CHF ${chf0(g.betrag)}, ${GS_STATUS[gsStatus(g)][0]}) endgültig löschen?</p><p class="hint">Die Belastung im Teambudget fällt weg und der Code ist ungültig. Das kann nicht rückgängig gemacht werden. Wenn der Gutschein nur nicht mehr gelten soll, ist «stornieren» besser, dann bleibt er dokumentiert.</p>`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Löschen</button>', rv => { if (rv !== 'ok') return; s.gutscheine = s.gutscheine.filter(x => x.id !== id); persist(); render(); toast('Gutschein gelöscht'); }); },
  gsSetDel: id => { const x = gsSet(id); if (!x || !(src?.kind !== 'sb' || istAdmin())) return; const n = D.saisons.reduce((a, s) => a + (s.gutscheine || []).filter(g => g.setId === id).length, 0);
    dialog('Set löschen', `<p>Set <b>${esc(x.name)}</b> löschen?</p>${n ? `<p class="hint">${n} Gutschein(e) verweisen auf dieses Set. Sie bleiben bestehen, zeigen aber keinen Set-Namen mehr. Alternative: Set auf inaktiv stellen.</p>` : ''}`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Löschen</button>', rv => { if (rv !== 'ok') return; D.ausSets = D.ausSets.filter(a => a.id !== id); persist(); render(); toast('Set gelöscht'); }); },
  gsStorno: id => { const g = S().gutscheine.find(x => x.id === id); if (!g) return; dialog('Gutschein stornieren', `<p>Gutschein <b>${esc(g.code)}</b> für ${esc(gsName(g))} stornieren? Die Belastung von CHF ${chf0(g.betrag)} fällt weg, der Code ist danach ungültig.</p>`, '<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Stornieren</button>', rv => { if (rv === 'ok') { g.status = 'storniert'; persist(); render(); } }); },
  gsEinl: id => { const g = S().gutscheine.find(x => x.id === id); if (!g) return; dialog('Als eingelöst markieren', `<div class="form">${ff('betragEff', 'Effektiver Betrag gemäss Rechnung (CHF)', g.betrag, 'number')}</div><p class="hint">Ist der Betrag kleiner, wird die Differenz im Teambudget wieder frei.</p>`, null, (rv, v) => { const b = num(v.betragEff); if (b < 0 || b > num(g.betrag)) return toast(`Betrag zwischen 0 und ${chf0(g.betrag)}`); g.status = 'eingeloest'; g.betragEff = b; g.eingeloestAm = new Date().toISOString().slice(0, 16).replace('T', ' '); g.eingeloestVon = src?.user || ''; persist(); render(); }); },
  gsSetEdit: id => { const x = id ? gsSet(id) : {id: uid('set'), name: '', inhalt: '', betrag: 200, link: '', aktiv: true};
    dialog(id === SG_SET ? 'Text und Shop-Link' : id ? 'Set bearbeiten' : 'Neues Set', `<div class="form">${ff('name', 'Name', x.name, 'text', 'w2')}${id === SG_SET ? '' : ff('betrag', 'Betrag CHF', x.betrag, 'number')}${ff('inhalt', id === SG_SET ? 'Inhalt, steht auf dem Gutschein' : 'Inhalt (z. B. Trainingsanzug, 2 Shirts, Tasche)', x.inhalt, 'text', 'full')}${ff('link', 'Link zum Shop', x.link, 'url', 'full')}${id === SG_SET ? '' : `<label><input type="checkbox" name="aktiv" ${x.aktiv !== false ? 'checked' : ''}> aktiv</label>`}</div>`, null, (rv, v) => {
      if (!v.name) return toast('Name fehlt'); Object.assign(x, {name: v.name, betrag: num(v.betrag), inhalt: v.inhalt, link: v.link, aktiv: !!v.aktiv}); if (!id) (D.ausSets ||= []).push(x); persist(); render(); }); },
};
/* Trainer: eigene offene Gutscheine gut sichtbar oben auf «Mein Team» */
function gsMeineBanner(s){
  const l = (s.gutscheine || []).filter(g => g.personId === src?.personId && gsStatus(g) === 'versendet');
  return l.map(g => { const set = gsSet(g.setId) || {};
    return `<div class="card" style="border:2px solid var(--accent,#c8102e);display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:14px"><div style="font-size:34px;line-height:1">🎟</div>
      <div style="flex:1;min-width:220px"><div class="hint"><span class="tag pau" style="margin-right:6px">Neu für dich</span>${esc(gsTitel(g))} · ${esc(tname(g.teamId))}</div><div style="font-size:20px;font-weight:700;margin:2px 0">CHF ${chf(g.betrag)} · ${esc(set.name || 'Ausstattung')}</div>
      <div class="hint">${set.inhalt ? esc(set.inhalt) + ' · ' : ''}gültig bis ${esc(gsDatum(g.gueltigBis))} · Code <code>${esc(g.code)}</code></div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${set.link ? `<a class="btn" href="${esc(gsUrl(set.link))}" target="_blank" rel="noopener" style="text-decoration:none;color:var(--text)">Zum Shop</a>` : ''}<button class="btn pri" data-act="gsZeigen" data-id="${g.id}">Gutschein anzeigen</button></div></div>`; }).join('');
}
/* Gutscheine auf der Team-Seite (Trainer sieht nur die eigenen) */
function gsTeamKarte(s, t){
  const l = (s.gutscheine || []).filter(g => g.teamId === t.id).sort((a, b) => String(b.erstelltAm).localeCompare(String(a.erstelltAm)));
  if (!l.length) return '';
  return `<div class="toolbar" style="margin:16px 0 6px"><b>${l.some(g => g.setId === SG_SET) ? 'Gutscheine' : 'Ausstattungs-Gutscheine'}</b><span class="sp"></span><span class="hint">Shop mit Gutschein, Kosten auf «Ausstattung»${l.some(g => g.setId === SG_SET) ? ' und «Schuhgeld»' : ''}</span></div><div class="tw" style="max-height:none"><table><thead><tr><th class="ns">Person</th><th class="ns">Set</th><th class="ns n">CHF</th><th class="ns">Status</th><th class="ns"></th></tr></thead><tbody>${l.map(g => `<tr><td>${esc(gsName(g))}</td><td>${esc(gsSet(g.setId)?.name || '')}</td><td class="n">${chf0(gsStatus(g) === 'eingeloest' && isSet(g.betragEff) ? g.betragEff : g.betrag)}</td><td><span class="tag ${GS_STATUS[gsStatus(g)][1]}">${GS_STATUS[gsStatus(g)][0]}</span></td><td>${gsStatus(g) === 'versendet' ? `<button class="btn sm" data-act="gsZeigen" data-id="${g.id}">Gutschein mit QR</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
