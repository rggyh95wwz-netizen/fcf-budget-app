"use strict";
/* Buchungen (supabase/buchungen.sql): Testspiele auf dem Kunstrasen und Vereinsbusse. Alles läuft über Funktionen der Datenbank (bu_*), dort stehen Rechte, Fristen und der Schutz vor Doppelbuchungen.
   Trainer fragen an und sagen ab. Testspiele bestätigt der Spiko (Funktion SPIKO) oder die Leitung, Busse die Leitung (Admin, Geschäftsstelle, Sportchef). Öffentliche Sicht: belegung-widget.js. */
const BU_BUSSE = [['ford', 'Ford', '14 Plätze'], ['vw', 'VW', '15 Plätze, 2,75 m hoch']];
const BU_STATUS = {angefragt: ['angefragt', 'warn'], bestaetigt: ['bestätigt', 'pau'], abgelehnt: ['abgelehnt', 'red'], abgesagt: ['abgesagt', '']};
const buZeit = d => new Date(d).toLocaleTimeString('de-CH', {hour: '2-digit', minute: '2-digit'});
const buTag = d => ppIso(new Date(d));
const buPlus = (iso, n) => { const d = ppDat(iso); d.setDate(d.getDate() + n); return ppIso(d); };
const buKurz = iso => `${PP_TAGE[ppWt(iso)]} ${ppDat(iso).getDate()}.${ppDat(iso).getMonth() + 1}.`;
const buBus = o => BU_BUSSE.find(b => b[0] === o)?.[1] || 'Kunstrasen';
const buAktiv = b => b.status === 'angefragt' || b.status === 'bestaetigt';
const buDarf = b => b.objekt === 'kunstrasen' ? ui.bu.darfTest : ui.bu.darfBus;
const buZiel = b => b.art === 'bus' ? [b.gegner, b.ort].filter(Boolean).join(', ') : b.gegner;   // Bus: Gegner oder Zweck und Ort
const buName = b => b.teamId ? tname(b.teamId) : b.titel || 'belegt';
const buWann = b => b.zeitOffen ? `${ppDatTxt(buTag(b.von))}${buTag(b.von) === buTag(b.bis) ? '' : ' bis ' + ppDatTxt(buTag(b.bis))}, Zeit noch offen` : b.art === 'testspiel' || buTag(b.von) === buTag(b.bis) ? `${ppDatTxt(buTag(b.von))}, ${buZeit(b.von)}${b.art === 'testspiel' ? '' : ' bis ' + buZeit(b.bis)}` : `${ppDatTxt(buTag(b.von))}, ${buZeit(b.von)} bis ${ppDatTxt(buTag(b.bis))}, ${buZeit(b.bis)}`;
const buKosten = b => b.kosten == null ? 'auf Anfrage' : +b.kosten ? 'CHF ' + chf0(b.kosten) : 'gratis';
/* Gleiche Regel wie bu_tarif() in der Datenbank, hier nur für die Vorschau im Formular */
function buTarif(tage, tid){ return tage > 8 ? null : tage <= 2 || istNachwuchs(idx.t[tid]) ? 0 : tage * 75; }
const buTeams = art => { const alle = art === 'bus' ? ui.bu.darfBus : ui.bu.darfTest; return (alle ? (art === 'bus' ? D.teams.filter(t => t.aktiv !== false) : ppTeams()) : spMeineTeams(S())).filter(t => art === 'bus' || !OHNE_PLATZ.includes(t.kategorie)); };
const buKann = art => src?.kind === 'sb' && !src.vorschau && buTeams(art).length > 0;
async function buLaden(){
  if (ui.bu?.laden) return; const alt = ui.bu; ui.bu = {...(alt || {}), laden: true};
  try { const [bu, bl] = await Promise.all([sbRpc('bu_liste'), sbRpc('bl_liste').catch(() => null)]); ui.bl = bl; ui.bk = {}; ui.bu = {...bu, ok: true};
    if (src?.modus === 'trainer') { Object.assign(ui.bu, {darfTest: false, darfBus: false}); if (ui.bl) ui.bl.leitung = false; } }
  catch(e){ ui.bu = {ok: true, buchungen: [], err: e.status === 404 || /schema cache|does not exist|Could not find/i.test(e.message) ? 'fehlt' : e.message}; }
  if (['buchungen', 'mein', 'teamseite'].includes(ui.view)) render();
}
V.buchungen = () => {
  const top = pageTop('Buchungen', false), bu = ui.bu;
  if (src?.kind !== 'sb') return top + '<div class="card empty">Nur mit Anmeldung.</div>';
  if (!bu?.ok) { setTimeout(buLaden, 0); return top + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (bu.err === 'fehlt') return top + '<div class="notice warn">Die Buchungen sind noch nicht eingerichtet: Der Admin muss einmal das SQL «buchungen.sql» im Supabase SQL Editor ausführen.</div>';
  if (bu.err) return top + `<div class="notice warn">Fehler beim Laden: ${esc(bu.err)}</div>`;
  const bus = ui.buTab === 'bus', offen = bu.buchungen.filter(b => b.status === 'angefragt' && b.art !== 'sperre' && buDarf(b)), n = art => { const x = offen.filter(b => b.art === art).length; return x ? ` (${x})` : ''; };
  const sub = bus && ui.bl?.leitung ? ui.buSub || 'plan' : 'plan', pruef = (ui.bl?.ausweise || []).filter(a => a.status === 'offen').length;
  return top + `<div class="toolbar" style="margin-bottom:12px;flex-wrap:wrap"><div class="seg etabs">${[['test', 'Testspiele' + n('testspiel')], ['bus', 'Vereinsbusse' + n('bus')]].map(([k, l]) => `<button class="${(k === 'bus') === bus ? 'on' : ''}" data-act="buTab" data-id="${k}">${l}</button>`).join('')}</div><span class="sp"></span>
      ${(bus ? bu.darfBus : bu.darfTest) && !src.vorschau ? `<button class="btn" data-act="buSperre">+ Sperren</button>` : ''}${!bus && spLeitung() && bu.darfTest && !src.vorschau ? '<button class="btn" data-act="buZeitraum">Zeitraum</button>' : ''}${spLeitung() ? '<button class="btn" data-act="buWeb" title="Code für das Widget auf der Vereins-Webseite kopieren">Webseite</button>' : ''}<button class="btn" data-act="buNeuLaden">↻ Neu laden</button></div>
    ${bus && ui.bl?.leitung ? `<div class="seg etabs" style="margin-bottom:12px">${[['plan', 'Busplan'], ['log', 'Logbuch'], ['ausweis', 'Führerausweise' + (ui.bl.pruefen && pruef ? ` (${pruef})` : '')]].map(([k, l]) => `<button class="${sub === k ? 'on' : ''}" data-act="buSub" data-id="${k}">${l}</button>`).join('')}</div>` : ''}
    ${sub === 'log' ? blLogHTML() : sub === 'ausweis' ? awListeHTML() : `${bus ? blKarten() : ''}${buOffenHTML(offen.filter(b => (b.art === 'bus') === bus))}${bus ? buBusHTML() : buTestHTML()}${buMeineHTML(b => (b.art === 'bus') === bus)}${bus ? awKarte() + pushKarte() : buKalHTML()}`}`;
};
/* Zelle im Plan: belegt (Klick zeigt Details), frei (Klick bucht) oder gesperrt */
const buZelle = b => `<button class="buz ${b.status === 'angefragt' ? 'anfr' : b.art === 'sperre' ? 'sperr' : 'fix'}${b.mein ? ' mein' : ''}" data-act="buDetail" data-id="${esc(b.id)}"><b>${esc(buName(b))}</b><small>${esc(b.art === 'sperre' ? `${buZeit(b.von)} bis ${buZeit(b.bis)}` : (b.teamId ? b.gegner : '') || BU_STATUS[b.status][0])}</small></button>`;
const buLegende = `<div class="buleg"><span><i class="buz frei"></i>frei</span><span><i class="buz anfr"></i>angefragt</span><span><i class="buz fix"></i>bestätigt</span><span><i class="buz sperr"></i>gesperrt</span></div>`;
const buNav = (titel, von, min, max, schritt) => `<div class="bunav"><button class="btn" data-act="buGeh" data-id="${buPlus(von, -schritt)}" ${min && buPlus(von, -1) < min ? 'disabled' : ''} aria-label="Zurück">‹</button><b>${titel}</b><button class="btn" data-act="buGeh" data-id="${buPlus(von, schritt)}" ${max && buPlus(von, schritt) > max ? 'disabled' : ''} aria-label="Weiter">›</button></div>`;
/* Busfahrt an einem Tag: Zeiten nur dieses Tages, bei mehreren Tagen «ab», «ganzer Tag», «bis» */
function buBusZeit(b, tag){ if (b.zeitOffen) return 'Zeit offen'; const v = buTag(b.von) < tag, n = buTag(b.bis) > tag; return v && n ? 'ganzer Tag' : v ? 'bis ' + buZeit(b.bis) : n ? 'ab ' + buZeit(b.von) : `${buZeit(b.von)} bis ${buZeit(b.bis)}`; }
const buBusZelle = (b, tag) => `<button class="buz zeit ${b.status === 'angefragt' ? 'anfr' : b.art === 'sperre' ? 'sperr' : 'fix'}${b.mein ? ' mein' : ''}" data-act="buDetail" data-id="${esc(b.id)}"><b>${buBusZeit(b, tag)}</b><small>${esc([buName(b), b.ort].filter(Boolean).join(', '))}</small></button>`;
function buTestHTML(){
  const {einstellungen: e, buchungen} = ui.bu, heute = ppIso(new Date()), start = ui.buTest || (heute > e.testVon ? heute : e.testVon);
  const mo = buPlus(start, 1 - ppWt(start)), sa = buPlus(mo, 5), so = buPlus(mo, 6), l = buchungen.filter(b => b.objekt === 'kunstrasen' && buAktiv(b)), kann = buKann('testspiel'), ab = buPlus(heute, ui.bu.darfTest ? 0 : e.vorlauf);
  const zelle = (tag, z) => { const v = new Date(`${tag}T${z}`), b = new Date(+v + e.dauer * 60000), x = l.filter(y => new Date(y.von) < b && new Date(y.bis) > v);
    if (x.length) return x.map(buZelle).join('');
    if (tag < e.testVon || tag > e.testBis) return '<span class="buz aus">–</span>';
    if (tag < ab || v < new Date()) return `<span class="buz aus">${tag < heute ? 'vorbei' : 'zu kurzfristig'}</span>`;
    return kann ? `<button class="buz frei" data-act="buTestNeu" data-id="${tag}T${z}"><b>frei</b></button>` : '<span class="buz frei"><b>frei</b></span>'; };
  const woche = l.filter(b => buTag(b.von) >= mo && buTag(b.von) < sa);
  return `<div class="card">${buNav(`${ppDat(sa).getDate()}.${ppDat(sa).getMonth() + 1}. und ${ppDat(so).toLocaleDateString('de-CH', {day: 'numeric', month: 'long', year: 'numeric'})}`, mo, e.testVon, e.testBis, 7)}
    <div class="bugrid"><span></span><b class="buk">${buKurz(sa)}</b><b class="buk">${buKurz(so)}</b>${e.zeiten.map(z => `<b class="buz0">${z}</b><div>${zelle(sa, z)}</div><div>${zelle(so, z)}</div>`).join('')}</div>${buLegende}
    <p class="hint">Kunstrasen, Kleine Allmend. ${kann ? `Freien Slot antippen und anfragen${ui.bu.darfTest ? '' : `, spätestens ${e.vorlauf} Tage vor dem Spiel`}. ` : ''}Testspiele vom ${ppDatTxt(e.testVon)} bis ${ppDatTxt(e.testBis)}.</p>
    ${woche.length ? `<p class="hint" style="margin-bottom:0"><b>Unter der Woche belegt:</b> ${woche.map(b => esc(`${buKurz(buTag(b.von))} ${buZeit(b.von)} bis ${buZeit(b.bis)} ${buName(b)}`)).join(' · ')}</p>` : ''}</div>`;
}
function buBusHTML(){
  const heute = ppIso(new Date()), start = ui.buBus || heute, mo = buPlus(start, 1 - ppWt(start)), so = buPlus(mo, 6), l = ui.bu.buchungen.filter(b => b.objekt !== 'kunstrasen' && buAktiv(b)), kann = buKann('bus');
  const zelle = (tag, o) => { const x = l.filter(b => b.objekt === o && buTag(b.von) <= tag && buTag(b.bis) >= tag); const ganz = x.some(b => b.zeitOffen || buTag(b.von) < tag && buTag(b.bis) > tag), plus = kann && x.length && !ganz && tag >= heute ? `<button class="buz frei buplus" data-act="buBusNeu" data-id="${tag}|${o}">+ weitere Fahrt</button>` : '';
    if (x.length) return x.map(b => buBusZelle(b, tag)).join('') + plus;
    return tag < heute ? '<span class="buz aus">vorbei</span>' : kann ? `<button class="buz frei" data-act="buBusNeu" data-id="${tag}|${o}"><b>frei</b></button>` : '<span class="buz frei"><b>frei</b></span>'; };
  const naechste = l.filter(b => buTag(b.bis) >= heute).slice(0, 40);
  return `<div class="card">${buNav(`${ppDat(mo).getDate()}.${ppDat(mo).getMonth() + 1}. bis ${ppDat(so).toLocaleDateString('de-CH', {day: 'numeric', month: 'long', year: 'numeric'})}`, mo, heute, '', 7)}
    <div class="bugrid"><span></span>${BU_BUSSE.map(([, n, p]) => `<b class="buk">${n}<small>${p}</small></b>`).join('')}${[0, 1, 2, 3, 4, 5, 6].map(i => { const t = buPlus(mo, i); return `<b class="buz0">${buKurz(t)}</b>${BU_BUSSE.map(([o]) => `<div>${zelle(t, o)}</div>`).join('')}`; }).join('')}</div>${buLegende}
    <p class="hint" style="margin-bottom:0">${kann ? 'Freien Tag antippen und mit Abfahrt und Rückgabe anfragen. Pro Tag sind mehrere Fahrten möglich, solange sich die Zeiten nicht überschneiden. ' : ''}Für Teams: 1 bis 2 Tage gratis, 3 bis 8 Tage CHF 75 pro Tag (Nachwuchs gratis), länger auf Anfrage.</p></div>
    <div class="card"><h2>Nächste Fahrten</h2>${naechste.length ? naechste.map(b => `<div class="mein-zeile"><div><b>${esc(buWann(b))}</b><div>${esc(buBus(b.objekt))}: ${esc(buName(b))}${buZiel(b) ? ', ' + esc(buZiel(b)) : ''}${b.spielzeit ? ', Spiel ' + b.spielzeit : ''}</div>${b.fahrer ? `<div class="hint">Fahrer/in: ${esc(b.fahrer)}${b.fahrerTel ? ', ' + esc(b.fahrerTel) : ''}</div>` : ''}</div><span class="tag ${BU_STATUS[b.status][1]}">${BU_STATUS[b.status][0]}</span></div>`).join('') : '<p class="muted">Keine Fahrten geplant.</p>'}</div>`;
}
/* Offene Anfragen für Spiko und Leitung */
function buOffenHTML(l){
  if (!l.length) return '';
  const z = (k, v) => v ? `<span class="muted">${k}</span><b>${esc(v)}</b>` : '';
  return `<div class="card"><h2>${l.length} ${l.length === 1 ? 'Anfrage' : 'Anfragen'} offen</h2>${l.map(b => `<div class="buanf"><h3>${esc(b.art === 'bus' ? 'Bus ' + buBus(b.objekt) + ': ' : '')}${esc(buName(b))}${b.art === 'bus' ? '' : ' gegen ' + esc(b.gegner)}</h3>
      <div class="budat">${z('Wann', buWann(b))}${b.art === 'bus' ? z('Gegner oder Zweck', b.gegner) + z('Ort', b.ort) + z('Spielzeit', b.spielzeit) + z('Fahrer/in', [b.fahrer, b.fahrerTel].filter(Boolean).join(', ')) + z('Kosten', `${b.tage} ${b.tage === 1 ? 'Tag' : 'Tage'}, ${buKosten(b)}`) : z('Platz', 'Kleine Allmend, Kunstrasen') + z('Kontakt Gegner', b.kontakt)}${z('Bemerkung', b.bemerkung)}${z('Angefragt von', b.vonName)}</div>
      ${b.art === 'bus' && awHinweis(b) ? `<div class="notice warn" style="margin:10px 0 0">${esc(awHinweis(b))}. Du kannst trotzdem bestätigen, die App erinnert daran.</div>` : ''}
      ${src.vorschau ? '' : `<div class="toolbar" style="flex-wrap:wrap;margin-top:10px">${b.art === 'bus' ? '' : `<a class="btn" style="text-decoration:none;color:inherit" href="https://www.clubcorner.ch" target="_blank" rel="noopener">Club Corner öffnen</a><button class="btn" data-act="buKopie" data-id="${esc(b.id)}">Angaben kopieren</button>`}<button class="btn pri" data-act="buJa" data-id="${esc(b.id)}">Bestätigen${b.art === 'bus' ? '' : ' …'}</button><button class="btn" data-act="buNein" data-id="${esc(b.id)}">Ablehnen …</button></div>`}</div>`).join('')}</div>`;
}
const buVerband = b => b.art !== 'testspiel' || b.status !== 'bestaetigt' || b.verband == null ? '' : b.verband ? 'Verbandsspiel, im Club Corner eingetragen' : 'Nur intern, nicht über den Verband';
const buMeineZeile = b => `<div class="mein-zeile"><div><b>${esc(buWann(b))}</b> <span class="tag ${BU_STATUS[b.status][1]}">${BU_STATUS[b.status][0]}</span><div>${b.art === 'bus' ? `Bus ${esc(buBus(b.objekt))}: ${esc([buName(b), buZiel(b), b.spielzeit ? 'Spiel ' + b.spielzeit : ''].filter(Boolean).join(', '))}` : `Testspiel ${esc(buName(b))}${b.teamId ? ' gegen ' + esc(b.gegner || '') : ''}`}</div>
    <div class="hint">${esc([buVerband(b), b.status === 'angefragt' ? (b.art === 'bus' ? 'Wartet auf die Geschäftsstelle. Der Bus ist für dich reserviert.' : 'Wartet auf den Spiko. Der Slot ist für dich reserviert.') : '', b.grund ? 'Grund: ' + b.grund : '', b.art === 'bus' ? 'Kosten: ' + buKosten(b) : ''].filter(Boolean).join(' · '))}</div>${b.art === 'bus' ? awHinweis(b) && `<div class="neg" style="font-size:13px">${esc(awHinweis(b))}</div>` || '' : ''}${b.art === 'bus' && b.status === 'bestaetigt' ? buNachbarn(b) : ''}</div>
    ${buAktiv(b) && !src.vorschau && (b.mein || buDarf(b)) ? `${b.art === 'bus' ? `<button class="btn${b.zeitOffen ? ' pri' : ''}" data-act="buAendern" data-id="${esc(b.id)}">${b.zeitOffen ? 'Zeit eintragen' : 'Ändern'}</button>` : ''}<button class="btn" data-act="buAbsage" data-id="${esc(b.id)}">Löschen</button>` : ''}</div>`;
/* Wer hatte den Bus vorher, wer hat ihn danach (Name und Telefon) */
function buNachbarn(b){
  const l = ui.bu.buchungen.filter(x => x.art === 'bus' && x.objekt === b.objekt && x.status === 'bestaetigt'), i = l.findIndex(x => x.id === b.id), t = (w, x) => x ? `<div class="hint">${w}: ${esc([x.fahrer || buName(x), x.fahrerTel].filter(Boolean).join(', '))} (${buKurz(buTag(x.von))})</div>` : '';
  return t('Vorher', l[i - 1]) + t('Nachher', l[i + 1]);
}
function buMeineHTML(filter, teamId){
  const l = ui.bu.buchungen.filter(b => b.mein && b.art !== 'sperre' && filter(b) && (!teamId || b.teamId === teamId) && new Date(b.bis) > new Date());
  return l.length ? `<div class="card"><h2>${teamId ? 'Buchungen' : 'Meine Buchungen'}</h2>${l.map(buMeineZeile).join('')}</div>` : '';
}
/* Karte auf dem Start und auf der Team-Seite der Trainer */
function buStartKarte(teamIds, teamId){
  if (src?.kind !== 'sb' || !teamIds.length) return '';
  if (!ui.bu) { setTimeout(buLaden, 0); return ''; } if (!ui.bu.ok || ui.bu.err) return '';
  const offen = teamId ? [] : ui.bu.buchungen.filter(b => b.status === 'angefragt' && b.art !== 'sperre' && buDarf(b)), l = ui.bu.buchungen.filter(b => (teamId ? b.teamId === teamId : b.mein) && b.art !== 'sperre' && b.status !== 'abgesagt' && new Date(b.bis) > new Date());
  return `<div class="card"><h2>Testspiele und Busse</h2>${offen.length ? `<div class="notice warn" style="margin-bottom:8px"><b>${offen.length} ${offen.length === 1 ? 'Anfrage wartet' : 'Anfragen warten'}</b> auf deinen Entscheid. <a data-act="nav" data-v="buchungen">Ansehen</a></div>` : ''}${l.map(buMeineZeile).join('') || '<p class="muted" style="margin-top:0">Keine Buchungen.</p>'}
    <div class="toolbar" style="margin-top:10px;flex-wrap:wrap"><button class="btn" data-act="buOeffnen" data-id="test">Testspiel buchen</button><button class="btn" data-act="buOeffnen" data-id="bus">Bus reservieren</button></div></div>`;
}
const buKalLink = tid => `${sbCfg()?.url || ''}/functions/v1/kalender?team=${encodeURIComponent(tid)}`;
function buKalHTML(){
  const t = buTeams('testspiel'); if (!t.length) return '';
  return `<div class="card"><h2>Kalender-Link für Sportmember</h2><p class="hint" style="margin-top:0">Bestätigte Testspiele erscheinen als «Platzreservation Kunstrasen» im Kalender des Teams. In Sportmember am Computer als WebCal importieren und die tägliche Aktualisierung einschalten. Ein Verbandsspiel steht zusätzlich im Kalender des Verbands, das ist richtig so.</p>
    ${t.length > 3 ? `<div class="toolbar" style="flex-wrap:wrap">${`<select id="buKalTeam" aria-label="Team">${t.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>`}<button class="btn" data-act="buKalKopie">Link kopieren</button></div>` : t.map(x => `<div class="mein-zeile"><b>${esc(x.name)}</b><button class="btn" data-act="buKalKopie" data-id="${esc(x.id)}">Link kopieren</button></div>`).join('')}</div>`;
}
const buCopy = (t, ok) => { const f = () => dialog('Kopieren', `<textarea rows="6" style="width:100%" readonly>${esc(t)}</textarea>`, '<button class="btn" value="cancel">Schliessen</button>'); navigator.clipboard ? navigator.clipboard.writeText(t).then(() => toast(ok), f) : f(); };
/* Schreiben über die Datenbank, danach Mail und neu laden. Mail-Fehler machen die Buchung nicht rückgängig. */
async function buTun(fn, args, okText, mail = true){
  const k = $('#dlgFoot .pri'); if (k) k.disabled = true;
  try { const r = await sbRpc(fn, args); if ($('#dlg').open) $('#dlg').close('cancel');
    const j = mail ? await mailSenden('buchung', {id: args.bid || r, absender: pname(idx.p[src.personId]) || src.user}) : {ok: true};
    toast(j.ok ? okText : `${okText}. Die Mail ging nicht raus: ${j.error}`); await buLaden(); return true; }
  catch(e){ if (k) k.disabled = false; toast(e.message); return false; }
}
const buFind = id => ui.bu.buchungen.find(b => b.id === id);
const buKnoepfe = ok => `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">${ok}</button>`;
function buTestDialog(id){
  const [tag, z] = id.split('T'), t = buTeams('testspiel');
  dialog('Testspiel anfragen', `<p style="margin-top:0"><b>${ppDatTxt(tag)}, ${z}</b><br><span class="hint">Kunstrasen, Kleine Allmend</span></p><div class="form">${fs('teamId', 'Team', t[0]?.id, t.map(x => [x.id, x.name]), 'w2')}${ff('gegner', 'Gegner (Verein und Team)', '', 'text', 'w2')}${ff('kontakt', 'Kontakt beim Gegner (freiwillig)', '', 'text', 'w2')}${ff('bemerkung', 'Bemerkung (freiwillig)', '', 'text', 'w2')}</div>
    <p class="hint">Der Spiko bekommt eine Mail und prüft das Spiel. Du bekommst danach Bescheid.</p>`, buKnoepfe('Anfrage senden'));
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); const f = formData(); if (!f.gegner.trim()) { toast('Gegner angeben'); return; } buTun('bu_anfragen', {d: {art: 'testspiel', von: id, ...f}}, 'Anfrage gesendet'); };
}
/* Zweck der Fahrt: bestimmt, wer den Treibstoff bezahlt. Belastet werden nur Fahrten ab Saison 2027/28 (tkNeu). */
const BU_ZWECK = [['spiel', 'Meisterschaft, Cup, Turnier des Verbands', 'Den Treibstoff bezahlt der Verein.'], ['testspiel', 'Testspiel', 'Kilometer gehen zulasten der Teamkasse.'],
  ['anlass', 'Anderes Turnier oder Teamanlass', 'Kilometer gehen zulasten der Teamkasse.'], ['trainingslager', 'Trainingslager', 'Kilometer gehen zulasten des Budgets Trainingslager.']];
