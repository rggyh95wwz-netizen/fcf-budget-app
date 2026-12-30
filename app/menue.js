"use strict";
/* ---------- Eigene Ansichten: wer mehrere Aufgaben hat (Admin, Sportchef, Trainer), wählt, womit er arbeitet ----------
   Gefiltert wird nur die Anzeige: src.rolle wird auf die gewählte Ansicht gestellt, src.echtRolle bleibt die Rolle aus der Datenbank.
   Die Rechte (RLS) ändern sich nicht. D bleibt immer vollständig, sonst würde das Speichern fehlende Zeilen löschen. Gefiltert wird darum erst beim Zeichnen (ansRahmen).
   Nicht verwechseln mit «Ansicht als Person» (benAls): das ist eine Vorschau für Admins, nur zum Lesen. */
const ANS_KEY = 'fcf_ansicht', ANS_SESS = 'fcf_ansicht_gewaehlt';
let ansAktiv = null;   // gewählte Ansicht in dieser Sitzung: 'trainer', 'sportchef' oder '' (eigene Rolle)
const ansMerk = () => { try { const m = JSON.parse(localStorage.getItem(ANS_KEY) || 'null'); if (m && m.user === src?.user) return m; } catch(e){} return {}; };
const ansSpeichern = x => { try { localStorage.setItem(ANS_KEY, JSON.stringify({...ansMerk(), ...x, user: src.user})); } catch(e){} };
const ansTeamsTrainer = () => {   // Sportteams der Person in der laufenden oder einer späteren Saison
  const d = new Date(), y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1, ab = `${y}-${String(y + 1).slice(2)}`;
  const ids = new Set(D.saisons.filter(s => s.id >= ab).flatMap(s => s.zuordnungen.filter(z => z.personId === src.personId).map(z => z.teamId)));
  return D.teams.filter(t => ids.has(t.id) && t.aktiv !== false && !OHNE_PLATZ.includes(t.kategorie));
};
const ansTeamsBereich = () => D.teams.filter(t => t.aktiv !== false && zustaendig()[t.id] === src.personId);
function ansichten(){
  if (src?.kind !== 'sb' || src.vorschau || !src.personId || !D) return [];
  const echt = src.echtRolle || src.rolle; if (!['admin', 'geschaeftsstelle', 'sportchef'].includes(echt)) return [];
  const l = [], kurz = ts => ts.length > 5 ? `${ts.length} Teams` : ts.map(t => t.name.replace(/^Juniorinnen (?=FF)/, '').replace(/\s*\(.*\)$/, '')).join(', ');
  const tt = ansTeamsTrainer(), tb = ansTeamsBereich();
  if (tt.length) l.push({id: 'trainer', ic: 'mein', name: 'Trainer', info: `Deine Teams, Teamspesen und deine Entschädigung: ${kurz(tt)}`});
  if (echt !== 'sportchef' && tb.length && bereichArt(src.personId) === 'sport') l.push({id: 'sportchef', ic: 'teamseite', name: 'Sportchef', info: `Nur dein Bereich: ${kurz(tb)}`});
  l.push({id: '', ic: 'einstellungen', name: ROLLEN[echt], info: echt === 'sportchef' ? 'Alle Teams, Budget und Abrechnung' : 'Alles vom ganzen Verein, Einstellungen, Zahlungen'});
  return l.length > 1 ? l : [];
}
const ansJetzt = () => ansichten().find(a => a.id === (src.modus || ''));
/* ----- Trainer: ein Team ist immer gewählt, alle Trainer-Seiten zeigen nur dieses Team (spMeineTeams). «Meine Entschädigung» und «Mein Profil» gelten für die Person. ----- */
const trAn = () => src?.kind === 'sb' && istTrainer();
const trSport = t => !!t && !OHNE_PLATZ.includes(t.kategorie);
const trAlle = (s = S()) => [...new Set(s.zuordnungen.filter(z => z.personId === src?.personId).map(z => z.teamId))].map(id => idx.t[id]).filter(Boolean).sort((a, b) => trSport(b) - trSport(a) || num(a.pos) - num(b.pos));
const trTeam = (s = S()) => { const l = trAlle(s), id = ui.trTeam || ansMerk().team; return l.find(t => t.id === id) || l[0]; };
function trWaehlen(id){
  if (trTeam()?.id === id) return;
  if ($('#auf')) aufWeg();
  ui.trTeam = id; if (!src.vorschau) ansSpeichern({team: id});
  Object.assign(ui, {q: {}, tsTeam: id, spTeam: id, bwTeam: '', trTab: '', trD: null, nl: null, hs: null, spEdit: null, ab: null});
}
/* Offene Aufgaben eines Teams. Angefangene Teamspesen zählen, leere nicht. */
function trOffen(id, nurSpesen){
  const alt = [src.modus, ui.view, ui.trTeam], echt = !trAn();
  try { if (echt) ansRolle('trainer'); ui.view = 'mein'; ui.trTeam = id; const n = idx.t[id]?.name; return ansRahmen(() => ztDaten(S(), ui.hj || 'H1').mein.filter(x => x.titel === n && !(x.art === 'S' && /^noch nichts/.test(x.info)) && (!nurSpesen || x.art === 'S')).length); }
  catch(e){ return 0; } finally { if (echt) ansRolle(alt[0]); [, ui.view, ui.trTeam] = alt; }
}
const trMit = id => { if (trAn() && trAlle().some(t => t.id === id)) trWaehlen(id); };   // Seite eines anderen eigenen Teams öffnen
const ansWahl = () => !!src && D && (ansichten().length > 0 || trAn() && trAlle().length > 1);
function ansKopf(){
  if (src?.kind !== 'sb') return ''; const t = trAn() && trTeam(), a = ansJetzt(); if (!t && !a) return '';
  const i = `<span>${ico(t ? 'teamseite' : a.ic)}</span><span><small>${t ? 'Trainer' : 'Ansicht'}</small><b>${esc(t ? t.name : a.name)}</b></span>`;
  return ansWahl() ? `<button class="ansbtn" data-act="ansDialog" title="${t ? 'Team oder Ansicht wechseln' : 'Ansicht wechseln'}">${i}<i>▾</i></button>` : `<div class="ansbtn fest">${i}</div>`;
}
const ansImBereich = t => src?.modus !== 'sportchef' || zustaendig()[t.id] === src.personId;
function ansRolle(m){ src.echtRolle ||= src.rolle; src.modus = m; src.rolle = m || src.echtRolle; }
/* Nach dem Laden: gewählte Ansicht wieder einstellen, sonst fragen. Direkte Links fragen nie und öffnen die eigene Rolle, wenn die Seite in der Ansicht fehlt. */
function ansStart(quiet, direkt){
  if (src.kind !== 'sb') return;
  src.rolle = src.echtRolle; src.modus = '';
  const l = ansichten(); if (!l.length) { ui.ansFrage = false; return; }
  const merk = ansMerk(), m = ansAktiv ?? merk.modus ?? ''; let gewaehlt = false; try { gewaehlt = sessionStorage.getItem(ANS_SESS) === src.user; } catch(e){}
  ansRolle(l.some(a => a.id === m) ? m : '');
  if (direkt && !quiet && src.modus && (GS_URL || ui.link || !navErlaubt(ui.view))) ansRolle('');
  if (!quiet) ui.ansFrage = !direkt && !gewaehlt && !merk.ohneFrage;
  if (!quiet || ansAktiv !== null) ansAktiv = src.modus;
  if (!ui.hilfeZiel && !istTrainer() && (ui.view === 'mein' || (src.modus && !navErlaubt(ui.view) && !quiet))) ui.view = 'dashboard';
}
function ansWaehlen(m){
  if (m.startsWith('t:')) { const id = m.slice(2); trWaehlen(id); if (trAn() && !ui.ansFrage) { if (!navErlaubt(ui.view) || ui.view === 'aufstellung') ui.view = 'mein'; ui.sheet = false; render(); window.scrollTo(0, 0); return; } m = 'trainer'; }
  aufWeg();
  if (!ansichten().some(a => a.id === m)) return;
  ansRolle(m); ansAktiv = m; ansSpeichern({modus: m}); try { sessionStorage.setItem(ANS_SESS, src.user); } catch(e){}
  ui.ansFrage = false; ui.sheet = false; ui.q = {}; ui.spTeam = ''; ui.bmTeam = ''; ui.ztTyp = ''; ui.bu = null; ui.bl = null; ui.tn = null; ui.bk = {}; ui.ff = null; ui.ffId = ''; ui.ffKurs = '';
  if (m === 'sportchef') ui.sc = src.personId;
  else { let g = null; try { g = localStorage.getItem('fcf_sc'); } catch(e){} ui.sc = g ?? (scListe().includes(src.personId) ? src.personId : ''); }
  ui.view = istTrainer() ? 'mein' : 'dashboard'; render(); window.scrollTo(0, 0);
  if (istTrainer()) setTimeout(profilHinweis, 400);
}
/* Beim Zeichnen nur zeigen, was zur Ansicht gehört. Läuft synchron, danach sind die Daten wieder vollständig. */
function ansRahmen(fn){
  const m = src?.modus; if (!m || (m === 'sportchef' && ui.view !== 'dashboard')) return fn();
  const alt = D.saisons.map(s => [s, s.zuordnungen, s.teamBudget, s.gutscheine]);
  try {
    D.saisons.forEach(s => {
      if (m === 'trainer') { s.zuordnungen = s.zuordnungen.filter(z => z.personId === src.personId); s.gutscheine = (s.gutscheine || []).filter(g => g.personId === src.personId); return; }
      const ok = id => zustaendig()[id] === src.personId;
      s.zuordnungen = s.zuordnungen.filter(z => ok(z.teamId)); s.gutscheine = (s.gutscheine || []).filter(g => ok(g.teamId));
      s.teamBudget = Object.fromEntries(Object.entries(s.teamBudget).filter(([id]) => ok(id)));
    });
    return fn();
  } finally { alt.forEach(([s, z, t, g]) => { s.zuordnungen = z; s.teamBudget = t; s.gutscheine = g; }); }
}
/* Offene Aufgaben («Für dich zu tun») in einer anderen Ansicht zählen */
function ansOffen(id){
  const alt = [src.modus, ui.view];
  try { ansRolle(id); ui.view = istTrainer() ? 'mein' : 'dashboard'; return ansRahmen(() => ztDaten(S(), ui.hj || 'H1').mein.length); }
  catch(e){ return 0; } finally { ansRolle(alt[0]); ui.view = alt[1]; }
}
function ansListe(marke){
  const jetzt = src.modus || '', ans = ansichten(), z = (v, ic, name, info, an, n) => `<button type="submit" class="answahl${an ? ' on' : ''}" data-act="ansWaehlen" data-v="${esc(v)}" value="ans:${esc(v)}">${ico(ic)}<span><b>${esc(name)}</b><small>${esc(info)}</small></span>${an ? (marke ? `<em>${marke}</em>` : '') : n ? `<em class="zahl" title="Offene Aufgaben">${n}</em>` : ''}</button>`;
  const alle = trAlle(), teams = trAn() || ans.some(a => a.id === 'trainer') ? alle.length ? alle : ans.length ? ansTeamsTrainer() : [] : [], rest = ans.filter(a => a.id !== 'trainer'), t = trAn() && trTeam();
  return (teams.length ? `<p class="anst">${teams.length > 1 ? 'Meine Teams' : 'Mein Team'}</p>` + teams.map(x => z('t:' + x.id, 'teamseite', x.name, trSport(x) ? 'Als Trainer' : 'Meine Funktion', t?.id === x.id, t?.id === x.id ? 0 : trOffen(x.id))).join('') : '') +
    (rest.length ? `<p class="anst">Andere Ansichten</p>` + rest.map(a => z(a.id, a.ic, a.name, a.info, a.id === jetzt, a.id === jetzt ? 0 : ansOffen(a.id))).join('') : '') +
    (ans.length ? `<label class="ansimmer"><input type="checkbox" class="azcb" ${ansMerk().ohneFrage ? 'checked' : ''} onchange="ansSpeichern({ohneFrage: this.checked})"> Beim Öffnen nicht mehr fragen, letzte Ansicht nehmen</label>` : '');
}
function ansFrageKarte(){
  return `<div class="ansfrage"><img class="loginlogo" src="logo.png" alt="FC Frauenfeld"><h1>Hallo ${esc(idx.p[src.personId]?.vorname || '')}</h1><p class="muted">Womit möchtest du starten?</p>${ansListe(ansMerk().modus != null ? 'zuletzt' : '')}<p class="hint">Die rote Zahl zeigt offene Aufgaben. Du kannst die Ansicht jederzeit oben wechseln.</p></div>`;
}
function ansDialog(){
  dialog('Wohin?', ansListe('aktiv') + (ansichten().length ? '<p class="hint">Die Auswahl ändert nur, was du siehst. Deine Rechte bleiben gleich.</p>' : ''), '<button class="btn" value="cancel">Schliessen</button>', v => { if (String(v).startsWith('ans:')) ansWaehlen(v.slice(4)); });
}
const NAV_BEREICH = [
  ['Start', [['dashboard', '◧', 'Start']]],
  ['Mein Bereich', [['teamseite', '▣', 'Teams'], ['personen', '☺', 'Staff'], ['buchungen', '📅', 'Buchungen'], ['bewertung', '⭐', 'Spielerbewertung'], ['platzplan', '⚽', 'Platzplanung'], ['nummern', '👕', 'Nummern Mädchen']]],
  ['Saison planen', [['budgetmatrix', '▦', 'Budget-Matrix'], ['personenbudget', '👤', 'Budget Personen'], ['vereinbarungen', '✍', 'Vereinbarungen']]],
  ['Abrechnen', [['erfassung', '✎', 'Entschädigung'], ['spesen', '🧾', 'Teamspesen'], ['schuhgeld', '👟', 'Schuhgeld'], ['konsum', '🥤', 'Gutschein Beizli']]],
  ['Hilfe', [['hilfe', '?', 'Hilfe']]],
  ['_', [['person', '☺', 'Person'], ['budgetlog', '🕘', 'Budget-Protokoll'], ['defekt', '🛠', 'Defekt melden'], ['abmelden', '🚫', 'Training abmelden']]],
];
const mbDarf = () => src?.kind === 'sb' && !!(src.mb?.teams?.length || src.mb?.leitung || src.mb?.verein);
function navListe(){
  if (src?.kind === 'sb' && rolle() === 'medien') return [['News', [['berichte', '📰', 'News']]], ['Hilfe', [['hilfe', '?', 'Hilfe']]]];
  if (src?.modus === 'sportchef') { const s = D && S(), da = {schuhgeld: !!s && tkNeu(s) && sgTeams(s).length > 0, konsum: !!s && kgTeams(s).length > 0}; return NAV_BEREICH.map(([g, it]) => [g, it.filter(x => da[x[0]] !== false)]); }   // Gutscheine nur, wenn der Bereich ein Budget dafür hat
  if (src?.modus === 'trainer') return navListeRoh().filter(g => !['Sponsoring', 'Webseite', 'Platzplanung'].includes(g[0])).map(([g, it]) => [g, it.filter(x => !['material', 'defekte'].includes(x[0]))]);   // Zusatzaufgaben im Verein stehen in der eigenen Rolle
  const nav = navListeRoh(), weg = (src?.kind === 'sb' && (istAdmin() || istGS()) ? [] : src?.kind === 'sb' ? ['benutzer', 'anmeldungen', 'mitglieder'] : ['anmeldungen', 'mitglieder']).concat(src?.kind === 'sb' && !bwDarf() ? ['bewertung'] : [], nlDarf() ? [] : ['namen'], istVorstand() ? ['einloesen', 'defekt', 'abmelden'] : [], src?.kind === 'sb' && !(istAdmin() || istGS()) ? ['zahlungslauf'] : [], src?.kind === 'sb' && istAdmin() && !src.vorschau ? [] : ['sportmember', 'mitgliederabgleich', 'teamzuordnung', ...(src?.kind === 'sb' ? ['importe'] : [])], readOnly() ? ['importe'] : [], src?.kind === 'sb' && (istAdmin() || istGS()) && !src.vorschau || src?.kind === 'files' ? [] : ['whatsapp'], src?.kind === 'sb' && soDarf() ? [] : ['sponsoren'], src?.kind === 'sb' ? [] : ['kontakte', 'vereinbarungen', 'buchungen'], angDarf() ? [] : ['angebote'], ffDarf() ? [] : ['fussball'], tnDarf() ? [] : ['nummern'], src?.kind === 'sb' && !foDarf() ? ['aufstellung'] : [], mbDarf() ? [] : ['berichte']);
  let r = weg.length ? nav.map(([g, it]) => [g, it.filter(x => !weg.includes(x[0]))]).filter(g => g[1].length) : nav;
  const alle = r.flatMap(g => g[1]).map(x => x[0]);
  if (!alle.includes('sponsoren') && alle.includes('patronate') && src?.kind === 'sb' && !istTrainer()) r = r.map(([g, it]) => g === '_' ? [g, it.filter(x => x[0] !== 'patronate')] : [g, it]).map(([g, it]) => g === 'Verein' ? [g, [['patronate', '🤝', 'Patronate'], ...it]] : [g, it]);
  return r;
}
function trNav(){
  const t = D && trTeam(), sp = trSport(t) && foDarf(), f = foDarf();
  return [['Start', [['mein', '⌂', 'Start']]],
    [t ? t.name : 'Mein Team', [['teamseite', '▣', sp ? 'Spieler' : 'Team-Seite'], ...(sp ? [['spiele', '⚽', 'Spiele']] : []), ...(taDa(t) ? [['training', '🏃', 'Trainings']] : []), ['buchungen', '📅', 'Buchungen'], ...(tnDarf() && TN_TEAMS.includes(t?.id) ? [['nummern', '👕', 'Nummern']] : [])]],
    ['Kosten', [['spesen', '🧾', 'Teamspesen'], ['erfassung', '✎', 'Meine Entschädigung'], ...(t && kgHat(S(), t.id) ? [['konsum', '🥤', 'Gutschein Beizli']] : [])]],
    ...(ptChef() ? [['Sponsoring', [['patronate', '🤝', 'Patronate'], ['sponsoren', '🏢', 'Sponsoren']]]] : []), ...(kxDarf() ? [['Webseite', [['kontakte', '☎', 'Kontakte Webseite']]]] : []), ...(ppWart() ? [['Platzplanung', [['platzplan', '⚽', 'Platzplanung']]]] : []),
    ['Verein', [['fussball', '⚽', 'Fussball für Alle'], ...(mbDarf() ? [['berichte', '📰', 'News']] : []), ...(matChef() ? [['material', '📦', 'Materiallager'], ['defekte', '📋', 'Defekte']] : [])]],
    ['Ich', [['personen', '☺', 'Mein Profil']]], ['Hilfe', [['hilfe', '?', 'Hilfe']]],
    ['_', [...(f && sp ? [['aufstellung', '⚽', 'Spiel'], ['namen', '🎓', 'Namen lernen']] : []), ...(bwDarf() ? [['bewertung', '⭐', 'Spielerbewertung']] : []), ['personenbudget', '👤', 'Mein Budget'], ['auszahlung', '📄', 'Meine Dokumente'], ['abmelden', '🚫', 'Training abmelden'], ['defekt', '🛠', 'Defekt melden']]]];
}
function navListeRoh(){
  if (istGS()) return [['Start', [['dashboard', '◧', 'Start']]], ['Saison planen', [['funktionen', '⚙', 'Funktionskatalog'], ['vereinbarungen', '✍', 'Vereinbarungen']]], ['Abrechnen', [['spesen', '🧾', 'Teamspesen'], ['konsum', '🥤', 'Gutschein Beizli'], ['zahlungslauf', '₣', 'Zahlungslauf'], ['auszahlung', '📄', 'Belege und Lohnausweise']]], ['Verein', [['anmeldungen', '📝', 'Neuanmeldungen'], ['sponsoren', '🏢', 'Sponsoring'], ['kontakte', '☎', 'Kontakte Webseite'], ['berichte', '📰', 'News'], ['fussball', '🎫', 'Angebote'], ['whatsapp', '💬', 'WhatsApp-Versand'], ['buchungen', '📅', 'Buchungen'], ['nummern', '👕', 'Nummern Mädchen']]], ['System', [['hilfe', '?', 'Hilfe']]], ['_', [['person', '☺', 'Person'], ['patronate', '🤝', 'Patronate'], ['defekt', '🛠', 'Defekt melden'], ['abmelden', '🚫', 'Training abmelden'], ['angebote', '🎫', 'Kurse mit Startcode']]]];
  return src?.kind === 'sb' && rolle() === 'shop' ? [['Shop', [['fussball', '🎫', 'Angebote'], ['einloesen', '🎟', 'Gutschein einlösen'], ['nummern', '👕', 'Nummern Mädchen'], ...(mbDarf() ? [['berichte', '📰', 'News']] : [])]], ['_', [['angebote', '🎫', 'Kurse mit Startcode']]]] : !src || src.kind !== 'sb' || !istTrainer() ? NAV : trNav();
}
/* Links zu den anderen Systemen des Vereins, unten im Menü und am Handy unter «Mehr». Öffnen in einem neuen Tab. wer = nur diese Rollen, sonst alle */
const NAV_LINKS = [
  {name: 'Webseite', icon: 'webseite', url: 'https://www.holdsport.net/klub/fc-frauenfeld--2'},
  {name: 'Club Corner', icon: 'clubcorner', url: 'https://www.clubcorner.ch/'},
  {name: 'Sportmember', icon: 'smlink', url: 'https://www.sportmember.ch/'},
  {name: 'Matchcenter', icon: 'matchcenter', url: 'https://matchcenter.ofv.swiss/default.aspx?oid=9&lng=1&v=1784'},
  {name: 'J+S (NDS)', icon: 'nds', url: 'https://www.nds.baspo.admin.ch/', wer: ['admin', 'geschaeftsstelle', 'sportchef', 'trainer']},
  {name: 'bexio', icon: 'bexio', url: 'https://office.bexio.com/', wer: ['admin', 'geschaeftsstelle', 'vorstand']},
  {name: 'Nextcloud', icon: 'nextcloud', url: 'https://nextcloud.fcf.ch', wer: ['admin', 'geschaeftsstelle', 'vorstand', 'sportchef']},
];
const navLinks = () => !src ? [] : NAV_LINKS.filter(l => !l.wer || l.wer.includes(rolle()));
const navLinkHTML = l => `<a href="${l.url}" target="_blank" rel="noopener" data-tip="${l.name}" aria-label="${l.name}, öffnet in neuem Tab"><span>${ico(l.icon)}</span>${l.name}`;
/* Hauptpunkte unten in der App-Leiste, je Rolle (Rest unter «Mehr») */
const APP_TABS = {trainer: [['mein', 'Start'], ['teamseite', ''], ['spiele', 'Spiele'], ['spesen', 'Kosten']], leitung: [['dashboard', 'Start'], ['teamseite', 'Teams'], ['erfassung', 'Entschädigung'], ['spesen', 'Spesen']], shop: [['einloesen', 'Einlösen'], ['fussball', 'Angebote'], ['nummern', 'Nummern']], gs: [['dashboard', 'Start'], ['spesen', 'Spesen'], ['zahlungslauf', 'Zahlung'], ['auszahlung', 'Belege']], medien: [['berichte', 'News'], ['hilfe', 'Hilfe']]};
function renderNav(){
  const nav = navListe(), rail = document.documentElement.classList.contains('rail');
  $('#nav').innerHTML = `<div class="brand"><img class="logo" src="logo.png" alt="${esc(D.verein.kurz || 'FCF')}"><div><b>FCF Staff</b><small>${esc(D.verein.name)}</small></div><button class="navtog" data-act="navRail" title="Menü ${rail ? 'aufklappen' : 'einklappen'}">${rail ? '»' : '«'}</button></div>` +
    ansKopf() +
    (src && spLeitung() ? `<div class="navsuche"><input type="search" id="sucheNav" list="sucheListe" placeholder="🔍 Person oder Team" aria-label="Suchen">${sucheDatalist()}</div>` : '') +
    (meldenDarf() ? `<div class="navmelden"><button class="btn sm" data-act="meldenDialog" data-tip="Melden" title="Defekt melden oder Training abmelden"><span>${ico('defekt', '🛠')}</span><b>Melden</b></button></div>` : '') +
    nav.filter(g => g[0] !== '_').map(([g, items]) => `<div class="grp">${g}</div>` + items.map(([id, ic, l]) => `<a data-act="nav" data-v="${id}" data-tip="${esc(l)}" class="${navAn(id) ? 'on' : ''}"><span>${ico(id, ic)}</span>${l}</a>`).join('')).join('') +
    (navLinks().length ? '<div class="grp">Links</div>' + navLinks().map(l => navLinkHTML(l) + '<i class="navext" aria-hidden="true">↗</i></a>').join('') : '') +
    `<div class="save">${saveBox()}${versionZeile()}</div>`;
  const na = $('#nav a[data-v=anmeldungen]'); if (na && src?.anmOffen) na.insertAdjacentHTML('beforeend', `<span class="navcnt">${src.anmOffen}</span>`);
  renderAppNav(nav);
}
function renderAppNav(nav = navListe()){
  const top = $('#apptop'); if (!top) return;
  const items = nav.flatMap(g => g[1]), it = id => items.find(x => x[0] === id);
  const set = !src ? [] : istGS() ? APP_TABS.gs : src.kind === 'sb' && rolle() === 'shop' ? APP_TABS.shop : src.kind === 'sb' && rolle() === 'medien' ? APP_TABS.medien : src.kind === 'sb' && istTrainer() ? APP_TABS.trainer : APP_TABS.leitung;
  const tabs = set.filter(([id]) => it(id)).map(([id, l]) => [id, it(id)[1], l || it(id)[2]]);
  const titel = (it(ui.view) || [])[2] || ({einstellungen: 'Einstellungen', hilfe: 'Hilfe'})[ui.view] || 'FCF Staff';
  const besetzt = dirty || saving || conflict, wahl = ansWahl(), pille = src && trAn() ? trTeam()?.name : ansJetzt()?.name;
  top.innerHTML = `<img src="logo.png" alt="">${pille ? `<div class="anstitel"><b>${esc(titel)}</b>${wahl ? `<button class="anspill" data-act="ansDialog" aria-label="${trAn() ? 'Team oder Ansicht wechseln' : 'Ansicht wechseln'}">${esc(pille)} ▾</button>` : `<span class="anspill" style="cursor:default">${esc(pille)}</span>`}</div>` : `<b>${esc(titel)}</b>`}${src && meldenDarf() ? '<button class="appmelden" data-act="meldenDialog">+ Melden</button>' : ''}${src && spLeitung() ? '<button class="appsuche" data-act="sucheDialog" aria-label="Suchen">🔍</button>' : ''}${src ? `<span class="dot ${besetzt ? 'dirty' : ''}" title="${besetzt ? 'Speichere …' : 'Gespeichert'}"></span>` : ''}`;
  const tabIds = tabs.map(t => t[0]), tabAn = id => navAn(id) || (id === 'spesen' && trAn() && navAn('erfassung')) || (id === 'mein' && ui.view === 'training');
  $('#apptabs').innerHTML = !src ? '' : tabs.map(([id, ic, l]) => `<a data-act="nav" data-v="${id}" class="${tabAn(id) && !ui.sheet ? 'on' : ''}"><span>${ico(id, ic)}</span>${esc(l)}</a>`).join('') +
    `<a data-act="appMehr" class="${ui.sheet || !tabIds.some(tabAn) ? 'on' : ''}"><span>${ico('mehr', '☰')}</span>Mehr</a>`;
  const sh = $('#appsheet'); sh.classList.toggle('on', !!ui.sheet && !!src);
  if (!ui.sheet || !src) { sh.innerHTML = ''; return; }
  const dunkel = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
  const konto = [src.vorschau ? ['ansichtEnde', ico('vorschau', '👁'), 'Vorschau beenden'] : null, feedbackMoeglich() ? ['feedback', ico('rueckmeldung', '💬'), 'Rückmeldung'] : null, ['reloadData', ico('reload', '↻'), 'Neu laden'], ['theme', dunkel ? ico('hell', '☀') : ico('dunkel', '🌙'), dunkel ? 'Hell' : 'Dunkel'], src.kind === 'sb' ? ['sbLogout', ico('logout', '⎋'), 'Abmelden'] : src.kind === 'gh' ? ['ghLogout', ico('logout', '⎋'), 'Abmelden'] : null].filter(Boolean);
  sh.innerHTML = `<div><div class="h"></div>${nav.filter(g => g[0] !== '_').map(([g, its]) => `<div class="g">${esc(g)}</div><div class="gr">${its.map(([id, ic, l]) => `<a data-act="nav" data-v="${id}" class="${ui.view === id ? 'on' : ''}"><span>${ico(id, ic)}</span>${esc(l)}</a>`).join('')}</div>`).join('')}
    ${navLinks().length ? `<div class="g">Links</div><div class="gr">${navLinks().map(l => navLinkHTML(l) + '</a>').join('')}</div>` : ''}<div class="g">Konto</div><div class="gr">${konto.map(([a, ic, l]) => `<a data-act="${a}"><span>${ic}</span>${l}</a>`).join('')}</div>
    <div class="st">${esc(src.user || '')}${src.rolle ? ' · ' + (ROLLEN[src.rolle] || '') : ''}${versionZeile()}</div></div>`;
}
function saveBox(){
  if (!src) return `<span class="dot dirty"></span>Nicht angemeldet`;
  if (src.kind === 'sb') return `<span class="dot ${dirty || saving ? 'dirty' : ''}"></span>${src.vorschau ? 'Vorschau (nur lesen)' : saving ? 'Speichere …' : dirty ? 'Ungespeicherte Änderung …' : 'Gespeichert'}<br><span class="muted">${esc(src.user || '')} · ${ROLLEN[src.rolle] || ''}${src.vorschau ? `<br>angemeldet: ${esc(src.echt)}` : ''}</span>
    <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">${src.vorschau ? '<button class="btn sm pri" data-act="ansichtEnde">Vorschau beenden</button>' : '<button class="btn sm" data-act="feedback" title="Fehler oder Vorschlag melden">💬 Rückmeldung</button>'}<button class="btn sm" data-act="reloadData">Neu laden</button><button class="btn sm" data-act="sbLogout">Abmelden</button></div>`;
  if (src.kind === 'gh') return `<span class="dot ${dirty || conflict || saving ? 'dirty' : ''}"></span>${conflict ? 'Konflikt, nicht gespeichert' : saving ? 'Speichere auf GitHub …' : dirty ? 'Ungespeicherte Änderung …' : readOnly() ? 'Nur lesen' : 'Gespeichert auf GitHub'}<br><span class="muted">${esc(src.user || '')} · ${esc(src.repo.split('/')[1])}</span>
    <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="reloadData">Neu laden</button><button class="btn sm" data-act="ghLogout">Abmelden</button></div>`;
  if (readOnly()) return `<span class="dot dirty"></span>Nur lesen (${esc(src.name || 'Ordner')})<div style="margin-top:8px"><button class="btn sm" data-act="connect">Anderen Ordner</button></div>`;
  return `<span class="dot ${dirty || conflict ? 'dirty' : ''}"></span>${conflict ? 'Konflikt, nicht gespeichert' : dirty ? 'Speichere …' : 'Gespeichert in CSV'}<br><span class="muted">Ordner: ${esc(src.root.name)}</span>
    <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="reloadData" title="Nach git pull die Daten neu einlesen">Neu laden</button></div>
    <div class="hint" style="margin-top:6px">Commit &amp; Push mit GitHub Desktop</div>`;
}
/* Filter nach zuständigem Sportchef (Zuständigkeit pro Team in Einstellungen › Listen). Wirkt nur in den Ansichten mit Auswahl. */
const SC_VIEWS = ['vereinbarungen', 'teambudget', 'budgetmatrix', 'personenbudget', 'budgetlog', 'personen', 'erfassung', 'auszahlung', 'spesen', 'abschluss', 'zahlungslauf'];
try { ui.sc = localStorage.getItem('fcf_sc') || ''; } catch(e){}
const zustaendig = () => D.einstellungen.zustaendig || {};
/* Bereiche: jedes Team gehört einer verantwortlichen Person (Art «Sport» = Sportchef oder «Ressort» = Person aus dem Vorstand)
   oder dem Gesamtvorstand (Wert 'GV'). Die Art pro Person steht in einstellungen.bereichArt. */
