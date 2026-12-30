"use strict";
/* ----- Trainer: Spiele, Spielerinnen und Spieler des gewählten Teams (Start, «Spieler», «Spiele») ----- */
/* Kader laden (Fotos, Geburtstage), liefert null, solange er noch kommt */
function trKader(tid){
  if (!foDarf()) return []; if (ui.foRows && ui.nlSp) return nlSpieler(tid);
  if (!ui.trLaedt) { ui.trLaedt = true; aufLaden().catch(() => { ui.foRows ||= []; ui.nlSp ||= []; }).finally(() => { ui.trLaedt = false; if (['mein', 'teamseite', 'spiele'].includes(ui.view)) render(); }); }
  return null;
}
/* Gespeicherte Spiele, Rückennummern und Spielplan. Läuft die Aufstellung schon, gilt deren Stand. */
function trDaten(tid){
  let d = ui.trD; if (d?.tid !== tid) d = ui.trD = {tid, zeit: 0, sp: null, nr: {}, plan: []};
  if (!d.laden && Date.now() - d.zeit > 120e3) {
    d.laden = true; const t = encodeURIComponent(tid);
    Promise.all([sb(`au_spiele?select=id,datum,zeit,gegner,variante,n,s,u&teamId=eq.${t}&order=datum.desc.nullsfirst&limit=80`).catch(() => null), sb(`au_team?select=nummern&teamId=eq.${t}`).catch(() => null), fcfAuf.spielplan(tid)])
      .then(([sp, tm, plan]) => { d.fehler = !sp; d.sp = sp || d.sp || []; if (tm) d.nr = tm[0]?.nummern || {}; d.plan = plan; }).finally(() => { d.laden = false; d.zeit = Date.now(); if (ui.trD === d && ['mein', 'teamseite', 'spiele'].includes(ui.view)) render(); });
  }
  try { const l = $('#auf iframe')?.contentWindow.fcfStand?.(); if (l?.tid === tid) { d.sp = l.sp; d.nr = l.nr; } } catch(e){}
  return d;
}
const trStand = g => { const T = g.s?.tore || []; return T.length || g.s?.kom || g.u?.base > 0 ? [T.filter(x => x.wir).length, T.filter(x => !x.wir).length] : null; };
const trGeplant = g => { const s = g.s; if (!s) return false; return g.n === 11 ? (s.E || []).some(x => x != null) : g.n === 7 || g.n === 9 ? (s.V || []).flat(2).some(x => x != null) : (s.B || []).some(b => b.m?.length); };
const trTore = g => { const m = new Map(); (g.s?.tore || []).filter(x => x.wir && !x.eigen && x.s != null).forEach(x => { const n = g.s.L?.[x.s]; if (n) m.set(n, (m.get(n) || 0) + 1); }); return [...m].map(([n, k]) => n + (k > 1 ? ' ' + k : '')).join(', '); };
/* Kommende und vergangene Spiele: gespeicherte, dazu Spielplan (football.ch) und gebuchte Testspiele, die noch nicht erfasst sind */
function trSpiele(tid){
  const d = trDaten(tid), heute = ppIso(new Date()), sp = (d.sp || []).map(g => ({d: g.datum || '', z: g.zeit || '', g: g.gegner || '', g0: g})), tag = new Set(sp.filter(x => x.g).map(x => x.d));
  if (!ui.bu) setTimeout(buLaden, 0);
  const plan = d.plan.filter(p => p.d >= heute && !tag.has(p.d)), frei = new Set([...tag, ...plan.map(p => p.d)]);
  const test = (ui.bu?.ok && !ui.bu.err ? ui.bu.buchungen : []).filter(b => b.art === 'testspiel' && b.teamId === tid && b.gegner && b.status !== 'abgesagt' && buTag(b.von) >= heute && !frei.has(buTag(b.von))).map(b => ({d: buTag(b.von), z: buZeit(b.von), g: b.gegner, ort: '', heim: true, art: 'test'}));
  sp.forEach(x => { const p = d.plan.find(p => p.d === x.d); if (p) Object.assign(x, {heim: p.heim, art: p.art, ort: p.ort}); });
  const neu = l => l.sort((a, b) => (a.d || '9').localeCompare(b.d || '9') || a.z.localeCompare(b.z) || (a.g0?.variante || '').localeCompare(b.g0?.variante || ''));
  return {laedt: d.sp === null, fehler: d.fehler, kommend: neu([...sp.filter(x => !x.d || x.d >= heute), ...plan, ...test]), vorbei: neu(sp.filter(x => x.d && x.d < heute)).reverse()};
}
const trSpielInfo = x => [x.z === 'offen' ? 'Zeit offen' : x.z, x.heim === false ? `auswärts${x.ort ? ' in ' + x.ort : ''}` : x.heim ? 'Heimspiel' : '', x.art === 'test' ? 'Testspiel' : x.art === 'cup' ? 'Cup' : '', x.g0?.variante || ''].filter(Boolean).join(', ');
const trStart = x => JSON.stringify(x.g0 ? {id: x.g0.id} : {plan: {d: x.d, z: x.z === 'offen' ? '' : x.z, g: x.g, ort: x.ort || ''}});
function trSpielZeile(x, vorbei){
  const s = x.g0 && trStand(x.g0), t = x.g0 && trTore(x.g0), heute = x.d === ppIso(new Date());
  const rechts = s ? `<span class="trr ${s[0] > s[1] ? 'ja' : s[0] < s[1] ? 'nein' : ''}">${s[0]}:${s[1]}</span>` : vorbei ? '<span class="btn sm">Eintragen</span>' : x.g0 && trGeplant(x.g0) ? '<span class="tag pau">✓ geplant</span>' : `<span class="btn sm${heute ? ' pri' : ''}">Planen</span>`;
  return `<button type="button" class="trz" data-act="trSpiel" data-v="${esc(trStart(x))}">${x.d ? mhTag(x.d) : '<span class="mhtag">Datum<b>offen</b></span>'}<span><b>${esc(x.g || 'Gegner offen')}</b><small>${esc(vorbei ? (s ? (t ? 'Tore: ' + t : '') : 'Resultat fehlt') || trSpielInfo(x) : trSpielInfo(x))}</small></span>${rechts}</button>`;
}
V.berichte = () => {
  if (!mbDarf() && rolle() !== 'medien') return pageTop('News', false) + '<div class="card empty">News und Matchberichte sind für dich nicht freigeschaltet.</div>';
  if (window.fcfBerichte) return fcfBerichte.ansicht();
  const v = '?v=' + encodeURIComponent(APP_VERSION);
  if (!ui.mbLaedt) { ui.mbLaedt = true; gsLadeJs('bericht/ansicht.js' + v, () => window.FCFB).then(() => gsLadeJs('matchberichte.js' + v, () => window.fcfBerichte)).then(() => { if (ui.view === 'berichte') render(); }).catch(e => toast(e.message)).finally(() => { ui.mbLaedt = false; }); }
  return pageTop('News', false) + '<div class="card"><p class="muted">Lade …</p></div>';
};
V.spiele = () => {
  const t = trAn() && trTeam(); if (!t || !nlDarf()) return pageTop('Spiele', false) + '<div class="card empty">Spiele gibt es für Trainer mit einem Team.</div>';
  const {laedt, fehler, kommend, vorbei} = trSpiele(t.id), top = pageTop('Spiele', false, false, readOnly() ? '' : '<button class="btn" data-act="trNeu">+ Spiel</button>');
  if (laedt) return top + '<div class="card"><p class="muted">Lade …</p></div>';
  const alle = ui.trAlt || vorbei.length <= 8;
  return top + `${fehler ? '<div class="notice warn">Die gespeicherten Spiele konnten nicht geladen werden. Bitte lade die Seite neu.</div>' : ''}<div class="trg"><div><div class="card mhk"><h2>Kommende</h2>${kommend.map(x => trSpielZeile(x)).join('') || '<p class="muted" style="margin:0">Im Spielplan von football.ch steht noch kein Spiel. Mit «+ Spiel» trägst du selber eines ein.</p>'}</div></div>
    <div><div class="card mhk"><h2>Vergangene${alle ? '' : `<button type="button" data-act="trAlt">Alle ${vorbei.length} ›</button>`}</h2>${(alle ? vorbei : vorbei.slice(0, 8)).map(x => trSpielZeile(x, true)).join('') || '<p class="muted" style="margin:0">Hier erscheinen die Spiele, die du in der App erfasst hast.</p>'}</div>
    ${mbDarf() && src.mb.teams.some(x => x.id === t.id) ? `<div class="card mhk"><button type="button" class="trz" style="border:0;padding:0;grid-template-columns:minmax(0,1fr) auto" data-act="nav" data-v="berichte"><span><b>News und Matchberichte</b><small>Für die Webseite schreiben</small></span><span class="muted">›</span></button></div>` : ''}
    ${trNummern(t) ? `<div class="card mhk"><button type="button" class="trz" style="border:0;padding:0;grid-template-columns:minmax(0,1fr) auto" data-act="trRang"><span><b>Resultate und Rangliste</b><small>Offizielle Resultate von football.ch</small></span><span class="muted">›</span></button></div>` : ''}</div></div>`;
};
/* Teamnummern bei football.ch, gleich wie in team-widget.js */
const TR_FB = {FF17: '57961', FF14: '74757', FF11: '51477', DAMEN1: '51475', S30: '40516', S40: '40517', S50: '55320', 'A-Prom': '72451,78195', YLB: '40519', YLC: '40522', B1: '62752', C1: '40524', 'D-Prom': '40527', D9b: '40528,74756', D7: '40526,74898,42164', E: '40529,40531,40532,40530', F: '71636,40533,40534,43770,57959', G: '60520,71431,71432', H1: '40509', H2: '40515', H3: '40514'};
/* Neue Teams: Nummer aus der Teamliste, ausser das Team läuft über einen anderen Verein */
const trNummern = t => TR_FB[t?.id] || (t && !D.einstellungen.teamSysteme?.[t.id]?.ccVerein && t.ccTeamId) || '';
function trRang(){
  const t = trTeam(), l = trNummern(t).split(',').filter(Boolean), u = nr => `https://widget.football.ch/Widgets.aspx/v-1784/t-${nr}/a-trr/`; if (!l.length) return;
  dialog('Resultate und Rangliste', `${l.length > 1 ? `<div class="trb" style="margin:0 0 10px">${l.map((nr, i) => `<button type="button" class="btn sm" onclick="this.closest('dialog').querySelector('iframe').src='${u(nr)}'">Mannschaft ${i + 1}</button>`).join('')}</div>` : ''}<iframe src="${u(l[0])}" title="Resultate und Rangliste von football.ch" sandbox="allow-scripts allow-same-origin allow-popups" style="width:100%;height:62vh;border:0;background:#fff;border-radius:8px"></iframe>`, '<button class="btn" value="cancel">Schliessen</button>');
}
function aufOeffnen(x){
  const w = $('#auf iframe')?.contentWindow; if (w?.fcfOeffne) { ui.aufStart = null; w.fcfOeffne(x); } else ui.aufStart = x;
  ui.view = 'aufstellung'; ui.sheet = false; render(); window.scrollTo(0, 0);
}
const TR_ACTS = el => ({
  trSpiel: () => aufOeffnen(JSON.parse(el.dataset.v)), trNeu: () => aufOeffnen({neu: 1}), trNummern: () => aufOeffnen({nummern: 1}), trRang, trAlt: () => { ui.trAlt = true; render(); },
  trTab: () => { ui.trTab = el.dataset.v; render(); }, trHilf: () => { ui.trTab = 'spieler'; ui.view = 'teamseite'; render(); window.scrollTo(0, 0); }
});
/* Kreis mit Foto und Rückennummer, ohne Foto nur die Nummer oder die Anfangsbuchstaben */
function trKreis(m, nr, heute){
  const u = foUrl(m);
  return `<span class="trk${heute ? ' heute' : ''}">${u ? `<img src="${esc(u)}" alt="" loading="lazy">${nr ? `<b>${esc(nr)}</b>` : ''}` : nr ? esc(nr) : esc(((m.vorname || '')[0] || '') + ((m.nachname || '')[0] || ''))}</span>`;
}
const trSort = (l, nr) => [...l].sort((a, b) => (+nr[a.ccId] || 999) - (+nr[b.ccId] || 999) || (a.vorname || '').localeCompare(b.vorname || '', 'de'));
/* Geburtstage seit dem letzten bis zum nächsten Training. Ohne sichtbaren Trainingsplan: 7 Tage zurück und voraus. */
function trGeburtstage(l, m){
  const heute = ppIso(new Date()), pause = d => (m.w.pausen || []).some(p => p.von <= d && p.bis >= d); let von = '', bis = '';
  if (m) {
    bis = mhTrainings(m, 12).find(t => t.iso > heute)?.iso || '';
    for (let k = 1, d = buPlus(heute, -1); k <= 35 && !von; k++, d = buPlus(d, -1)) if (d >= m.w.von && d <= m.w.bis && !pause(d) && m.l.some(q => q.wochentag === ppWt(d) && (!q.ab || q.ab <= d))) von = d;
  }
  if (!von) von = buPlus(heute, -7); if (!bis || bis > buPlus(heute, 35)) bis = buPlus(heute, 7);
  const tage = new Map(); for (let d = von; d <= bis; d = buPlus(d, 1)) { tage.set(d.slice(5), d); if (d.slice(5) === '02-28' && buPlus(d, 1).slice(5) !== '02-29') tage.set('02-29', d); }
  return {von, bis, l: l.filter(p => /^\d{4}-\d\d-\d\d/.test(p.geburtstag || '') && tage.has(p.geburtstag.slice(5, 10))).map(p => { const d = tage.get(p.geburtstag.slice(5, 10)); return {p, d, alter: +d.slice(0, 4) - +p.geburtstag.slice(0, 4), heute: d === heute}; }).sort((a, b) => a.d.localeCompare(b.d))};
}
const trReiter = () => `<div class="trtab" role="group" aria-label="Bereich">${[['spieler', 'Spieler'], ['staff', 'Staff'], ['budget', 'Budget']].map(([k, l]) => `<button type="button" data-act="trTab" data-v="${k}" class="${(ui.trTab || 'spieler') === k ? 'on' : ''}" aria-pressed="${(ui.trTab || 'spieler') === k}">${l}</button>`).join('')}</div>`;
function trTeamseite(s, t){
  const staff = ui.trTab === 'staff', top = pageTop('Spieler', false, false, !staff && nlDarf() && !readOnly() ? '<button class="btn" data-act="trNummern">Nummern</button>' : '') + trReiter();
  if (staff) {
    const l = [...s.zuordnungen.filter(z => z.teamId === t.id && z.personId === src.personId).map(z => [pname(idx.p[z.personId]), z.rolle || fname(z.funktionId)]), ...(src.besetzung || []).filter(b => b.saisonId === s.id && b.teamId === t.id && b.personId !== src.personId).map(b => [`${b.vorname || ''} ${b.nachname || ''}`.trim() || 'offen', b.rolle || b.funktion || ''])];
    return top + `<div class="card mhk"><h2>${esc(t.name)}, ${esc(s.name)}</h2>${l.map(([n, f]) => `<div class="trz" style="grid-template-columns:minmax(0,1fr)"><span><b>${esc(n)}</b><small>${esc(f)}</small></span></div>`).join('') || '<p class="muted">Noch niemand eingetragen.</p>'}</div>`;
  }
  const l = trKader(t.id); if (!l) return top + '<div class="card"><p class="muted">Lade …</p></div>';
  const nr = trDaten(t.id).nr; foUrls(l.map(m => m.ccId));
  return top + `<div class="card"><h2>${esc(t.name)} <small>${l.length}</small></h2>${l.length ? `<div class="trp">${trSort(l, nr).map(m => `<div>${trKreis(m, nr[m.ccId])}<b>${esc(m.vorname)}</b><br>${esc(m.nachname)}<small>Jg. ${esc(mgJahr(m.geburtstag))}</small></div>`).join('')}</div>` : '<p class="muted">Noch keine Spielerinnen und Spieler. Die Geschäftsstelle importiert sie aus Club Corner.</p>'}</div>
    <div class="card mhk trmehr">${mhZeile(`<span class="mhi">${ico('namen')}</span>`, 'Namen lernen', 'Zuordnen, Karteikarten und Memory', 'nav', '', 'data-v="namen"')}${bwDarf() ? mhZeile(`<span class="mhi">${ico('bewertung')}</span>`, 'Spielerbewertung', 'Jedes Halbjahr, nur für Trainer und Sportleitung', 'nav', '', 'data-v="bewertung"') : ''}</div>
    <details class="card trkost"${ui.trAb ? ' open' : ''} ontoggle="ui.trAb=this.open"><summary>Abgleich mit Club Corner und Sportmember<i>›</i></summary>${tsMitglieder(t)}</details>`;
}
/* Start für Trainer, am Computer in zwei Spalten, am Handy untereinander: Training, Spiel und Team zuerst, Kosten am Schluss */
V.mein = () => {
  const s = S(), pid = src?.personId, p = idx.p[pid] || {}, hj = ui.hj || 'H1', sb = src?.kind === 'sb', t = sb ? trTeam(s) : null, ids = t ? [t.id] : [], sport = trSport(t) && nlDarf();
  const m = hpMeine(ids), bu = sb && t ? mhBuchungen().filter(g => g[0].teamId === t.id) : [], heute = ppIso(new Date());
  const sp = sport ? trSpiele(t.id) : null, x = sp?.kommend.find(x => x.d), l = sport ? trKader(t.id) : null, nr = sport ? trDaten(t.id).nr : {};
  const bild = hsKarte(ids) && hsMeine(ui.hs, ids).some(h => h.datum === x?.d);
  const g = l?.length ? trGeburtstage(l, m) : null; if (l) foUrls(l.map(k => k.ccId));
  const spiel = !sport ? '' : `<div class="card"><h2>Nächstes Spiel<small style="margin-left:auto"><a data-act="nav" data-v="spiele" style="cursor:pointer">Alle Spiele ›</a></small></h2>${sp.laedt ? '<p class="muted" style="margin:0">Lade …</p>' : x ? (() => { const st = x.g0 && trStand(x.g0), gp = x.g0 && trGeplant(x.g0);
    return `<div class="trs">${esc(x.g || 'Gegner offen')}${st ? `, ${st[0]}:${st[1]}` : ''}</div><div>${x.d === heute ? '<b>Heute</b>' : esc(buKurz(x.d))}${trSpielInfo(x) ? ', ' + esc(trSpielInfo(x)) : ''}</div><div class="hint" style="margin-top:4px">${gp ? 'Aufstellung ist geplant.' : 'Aufstellung noch nicht geplant.'}</div>
    <div class="trb"><button class="btn pri" data-act="trSpiel" data-v="${esc(trStart(x))}">${gp ? (x.d === heute ? 'Zum Spiel' : 'Aufstellung ansehen') : 'Aufstellung planen'}</button>${bild ? '<button class="btn" data-act="hsDialog">Bild teilen</button>' : ''}</div>`; })() : `<p class="muted" style="margin:0">Im Spielplan steht noch kein Spiel.</p>${readOnly() ? '' : '<div class="trb"><button class="btn" data-act="trNeu">+ Spiel</button></div>'}`}</div>`;
  const kurz = mhHandy.matches ? 8 : 24, [tHeute, tDann] = sb && t ? mhTermine(ids, m, bu, x?.d) : ['', ''];
  const team = !sport ? '' : `<div class="card"><h2>Spieler${l ? ` <small>${l.length}</small>` : ''}<small style="margin-left:auto"><a data-act="trHilf" style="cursor:pointer">Alle ›</a></small></h2>${!l ? '<p class="muted" style="margin:0">Lade …</p>' : l.length ? `<div class="trp">${trSort(l, nr).slice(0, kurz).map(k => `<div>${trKreis(k, nr[k.ccId], g?.l.some(q => q.heute && q.p === k))}${esc(k.vorname)}</div>`).join('')}</div>` : '<p class="muted" style="margin:0">Noch keine Spielerinnen und Spieler. Die Geschäftsstelle importiert sie aus Club Corner.</p>'}
    <div class="trb"><button class="btn" data-act="nav" data-v="namen">Namen lernen</button>${bwDarf() ? '<button class="btn" data-act="nav" data-v="bewertung">Bewerten</button>' : ''}</div></div>`;
  const geb = g?.l.length ? `<div class="card mhk"><h2>Geburtstage<small style="margin-left:auto">${esc(buKurz(g.von))} bis ${esc(buKurz(g.bis))}</small></h2>${g.l.map(q => `<div class="trz">${trKreis(q.p, nr[q.p.ccId], q.heute)}<span><b>${esc(q.p.vorname)} ${esc(q.p.nachname)}</b><small>${q.d < heute ? 'wurde' : 'wird'} ${q.alter}</small></span>${q.heute ? '<span class="tag red">Heute</span>' : `<span class="muted">${esc(buKurz(q.d))}</span>`}</div>`).join('')}</div>` : '';
  const a = pid ? abrechnung(s, pid, hj) : {brutto: 0, netto: 0}, c = t ? spCalc(s, t.id, hj) : null, tk = c?.tk; if (t) bkBereit(s);   // Busfahrten zählen zur Teamkasse
  const kasse = tk?.max ? `<button type="button" class="card tkstart" data-act="nav" data-v="spesen">${ico('spesen')}<span>Teamkasse: <b${tk.frei < 0 ? ' class="neg"' : ''}>CHF ${chf0(Math.abs(tk.frei))} ${tk.frei < 0 ? 'überzogen' : 'frei'}</b></span><i>›</i></button>` : '';
  const kosten = `<details class="card trkost"${ui.trKost ? ' open' : ''} ontoggle="ui.trKost=this.open"><summary>${ico('spesen')}<span>Teamspesen und Entschädigung</span><i>›</i></summary><div class="mh2">${c ? `<button type="button" data-act="nav" data-v="spesen">Teamspesen<b>CHF ${chf0(c.belege)}</b>${c.ein.length} ${c.ein.length === 1 ? 'Quittung' : 'Quittungen'}</button>` : ''}<button type="button" data-act="nav" data-v="erfassung">Meine Entschädigung<b>CHF ${chf0(a.netto)}</b>${a.brutto ? (s.belege?.[hj]?.[pid]?.status === 'ausbezahlt' ? 'ausbezahlt' : 'voraussichtlich') : 'noch nichts erfasst'}</button></div>${lgKarte(s, pid, hj)}${ztListe(s, hj, true, true)}</details>`;
  const training = heuteKarte(ids, true) + tHeute;
  return `<div class="mhkopf"><h1>Hallo ${esc(p.vorname || '')}</h1><button type="button" data-act="mhSaison" aria-label="Saison und Halbjahr wählen">${esc(s.name.replace(/^Saison\s*/, ''))}, ${hj === 'H1' ? 'Vorrunde' : 'Rückrunde'} ▾</button></div>
    ${t ? '' : '<div class="card empty">Du bist in dieser Saison keinem Team zugeordnet.</div>'}
    <div class="trg"><div>${blKarten()}${training}${/data-act="taZeigen"/.test(training) ? '' : taKarte(t)}${spiel}${team}</div><div>${tDann}${geb}${mhAufgaben(s, hj, p, bu)}${ffStartKarte(trAlle(s))}${pushKarte(true)}${kasse}${kosten}</div></div>`;
};
/* Ausrüstungsgutschein statt Lohn: Wahl der Person für das gewählte Halbjahr */
function lgKarte(s, pid, hj){
  if (!lgAktiv() || !pid) return '';
  const a = abrechnung(s, pid, hj), b = s.belege?.[hj]?.[pid] || {}, w = lgWahl(s, pid, hj), g = lgGutschein(s, pid, hj);
  const zs = s.zuordnungen.filter(z => z.personId === pid); if (!zs.length) return '';
  const fix = b.status === 'ausbezahlt' || !!g || readOnly(), mx = lgMax();
  const info = w > 0 ? `<div class="mein-zahl" style="font-size:22px">CHF ${chf(a.gutschein || w)} als Gutschein</div><div class="hint">Deine Auszahlung ${esc(HJk[hj])} sinkt dafür um diesen Betrag.${a.gutschein < w ? ` Im Moment beträgt deine Entschädigung erst CHF ${chf(a.bruttoVoll)}, darum zählt nur dieser Betrag.` : ''}</div>`
    : '<div class="hint">Du bekommst deine ganze Entschädigung ausbezahlt.</div>';
  const st = g ? `<p class="hint">Gutschein erstellt: Code <code>${esc(g.code)}</code> · ${esc(GS_STATUS[gsStatus(g)]?.[0] || '')}</p>` : b.status === 'ausbezahlt' ? '<p class="hint">Dieses Halbjahr ist ausbezahlt, die Wahl ist fest.</p>' : '';
  const form = fix ? '' : `<div class="toolbar" id="lgForm" style="margin-top:10px;flex-wrap:wrap;align-items:center"><label class="hint" style="display:flex;gap:6px;align-items:center">CHF <input name="betrag" type="number" min="0" max="${mx}" step="10" value="${w > 0 ? w : ''}" placeholder="0" style="width:100px"></label><button class="btn pri" data-act="lgWaehlen" data-hj="${hj}">Speichern</button>${w > 0 ? `<button class="btn" data-act="lgWaehlen" data-hj="${hj}" data-null="1">Ganz auszahlen</button>` : ''}</div>`;
  return karte('🎽 Ausrüstung statt Lohn', `<p class="hint" style="margin:0 0 8px">Du kannst einen Teil deiner Entschädigung (höchstens CHF ${chf0(mx)} pro Halbjahr) als Gutschein für Arbeitsmittel beziehen, z. B. Trainerkleider oder Schuhe im Vereinsshop. Freiwillig, du kannst es bis zur Auszahlung ändern.</p>${info}${st}${form}<p class="hint" style="margin-top:8px">${esc(LG_HINWEIS)}</p>`);
}
/* Gutscheine auf «Mein Bereich»: einer gross, mehrere kompakt */
function gsMeinKompakt(s){
  const l = (s.gutscheine || []).filter(g => g.personId === src?.personId && gsStatus(g) === 'versendet');
  if (l.length < 2) return gsMeineBanner(s);
  return `<div class="card" style="border:2px solid var(--accent)"><h2>🎟 Deine Gutscheine für Trainer-Kleider <small>${l.length} offen</small></h2>${l.slice(0, 3).map(g => `<div class="mein-zeile"><div><b>CHF ${chf(g.betrag)} · ${esc(gsSet(g.setId)?.name || 'Gutschein')}</b><div class="hint">${esc(tname(g.teamId))} · gültig bis ${esc(gsDatum(g.gueltigBis))}</div></div><button class="btn pri" data-act="gsZeigen" data-id="${esc(g.id)}">Anzeigen</button></div>`).join('')}${l.length > 3 ? `<p class="hint" style="margin-top:8px"><a data-act="tsOpen" data-id="${esc(l[0].teamId)}" style="cursor:pointer">Alle ${l.length} Gutscheine auf der Team-Seite ›</a></p>` : ''}</div>`;
}
function meinProfil(){
  const s = S(), p = idx.p[src?.personId]; if (!p) return pageTop('Mein Profil', false) + '<div class="card empty">Dein Zugang ist mit keiner Person verknüpft. Melde dich bei der Vereinsadministration.</div>';
  const fehlt = profilFehlt(p), zs = s.zuordnungen.filter(z => z.personId === p.id);
  const f = (k, l, typ = 'text', cls = '', ph = '') => `<label class="${cls}"><span>${esc(l)}${PROFIL_PFLICHT.some(x => x[0] === k) ? ' <b class="neg">*</b>' : ''}</span><input name="${k}" type="${typ}" value="${esc(k === 'iban' ? ibanFormat(p[k]) : p[k] || '')}" placeholder="${esc(ph)}" data-prof autocomplete="${({adresse: 'street-address', plz: 'postal-code', ort: 'address-level2', email: 'email', telefon: 'tel'})[k] || 'off'}"></label>`;
  return pageTop('Mein Profil', false) + (fehlt.length ? `<div class="notice warn">Bitte ergänzen: <b>${esc(fehlt.join(', '))}</b></div>` : '') +
    `<div class="grid2"><div class="card"><h2>${esc(pname(p))} <small>Deine Angaben für Auszahlungen</small></h2>
      <div class="form" id="profForm">${f('adresse', 'Strasse und Nr.', 'text', 'w2')}${f('plz', 'PLZ', 'text', '', '8500')}${f('ort', 'Ort')}${f('email', 'E-Mail', 'email', 'w2')}${f('telefon', 'Telefon', 'tel')}
        ${f('iban', 'IBAN', 'text', 'w2', 'CH00 0000 0000 0000 0000 0')}${f('ahvNr', 'AHV-Nummer', 'text', '', '756.0000.0000.00')}</div>
      <div class="toolbar" style="margin-top:12px"><button class="btn pri" data-act="profSave">Speichern</button><span class="hint" id="profMsg"></span></div>
      <p class="hint">Diese Daten sehen nur du und die Vereinsadministration. Name, Diplome und Funktionen pflegt der Verein.</p></div>
    <div class="card"><h2>Im Verein</h2><table><tbody>
      <tr><td class="muted">J+S gültig bis</td><td>${p.jsBis ? jsBadge(p, s) + ' ' + esc(p.jsBis) : '<span class="muted">–</span>'}</td></tr>
      <tr><td class="muted">Diplome</td><td>${dipBadges(p, true) || '<span class="muted">–</span>'}</td></tr>
      ${zs.map(z => `<tr><td class="muted">${esc(tname(z.teamId))}</td><td>${esc(z.rolle || fname(z.funktionId))}</td></tr>`).join('')}
    </tbody></table><p class="hint">Stimmt etwas nicht? Melde dich bei deiner Bereichsleitung.</p></div></div>`;
}
function profSave(){
  const p = idx.p[src?.personId]; if (!p) return;
  const v = {}; document.querySelectorAll('#profForm [data-prof]').forEach(el => v[el.name] = el.value.trim());
  if (v.iban && !ibanOk(v.iban)) { $('#profMsg').innerHTML = '<span class="neg">Die IBAN stimmt nicht. Bitte prüfen (CH + 19 Zeichen).</span>'; $('#profForm [name=iban]').focus(); return; }
  if (v.email && !/^\S+@\S+\.\S+$/.test(v.email)) { $('#profMsg').innerHTML = '<span class="neg">Die E-Mail stimmt nicht.</span>'; return; }
  v.iban = v.iban.replace(/\s+/g, '').toUpperCase();
  Object.assign(p, v); persist(); render(); toast('Profil gespeichert');
}
/* Trainer: «Meine Entschädigung › Dokumente». Alle eigenen PDFs an einem Ort, einzeln oder pro Kalenderjahr als ZIP.
   Entschädigung und Lohnausweis: nur die eigene Person. Teamspesen und Materialquittungen: die eigenen Teams der jeweiligen Saison. */