const BU_ZWECK_KURZ = {spiel: 'Meisterschaft, Cup', anlass: 'Turnier, Anlass'};
const buZweck = b => BU_ZWECK.find(z => z[0] === b.zweck)?.[1] || '';
/* Vorschau der Kilometerpauschale für eine Fahrt: null = keine (Verein bezahlt oder alte Saison) */
function buKmPreis(vonTag, zweck, tid, km, bid){
  const sid = bkSaison(vonTag + 'T12:00'), s = D.saisons.find(x => x.id === sid) || (sid >= TK_AB ? {id: sid, teamEckdaten: {}, teamBudget: {}} : null);
  if (!s || !tkNeu(s) || !zweck || zweck === 'spiel') return null;
  const satz = bkSatz(s), lager = zweck === 'trainingslager', tb = s.teamBudget[tid], st = tb && !lager && num(tb.teamkasse) ? tkStand(s, tid) : null;
  const alt = bid ? bkTeam(s, tid).find(x => x.id === bid && x.zweck !== 'trainingslager') : null, frei = st ? Math.max(0, Math.round((st.frei + num(alt?.betrag)) * 100) / 100) : null;
  return {s, satz, lager, betrag: r05(num(km) * satz), frei};
}
function buBusDialog(id, bid){
  const b = bid && buFind(bid), t = b ? [idx.t[b.teamId]].filter(Boolean) : buTeams('bus'), lokal = d => { const x = new Date(d); return [ppIso(x), buZeit(x)]; };
  let [tag, o] = b ? [lokal(b.von)[0], b.objekt] : id.split('|'), [von, bis, bisTag] = b && !b.zeitOffen ? [lokal(b.von)[1], lokal(b.bis)[1], lokal(b.bis)[0]] : ['08:00', '18:00', b ? lokal(b.bis)[0] : tag];
  const amTag = (obj, d) => ui.bu.buchungen.filter(x => x.objekt === obj && buAktiv(x) && x.id !== bid && buTag(x.von) <= d && buTag(x.bis) >= d);
  const letzte = b ? null : amTag(o, tag).map(x => buTag(x.bis) === tag ? buZeit(x.bis) : '23:59').sort().pop(); if (letzte && letzte < '21:00') { von = letzte; bis = '22:00'; }
  const mitZweck = !!ui.bu.zweckOk;
  dialog(b ? 'Busfahrt ändern' : 'Bus anfragen', `<div class="form">${b ? `<p class="w2" style="margin:0"><b>${esc(buBus(o))}, ${esc(buName(b))}</b></p>` : fs('objekt', 'Bus', o, BU_BUSSE.map(([k, n, p]) => [k, `${n}, ${p}`]), 'w2') + fs('teamId', 'Team', t[0]?.id, t.map(x => [x.id, x.name]), 'w2')}
      ${ff('vonTag', 'Abfahrt', tag, 'date')}${ff('vonZeit', 'Zeit', von, 'time')}${ff('bisTag', 'Rückgabe', bisTag, 'date')}${ff('bisZeit', 'Zeit', bis, 'time')}</div><div id="buBelegt"></div><div class="form" style="margin-top:10px">
      ${ff('gegner', mitZweck ? 'Gegner oder Anlass' : 'Gegner oder Zweck', b?.gegner, 'text', 'w2')}${ff('ort', 'Ort', b?.ort)}${ff('spielzeit', 'Spielzeit (falls Spiel)', b?.spielzeit, 'time')}
      ${b ? '' : fs('fahrerId', 'Fahrer/in', src.personId || '', [['', 'andere Person']], 'w2') + ff('fahrerText', 'Name der anderen Person', '', 'text', 'w2') + ff('bemerkung', 'Bemerkung (freiwillig)', '', 'text', 'w2')}</div>
    ${mitZweck ? `<fieldset class="buwahl buzweck"><legend>Zweck der Fahrt</legend>${BU_ZWECK.map(([k, n, t]) => `<label><input type="radio" name="zweck" value="${k}" ${b?.zweck === k ? 'checked' : ''}><span><b>${n}</b><small data-zweck="${k}">${t}</small></span></label>`).join('')}</fieldset>
      <div class="form" id="buKm" style="margin-top:10px">${ff('kmPlan', 'Kilometer hin und zurück, geschätzt', b?.kmPlan ?? '', 'number', 'w2')}</div>` : ''}
    <div class="notice" id="buPreis" style="margin-top:10px"></div><p class="hint">${b ? '' : 'Fahren darf nur, wer den passenden Führerausweis hat. '}Zeit für Hinweg, Rückweg und Tanken einrechnen.</p>${!b && regl('bus', bkSaison(tag + 'T12:00')) ? `<p class="hint">Mit der Anfrage bist du mit dem ${reglLink(regl('bus', bkSaison(tag + 'T12:00')), 'Busreglement')} einverstanden.</p>` : ''}`, buKnoepfe(b ? 'Speichern' : 'Anfrage senden'));
  const el = n => $(`#dlgBody [name=${n}]`), kmFeld = el('kmPlan');
  const pruefen = () => { const f = formData(), n = f.vonTag && f.bisTag >= f.vonTag ? Math.round((ppDat(f.bisTag) - ppDat(f.vonTag)) / 864e5) + 1 : 0, v = new Date(`${f.vonTag}T${f.vonZeit}`), e = new Date(`${f.bisTag}T${f.bisZeit}`), ok = n && e > v;
    const zw = mitZweck ? $('#dlgBody [name=zweck]:checked')?.value || '' : '', tid = b ? b.teamId : f.teamId, neu = mitZweck && bkSaison(`${f.vonTag || tag}T12:00`) >= TK_AB, kp = neu ? buKmPreis(f.vonTag || tag, zw, tid, f.kmPlan, bid) : null;
    if (mitZweck) { $('#dlgBody').querySelectorAll('[data-zweck]').forEach(x => { x.style.display = neu ? '' : 'none'; }); $('#buKm').style.display = kp ? '' : 'none'; if (kp && !ui.bk?.[kp.s.id]?.ok) bkLaden(kp.s).then(() => { if (kmFeld.isConnected) pruefen(); }); }
    $('#buPreis').innerHTML = ok ? `Miete für ${n} ${n === 1 ? 'Tag' : 'Tage'}: <b>${buKosten({kosten: buTarif(n, tid)})}</b>${!neu || !zw ? '' : !kp ? '<br>Treibstoff: <b>bezahlt der Verein</b>' : `<br>Kilometer: ${num(f.kmPlan) ? `${chf0(f.kmPlan)} km × CHF ${chf(kp.satz)} = <b>CHF ${chf(kp.betrag)}</b>` : `<b>CHF ${chf(kp.satz)} pro km</b>`}, zulasten ${kp.lager ? 'Budget Trainingslager' : 'Teamkasse'}${kp.frei == null ? '' : ` (noch frei: CHF ${chf(kp.frei)})`}. Es zählen die Kilometer aus dem Logbuch.`}` : 'Die Rückgabe muss nach der Abfahrt sein.';
    const obj = f.objekt || o, l = ok ? ui.bu.buchungen.filter(x => x.objekt === obj && buAktiv(x) && x.id !== bid && buTag(x.von) <= f.bisTag && buTag(x.bis) >= f.vonTag) : [], krach = l.some(x => new Date(x.von) < e && new Date(x.bis) > v);
    $('#buBelegt').innerHTML = l.length ? `<div class="notice${krach ? ' warn' : ''}" style="margin-top:10px">${krach ? '<b>Zeiten überschneiden sich.</b> ' : ''}Schon belegt: ${l.map(x => esc(`${buKurz(buTag(x.von))} ${x.zeitOffen ? 'Zeit noch offen (08:00 bis 20:00)' : buBusZeit(x, buTag(x.von))} ${buName(x)}`)).join(' · ')}</div>` : '';
    if (!b) el('fahrerText').closest('label').style.display = f.fahrerId ? 'none' : ''; };
  const fahrer = async () => { const tid = el('teamId').value, l = await sbRpc('bu_fahrer', {tid}).catch(() => []); if (!el('teamId') || el('teamId').value !== tid) return; const w = l.some(x => x.id === src.personId) ? src.personId : l[0]?.id || '';
    el('fahrerId').innerHTML = l.map(x => `<option value="${esc(x.id)}" ${x.id === w ? 'selected' : ''}>${esc(x.name)}</option>`).join('') + '<option value="">andere Person</option>'; pruefen(); };
  $('#dlgBody').querySelectorAll('.form,.buzweck').forEach(x => { x.onchange = e => { if (e.target.name === 'teamId') fahrer(); if (e.target.name === 'vonTag' && el('bisTag').value < e.target.value) el('bisTag').value = e.target.value; pruefen(); }; });
  pruefen(); if (!b) fahrer();
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); const f = formData(); if (!f.vonTag || !f.bisTag || !f.vonZeit || !f.bisZeit) { toast('Abfahrt und Rückgabe mit Zeit angeben'); return; } if (!f.gegner.trim()) { toast('Gegner oder Zweck angeben'); return; } if (!f.ort.trim()) { toast('Ort angeben'); return; }
    const zweck = mitZweck ? $('#dlgBody [name=zweck]:checked')?.value || '' : '', kp = mitZweck ? buKmPreis(f.vonTag, zweck, b ? b.teamId : f.teamId, f.kmPlan, bid) : null; if (mitZweck && !zweck) { toast('Zweck der Fahrt wählen'); return; }
    if (kp && !(num(f.kmPlan) > 0)) { toast('Kilometer schätzen, hin und zurück'); return; }
    if (kp && kp.frei != null && kp.betrag > kp.frei) { toast(`Die Teamkasse reicht nicht: noch CHF ${chf(kp.frei)} frei`); return; }
    const d = {...(mitZweck ? {zweck, kmPlan: kp ? Math.round(num(f.kmPlan)) : null} : {}), gegner: f.gegner, ort: f.ort, spielzeit: f.spielzeit, von: `${f.vonTag}T${f.vonZeit}`, bis: `${f.bisTag}T${f.bisZeit}`};
    if (b) buTun('bu_aendern', {bid, d}, 'Gespeichert', false); else buTun('bu_anfragen', {d: {...d, art: 'bus', objekt: f.objekt, teamId: f.teamId, fahrerId: f.fahrerId, fahrerText: f.fahrerId ? '' : f.fahrerText, bemerkung: f.bemerkung}}, 'Anfrage gesendet'); };
}
/* Spiko wählt: Spiel über den Verband (Club Corner) oder nur intern */
function buJaDialog(id){
  const b = buFind(id); if (b.art === 'bus') return buTun('bu_entscheiden', {bid: id, ja: true}, 'Bestätigt, Mail gesendet');
  dialog('Testspiel bestätigen', `<p style="margin-top:0"><b>${esc(buName(b))} gegen ${esc(b.gegner)}</b><br>${esc(buWann(b))}</p><div class="buwahl"><label><input type="radio" name="verband" value="ja"><span><b>Verbandsspiel</b><small>Ich habe das Spiel im Club Corner eingetragen.</small></span></label><label><input type="radio" name="verband" value="nein"><span><b>Nur intern</b><small>Das Spiel läuft nicht über den Verband.</small></span></label></div>`, buKnoepfe('Bestätigen'));
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); const w = $('#dlgBody [name=verband]:checked')?.value; if (!w) { toast('Bitte wählen: Verbandsspiel oder nur intern'); return; } buTun('bu_entscheiden', {bid: id, ja: true, verband: w === 'ja'}, 'Bestätigt, Mail gesendet'); };
}
function buGrundDialog(id, ab){
  const b = buFind(id);
  dialog(ab ? (b.art === 'sperre' ? 'Sperre entfernen' : 'Termin löschen') : 'Anfrage ablehnen', `<p style="margin-top:0"><b>${esc(buName(b))}</b><br>${esc(buWann(b))}</p><div class="form">${ff('grund', ab && b.art === 'sperre' ? 'Grund (freiwillig)' : 'Grund, steht in der Mail', '', 'text', 'w2')}</div>${ab ? `<p class="hint">Der Termin wird sofort wieder frei.${b.art === 'sperre' ? '' : ` Eine Mail mit dem Grund geht ans Team${b.art === 'bus' ? ', an die Fahrerin oder den Fahrer und an die Busverwaltung' : ' und an den Spiko. Den Gegner bitte selber informieren'}.`}</p>` : ''}`, buKnoepfe(ab ? (b.art === 'sperre' ? 'Entfernen' : 'Löschen') : 'Ablehnen'));
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); const g = formData().grund.trim(); if (!g && !(ab && b.art === 'sperre')) { toast('Bitte einen Grund angeben'); return; } ab ? buTun('bu_absagen', {bid: id, grund: g}, b.art === 'sperre' ? 'Sperre entfernt' : 'Gelöscht, Mail gesendet', b.art !== 'sperre') : buTun('bu_entscheiden', {bid: id, ja: false, grund: g}, 'Abgelehnt, Mail gesendet'); };
}
function buDetail(id){
  const b = buFind(id), z = (k, v) => v ? `<span class="muted">${k}</span><b>${esc(v)}</b>` : '';
  dialog(b.art === 'bus' ? 'Bus ' + buBus(b.objekt) : b.art === 'sperre' ? buBus(b.objekt) + ' gesperrt' : 'Testspiel', `<div class="budat">${z(b.art === 'sperre' ? 'Grund' : 'Team', buName(b))}${z(b.art === 'bus' ? (b.zweck ? 'Gegner oder Anlass' : 'Gegner oder Zweck') : 'Gegner', b.gegner)}${b.art === 'bus' ? z('Zweck', buZweck(b)) + z('Kilometer', b.kmPlan ? `rund ${chf0(b.kmPlan)} km, geschätzt` : '') : ''}${z('Ort', b.ort)}${z('Spielzeit', b.spielzeit)}${z('Wann', buWann(b))}${z('Stand', BU_STATUS[b.status][0])}${z('Verband', buVerband(b))}${z('Fahrer/in', [b.fahrer, b.fahrerTel].filter(Boolean).join(', '))}${z('Kontakt Gegner', b.kontakt)}${z('Bemerkung', b.bemerkung)}${b.art === 'bus' ? z('Ausweis', awHinweis(b)) : ''}</div>`,
    `${(b.mein && b.art !== 'sperre' || buDarf(b)) && !src.vorschau && new Date(b.bis) > new Date() ? `${b.art === 'bus' ? `<button class="btn" value="aend">${b.zeitOffen ? 'Zeit eintragen' : 'Ändern'}</button>` : ''}<button class="btn" value="ab" style="margin-right:auto">${b.art === 'sperre' ? 'Sperre entfernen' : 'Löschen'}</button>` : ''}<button class="btn" value="cancel">Schliessen</button>`, v => { if (v === 'ab') buGrundDialog(id, true); if (v === 'aend') buBusDialog('', id); });
}
function buSperreDialog(){
  const bus = ui.buTab === 'bus', tag = bus ? ui.buBus || ppIso(new Date()) : ui.buTest || ui.bu.einstellungen.testVon;
  dialog(bus ? 'Bus sperren' : 'Kunstrasen sperren', `<div class="form">${bus ? fs('objekt', 'Bus', 'ford', BU_BUSSE.map(([k, n]) => [k, n]), 'w2') : ''}${ff('titel', 'Was? Steht so auf der Webseite, keine Personennamen', '', 'text', 'w2')}${ff('vonTag', 'Von', tag, 'date')}${ff('vonZeit', 'Zeit', '08:00', 'time')}${ff('bisTag', 'Bis', tag, 'date')}${ff('bisZeit', 'Zeit', '17:00', 'time')}</div>`, buKnoepfe('Sperren'));
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); const f = formData(); if (!f.titel.trim() || !f.vonTag || !f.bisTag || !f.vonZeit || !f.bisZeit) { toast('Titel, von und bis angeben'); return; } buTun('bu_sperren', {d: {objekt: f.objekt || 'kunstrasen', titel: f.titel, von: `${f.vonTag}T${f.vonZeit}`, bis: `${f.bisTag}T${f.bisZeit}`}}, 'Gesperrt', false); };
}
function buZeitraumDialog(){
  const e = ui.bu.einstellungen; dialog('Testspiele: Zeitraum', `<div class="form">${ff('von', 'Erster Tag', e.testVon, 'date')}${ff('bis', 'Letzter Tag', e.testBis, 'date')}${ff('vorlauf', 'Anfrage spätestens (Tage vorher)', e.vorlauf, 'number', 'w2')}</div>`);
  $('#dlgFoot .pri').onclick = x => { x.preventDefault(); const f = formData(); buTun('bu_zeitraum', {von: f.von || null, bis: f.bis || null, vorlauf: Math.max(0, Math.min(60, Math.round(+f.vorlauf || 0)))}, 'Gespeichert', false); };
}
/* Bus-Logbuch, Führerausweis und Push (supabase/bus_logbuch.sql, Edge Function «bus», sw.js). Fehlt das SQL, ist ui.bl leer und nichts davon erscheint.
   Logbuch: am Tag der Fahrt Abfahrt, danach Rückgabe, je mit Foto vom Kilometerstand. Ausweisfotos sehen nur die Person selbst, Admin und Geschäftsstelle. */
