/* News und Matchberichte in FCF Staff (Ansicht «berichte»), geladen von index.html beim ersten Öffnen. Nutzt deren Helfer (sbRpc, sbStorage, dialog, frage, toast, esc …).
   Datenbank: supabase/matchberichte.sql. Darstellung des Berichts: bericht/ansicht.js, gleich wie auf der Webseite.
   Matchbericht: teamId gesetzt. Normale News: news = true, teamId leer, erscheint auf der Startseite und/oder bei den Teams in teams. bis = letzter Tag auf der Webseite.
   Anpinnen auf der Startseite (B.d.pin) nur Admin und Geschäftsstelle, höchstens drei: f.pin, f.pinBis und f.statt gehen beim Veröffentlichen mit mb_pin raus.
   Entwürfe speichern sich beim Tippen. Ist der Bericht schon öffentlich, gehen Änderungen erst mit «Änderungen veröffentlichen» raus.
   Bilder: {n: Name, q: 'handy' oder 'foto' (Fotograf), h: Hauptbild, p: Presse, x und y: Bildfokus in Prozent, fehlt er, gilt 50/30}. Bilder vom Fotografen ersetzen auf der Webseite jene vom Handy (mb_bilder). */
(function(){
const B = {art: '', team: '', sicht: 'liste', d: null, zeit: 0, f: null, stand: '', timer: 0, laeuft: null, nochmals: false, laden: false, ja: false};
const teams = () => B.d?.teams || [], spielTeams = () => teams().filter(t => t.spiel), tname = id => teams().find(t => t.id === id)?.name || id, ordner = f => f.teamId || 'verein';
const verein = () => B.d.verein ?? B.d.leitung;   // schreibt für den ganzen Verein
const nurLesen = () => !!src?.vorschau, zufall = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => (x % 36).toString(36)).join('');
const heute = () => ppIso(new Date()), tagKurz = iso => { const d = ppDat(iso); return `${PP_TAGE[ppWt(iso)]} ${d.getDate()}.${d.getMonth() + 1}.`; };
const plus = (iso, n) => { const d = ppDat(iso); d.setDate(d.getDate() + n); return ppIso(d); }, tagLang = iso => { const d = ppDat(iso); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; }, tagJahr = iso => tagLang(iso).replace(/\.20(\d\d)$/, '.$1');
const teamText = f => !f.news ? tname(f.teamId) : f.teams.length > 2 || !f.teams.length ? 'Verein' : teams().filter(t => f.teams.includes(t.id)).map(t => t.name).join(' und ');
const woText = f => !f.news ? tname(f.teamId) : [f.startseite && 'Startseite', f.teams.length > 2 ? `${f.teams.length} Teams` : f.teams.map(tname).join(', ')].filter(Boolean).join(', ');
const PIN = '<svg class="mbpin" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3l6 6-2 1-4 4 0 4-2 2-4-4-5 5-1-1 5-5-4-4 2-2h4l4-4z"/></svg>';
const ort = x => x.art === 'test' ? `Testspiel, ${x.heim ? 'daheim' : 'auswärts'}` : x.art === 'cup' ? `Cup, ${x.heim ? 'daheim' : 'auswärts'}` : x.heim ? 'Heimspiel' : 'auswärts';
const FELDER = ['id', 'teamId', 'datum', 'zeit', 'gegner', 'heim', 'art', 'torWir', 'torGegner', 'titel', 'kurz', 'text', 'bilder', 'fotograf', 'video', 'news', 'teams', 'startseite', 'bis'];
const ytId = v => String(v || '').match(/(?:youtu\.be\/|[?&]v=|youtube(?:-nocookie)?\.com\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/)?.[1] || '';
const kopie = r => ({...Object.fromEntries(FELDER.map(k => [k, r[k]])), bilder: r.bilder.map(b => ({...b})), teams: [...r.teams], pin: !!r.gepinnt, pinBis: r.gepinnt ? r.pinBis : '', pinAlt: r.gepinnt ? r.pinBis : '', torWir: r.torWir ?? '', torGegner: r.torGegner ?? '', video: r.video ? 'https://youtu.be/' + r.video : '', status: r.status, geaendert: r.geaendert, sponsoren: r.sponsoren || [], alt: r.bilder.map(b => b.n), geladen: []});
const oeffentlich = () => B.f?.status === 'oeffentlich';
const pfade = (f, n) => [`${ordner(f)}/${f.id}/${n}.jpg`, `${ordner(f)}/${f.id}/${n}-k.jpg`];
const bildUrl = (f, n) => FCFB.bild({team: ordner(f), id: f.id}, n, true);
const dateienWeg = (f, namen) => namen.length ? sbStorage('DELETE', 'object/matchberichte', JSON.stringify({prefixes: namen.flatMap(n => pfade(f, n))}), {'Content-Type': 'application/json'}).catch(() => {}) : null;
const zeige = sicht => { B.sicht = sicht; if (ui.view === 'berichte') { render(); window.scrollTo(0, 0); } };

const holen = async () => { B.d = await sbRpc('mb_alles'); B.zeit = Date.now(); };
async function laden(){
  if (B.laden) return; B.laden = true;
  try {
    if (!nurLesen()) await Promise.all((src.mb?.teams || []).map(t => planMerken(t.id)));
    await holen(); B.fehler = '';
  } catch(e){ B.fehler = e.message; B.d ||= {teams: [], berichte: [], spiele: [], pins: [], saisonBis: heute(), leer: true}; }
  B.laden = false; B.zeit = Date.now(); if (ui.mbZiel && !B.fehler) return zielOeffnen(); if (ui.view === 'berichte' && B.sicht === 'liste') render();
}
/* Stift auf der Webseite (bericht/ansicht.js): die News direkt im Formular öffnen. Wer sie nicht bearbeiten darf, sieht die Liste. */
function zielOeffnen(){
  const r = B.d.berichte.find(x => x.id === ui.mbZiel); ui.mbZiel = null;
  if (!r) { toast('Diese News kannst du nicht bearbeiten'); return render(); }
  B.f = kopie(r); merkeRoh(); B.ja = false; stand('Gespeichert'); zeige(nurLesen() ? 'fertig' : 'form');
}
/* football.ch liefert nur kommende Spiele. Einmal pro Tag und Gerät merken, damit das Spiel nach dem Schlusspfiff noch in der Liste steht. */
async function planMerken(tid){
  const k = 'fcf_mb_plan_' + tid; try { if (localStorage.getItem(k) === heute()) return; } catch(e){}
  const l = (await fcfAuf.spielplan(tid)).map(x => ({datum: x.d, zeit: x.z, gegner: x.g, heim: x.heim, art: x.art})); if (!l.length) return;
  try { await sbRpc('mb_plan', {tid, l}); localStorage.setItem(k, heute()); } catch(e){}
}

/* ---------- Liste ---------- */
const bildKlein = (bild, stil = '') => `<span class="mbth">${bild ? `<img src="${esc(bild)}" alt="" style="${stil}" loading="lazy">` : '<img class="ohne" src="logo.png" alt="">'}</span>`;
function hauptbild(r){ const p = r.bilder.some(b => b.q === 'foto'), l = r.bilder.filter(b => !p || b.q === 'foto'), b = l.find(x => x.h) || l[0]; return b ? bildKlein(bildUrl(r, b.n), `object-position:${b.x ?? 50}% ${b.y ?? 30}%`) : bildKlein(); }
const pinBild = x => bildKlein(x.bild && FCFB.bild(x, x.bild, true), x.fokus?.[x.bild] ? `object-position:${x.fokus[x.bild][0]}% ${x.fokus[x.bild][1]}%` : 'object-position:50% 30%');
function liste(){
  if (!B.laden && (!B.d || Date.now() - B.zeit > 60e3)) setTimeout(laden, 0);
  const top = neu => pageTop(src.mb.nur ? `Hallo ${esc(src.mb.name || '')}` : 'News', false, false, neu);
  if (!B.d) return top('') + '<div class="card"><p class="muted">Lade …</p></div>';
  if (!teams().length && !B.fehler) return top('') + '<div class="card empty">Für dich ist noch kein Team freigeschaltet. Bitte melde dich beim Admin.</div>';
  const mehr = spielTeams().length > 1, l = B.d.berichte, h = heute(), offen = B.d.spiele.filter(x => x.datum <= h), bald = B.d.spiele.filter(x => x.datum > h).reverse(), rw = !nurLesen();
  const info = x => [mehr && tname(x.teamId), x.zeit, ort(x)].filter(Boolean).join(', '), schreiben = (x, k) => `<button class="${k}" data-act="mbSpiel" data-id="${B.d.spiele.indexOf(x)}">`;
  const spiel = (x, knopf) => `<div class="trz">${mhTag(x.datum)}<span><b>${esc(x.gegner)}</b><small>${esc(info(x))}</small></span>${knopf ? schreiben(x, 'btn sm') + 'Schreiben</button>' : ''}</div>`;
  const stand = r => !r.news && r.torWir != null && r.torGegner != null ? `<span class="trr ${r.torWir > r.torGegner ? 'ja' : r.torWir < r.torGegner ? 'nein' : ''}">${r.torWir}:${r.torGegner}</span>` : '<span class="muted">›</span>';
  const zeile = (r, text) => `<button type="button" class="trz mbz4" data-act="mbOeffnen" data-id="${esc(r.id)}">${hauptbild(r)}<span><b>${esc(r.titel || r.gegner || 'Ohne Titel')}</b><small>${esc(text(r))}</small></span>${stand(r)}</button>`;
  const e = offen[0], entwurf = l.filter(r => r.status !== 'oeffentlich'), raus = l.filter(r => r.status === 'oeffentlich' && r.bis >= h), alt = l.filter(r => r.status === 'oeffentlich' && r.bis < h);
  /* Filter nach Team: nur Teams, zu denen etwas veröffentlicht ist. Eine News ohne Team gehört zum Verein. */
  const inTeam = (r, t) => !t || (r.news ? t === 'verein' ? !r.teams.length : r.teams.includes(t) : r.teamId === t), wahl = teams().filter(t => raus.some(r => inTeam(r, t.id))).map(t => [t.id, t.name]);
  if (raus.some(r => inTeam(r, 'verein'))) wahl.push(['verein', 'Verein']);
  if (!wahl.some(([k]) => k === B.team)) B.team = '';
  const zeigt = raus.filter(r => (!B.art || r.news === (B.art === 'news')) && inTeam(r, B.team)), pins = B.d.pins, platz = 3 - pins.length;
  const pinKarte = !pins.length && !B.d.pin ? '' : `<div class="card mhk"><h2>Angepinnt auf der Startseite <small style="float:right">${pins.length} von 3</small></h2>
    ${pins.map((x, i) => `<div class="trz mbz4"><button type="button" class="mbpz" data-act="mbOeffnen" data-id="${esc(x.id)}" ${l.some(r => r.id === x.id) ? '' : 'disabled'}>${pinBild(x)}<span><b>${esc(x.titel)}</b><small>${esc(x.teamName)}<br><em>${PIN} bis ${tagLang(x.pinBis)}</em></small></span></button>${B.d.pin && rw && pins.length > 1 ? `<span class="mbauf"><button class="btn sm" data-act="mbHoch" data-id="${esc(x.id)}" aria-label="${esc(x.titel)} nach vorne" ${i ? '' : 'disabled'}>↑</button><button class="btn sm" data-act="mbRunter" data-id="${esc(x.id)}" aria-label="${esc(x.titel)} nach hinten" ${i < pins.length - 1 ? '' : 'disabled'}>↓</button></span>` : ''}</div>`).join('')}
    ${platz ? `<div class="mbfrei">${platz === 3 ? 'Nichts angepinnt. Die Startseite zeigt die drei neusten News.' : platz === 2 ? 'Zwei Plätze sind frei, dort erscheinen die neusten News.' : 'Platz 3 ist frei, dort erscheint die neuste News.'}</div>` : ''}</div>`;
  const fehltKarte = e ? `<div class="card" style="border:2px solid var(--accent)"><span class="tag eins">Bericht fehlt</span><div class="trs" style="margin-top:8px">${esc(e.gegner)}</div><div class="muted">${esc([mehr && tname(e.teamId), tagKurz(e.datum), ort(e)].filter(Boolean).join(', '))}</div>${rw ? schreiben(e, 'btn pri" style="margin-top:12px;padding:10px 16px') + 'Bericht schreiben</button>' : ''}</div>` : '';
  return top(rw ? '<button class="btn pri" data-act="mbNeu">+ News</button>' : '') + `${B.fehler ? `<div class="notice warn">Die News konnten nicht geladen werden: ${esc(B.fehler)}</div>` : ''}<div class="mbg">
    ${B.d.pin ? pinKarte + fehltKarte : fehltKarte}
    ${offen.length > 1 ? `<div class="card mhk"><h2>Ohne Bericht</h2>${offen.slice(1, 5).map(x => spiel(x, rw)).join('')}</div>` : ''}
    ${entwurf.length ? `<div class="card mhk"><h2>Entwürfe</h2>${entwurf.map(r => zeile(r, r => `${r.status === 'zurueck' ? 'Zurückgezogen. ' : ''}${woText(r)}, zuletzt ${r.geaendertVon || '–'}`)).join('')}</div>` : ''}
    <div class="card mhk"><h2>Veröffentlicht</h2><div class="mbch" style="margin-bottom:8px">${[['', 'Alle'], ['spiel', 'Matchberichte'], ['news', 'News']].map(([k, t]) => `<button class="${B.art === k ? 'on' : ''}" data-act="mbArt" data-id="${k}">${t}</button>`).join('')}${wahl.length > 1 ? `<select data-mbfilter aria-label="Nach Team filtern"><option value="">Alle Teams</option>${wahl.map(([k, t]) => `<option value="${esc(k)}"${B.team === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}</div>${zeigt.slice(0, B.alle ? 300 : 15).map(r => zeile(r, r => `${woText(r)} · bis ${tagJahr(r.bis)}`)).join('') || `<p class="muted" style="margin:0">${raus.length ? 'Hier ist noch nichts.' : 'Noch nichts veröffentlicht.'}</p>`}${zeigt.length > 15 && !B.alle ? `<button class="btn" style="margin-top:10px" data-act="mbAlle">Alle ${zeigt.length} zeigen</button>` : ''}</div>
    ${B.d.pin ? '' : pinKarte}
    ${bald.length ? `<div class="card mhk"><h2>Nächste Spiele</h2>${bald.slice(0, 3).map(x => spiel(x)).join('')}</div>` : ''}
    ${alt.length ? `<details class="card mhk mbalt"><summary><b>Abgelaufen</b><small>${alt.length} News, nicht mehr auf der Webseite</small></summary>${alt.map(r => zeile(r, r => `${woText(r)} · bis ${tagJahr(r.bis)}`)).join('')}</details>` : ''}
    ${rw && ytAdmin() ? `<div class="card mhk"><h2>YouTube</h2><p class="muted" style="margin:0 0 12px">${Y.stand.verbunden ? `Verbunden mit dem Kanal «${esc(Y.stand.kanal)}». Wer Berichte schreibt, lädt Videos direkt hoch, ohne eigenes Login bei YouTube.` : 'Einmal verbinden, danach laden alle, die Berichte schreiben, Videos direkt auf den Kanal des FCF.'}</p>${Y.stand.verbunden ? '<button class="btn" data-act="mbYtWeg">Trennen</button>' : '<button class="btn pri" data-act="mbYtAn">YouTube-Kanal verbinden</button>'}</div>` : ''}
    ${rw ? `<div class="card mhk"><h2>Stift auf der Webseite</h2><p class="muted" style="margin:0 0 12px">Auf diesem Gerät zeigt die Webseite bei jeder News einen Stift. Er öffnet sie direkt hier zum Bearbeiten. Besucher sehen ihn nicht.</p><div class="trb"><a class="btn" style="text-decoration:none" href="${esc(FCFB.liste())}?redaktion=1" target="_blank" rel="noopener">Stift einschalten</a><button class="btn" data-act="mbStift">Link kopieren</button></div></div>` : ''}</div>`;
}

/* ---------- Schreiben ---------- */
const videoText = f => !f.video.trim() ? Y.stand?.verbunden ? 'Ist das Video schon auf YouTube, füge hier den Link ein.' : `${f.news ? 'Freiwillig. ' : ''}Lade das ${f.news ? 'Video' : 'Highlight-Video'} auf den YouTube-Kanal des FCF, tippe dort auf «Teilen» und füge den Link hier ein. «Nicht gelistet» geht auch, «Privat» nicht.` : ytId(f.video) ? '✓ Video erkannt. In der Vorschau kannst du sehen, wo es steht.' : 'Das ist kein Link zu einem Video auf YouTube.';
/* Wo die News erscheint. Wer nicht für den ganzen Verein schreibt, wählt nur eigene Teams, mindestens eines bleibt gewählt */
function woKarte(f){
  const ro = nurLesen() ? 'disabled' : '', frei = teams().filter(t => !f.teams.includes(t.id));
  return `<div class="card"><h2>Wo soll sie erscheinen?</h2><label class="mbsw"><span><b>Startseite</b><small>Für den ganzen Verein</small></span><input type="checkbox" role="switch" data-mb="startseite" ${f.startseite ? 'checked' : ''} ${ro}></label>
    <p class="hint" style="margin:14px 0 6px">Teamseiten, mehrere möglich</p><div class="mbch">${f.teams.map(id => `<button type="button" class="on" data-act="mbTeamWeg" data-id="${esc(id)}" aria-label="${esc(tname(id))} entfernen" ${ro || !verein() && f.teams.length < 2 ? 'disabled' : ''}>${esc(tname(id))} ✕</button>`).join('')}${frei.length && !ro ? `<select data-mbteam aria-label="Team hinzufügen"><option value="">+ Team</option>${frei.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select>` : ''}</div></div>`;
}
function formular(){
  const f = B.f, pub = oeffentlich(), ro = nurLesen() ? 'disabled' : '', N = f.news;
  const feld = (k, l, typ = 'text', extra = '') => `<label>${l}<input data-mb="${k}" type="${typ}" value="${esc(f[k] ?? '')}" ${extra} ${ro}></label>`;
  const profi = f.bilder.some(b => b.q === 'foto');
  const bilder = q => { const l = f.bilder.filter(b => b.q === q); return `${N ? '' : `<div class="mbq"><b>${q === 'foto' ? 'Vom Fotografen' : 'Vom Handy'}</b><small>${q === 'foto' ? 'Ersetzen die Handyfotos auf der Webseite, sobald welche da sind.' : profi ? 'Nur hier gespeichert, auf der Webseite stehen die Bilder vom Fotografen.' : 'Vorläufig, bis Bilder vom Fotografen kommen.'}</small></div>`}
    <div class="mbb${q === 'handy' && profi ? ' blass' : ''}">${l.map(b => `<button type="button" data-act="mbBild" data-id="${esc(b.n)}" class="${b.h ? 'haupt' : ''}" aria-label="Bild bearbeiten"><img src="${esc(bildUrl(f, b.n))}" alt="" style="object-position:${b.x ?? 50}% ${b.y ?? 30}%">${b.h || b.p && !N ? `<span>${[b.h && 'Hauptbild', b.p && !N && 'Presse'].filter(Boolean).join(', ')}</span>` : ''}</button>`).join('')}${ro || f.bilder.length >= 30 ? '' : `<label class="plus" aria-label="${N ? 'Bilder' : q === 'foto' ? 'Bilder vom Fotografen' : 'Bilder vom Handy'} hinzufügen">+<input type="file" accept="image/*" multiple data-mbfoto="${q}"></label>`}</div>`; };
  return `<div class="top"><h1><button class="btn" data-act="mbZurueck" aria-label="Zurück">‹</button> ${esc(N ? f.titel || 'Neue News' : f.gegner || 'Neuer Bericht')}</h1><div class="sel"><span class="tag" id="mbStand">${esc(B.stand)}</span></div></div>
    <div class="mbg mbf">${pub ? `<div class="notice">${N ? 'Diese News' : 'Dieser Bericht'} ist öffentlich. Deine Änderungen erscheinen erst mit «Änderungen veröffentlichen».</div>` : ''}
    <div class="card">${N ? '' : `${spielTeams().length > 1 ? `<p class="hint" style="margin-top:0">${esc(tname(f.teamId))}</p>` : ''}<div class="mbt"><b>Frauenfeld</b><input data-mb="torWir" inputmode="numeric" maxlength="2" value="${esc(f.torWir)}" aria-label="Tore Frauenfeld" ${ro}><span>:</span><input data-mb="torGegner" inputmode="numeric" maxlength="2" value="${esc(f.torGegner)}" aria-label="Tore Gegner" ${ro}><b>${esc(f.gegner || 'Gegner')}</b></div>
      <details ${f.gegner ? '' : 'open'}><summary>Gegner, Datum und Ort${f.gegner ? `: ${esc(tagKurz(f.datum))}, ${esc(ort(f))}` : ''}</summary><div class="form" style="margin-top:10px">${feld('gegner', 'Gegner', 'text', 'maxlength="60"')}${feld('datum', 'Datum', 'date', `max="${heute()}"`)}
        <label>Ort<select data-mb="heim" ${ro}><option value="1" ${f.heim ? 'selected' : ''}>daheim</option><option value="" ${f.heim ? '' : 'selected'}>auswärts</option></select></label><label>Art<select data-mb="art" ${ro}>${[['', 'Meisterschaft'], ['cup', 'Cup'], ['test', 'Testspiel']].map(([k, l]) => `<option value="${k}" ${f.art === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></details>`}
      ${feld('titel', 'Titel', 'text', `maxlength="100" placeholder="${N ? 'C-Junioren sind Meister' : 'Sieg im ersten Heimspiel'}"`)}
      <label><span class="mbl">Kurztext für News und WhatsApp <i id="mbZahl">${(f.kurz || '').length} von 300</i></span><textarea data-mb="kurz" rows="3" maxlength="300" ${ro}>${esc(f.kurz)}</textarea></label>
      <label>${N ? 'Text, freiwillig' : 'Bericht'}<textarea data-mb="text" rows="8" maxlength="12000" placeholder="Schreiben oder ins Mikrofon der Tastatur sprechen. Eine leere Zeile macht einen neuen Absatz." ${ro}>${esc(f.text)}</textarea></label></div>
    <div class="card"><h2>Bilder <small>${f.bilder.length} von 30</small></h2>${N ? '' : bilder('handy')}${bilder('foto')}${feld('fotograf', 'Name des Fotografen (erscheint unter den Bildern)', 'text', 'maxlength="80"')}<p class="hint" style="margin-bottom:0">Tippe auf ein Bild, um den Ausschnitt anzupassen, es als Hauptbild ${N ? '' : 'oder für die Presse '}zu wählen oder zu löschen.</p></div>
    <div class="card"><h2>Video</h2>${videoKarte(f)}${feld('video', 'Link zum Video auf YouTube', 'url', 'maxlength="200" placeholder="https://youtu.be/…"')}<p class="hint" id="mbVideo" style="margin-bottom:0">${videoText(f)}</p></div>
    ${N ? woKarte(f) : `<div class="card mbsp"><b>Sponsor</b><span class="muted">${f.sponsoren.length ? esc(f.sponsoren.map(s => s.firma).join(', ')) + ', kommt automatisch aus dem Vertrag' : 'Kein Vertrag für den Matchbericht, die Sponsorleiste fehlt.'}</span></div>`}
    ${pub || !f.geaendert || nurLesen() ? '' : `<button class="btn" data-act="mbLoeschen">Entwurf löschen</button>`}
    <div class="mbfuss">${pub ? '<button class="btn" data-act="mbVerwerfen">Verwerfen</button>' : '<button class="btn" data-act="mbZurueck">Später weiter</button>'}<button class="btn pri" data-act="mbVorschau">Vorschau</button></div></div>`;
}
const web = f => { const p = f.bilder.some(b => b.q === 'foto'), l = f.bilder.filter(b => !p || b.q === 'foto'), alle = [...l.filter(b => b.h), ...l.filter(b => !b.h)].map(b => b.n);
  return {id: f.id, news: f.news, team: ordner(f), teams: f.news ? f.teams : [f.teamId], teamName: teamText(f), datum: f.datum, gegner: f.gegner, heim: f.heim, art: f.art, wir: f.torWir === '' ? null : f.torWir, sie: f.torGegner === '' ? null : f.torGegner, titel: f.titel, kurz: f.kurz, text: f.text, bild: alle[0], alle, fotograf: f.fotograf, fokus: Object.fromEntries(l.filter(b => b.x != null).map(b => [b.n, [b.x, b.y]])), video: ytId(f.video), sponsoren: f.sponsoren, matchball: B.matchball}; };
const fehlt = f => !f.news && !f.gegner ? 'Der Gegner fehlt' : !f.news && (f.torWir === '' || f.torGegner === '') ? 'Das Resultat fehlt' : !f.titel.trim() ? 'Der Titel fehlt' : !f.kurz.trim() ? 'Der Kurztext fehlt' : f.video.trim() && !ytId(f.video) ? 'Der Link zum Video ist kein Link von YouTube' : f.news && !f.startseite && !f.teams.length ? 'Wähle, wo die News erscheinen soll' : '';
const fragtBild = f => f.bilder.length > 0 && (!oeffentlich() || f.bilder.some(b => !f.alt.includes(b.n)));
function vorschau(){
  const f = B.f, m = fehlt(f); FCFB.css();
  return `<div class="top"><h1><button class="btn" data-act="mbForm" aria-label="Zurück">‹</button> Vorschau</h1><div class="sel"><span class="tag eins">${oeffentlich() ? 'Änderungen noch nicht öffentlich' : 'Noch nicht öffentlich'}</span></div></div>
    <div class="mbg"><div class="mbvor">${FCFB.seite(web(f))}</div>
    ${m ? `<div class="notice warn"><b>${esc(m)}.</b> Danach kannst du veröffentlichen.</div>` : ''}
    <div class="mbfuss"><button class="btn" data-act="mbForm">Ändern</button><button class="btn pri" data-act="mbDauer" ${m || nurLesen() ? 'disabled' : ''}>Weiter</button></div></div>`;
}
/* Letzter Schritt: Datum, Enddatum, Pin und Einverständnis */
function dauer(){
  const f = B.f, pub = oeffentlich(), h = heute(), monat = (() => { const d = ppDat(h); d.setMonth(d.getMonth() + 1); return ppIso(d); })(), se = B.d.saisonBis;
  const wahl = (feld, l) => `<div class="mbch" style="margin-top:8px">${l.map(([v, t]) => `<button type="button" class="${f[feld] === v ? 'on' : ''}" data-act="mbTag" data-id="${feld}|${v}">${t}</button>`).join('')}<button type="button" class="${l.some(([v]) => v === f[feld]) ? '' : 'on'}" data-act="mbKal" data-id="${feld}">Datum wählen</button></div>`;
  const tag = (k, l, von, bis) => `<label>${l}<input type="date" data-mb="${k}" value="${esc(f[k])}" ${von ? `min="${von}"` : ''} ${bis ? `max="${bis}"` : ''}></label>`;
  return `<div class="top"><h1><button class="btn" data-act="mbDauerZu" aria-label="Zurück">‹</button> ${pub ? 'Dauer und Pin' : 'Veröffentlichen'}</h1></div>
    <div class="mbg mbf"><div class="card"><h2>Auf der Webseite</h2>${f.news ? tag('datum', 'Datum der News', '', h) + '<p class="hint" style="margin:4px 0 0">Kann in der Vergangenheit liegen, die News ordnet sich dort ein.</p>' : ''}
      ${tag('bis', 'Sichtbar bis', h, plus(h, 800))}${wahl('bis', [[se, 'Saisonende'], [monat, 'In 1 Monat']])}</div>
    ${B.d.pin && f.startseite ? `<div class="card${f.pin ? ' mbrot' : ''}"><label class="mbsw"><span><b>${PIN} Auf der Startseite anpinnen</b><small>Steht vorne, vor allen anderen</small></span><input type="checkbox" role="switch" data-mbpin ${f.pin ? 'checked' : ''}></label>
      ${f.pin ? tag('pinBis', 'Angepinnt bis', h, f.bis) + wahl('pinBis', [[plus(h, 7), '1 Woche'], [plus(h, 14), '2 Wochen']]) + `<p class="hint" style="margin:10px 0 0">Danach verliert ${f.news ? 'sie' : 'er'} den Pin von selbst und bleibt bis ${tagLang(f.bis)} sichtbar.</p>` : ''}</div>` : ''}
    ${fragtBild(f) ? `<div class="card"><label class="mbja"><input type="checkbox" id="mbJa" ${B.ja ? 'checked' : ''}> Alle auf den Bildern sind einverstanden, bei Minderjährigen die Eltern.</label></div>` : ''}
    <div class="mbfuss"><button class="btn" data-act="mbDauerZu">Zurück</button><button class="btn pri" data-act="mbRaus" ${nurLesen() ? 'disabled' : ''}>${pub ? 'Änderungen veröffentlichen' : 'Veröffentlichen'}</button></div></div>`;
}
/* Adressen der Teamseiten auf der Webseite, dieselben wie in kontakte-widget.js und trainings-widget.js */
const WEBSEITE = 'https://www.holdsport.net/klub/fc-frauenfeld--2', TEAMSEITEN = {DAMEN1: 'hold/gr-frauen-2-liga', FRAUEN4: 'hold/gr-frauen-4-liga', FF17: 'hold/fcf-ff17', FF14: 'hold/fcf-ff14', FF11: 'hold/fcf-ff11', H1: 'sider/herren-1-mannschaft', H2: 'sider/herren-4-liga-a2', H3: 'sider/herren-4-liga-b2', S30: 'sider/senioren-30', S40: 'sider/senioren-40', S50: 'sider/senioren-50', 'A-Prom': 'sider/youth-league-a', YLB: 'sider/youth-league-b', YLC: 'sider/youth-league-c', B1: 'sider/junioren-bb', C1: 'sider/junioren-cb', 'D-Prom': 'sider/junioren-da', D9b: 'sider/junioren-db', D7: 'sider/junioren-d-7er', E: 'sider/junioren-e', F: 'sider/junioren-f', G: 'sider/junioren-g'};
function fertig(){
  const f = B.f, alt = f.bis < heute(), url = FCFB.link(f), z = (a, b, k = 'pau', web = '') => `<div class="mbz">${web ? `<a class="mbweb" href="${web}" target="_blank" rel="noopener">${a} ›</a>` : `<span>${a}</span>`}<span class="tag ${k}">${b}</span></div>`;
  return `<div class="top"><h1><button class="btn" data-act="mbListe" aria-label="Zurück">‹</button> ${esc(f.news ? f.titel : `${f.torWir}:${f.torGegner} gegen ${f.gegner}`)}</h1><div class="sel"><span class="tag ${alt ? '' : 'pau'}">${alt ? 'Abgelaufen' : 'Öffentlich'}</span></div></div>
    <div class="mbg"><div class="card"><h2>Auf der Webseite</h2>${alt ? `<p style="margin:0">Seit ${tagLang(plus(f.bis, 1))} nicht mehr auf der Webseite. Mit «Dauer ändern» kommt ${f.news ? 'sie' : 'er'} zurück.</p>` : `${f.startseite ? z('Startseite', f.pin ? `angepinnt bis ${tagLang(f.pinAlt)}` : 'sichtbar', f.pin ? 'eins' : 'pau', WEBSEITE) : ''}${(f.news ? f.teams : [f.teamId]).map(t => z(`Teamseite ${esc(tname(t))}`, 'sichtbar', 'pau', TEAMSEITEN[t] && `${WEBSEITE}/${TEAMSEITEN[t]}`)).join('')}${z('Sichtbar bis', tagLang(f.bis), '')}
      <div class="trb"><a class="btn" style="text-decoration:none" href="${esc(url)}&redaktion=1" target="_blank" rel="noopener">Ansehen</a><button class="btn" data-act="mbLink">Link kopieren</button></div>`}</div>
    ${nurLesen() ? '' : `<div class="trb"><button class="btn" data-act="mbForm">Bearbeiten</button><button class="btn" data-act="mbDauer">${B.d.pin && f.startseite ? 'Dauer und Pin ändern' : 'Dauer ändern'}</button><button class="btn" style="color:var(--accent)" data-act="mbWeg">Zurückziehen</button><button class="btn" style="color:var(--accent)" data-act="mbLoeschen">Löschen</button></div>
    ${f.news ? '' : '<p class="hint">Neue Bilder, zum Beispiel vom Fotografen, fügst du mit «Bearbeiten» hinzu.</p>'}`}</div>`;
}

/* ---------- Speichern ---------- */
function stand(t){ B.stand = t; const e = $('#mbStand'); if (e) e.textContent = t; }
/* Immer nur ein Speichern aufs Mal. Kommt während dem Speichern eine Änderung dazu, folgt gleich das nächste. */
function sichern(einverstanden = false){
  clearTimeout(B.timer); B.timer = 0;
  if (B.laeuft) { B.nochmals = true; return B.laeuft; }
  return B.laeuft = (async () => { try { let ok; do { B.nochmals = false; ok = await einmal(einverstanden); } while (ok && B.nochmals); return ok; } finally { B.laeuft = null; } })();
}
async function einmal(einverstanden){
  const f = B.f; if (!f || nurLesen()) return false; if (!f.news && !f.gegner.trim() || !f.datum) { stand(f.datum ? 'Gegner fehlt' : 'Datum fehlt'); return false; } if (!f.bis) { stand('Datum fehlt'); return false; }
  const roh = JSON.stringify(Object.fromEntries(FELDER.map(k => [k, f[k]]))); if (roh === f.roh) return true;
  stand('Speichere …');
  try {
    const r = await sbRpc('mb_speichern', {d: {...JSON.parse(roh), video: ytId(f.video)}, basis: f.geaendert || null, einverstanden});
    if (r.konflikt) { konflikt(f, r.zeile); return false; }
    const weg = f.alt.filter(n => !r.zeile.bilder.some(b => b.n === n)); f.geaendert = r.zeile.geaendert; f.status = r.zeile.status; f.roh = roh; f.alt = r.zeile.bilder.map(b => b.n); dateienWeg(f, weg);
    B.zeit = 0; stand('Gespeichert'); return true;
  } catch(e){ stand('Nicht gespeichert'); toast('Nicht gespeichert: ' + e.message); return false; }
}
function konflikt(f, zeile){
  stand('Nicht gespeichert');
  dialog('Zwei Änderungen gleichzeitig', `<p>${esc(zeile.geaendertVon || 'Jemand anders')} hat das inzwischen auch bearbeitet. Welche Fassung soll gelten?</p>`, '<button class="btn" value="andere">Die andere Fassung</button><button class="btn pri" value="meine">Meine Fassung</button>', v => {
    if (v === 'andere') { B.f = {...kopie(zeile), sponsoren: f.sponsoren}; merkeRoh(); stand('Gespeichert'); render(); } else { f.geaendert = zeile.geaendert; f.status = zeile.status; f.alt = [...new Set([...f.alt, ...zeile.bilder.map(b => b.n)])]; f.status === 'oeffentlich' ? stand('Geändert') : sichern(); } });
}
const kleiner = (a, b) => b && b < a ? b : a;
const merkeRoh = () => { B.f.roh = JSON.stringify(Object.fromEntries(FELDER.map(k => [k, B.f[k]]))); };
const geaendert = () => B.f && B.f.roh !== JSON.stringify(Object.fromEntries(FELDER.map(k => [k, B.f[k]])));
function spaeter(){ if (oeffentlich()) return stand('Geändert'); stand('Speichere …'); clearTimeout(B.timer); B.timer = setTimeout(() => sichern(), 1200); }
document.addEventListener('input', e => {
  const k = e.target.dataset?.mb; if (!k || !B.f) return; let v = e.target.value;
  if (k === 'startseite') { B.f.startseite = e.target.checked; return spaeter(); }
  if (k === 'pinBis') { B.f.pinBis = v; return; }
  if (k === 'torWir' || k === 'torGegner') { v = v.replace(/\D/g, ''); if (v !== e.target.value) e.target.value = v; if (v !== '') v = +v; }
  B.f[k] = k === 'heim' ? !!v : v; if (k === 'kurz') $('#mbZahl').textContent = `${v.length} von 300`; if (k === 'video') $('#mbVideo').textContent = videoText(B.f); spaeter();
});
document.addEventListener('change', e => {
  if (e.target.dataset?.mbfilter !== undefined) { B.team = e.target.value; B.alle = false; return render(); }
  if (e.target.dataset?.mbteam !== undefined && e.target.value && B.f) { B.f.teams = teams().filter(t => B.f.teams.includes(t.id) || t.id === e.target.value).map(t => t.id); render(); spaeter(); }
  if (e.target.dataset?.mbpin !== undefined && B.f) { B.f.pin = e.target.checked; if (B.f.pin && !(B.f.pinBis >= heute())) B.f.pinBis = kleiner(plus(heute(), 14), B.f.bis); render(); }
  if (['bis', 'pinBis'].includes(e.target.dataset?.mb) && B.sicht === 'dauer') { if (B.f.bis && B.f.pinBis > B.f.bis) B.f.pinBis = B.f.bis; render(); }
  if (e.target.id === 'mbJa') B.ja = e.target.checked;
  if (e.target.dataset?.mbvideo !== undefined) { const d = e.target.files[0]; e.target.value = ''; videoHoch(d); }
  if (e.target.dataset?.mbfoto) { const l = [...e.target.files]; e.target.value = ''; hochladen(l, e.target.dataset.mbfoto); }
});
window.addEventListener('beforeunload', e => { if (B.timer || B.laeuft || B.hoch || Y.schritt || oeffentlich() && geaendert()) e.preventDefault(); });

/* ---------- Video auf YouTube (supabase/functions/youtube, bericht/video.js) ---------- */
const Y = {stand: null, fragt: false, schritt: '', teil: 0, stopp: null, logos: {}, gesucht: {}, adressen: new Map()};
async function youtube(aktion, d = {}){
  const c = sbCfg(), r = await fetch(`${c.url}/functions/v1/youtube`, {method: 'POST', headers: {apikey: c.key, Authorization: `Bearer ${await sbToken()}`, 'Content-Type': 'application/json'}, body: JSON.stringify({aktion, ...d})}), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'YouTube ist im Moment nicht erreichbar'); return j;
}
/* Ist die Verbindung nicht erreichbar, bleibt nur das Feld für den Link */
function ytStand(){ if (Y.stand || Y.fragt || nurLesen()) return; Y.fragt = true; youtube('stand').catch(() => ({})).then(s => { Y.stand = s; Y.fragt = false; if (ui.view === 'berichte' && ['form', 'liste'].includes(B.sicht)) render(); }); }
const ytAdmin = () => { ytStand(); return !!Y.stand?.admin; };
const ytText = () => `${Y.schritt === 'logo' ? 'Logo wird eingesetzt' : Y.schritt === 'hoch' ? 'Wird auf YouTube geladen' : 'Wird vorbereitet'} … ${Math.round(Y.teil * 100)} %`;
const ytWeiter = n => { Y.teil = n; const p = $('#mbYp'), t = $('#mbYt'); if (p) p.value = n; if (t) t.textContent = ytText(); };
function videoKarte(f){
  if (nurLesen()) return ''; ytStand();
  if (Y.schritt) return `<div class="mbyt"><b id="mbYt" role="status">${ytText()}</b><progress id="mbYp" max="1" value="${Y.teil}"></progress><small>Lass FCF Staff offen und das Gerät entsperrt. Du kannst inzwischen weiterschreiben.</small><button class="btn sm" data-act="mbYtStopp">Abbrechen</button></div>`;
  if (Y.stand?.verbunden && !f.video) return `<label class="btn pri mbyw">Video wählen und auf YouTube laden<input type="file" accept="video/*" data-mbvideo></label><p class="hint">${f.sponsoren.length ? `Der Sponsor ${esc(f.sponsoren[0].firma)} kommt automatisch oben rechts ins Video.` : 'Das FCF-Logo kommt automatisch ins Video.'} Es ist danach sofort öffentlich auf dem Kanal «${esc(Y.stand.kanal)}».</p>${logoZeile(f.sponsoren[0])}`;
  return Y.stand?.admin && !Y.stand.verbunden ? '<button class="btn" data-act="mbYtAn">YouTube-Kanal verbinden</button>' : '';
}
/* Logo als Datei: Der Server von football.ch gibt Bilder nicht zum Bearbeiten frei. Darum liegt eine Kopie unter patronate/video-logos, einmal hinterlegt von Admin oder Geschäftsstelle. */
const logoPfad = s => 'video-logos/' + (s.firma.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sponsor') + '.png';
async function logoHolen(s){
  if (Y.logos[s.firma]) return Y.logos[s.firma]; Y.gesucht[s.firma] = true;
  const wege = [s.logo && !/^https?:/i.test(s.logo) && s.logo, logoPfad(s)].filter(Boolean);
  for (const p of wege) try { const r = await fetch(`${sbCfg().url}/storage/v1/object/public/patronate/${p.split('/').map(encodeURIComponent).join('/')}?t=${Date.now()}`); if (r.ok) return Y.logos[s.firma] = await r.blob(); } catch(e){}
  return null;
}
/* So kommt das Logo ins Video, vor dem Hochladen sichtbar. Ersetzen dürfen es Admin und Geschäftsstelle. */
const logoAdresse = b => { if (!Y.adressen.has(b)) Y.adressen.set(b, URL.createObjectURL(b)); return Y.adressen.get(b); };
function logoZeile(s){
  if (!s) return ''; const b = Y.logos[s.firma]; if (!b && !Y.gesucht[s.firma]) logoHolen(s).then(() => { if (ui.view === 'berichte' && B.sicht === 'form') render(); });
  return `<div class="mbyl"><span class="mbylb"><small>Präsentiert von</small>${b ? `<img src="${logoAdresse(b)}" alt="Logo ${esc(s.firma)}">` : `<b>${esc(s.firma)}</b>`}</span><span><small>So steht der Sponsor im Video.</small>${B.d.leitung ? `<button type="button" class="btn sm" data-act="mbYtLogo">${b ? 'Logo ersetzen' : 'Logo hinterlegen'}</button>` : ''}</span></div>`;
}
const logoSpeichern = (s, logo) => sbStorage('POST', 'object/patronate/' + logoPfad(s), logo, {'Content-Type': 'image/png', 'x-upsert': 'true'});
/* Fehlt das Logo, einmal wählen. Antwort: Bild, '' = mit dem Namen weiter, null = abgebrochen */
const logoFragen = (s, neu) => new Promise(ok => {
  let datei = null; dialog('Logo für das Video', `<p style="margin-top:0">${neu ? `Wähle das Logo von ${esc(s.firma)} als Bilddatei, nur dieses eine Logo. Es gilt ab dem nächsten Video.` : `Für ${esc(s.firma)} ist noch kein Logo fürs Video hinterlegt. Wähle die Bilddatei einmal aus, nur das Logo dieser Firma${B.d.leitung ? '. Danach wird sie immer verwendet' : ''}. Ohne Logo steht der Name im Video.`}</p><input type="file" accept="image/png,image/jpeg,image/webp" id="mbYl" aria-label="Logo wählen" style="width:100%"><div id="mbYlv" style="margin-top:12px"></div>`, '<button class="btn" value="cancel">Abbrechen</button>' + (neu ? '' : '<button class="btn" value="name">Nur Name</button>') + '<button class="btn pri" value="ja">Weiter</button>', () => {});
  $('#mbYl').onchange = e => { datei = e.target.files[0] || null; $('#mbYlv').innerHTML = datei ? `<span class="mbylb"><small>Präsentiert von</small><img src="${logoAdresse(datei)}" alt="Vorschau"></span>` : ''; };
  $('#dlg').addEventListener('close', () => { const v = $('#dlg').returnValue; ok(!v || v === 'cancel' ? null : v === 'ja' && datei ? datei : ''); }, {once: true});
});
async function logoKlein(datei){ const b = await createImageBitmap(datei), k = Math.min(1, 900 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(ok => c.toBlob(ok, 'image/png')); }
async function sponsorBild(f){
  const s = f.sponsoren[0]; if (!s) return null; let logo = await logoHolen(s);
  if (!logo) { const d = await logoFragen(s); if (d === null) return false; if (d) { logo = Y.logos[s.firma] = await logoKlein(d).catch(() => { throw new Error('Dieses Bild lässt sich nicht lesen'); });
    if (B.d.leitung) logoSpeichern(s, logo).catch(() => toast('Das Logo gilt nur für dieses Video, es liess sich nicht hinterlegen')); } }
  return {firma: s.firma, logo};
}
const ytTitel = f => (f.news ? f.titel.trim() : `Highlights: FC Frauenfeld ${tname(f.teamId)} gegen ${f.gegner.trim()}${f.torWir !== '' && f.torGegner !== '' ? ` ${f.torWir}:${f.torGegner}` : ''}`).slice(0, 100);
async function videoHoch(datei){
  const f = B.f; if (!datei || !f || Y.schritt) return;
  if (!f.news && !f.gegner.trim()) return toast('Bitte zuerst den Gegner eintragen'); if (!f.news && (f.torWir === '' || f.torGegner === '')) return toast('Bitte zuerst das Resultat eintragen, es steht im Titel auf YouTube'); if (f.news && !f.titel.trim()) return toast('Bitte zuerst den Titel eintragen');
  const setze = s => { Y.schritt = s; Y.teil = 0; if (ui.view === 'berichte' && B.f === f && B.sicht === 'form') render(); };
  try {
    const sponsor = await sponsorBild(f); if (sponsor === false) return;
    Y.stopp = new AbortController(); const signal = Y.stopp.signal; setze('vor'); await gsLadeJs('bericht/video.js?v=' + encodeURIComponent(APP_VERSION), () => window.fcfVideo); FCFB.css();
    let film = datei; setze('logo');
    try { film = await fcfVideo.bearbeiten(datei, sponsor, ytWeiter, signal); }
    catch(e){ if (e.name === 'AbortError') throw e; console.error(e); setze(''); if (!await frage(`Das Logo liess sich auf diesem Gerät nicht einsetzen (${e.message}). Am Computer mit Chrome klappt es am besten. Das Video ohne Logo hochladen?`, 'Ohne Logo hochladen')) return; }
    if (signal.aborted) return; setze('hoch');
    const {url} = await youtube('sitzung', {titel: ytTitel(f), groesse: film.size, sponsor: !!sponsor && film !== datei, text: `${f.news ? 'News' : 'Matchbericht'} und Bilder: ${FCFB.link(f)}${f.news ? '' : `\nSpiel vom ${tagLang(f.datum)}`}${sponsor ? `\nPräsentiert von: ${sponsor.firma}` : ''}`});
    f.video = 'https://youtu.be/' + await fcfVideo.laden(url, film, ytWeiter, signal);
    if (B.f === f) { spaeter(); toast(oeffentlich() ? 'Das Video ist auf YouTube. Jetzt noch die Änderungen veröffentlichen.' : 'Das Video ist auf YouTube. Bis es überall läuft, braucht YouTube noch einige Minuten.'); } else buCopy(f.video, 'Das Video ist auf YouTube, der Link ist kopiert');
  } catch(e){ toast(e.name === 'AbortError' ? 'Abgebrochen' : e.message); }
  finally { Y.stopp = null; setze(''); }
}
const ytWarten = () => Y.schritt && (toast('Bitte warten, bis das Video auf YouTube ist, oder abbrechen'), true);
{ const yt = ui.ytMeldung; ui.ytMeldung = null; if (yt) setTimeout(() => toast({ok: 'Der YouTube-Kanal ist verbunden', abbruch: 'Die Verbindung wurde abgebrochen', zustand: 'Die Anfrage ist abgelaufen, bitte nochmals verbinden', rechte: 'Bitte bei Google alle Häkchen setzen, sonst kann FCF Staff kein Video hochladen', api: 'Bei Google ist die YouTube Data API noch nicht aktiviert', kanal: 'Zu diesem Google-Konto gibt es keinen YouTube-Kanal'}[yt] || 'Die Verbindung zu YouTube hat nicht geklappt'), 600); }

/* ---------- Bilder ---------- */
async function hochladen(l, q){
  const f = B.f; if (!l.length || !f) return; if (B.hoch) return toast('Bitte warten, bis die Bilder oben sind');
  if (!f.news && !f.gegner.trim()) return toast('Bitte zuerst den Gegner eintragen');
  const frei = 30 - f.bilder.length; if (l.length > frei) { toast(`Höchstens 30 Bilder, ${frei} haben noch Platz`); l = l.slice(0, frei); }
  B.hoch = true; let schlecht = 0;
  try {
    if (!f.geaendert && !await sichern()) return;   // die Ablage nimmt Bilder erst an, wenn es den Bericht gibt
    for (const [i, datei] of l.entries()) {
      stand(`Bild ${i + 1} von ${l.length} …`);
      try {
        const n = zufall(16), [gross, klein] = await Promise.all([ptBlob(datei, 2000), ptBlob(datei, 640)]), p = pfade(f, n), kopf = {'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=3600'};
        await sbStorage('POST', 'object/matchberichte/' + p[0], gross, kopf); await sbStorage('POST', 'object/matchberichte/' + p[1], klein, kopf);
        f.bilder.push({n, q, h: !f.bilder.some(b => b.q === q && b.h), p: false}); f.geladen.push(n);
      } catch(e){ schlecht++; }
    }
  } finally { B.hoch = false; }
  if (schlecht) toast(`${schlecht} ${schlecht === 1 ? 'Bild konnte' : 'Bilder konnten'} nicht geladen werden`);
  if (B.f !== f) return; if (ui.view === 'berichte') render(); spaeter();
}
/* Hauptbild gibt es je Gruppe: Fallen die Bilder vom Fotografen weg, gilt wieder jenes vom Handy */
function bildDialog(n){
  const f = B.f, b = f.bilder.find(x => x.n === n); if (!b || nurLesen()) return;
  const url = esc(FCFB.bild({team: ordner(f), id: f.id}, n)), mit = true; let x = b.x ?? 50, y = b.y ?? 30, neu = false;
  dialog('Bild', `<div class="mbfo">${mit ? '<p class="hint" id="mbFoT">Tippe auf die wichtigste Stelle, zum Beispiel das Gesicht. Sie bleibt überall sichtbar.</p>' : ''}<div class="gross"${mit ? ' id="mbFo" tabindex="0" role="group" aria-label="Wichtigste Stelle im Bild, mit den Pfeiltasten verschieben" aria-describedby="mbFoT"' : ''}><img src="${url}" alt="" draggable="false">${mit ? '<i></i>' : ''}</div>${mit ? `<div class="aus"><span><img src="${url}" alt=""><small>Teamseite</small></span><span><img src="${url}" alt=""><small>Handy</small></span><span><img src="${url}" alt=""><small>Liste</small></span></div>` : ''}</div><div style="display:grid;gap:12px;font-size:16px"><label class="chk"><input type="checkbox" name="h" ${b.h ? 'checked disabled' : ''}> Hauptbild</label>${f.news ? '' : `<label class="chk"><input type="checkbox" name="p" ${b.p ? 'checked' : ''}> Für die Presse</label>
    <label style="display:flex;gap:10px;align-items:center">Herkunft<select name="q"><option value="handy" ${b.q === 'handy' ? 'selected' : ''}>Vom Handy</option><option value="foto" ${b.q === 'foto' ? 'selected' : ''}>Vom Fotografen</option></select></label>`}</div>`,
    '<button class="btn gefahr" value="weg" style="margin-right:auto">Löschen</button><button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Übernehmen</button>', (v, d) => {
      if (B.f !== f) return;
      if (v === 'weg') f.bilder = f.bilder.filter(x => x !== b);
      else { if (neu) { b.x = x; b.y = y; } if (!f.news) b.p = d.p; if (d.q && d.q !== b.q) { b.q = d.q; b.h = false; } if (d.h && !b.h) { f.bilder.forEach(x => { if (x.q === b.q) x.h = false; }); b.h = true; } }
      for (const q of ['handy', 'foto']) { const l = f.bilder.filter(x => x.q === q); if (l.length && !l.some(x => x.h)) l[0].h = true; l.filter(x => x.h).slice(1).forEach(x => { x.h = false; }); }
      render(); spaeter(); });
  const fo = $('#mbFo'); if (!fo) return;
  const setze = (a, c) => { x = Math.round(Math.min(100, Math.max(0, a))); y = Math.round(Math.min(100, Math.max(0, c))); zeig(); };
  const zeig = () => { const p = fo.querySelector('i'); p.style.left = x + '%'; p.style.top = y + '%'; document.querySelectorAll('.mbfo .aus img').forEach(e => { e.style.objectPosition = `${x}% ${y}%`; }); };
  const ort = e => { const r = fo.getBoundingClientRect(); neu = true; setze((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); };
  fo.onpointerdown = e => { fo.setPointerCapture(e.pointerId); ort(e); }; fo.onpointermove = e => { if (fo.hasPointerCapture(e.pointerId)) ort(e); };
  fo.onkeydown = e => { const w = {ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4]}[e.key]; if (w) { e.preventDefault(); neu = true; setze(x + w[0], y + w[1]); } };
  zeig();
}

/* ---------- Knöpfe ---------- */
function starte(x, news = false){ B.f = {id: zufall(12), news, teamId: news ? null : x.teamId, teams: news && !verein() ? teams().slice(0, 1).map(t => t.id) : [], startseite: true, bis: B.d.saisonBis, pin: false, pinBis: '', pinAlt: '', datum: x?.datum || heute(), zeit: x?.zeit || '', gegner: x?.gegner || '', heim: x?.heim ?? true, art: x?.art || '', torWir: '', torGegner: '', titel: '', kurz: '', text: '', bilder: [], fotograf: '', video: '', status: 'entwurf', geaendert: null, sponsoren: news ? [] : teams().find(t => t.id === x.teamId)?.sponsoren || [], alt: [], geladen: []}; B.ja = false; stand('Entwurf'); zeige('form'); }
function neu(){
  if (!B.d || B.d.leer) return; const l = spielTeams(), viele = l.length > 3; if (!l.length) return starte(null, true);
  dialog('Was schreibst du?', `<div class="mbneu"><button class="btn" value="news"><b>News</b><small>Alles ohne Spiel, für den Verein oder für Teams</small></button>${viele ? `<div class="mbnt"><b>Matchbericht</b><small>Mit Resultat, für dieses Team</small><span><select name="team" aria-label="Team">${l.map(t => `<option value="${esc(t.id)}"${t.id === 'DAMEN1' ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select><button class="btn pri" value="team">Weiter</button></span></div>` : l.map(t => `<button class="btn" value="${esc(t.id)}"><b>Matchbericht${l.length > 1 ? ' ' + esc(t.name) : ''}</b><small>Mit Resultat${l.length > 1 ? '' : ', ' + esc(t.name)}</small></button>`).join('')}</div>`, '<button class="btn" value="cancel">Abbrechen</button>', (v, d) => v === 'news' ? starte(null, true) : starte({teamId: v === 'team' ? d.team : v}));
}
/* Beim vierten Pin wählen, welche News ihren Platz abgibt. Antwort: Kennung, '' = nicht anpinnen, null = abgebrochen */
const ersetzen = pins => new Promise(ok => {
  dialog('Drei News sind schon angepinnt', `<p class="muted" style="margin-top:0">Welche soll den Platz freigeben? Sie bleibt online, nur ohne Pin.</p>${pins.map(x => `<div class="trz mbz4">${pinBild(x)}<span><b>${esc(x.titel)}</b><small>angepinnt bis ${tagLang(x.pinBis)}</small></span><button class="btn sm" value="${esc(x.id)}">Ersetzen</button></div>`).join('')}`, '<button class="btn" value="cancel">Zurück</button><button class="btn" value="ohne">Nicht anpinnen</button>', () => {});
  $('#dlg').addEventListener('close', () => { const v = $('#dlg').returnValue; ok(!v || v === 'cancel' ? null : v === 'ohne' ? '' : v); }, {once: true});
});
async function pinTausch(id, d){ const l = B.d.pins, i = l.findIndex(x => x.id === id); if (i < 0 || !l[i + d]) return; [l[i], l[i + d]] = [l[i + d], l[i]]; render(); try { await sbRpc('mb_pin_ordnung', {ids: l.map(x => x.id)}); } catch(e){ toast(e.message); B.zeit = 0; render(); } }
const pinNeu = f => (f.pin && f.startseite ? f.pinBis : '') !== f.pinAlt;
/* Beim Verlassen: Entwurf speichern. Bei einem öffentlichen Bericht zuerst fragen, sonst wären die Änderungen still weg. */
async function verwerfen(){
  const f = B.f; if ((geaendert() || pinNeu(f)) && !await frage('Deine Änderungen verwerfen?', 'Verwerfen')) return false;
  dateienWeg(f, f.geladen.filter(n => !f.alt.includes(n))); return true;
}
const acts = {
  mbArt: id => { B.art = id; B.alle = false; render(); }, mbAlle: () => { B.alle = true; render(); }, mbNeu: neu, mbSpiel: i => starte(B.d.spiele[i]), mbHoch: id => pinTausch(id, -1), mbRunter: id => pinTausch(id, 1),
  mbTeamWeg: id => { B.f.teams = B.f.teams.filter(t => t !== id); render(); spaeter(); },
  mbTag: x => { const [k, v] = x.split('|'); B.f[k] = v; if (B.f.pinBis > B.f.bis) B.f.pinBis = B.f.bis; render(); if (k === 'bis') spaeter(); },
  mbKal: k => { const e = document.querySelector(`[data-mb="${k}"]`); e.focus(); try { e.showPicker(); } catch(x){} },
  mbDauer: () => { B.von = B.sicht; if (B.f.bis < heute()) B.f.bis = B.d.saisonBis; zeige('dauer'); },
  mbDauerZu: async () => { if (B.von === 'fertig') return acts.mbVerwerfen(); if (!oeffentlich() && !nurLesen() && !await sichern()) return; zeige('vorschau'); },
  mbOeffnen: id => { const r = B.d.berichte.find(x => x.id === id); if (!r) return; B.f = kopie(r); merkeRoh(); B.ja = false; stand('Gespeichert'); zeige(r.status === 'oeffentlich' ? 'fertig' : 'form'); },
  mbForm: () => zeige('form'), mbVorschau: async () => { if (ytWarten()) return; if (B.hoch) return toast('Bitte warten, bis die Bilder oben sind'); if (!oeffentlich() && !nurLesen() && !await sichern()) return B.f.news || B.f.gegner.trim() ? null : toast('Bitte den Gegner eintragen'); B.matchball = await FCFB.matchball(web(B.f)); zeige('vorschau'); },
  mbZurueck: async () => { if (ytWarten()) return; if (B.hoch) return toast('Bitte warten, bis die Bilder oben sind'); if (oeffentlich()) return acts.mbVerwerfen();
    if ((B.f.news || B.f.gegner.trim()) && (B.f.geaendert || geaendert() && (B.f.titel || B.f.kurz || B.f.text || B.f.torWir !== '')) && !nurLesen() && !await sichern()) return; acts.mbListe(); },
  mbListe: () => { clearTimeout(B.timer); B.timer = 0; B.f = null; B.zeit = 0; zeige('liste'); },
  mbVerwerfen: async () => { if (ytWarten()) return; if (!await verwerfen()) return; const r = B.d?.berichte.find(x => x.id === B.f.id); if (!r || r.geaendert !== B.f.geaendert) return acts.mbListe(); B.f = kopie(r); merkeRoh(); stand('Gespeichert'); zeige('fertig'); },
  mbRaus: async () => {
    const f = B.f, bild = fragtBild(f), oeff = oeffentlich(); if (bild && !B.ja) return toast('Bitte zuerst bestätigen, dass alle auf den Bildern einverstanden sind');
    if (!f.bis || f.bis < heute()) return toast('Bitte ein Datum bei «Sichtbar bis» wählen'); if (f.news && !f.datum) return toast('Bitte das Datum der News wählen');
    const pin = B.d.pin && pinNeu(f); if (pin && f.pin && f.startseite && !(f.pinBis >= heute())) return toast('Bitte ein Datum bei «Angepinnt bis» wählen');
    if (B.raus) return; B.raus = true;
    try {
      let statt = null;
      if (pin && f.pin && f.startseite && !f.pinAlt) { await holen(); if (B.d.pins.filter(x => x.id !== f.id).length >= 3) { statt = await ersetzen(B.d.pins); if (statt === null) return; if (!statt) f.pin = false; } }
      if (oeffentlich()) { if (!await sichern(bild)) return; }
      else { if (!await sichern()) return; const r = await sbRpc('mb_status', {bid: f.id, neu: 'oeffentlich', einverstanden: bild}); f.status = r.zeile.status; f.geaendert = r.zeile.geaendert; }
      f.geladen = []; B.ja = false; if (pin && pinNeu(f)) await sbRpc('mb_pin', {bid: f.id, tag: f.pin && f.startseite ? f.pinBis : null, statt: statt || null}).catch(e => toast('Der Pin wurde nicht gesetzt: ' + e.message));
      toast(oeff ? 'Gespeichert' : 'Veröffentlicht'); await nachladen(f.id); zeige('fertig');
    } catch(e){ toast(e.message); } finally { B.raus = false; }
  },
  mbWeg: async () => { const f = B.f; if (!await frage(`${f.news ? 'Die News von der Webseite nehmen? Sie' : 'Den Bericht von der Webseite nehmen? Er'} bleibt hier als Entwurf. Soll ein Bild ganz weg, lösche es danach im Entwurf.`, 'Zurückziehen', true)) return;
    try { await sbRpc('mb_status', {bid: f.id, neu: 'zurueck'}); toast('Zurückgezogen'); acts.mbListe(); } catch(e){ toast(e.message); } },
  mbLoeschen: async () => { const f = B.f, pub = f.status === 'oeffentlich'; if (!await frage(pub ? `${f.news ? 'Die News' : 'Den Bericht'} mit allen Bildern endgültig löschen? ${f.news ? 'Sie' : 'Er'} verschwindet sofort von der Webseite und lässt sich nicht zurückholen.${f.video ? ' Das Video bleibt auf YouTube.' : ''}` : 'Diesen Entwurf mit allen Bildern löschen?', 'Löschen', true)) return; clearTimeout(B.timer); B.timer = 0; if (B.laeuft) await B.laeuft;
    try { if (pub) { await sbRpc('mb_status', {bid: f.id, neu: 'zurueck'}); f.status = 'zurueck'; } await dateienWeg(f, [...new Set([...f.alt, ...f.bilder.map(b => b.n)])]); await sbRpc('mb_loeschen', {bid: f.id}); toast('Gelöscht'); acts.mbListe(); } catch(e){ toast(e.message); } },
  mbYtLogo: async () => { const s = B.f?.sponsoren[0], d = s && await logoFragen(s, true); if (!d) return; try { const b = await logoKlein(d).catch(() => { throw new Error('Dieses Bild lässt sich nicht lesen'); }); await logoSpeichern(s, b); Y.logos[s.firma] = b; toast('Das Logo ist hinterlegt'); render(); } catch(e){ toast(e.message); } },
  mbYtStopp: () => Y.stopp?.abort(),
  mbYtAn: async () => { if (B.f && !oeffentlich() && geaendert() && !await sichern()) return; try { location.href = (await youtube('verbinden')).url; } catch(e){ toast(e.message); } },
  mbYtWeg: async () => { if (!await frage('Den YouTube-Kanal trennen? Bereits hochgeladene Videos bleiben auf YouTube.', 'Trennen', true)) return; try { await youtube('trennen'); Y.stand = null; toast('Getrennt'); render(); } catch(e){ toast(e.message); } },
  mbStift: () => buCopy(FCFB.liste() + '?redaktion=1', 'Link kopiert'), mbLink: () => buCopy(FCFB.link(B.f), 'Link kopiert'), mbBild: bildDialog
};
async function nachladen(id){ try { await holen(); const r = B.d.berichte.find(x => x.id === id); if (r) { B.f = kopie(r); merkeRoh(); stand('Gespeichert'); } } catch(e){ B.zeit = 0; } }
document.head.insertAdjacentHTML('beforeend', `<style>.mbg{max-width:680px}.mbf .card>label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--muted);margin-top:14px}.mbf input,.mbf textarea,.mbf select{font-size:16px;color:var(--text);width:100%}.mbf textarea{line-height:1.45;resize:vertical}.mbf summary{cursor:pointer;color:var(--muted);font-size:14px;padding:12px 0 0}.mbl{display:flex;justify-content:space-between;gap:10px}.mbl i{font-style:normal}
.mbt{display:grid;grid-template-columns:minmax(0,1fr) 56px auto 56px minmax(0,1fr);gap:8px;align-items:center}.mbt b{overflow-wrap:anywhere}.mbt b:first-child{text-align:right}.mbt input{font-size:22px!important;font-weight:700;text-align:center;padding:8px 2px}
.mbq{margin:4px 0 8px}.mbq small{display:block;color:var(--muted);font-size:13px}.mbb+.mbq{margin-top:18px}.mbb{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}.mbb>*{position:relative;aspect-ratio:4/3;border-radius:9px;overflow:hidden;padding:0;border:1px solid var(--line);background:var(--panel2);cursor:pointer}.mbb img{width:100%;height:100%;object-fit:cover;display:block}.mbb .haupt{outline:3px solid var(--accent)}.mbb span{position:absolute;left:0;right:0;bottom:0;background:#000000b3;color:#fff;font-size:11px;font-weight:600;padding:2px 5px}.mbb.blass img{opacity:.45}.mbb .plus{display:grid;place-items:center;border:1.5px dashed var(--muted);color:var(--accent);font-size:28px;background:none}.mbb .plus:focus-within{outline:3px solid var(--accent)}.mbb .plus input{position:absolute;inset:0;opacity:0;cursor:pointer;height:100%}
.mbfo{margin-bottom:14px}.mbfo .hint{margin:0 0 8px}.mbfo .gross{position:relative;width:fit-content;margin:0 auto}.mbfo .gross img{display:block;max-width:100%;max-height:36vh;border-radius:10px}.mbfo #mbFo{cursor:crosshair;touch-action:none;user-select:none;-webkit-user-select:none}.mbfo i{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border:3px solid #fff;border-radius:50%;box-shadow:0 0 0 2px #c50c0d,inset 0 0 0 2px #c50c0d;pointer-events:none}.mbfo .aus{display:flex;gap:10px;margin-top:12px;justify-content:center}.mbfo .aus span{min-width:0}.mbfo .aus img{display:block;height:66px;object-fit:cover;border-radius:7px}.mbfo .aus span:nth-child(1) img{aspect-ratio:1.85}.mbfo .aus span:nth-child(2) img{aspect-ratio:1.6}.mbfo .aus span:nth-child(3) img{aspect-ratio:1.35}.mbfo .aus small{display:block;text-align:center;font-size:12px;color:var(--muted);margin-top:3px}
.mbsp{display:grid;gap:2px}.mbz .mbweb{color:inherit;text-decoration:underline;text-decoration-color:var(--muted);text-underline-offset:3px;padding:6px 0;margin:-6px 0}.mbyl{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin:12px 0}.mbyl>span:last-child{display:grid;gap:8px;justify-items:start}.mbyl small{color:var(--muted);font-size:13px}.mbylb{display:grid;grid-template-rows:auto 40px;justify-items:center;align-items:center;gap:6px;width:150px;height:73px;box-sizing:border-box;padding:6px 12px;background:#fff;border:1px solid var(--line);border-radius:8px}.mbylb small{color:#333!important;font-size:11px!important;font-weight:700}.mbylb img{max-width:100%;max-height:40px;object-fit:contain}.mbylb b{color:#1c1f23;font-size:15px;text-align:center}.mbyt{display:grid;gap:8px;justify-items:start}.mbyt progress{width:100%;height:12px;accent-color:var(--accent)}.mbyt small{color:var(--muted);font-size:13px}.mbf .card>.mbyw{display:block;text-align:center;color:#fff;font-size:15px;font-weight:600;padding:12px;margin-top:0;position:relative;cursor:pointer}.mbyw input{position:absolute;inset:0;opacity:0;cursor:pointer}.mbfuss{position:sticky;bottom:0;display:flex;gap:10px;padding:12px 0;background:var(--bg);z-index:2}.mbfuss .btn{flex:1;padding:12px;font-size:15px;font-weight:600}.mbfuss .btn:disabled{opacity:.5}.mbvor{margin-bottom:16px;border:1px solid var(--line);border-radius:17px}.mbvor button:not(.fcf-mb-y),.mbvor a{pointer-events:none}.mbf .card>.mbja,.mbja{display:flex;flex-direction:row;color:var(--text);margin:0;gap:10px;align-items:flex-start;font-size:15px}.mbja input{width:22px;height:22px;flex:none}.mbz{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--line)}h2+.mbz{border-top:0}
.trz.mbz4{grid-template-columns:auto minmax(0,1fr) auto}.mbth{display:block;width:64px;height:52px;border-radius:8px;overflow:hidden;background:var(--panel2);flex:none}.mbth img{width:100%;height:100%;object-fit:cover;display:block}.mbth .ohne{object-fit:contain;padding:8px}.mbpz{display:grid;grid-template-columns:auto minmax(0,1fr);gap:inherit;align-items:center;grid-column:1/3;background:none;border:0;padding:0;font:inherit;color:inherit;text-align:left;cursor:pointer}.mbpz:disabled{cursor:default}.mbpz em{font-style:normal;color:var(--accent);font-weight:600}.mbpin{width:15px;height:15px;fill:var(--accent);vertical-align:-2px}.mbauf{display:flex;gap:6px}.mbauf .btn{min-width:38px;min-height:38px}.mbfrei{border:1.5px dashed var(--line);border-radius:9px;text-align:center;padding:11px;margin-top:8px;color:var(--muted);font-size:14px}.mbalt summary{cursor:pointer}.mbalt summary small{display:block;color:var(--muted);font-size:14px}
.mbf .card>.mbsw,.mbsw{display:flex;flex-direction:row;justify-content:space-between;align-items:center;gap:12px;margin:0;font-size:16px;color:var(--text);cursor:pointer}.mbsw small{display:block;color:var(--muted);font-size:14px}.mbf .mbsw input{appearance:none;-webkit-appearance:none;width:48px;height:28px;border-radius:14px;border:0;padding:0;margin:0;background:#8a92a3;position:relative;flex:none;cursor:pointer;transition:background .15s}.mbf .mbsw input:before{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:left .15s}.mbf .mbsw input:checked{background:#1f8a4c}.mbf .mbsw input:checked:before{left:23px}.mbsw input:focus-visible{outline:3px solid var(--accent);outline-offset:2px}.mbrot{border:2px solid var(--accent)}
.mbch{display:flex;flex-wrap:wrap;gap:8px}.mbch button,.mbch select{width:auto;border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:9px;padding:9px 13px;font-family:inherit;font-size:14px;font-weight:600;line-height:1.3;cursor:pointer}.mbch button.on{background:var(--text);color:var(--panel);border-color:var(--text)}.mbch button:disabled{opacity:.75;cursor:default}.mbneu{display:grid;gap:10px}.mbneu .btn{text-align:left;padding:14px 16px;white-space:normal}.mbnt{border:1px solid var(--line);border-radius:9px;padding:14px 16px}.mbnt span{display:flex;gap:8px;margin-top:10px}.mbnt select{flex:1;min-width:0;font-size:16px}.mbnt .btn{padding:9px 16px}.mbneu b,.mbneu small{display:block}.mbneu small{color:var(--muted);font-size:14px;font-weight:400;margin-top:2px}
@media(max-width:760px){.mbfuss{bottom:calc(58px + env(safe-area-inset-bottom))}}</style>`);
window.fcfBerichte = {acts, B, ansicht: () => { if (B.f && !B.d) { B.f = null; B.sicht = 'liste'; } return B.f && B.sicht !== 'liste' ? ({form: formular, vorschau, dauer, fertig})[B.sicht]() : liste(); }, offen: () => !!B.f && ui.view === 'berichte', weg: () => { clearTimeout(B.timer); Object.assign(B, {art: '', alle: false, sicht: 'liste', d: null, f: null, timer: 0}); }};
})();