function dokListe(pid){
  const p = idx.p[pid], out = [], nm = zipPName(p);
  const teamsVon = s => [...new Set((s.zuordnungen || []).filter(z => z.personId === pid).map(z => z.teamId))].filter(Boolean);
  (D.saisons || []).forEach(s => ['H1', 'H2'].forEach(hj => { const a = abrechnung(s, pid, hj); if (!a.brutto) return; const b = s.belege?.[hj]?.[pid] || {}, aus = b.status === 'ausbezahlt';
    out.push({k: `E|${s.id}|${hj}`, gruppe: 'ents', art: 'Entschaedigung', titel: `${s.name} · ${HJk[hj]}`, jahr: lwJahr(s, hj, pid), datum: b.datum || ntStdDatum(s, hj), person: nm, team: '', betrag: a.netto, status: aus ? 'ausbezahlt' : 'offen',
      info: `Brutto ${chf(a.brutto)}${a.ahv ? ` · AHV/ALV −${chf(a.ahv)}` : ''}`, beleg: [pid, s.id, hj], pdf: () => belegHTML(s, pid, hj)}); }));
  if (p) lwJahre().forEach(j => { const d = lwDaten(pid, j); if (!d.teile.length) return;
    out.push({k: `L|${j}`, gruppe: 'lw', art: 'Lohnausweis', titel: `Lohnausweis ${j}`, jahr: j, datum: `${j}-12-31`, person: nm, team: '', betrag: d.netto, status: d.offen ? 'Entwurf' : 'definitiv', info: `Nettolohn ${chf0(d.netto)}`, pdf: () => lwHTML(p, d, j)}); });
  (D.saisons || []).forEach(s => teamsVon(s).forEach(tid => ['H1', 'H2'].forEach(hj => { const a = spAbr(s, tid, hj); if (!a?.status || a.status === 'offen') return; const c = spCalc(s, tid, hj);
    out.push({k: `T|${s.id}|${tid}|${hj}`, gruppe: 'spesen', art: 'Teamspesen', titel: `${tname(tid)} · ${s.name} · ${HJk[hj]}`, jahr: lwNatJahr(s, hj), datum: a.ausbezahltAm || a.eingereichtAm || ntStdDatum(s, hj), person: tname(tid), team: idx.t[tid]?.id || tid, betrag: c.auszahlung, status: SP_STATUS[a.status]?.[0] || a.status,
      info: `${c.ein.length} ${c.ein.length === 1 ? 'Quittung' : 'Quittungen'}`, pdf: () => spesenHTML(s, tid, hj)}); })));
  const meine = new Set((D.saisons || []).flatMap(s => teamsVon(s).map(t => s.id + '|' + t))), ges = new Set();
  (D.matBuchungen || []).filter(b => b.typ === 'aus' && b.gruppe && meine.has(b.saison + '|' + b.teamId)).forEach(b => { if (ges.has(b.gruppe)) return; ges.add(b.gruppe);
    const q = matQuittungDaten(b.gruppe); if (!q) return;
    out.push({k: `M|${b.gruppe}`, gruppe: 'mat', art: 'Material', titel: `${q.team} · ${q.datum}`, jahr: +String(b.datum || '').slice(0, 4) || lwNatJahr({id: b.saison}, b.halbjahr), datum: b.datum, person: q.team, team: b.teamId, betrag: q.total, status: q.gratis ? 'Umlagerung' : 'Abgabe',
      info: q.zeilen.slice(0, 3).map(z => `${z.menge} × ${z.name}`).join(', ') + (q.zeilen.length > 3 ? ' …' : ''), pdf: async () => matQuittungHTML(q, await matFotoUrl(q.b0.beleg))}); });
  const namen = new Map();
  out.sort((a, b) => zipDatum(b.datum).localeCompare(zipDatum(a.datum))).slice().reverse().forEach(e => {
    const basis = `${zipDatum(e.datum)}_${e.art}_${zipTeil(e.person)}`, n = (namen.get(basis) || 0) + 1; namen.set(basis, n); e.name = `${basis}${n > 1 ? '_' + n : ''}.pdf`; });
  return out;
}
function meineBelege(){
  const pid = src?.personId, alle = dokListe(pid), jahre = [...new Set(alle.map(e => e.jahr))].filter(Boolean).sort((a, b) => b - a);
  if (ui.dokJahr && ui.dokJahr !== 'alle' && !jahre.includes(+ui.dokJahr)) ui.dokJahr = '';
  const jahr = ui.dokJahr || String(jahre[0] || 'alle'), l = alle.filter(e => jahr === 'alle' || e.jahr === +jahr);
  const zeile = e => `<div class="kl-zeile"><div class="kl-haupt"><b>${esc(e.titel)}</b><div class="hint">${esc(e.info)} · <span class="tag ${['ausbezahlt', 'definitiv', 'freigegeben'].includes(e.status) ? 'pau' : ''}">${esc(e.status)}</span></div></div>
    <div class="kl-betrag">CHF ${chf(e.betrag)}</div><div style="display:flex;gap:6px">${e.beleg ? `<button class="btn" data-act="beleg" data-id="${e.beleg[0]}" data-s="${e.beleg[1]}" data-hj="${e.beleg[2]}">Ansehen</button>` : ''}<button class="btn" data-act="dokPdf" data-k="${esc(e.k)}">📄 PDF</button></div></div>`;
  const teil = (g, titel, sub, leer) => { const x = l.filter(e => e.gruppe === g); return x.length || leer ? `<div class="card"><h2>${titel} <small>${sub}</small></h2>${x.length ? `<div class="kartenliste">${x.map(zeile).join('')}</div>` : `<p class="muted">${leer}</p>`}</div>` : ''; };
  return pageTop(src?.kind === 'sb' && istTrainer() ? 'Meine Entschädigung' : 'Meine Dokumente', false) + `<div class="card dokkopf"><h2>⬇ Herunterladen <small>alle deine PDFs an einem Ort</small></h2>
    <div class="toolbar" style="align-items:center"><label class="hint" style="display:flex;gap:6px;align-items:center">Jahr <select data-dokjahr>${jahre.map(j => `<option value="${j}" ${String(j) === jahr ? 'selected' : ''}>${j}</option>`).join('')}<option value="alle" ${jahr === 'alle' ? 'selected' : ''}>Alle Jahre</option></select></label>
      <button class="btn pri" data-act="dokZip" ${l.length ? '' : 'disabled'}>🗜 ${l.length} ${l.length === 1 ? 'Dokument' : 'Dokumente'} als ZIP</button></div>
    <p class="hint" style="margin-bottom:0">Das ZIP enthält alle Dokumente des Jahres als PDF: Auszahlungsbelege, Lohnausweis, Teamspesen-Abrechnungen und Materialquittungen deiner Teams. Belege und Lohnausweis enthalten deine IBAN und AHV-Nummer: gut aufbewahren und nur an die Steuerverwaltung weitergeben.</p></div>
    ${vbMeineKarte()}
    ${reglKarte(S())}
    ${fbMeineKarte()}
    ${teil('ents', '₣ Auszahlungen', 'ein Beleg pro Halbjahr', jahre.length ? 'Keine Auszahlung in diesem Jahr.' : 'Noch keine Auszahlungen. Sobald deine Einsätze erfasst sind, erscheint hier dein Beleg.')}
    ${teil('lw', '🧾 Lohnausweis', 'für die Steuererklärung, pro Kalenderjahr', '')}
    ${teil('spesen', '🧾 Teamspesen', 'eingereichte Abrechnungen deiner Teams', '')}
    ${teil('mat', '📦 Materialquittungen', 'Material, das deine Teams bekommen haben', '')}
    <p class="hint">Beträge sind voraussichtlich, bis der Verein ausbezahlt hat. Steht «Entwurf» auf dem Lohnausweis, ist noch nicht alles ausbezahlt. Fragen? Melde dich bei deiner Bereichsleitung.</p>`;
}
async function dokPdf(k){
  const e = dokListe(src?.personId).find(x => x.k === k); if (!e) return toast('Dokument nicht gefunden');
  try { pdfZeigen(await e.pdf(), e.name); } catch(err){ toast('PDF nicht möglich: ' + err.message); }
}
function dokZip(){
  const pid = src?.personId, alle = dokListe(pid), jahre = [...new Set(alle.map(e => e.jahr))].sort((a, b) => b - a), jahr = ui.dokJahr || String(jahre[0] || 'alle');
  const l = alle.filter(e => jahr === 'alle' || e.jahr === +jahr).sort((a, b) => a.name.localeCompare(b.name));
  zipErstellen(null, '', l, `Dokumente_${zipTeil(zipPName(idx.p[pid]))}_${jahr === 'alle' ? 'alle' : jahr}`);
}
/* Saison-Fahrplan (2.0): wo die Saison steht, von Funktionskatalog bis Auszahlung. Jeder Schritt führt zur passenden Seite. */
function saisonFahrplan(s, hj){
  const st = [], add = (titel, ok, txt, sub, v, extra = '') => st.push({titel, ok, txt, sub, v, extra});
  const nF = D.funktionen.length; add('Funktionskatalog', nF > 0, `${nF} Funktionen`, '', 'funktionen');
  const f = bFreigabe(s.id); add('Budget', !!f, f ? 'freigegeben' : bfOk() ? 'in Planung' : 'Budget-Matrix', f ? bZeit(f.am).split(',')[0] : '', 'budgetmatrix');
  if (vbBereit()) { const l = (ui.vb.l || []).filter(v => v.saisonId === s.id && v.status !== 'ersetzt'), ids = [...new Set(l.map(v => v.personId))], an = ids.filter(pid => vbAktuell(s.id, pid)?.status === 'angenommen').length;
    if (l.length) add('Vereinbarungen', an === ids.length, `${an} von ${ids.length} angenommen`, '', 'vereinbarungen');
    else add('Vereinbarungen', null, 'keine für diese Saison', '', 'vereinbarungen'); }
  const zs = entZuord(s, hj), n = zs.length, c = k => zs.filter(z => ENT_STUFEN.indexOf(entSt(s, hj, z)) >= ENT_STUFEN.indexOf(k)).length, hk = HJk[hj];
  const pe = personenMitBetrag(s, hj), aus = pe.filter(x => s.belege[hj]?.[x.p.id]?.status === 'ausbezahlt').length;
  add(`Einsätze ${hk}`, n > 0 && c('erfasst') === n, `${c('erfasst')} von ${n} erfasst`, 'Team-Seite, NDS-Import', 'erfassung', `data-hj="${hj}"`);
  add('Bestätigen', n > 0 && c('bestaetigt') === n, `${c('bestaetigt')} von ${n}`, 'Bereiche', 'erfassung', `data-hj="${hj}"`);
  add('Freigeben', n > 0 && c('freigegeben') === n, `${c('freigegeben')} von ${n}`, 'Vorstand', 'erfassung', `data-hj="${hj}"`);
  add('Auszahlen', pe.length > 0 && aus === pe.length, `${aus} von ${pe.length} Belegen`, 'Zahlungslauf', zlDarf() ? 'zahlungslauf' : 'auszahlung', `data-hj="${hj}"`);
  const jetzt = st.findIndex(x => x.ok === false);
  return `<div class="card fahrplan"><h2>Saison-Fahrplan ${esc(String(s.name).replace(/^Saison\s*/, ''))} <small>${esc(HJ[hj])} · Klick auf einen Schritt öffnet die Seite</small></h2><div class="fpl">${st.map((x, i) => {
    const k = x.ok ? 'ok' : i === jetzt ? 'jetzt' : x.ok === null ? 'leer' : '';
    return `<a class="fps ${k}" data-act="go" data-v="${x.v}" ${x.extra}><span class="fpn">${x.ok ? '✓' : i + 1}</span><b>${esc(x.titel)}</b><span class="hint">${esc(x.txt)}${x.sub ? `<br>${esc(x.sub)}` : ''}</span></a>`; }).join('')}</div></div>`;
}
V.dashboard = () => {
  const s = S(); const zs = s.zuordnungen, hj = ui.hj || 'H1';
  const bud = zs.reduce((a, z) => a + budget(z), 0);
  const i1 = zs.reduce((a, z) => a + ist(s, z, 'H1'), 0), i2 = zs.reduce((a, z) => a + ist(s, z, 'H2'), 0);
  const personen = new Set(zs.filter(z => z.personId).map(z => z.personId));
  const offen = zs.filter(z => !z.personId);
  const teams = D.teams.filter(t => s.teamBudget[t.id]);
  const aufw = teams.reduce((a, t) => a + teamAufwand(s, t.id), 0), ertr = teams.reduce((a, t) => a + teamErtrag(s, t.id), 0);
  const betr = teams.reduce((a, t) => a + teamLohnSum(s, t.id), 0);
  const ohneIban = [...personen].map(id => idx.p[id]).filter(p => p && !p.iban);
  const bel = hj => { const l = personenMitBetrag(s, hj); return {n: l.length, aus: l.filter(x => s.belege[hj]?.[x.p.id]?.status === 'ausbezahlt').length, netto: l.reduce((a, x) => a + x.a.netto, 0)}; };
  const b1 = bel('H1'), b2 = bel('H2');
  const byBereich = {};
  zs.forEach(z => { const b = idx.f[z.funktionId]?.bereich || 'Andere'; byBereich[b] ||= {a: 0, b: 0}; byBereich[b].a += budget(z); byBereich[b].b += istJahr(s, z); });
  const ich = idx.p[src?.personId], std = new Date().getHours(), gruss = std < 11 ? 'Guten Morgen' : std < 18 ? 'Hallo' : 'Guten Abend';
  return pageTop(ich?.vorname ? `${gruss}, ${esc(ich.vorname)}` : 'Start', true, true) +
    (s.notiz ? `<div class="notice ok">${esc(s.notiz)}</div>` : '') + saisonFahrplan(s, hj) +
    `<div class="startgrid"><div>${ztListe(s, hj)}</div>
      <div><div class="card"><h2>Hinweise <small>${esc(s.name)}</small></h2><div id="startHinweise"></div>${zuErledigen(s, {b1, b2, offen, ohneIban, start: true})}
        ${offen.length ? `<p class="hint" style="margin-top:10px">Ohne Person: ${offen.slice(0, 8).map(z => esc(`${tname(z.teamId)}: ${z.rolle || fname(z.funktionId)}`)).join(', ')}${offen.length > 8 ? ' …' : ''}</p>` : ''}</div>
      <div class="card"><h2>Budget ${esc(s.name)} <small><a data-act="nav" data-v="statistik" style="cursor:pointer">Auswertungen ›</a></small></h2>
        <div class="kv"><span>Budget Personal</span><b>${chf0(bud)}</b></div><div class="kv"><span>Ist 1. HJ</span><b>${chf0(i1)}</b></div><div class="kv"><span>Ist 2. HJ</span><b>${chf0(i2)}</b></div>
        <div class="kv"><span>Rest</span><b class="${bud - i1 - i2 < 0 ? 'neg' : ''}">${chf0(bud - i1 - i2)}</b></div><div class="kv"><span>Teambudget Aufwand</span><b>${chf0(aufw)}</b></div><div class="kv"><span>Ertrag / DB</span><b>${chf0(ertr)} / <span class="${ertr - aufw < 0 ? 'neg' : 'pos'}">${chf0(ertr - aufw)}</span></b></div>
        <p class="hint" style="margin:8px 0 0">${zs.length} Zuordnungen, ${personen.size} Personen, davon ${bLohnL(s)} ${chf0(betr)}</p></div></div></div>
    <details class="card"><summary><b>Budget im Detail</b> <span class="muted">· nach Bereich und pro Team</span></summary>
      <h2 style="margin-top:14px">Budget vs. Ist nach Bereich <small>CHF</small></h2>${bars(Object.entries(byBereich).sort((a, b) => b[1].a - a[1].a).map(([k, v]) => ({l: k, a: v.a, b: v.b, t: `${chf0(v.b)} / ${chf0(v.a)}`})), ['Budget', 'Ist (1.+2. HJ)'])}
      <h2 style="margin-top:18px">Personalbudget pro Team <small>Teambudget ${bLohnL(s)} vs. Personenbudget vs. Ist</small></h2>${teamCompareTable(s)}</details>`;
};