const GV = 'GV';
const bereichOk = id => id === GV || !!idx.p[id];
const bereichArt = id => id === GV ? 'gv' : (D.einstellungen.bereichArt || {})[id] === 'ressort' ? 'ressort' : 'sport';
const BEREICH_ART = {sport: 'Sportchef', ressort: 'Ressort', gv: 'Gesamtvorstand'};
const bereichName = id => !id || !bereichOk(id) ? 'Ohne Verantwortung' : id === GV ? 'Gesamtvorstand' : pname(idx.p[id]);
const bereichTitel = id => !id || !bereichOk(id) ? 'Ohne Verantwortung' : id === GV ? 'Gesamtvorstand' : `${BEREICH_ART[bereichArt(id)]} ${pname(idx.p[id])}`;
const bereichSort = (a, b) => { const o = id => !id ? 9 : {sport: 0, ressort: 1, gv: 2}[bereichArt(id)]; return o(a) - o(b) || (a === GV || b === GV ? 0 : pnameRev(idx.p[a]).localeCompare(pnameRev(idx.p[b]), 'de')); };
const scListe = () => [...new Set(Object.values(zustaendig()).filter(bereichOk))].sort(bereichSort);
const scDarf = () => !!src && (src.kind !== 'sb' || spLeitung());
const scView = () => SC_VIEWS.includes(ui.view) || (ui.view === 'statistik' && ui.stat === 'budget');
const scAktiv = () => src?.modus === 'sportchef' && ui.view === 'dashboard' ? src.personId : scDarf() && scView() && ui.sc && (ui.sc === '-' || scListe().includes(ui.sc)) ? ui.sc : '';
const scOk = tid => { const sc = scAktiv(); return !sc || (sc === '-' ? !bereichOk(zustaendig()[tid]) : zustaendig()[tid] === sc); };
const scPersonOk = (s, pid) => !scAktiv() || s.zuordnungen.some(z => z.personId === pid && scOk(z.teamId));
function scSel(){
  const l = scListe(); if (!l.length || !scDarf() || !scView()) return '';
  const sc = scAktiv();
  return `<select data-act="sc" title="Nur Teams eines Bereichs zeigen" class="${sc ? 'scon' : ''}"><option value="">Alle Bereiche</option>${l.map(id => `<option value="${id}" ${sc === id ? 'selected' : ''}>${esc(bereichTitel(id))}</option>`).join('')}<option value="-" ${sc === '-' ? 'selected' : ''}>Ohne Verantwortung</option></select>`;
}
function zustCard(){
  const z = zustaendig(), teams = D.teams.filter(t => t.aktiv !== false), kats = [...new Set(liste('kategorien').concat(teams.map(t => t.kategorie || 'Ohne Kategorie')))].filter(k => teams.some(t => (t.kategorie || 'Ohne Kategorie') === k));
  const gewaehlt = scListe().filter(id => id !== GV), rest = D.personen.filter(p => p.aktiv !== false && !gewaehlt.includes(p.id)).sort((a, b) => pnameRev(a).localeCompare(pnameRev(b), 'de'));
  const opts = sel => `<option value="">– niemand –</option><option value="${GV}" ${sel === GV ? 'selected' : ''}>Gesamtvorstand</option>${gewaehlt.length ? `<optgroup label="Bereits verantwortlich">${gewaehlt.map(id => `<option value="${id}" ${sel === id ? 'selected' : ''}>${esc(bereichTitel(id))}</option>`).join('')}</optgroup>` : ''}<optgroup label="Alle Personen">${rest.map(p => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(pnameRev(p))}</option>`).join('')}</optgroup>`;
  const ba = D.einstellungen.bereichArt || {}, nT = id => teams.filter(t => z[t.id] === id).length;
  const artTab = gewaehlt.length ? `<div class="tw" style="max-height:none;margin-bottom:12px"><table class="nort"><thead><tr><th>Verantwortlich</th><th>Art</th><th class="n">Teams</th></tr></thead><tbody>${gewaehlt.map(id => `<tr><td><b>${esc(pname(idx.p[id]))}</b></td><td><select data-bart="${id}"><option value="sport" ${bereichArt(id) === 'sport' ? 'selected' : ''}>Sport (Sportchef)</option><option value="ressort" ${bereichArt(id) === 'ressort' ? 'selected' : ''}>Ressort (Vorstand)</option></select></td><td class="n">${nT(id)}</td></tr>`).join('')}
    <tr><td><b>Gesamtvorstand</b></td><td class="muted">bestätigt: Geschäftsstelle oder Vorstand</td><td class="n">${nT(GV)}</td></tr></tbody></table></div>` : '';
  return `<h2>Bereiche und Verantwortung <small>pro Team: eine verantwortliche Person (Sport oder Ressort) oder der Gesamtvorstand. Wirkt auf den Filter «Bereich», das Vorstands-PDF und die Beleg-Mail.</small></h2>${artTab}
    <div class="tw" style="max-height:none"><table class="nort"><tbody>${kats.map(k => { const ts = teams.filter(t => (t.kategorie || 'Ohne Kategorie') === k), ids = [...new Set(ts.map(t => z[t.id] || ''))];
      return `<tr><th style="position:static">${esc(k)}</th><th style="position:static"><select data-zustkat="${esc(k)}">${ids.length === 1 ? opts(ids[0]) : `<option value="">(gemischt, für alle setzen …)</option>` + opts('').replace('<option value="">– niemand –</option>', '<option value="__leer">– niemand –</option>')}</select></th></tr>` +
        ts.map(t => `<tr><td style="padding-left:18px">${esc(t.name)}</td><td><select data-zust="${t.id}">${opts(z[t.id] || '')}</select></td></tr>`).join(''); }).join('')}</tbody></table></div>
    <p class="hint">Die Auswahl bei der Kategorie setzt alle Teams darin. Ein Team kann danach einzeln abweichen.</p>`;
}
function saisonSel(withHj){
  return `<div class="sel">${scSel()}<select data-act="saison">${D.saisons.map(s => `<option value="${s.id}" ${s.id === S().id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` +
    (withHj ? `<select data-act="hj">${Object.entries(HJ).map(([k, v]) => `<option value="${k}" ${ui.hj === k ? 'selected' : ''}>${v}</option>`).join('')}</select>` : '') + `</div>`;
}
const pageTop = (title, withSaison = true, withHj = false, extra = '') => `<div class="top"><h1>${title}</h1><div class="sel">${extra}${withSaison ? saisonSel(withHj) : ''}</div></div>` + subnavHTML();

document.addEventListener('mouseover', e => {
  const tip = $('#navtip'); if (!tip) return; const a = e.target.closest?.('#nav a[data-tip]');
  if (!a || !document.documentElement.classList.contains('rail')) { tip.style.display = 'none'; return; }
  const r = a.getBoundingClientRect(); tip.textContent = a.dataset.tip; tip.style.top = (r.top + r.height / 2 - 14) + 'px'; tip.style.display = 'block';
});
document.addEventListener('click', e => { if (e.target.id === 'appsheet') { ui.sheet = false; renderAppNav(); } });

/* Tabellen fürs Handy beschriften: jede Zelle bekommt den Spaltennamen (wird auf dem Handy zur Karte) */
function tabellenBeschriften(root = document.getElementById('main')){
  if (!root) return;
  root.querySelectorAll('table:not(.rt):not(.bm):not(.nort)').forEach(t => {
    if (t.closest('.beleg,.gsprev,.bars')) return;
    const kopf = [...(t.tHead?.rows[0]?.cells || [])].map(th => th.textContent.replace(/[▲▼]/g, '').trim());
    if (!kopf.length && !t.closest('.card')) return;
    t.classList.add('rt');
    [...t.tBodies, t.tFoot].filter(Boolean).forEach(b => [...b.rows].forEach(r => { let i = 0;
      [...r.cells].forEach(c => { if (!c.hasAttribute('data-l')) c.setAttribute('data-l', kopf[i] || ''); if (!c.textContent.trim() && !c.querySelector('input,select,button,a,img,svg,.rnd')) c.classList.add('leer'); i += c.colSpan || 1; }); }));
  });
}
new MutationObserver(() => { clearTimeout(tabellenBeschriften._t); tabellenBeschriften._t = setTimeout(() => tabellenBeschriften(), 30); }).observe(document.getElementById('main'), {childList: true, subtree: true});
document.addEventListener('change', e => { if (e.target.id === 'sucheNav' && sucheListe().some(x => x[0] === e.target.value)) { if (sucheGo(e.target.value)) e.target.value = ''; } });
document.addEventListener('keydown', e => { if (e.target.id === 'sucheNav' && e.key === 'Enter') { if (sucheGo(e.target.value)) e.target.value = ''; } });
let GS_URL = new URLSearchParams(location.search).get('gs') || '';