const BL_TANK = {voll: 'voll', halb: 'halb', leer: 'fast leer'};
const AW_STATUS = {fehlt: ['fehlt', 'red'], offen: ['wird geprüft', 'eins'], geprueft: ['geprüft', 'pau'], zurueck: ['neues Foto nötig', 'red']};
const blKm = n => (+n).toLocaleString('de-CH');
const blVon = (bid, art) => ui.bl?.logbuch.find(l => l.bid === bid && l.art === art);
const blTag = d => new Date(d).toLocaleDateString('de-CH', {day: 'numeric', month: 'numeric', year: 'numeric'});
const blMeine = () => !ui.bl || src.vorschau ? [] : ui.bu.buchungen.filter(b => b.art === 'bus' && b.status === 'bestaetigt' && (b.mein || ui.bl.fahrer.includes(b.id)));
async function busFn(aktion, d = {}){
  const c = sbCfg(), t = await sbToken(), r = await fetch(`${c.url}/functions/v1/bus`, {method: 'POST', headers: {apikey: c.key, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json'}, body: JSON.stringify({aktion, ...d})}), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Nachricht nicht verschickt'); return j;
}
async function blHochladen(ordner, name, url){
  const b = atob(url.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  const pfad = `${ordner}/${name}_${uid('f')}.jpg`; await sbStorage('POST', `object/bus/${pfad}`, new Blob([a], {type: 'image/jpeg'}), {'Content-Type': 'image/jpeg'}); return pfad;
}
const blBildUrl = async pfad => sbCfg().url + '/storage/v1' + (await sbStorage('POST', `object/sign/bus/${pfad}`, JSON.stringify({expiresIn: 300}), {'Content-Type': 'application/json'})).signedURL;
/* Fotofeld im Dialog: Kamera oder Mediathek, verkleinert, mit Vorschau. Das Bild steht danach in ziel[name]. */
const blFeld = (name, titel) => `<div class="w2 blfoto" data-blfoto="${name}"><span class="bllab">${titel}</span><label class="blup"><span>📷 Foto machen oder wählen</span><input type="file" accept="image/*" aria-label="${titel}"></label></div>`;
function blFotos(ziel, max = 1600){
  $('#dlgBody').querySelectorAll('[data-blfoto]').forEach(el => { el.querySelector('input').onchange = async e => { const f = e.target.files[0], l = el.querySelector('.blup span'); if (!f) return;
    try { l.textContent = 'Lade …'; const u = ziel[el.dataset.blfoto] = await bildVerkleinern(f, max); l.innerHTML = `<img src="${u}" alt=""><small>Anderes Foto</small>`; } catch(err){ l.textContent = '📷 Foto machen oder wählen'; toast(err.message); } }; });
}
const blWahl = (name, titel, opts) => `<fieldset class="w2 blwahl"><legend class="bllab">${titel}</legend>${opts.map(([k, l]) => `<label><input type="radio" name="${name}" value="${k}"><span>${l}</span></label>`).join('')}</fieldset>`;
const blGewaehlt = name => $(`#dlgBody [name=${name}]:checked`)?.value;
function blDialog(id, art){
  const b = buFind(id), ab = blVon(id, 'abfahrt'), rue = art === 'rueckgabe', foto = {}, letzte = ui.bl.km[b.objekt], m = ui.bl.maengel.filter(x => x.objekt === b.objekt);
  dialog(`Bus ${buBus(b.objekt)}: ${rue ? 'Rückgabe' : 'Abfahrt'}`, `<div class="form">${blFeld('km', 'Foto vom Kilometerstand')}
      <label class="w2">Kilometerstand<input name="kmZahl" type="text" inputmode="numeric" autocomplete="off" maxlength="9"></label><div class="hint w2" id="blKmHint" style="margin-top:-6px">${rue ? ab ? `Abfahrt: ${blKm(ab.km)} km` : '' : letzte ? `Letzter Eintrag: ${blKm(letzte)} km` : ''}</div>
      ${rue ? blWahl('tank', 'Tank', [['voll', 'Voll'], ['halb', 'Halb'], ['leer', 'Fast leer']]) : ''}${blWahl('zustand', 'Zustand', [['ok', 'In Ordnung'], ['mangel', 'Mangel']])}</div>
    ${m.length ? `<div class="notice" style="margin:10px 0 0"><b>Schon gemeldet:</b> ${m.map(x => `${esc(x.text)} (${blTag(x.am)})`).join(', ')}</div>` : ''}
    <div class="form" id="blMangel" hidden style="margin-top:10px">${ff('mangel', 'Was ist kaputt oder beschädigt?', '', 'text', 'w2')}${blFeld('mangel', 'Foto vom Mangel')}<p class="hint w2" style="margin:0">Der Mangel geht sofort per Mail an die Busverwaltung.</p></div>`,
    buKnoepfe(rue ? 'Rückgabe speichern' : 'Abfahrt speichern'));
  blFotos(foto); const zahl = () => $('#dlgBody [name=kmZahl]').value.replace(/\D/g, '');
  $('#dlgBody').onchange = e => { if (e.target.name === 'zustand') $('#blMangel').hidden = e.target.value !== 'mangel'; };
  $('#dlgBody [name=kmZahl]').oninput = () => { const k = +zahl(), h = $('#blKmHint'); if (!k) return;
    if (rue && ab) h.innerHTML = k < ab.km ? `<b class="neg">Tiefer als bei der Abfahrt (${blKm(ab.km)} km)</b>` : `Gefahren: ${blKm(k - ab.km)} km`;
    else if (letzte) h.innerHTML = k === letzte ? `Stimmt mit dem letzten Eintrag überein.` : `Letzter Eintrag: ${blKm(letzte)} km${k < letzte ? ', <b class="neg">bitte die Zahl prüfen</b>' : ''}`; };
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const k = $('#dlgFoot .pri'), z = blGewaehlt('zustand'), tank = blGewaehlt('tank'), text = $('#dlgBody [name=mangel]').value.trim();
    const fehlt = !foto.km ? 'Bitte den Kilometerstand fotografieren' : !zahl() ? 'Bitte den Kilometerstand eingeben' : rue && !tank ? 'Bitte den Tank wählen' : !z ? 'Bitte den Zustand wählen' : z === 'mangel' && !text ? 'Bitte den Mangel beschreiben' : z === 'mangel' && !foto.mangel ? 'Bitte den Mangel fotografieren' : ''; if (fehlt) return toast(fehlt);
    k.disabled = true; k.textContent = 'Speichere …';
    try { const o = `logbuch/${id}`, d = {art, km: zahl(), zustand: z, tank: tank || null, foto: await blHochladen(o, art, foto.km)}; if (z === 'mangel') Object.assign(d, {mangel: text, mangelFoto: await blHochladen(o, 'mangel', foto.mangel)});
      const lid = await sbRpc('bl_eintragen', {bid: id, d}); $('#dlg').close('cancel'); let ok = rue ? 'Rückgabe gespeichert, danke' : 'Abfahrt gespeichert, gute Fahrt';
      if (z === 'mangel') try { await busFn('mangel', {id: lid}); } catch(err){ ok = 'Gespeichert. Die Mail zum Mangel ging nicht raus, bitte direkt melden.'; }
      toast(ok); await buLaden(); }
    catch(err){ k.disabled = false; k.textContent = 'Nochmals speichern'; toast(err.message); } };
}
/* Karte am Tag der Fahrt, bleibt offen, bis die Rückgabe erfasst ist (höchstens 7 Tage) */
function blKarten(){
  if (!ui.bl || !ui.bu?.ok) return ''; const heute = ppIso(new Date()), jetzt = new Date();
  return blMeine().filter(b => buTag(b.von) <= heute && new Date(b.bis) > jetzt - 7 * 864e5 && !blVon(b.id, 'rueckgabe')).map(b => {
    const ab = blVon(b.id, 'abfahrt'), vorbei = new Date(b.bis) < jetzt, l = ui.bu.buchungen.filter(x => x.art === 'bus' && x.objekt === b.objekt && x.status === 'bestaetigt'), i = l.findIndex(x => x.id === b.id);
    const wer = (t, x) => x ? `<div class="blwer"><div class="hint">${t}</div><div><b>${esc(x.fahrer || buName(x))}</b>${x.fahrerTel ? `<b>${esc(x.fahrerTel)}</b>` : ''}</div><div>${esc(`${buName(x)}, ${buWann(x)}`)}</div></div>` : '';
    return `<div class="card blkarte"><h2>${buTag(b.bis) < heute ? 'Letzte Fahrt' : 'Heute'}: Bus ${esc(buBus(b.objekt))}<span class="tag eins">${ab || vorbei ? 'Rückgabe offen' : 'Abfahrt offen'}</span></h2><div class="blzeit">${esc(buTag(b.von) === buTag(b.bis) ? b.zeitOffen ? 'Zeit offen' : `${buZeit(b.von)} bis ${buZeit(b.bis)}` : buWann(b))}</div><div>${esc([buName(b), buZiel(b)].filter(Boolean).join(', '))}</div>${ab ? `<div class="hint">Abfahrt erfasst: ${blKm(ab.km)} km</div>` : ''}
      ${wer('Hatte den Bus zuletzt', l[i - 1])}${wer('Hat den Bus als Nächstes', l[i + 1])}
      <div class="toolbar blknopf">${ab || vorbei ? '' : `<button class="btn pri gross" data-act="blAbfahrt" data-id="${esc(b.id)}">Abfahrt erfassen</button>`}<button class="btn gross${ab || vorbei ? ' pri' : ''}" data-act="blRueckgabe" data-id="${esc(b.id)}">Rückgabe erfassen</button></div></div>`; }).join('');
}
/* Eigener Führerausweis. Auf dem Start nur, wenn eine Fahrt ansteht und noch etwas zu tun ist */
function awKarte(start){
  if (!ui.bl || src.vorschau || !src.personId) return ''; const a = ui.bl.ausweis, st = a?.status || 'fehlt', f = blMeine().find(b => ui.bl.fahrer.includes(b.id) && new Date(b.bis) > new Date());
  if (start && (!f || !['fehlt', 'zurueck'].includes(st)) || !start && !f && !a && !buKann('bus')) return '';
  const text = st === 'geprueft' ? `Du darfst Ford (14 Plätze) und VW (15 Plätze) fahren. Geprüft am ${blTag(a.geprueftAm)}.` : st === 'offen' ? 'Die Geschäftsstelle prüft deinen Ausweis. Du bekommst Bescheid.' : st === 'zurueck' ? `Bitte mach neue Fotos. Grund: ${esc(a.grund)}` : f ? `Du fährst am ${esc(buKurz(buTag(f.von)))} den Bus ${esc(buBus(f.objekt))}. Dafür brauchen wir einmal ein Foto deines Führerausweises.` : 'Wer einen Vereinsbus fährt, fotografiert einmal den Führerausweis.';
  return `<div class="card"><h2>Mein Führerausweis<span class="tag ${AW_STATUS[st][1]}">${AW_STATUS[st][0]}</span></h2><p style="margin:0 0 10px">${text}</p><div class="toolbar" style="flex-wrap:wrap"><button class="btn${['fehlt', 'zurueck'].includes(st) ? ' pri gross' : ''}" data-act="awNeu">${['fehlt', 'zurueck'].includes(st) ? 'Ausweis fotografieren' : 'Neue Fotos'}</button>${a?.vorne ? '<button class="btn" data-act="awWeg">Fotos löschen</button>' : ''}</div></div>`;
}
function awDialog(){
  const foto = {}; dialog('Mein Führerausweis', `<div class="form">${blFeld('vorne', 'Vorderseite')}${blFeld('hinten', 'Rückseite mit den Kategorien')}</div><p class="hint">Die Fotos sehen nur du, die Geschäftsstelle und der Admin. Du kannst sie jederzeit löschen. Beim Austritt aus dem Verein werden sie automatisch gelöscht.</p>`, buKnoepfe('Zur Prüfung senden'));
  blFotos(foto, 2000);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const k = $('#dlgFoot .pri'); if (!foto.vorne || !foto.hinten) return toast('Bitte beide Seiten fotografieren'); k.disabled = true; k.textContent = 'Sende …';
    try { const o = `ausweis/${src.personId}`, [vorne, hinten] = await Promise.all([blHochladen(o, 'vorne', foto.vorne), blHochladen(o, 'hinten', foto.hinten)]); await sbRpc('aw_einreichen', {vorne, hinten}); $('#dlg').close('cancel');
      const r = await Promise.allSettled([busFn('ausweis_neu'), busFn('ausweis_weg')]); toast(r[0].status === 'fulfilled' ? 'Gesendet. Du bekommst Bescheid.' : 'Gespeichert. Die Mail an die Geschäftsstelle ging nicht raus.'); await buLaden(); }
    catch(err){ k.disabled = false; k.textContent = 'Nochmals senden'; toast(err.message); } };
}
async function awWeg(){
  if (!await frage('Fotos deines Führerausweises löschen? Für die nächste Busfahrt brauchst du dann neue.', 'Löschen', true)) return;
  try { await sbRpc('aw_loeschen'); await busFn('ausweis_weg'); toast('Fotos gelöscht'); } catch(e){ toast('Zurückgezogen. Die Dateien werden spätestens in der Nacht gelöscht.'); } await buLaden();
}
/* Leitung: Logbuch pro Bus und Stand der Ausweise */
const blFotoKnopf = (pfad, titel) => pfad ? `<button class="btn sm" data-act="blFoto" data-id="${esc(pfad + '|' + titel)}" title="Foto ansehen" aria-label="Foto ansehen: ${esc(titel)}">📷</button>` : '';
/* Betrag für das Team: nur Testspiele, Anlässe und Trainingslager ab Saison 2027/28 */
const blChf = (b, km) => { const s = D.saisons.find(x => x.id === bkSaison(b.von)); return km == null || !b.teamId || !b.zweck || b.zweck === 'spiel' || !tkNeu(s) ? null : r05(km * bkSatz(s)); };
const blBelastung = (b, km) => { const c = blChf(b, km); return c == null ? '' : `<div class="hint">CHF ${chf(c)}, ${b.zweck === 'trainingslager' ? 'Trainingslager' : 'Teamkasse'}</div>`; };
function blLogHTML(){
  const jetzt = new Date(), zelle = (l, art) => l ? `${blFotoKnopf(l.foto, art)} ${blKm(l.km)} <button class="btn sm" data-act="blKmDialog" data-id="${l.id}" title="Kilometerstand korrigieren" aria-label="Kilometerstand korrigieren">✎</button>` : null;
  return BU_BUSSE.map(([o, n]) => { const f = ui.bl.fahrten.filter(x => x.objekt === o), offen = ui.bl.maengel.filter(x => x.objekt === o).length;
    return `<div class="card"><h2>${n}${ui.bl.km[o] ? `, ${blKm(ui.bl.km[o])} km` : ''}<span>${offen ? `<span class="tag eins">${offen} ${offen === 1 ? 'Mangel' : 'Mängel'} offen</span> ` : ''}${f.length ? `<button class="btn sm" data-act="blExcel" data-id="${o}">Als Excel</button>` : ''}</span></h2>
      ${f.length ? `<div class="tw" style="max-height:none"><table><thead><tr><th>Fahrt</th><th>Team, Fahrer/in</th><th>Abfahrt</th><th>Rückgabe</th><th>km</th><th>Tank</th><th>Zustand</th><th></th></tr></thead><tbody>${f.map(b => { const a = blVon(b.id, 'abfahrt'), r = blVon(b.id, 'rueckgabe'), vorbei = new Date(b.bis) < jetzt, fehlt = vorbei ? '<span class="tag red">fehlt</span>' : '<span class="tag">offen</span>';
        const m = [a, r].filter(x => x?.mangel);
        return `<tr><td>${esc(buKurz(buTag(b.von)))}${b.ort ? `<div class="hint">${esc(b.ort)}</div>` : ''}${b.zweck ? `<div class="hint">${esc(BU_ZWECK_KURZ[b.zweck] || buZweck(b))}</div>` : ''}</td><td><b>${esc(b.teamId ? tname(b.teamId) : b.gegner || '')}</b><div>${esc(b.fahrer || '')}</div></td><td style="white-space:nowrap">${zelle(a, 'Abfahrt') || fehlt}</td><td style="white-space:nowrap">${zelle(r, 'Rückgabe') || fehlt}</td><td>${a && r ? blKm(r.km - a.km) : ''}${blBelastung(b, a && r ? r.km - a.km : null)}</td><td>${r ? BL_TANK[r.tank] || '' : ''}</td>
          <td style="white-space:normal">${m.length ? m.map(x => `<div style="margin:2px 0"><span class="tag ${x.erledigtAm ? 'pau' : 'eins'}">${x.erledigtAm ? 'erledigt' : 'Mangel'}</span> ${esc(x.mangel)} ${blFotoKnopf(x.mangelFoto, x.mangel)} <button class="btn sm" data-act="blErledigt" data-id="${x.id}">${x.erledigtAm ? 'Wieder öffnen' : 'Erledigt'}</button></div>`).join('') : a || r ? 'in Ordnung' : ''}</td>
          <td>${!r && vorbei ? `<button class="btn sm" data-act="blErinnern" data-id="${esc(b.id)}|rueckgabe">Erinnern</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">Noch keine Fahrten.</p>'}</div>`; }).join('');
}
function awListeHTML(){
  const l = ui.bl.ausweise;
  return `<div class="card"><h2>Führerausweise</h2><p class="hint" style="margin-top:0">${ui.bl.pruefen ? 'Alle, die eine Busfahrt vor sich haben oder schon einen Ausweis geschickt haben. Die Fotos sehen nur Admin und Geschäftsstelle.' : 'Den Stand siehst du hier. Prüfen und Fotos ansehen können nur Admin und Geschäftsstelle.'}</p>${l.length ? l.map(a => `<div class="mein-zeile"><div><b>${esc(a.name)}</b> <span class="tag ${AW_STATUS[a.status][1]}">${a.status === 'offen' ? 'zu prüfen' : AW_STATUS[a.status][0]}</span><div class="hint">${[a.von ? `Nächste Fahrt: ${blTag(a.von)}, ${esc(buBus(a.objekt))}, ${esc(a.teamId ? tname(a.teamId) : '')}` : '', a.status === 'geprueft' ? `Geprüft am ${blTag(a.geprueftAm)}` : '', a.status === 'zurueck' ? 'Grund: ' + esc(a.grund) : ''].filter(Boolean).join(' · ')}</div></div>
      ${a.vorne && ui.bl.pruefen ? `<button class="btn${a.status === 'offen' ? ' pri' : ''}" data-act="awPruefen" data-id="${esc(a.personId)}">${a.status === 'offen' ? 'Prüfen' : 'Ansehen'}</button>` : a.bid && ['fehlt', 'zurueck'].includes(a.status) ? `<button class="btn" data-act="blErinnern" data-id="${esc(a.bid)}|ausweis">Erinnern</button>` : ''}</div>`).join('') : '<p class="muted">Noch keine Einträge.</p>'}</div>`;
}
async function awPruefen(pid){
  const a = ui.bl.ausweise.find(x => x.personId === pid);
  dialog(`Führerausweis: ${a.name}`, `<div id="awBilder" class="awbilder"><p class="muted">Lade Fotos …</p></div><p class="hint">Beide Busse haben mehr als 8 Plätze. Kategorie B allein reicht dafür nicht: Es braucht D1 oder einen entsprechenden Eintrag. Im Zweifel beim Strassenverkehrsamt nachfragen.</p><div class="form">${ff('grund', 'Grund, falls etwas nicht stimmt', '', 'text', 'w2')}</div>`,
    `<button class="btn" value="cancel" formnovalidate style="margin-right:auto">Schliessen</button><button class="btn" id="awNein" type="button">Zurückweisen</button><button class="btn pri" id="awJa" type="button">Darf fahren</button>`);
  const tun = async ja => { const grund = $('#dlgBody [name=grund]').value.trim(); if (!ja && !grund) return toast('Bitte einen Grund angeben'); $('#awJa').disabled = $('#awNein').disabled = true;
    try { await sbRpc('aw_entscheiden', {pid, ja, grund: ja ? null : grund}); $('#dlg').close('cancel'); let t = 'Gespeichert, die Person bekommt Bescheid'; try { await busFn('ausweis_entscheid', {personId: pid}); } catch(e){ t = 'Gespeichert. Die Nachricht ging nicht raus: ' + e.message; } toast(t); await buLaden(); }
    catch(e){ toast(e.message); if ($('#awJa')) $('#awJa').disabled = $('#awNein').disabled = false; } };
  $('#awJa').onclick = () => tun(true); $('#awNein').onclick = () => tun(false);
  try { const u = await Promise.all([a.vorne, a.hinten].map(blBildUrl)); if ($('#awBilder')) $('#awBilder').innerHTML = u.map((x, i) => `<img src="${esc(x)}" alt="${i ? 'Rückseite' : 'Vorderseite'}">`).join(''); } catch(e){ if ($('#awBilder')) $('#awBilder').innerHTML = `<p class="neg">Fotos nicht geladen: ${esc(e.message)}</p>`; }
}
async function blFotoZeigen(pfad, titel){
  dialog(titel || 'Foto', '<div class="awbilder" id="blBild"><p class="muted">Lade Foto …</p></div>', '<button class="btn" value="cancel">Schliessen</button>');
  try { const u = await blBildUrl(pfad); if ($('#blBild')) $('#blBild').innerHTML = `<img src="${esc(u)}" alt="${esc(titel || 'Foto')}">`; } catch(e){ if ($('#blBild')) $('#blBild').innerHTML = `<p class="neg">Foto nicht geladen: ${esc(e.message)}</p>`; }
}
function blKmDialog(id){
  const l = ui.bl.logbuch.find(x => x.id === id); dialog('Kilometerstand korrigieren', `<div class="form"><label class="w2">Kilometerstand<input name="km" type="text" inputmode="numeric" value="${l.km}"></label></div>`);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const k = $('#dlgBody [name=km]').value.replace(/\D/g, ''); if (!k) return toast('Kilometerstand eingeben'); try { await sbRpc('bl_km', {lid: id, km: +k}); $('#dlg').close('cancel'); toast('Gespeichert'); await buLaden(); } catch(err){ toast(err.message); } };
}
async function blExcel(o){
  try { xlLib ||= gsLadeJs('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', () => window.ExcelJS).catch(e => { xlLib = null; throw e; }); await xlLib; } catch(e){ return toast('Excel konnte nicht geladen werden'); }
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Logbuch ' + buBus(o));
  ws.addRow(['Abfahrt', 'Rückgabe', 'Team', 'Fahrer/in', 'Gegner oder Anlass', 'Zweck', 'Ort', 'km Abfahrt', 'km Rückgabe', 'Gefahren', 'CHF Team', 'Tank', 'Mangel', 'Mangel erledigt']).font = {bold: true};
  ui.bl.fahrten.filter(b => b.objekt === o).forEach(b => { const a = blVon(b.id, 'abfahrt'), r = blVon(b.id, 'rueckgabe'), m = [a, r].filter(x => x?.mangel);
    ws.addRow([`${blTag(b.von)} ${buZeit(b.von)}`, `${blTag(b.bis)} ${buZeit(b.bis)}`, b.teamId ? tname(b.teamId) : '', b.fahrer || '', b.gegner || '', buZweck(b), b.ort || '', a?.km ?? null, r?.km ?? null, a && r ? r.km - a.km : null, blChf(b, a && r ? r.km - a.km : null), r ? BL_TANK[r.tank] || '' : '', m.map(x => x.mangel).join('; '), m.length ? m.every(x => x.erledigtAm) ? 'ja' : 'nein' : '']); });
  ws.columns.forEach(c => { c.width = 17; }); const u = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()])), a = document.createElement('a'); a.href = u; a.download = `Logbuch_${buBus(o)}_${ppIso(new Date())}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
}
/* Hinweis zum Ausweis bei einer Fahrt, die Fahrt bleibt gültig */
const awHinweis = b => { const s = ui.bl?.stand[b.id]; return !s || !buAktiv(b) ? '' : s === 'extern' ? buDarf(b) ? 'Führerausweis bitte zeigen lassen, die Person hat keinen Zugang zur App' : '' : s === 'fehlt' || s === 'zurueck' ? `Führerausweis von ${b.fahrer || 'der Fahrerin oder dem Fahrer'} fehlt noch` : s === 'offen' ? 'Führerausweis ist noch nicht geprüft' : ''; };
/* Push: Gerät anmelden. Am iPhone geht das nur, wenn die App auf dem Home-Bildschirm liegt (ab iOS 16.4) */
const pushGeht = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushIphone = () => document.documentElement.classList.contains('ios') && !navigator.standalone;
const PUSH_KEY = 'fcf_push';   // Person, für die dieses Gerät angemeldet ist, oder «nein»
const pushMerk = v => { try { if (v === undefined) return localStorage.getItem(PUSH_KEY); v ? localStorage.setItem(PUSH_KEY, v) : localStorage.removeItem(PUSH_KEY); } catch(e){} return null; };
const pushAktiv = () => pushGeht() && Notification.permission === 'granted' && pushMerk() === src?.personId;
function pushKarte(start){
  if (!ui.bl || src.vorschau || !src.personId || !blMeine().some(b => new Date(b.bis) > new Date()) || start && (pushAktiv() || pushMerk() === 'nein')) return '';
  if (pushAktiv()) return `<div class="card"><h2>Mitteilungen<span class="tag pau">eingeschaltet</span></h2><p class="hint" style="margin-top:0">Dieses Gerät meldet sich am Tag einer Busfahrt.</p><button class="btn" data-act="pushAus">Ausschalten</button></div>`;
  if (!pushGeht() || Notification.permission === 'denied') return pushIphone() ? `<div class="card"><h2>Mitteilungen aufs iPhone</h2><p style="margin:0 0 8px">Lege die App zuerst auf den Home-Bildschirm: In Safari auf «Teilen» tippen, dann «Zum Home-Bildschirm». Danach die App dort öffnen und hier die Mitteilungen einschalten.</p><p class="hint" style="margin:0 0 10px">Liegt sie schon dort und es geht nicht, entferne sie und lege sie neu ab. Ohne Mitteilungen bekommst du eine Mail.</p>${start ? '<button class="btn" data-act="pushNein">Mail genügt</button>' : ''}</div>`
    : start ? '' : `<div class="card"><h2>Mitteilungen</h2><p class="hint" style="margin:0">${pushGeht() ? 'Mitteilungen sind in den Einstellungen dieses Geräts für FCF Staff gesperrt.' : 'Dieser Browser kann keine Mitteilungen.'} Du bekommst eine Mail.</p></div>`;
  return `<div class="card"><h2>Mitteilung am Tag der Fahrt</h2><p style="margin:0 0 10px">Die App erinnert dich an Abfahrt und Rückgabe. Ohne Mitteilungen bekommst du eine Mail.</p><div class="toolbar" style="flex-wrap:wrap"><button class="btn pri" data-act="pushAn">Mitteilungen einschalten</button>${start ? '<button class="btn" data-act="pushNein">Mail genügt</button>' : ''}</div></div>`;
}
async function pushAn(){
  try { if (await Notification.requestPermission() !== 'granted') { render(); return toast('Nicht erlaubt. Du bekommst eine Mail.'); }
    await navigator.serviceWorker.register('sw.js'); const reg = await navigator.serviceWorker.ready, k = ui.bl.push || (await busFn('schluessel')).schluessel;
    const roh = Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const abo = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: roh});
    await sbRpc('push_an', {d: abo.toJSON()}); pushMerk(src.personId); render(); await busFn('test'); toast('Eingeschaltet, gleich kommt eine Testmitteilung'); }
  catch(e){ toast('Mitteilungen: ' + e.message); }
}
async function pushAus(still){
  try { const reg = await navigator.serviceWorker?.getRegistration(), abo = await reg?.pushManager?.getSubscription(); if (abo) { await sbRpc('push_aus', {adresse: abo.endpoint}); await abo.unsubscribe(); } } catch(e){}
  pushMerk(''); if (!still) { toast('Mitteilungen ausgeschaltet'); render(); }
}
const BL_ACTS = {
  blAbfahrt: id => blDialog(id, 'abfahrt'), blRueckgabe: id => blDialog(id, 'rueckgabe'), awNeu: awDialog, awWeg, awPruefen, blKmDialog, blExcel, pushAn, pushAus: () => pushAus(), pushNein: () => { pushMerk('nein'); render(); },
  buSub: id => { ui.buSub = id; render(); }, blFoto: id => { const i = id.indexOf('|'); blFotoZeigen(id.slice(0, i), id.slice(i + 1)); },
  blErledigt: async id => { try { await sbRpc('bl_mangel', {lid: id, erledigt: !ui.bl.logbuch.find(l => l.id === id).erledigtAm}); await buLaden(); } catch(e){ toast(e.message); } },
  blErinnern: async id => { const [bid, art] = id.split('|'); toast('Sende …'); try { await busFn('erinnern', {id: bid, art}); toast('Erinnerung verschickt'); } catch(e){ toast(e.message); } },
};
/* Spiele der eigenen Teams für den WhatsApp-Status (auch auswärts, mit Spielort). Die Karte erscheint nur, wenn ein eigenes Team spielt, im Fenster sind auch alle Heimspiele wählbar. Gleiche Spiele (Edge Function heimspiele) und gleiches Bild (heimspiele-widget.js) wie auf der Webseite */
const HS_TEAM = {'Herren 1. Mannschaft': 'H1', 'Herren 2a': 'H2', 'Herren 2b': 'H3', 'Frauen 1. Mannschaft': 'DAMEN1', 'Youth League A': 'A-Prom', 'Youth League B': 'YLB', 'Youth League C': 'YLC', 'Junioren Bb': 'B1', 'Junioren Cb': 'C1', 'Junioren Da': 'D-Prom', 'Junioren Db': 'D9b',
  'Juniorinnen FF-17': 'FF17', 'Juniorinnen FF-14': 'FF14', 'Juniorinnen FF-11': 'FF11', 'Senioren 30+': 'S30', 'Senioren 40+': 'S40', 'Senioren 50+': 'S50'};   // Name im Vereinsspielplan → Team in der App. Fehlt ein Team, erscheint die Karte dort nicht
const hsMeine = (hs, teamIds) => (hs?.eigene || []).filter(x => teamIds.includes(HS_TEAM[x.team]));
async function hsLaden(){
  if (ui.hs?.laden) return; const alt = ui.hs; ui.hs = {...(alt || {spiele: []}), laden: true};
  try {
    const r = await fetch(`${sbCfg()?.url || ''}/functions/v1/heimspiele`); if (!r.ok) throw new Error(r.status);
    const d = await r.json(), spiele = d.spiele || [], eigene = d.alle || spiele, meine = hsMeine({eigene}, spMeineTeams(S()).map(t => t.id));
    if (spiele.length || meine.length) await gsLadeJs('heimspiele-widget.js?v=' + encodeURIComponent(APP_VERSION), () => window.fcfHeimspiele);
    const alle = spiele.length ? await fcfHeimspiele.bilder(spiele) : [];
    ui.hs = {zeit: Date.now(), spiele, eigene, alle, klein: ((meine.length ? (await fcfHeimspiele.bilder(meine, meine.map(x => HS_TEAM[x.team])))[0] : null) || alle[0])?.url};
  } catch(e){ ui.hs = {...(alt || {spiele: []}), zeit: Date.now()}; }   // ohne Spielplan bleibt der letzte Stand oder die Karte fehlt
  if (ui.view === 'mein') render();
}
function hsKarte(teamIds){
  if (src?.kind !== 'sb') return '';
  if (!ui.hs || (!ui.hs.laden && Date.now() - ui.hs.zeit > 5 * 60e3)) setTimeout(hsLaden, 0);   // gespielte Spiele fallen auf dem Server nach 120 Minuten weg
  const mein = hsMeine(ui.hs, teamIds); if (!ui.hs?.klein || !mein.length) return '';
  return `<div class="card"><h2>${hsTitel(mein)}</h2><div class="hskarte"><img src="${ui.hs.klein}" alt="" data-act="hsDialog"><div>${mein.map(x => `<div class="hsmein"><b>${esc(buKurz(x.datum))}, ${esc(x.anstoss)}</b> <span style="display:inline-block">${esc(x.team)}</span><div class="hint">${esc(fcfHeimspiele.gegner(x))}${x.heim === false ? '<br>Auswärts: ' + esc(fcfHeimspiele.ort(x)) : ''}</div></div>`).join('')}</div></div>
    <button class="btn pri gross" style="width:100%;margin-top:14px" data-act="hsDialog">Im WhatsApp-Status teilen</button></div>`;
}
const hsTitel = l => `${l.length === 1 ? 'Dein Spiel' : 'Deine Spiele'} am ${esc(fcfHeimspiele.zeitraum([...new Set(l.map(x => x.datum))]))}`;
/* Bilder sind fertig, bevor der Knopf da ist: iPhones öffnen das Teilen-Menü nur direkt nach dem Antippen */
async function hsDialog(wahl){
  const meine = hsMeine(ui.hs, spMeineTeams(S()).map(t => t.id)), beide = meine.length && ui.hs.spiele.length, nurMein = meine.length > 0 && (wahl !== 'alle' || !beide);
  let b; try { b = nurMein ? await fcfHeimspiele.bilder(meine, meine.map(x => HS_TEAM[x.team])) : ui.hs.alle; } catch(e){ return toast('Das Bild konnte nicht erstellt werden'); }
  ui.hsBild = b; const teilen = fcfHeimspiele.kannTeilen(b), sichern = b.length > 1 ? 'Bilder speichern' : 'Bild speichern';
  const body = `${beide ? `<div class="seg etabs hswahl"><button type="button" class="${nurMein ? '' : 'on'}" data-act="hsDialog" data-id="alle">Alle Heimspiele</button><button type="button" class="${nurMein ? 'on' : ''}" data-act="hsDialog" data-id="mein">${new Set(meine.map(x => x.team)).size > 1 ? 'Nur meine Teams' : 'Nur mein Team'}</button></div>` : ''}
    <div class="hsbild${b.length > 1 ? ' mehr' : ''}">${b.map((d, i) => `<img src="${d.url}" alt="Statusbild ${b.length > 1 ? `${i + 1} von ${b.length} ` : ''}mit den Spielen">`).join('')}</div>
    ${teilen ? '<button type="button" class="btn pri gross" style="width:100%" data-act="hsTeilen">Im WhatsApp-Status teilen</button>' : ''}<button type="button" class="btn${teilen ? '' : ' pri gross'}" style="width:100%;margin-top:8px" data-act="hsSichern">${sichern}</button>
    <p class="hint" style="margin-bottom:0">${teilen ? 'Im Menü «Mein Status» wählen und senden. Fehlt das, wähle WhatsApp und dann «Mein Status».' : fcfHeimspiele.amHandy() ? 'Danach in WhatsApp unter «Aktuelles» als Status hinzufügen.' : 'Am Handy geht es direkt: Öffne FCF Staff dort und teile das Bild im WhatsApp-Status.'}</p>`;
  if ($('#dlg').open) $('#dlgBody').innerHTML = body; else dialog('Spiele teilen', body, '<button class="btn" value="cancel">Schliessen</button>');
}
const BU_ACTS = {
  ...FF_ACTS, ...TN_ACTS,
  ...BL_ACTS, hsDialog, hsTeilen: () => fcfHeimspiele.teile(ui.hsBild), hsSichern: () => fcfHeimspiele.laden(ui.hsBild),
  angNeu: () => angDialog(), angBearbeiten: angDialog, angVerkauf: angVerkaufDialog, angCode: angCodeDialog, angStorno: angStornoDialog, angNeuLaden: () => angLaden(), angZeigen: id => { ui.angId = id; ui.angSm = ''; render(); window.scrollTo(0, 0); },
  angAbgleich: () => { ui.angSm = $('#angSm').value; render(); }, angWeb: () => buCopy(wdCode(WIDGETS.findIndex(w => w[3] === 'angebote-widget.js')), 'Kopiert, auf der Webseite als HTML einfügen'),
  buTab: id => { ui.buTab = id; render(); }, buOeffnen: id => { ui.buTab = id; ui.view = 'buchungen'; render(); window.scrollTo(0, 0); }, buNeuLaden: () => buLaden(),
  buGeh: id => { ui[ui.buTab === 'bus' ? 'buBus' : 'buTest'] = id; render(); }, buTestNeu: buTestDialog, buBusNeu: id => buBusDialog(id), buAendern: id => buBusDialog('', id), buDetail, buJa: buJaDialog, buNein: id => buGrundDialog(id, false), buAbsage: id => buGrundDialog(id, true),
  buWeb: () => buCopy('<div class="fcf-belegung" data-ansicht="' + (ui.buTab === 'bus' ? 'busse' : 'kunstrasen') + '"></div>\n<script src="https://rggyh95wwz-netizen.github.io/fcf-budget-app/belegung-widget.js"><\/script>', 'Code kopiert'),
  buSperre: buSperreDialog, buZeitraum: buZeitraumDialog, buKalKopie: id => buCopy(buKalLink(id || $('#buKalTeam').value), 'Link kopiert'),
  buKopie: id => { const b = buFind(id); buCopy(`Heimteam: FC Frauenfeld, ${buName(b)}\nGastteam: ${b.gegner}\nDatum, Zeit: ${ppDatTxt(buTag(b.von))}, ${buZeit(b.von)}\nPlatz: Kleine Allmend, Kunstrasen${b.bemerkung ? '\nBemerkung: ' + b.bemerkung : ''}`, 'Angaben kopiert'); },
};
/* Hallenzeiten der eigenen Teams auf dem Start: aktueller oder nächster Winter, nur wenn «Für Trainer und auf der Webseite sichtbar» eingeschaltet ist */
async function hpStartLaden(datum){
  const h = ui.hpStart = {datum};
  try { const [winter, hallen, slots] = await Promise.all([`hp_winter?select=*&freigegeben=is.true&bis=gte.${datum}&order=von.asc`, 'hp_hallen?select=*', 'hp_slots?select=*'].map(x => sb(x))); Object.assign(h, {winter, hallen, slots, ok: true}); }
  catch(e){}   // Tabellen fehlen oder keine Verbindung: Start zeigt die Karte einfach nicht
  if (ui.view === 'mein') render();
}
function hpMeine(teamIds){
  if (src?.kind !== 'sb' || !teamIds.length) return null;
  const datum = ppIso(new Date()), h = ui.hpStart;
  if (!h || h.datum !== datum) { setTimeout(() => hpStartLaden(datum), 0); return null; }
  const w = h.ok && h.winter[0]; if (!w) return null;
  const l = h.slots.filter(s => s.winterId === w.id && teamIds.includes(s.teamId)).sort((a, b) => a.wochentag - b.wochentag || a.von.localeCompare(b.von));
  return l.length ? {datum, h, w, l} : null;
}
function hpStartKarte(teamIds){
  const m = hpMeine(teamIds); if (!m) return '';
  const {datum, h, w, l} = m, pause = (w.pausen || []).find(p => p.von <= datum && p.bis >= datum), laeuft = w.von <= datum && !pause, wt = ppWt(datum), mehrere = new Set(l.map(s => s.teamId)).size > 1;
  const zeile = s => { const ha = h.hallen.find(x => x.id === s.halleId) || {}, heute = laeuft && s.wochentag === wt && (!s.ab || s.ab <= datum);
    return `<div class="hpmein${heute ? ' heute' : ''}"><b>${PP_TAGE[s.wochentag]}</b><div><b>${esc(ha.name || '–')}${s.raum || hpFeld(ha) ? ', ' + esc(hpRaumTxt(s.raum, ha)) : ''}</b>${heute ? ' <span class="tag pau">Heute</span>' : ''}${s.provisorisch ? ' <span class="tag warn">provisorisch</span>' : ''}
      <div>${hpZeit(s.von)} bis ${hpZeit(s.bis)}${mehrere ? ` · ${esc(tname(s.teamId))}` : ''}${s.ab && s.ab > datum ? ` · ab ${hpDat(s.ab)}` : ''}</div>
      ${ha.kontakt || ha.telefon ? `<div class="hint">Kontakt: ${esc([ha.kontakt, ha.telefon].filter(Boolean).join(', '))}</div>` : ''}${ha.hinweis ? `<div class="hint">${esc(ha.hinweis)}</div>` : ''}${s.notiz ? `<div class="hint">${esc(s.notiz)}</div>` : ''}</div></div>`; };
  return `<div class="card"><h2>Winterplan <small>${w.von > datum ? 'ab ' + hpDat(w.von) : 'bis ' + hpDat(w.bis)}</small></h2>${pause ? `<div class="notice" style="margin-bottom:8px">${esc(pause.grund || 'Pause')} bis und mit ${hpDat(pause.bis)}: kein Training.</div>` : ''}${l.map(zeile).join('')}</div>`;
}
/* Start am Handy: Heute, nächste Termine, Aufgaben je eine Zeile, Schnellknöpfe. Details, Kontakte und Löschen erst nach dem Antippen. Am Computer bleibt V.mein mit den grossen Karten. */
const mhHandy = matchMedia('(max-width:800px),(display-mode:standalone) and (max-width:1100px)');
mhHandy.addEventListener('change', () => { if (src && ui.view === 'mein') render(); });
const mhZeile = (vorne, titel, info, act, id = '', extra = '') => `<button type="button" class="mhz" data-act="${act}" data-id="${esc(id)}" ${extra}>${vorne}<span><b>${esc(titel)}</b>${info ? `<small>${esc(info)}</small>` : ''}</span><i aria-hidden="true">›</i></button>`;
const mhTag = iso => `<span class="mhtag">${iso === ppIso(new Date()) ? 'Heute' : PP_TAGE[ppWt(iso)]}<b>${ppDat(iso).getDate()}.${ppDat(iso).getMonth() + 1}.</b></span>`;
const mhOrt = (q, h) => { const ha = h.hallen.find(x => x.id === q.halleId) || {}; return [ha.name || 'Ort offen', q.raum || hpFeld(ha) ? hpRaumTxt(q.raum, ha) : ''].filter(Boolean).join(', '); };
/* Trainings aus dem Winterplan, Tag für Tag ohne Pausen */
function mhTrainings(m, max){
  const out = []; if (!m) return out;
  for (let d = m.w.von > m.datum ? m.w.von : m.datum; d <= m.w.bis && out.length < max; d = buPlus(d, 1)) if (!(m.w.pausen || []).some(p => p.von <= d && p.bis >= d))
    m.l.filter(q => q.wochentag === ppWt(d) && (!q.ab || q.ab <= d)).forEach(q => out.push({iso: d, zeit: hpZeit(q.von), q}));
  return out;
}
/* Eigene Buchungen. Mehrere Busse für dieselbe Fahrt sind ein Eintrag */
function mhBuchungen(){
  if (!ui.bu) { setTimeout(buLaden, 0); return []; } if (!ui.bu.ok || ui.bu.err) return [];
  const g = new Map();
  ui.bu.buchungen.filter(b => b.mein && b.art !== 'sperre' && b.status !== 'abgesagt' && new Date(b.bis) > new Date()).forEach(b => { const k = b.art === 'bus' ? [b.teamId, b.status, buTag(b.von), buTag(b.bis), buZiel(b)].join('|') : b.id; g.set(k, (g.get(k) || []).concat(b)); });
  return [...g.values()];
}
const mhBusse = l => [...new Set(l.map(b => buBus(b.objekt)))].join(' und ');
const mhIds = l => l.map(b => b.id).join('|');
function mhTermine(teamIds, m, bu, ohne = ''){   // liefert [heutiges Training, nächste Termine]. ohne = Datum des nächsten Spiels, das schon in einer eigenen Karte steht
  const heute = ppIso(new Date()), platz = (ui.heute?.datum === heute && ui.heute.j) || {}, spiele = hsMeine(ui.hs, teamIds).filter(x => x.datum !== ohne && !(x.datum === heute && (platz.spiele || []).some(y => y.teamId === HS_TEAM[x.team])));
  const tr = mhTrainings(m, 12).filter(t => !(t.iso === heute && (platz.training || []).some(y => y.teamId === t.q.teamId)));
  const tHeute = tr.filter(t => t.iso === heute), tRest = tr.filter(t => t.iso !== heute);
  const andere = [...spiele.map(x => ({iso: x.datum, zeit: x.anstoss, html: mhZeile(mhTag(x.datum), `${x.team}, ${x.anstoss}`, `${fcfHeimspiele.gegner(x)}${x.heim === false ? ', auswärts: ' + fcfHeimspiele.ort(x) : ''}`, 'hsDialog', 'mein')})),
    ...bu.filter(l => l[0].art === 'bus' || buTag(l[0].von) !== ohne).filter(l => l[0].art === 'bus' ? !(buTag(l[0].von) <= heute && l.every(b => blMeine().includes(b))) : !(ui.hs?.eigene || []).some(x => HS_TEAM[x.team] === l[0].teamId && x.datum === buTag(l[0].von))).map(l => { const b = l[0], bus = b.art === 'bus', tag = buTag(b.von), bis = buTag(b.bis);
      const zeit = b.zeitOffen ? 'Zeit offen' : bus ? 'ab ' + buZeit(b.von) : buZeit(b.von);
      return {iso: tag < heute ? heute : tag, zeit: tag < heute || b.zeitOffen ? '' : buZeit(b.von), html: mhZeile(mhTag(tag < heute ? heute : tag), bus ? `Busfahrt ${[b.teamId || buName(b), b.ort || b.gegner].filter(Boolean).join(', ')}` : `Testspiel ${b.teamId || ''}, ${zeit}`,
        [b.status === 'bestaetigt' ? '' : BU_STATUS[b.status][0], bus ? mhBusse(l) : b.gegner ? 'gegen ' + b.gegner : '', bus ? (bis > tag ? `bis ${buKurz(bis)}` : zeit) : ''].filter(Boolean).join(', '), 'mhFahrt', mhIds(l))}; })].sort((a, b) => a.iso.localeCompare(b.iso) || a.zeit.localeCompare(b.zeit));
  const trZ = tRest.map(t => ({iso: t.iso, zeit: t.zeit, html: mhZeile(mhTag(t.iso), `Training ${t.q.teamId}, ${t.zeit}`, mhOrt(t.q, m.h) + (t.q.provisorisch ? ', provisorisch' : ''), 'mhTraining', `${t.q.id}|${t.iso}`)}));
  const alle = ui.mhAlle, l = [...trZ.slice(0, alle ? 8 : 2), ...andere.slice(0, alle ? 50 : 2)].sort((a, b) => a.iso.localeCompare(b.iso) || a.zeit.localeCompare(b.zeit)), mehr = trZ.length > 2 || andere.length > 2;
  const pause = m && (m.w.pausen || []).find(p => p.von <= heute && p.bis >= heute);
  return [(tHeute.length ? `<div class="card mhk mhheute"><h2><span class="tag pau">Heute Training</span></h2>${tHeute.map(t => mhZeile('', `${hpZeit(t.q.von)} bis ${hpZeit(t.q.bis)}`, `${t.q.teamId}, ${mhOrt(t.q, m.h)}${t.q.provisorisch ? ', provisorisch' : ''}`, 'mhTraining', `${t.q.id}|${t.iso}`)).join('')}${[...new Set(tHeute.map(t => t.q.teamId))].map(taHeute).join('')}</div>` : ''),
    (l.length ? `<div class="card mhk"><h2>Nächste Termine${mehr ? `<button type="button" data-act="mhAlle">${alle ? 'Weniger' : 'Alle ›'}</button>` : ''}</h2>${pause ? `<div class="hint">${esc(pause.grund || 'Pause')} bis und mit ${buKurz(pause.bis)}: kein Training</div>` : ''}${l.map(x => x.html).join('')}</div>` : '')];
}
/* Aufgaben: gleiche Aufgaben mehrerer Teams stehen in einer Zeile */
function mhAufgaben(s, hj, p, bu){
  const l = [], z = (ic, titel, info, act, id, extra) => l.push(mhZeile(`<span class="mhi">${ico(ic)}</span>`, titel, info, act, id, extra)), nurLesen = readOnly();
  const fehlt = profilFehlt(p); if (fehlt.length) z('personen', 'Profil ergänzen', 'Es fehlt: ' + fehlt.join(', '), 'nav', '', 'data-v="personen"');
  const offen = ui.bu?.ok && !ui.bu.err ? ui.bu.buchungen.filter(b => b.status === 'angefragt' && b.art !== 'sperre' && buDarf(b)).length : 0;
  if (offen) z('buchungen', `${offen} ${offen === 1 ? 'Anfrage wartet' : 'Anfragen warten'} auf dich`, 'Testspiele und Busse', 'nav', '', 'data-v="buchungen"');
  if (!nurLesen) {
    bu.filter(g => g[0].art === 'bus' && buAktiv(g[0]) && g.some(b => b.zeitOffen)).forEach(g => z('bus', 'Zeit der Busfahrt eintragen', `${g[0].ort || g[0].gegner || buName(g[0])}, ${mhBusse(g.filter(b => b.zeitOffen))}, ${buKurz(buTag(g[0].von))}`, 'mhFahrt', mhIds(g)));
    if (awKarte(true)) z('person', 'Führerausweis fotografieren', ui.bl.ausweis?.status === 'zurueck' ? 'Bitte neue Fotos: ' + ui.bl.ausweis.grund : 'Einmal nötig für deine Busfahrt', 'awNeu');
    bu.filter(g => g[0].art === 'bus').forEach(g => { const x = g.filter(b => buAktiv(b) && ['fehlt', 'zurueck'].includes(ui.bl?.stand[b.id]) && !ui.bl.fahrer.includes(b.id));
      if (x.length) z('person', 'Führerausweis fehlt', `${[...new Set(x.map(b => b.fahrer).filter(Boolean))].join(', ') || 'Fahrerin oder Fahrer'}, für ${x[0].ort || x[0].gegner || buKurz(buTag(x[0].von))}`, 'mhFahrt', mhIds(g)); });
  }
  const gs = (s.gutscheine || []).filter(g => g.personId === src?.personId && gsStatus(g) === 'versendet');
  if (gs.length) z('gutschein', gs.length === 1 ? `Gutschein über CHF ${chf0(gs[0].betrag)}` : `${gs.length} Gutscheine einlösen`, gs.length === 1 ? `Gültig bis ${gsDatum(gs[0].gueltigBis)}` : 'Für Trainer-Kleider', gs.length === 1 ? 'gsZeigen' : 'tsOpen', gs.length === 1 ? gs[0].id : gs[0].teamId);
  const teams = spMeineTeams(s), gr = new Map();
  ztDaten(s, hj).mein.forEach(it => { const leer = it.art === 'S' && /^noch nichts/.test(it.info), t = it.art === 'E' ? (it.st === 'fehlt' ? 'Einsätze erfassen' : 'Entschädigung prüfen: Stimmt das?') : leer ? 'Quittungen erfassen' : 'Teamspesen einreichen'; gr.set(t, (gr.get(t) || []).concat(it)); });
  [...gr].forEach(([t, x]) => { const E = x[0].art === 'E', tid = x.length === 1 && teams.find(y => y.name === x[0].titel)?.id;
    z(E ? 'erfassung' : 'spesen', t, x.length === 1 ? `${x[0].titel}${/Rückfrage/.test(x[0].info) ? ', Rückfrage vom Bereich' : ''}` : x.map(y => y.titel).join(', '), tid ? (E ? 'erTeamOpen' : 'meinSpesen') : 'nav', tid || '', tid ? '' : `data-v="${E ? 'erfassung' : 'spesen'}"`); });
  trAlle(s).filter(t => t.id !== trTeam(s)?.id).forEach(t => { if (trOffen(t.id, true)) z('teamseite', t.name, 'Teamspesen einreichen', 'meinSpesen', t.id); });
  if (!l.length) return '';
  const auf = ui.mhAuf || l.length <= 3;
  return `<div class="card mhk"><h2>Zu erledigen${l.length > 3 ? `<button type="button" data-act="mhAuf">${auf ? 'Weniger' : `Alle ${l.length} ›`}</button>` : `<small>${l.length}</small>`}</h2>${(auf ? l : l.slice(0, 3)).join('')}</div>`;
}
const MH_ACTS = {
  mhAlle: () => { ui.mhAlle = !ui.mhAlle; render(); }, mhAuf: () => { ui.mhAuf = !ui.mhAuf; render(); },
  mhSaison: () => dialog('Saison und Halbjahr', `<div class="form"><label class="w2">Saison<select data-act="saison">${D.saisons.map(s => `<option value="${s.id}" ${s.id === S().id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><label class="w2">Halbjahr<select data-act="hj">${Object.entries(HJ).map(([k, v]) => `<option value="${k}" ${(ui.hj || 'H1') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>`, '<button class="btn pri" value="cancel">Fertig</button>'),
  mhTraining: id => { const [sid, iso] = id.split('|'), h = ui.hpStart, q = h.slots.find(x => x.id === sid), ha = h.hallen.find(x => x.id === q.halleId) || {}, z = (k, v) => v ? `<span class="muted">${k}</span><b>${v}</b>` : '';
    dialog(`Training ${tname(q.teamId)}`, `<div class="budat">${z('Wann', esc(`${ppDatTxt(iso)}, ${hpZeit(q.von)} bis ${hpZeit(q.bis)}`))}${z('Ort', esc(mhOrt(q, h)))}${z('Adresse', esc(ha.adresse || ''))}${z('Kontakt', esc(ha.kontakt || ''))}${z('Telefon', ha.telefon ? `<a class="hptel" href="tel:${esc(ha.telefon.replace(/[^+\d]/g, ''))}">${esc(ha.telefon)}</a>` : '')}${z('Hinweis', esc([ha.hinweis, q.notiz].filter(Boolean).join(' ')))}${q.provisorisch ? z('Stand', 'provisorisch') : ''}</div>`, '<button class="btn" value="cancel">Schliessen</button>'); },
  mhFahrt: id => { const l = id.split('|').map(buFind).filter(Boolean); if (!l.length) return; const b0 = l[0], bus = b0.art === 'bus';
    dialog(bus ? `Busfahrt ${b0.ort || b0.gegner || ''}` : 'Testspiel', `<p style="margin:0 0 12px"><b>${esc(buName(b0))}${bus ? '' : b0.gegner ? ' gegen ' + esc(b0.gegner) : ''}</b></p>${l.map(b => { const darf = buAktiv(b) && !src.vorschau && (b.mein || buDarf(b));
      return `<div class="mhfahrt">${bus ? `<b>Bus ${esc(buBus(b.objekt))}</b> ` : ''}<span class="tag ${BU_STATUS[b.status][1]}">${BU_STATUS[b.status][0]}</span><div>${esc(buWann(b))}${b.spielzeit ? ', Spiel ' + esc(b.spielzeit) : ''}</div>${b.fahrer && bus ? `<div class="hint">Fahrer/in: ${esc([b.fahrer, b.fahrerTel].filter(Boolean).join(', '))}</div>` : ''}<div class="hint">${esc([buVerband(b), b.status === 'angefragt' ? (bus ? 'Wartet auf die Geschäftsstelle. Der Bus ist für dich reserviert.' : 'Wartet auf den Spiko. Der Slot ist für dich reserviert.') : '', b.grund ? 'Grund: ' + b.grund : '', bus ? 'Kosten: ' + buKosten(b) : ''].filter(Boolean).join(' · '))}</div>${bus && awHinweis(b) ? `<div class="neg" style="font-size:13px">${esc(awHinweis(b))}</div>` : ''}${bus && b.status === 'bestaetigt' ? buNachbarn(b) : ''}
        ${darf ? `${bus ? `<button class="btn${b.zeitOffen ? ' pri' : ''}" value="aend|${esc(b.id)}">${b.zeitOffen ? 'Zeit eintragen' : 'Ändern'}</button>` : ''}<button class="btn" value="ab|${esc(b.id)}">Löschen …</button>` : ''}</div>`; }).join('')}`,
      '<button class="btn" value="cancel">Schliessen</button>', v => { const [was, bid] = v.split('|'); was === 'aend' ? buBusDialog('', bid) : buGrundDialog(bid, true); }); },
};