/* Dashboard: Liste der offenen Aufgaben für die Leitung, jeweils mit Sprung zur Stelle */
function zuErledigen(s, x){
  const lt = spLeitung(), adm = src?.kind !== 'sb' || istAdmin(), z = [];
  const abr = (s.spesenAbr || []), heute = new Date(), in30 = new Date(Date.now() + 30 * 864e5);
  const ein = abr.filter(a => a.status === 'eingereicht'), frei = abr.filter(a => a.status === 'geprueft');
  const gs = (s.gutscheine || []).filter(g => gsStatus(g) === 'versendet'), gsBald = gs.filter(g => g.gueltigBis && new Date(g.gueltigBis) <= in30);
  const unbest = ['H1', 'H2'].map(hj => ({hj, n: s.zuordnungen.filter(z => scOk(z.teamId) && entRelevant(s, hj, z) && entSt(s, hj, z) === 'bestaetigt').length}));
  const zeile = (ic, txt, n, act, dv, extra = '', warn = false) => n ? `<tr><td>${ic} ${txt}</td><td class="n"><b class="${warn ? 'neg' : ''}">${n}</b></td><td><a class="btn sm" data-act="${act}" data-v="${dv}" ${extra}>öffnen</a></td></tr>` : '';
  if (!x.start) z.push(zeile('🧾', 'Teamspesen eingereicht, zu prüfen', ein.length, 'go', 'spesen', `data-hj="${ein[0]?.halbjahr || ui.hj}"`, true));
  if (adm && !x.start) z.push(zeile('₣', 'Teamspesen bestätigt, auszuzahlen', frei.length, 'go', 'spesen', `data-hj="${frei[0]?.halbjahr || ui.hj}"`));
  const erf0 = ['H1', 'H2'].map(hj => ({hj, n: s.zuordnungen.filter(z => scOk(z.teamId) && entRelevant(s, hj, z) && entSt(s, hj, z) === 'erfasst').length}));
  if (entBestDarf() && !x.start) erf0.forEach(u => z.push(zeile('✎', `Einsätze ${HJk[u.hj]} erfasst, zu bestätigen (Bereich)`, u.n, 'go', 'erfassung', `data-hj="${u.hj}"`)));
  if (!x.start) unbest.forEach(u => z.push(zeile('✎', `Einsätze ${HJk[u.hj]} bestätigt, zur Freigabe (Vorstand)`, u.n, 'go', 'erfassung', `data-hj="${u.hj}"`, entFreiDarf())));
  if (adm) [['H1', x.b1], ['H2', x.b2]].forEach(([hj, b]) => z.push(zeile('₣', `Belege ${HJk[hj]} noch nicht ausbezahlt`, b.n - b.aus, 'go', 'auszahlung', `data-hj="${hj}"`)));
  if (src?.nacht) z.push(zeile('⇄', src.nacht.ok ? 'Sportmember: Unterschiede aus dem Abgleich von heute Nacht' : 'Sportmember: Abgleich in der Nacht hat nicht geklappt', src.nacht.ok ? src.nacht.offen : 1, 'go', 'importe', '', !src.nacht.ok));
  if (src?.nacht) { const f = smFenster(), n = smTransferListe().length + (src.nacht.gut?.ergebnis?.transfer?.anmeldungen || 0);
    if (f.stand !== 'zu' || f.bisAuf <= 7) z.push(zeile('⇆', f.stand === 'zu' ? `Transferfenster öffnet am ${smDatTxt(f.von)}, Transfers vorbereiten` : f.stand === 'offen' ? `Jetzt transferieren, Fenster offen bis ${smDatTxt(f.bis)}` : 'Transferfenster vorbei, nächstes Datum eintragen', n, 'go', 'importe', '', f.stand !== 'zu')); }
  if (src?.kind === 'sb' && istAdmin()) z.push(zeile('📝', 'Neuanmeldungen offen', src.anmOffen || 0, 'go', 'anmeldungen', '', true));
  if (src?.trOffen) z.push(zeile('⇆', 'Transferanfragen, Probetraining und Entscheid', src.trOffen, 'go', 'bewertung', 'data-tab="transfer"', true));
  z.push(zeile('🎟', 'Gutscheine läuft in 30 Tagen ab', gsBald.length, 'go', 'ausstattung', '', true));
  z.push(zeile('🎟', 'Gutscheine offen (noch nicht eingelöst)', gs.length, 'go', 'ausstattung'));
  z.push(zeile('☺', 'Funktionen ohne Person', x.offen.length, 'go', 'personenbudget'));
  if (adm) z.push(zeile('🏦', 'Personen ohne IBAN (mit Funktion)', x.ohneIban.length, 'goIban', 'personen', '', true));
  if (src?.kind === 'sb' && istAdmin()) z.push(`<tr id="todoEinl" style="display:none"></tr>`);
  const html = z.filter(Boolean).join('');
  if (src?.kind === 'sb' && istAdmin()) setTimeout(async () => { try { const st = await sbRpc('benutzer_status'); const nie = st.filter(r => !r.letzter_login).length, nichtEing = st.filter(r => !r.letzter_login && !r.eingeladen).length; const el = $('#todoEinl'); if (el && nie) { el.style.display = ''; el.innerHTML = `<td>✉ Zugänge noch nie angemeldet${nichtEing ? ` (${nichtEing} nicht eingeladen)` : ''}</td><td class="n"><b>${nie}</b></td><td><a class="btn sm" data-act="go" data-v="benutzer">öffnen</a></td>`; tabellenBeschriften(); } } catch(e){} }, 0);
  return `<table><tbody>${html || `<tr><td class="muted">${x.start ? 'Keine weiteren Hinweise.' : 'Alles erledigt 🎉'}</td></tr>`}</tbody></table>`;
}
function teamCompareRows(s){
  return D.teams.filter(t => scOk(t.id) && (s.teamBudget[t.id] || s.zuordnungen.some(z => z.teamId === t.id))).map(t => {
    const zs = s.zuordnungen.filter(z => z.teamId === t.id);
    const pb = zs.reduce((a, z) => a + budget(z), 0);
    const i1 = zs.reduce((a, z) => a + ist(s, z, 'H1'), 0), i2 = zs.reduce((a, z) => a + ist(s, z, 'H2'), 0);
    return {t, tb: teamLohnSum(s, t.id), pb, i1, i2, n: zs.length};
  });
}
function teamCompareTable(s, kat){
  const rows = teamCompareRows(s).filter(r => !kat || (r.t.kategorie || 'Ohne Kategorie') === kat);
  const sum = k => chf0(rows.reduce((a, r) => a + r[k], 0));
  return table('teamcmp', [
    {key: 'team', label: 'Team', v: r => r.t.name, h: r => `<a data-act="${budgetDarf() ? 'teamDetail' : 'tsOpen'}" data-id="${r.t.id}" style="cursor:pointer">${esc(r.t.name)}</a>`},
    {key: 'kat', label: 'Kategorie', v: r => r.t.kategorie},
    {key: 'n', label: 'Personen', n: 1, v: r => r.n},
    {key: 'tb', label: 'Teambudget ' + bLohnL(s), n: 1, v: r => r.tb, h: r => r.tb ? chf0(r.tb) : '<span class="muted">–</span>'},
    {key: 'pb', label: 'Budget Personen', n: 1, v: r => r.pb, h: r => chf0(r.pb)},
    {key: 'diff', label: 'Differenz', n: 1, v: r => r.tb - r.pb, h: r => r.tb ? `<span class="${r.tb - r.pb < 0 ? 'neg' : ''}">${chf0(r.tb - r.pb)}</span>` : '<span class="muted">–</span>'},
    {key: 'i1', label: 'Ist 1. HJ', n: 1, v: r => r.i1, h: r => chf0(r.i1)},
    {key: 'i2', label: 'Ist 2. HJ', n: 1, v: r => r.i2, h: r => chf0(r.i2)},
    {key: 'aus', label: 'Ausschöpfung', n: 1, v: r => r.pb ? (r.i1 + r.i2) / r.pb : 0, h: r => pct(r.i1 + r.i2, r.pb)},
  ], rows, {foot: {team: 'Total', tb: sum('tb'), pb: sum('pb'), i1: sum('i1'), i2: sum('i2'), diff: chf0(rows.reduce((a, r) => a + r.tb - r.pb, 0))}});
}

/* Budget Teams ist ein Reiter unter Auswertungen. Alte Links auf «teambudget» landen dort. */
V.teambudget = () => {
  if (ui.view === 'teambudget') { ui.view = 'statistik'; ui.stat = 'budget'; saveUi(); setTimeout(() => { renderNav?.(); }, 0); return V.statistik(); }
  const s = S();
  const groups = bGruppen(s);
  const teams = D.teams.filter(t => scOk(t.id) && (t.aktiv !== false || s.teamBudget[t.id]));
  const mk = t => { const r = {t}; groups.forEach(g => r[g] = teamBudgetSum(s, t.id, g)); r.aufw = teamAufwand(s, t.id); r.ertr = teamErtrag(s, t.id); r.db = r.ertr - r.aufw; r.sp = num((s.teamEckdaten[t.id] || {}).spieler); return r; };
  const all = teams.map(mk);
  const katOf = r => r.t.kategorie || 'Ohne Kategorie';
  const kats = [...new Set(all.map(katOf))];
  const agg = rs => { const o = {n: rs.length, sp: 0, aufw: 0, ertr: 0, db: 0}; rs.forEach(r => { o.sp += r.sp; o.aufw += r.aufw; o.ertr += r.ertr; o.db += r.db; groups.forEach(g => o[g] = (o[g] || 0) + r[g]); }); return o; };
  const tot = agg(all);
  let kat = ui.tbKat || ''; if (kat && !kats.includes(kat)) kat = '';
  const tabs = `<div class="tabs kattabs"><a data-act="tbKat" data-v="" class="${!kat ? 'on' : ''}">Übersicht</a>` +
    kats.map(k => `<a data-act="tbKat" data-v="${esc(k)}" class="${kat === k ? 'on' : ''}">${esc(k)} <span class="cnt">${all.filter(r => katOf(r) === k).length}</span></a>`).join('') + `</div>`;
  const dbH = v => `<span class="${v < 0 ? 'neg' : 'pos'}">${chf0(v)}</span>`;
  let body;
  if (!kat) {
    const kr = kats.map(k => ({k, ...agg(all.filter(r => katOf(r) === k))}));
    body = table('tbkat', [
      {key: 'k', label: 'Kategorie', v: r => r.k, h: r => `<a data-act="tbKat" data-v="${esc(r.k)}" style="cursor:pointer"><b>${esc(r.k)}</b></a>`},
      {key: 'n', label: 'Teams', n: 1, v: r => r.n}, {key: 'sp', label: 'Spieler/innen', n: 1, v: r => r.sp},
      {key: 'aufw', label: 'Aufwand', n: 1, v: r => r.aufw, h: r => chf0(r.aufw)}, {key: 'ertr', label: 'Ertrag', n: 1, v: r => r.ertr, h: r => chf0(r.ertr)},
      {key: 'db', label: 'DB (Ertrag − Aufwand)', n: 1, v: r => r.db, h: r => dbH(r.db)},
      {key: 'kps', label: 'Kosten / Spieler', n: 1, v: r => r.sp ? r.aufw / r.sp : 0, h: r => r.sp ? chf0(r.aufw / r.sp) : '–'},
      {key: 'ant', label: 'Anteil Aufwand', n: 1, v: r => r.aufw, h: r => `<span class="minibar"><i style="width:${Math.round(100 * r.aufw / (tot.aufw || 1))}%"></i></span> ${pct(r.aufw, tot.aufw)}`},
    ], kr, {foot: {k: 'Total', n: tot.n, sp: tot.sp, aufw: chf0(tot.aufw), ertr: chf0(tot.ertr), db: chf0(tot.db), kps: tot.sp ? chf0(tot.aufw / tot.sp) : ''}});
  } else {
    const rows = all.filter(r => katOf(r) === kat), a = agg(rows);
    const kpi = `<div class="katkpi"><div><small>Teams</small><b>${a.n}</b></div><div><small>Spieler/innen</small><b>${a.sp}</b></div><div><small>Aufwand</small><b>${chf0(a.aufw)}</b></div><div><small>Ertrag</small><b>${chf0(a.ertr)}</b></div><div><small>DB</small><b class="${a.db < 0 ? 'neg' : 'pos'}">${chf0(a.db)}</b></div><div><small>Kosten / Spieler</small><b>${a.sp ? chf0(a.aufw / a.sp) : '–'}</b></div><div><small>Anteil Aufwand</small><b>${pct(a.aufw, tot.aufw)}</b></div></div>`;
    const cols = [{key: 'team', label: 'Team', v: r => r.t.name, h: r => `<a data-act="${budgetDarf() ? 'teamDetail' : 'tsOpen'}" data-id="${r.t.id}" style="cursor:pointer">${esc(r.t.name)}</a>`},
      {key: 'sp', label: 'Spieler/innen', n: 1, v: r => r.sp}]
      .concat(groups.map(g => ({key: g, label: g, n: 1, v: r => r[g], h: r => chf0(r[g])})))
      .concat([{key: 'aufw', label: 'Aufwand total', n: 1, v: r => r.aufw, h: r => `<b>${chf0(r.aufw)}</b>`},
        {key: 'db', label: 'DB (Ertrag − Aufwand)', n: 1, v: r => r.db, h: r => dbH(r.db)},
        {key: 'kps', label: 'Kosten / Spieler', n: 1, v: r => r.sp ? r.aufw / r.sp : 0, h: r => r.sp ? chf0(r.aufw / r.sp) : '–'},
        {key: 'x', label: '', ns: 1, h: r => budgetDarf() ? `<button class="btn sm" data-act="teamDetail" data-id="${r.t.id}">bearbeiten</button>` : ''}]);
    const foot = {team: 'Total ' + kat, sp: a.sp}; groups.concat(['aufw', 'db']).forEach(g => foot[g] = chf0(a[g]));
    body = kpi + table('teamb', cols, rows, {foot});
  }
  return "" +
    `<div class="card"><h2>Teambudget ${esc(s.name)} <small>${kat ? 'Klick auf ein Team für Positionen und Eckdaten' : 'Klick auf eine Kategorie für ihre Teams'}</small></h2>
     <div class="toolbar"><span class="hint">Einnahmen = J+S, Sponsoring, Mitgliederbeiträge. ${tkNeu(s) ? 'Aufwand in fünf Gruppen, je nachdem, wer bezahlt und wer entscheidet.' : 'Gruppen und Positionen wie im Excel "Budget Sport".'}</span><span class="sp"></span><button class="btn" data-act="csvTeams">CSV exportieren</button></div>
     ${tabs}${body}</div>
     <div class="card"><h2>Personalbudget pro Team${kat ? ' <small>' + esc(kat) + '</small>' : ''}</h2>${teamCompareTable(s, kat)}</div>`;
};

function pbZeilen(s){
  const ft = ui.q.pbTeam || '', ff = ui.q.pbFkt || '';
  return s.zuordnungen.map(z => ({z, p: idx.p[z.personId]})).filter(r => match('pb', pname(r.p), tname(r.z.teamId), fname(r.z.funktionId), r.z.rolle) && (!ft || r.z.teamId === ft) && (!ff || idx.f[r.z.funktionId]?.bereich === ff) && scOk(r.z.teamId));
}
/* Excel-Export Budget Personen: Blatt «Nach Team» (gruppiert, Zwischensummen, auf-/zuklappbar) und Blatt «Liste» (flach, für Filter/Pivot). Ohne IBAN/Adressen. */
let xlLib = null;
const budgetHJ = (z, hj) => art(z) === 'pauschal' && !isSet(z.budgetManuell) ? num(z['pauschale' + hj]) : budget(z) / 2;
function pbDaten(s, rows){
  const tPos = new Map(D.teams.map((t, i) => [t.id, i])), fPos = new Map(D.funktionen.map((f, i) => [f.id, i]));
  // innerhalb des Teams nach Person (Nachname), offene Zuordnungen zuletzt, dann nach Funktion
  const sortiert = [...rows].sort((a, b) => (tPos.get(a.z.teamId) ?? 999) - (tPos.get(b.z.teamId) ?? 999) || (!a.p - !b.p) || (a.p && b.p ? pnameRev(a.p).localeCompare(pnameRev(b.p), 'de') : 0) || (fPos.get(a.z.funktionId) ?? 999) - (fPos.get(b.z.funktionId) ?? 999));
  const einheit = z => ({einheiten: einhWort(z), einsatz: 'Einsätze', pauschal: 'Pauschale'})[art(z)] || '';
  const rein = x => String(x ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const werte = r => { const z = r.z, e = art(z) === 'einheiten';
    return {person: r.p ? pname(r.p) : 'offen', vorname: r.p?.vorname || '', nachname: r.p?.nachname || '', fkt: z.rolle || fname(z.funktionId), bereich: idx.f[z.funktionId]?.bereich || '', art: artName(z) || '',
      js: e ? num(z.js) : null, treue: e ? num(z.treue) : null, faktor: e ? num(z.faktor) : null,
      ansatz: e ? Math.round(ansatzEff(z) * 100) / 100 : art(z) === 'einsatz' ? ansatzE(z) : null, m: ansatzM(z) || isSet(z.budgetManuell) ? 'm' : '',
      menge: e ? num(z.einheitenBudget) : art(z) === 'einsatz' ? num(z.budgetEinsaetze) : null, einheit: einheit(z),
      b1: budgetHJ(z, 'H1'), b2: budgetHJ(z, 'H2'), bj: budget(z), i1: ist(s, z, 'H1'), i2: ist(s, z, 'H2'), notiz: rein(z.notiz)}; };
  return {sortiert, werte};
}
async function pbExcel(){
  const s = S(), rows = pbZeilen(s);
  if (!rows.length) return toast('Keine Zeilen für den Export');
  toast('Excel wird erstellt …');
  try { xlLib ||= gsLadeJs('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', () => window.ExcelJS).catch(e => { xlLib = null; throw e; }); await xlLib; }
  catch(e){ return toast('Excel nicht möglich: ' + e.message); }
  const {sortiert, werte} = pbDaten(s, rows);
  const wb = new ExcelJS.Workbook(); wb.creator = 'FCF Staff'; wb.created = new Date(); wb.calcProperties.fullCalcOnLoad = true;
  const rot = 'FFC8102E', grau = 'FFF1F1F1', chfF = '#,##0.00', titel = `${D.verein.name || 'FC Frauenfeld'} · Budget Personen ${s.name}`;
  const filterTxt = [scAktiv() ? (scAktiv() === '-' ? 'ohne Verantwortung' : bereichTitel(scAktiv())) : '', ui.q.pbTeam ? 'Team: ' + tname(ui.q.pbTeam) : '', ui.q.pbFkt ? 'Bereich: ' + ui.q.pbFkt : '', ui.q.pb ? 'Suche: ' + ui.q.pb : ''].filter(Boolean).join(' · ');
  const stand = `Stand ${new Date().toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'})}${filterTxt ? ' · gefiltert: ' + filterTxt : ''}`;
  // Blatt 1: Nach Team
  const ws = wb.addWorksheet('Nach Team', {properties: {outlineLevelRow: 1}, pageSetup: {paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0}});
  const K = [['Person', 26], ['Funktion', 24], ['Bereich', 14], ['Abrechnung', 15], ['J+S', 6], ['Treue', 6], ['Faktor', 7], ['Ansatz', 9], ['m', 4], ['Menge', 8], ['Einheit', 10], ['Budget 1. HJ', 12], ['Budget 2. HJ', 12], ['Budget Jahr', 12], ['Ist 1. HJ', 11], ['Ist 2. HJ', 11], ['Ist Jahr', 11], ['Rest Budget', 12], ['Notiz', 30]];
  ws.columns = K.map(([h, w]) => ({width: w}));
  ws.addRow([titel]).font = {bold: true, size: 14, color: {argb: rot}};
  ws.addRow([stand]).font = {italic: true, size: 9, color: {argb: 'FF666666'}};
  const kopf = ws.addRow(K.map(k => k[0])); kopf.font = {bold: true}; kopf.eachCell(c => { c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: grau}}; c.border = {bottom: {style: 'thin'}}; });
  ws.views = [{state: 'frozen', ySplit: 3}];
  const L = i => String.fromCharCode(65 + i), SUM = [11, 12, 13, 14, 15, 16, 17];
  const teams = [...new Set(sortiert.map(r => r.z.teamId))], summenZeilen = [];
  for (const tid of teams) {
    const tz = ws.addRow([tname(tid) + (idx.t[tid]?.kategorie ? '  ·  ' + idx.t[tid].kategorie : '')]);
    tz.font = {bold: true, size: 12, color: {argb: 'FFFFFFFF'}}; for (let i = 1; i <= K.length; i++) tz.getCell(i).fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: rot}};
    const von = ws.rowCount + 1;
    for (const r of sortiert.filter(r => r.z.teamId === tid)) {
      const v = werte(r), row = ws.addRow([v.person, v.fkt, v.bereich, v.art, v.js, v.treue, v.faktor, v.ansatz, v.m, v.menge, v.einheit, v.b1, v.b2, null, v.i1, v.i2, null, null, v.notiz]);
      const n = row.number; row.getCell(14).value = {formula: `L${n}+M${n}`, result: v.b1 + v.b2}; row.getCell(17).value = {formula: `O${n}+P${n}`, result: v.i1 + v.i2}; row.getCell(18).value = {formula: `N${n}-Q${n}`, result: v.b1 + v.b2 - v.i1 - v.i2};
      row.outlineLevel = 1;
    }
    const bis = ws.rowCount, st = ws.addRow(['Total ' + tname(tid) + ` (${bis - von + 1})`]); st.font = {bold: true};
    SUM.forEach(i => { st.getCell(i + 1).value = {formula: `SUBTOTAL(9,${L(i)}${von}:${L(i)}${bis})`}; });
    st.eachCell({includeEmpty: true}, c => { c.border = {top: {style: 'thin'}}; }); summenZeilen.push(st.number);
    ws.addRow([]);
  }
  const gt = ws.addRow([`Gesamttotal (${rows.length} Zuordnungen)`]); gt.font = {bold: true, size: 12};
  SUM.forEach(i => { gt.getCell(i + 1).value = {formula: summenZeilen.map(n => `${L(i)}${n}`).join('+') || '0'}; });
  gt.eachCell({includeEmpty: true}, c => { c.border = {top: {style: 'double'}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: grau}}; });
  [8, ...SUM.map(i => i + 1)].forEach(i => { ws.getColumn(i).numFmt = chfF; });
  ws.getColumn(19).alignment = {wrapText: true, vertical: 'top'};
  // Blatt 2: Liste
  const wl = wb.addWorksheet('Liste');
  const LK = [['Team', 'team', 24], ['Kategorie', 'kat', 16], ['Person', 'person', 24], ['Vorname', 'vorname', 14], ['Nachname', 'nachname', 16], ['Funktion', 'fkt', 24], ['Bereich', 'bereich', 14], ['Abrechnung', 'art', 15], ['J+S', 'js', 6], ['Treue', 'treue', 6], ['Faktor', 'faktor', 7], ['Ansatz', 'ansatz', 9], ['m', 'm', 4], ['Menge', 'menge', 8], ['Einheit', 'einheit', 10], ['Budget 1. HJ', 'b1', 12], ['Budget 2. HJ', 'b2', 12], ['Budget Jahr', 'bj', 12], ['Ist 1. HJ', 'i1', 11], ['Ist 2. HJ', 'i2', 11], ['Ist Jahr', 'ij', 11], ['Rest Budget', 'rest', 12], ['Notiz', 'notiz', 30]];
  wl.columns = LK.map(([header, key, width]) => ({header, key, width}));
  for (const r of sortiert) { const v = werte(r); wl.addRow({...v, team: tname(r.z.teamId), kat: idx.t[r.z.teamId]?.kategorie || '', bj: v.b1 + v.b2, ij: v.i1 + v.i2, rest: v.b1 + v.b2 - v.i1 - v.i2}); }
  wl.getRow(1).font = {bold: true}; wl.getRow(1).eachCell(c => { c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: grau}}; });
  wl.views = [{state: 'frozen', ySplit: 1}]; wl.autoFilter = {from: 'A1', to: L(LK.length - 1) + '1'};
  ['ansatz', 'b1', 'b2', 'bj', 'i1', 'i2', 'ij', 'rest'].forEach(k => { wl.getColumn(k).numFmt = chfF; });
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download = `Budget_Personen_${dateiTeil(s.name)}${ui.q.pbTeam ? '_' + dateiTeil(tname(ui.q.pbTeam)) : ''}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Excel heruntergeladen');
}

function pbPdf(){
  const s = S(), rows = pbZeilen(s); if (!rows.length) return toast('Keine Zeilen für den Export');
  const {sortiert, werte} = pbDaten(s, rows);
  const filterTxt = [scAktiv() ? (scAktiv() === '-' ? 'ohne Verantwortung' : bereichTitel(scAktiv())) : '', ui.q.pbTeam ? 'Team: ' + tname(ui.q.pbTeam) : '', ui.q.pbFkt ? 'Bereich: ' + ui.q.pbFkt : '', ui.q.pb ? 'Suche: ' + ui.q.pb : ''].filter(Boolean).join(' · ');
  const kurzArt = {einheiten: 'pro Einheit', pauschal: 'Pauschal', einsatz: 'pro Einsatz'};
  const leer = () => ({b1: 0, i1: 0, b2: 0, i2: 0});
  const add = (x, v) => { x.b1 += v.b1; x.i1 += v.i1; x.b2 += v.b2; x.i2 += v.i2; return x; };
  const zahlen = v => { const bj = v.b1 + v.b2, ij = v.i1 + v.i2;
    return `<td class="n h1">${chf0(v.b1)}</td><td class="n h1">${chf0(v.i1)}</td><td class="n h2">${chf0(v.b2)}</td><td class="n h2">${chf0(v.i2)}</td><td class="n jb">${chf0(bj)}</td><td class="n">${chf0(ij)}</td><td class="n">${chf0(bj - ij)}</td>`; };
  const zeile = (l, v, cls) => `<tr class="${cls}"><td colspan="5">${l}</td>${zahlen(v)}</tr>`;
  const kopf = `<thead><tr class="gk"><th colspan="5"></th><th colspan="2" class="c h1">1. Halbjahr (Vorrunde)</th><th colspan="2" class="c h2">2. Halbjahr (Rückrunde)</th><th colspan="3" class="c jb">Jahr</th></tr>
    <tr><th>Person</th><th>Funktion</th><th>Abrechnung</th><th class="n">Ansatz</th><th class="n">Menge Jahr</th><th class="n h1">Budget</th><th class="n h1">Ist</th><th class="n h2">Budget</th><th class="n h2">Ist</th><th class="n jb">Budget</th><th class="n">Ist</th><th class="n">Rest</th></tr></thead>`;
  const stand = `Stand ${new Date().toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'})}${filterTxt ? ' · gefiltert: ' + esc(filterTxt) : ''}`;
  const titel = `${esc(D.verein.name || 'FC Frauenfeld')} · Budget Personen ${esc(s.name)}`;
  const fuss = '<p class="stand">Ansatz «m» = aus manuellem Budget. Budget pro Halbjahr: Pauschalen gemäss 1./2. Halbjahr, sonst die Hälfte des Jahresbudgets. Rest = Budget Jahr − Ist Jahr.</p>';
  // Ein Abschnitt (Teams mit Zwischensummen); liefert HTML und Summe
  const abschnitt = (liste, unterTitel, totalText, mitFuss = true) => {
    let tb = ''; const g = leer();
    for (const tid of [...new Set(liste.map(r => r.z.teamId))]) {
      const l = liste.filter(r => r.z.teamId === tid).map(r => ({r, v: werte(r)})), t = l.reduce((x, y) => add(x, y.v), leer()); add(g, t);
      tb += `<tr class="kopf"><td colspan="12">${esc(tname(tid))}${idx.t[tid]?.kategorie ? ` <span>${esc(idx.t[tid].kategorie)}</span>` : ''}</td></tr>` +
        l.map(({r, v}, i) => { let k = 0; while (r.p && i - k > 0 && l[i - k - 1].r.p === r.p) k++; const wd = k > 0; return `<tr${wd ? ' class="zwd"' : ''}><td>${wd ? `<span class="muted" style="padding-left:14px">↳ ${k + 1}. Funktion</span>` : esc(v.person)}</td><td>${esc(v.fkt)}</td><td>${kurzArt[art(r.z)] || ''}</td><td class="n">${v.ansatz == null ? '' : chf(v.ansatz)}${v.m ? ' m' : ''}</td><td class="n">${v.menge == null ? 'Pauschale' : v.menge + (art(r.z) === 'einheiten' ? ' Einh.' : ' Eins.')}</td>${zahlen(v)}</tr>`; }).join('') +
        zeile(`Total ${esc(tname(tid))} (${l.length})`, t, 'sum');
    }
    return {g, html: `<div class="printlist pbpdf fcfdoc dliste">${docKopf('Budget', `Personen ${esc(stSaisonKurz(s))}`, `${unterTitel ? `<span class="dlab">${unterTitel}</span> · ` : ''}${stand} · ${liste.length} Zuordnungen`, '')}
      <table>${kopf}<tbody>${tb}${zeile(`${totalText} (${liste.length} Zuordnungen)`, g, 'gt')}</tbody></table>${mitFuss ? fuss : ''}</div>`};
  };
  // Mehrere Sportchefs betroffen? Dann pro Sportchef ein Abschnitt, jeder auf neuer Seite, am Schluss eine Übersicht
  const zu = zustaendig(), scVon = r => bereichOk(zu[r.z.teamId]) ? zu[r.z.teamId] : '';
  const scs = [...new Set(sortiert.map(scVon))].sort(bereichSort);
  let html;
  if (scs.length > 1) {
    const teile = scs.map(sc => ({sc, ...abschnitt(sortiert.filter(r => scVon(r) === sc), esc(bereichTitel(sc)), sc ? `Total ${esc(bereichName(sc))}` : 'Total ohne Zuständigkeit', false)}));
    const gt = teile.reduce((x, t) => add(x, t.g), leer());
    html = teile.map(t => t.html).join('') + `<div class="printlist pbpdf fcfdoc dliste">${docKopf('Budget', `Personen ${esc(stSaisonKurz(s))}`, `<span class="dlab">Übersicht pro Bereich</span> · ${stand} · ${rows.length} Zuordnungen`, '')}
      <table>${kopf.replace('<th>Person</th><th>Funktion</th><th>Abrechnung</th><th class="n">Ansatz</th><th class="n">Menge Jahr</th>', '<th colspan="5">Bereich</th>')}<tbody>${teile.map(t => zeile(`${esc(bereichTitel(t.sc))} (${sortiert.filter(r => scVon(r) === t.sc).length})`, t.g, '')).join('')}${zeile(`Gesamttotal (${rows.length} Zuordnungen)`, gt, 'gt')}</tbody></table>${fuss}</div>`;
  } else html = abschnitt(sortiert, scs[0] ? esc(bereichTitel(scs[0])) : '', 'Gesamttotal').html;
  pdfZeigen(html, `Budget_Personen_${s.name}${scAktiv() && scAktiv() !== '-' ? '_' + bereichName(scAktiv()) : ''}${ui.q.pbTeam ? '_' + tname(ui.q.pbTeam) : ''}`, true);
}
/* Entschädigung als PDF für die Vorstandssitzung: Übersicht pro Sportchef, dann pro Sportchef eine Liste nach Team.
   Spalten «Vorstand» (ok / Frage) und «Kommentar» zum Ausfüllen von Hand. QR-Code öffnet die Entschädigung in der App,
   gefiltert auf den Sportchef (?v=erfassung&sc=…&saison=…&hj=…). */
/* Schriften fürs Vorstands-PDF (wie Sponsoring-Prospekt): einmal laden, html2canvas zeichnet sie danach */
async function vsSchrift(){
  try { await Promise.race([Promise.all(VS_FONTS.map(x => document.fonts.load(x))), new Promise(r => setTimeout(r, 5000))]); } catch(e){}
}
async function entVorstandPdf(){
  const s = S(), hj = ui.hj, ft = ui.q.erTeam || '';
  const rows = s.zuordnungen.filter(z => z.personId && z.teamId && idx.p[z.personId] && scOk(z.teamId) && (!ft || z.teamId === ft) && entRelevant(s, hj, z))
    .map(z => ({z, p: idx.p[z.personId], st: entSt(s, hj, z), v: ist(s, z, hj), e: erf(s, hj, z.id) || {}}));
  if (!rows.length) return toast('Keine Einträge für die Liste');
  toast('PDF wird erstellt …');
  const zu = zustaendig(), scVon = r => bereichOk(zu[r.z.teamId]) ? zu[r.z.teamId] : '';
  const scs = [...new Set(rows.map(scVon))].sort(bereichSort);
  const sum = l => l.reduce((a, r) => a + r.v, 0), nP = l => new Set(l.map(r => r.z.personId)).size, nOffen = l => l.filter(r => r.st === 'fehlt').length;
  const scName = sc => bereichName(sc);
  const basis = location.origin + location.pathname, link = sc => `${basis}?v=erfassung&saison=${encodeURIComponent(s.id)}&hj=${hj}${sc ? '&sc=' + encodeURIComponent(sc) : ''}`;
  let qrs; try { qrs = Object.fromEntries(await Promise.all(['*', ...scs].map(async sc => [sc, (await anmQRBild(sc === '*' ? link('') : link(sc), 6)).url]))); } catch(e){ qrs = {}; }
  const qrImg = (sc, w) => qrs[sc] ? `<img src="${qrs[sc]}" style="width:${w}mm;height:${w}mm">` : '';
  const STF = {fehlt: '#c62828', erfasst: '#555', bestaetigt: '#1565c0', freigegeben: '#6a3fb5', ausbezahlt: '#2e7d32'};
  const stTag = r => { const t = r.st === 'fehlt' && art(r.z) === 'pauschal' ? 'Pauschale offen' : ENT_ST[r.st][0]; return `<span class="vst" style="color:${STF[r.st]};border-color:${STF[r.st]}">${esc(t)}</span>`; };
  const budHJ = z => art(z) === 'pauschal' ? num(z['pauschale' + hj]) : budget(z) / 2;
  const kb = '<span class="vcb"></span>';
  // Unbestätigte Pauschalen (Status «Pauschale offen»): Summe des Halbjahresbudgets dieser Pauschalen
  const pOffL = l => l.filter(r => r.st === 'fehlt' && art(r.z) === 'pauschal'), pOff = l => pOffL(l).reduce((a, r) => a + budHJ(r.z), 0);
  const pOffTxt = l => { const n = pOffL(l).length; return n ? `<span style="color:#c62828">${chf0(pOff(l))}</span> <span class="vpn">(${n})</span>` : ''; };
  // Differenz zum Budget: nur für Zeilen mit erfassten Einsätzen (bei «fehlt» wäre es einfach minus Budget)
  const dOk = r => r.st !== 'fehlt', dSum = l => l.filter(dOk).reduce((a, r) => a + r.v - budHJ(r.z), 0), bSum = l => l.reduce((a, r) => a + budHJ(r.z), 0);
  const dTxt = d => { d = Math.round(d); return d > 0 ? `<span class="vdp">+${chf0(d)}</span>` : d < 0 ? `<span class="vdm">−${chf0(-d)}</span>` : '<span class="vd0">0</span>'; };
  const gsP = Object.fromEntries([...new Set(rows.map(r => r.z.personId))].map(pid => [pid, abrechnung(s, pid, hj).gutschein]).filter(([, g]) => g > 0));
  const gsListe = Object.keys(gsP).length ? (() => { const l = Object.keys(gsP).map(pid => ({p: idx.p[pid], a: abrechnung(s, pid, hj), sc: scVon(rows.find(r => r.z.personId === pid))})).sort((a, b) => pnameRev(a.p).localeCompare(pnameRev(b.p), 'de')), su = k => chf0(l.reduce((x, r) => x + num(r.a[k]), 0));
    return `<h3>Ausrüstungsgutschein statt Lohn</h3><table class="vov vgs"><thead><tr><th>Person</th><th>Bereich</th><th class="n">Entschädigung</th><th class="n">als Gutschein</th><th class="n">Auszahlung</th></tr></thead><tbody>`
      + l.map(r => `<tr><td><b>${esc(pname(r.p))}</b></td><td>${esc(scName(r.sc))}</td><td class="n">${chf0(r.a.bruttoVoll)}</td><td class="n vgz"><b>${chf0(r.a.gutschein)}</b></td><td class="n">${chf0(r.a.brutto)}</td></tr>`).join('')
      + `<tr class="vtot"><td colspan="2">Total ${l.length} ${l.length === 1 ? 'Person' : 'Personen'}</td><td class="n">${su('bruttoVoll')}</td><td class="n vgz">${su('gutschein')}</td><td class="n">${su('brutto')}</td></tr></tbody></table>`
      + `<div class="vgsinfo">Diese Personen beziehen freiwillig einen Teil ihrer Entschädigung als Gutschein für Arbeitsmittel (nur im Shop, kein Bargeld). Die Auszahlung sinkt um diesen Betrag. In den Listen pro Sportchef bleibt «CHF» die ganze Entschädigung, der Gutschein steht nur hier. Der Gutschein geht bei der Auszahlung per Mail raus. Die steuerliche Behandlung ist mit der Steuerverwaltung zu klären.</div>`; })() : '';
  const vzR = rows.filter(r => vzText(r.e)).sort((a, b) => pnameRev(a.p).localeCompare(pnameRev(b.p), 'de'));
  const vzListe = vzR.length ? `<h3>Verzicht und nicht ausgeübt</h3><table class="vov vgs"><colgroup><col style="width:34%"><col style="width:15%"><col style="width:10%"><col></colgroup><thead><tr><th>Person · Funktion · Team</th><th>Bereich</th><th class="n">CHF 0 statt</th><th>Kommentar</th></tr></thead><tbody>`
    + vzR.map(r => `<tr><td><div class="vzel"><div class="vnw"><b>${esc(pname(r.p))}</b></div><div class="vnw vsm">${esc(r.z.rolle || fname(r.z.funktionId))} · ${esc(tname(r.z.teamId))}</div></div></td><td class="vnw">${esc(scName(scVon(r)))}</td><td class="n vgz"><b>${chf0(istVoll(s, r.z, hj))}</b></td><td style="white-space:normal;word-break:break-word"><b>${vzName(r.e)}:</b> ${esc(vzText(r.e))}</td></tr>`).join('')
    + `<tr class="vtot"><td colspan="2">Total ${vzR.length} ${vzR.length === 1 ? 'Funktion' : 'Funktionen'}</td><td class="n vgz">${chf0(vzR.reduce((a, r) => a + istVoll(s, r.z, hj), 0))}</td><td></td></tr></tbody></table>`
    + `<div class="vgsinfo">«Verzicht»: Die Person hat die Funktion ausgeübt und verzichtet freiwillig. «Nicht ausgeübt»: Die Person hat die Funktion nicht ausgeübt, es besteht kein Anspruch. In den Listen pro Sportchef steht dort CHF 0, der Kommentar steht bei der Berechnung und im Beleg.</div>` : '';
  // Vergleich mit der gleichen Periode im Vorjahr (Beträge aus abrechnung(), auch Nachtrag-Belege), Sportchef nach heutiger Zuständigkeit
  const vRef = vglRef(s, hj, 'vorjahr'), vD = vRef ? vglDaten(vRef) : null, vK = vRef ? vglKurz(vRef) : '';
  const vTeam = tid => vD ? vD.team.get(tid) || 0 : 0, vTeams = vD ? [...vD.team.keys()].filter(tid => vD.team.get(tid) && (!ft || tid === ft)) : [];
  const scT = tid => bereichOk(zu[tid]) ? zu[tid] : '', vSc = sc => vTeams.filter(tid => scT(tid) === sc).reduce((a, tid) => a + vTeam(tid), 0), vAlle = vTeams.reduce((a, tid) => a + vTeam(tid), 0);
  const vDiff = (j, v) => { if (!v && !j) return ''; if (!v) return '<span class="vd0">neu</span>'; return dTxt(j - v).replace('vdp', 'vvp').replace('vdm', 'vvm'); };
  const vProz = (j, v) => { if (!v) return ''; const p = Math.round((j - v) / v * 100); return `<span class="${p > 0 ? 'vvp' : p < 0 ? 'vvm' : 'vd0'}">${p > 0 ? '+' : p < 0 ? '−' : '±'}${Math.abs(p)} %</span>`; };
  const vZellen = (j, v) => vD ? `<td class="n vv">${v ? chf0(v) : '–'}</td><td class="n">${vDiff(j, v)}</td><td class="n">${vProz(j, v)}</td>` : '';
  const scsOv = [...new Set([...scs, ...vTeams.map(scT)])].sort(bereichSort);
  const stand = new Date().toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'});
  const kopf = (unter, qr) => `<div class="vkopf"><img src="logo.png" class="vlogo"><div class="vt"><h2><span class="vd">Entschädigung</span><span class="vf">${hj === 'H1' ? 'Vorrunde' : 'Rückrunde'} ${esc(stSaisonKurz(s))}</span></h2><div class="vsub">${unter}</div></div>${qr}</div>`;
  const ov = scsOv.map(sc => { const l = rows.filter(r => scVon(r) === sc);
    return `<tr><td><b>${esc(scName(sc))}</b>${sc && sc !== GV ? `<div class="vnw vsm">${BEREICH_ART[bereichArt(sc)]}</div>` : ''}</td><td class="n">${nP(l) || ''}</td><td class="n">${l.length || ''}</td><td class="n">${nOffen(l) || ''}</td><td class="n">${pOffTxt(l)}</td><td class="n"><b>${chf0(sum(l))}</b></td>${vZellen(sum(l), vSc(sc))}<td class="vok">${kb} ja &nbsp;${kb} Frage</td></tr>`; }).join('');
  const vTh = vD ? `<th class="n vv">${esc(vK)}</th><th class="n">Diff.</th><th class="n">%</th>` : '';
  const seite1 = `<div class="printlist vspdf" id="vs-uebersicht" data-toc="Übersicht">${kopf(`<span class="vlab">Freigabe Vorstand</span> · Stand FCF Staff ${esc(stand)} · gruppiert nach Bereich${ft ? ' · Team ' + esc(tname(ft)) : ''}`, `<div class="vqr"><div>Liste in der App öffnen</div>${qrImg('*', 16)}</div>`)}
    %%INHALT%%<h3>Übersicht</h3><table class="vov"><colgroup><col style="width:${vD ? 17 : 24}%"><col><col><col><col style="width:${vD ? 13 : 16}%"><col>${vD ? '<col><col><col style="width:7%">' : ''}<col style="width:${vD ? 14 : 16}%"></colgroup><thead><tr><th>Bereich</th><th class="n">Personen</th><th class="n">Funktionen</th><th class="n">offen</th><th class="n">Pauschalen<br>offen</th><th class="n">CHF</th>${vTh}<th>Freigegeben</th></tr></thead>
    <tbody>${ov}<tr class="vtot"><td>Total</td><td class="n">${nP(rows)}</td><td class="n">${rows.length}</td><td class="n">${nOffen(rows) || ''}</td><td class="n">${pOffTxt(rows)}</td><td class="n">${chf0(sum(rows))}</td>${vZellen(sum(rows), vAlle)}<td></td></tr></tbody></table>${gsListe}${vzListe}
    <div class="vinfo"><b>So lesen</b><br>Pro Bereich folgt eine eigene Liste, darin nach Team, eine Zeile pro Funktion. «CHF» ist der Betrag, der heute in der App steht, «Budget» das Budget für dieses Halbjahr. Weicht «CHF» vom Budget ab, steht der Unterschied in der Spalte «± Budget» (rot = über Budget, grün = darunter). Unter dem Namen stehen Funktion und Berechnung; ist eine Funktion noch nicht bestätigt, steht dort der Stand in Rot. «Pauschalen offen» ist das Halbjahresbudget der Pauschalen, die noch niemand bestätigt hat (in Klammern die Anzahl); sie sind in «CHF» noch nicht enthalten.${vD ? ` «${esc(vK)}» ist die Entschädigung der gleichen Periode im Vorjahr (${esc(vglLang(vRef))}), nach heutiger Zuständigkeit den Bereichen zugeteilt; «± Vorjahr» und «%» vergleichen «CHF» damit (orange = mehr, grün = weniger). Solange Einsätze noch offen sind, ist «CHF» noch nicht vollständig. Am Ende folgen Vergleiche pro Team und pro Person.` : ''}<br><br><b>In der Sitzung</b><br>Pro Zeile «ok» oder «Frage» ankreuzen, Rückfragen ins Notizfeld am Ende jedes Bereichs. Die Bereiche bestätigen danach in der App, was «ok» ist. Erst dann geht der Zahlungslauf an die Geschäftsstelle. Der QR-Code öffnet die Liste in der App.</div>
    <div class="vsig"><div>Ort, Datum</div><div>Präsident/in</div><div>Finanzen</div></div></div>`;
  // Berechnung kurz, damit jede Funktion auf eine Zeile passt; Bemerkungen als Fussnote unter der Tabelle
  const berK = r => { const e = r.e, a = art(r.z); let t;
    if (vzText(e)) t = vzNicht(e) ? 'nicht ausgeübt' : 'Verzicht';
    else if (isSet(e.manuell)) t = 'manuell';
    else if (a === 'einheiten') t = isSet(e.einheiten) ? `${num(e.einheiten)} ${einhWort(r.z, 1)} × ${chf(ansatzEff(r.z))}` : '';
    else if (a === 'einsatz') t = isSet(e.einsaetze) ? `${num(e.einsaetze)} Eins. × ${chf(ansatzE(r.z))}` : '';
    else t = 'Pauschale';
    if (num(e.korrektur)) t += ' + Korr.';
    if (r.st === 'fehlt') return `<span class="vrot">${a === 'pauschal' ? 'Pauschale offen' : 'Einsätze fehlen'}</span>`;
    return esc(t) + (r.st === 'erfasst' ? ' · <span class="vd0">erfasst</span>' : ''); };
  const vBd = d => d ? `<span class="${d > 0 ? 'vdp' : 'vdm'}">${d > 0 ? '+' : '−'}${chf0(Math.abs(d))}</span>` : '';
  const teile = scs.map(sc => { const l = rows.filter(r => scVon(r) === sc), tids = [...new Set(l.map(r => r.z.teamId))].sort((a, b) => num(idx.t[a]?.pos) - num(idx.t[b]?.pos));
    const nurVor = vTeams.filter(tid => scT(tid) === sc && !tids.includes(tid)).sort((a, b) => num(idx.t[a]?.pos) - num(idx.t[b]?.pos)), fn = [];
    const body = tids.map(tid => { const tl = l.filter(r => r.z.teamId === tid).sort((a, b) => pnameRev(a.p).localeCompare(pnameRev(b.p), 'de') || String(a.z.rolle || fname(a.z.funktionId)).localeCompare(String(b.z.rolle || fname(b.z.funktionId)), 'de'));
      const dT = tl.some(dOk) ? Math.round(dSum(tl)) : 0;
      return `<tr class="kopf"><td>${esc(tname(tid))} <span>· ${tl.length}</span></td><td class="n">${chf0(bSum(tl))}</td><td class="n vbdc">${vBd(dT)}</td><td class="n">${chf0(sum(tl))}</td>${vZellen(sum(tl), vTeam(tid))}<td></td></tr>` + tl.map((r, i) => {
        const bem = String(r.e.bemerkung || '').trim(), notiz = [bem && bem !== 'NDS-Import' ? bem : '', vzText(r.e) ? `${vzName(r.e)}: ${vzText(r.e)}` : ''].filter(Boolean).join(' · ');
        const fnr = notiz ? fn.push(`${pname(r.p)} (${r.z.rolle || fname(r.z.funktionId)}): ${notiz}`) : 0, d = dOk(r) ? Math.round(r.v - budHJ(r.z)) : 0;
        return `<tr><td><div class="vzel"><div class="vnw"><b>${esc(pname(r.p))}</b>${fnr ? `<sup class="vfn">${fnr}</sup>` : ''}</div><div class="vnw vsm">${esc(r.z.rolle || fname(r.z.funktionId))}${berK(r) ? ` · ${berK(r)}` : ''}</div></div></td>`
          + `<td class="n">${chf0(budHJ(r.z))}</td><td class="n vbdc">${vBd(d)}</td><td class="n"><b>${chf0(r.v)}</b></td>${!vD ? '' : i && tl[i - 1].z.personId === r.z.personId ? '<td class="vv" colspan="3"></td>' : (() => { const pl = tl.filter(x => x.z.personId === r.z.personId), j = sum(pl), v = vD.pt.get(r.z.personId + '@' + tid) || 0; return v || j ? vZellen(j, v) : '<td class="vv" colspan="3"></td>'; })()}<td class="vok">${kb}&nbsp;&nbsp;&nbsp;${kb}</td></tr>`; }).join(''); }).join('')
      + nurVor.map(tid => `<tr class="kopf"><td>${esc(tname(tid))} <span>· nur ${esc(vK)}, jetzt keine Einträge</span></td><td class="n"></td><td class="n"></td><td class="n">0</td>${vZellen(0, vTeam(tid))}<td></td></tr>`).join('');
    const offen = nOffen(l), vL = vSc(sc), dL = l.some(dOk) ? Math.round(dSum(l)) : 0;
    return `<div class="printlist vspdf" id="vs-sc-${esc(sc || 'ohne')}" data-toc="${esc(bereichTitel(sc))}">${kopf(`<span class="vlab">${sc ? BEREICH_ART[bereichArt(sc)] : 'Ohne Verantwortung'}</span>${sc && sc !== GV ? ` <b>${esc(scName(sc))}</b>` : ''} · ${nP(l)} Personen · ${l.length} Funktionen · Total CHF ${chf0(sum(l))}${offen ? ` · <span class="vrot">${offen} noch offen</span>` : ''}`, `<div class="vqr"><div>In der App öffnen<br><span>Filter ${esc(scName(sc))}</span></div>${qrImg(sc, 14)}</div>`)}
      <table class="vl vteam"><colgroup><col style="width:${vD ? 29 : 44}%"><col><col><col>${vD ? '<col><col><col style="width:8%">' : ''}<col style="width:${vD ? 10 : 14}%"></colgroup>
      <thead><tr><th>Person · Funktion · Berechnung</th><th class="n">Budget</th><th class="n">± Budget</th><th class="n">CHF</th>${vD ? `<th class="n vv">${esc(vK)}</th><th class="n">± Vorjahr</th><th class="n">%</th>` : ''}<th class="vokh">Vorstand<br>ok&nbsp;&nbsp;Frage</th></tr></thead>
      <tbody>${body}<tr class="vtot"><td>Total ${esc(scName(sc))}</td><td class="n">${chf0(bSum(l))}</td><td class="n vbdc">${vBd(dL)}</td><td class="n">${chf0(sum(l))}</td>${vZellen(sum(l), vL)}<td></td></tr></tbody></table>
      ${fn.length ? `<div class="vfnl pdfstelle">${fn.map((t, i) => `<div><sup>${i + 1}</sup> ${esc(t)}</div>`).join('')}</div>` : ''}
      <div class="vnotiz pdfstelle"><span>Notizen / Rückfragen</span></div>
      <div class="vbereich pdfstelle"><div>Bereich ${esc(scName(sc))} freigegeben: ${kb} ja &nbsp; ${kb} mit Änderungen &nbsp; ${kb} zurück an Bereich</div><div>Visum: ____________</div></div></div>`; });
  // Abschnitte am Ende: Vergleich pro Team und pro Person (wie Auswertungen → Vergleich Vorjahr): Budget Saison vs. Saison davor, Ist Halbjahr vs. gleiches Halbjahr im Vorjahr
  let vglSeiten = '';
  if (vRef) {
    const vs = vRef.s, iJ = stIstDaten(s, hj), iV = stIstDaten(vs, hj), bJ = stBudgetDaten(s), bV = stBudgetDaten(vs), bK = stSaisonKurz(s), bvK = stSaisonKurz(vs), iK = vglKurz({s, hj});
    const pz = (j, v) => v ? vProz(j, v) : j ? '<span class="vd0">neu</span>' : '';
    const dz = (j, v) => v || j ? (v ? vDiff(j, v) : '') : '';
    const zel = r => `<td class="n">${r.b ? chf0(r.b) : '–'}</td><td class="n vv">${r.bv ? chf0(r.bv) : '–'}</td><td class="n">${dz(r.b, r.bv)}</td><td class="n">${pz(r.b, r.bv)}</td><td class="n" style="border-left:1px solid #ddd">${r.i ? chf0(r.i) : '–'}</td><td class="n vv">${r.iv ? chf0(r.iv) : '–'}</td><td class="n">${dz(r.i, r.iv)}</td><td class="n">${pz(r.i, r.iv)}</td>`;
    const th = `<th class="n">Budget ${esc(bK)}</th><th class="n vv">Budget ${esc(bvK)}</th><th class="n">Diff.</th><th class="n">%</th><th class="n" style="border-left:1px solid #ddd">Ist ${esc(iK)}</th><th class="n vv">Ist ${esc(vK)}</th><th class="n">Diff.</th><th class="n">%</th>`;
    const tot = l => { const S = k => l.reduce((a, r) => a + r[k], 0); return {b: S('b'), bv: S('bv'), i: S('i'), iv: S('iv')}; };
    const tOk = tid => tid && idx.t[tid] && (!ft || tid === ft);
    const tRows = [...new Set([...bJ.team.keys(), ...bV.team.keys(), ...iJ.team.keys(), ...iV.team.keys()])].filter(tOk)
      .map(tid => ({tid, b: bJ.team.get(tid) || 0, bv: bV.team.get(tid) || 0, i: iJ.team.get(tid) || 0, iv: iV.team.get(tid) || 0})).filter(r => r.b || r.bv || r.i || r.iv)
      .sort((a, b) => num(idx.t[a.tid]?.pos) - num(idx.t[b.tid]?.pos));
    const tWeg = r => !r.b && !r.i;
    // pro Person: mit Teamfilter nur die Beträge in diesem Team
    const pAdd = (m, k, b) => m.set(k, (m.get(k) || 0) + b);
    const pIst = d => { if (!ft) return d.per; const m = new Map(); d.pt.forEach((b, k) => { const [pid, tid] = k.split('@'); if (tid === ft) pAdd(m, pid, b); }); return m; };
    const pBud = x => { const m = new Map(); x.zuordnungen.filter(z => z.personId && scOk(z.teamId) && (!ft || z.teamId === ft)).forEach(z => { const b = budget(z); if (b) pAdd(m, z.personId, b); }); return m; };
    const piJ = pIst(iJ), piV = pIst(iV), pbJ = pBud(s), pbV = pBud(vs);
    const jetztIds = new Set(s.zuordnungen.filter(z => z.personId && scOk(z.teamId) && (!ft || z.teamId === ft)).map(z => z.personId));
    const teamsVon = (x, pid) => [...new Set(x.zuordnungen.filter(z => z.personId === pid && scOk(z.teamId) && (!ft || z.teamId === ft)).map(z => idx.t[z.teamId]?.id).filter(Boolean))].join(', ');
    const pRows = [...new Set([...jetztIds, ...piJ.keys(), ...piV.keys(), ...pbV.keys()])].filter(pid => idx.p[pid])
      .map(pid => { const weg = !jetztIds.has(pid); return {p: idx.p[pid], weg, teams: weg ? teamsVon(vs, pid) : teamsVon(s, pid), b: pbJ.get(pid) || 0, bv: pbV.get(pid) || 0, i: piJ.get(pid) || 0, iv: piV.get(pid) || 0}; })
      .filter(r => r.b || r.bv || r.i || r.iv).sort((a, b) => (a.weg - b.weg) || (b.b - a.b) || pnameRev(a.p).localeCompare(pnameRev(b.p), 'de'));
    const nNeu = pRows.filter(r => !r.weg && !r.bv && !r.iv).length, nWeg = pRows.filter(r => r.weg).length;
    const totZ = l => { const x = tot(l); return zel(x); };
    const info = `Budget: ganze Saison ${esc(bK)} gegenüber ${esc(bvK)}. Ist: ${esc(vglLang({s, hj}))} gegenüber ${esc(vglLang(vRef))}, aus Abrechnung und Belegen (wie in den Auswertungen). Orange = mehr, grün = weniger. Grau = damals dabei, heute ohne Funktion.${ft ? ' Nur Team ' + esc(tname(ft)) + '.' : ''}`;
    vglSeiten = `<div class="printlist vspdf vvgl" id="vs-vgl-team" data-toc="Vergleich Vorjahr pro Team">${kopf(`<span class="vlab">Vergleich Vorjahr</span> · pro Team · Budget ${esc(bK)} vs. ${esc(bvK)} · Ist ${esc(iK)} vs. ${esc(vK)}`, '')}
      <table class="vl"><colgroup><col style="width:28%"></colgroup><thead><tr><th>Team</th>${th}</tr></thead><tbody>${tRows.map(r => `<tr${tWeg(r) ? ' class="vweg"' : ''}><td class="vnw"><b>${esc(tname(r.tid))}</b></td>${zel(r)}</tr>`).join('')}
      <tr class="vtot"><td>Total ${tRows.length} Teams</td>${totZ(tRows)}</tr></tbody></table><div class="vgsinfo vvinfo">${info}</div></div>
      <div class="printlist vspdf vvgl" id="vs-vgl-person" data-toc="Vergleich Vorjahr pro Person">${kopf(`<span class="vlab">Vergleich Vorjahr</span> · pro Person · ${pRows.length - nWeg} Personen heute · ${nNeu} neu · ${nWeg} nicht mehr dabei`, '')}
      <table class="vl"><colgroup><col style="width:20%"><col style="width:13%"></colgroup><thead><tr><th>Person</th><th>Teams</th>${th}</tr></thead><tbody>${pRows.map(r => `<tr${r.weg ? ' class="vweg"' : ''}><td class="vnw"><b>${esc(pnameRev(r.p))}</b></td><td class="vnw">${esc(r.teams)}${r.weg ? ' <span class="vd0">(damals)</span>' : ''}</td>${zel(r)}</tr>`).join('')}
      <tr class="vtot"><td colspan="2">Total ${pRows.length} Personen</td>${totZ(pRows)}</tr></tbody></table><div class="vgsinfo vvinfo">${info}</div></div>`;
  }
  await vsSchrift();
  // Inhaltsverzeichnis aus den Abschnitten (id + data-toc), Links springen im PDF zum Abschnitt; Seitenzahlen setzt pdfVerweise
  const alles = seite1 + teile.join('') + vglSeiten, abschn = [...alles.matchAll(/id="(vs-[^"]+)" data-toc="([^"]+)"/g)].filter(m => m[1] !== 'vs-uebersicht');
  const inhalt = abschn.length ? `<div class="vtoc"><div class="vtoct">Inhalt</div><div class="vtocg" style="grid-template-rows:repeat(${Math.ceil(abschn.length / 2)},auto)">${abschn.map(m => `<a class="vtoce" href="#${m[1]}"><span>${m[2]}</span><span class="vtocl"></span><span class="vtocp"></span></a>`).join('')}</div></div>` : '';
  pdfZeigen(alles.replace('%%INHALT%%', inhalt), `Entschaedigung_${HJk[hj]}_${s.name}_Vorstand${scAktiv() && scAktiv() !== '-' ? '_' + scName(scAktiv()) : ''}`);
}
/* Budget Personen: Zuordnung per Drag and Drop in ein anderes Team ziehen (nur in der gruppierten Ansicht) */
const pbDragOk = () => !readOnly() && !(src?.kind === 'sb' && istTrainer());
let pbZiehe = null, pbUeber = null;
const pbDragAus = () => { pbUeber = null; document.querySelectorAll('.pbzieht,.pbueber').forEach(x => x.classList.remove('pbzieht', 'pbueber')); };
document.addEventListener('dragstart', e => { const tr = e.target.closest?.('[data-pbdrag]'); if (!tr) return; pbZiehe = tr.dataset.pbdrag; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', pbZiehe); } catch (x) {} tr.classList.add('pbzieht'); });
document.addEventListener('dragend', () => { pbZiehe = null; pbDragAus(); });
document.addEventListener('dragover', e => { if (!pbZiehe) return; const t = e.target.closest?.('[data-pbdrop]'); if (!t) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  const tid = t.dataset.pbdrop; if (pbUeber === tid) return; document.querySelectorAll('.pbueber').forEach(x => x.classList.remove('pbueber'));
  pbUeber = tid; document.querySelectorAll(`#main [data-pbdrop="${CSS.escape(tid)}"]`).forEach(x => x.classList.add('pbueber')); });
document.addEventListener('drop', e => { if (!pbZiehe) return; const t = e.target.closest?.('[data-pbdrop]'); if (!t) return; e.preventDefault(); const zid = pbZiehe, tid = t.dataset.pbdrop; pbZiehe = null; pbDragAus(); pbVerschieben(zid, tid); });
async function pbVerschieben(zid, tid){
  if (budgetGesperrt()) return budgetFrei(() => pbVerschieben(zid, tid));
  const s = S(), z = s.zuordnungen.find(x => x.id === zid); if (!z || !tid || z.teamId === tid) return;
  const istJ = istJahr(s, z), wer = z.personId && idx.p[z.personId] ? pname(idx.p[z.personId]) : 'Offene Zuordnung';
  if (!await frage(`${wer} (${z.rolle || fname(z.funktionId)}) von «${tname(z.teamId)}» nach «${tname(tid)}» verschieben? Budget, Einheiten und Erfassung bleiben bei der Zuordnung und zählen danach für ${tname(tid)}.${istJ ? ` Das bisherige Ist von CHF ${chf0(istJ)} geht mit.` : ''}`, 'Verschieben')) return;
  z.teamId = tid; persist(); render(); toast(`Verschoben nach ${tname(tid)}`);
}
V.personenbudget = () => {
  const s = S();
  const ft = ui.q.pbTeam || '', ff = ui.q.pbFkt || '', rows = pbZeilen(s);
  const bereiche = [...new Set(D.funktionen.map(f => f.bereich))];
  const tot = k => chf0(rows.reduce((a, r) => a + k(r), 0));
  const gruppe = ui.pbGruppe !== false, drag = gruppe && pbDragOk();
  const grp = gruppe ? {key: r => r.z.teamId || '', order: k => k ? num(idx.t[k]?.pos) : 1e9, attr: k => drag ? `data-pbdrop="${esc(k)}"` : '',
    head: (k, l) => `<div class="tgrpk"><b>${esc(k ? tname(k) : 'Ohne Team')}</b><span class="muted">${l.length} ${l.length === 1 ? 'Zuordnung' : 'Zuordnungen'} · Budget ${chf0(l.reduce((a, r) => a + budget(r.z), 0))} · Ist ${chf0(l.reduce((a, r) => a + istJahr(s, r.z), 0))}</span>${k ? `<a class="btn sm" data-act="zuEdit" data-team="${esc(k)}">+ in diesem Team</a>` : ''}</div>`} : null;
  return pageTop(src?.kind === 'sb' && istTrainer() ? 'Meine Entschädigung' : 'Budget Personen') + budgetFreigabeLeiste(s) +
    `<div class="card"><h2>Zuordnungen ${esc(s.name)} <small>Person × Team × Funktion, mit Ansatz und Jahresbudget</small></h2>
    <div class="toolbar">${searchBox('pb')}
      <select data-qs="pbTeam"><option value="">Alle Teams</option>${D.teams.map(t => `<option value="${t.id}" ${ft === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      <select data-qs="pbFkt"><option value="">Alle Bereiche</option>${bereiche.map(b => `<option ${ff === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
      <span class="sp"></span><button class="btn" data-act="pbExcel" title="Gruppiert pro Team mit Zwischensummen, plus flache Liste">📊 Excel</button><button class="btn" data-act="pbPdf" title="Gruppiert pro Team mit Zwischensummen">📄 PDF</button><button class="btn" data-act="csvZuordnungen">CSV</button><button class="btn pri" data-act="zuEdit">+ Zuordnung</button></div>
    <div class="toolbar" style="margin-top:-4px"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-pbgruppe ${gruppe ? 'checked' : ''}> Nach Team gruppiert</label>${drag ? '<span class="hint">Zeile am ⠿ in ein anderes Team ziehen, um die Zuordnung zu verschieben.</span>' : ''}</div>
    ${table('pb', [
      {key: 'person', label: 'Person', v: r => pnameRev(r.p), h: r => (drag ? '<span class="pbgriff" title="Ziehen, um das Team zu wechseln" aria-hidden="true">⠿</span>' : '') + (r.p ? `<a data-act="personDetail" data-id="${r.p.id}" style="cursor:pointer">${esc(pname(r.p))}</a>${jsBadge(r.p, s, r.z)}` : '<span class="tag red">offen</span>')},
      ...(gruppe ? [] : [{key: 'team', label: 'Team', kurz: 1, v: r => tname(r.z.teamId)}]),
      {key: 'fkt', label: 'Funktion', kurz: 1, v: r => r.z.rolle || fname(r.z.funktionId)},
      {key: 'art', label: 'Abrechnung', v: r => art(r.z), h: r => `<span class="tag ${ARTtag[art(r.z)]}">${artName(r.z)}</span>`},
      {key: 'js', label: 'J+S', n: 1, v: r => art(r.z) === 'einheiten' ? num(r.z.js) : '', h: r => art(r.z) === 'einheiten' ? num(r.z.js) : ''},
      {key: 'treue', label: 'Treue', n: 1, v: r => art(r.z) === 'einheiten' ? num(r.z.treue) : ''},
      {key: 'faktor', label: 'Faktor', n: 1, v: r => art(r.z) === 'einheiten' ? num(r.z.faktor) : ''},
      {key: 'ansatz', label: 'Ansatz', n: 1, v: r => art(r.z) === 'einheiten' ? ansatzEff(r.z) : art(r.z) === 'einsatz' ? ansatzE(r.z) : 0, h: r => art(r.z) === 'einheiten' ? (ansatzM(r.z) ? `<span title="aus Budget manuell ÷ Einheiten (berechnet wäre ${chf(ansatz(r.z))})">${chf(ansatzEff(r.z))} <span class="tag">m</span></span>` : chf(ansatz(r.z))) : art(r.z) === 'einsatz' ? chf(ansatzE(r.z)) : ''},
      {key: 'menge', label: 'Menge Budget', n: 1, v: r => art(r.z) === 'einheiten' ? num(r.z.einheitenBudget) : art(r.z) === 'einsatz' ? num(r.z.budgetEinsaetze) : '', h: r => art(r.z) === 'einheiten' ? num(r.z.einheitenBudget) + ' ' + einhWort(r.z, 1) : art(r.z) === 'einsatz' ? num(r.z.budgetEinsaetze) + ' Eins.' : `${chf0(r.z.pauschaleH1)} / ${chf0(r.z.pauschaleH2)}`},
      {key: 'budget', label: 'Budget Jahr', n: 1, v: r => budget(r.z), h: r => `<b>${chf0(budget(r.z))}</b>${isSet(r.z.budgetManuell) ? ' <span class="tag" title="Betrag manuell gesetzt">m</span>' : ''}`},
      {key: 'ist', label: 'Ist (1.+2. HJ)', n: 1, v: r => istJahr(s, r.z), h: r => chf0(istJahr(s, r.z))},
      {key: 'notiz', label: 'Notiz', v: r => r.z.notiz, h: r => `<span class="muted" title="${esc(r.z.notiz)}">${esc((r.z.notiz || '').slice(0, 28))}</span>`},
      {key: 'x', label: '', ns: 1, h: r => `<button class="btn sm" data-act="zuEdit" data-id="${r.z.id}">bearbeiten</button>`},
    ], rows, {foot: {person: `${rows.length} Zuordnungen`, budget: tot(r => budget(r.z)), ist: tot(r => istJahr(s, r.z))}, sort: {key: gruppe ? 'person' : 'team'}, group: grp, rowAttr: drag ? r => `draggable="true" data-pbdrag="${esc(r.z.id)}" data-pbdrop="${esc(r.z.teamId || '')}"` : null})}
    <p class="hint">Ansatz pro Einheit = (Grundbeitrag + J+S + Vereinstreue) × Faktor. Budget = Einheiten Budget × Ansatz, ausser ein Betrag ist manuell gesetzt (m).</p></div>`;
};

/* Entschädigung: eine Tabelle für Übersicht, Team und «Meine Einsätze». Übersicht gruppiert nach Team, im Team und für Trainer nach Art
   (Einheiten aus der NDS, pro Einsatz, Pauschalen). Pauschalen werden mit einem Knopf bestätigt, nicht mit einer Zahl. */
/* Verzicht auf Auszahlung pro Funktion: Betrag wird 0, der Kommentar steht im Beleg und in den Listen (analog Ausrüstungsgutschein).
   Gespeichert in erfassung.verzicht (Text). Ändern setzt den Status wie jede andere Änderung zurück auf «erfasst». */
function vzDialog(zid){
  const s = S(), hj = ui.hj, z = s.zuordnungen.find(x => x.id === zid); if (!z) return;
  const e = erf(s, hj, zid) || {}, alt = vzText(e), altArt = vzNicht(e) ? 'nicht' : alt ? 'verzicht' : '', b = istVoll(s, z, hj) || (art(z) === 'pauschal' ? num(z['pauschale' + hj]) : 0), wer = pname(idx.p[z.personId]);
  const naOk = src?.kind !== 'sb' || src.naOk, wahl = altArt || 'verzicht';
  const opt = (v, t, h) => `<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0;cursor:pointer"><input type="radio" name="art" value="${v}" ${wahl === v ? 'checked' : ''} style="margin-top:3px"><span><b>${t}</b><br><span class="hint">${h}</span></span></label>`;
  dialog(alt ? `${vzName(e)} bearbeiten` : 'Auf CHF 0 setzen', `<p><b>${esc(wer)}</b> · ${esc(z.rolle || fname(z.funktionId))} · ${esc(tname(z.teamId))} · ${esc(HJ[hj])}</p>
    <p>${b ? `${art(z) === 'pauschal' ? 'Pauschale' : 'Erfasst sind'} CHF ${chf(b)}.` : 'Noch nichts erfasst.'} Für diese Funktion wird <b>CHF 0</b> ausbezahlt. Der Kommentar steht im Beleg, in der Auszahlungsliste und im PDF für den Vorstand.</p>
    ${naOk ? `<div style="margin:4px 0 10px">${opt('verzicht', 'Verzicht', 'Die Person hat die Funktion ausgeübt und verzichtet freiwillig auf die Auszahlung.')}${opt('nicht', 'Funktion nicht ausgeübt', 'Die Person hat die Funktion in diesem Halbjahr nicht ausgeübt. Es besteht kein Anspruch.')}</div>` : ''}
    <div class="form"><label>Kommentar (Pflicht)<textarea name="verzicht" rows="3" maxlength="300" placeholder="z. B. verzichtet zugunsten der Teamkasse / Funktion ab Oktober nicht mehr ausgeübt">${esc(alt)}</textarea></label></div>
    ${alt ? '<p class="hint">«Aufheben» zahlt den erfassten Betrag wieder normal aus.</p>' : ''}`,
    `<button class="btn" value="cancel">Abbrechen</button>${alt ? '<button class="btn" value="weg">Aufheben</button>' : ''}<button class="btn pri" value="ok">Speichern</button>`,
    (rv, v) => { if (rv !== 'ok' && rv !== 'weg') return; const txt = rv === 'weg' ? '' : String(v.verzicht || '').trim(), neuArt = !txt ? '' : naOk && v.art === 'nicht' ? 'nicht' : 'verzicht';
      if (rv === 'ok' && txt.length < 3) return toast('Bitte einen Kommentar schreiben');
      if (txt === alt && neuArt === altArt) return;
      const t = s.erfassung[hj] ||= {}, e2 = t[zid] ||= {}, hatteSt = !!e2.status;
      if (txt) e2.verzicht = txt; else delete e2.verzicht;
      if (neuArt === 'nicht') e2.vzArt = 'nicht'; else delete e2.vzArt;
      if (hatteSt) { delete e2.status; delete e2.statusAm; delete e2.statusVon; }
      delete e2.stimmt;
      if (!Object.keys(e2).length) delete t[zid];
      persist(); render(); toast(!txt ? `${altArt === 'nicht' ? '«Nicht ausgeübt»' : 'Verzicht'} aufgehoben` : neuArt === 'nicht' ? `Gespeichert: ${wer} hat diese Funktion nicht ausgeübt, CHF 0` : `Verzicht gespeichert: ${wer} erhält für diese Funktion CHF 0`); });
}
const ENT_ART = [['einheiten', 'Einheiten aus der NDS'], ['offen', 'Einsätze «Fussball für Alle»'], ['einsatz', 'Pro Einsatz'], ['pauschal', 'Pauschalen']];
