"use strict";
/* ---------- Funktionsvereinbarungen (supabase/vereinbarungen.sql), ab Saison 2027/28 ----------
   Pro Person und Saison eine Vereinbarung mit allen Funktionen (positionen = Abzug der Zuordnungen beim Erstellen).
   Ablauf: Entwurf (Bereich) → zur Freigabe (Bereich bestätigt) → freigegeben (ein Vorstandsmitglied) → versandt (Mail)
   → angenommen (Person in der App oder Papier-Upload) oder Frage offen (Bereich klärt, neue Version). */
const VB_ST = {entwurf: ['Entwurf', ''], freigabe: ['⏳ wartet auf Vorstand', 'vio'], freigegeben: ['freigegeben', 'ein'], versandt: ['✉ versandt', 'ein'], angenommen: ['✓ angenommen', 'pau'], frage: ['❓ Frage offen', 'red'], ersetzt: ['ersetzt', '']};
const VB_ADRESSE = 'Neuhofstrasse 19, 8500 Frauenfeld';
const vbDarf = () => src?.kind === 'sb' && !src?.vorschau && ['admin', 'geschaeftsstelle', 'sportchef', 'vorstand'].includes(rolle());
const vbFreiDarf = v => src?.kind === 'sb' && !src?.vorschau && (['admin', 'geschaeftsstelle'].includes(rolle()) || (istVorstand() && v.personId !== src.personId));
const vbR2 = x => Math.round((Number(x) || 0) * 100) / 100;
const vbDat = d => d ? new Date(d).toLocaleDateString('de-CH') : '';
const vbZeit = d => d ? new Date(d).toLocaleString('de-CH', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}) : '';
const vbIch = () => (src?.personId && idx.p[src.personId] ? pname(idx.p[src.personId]) : '') || src?.user || '';
const vbWer = mail => { const m = String(mail || '').toLowerCase(); const p = m && D.personen.find(p => String(p.email || '').toLowerCase() === m); return p ? pname(p) : mail || ''; };
async function vbLaden(){
  const v = ui.vb ||= {}; if (v.laden || src?.kind !== 'sb') return; v.laden = true;
  try { v.l = await sb('vereinbarungen?select=*&order=version.desc&limit=5000'); v.err = ''; } catch(e){ v.l = []; v.err = e.status === 404 || /schema cache|does not exist/i.test(e.message) ? 'fehlt' : e.message; }
  v.ver = src.version; v.laden = false; if (['vereinbarungen', 'auszahlung', 'erfassung', 'zahlungslauf', 'dashboard'].includes(ui.view)) render();
}
const vbBereit = () => { const v = ui.vb ||= {}; if (src?.kind !== 'sb') return false; if ((!v.l || v.ver !== src.version) && !v.laden) setTimeout(vbLaden, 0); return !!v.l; };
/* nach eigener Änderung: Datenstand übernehmen, damit nicht alles neu geladen wird */
async function vbNachher(rows){
  const v = ui.vb; (rows || []).forEach(r => { v.l = v.l.filter(x => x.id !== r.id).concat(r); });
  src.version = await sbRpc('data_version').catch(() => src.version); v.ver = src.version; render();
}
const vbFind = id => (ui.vb?.l || []).find(v => v.id === id);
/* aktuelle Version pro Person in der Saison (ohne ersetzte) */
const vbAktuell = (sid, pid) => (ui.vb?.l || []).filter(v => v.saisonId === sid && v.personId === pid && v.status !== 'ersetzt').sort((a, b) => b.version - a.version)[0] || null;
/* Zuordnungen, die in eine Vereinbarung gehören: mit Person, ohne Aushilfe */
const vbZuordnungen = (s, pid) => s.zuordnungen.filter(z => z.personId === pid && z.rolle !== 'Aushilfe' && idx.f[z.funktionId]);
/* Teambudget als Anhang der Vereinbarung (ab Saison 2027/28): Stand beim Erstellen, damit das PDF später gleich bleibt */
function vbTeambudget(s, tid){
  const b = s.teamBudget[tid]; if (!tkNeu(s) || !b || !num(b.teamkasse)) return null;
  const e = s.teamEckdaten[tid] || {}, sf = num(e.spielform), alt = bmS; bmS = s; const satz = sf ? bmPar('waesche' + sf) : 0, busKm = bmPar('busKm'); bmS = alt;
  return {teamkasse: vbR2(num(b.teamkasse)), tenue: vbR2(num(b.tenue)), satz, pauschal: !!num(e.waeschePauschale), sr: srVerein(s, tid) ? 0 : vbR2(num(b.sr)), ueberzieher: vbR2(num(b.ueberzieher)), trainingslager: vbR2(num(b.trainingslager)), busKm,
    ...Object.fromEntries(['ausruestung', 'bussen', 'veo', 'verpflegung', 'schuhgeld'].filter(k => num(b[k])).map(k => [k, vbR2(num(b[k]))]))};
}
const vbBudgets = pos => [...new Map(pos.filter(x => x.teambudget).map(x => [x.teamId, x])).values()];
function vbBudgetHTML(x){
  const b = x.teambudget, z = (a, c, t) => `<tr><td><b>${a}</b></td><td class="n">${c}</td><td>${t}</td></tr>`;
  return `<h3>${esc(x.team)}</h3><table><thead><tr><th style="width:34%">Was</th><th class="n" style="width:24mm">CHF pro Saison</th><th>Regel</th></tr></thead><tbody>
    ${z('Teamkasse', chf(b.teamkasse), 'Turniere, Teamanlässe, Bus für Testspiele und Anlässe, zusätzliche Wäsche. Das Team entscheidet. Mehr gibt es nicht.')}
    ${b.pauschal ? z('Wäsche', chf(b.tenue), 'Pauschale, wird mit dem Lohn ausbezahlt.') : num(b.tenue) ? z('Wäsche, höchstens', chf(b.tenue), `CHF ${chf(b.satz)} pro Wäsche nach einem Spiel.`) : ''}
    ${num(b.sr) ? z('Schiedsrichter', chf(b.sr), 'Richtwert. Bezahlt werden die Spesen gemäss Quittung.') : ''}${num(b.ueberzieher) ? z('Überzieher waschen', chf(b.ueberzieher), 'Für die ganze Saison.') : ''}
    ${num(b.trainingslager) ? z('Trainingslager', chf(b.trainingslager), 'Eigenes Budget, nur für ein bewilligtes Trainingslager.') : ''}
    ${num(b.ausruestung) ? z('Ausrüstung neu', chf(b.ausruestung), 'Nach Absprache mit der Bereichsleitung. Die Rechnung kann an den Verein gehen.') : ''}${num(b.bussen) ? z('Verbandsbussen', chf(b.bussen), 'Richtwert. Der Verein bezahlt und kann Bussen weiterverrechnen.') : ''}${num(b.veo) ? z('Video-Analyse', chf(b.veo), 'Für die ganze Saison.') : ''}
    ${num(b.verpflegung) ? z('Verpflegung', chf(b.verpflegung), 'Gutschein für eine Konsumation im Beizli an Heimspielen, übrige Verpflegung mit Quittung.') : ''}${num(b.schuhgeld) ? z('Schuhgeld', chf(b.schuhgeld), 'Gutscheine für den Shop. Den Betrag pro Spieler legt der Sportchef fest.') : ''}
    ${z('Vereinsbus', `${chf(b.busKm)} / km`, 'Meisterschaft, Cup und Turniere des Verbands bezahlt der Verein. Testspiele und Anlässe gehen zulasten der Teamkasse, Trainingslager zulasten des eigenen Budgets.')}</tbody></table>`;
}
function vbPos(s, z){
  const f = idx.f[z.funktionId] || {}, a = art(z);
  const p = {zuordnungId: z.id, funktionId: z.funktionId, funktion: f.name || z.funktionId, rolle: z.rolle || '', teamId: z.teamId, team: tname(z.teamId), art: a, spesenanteil: num(f.spesenanteil),
    h1: vbR2(budgetHJ(z, 'H1')), h2: vbR2(budgetHJ(z, 'H2')), total: vbR2(budget(z)), beschrieb: fbAkt(z.funktionId, s.id)?.version || null};
  const tb = vbTeambudget(s, z.teamId); if (tb) p.teambudget = tb;
  if (a === 'einheiten') Object.assign(p, {einheiten: num(z.einheitenBudget), ansatz: vbR2(ansatzEff(z)), formel: ansatzM(z) ? 'Ansatz aus Budget' : `(${num(z.grund)} Grund + ${num(z.js)} J+S + ${num(z.treue)} Treue) × ${num(z.faktor) || 1}`});
  if (a === 'einsatz') Object.assign(p, {einsaetze: num(z.budgetEinsaetze), ansatz: vbR2(ansatzE(z)), bonusAb: num(f.bonusAb), bonus: num(f.bonus)});
  return p;
}
function vbNeu(s, pid, version = 1){
  const pos = vbZuordnungen(s, pid).map(z => vbPos(s, z)), nr = `FV-${s.id}-${pid}`;
  return {id: `${nr}-v${version}`, nr, saisonId: s.id, personId: pid, version, status: 'entwurf', positionen: pos, total: vbR2(pos.reduce((a, p) => a + p.total, 0))};
}
async function vbPatch(id, daten){
  const r = await sb(`vereinbarungen?id=eq.${encodeURIComponent(id)}`, {method: 'PATCH', headers: {Prefer: 'return=representation'}, body: JSON.stringify(daten)});
  if (!r?.length) throw new Error('Keine Berechtigung für diese Änderung');
  return r;
}
const vbFehler = e => hinweis('Nicht möglich: ' + e.message);

/* Personen der Saison im gewählten Bereich, mit Zuordnungen und ohne Vereinbarung */
const vbOhne = s => [...new Set(s.zuordnungen.filter(z => z.personId && scOk(z.teamId)).map(z => z.personId))].filter(pid => idx.p[pid] && vbZuordnungen(s, pid).length && !vbAktuell(s.id, pid));

V.vereinbarungen = () => {
  const s = S(), top = pageTop('Funktionsvereinbarungen', true, false, scSel());
  if (src?.kind !== 'sb') return top + '<div class="card"><p class="muted">Funktionsvereinbarungen gibt es nur mit der Online-Datenbank.</p></div>';
  if (!vbBereit()) return top + '<div class="card"><p class="muted">Lade …</p></div>';
  if (ui.vb.err === 'fehlt') return top + '<div class="notice warn">Die Funktionsvereinbarungen sind noch nicht eingerichtet: Der Admin muss einmal das SQL «vereinbarungen.sql» im Supabase SQL Editor ausführen.</div>';
  if (ui.vb.err) return top + `<div class="notice warn">Laden nicht möglich: ${esc(ui.vb.err)}</div>`;
  fbBereit();
  const alle = [...new Set(ui.vb.l.filter(v => v.saisonId === s.id).map(v => v.personId))].map(pid => vbAktuell(s.id, pid)).filter(v => v && (v.positionen || []).some(p => scOk(p.teamId)));
  const n = st => alle.filter(v => v.status === st).length, ohne = vbOhne(s), darf = vbDarf();
  const fil = ui.vbFil || '', l = alle.filter(v => !fil || v.status === fil).sort((a, b) => pnameRev(idx.p[a.personId] || {}).localeCompare(pnameRev(idx.p[b.personId] || {}), 'de'));
  const lange = v => v.status === 'versandt' && v.versandtAm && Date.now() - new Date(v.versandtAm) > 14 * 864e5;
  const kpi = (t, w, sub, cls = '') => `<div class="kpi"><div class="l">${t}</div><div class="v ${cls}">${w}</div><div class="s">${sub}</div></div>`;
  const kpis = `<div class="kpis">${kpi('Angenommen', `${n('angenommen')} von ${alle.length}`, alle.length ? Math.round(n('angenommen') / alle.length * 100) + ' %' : 'noch keine')}${kpi('Versandt, offen', n('versandt'), `${alle.filter(lange).length} seit über 14 Tagen`)}${kpi('Frage offen', n('frage'), 'Bereich klärt', n('frage') ? 'neg' : '')}${kpi('Entwurf / Freigabe', `${n('entwurf')} / ${n('freigabe') + n('freigegeben')}`, 'noch nicht versandt')}</div>`;
  const regel = p => p.art === 'einheiten' ? `${p.einheiten} Einheiten` : p.art === 'einsatz' ? `${p.einsaetze} Einsätze` : 'Pauschal';
  const knopf = (act, id, txt, cls = '') => `<button class="btn sm ${cls}" data-act="${act}" data-id="${esc(id)}">${txt}</button>`;
  const aktionen = v => {
    const k = [knopf('vbPdf', v.id, '📄', '" title="Vereinbarung als PDF')];
    if (!darf) return k.join(' ');
    if (v.status === 'entwurf') k.push(knopf('vbAktualisieren', v.id, '↻', '" title="Beträge neu aus dem Budget übernehmen'), knopf('vbZurFreigabe', v.id, 'Zur Freigabe', 'pri'), knopf('vbLoeschen', v.id, '🗑', '" title="Entwurf löschen'));
    if (v.status === 'freigabe') k.push(vbFreiDarf(v) ? knopf('vbFreigeben', v.id, 'Freigeben', 'pri') : '', knopf('vbZurueck', v.id, 'Zurück', '" title="Zurück auf Entwurf'));
    if (v.status === 'freigegeben') k.push(knopf('vbSenden', v.id, '✉ Senden', 'pri'), knopf('vbPapier', v.id, '⬆ Papier'), istVorstand() || istAdmin() || istGS() ? knopf('vbZurueck', v.id, 'Zurück') : '');
    if (v.status === 'versandt') k.push(knopf('vbSenden', v.id, 'Erinnern'), knopf('vbPapier', v.id, '⬆ Papier'));
    if (v.status === 'frage') k.push(knopf('vbKlaeren', v.id, 'Klären', 'pri'));
    if (v.papier) k.push(knopf('vbPapierZeigen', v.id, '🖹 Papier'));
    return k.join(' ');
  };
  const zusatz = v => v.status === 'angenommen' ? (v.papier ? `Papier ${vbDat(v.papierAm)}` : vbDat(v.antwortAm)) : v.status === 'versandt' ? `${lange(v) ? '<b class="neg">' : ''}vor ${Math.max(0, Math.floor((Date.now() - new Date(v.versandtAm)) / 864e5))} Tagen${lange(v) ? '</b>' : ''}` : v.status === 'freigabe' ? esc(v.bestaetigtName || vbWer(v.bestaetigtVon)) : v.status === 'freigegeben' ? esc(v.freigabeName || vbWer(v.freigabeVon)) : '';
  const zeile = v => `<tr><td>${esc(pname(idx.p[v.personId]) || v.personId)}</td><td>${(v.positionen || []).map(p => `${esc(p.funktion)} · ${esc(p.team)}`).join('<br>')}</td>
    <td>${(v.positionen || []).map(p => `<span class="tag ${ARTtag[p.art] || ''}">${esc(regel(p))}</span>`).join('<br>')}</td><td class="n">CHF ${chf0(v.total)}</td>
    <td><span class="tag ${VB_ST[v.status]?.[1] || ''}">${VB_ST[v.status]?.[0] || esc(v.status)}</span>${v.version > 1 ? ` <span class="muted">v${esc(v.version)}</span>` : ''}<div class="muted" style="font-size:12px">${zusatz(v)}</div></td><td><div style="display:flex;gap:4px;justify-content:flex-end;white-space:nowrap">${aktionen(v)}</div></td></tr>`;
  const fragen = alle.filter(v => v.status === 'frage').map(v => `<div class="card blk"><div class="blkh"><div><b>❓ Frage von ${esc(pname(idx.p[v.personId]))}</b><div class="muted">${(v.positionen || []).map(p => esc(`${p.funktion} · ${p.team}`)).join(', ')} · ${esc(vbZeit(v.antwortAm))}</div></div></div>
    <p style="margin:8px 0;white-space:pre-wrap">«${esc(v.frage)}»</p>${darf ? `<div class="toolbar">${knopf('vbKlaeren', v.id, 'Klären', 'pri')}<span class="hint">Antworten oder neue Version erstellen. Die neue Version geht wieder zur Freigabe und neu an die Person.</span></div>` : ''}</div>`).join('');
  const entw = alle.filter(v => v.status === 'entwurf').length;
  return top + kpis + fragen + `<div class="card"><div class="toolbar" style="margin-bottom:10px"><b>Funktionsvereinbarungen ${esc(s.name)}</b><span class="sp"></span>
    <select data-act="vbFil" style="font-size:16px"><option value="">Alle Status</option>${Object.entries(VB_ST).filter(([k]) => k !== 'ersetzt').map(([k, [t]]) => `<option value="${k}" ${fil === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
    ${darf ? `<button class="btn sm" data-act="vbErstellen" ${ohne.length ? '' : 'disabled'} title="Für alle Personen mit Zuordnung in dieser Saison einen Entwurf erstellen">＋ Aus Zuordnungen erstellen (${ohne.length})</button><button class="btn sm pri" data-act="vbAlleZurFreigabe" ${entw ? '' : 'disabled'}>Freigabe anfragen (${entw})</button>` : ''}</div>
    ${l.length ? `<div class="tw" style="max-height:none"><table class="vbtab"><thead><tr><th>Person</th><th>Funktion · Team</th><th>Abrechnung</th><th class="n">Vereinbart</th><th>Status</th><th></th></tr></thead><tbody>${l.map(zeile).join('')}</tbody></table></div>`
      : `<p class="muted">${alle.length ? 'Keine Vereinbarung mit diesem Status.' : 'Noch keine Vereinbarungen in dieser Saison. «＋ Aus Zuordnungen erstellen» legt pro Person einen Entwurf an, mit den Beträgen aus dem Budget.'}</p>`}
    <p class="hint" style="margin-bottom:0">Ablauf: Entwurf (Bereich) → Freigabe (ein Vorstandsmitglied, nicht die eigene) → Versand per Mail → Person nimmt in der App an oder meldet eine Frage. Ohne Login: unterschriebenes Papier mit «⬆ Papier» hochladen. Beträge kommen aus dem Budget, Einheiten je hälftig H1/H2.</p></div>`;
};

async function vbErstellen(){
  const s = S(), ohne = vbOhne(s); if (!ohne.length) return;
  if (!await frage(`Für ${ohne.length} ${ohne.length === 1 ? 'Person' : 'Personen'} einen Entwurf der Vereinbarung ${s.name} erstellen? Die Beträge kommen aus dem Budget.`, 'Erstellen')) return;
  try { const r = await sb('vereinbarungen', {method: 'POST', headers: {Prefer: 'return=representation'}, body: JSON.stringify(ohne.map(pid => vbNeu(s, pid)))}); toast(`${r.length} Entwürfe erstellt`); await vbNachher(r); }
  catch(e){ vbFehler(e); }
}
async function vbAktualisieren(id){
  const v = vbFind(id), s = D.saisons.find(x => x.id === v?.saisonId); if (!v || !s) return;
  const n = vbNeu(s, v.personId, v.version);
  try { await vbNachher(await vbPatch(id, {positionen: n.positionen, total: n.total})); toast('Beträge aus dem Budget übernommen'); } catch(e){ vbFehler(e); }
}
async function vbZurFreigabe(id){ try { await vbNachher(await vbPatch(id, {status: 'freigabe', bestaetigtAm: new Date().toISOString(), bestaetigtVon: src.user, bestaetigtName: vbIch()})); toast('Wartet jetzt auf die Freigabe durch den Vorstand'); } catch(e){ vbFehler(e); } }
async function vbAlleZurFreigabe(){
  const s = S(), l = ui.vb.l.filter(v => v.saisonId === s.id && v.status === 'entwurf' && (v.positionen || []).some(p => scOk(p.teamId)));
  if (!l.length || !await frage(`${l.length} ${l.length === 1 ? 'Entwurf' : 'Entwürfe'} bestätigen und dem Vorstand zur Freigabe geben?`, 'Zur Freigabe')) return;
  const ok = []; for (const v of l) { try { ok.push(...await vbPatch(v.id, {status: 'freigabe', bestaetigtAm: new Date().toISOString(), bestaetigtVon: src.user, bestaetigtName: vbIch()})); } catch(e){ toast(`${pname(idx.p[v.personId])}: ${e.message}`); } }
  await vbNachher(ok); toast(`${ok.length} zur Freigabe`);
}
async function vbFreigeben(id){
  const v = vbFind(id); if (!v) return;
  if (!await frage(`Vereinbarung von ${pname(idx.p[v.personId])} über CHF ${chf0(v.total)} freigeben? Du zeichnest damit für den Verein.`, 'Freigeben')) return;
  try { await vbNachher(await vbPatch(id, {status: 'freigegeben', freigabeAm: new Date().toISOString(), freigabeVon: src.user, freigabeName: vbIch()})); }
  catch(e){ return vbFehler(e); }
  if (await frage(`Freigegeben. Jetzt per Mail an ${pname(idx.p[v.personId])} senden?`, '✉ Senden')) vbSenden(id);
}
async function vbZurueck(id){
  const v = vbFind(id); if (!v || !await frage(`Vereinbarung von ${pname(idx.p[v.personId])} zurück auf Entwurf setzen?`, 'Zurück')) return;
  try { await vbNachher(await vbPatch(id, {status: 'entwurf', bestaetigtAm: null, bestaetigtVon: null, bestaetigtName: null, freigabeAm: null, freigabeVon: null, freigabeName: null})); } catch(e){ vbFehler(e); }
}
async function vbLoeschen(id){
  const v = vbFind(id); if (!v || !await frage(`Entwurf für ${pname(idx.p[v.personId])} löschen?`, 'Löschen', true)) return;
  try { await sb(`vereinbarungen?id=eq.${encodeURIComponent(id)}`, {method: 'DELETE'}); ui.vb.l = ui.vb.l.filter(x => x.id !== id); await vbNachher([]); toast('Entwurf gelöscht'); } catch(e){ vbFehler(e); }
}
async function vbSenden(id){
  const v = vbFind(id); if (!v) return; const erinnern = v.status === 'versandt';
  toast(erinnern ? 'Sende Erinnerung …' : 'Sende …');
  const j = await mailSenden('vereinbarung', {id, absender: vbIch()});
  if (!j.ok) return hinweis(/Unbekannte Mailart/.test(j.error || '') ? 'Der Mailversand für Vereinbarungen ist noch nicht eingerichtet (Edge Function «mail» neu bereitstellen).' : 'Mail nicht verschickt: ' + j.error);
  if (j.uebersprungen) return toast('Heute schon erinnert');
  toast(erinnern ? 'Erinnerung verschickt' : `Vereinbarung an ${pname(idx.p[v.personId])} verschickt`);
  if (!erinnern) { ui.vb.ver = null; vbLaden(); }
}
function vbPapier(id){
  const v = vbFind(id); if (!v) return;
  dialog(`Unterschriebenes Papier: ${pname(idx.p[v.personId])}`, `<p class="hint" style="margin:0 0 10px">Für Personen ohne Login oder Minderjährige (Unterschrift der Eltern). Die Vereinbarung gilt danach als angenommen. PDF oder Foto, höchstens 10 MB.</p>
    <label class="full">Datei<input type="file" id="vbDatei" accept="application/pdf,image/jpeg,image/png,image/heic,image/webp"></label>`,
    `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Hochladen</button>`, async () => {
      const f = $('#vbDatei')?.files?.[0]; if (!f) return toast('Keine Datei gewählt');
      if (f.size > 10485760) return hinweis('Die Datei ist grösser als 10 MB.');
      const ext = (f.name.match(/\.([a-z0-9]+)$/i) || [, 'pdf'])[1].toLowerCase(), path = `${v.saisonId}/${v.personId}/${v.id}_${Date.now()}.${ext}`;
      try { toast('Lade hoch …'); await sbStorage('POST', `object/vereinbarungen/${path}`, f, {'Content-Type': f.type || 'application/octet-stream', 'x-upsert': 'true'});
        await vbNachher(await vbPatch(id, {status: 'angenommen', papier: path, papierAm: new Date().toISOString()})); toast('Papier gespeichert, Vereinbarung angenommen'); }
      catch(e){ vbFehler(e); }
    });
}
async function vbPapierZeigen(id){
  const v = vbFind(id); if (!v?.papier) return;
  try { const j = await sbStorage('POST', `object/sign/vereinbarungen/${v.papier}`, JSON.stringify({expiresIn: 600}), {'Content-Type': 'application/json'}); window.open(sbCfg().url + '/storage/v1' + j.signedURL, '_blank', 'noopener'); }
  catch(e){ toast('Papier konnte nicht geöffnet werden: ' + e.message); }
}
function vbKlaeren(id){
  const v = vbFind(id); if (!v) return;
  dialog(`Frage von ${pname(idx.p[v.personId])}`, `<p style="white-space:pre-wrap;margin:0 0 10px">«${esc(v.frage)}»</p><p class="hint" style="margin:0 0 10px">${esc(vbZeit(v.antwortAm))} · Vereinbarung ${esc(v.nr)}, Version ${esc(v.version)}</p>
    <label class="full">Antwort an die Person <span class="hint">(erscheint in der App bei der Vereinbarung)</span><textarea name="antwort" style="min-height:70px">${esc(v.antwort || '')}</textarea></label>
    <p class="hint">«Neue Version erstellen»: Passe zuerst das Budget an (z. B. Einheiten), dann übernimmt die neue Version die Beträge. Sie geht wieder zur Freigabe. «Ohne Änderung»: Die Person sieht deine Antwort und kann annehmen.</p>`,
    `<button class="btn" value="cancel" formnovalidate style="margin-right:auto">Abbrechen</button><button class="btn" value="gleich">Ohne Änderung</button><button class="btn pri" value="neu">Neue Version erstellen</button>`, async (rv, f) => {
      const antwort = String(f.antwort || '').trim() || null, s = D.saisons.find(x => x.id === v.saisonId);
      try {
        if (rv === 'gleich') { if (!antwort) return hinweis('Bitte eine Antwort schreiben.'); await vbNachher(await vbPatch(id, {status: 'versandt', antwort})); toast('Antwort gespeichert'); return; }
        if (!s) return hinweis('Saison nicht gefunden');
        const alt = await vbPatch(id, {status: 'ersetzt', antwort}), neu = await sb('vereinbarungen', {method: 'POST', headers: {Prefer: 'return=representation'}, body: JSON.stringify(vbNeu(s, v.personId, v.version + 1))});
        await vbNachher([...alt, ...neu]); toast(`Version ${v.version + 1} als Entwurf erstellt`);
      } catch(e){ vbFehler(e); }
    });
}

/* PDF: Vereinbarung mit Anhang Funktionsbeschriebe (Version wie beim Erstellen) */
function vbPdfHTML(v){
  const p = idx.p[v.personId] || {}, s = D.saisons.find(x => x.id === v.saisonId), sn = s?.name || fbSK(v.saisonId), pos = v.positionen || [];
  const jahr = +String(v.saisonId).slice(0, 4) || new Date().getFullYear();
  const regel = x => x.art === 'einheiten' ? `CHF ${chf(x.ansatz)} pro Einheit<div class="vsm">${esc(x.formel || '')} · Richtwert ${chf0(x.einheiten)} Einheiten, je hälftig pro Halbjahr</div>`
    : x.art === 'einsatz' ? `CHF ${chf(x.ansatz)} pro Einsatz<div class="vsm">Richtwert ${chf0(x.einsaetze)} Einsätze${x.bonusAb ? ` · Pauschale CHF ${chf0(x.bonus)} ab ${x.bonusAb} Einsätzen` : ''}</div>` : 'Pauschale pro Halbjahr';
  const ca = x => x.art === 'pauschal' ? '' : '<sup>*</sup>';
  const h1 = pos.reduce((a, x) => a + num(x.h1), 0), h2 = pos.reduce((a, x) => a + num(x.h2), 0);
  const sp = [...new Set(pos.map(x => num(x.spesenanteil)))].filter(n => n > 0);
  const st = VB_ST[v.status]?.[0].replace(/^[^A-Za-zÄÖÜäöü]+/, '') || v.status;
  const person = v.status === 'angenommen' ? (v.papier ? `<b>✓ Unterschriebenes Papier</b><br><span class="vmu">hochgeladen am ${esc(vbDat(v.papierAm))}</span>`
      : `<b>✓ Einverstanden</b><br><span class="vmu">in FCF Staff am ${esc(vbZeit(v.antwortAm))}<br>Login ${esc(v.antwortVon || '')}</span><div class="vsm">Die Zustimmung in der App ersetzt die Unterschrift.</div>`)
    : `<div style="height:12mm;border-bottom:1px solid #999"></div><span class="vmu">Ort, Datum, Unterschrift${pos.some(x => x.funktionId === 'MINI') ? ' (bei Minderjährigen auch die Eltern)' : ''}</span>`;
  const anhang = [...new Map(pos.map(x => [x.funktionId, x])).values()].map(x => { const b = (ui.fb?.l || []).find(b => b.funktionId === x.funktionId && b.version === x.beschrieb) || fbAkt(x.funktionId, v.saisonId); return b ? fbBlock(idx.f[x.funktionId] || {name: x.funktion}, b) : ''; }).filter(Boolean);
  return `<div class="printlist vspdf"><div class="vkopf"><img src="logo.png" class="vlogo"><div class="vt"><h2><span class="vd">Funktionsvereinbarung</span><span class="vf">${esc(/saison/i.test(sn) ? sn : 'Saison ' + sn)}</span></h2>
      <div class="vsub">1.7.${jahr} bis 30.6.${jahr + 1} · ${esc(D.verein?.name || 'FC Frauenfeld')} · ${VB_ADRESSE}</div></div>
      <div class="vqr" style="display:block"><b>Nr. ${esc(v.nr)}</b><br>Version ${esc(v.version)} · erstellt ${esc(vbDat(v.erstelltAm))}<br>Status: ${esc(st)}</div></div>
    <table style="margin-bottom:3mm"><tr><td style="border:none;width:50%"><span class="vlab">Verein</span><br>${esc(D.verein?.name || 'FC Frauenfeld')}<br>vertreten durch den Vorstand<br>${VB_ADRESSE}</td>
      <td style="border:none"><span class="vlab">Funktionär/in</span><br><b>${esc(pname(p) || v.personId)}</b>${p.adresse ? `<br>${esc(p.adresse)}<br>${esc(`${p.plz || ''} ${p.ort || ''}`.trim())}` : ''}</td></tr></table>
    <h3>1. Funktionen und Entschädigung</h3>
    <table><thead><tr><th style="width:22%">Funktion</th><th style="width:27%">Team / Bereich</th><th>Regel</th><th class="n" style="width:21mm">1. HJ</th><th class="n" style="width:21mm">2. HJ</th></tr></thead><tbody>
      ${pos.map(x => `<tr><td>${esc(x.funktion)}${x.rolle && !String(x.funktion).toLowerCase().startsWith(x.rolle.toLowerCase()) ? `<div class="vsm">${esc(x.rolle)}</div>` : ''}</td><td>${esc(x.team)}</td><td>${regel(x)}</td><td class="n">${chf(x.h1)}${ca(x)}</td><td class="n">${chf(x.h2)}${ca(x)}</td></tr>`).join('')}
      <tr class="vtot"><td colspan="3">Total budgetiert: CHF ${chf(num(v.total))} pro Saison</td><td class="n">${chf(h1)}</td><td class="n">${chf(h2)}</td></tr></tbody></table>
    <div class="vfnl">${pos.some(x => x.art !== 'pauschal') ? '<sup>*</sup> Richtwert. Bei Einheiten und Einsätzen ist der Ansatz verbindlich, der Betrag ein Richtwert. Abgerechnet werden die effektiven Einheiten laut NDS von Jugend+Sport bzw. die effektiven Einsätze. ' : ''}Pauschalen sind fix.</div>
    <h3>2. Abrechnung und Auszahlung</h3>
    <div>Abrechnung halbjährlich in FCF Staff, Auszahlung im Dezember und Juni.${sp.length ? ` Davon gelten ${sp.join(' bzw. ')} % als Spesen.` : ''} AHV-Abzug, sobald die Jahresentschädigung über der Freigrenze liegt.<br>Bestätigt durch den Bereich, freigegeben durch den Vorstand. Statt Auszahlung ist ein Ausrüstungsgutschein oder ein Verzicht zugunsten des Vereins möglich.</div>
    <h3>3. Weitere Bestimmungen</h3>
    <div>Aufgaben, Erwartungen und Voraussetzungen stehen im Funktionsbeschrieb im Anhang.<br>Wechsel oder Rücktritt während der Saison: Abrechnung bis zum letzten Einsatz, Pauschalen anteilig nach Monaten. Änderungen nur mit neuer Version dieser Vereinbarung.<br>Es gelten der Ehrenkodex des ${esc(D.verein?.name || 'FC Frauenfeld')} und die Datenschutzerklärung.${vbBudgets(pos).length ? '<br>Das Entschädigungs- und Spesenreglement für Trainer und das Teambudget im Anhang sind Bestandteil dieser Vereinbarung.' : ''}</div>
    <h3>4. Zeichnung und Zustimmung</h3>
    <table><tr><td style="border:none;width:50%;vertical-align:top"><span class="vlab">Für den Verein</span><br>
      ${v.bestaetigtAm ? `Bestätigt durch den Bereich:<br><b>${esc(v.bestaetigtName || vbWer(v.bestaetigtVon))}</b>, ${esc(vbDat(v.bestaetigtAm))}<br>` : '<span class="vmu">Noch nicht bestätigt</span><br>'}
      ${v.freigabeAm ? `Gezeichnet durch den Vorstand:<br><b>${esc(v.freigabeName || vbWer(v.freigabeVon))}</b>, ${esc(vbDat(v.freigabeAm))}` : '<span class="vmu">Noch nicht freigegeben</span>'}</td>
      <td style="border:none;vertical-align:top"><span class="vlab">Funktionär/in</span><br>${person}</td></tr></table>
    <div class="vfnl">Frage zur Vereinbarung? In FCF Staff unter «Meine Entschädigung › Dokumente» auf «Frage melden» tippen, mit der Nr. ${esc(v.nr)}.</div>
    ${anhang.length ? `</div><div class="printlist vspdf" style="break-before:page"><div class="vkopf"><img src="logo.png" class="vlogo"><div class="vt"><h2><span class="vd">Anhang</span><span class="vf">Funktionsbeschriebe</span></h2><div class="vsub">zur Vereinbarung ${esc(v.nr)} · ${esc(pname(p))}</div></div></div>${anhang.join('')}` : ''}${vbBudgets(pos).length ? `</div><div class="printlist vspdf" style="break-before:page"><div class="vkopf"><img src="logo.png" class="vlogo"><div class="vt"><h2><span class="vd">Anhang</span><span class="vf">Teambudget</span></h2><div class="vsub">zur Vereinbarung ${esc(v.nr)} · ${esc(pname(p))}</div></div></div>${vbBudgets(pos).map(vbBudgetHTML).join('')}` : ''}</div>`;
}
async function vbPdf(id){
  const v = vbFind(id) || ui.vbMein?.find(x => x.id === id); if (!v) return;
  if (!ui.fb?.l) await fbLaden();
  pdfZeigen(vbPdfHTML(v), `Funktionsvereinbarung_${zipTeil(zipPName(idx.p[v.personId]) || v.personId)}_${v.saisonId}_v${v.version}`);
}

/* Meine Dokumente: eigene Vereinbarung (neueste Saison, neueste Version) */
function vbMeine(){
  const pid = src?.personId; if (!pid || !vbBereit()) return null;
  const l = ui.vb.l.filter(v => v.personId === pid && ['versandt', 'angenommen', 'frage'].includes(v.status)).sort((a, b) => String(b.saisonId).localeCompare(String(a.saisonId)) || b.version - a.version);
  return l[0] || null;
}
function vbMeineKarte(){
  const v = vbMeine(); if (!v) return '';
  const s = D.saisons.find(x => x.id === v.saisonId), sn = s?.name || fbSK(v.saisonId), pos = v.positionen || [];
  const offen = v.status === 'versandt', frist = v.versandtAm ? vbDat(new Date(new Date(v.versandtAm).getTime() + 14 * 864e5)) : '';
  const regel = x => x.art === 'einheiten' ? `pro Einheit, ${chf0(x.einheiten)} Einheiten (${(x.einheiten / 2).toLocaleString('de-CH')} pro Halbjahr)` : x.art === 'einsatz' ? `pro Einsatz, ${chf0(x.einsaetze)} Einsätze` : 'Pauschale pro Halbjahr';
  const zeilen = pos.map(x => `<span class="muted">Funktion</span><span><b>${esc(x.funktion)}</b> · ${esc(x.team)}</span><span class="muted">Abrechnung</span><span>${esc(regel(x))}</span>`).join('');
  return `<div class="card" ${offen ? 'style="border:2px solid var(--accent)"' : ''}><h2>✍ Meine Vereinbarung ${esc(sn)} <small>${offen ? `bitte bis ${frist} bestätigen` : v.status === 'frage' ? 'deine Frage ist beim Bereich' : `angenommen am ${esc(vbDat(v.antwortAm || v.papierAm))}`}</small></h2>
    <div class="vbgrid">${zeilen}<span class="muted">Entschädigung</span><span><b>CHF ${chf0(v.total)}</b> brutto pro Saison${pos.some(x => x.art !== 'pauschal') ? ' (Richtwert)' : ''}</span>${vbBudgets(pos).map(x => `<span class="muted">Teambudget</span><span>${esc(x.team)}: Teamkasse CHF ${chf0(x.teambudget.teamkasse)}${num(x.teambudget.tenue) ? `, Wäsche ${x.teambudget.pauschal ? '' : 'höchstens '}CHF ${chf0(x.teambudget.tenue)}` : ''}</span>`).join('')}
      ${v.freigabeAm ? `<span class="muted">Freigegeben</span><span>${esc(v.freigabeName || vbWer(v.freigabeVon))} (Vorstand), ${esc(vbDat(v.freigabeAm))}</span>` : ''}
      ${v.antwort ? `<span class="muted">Antwort</span><span style="white-space:pre-wrap">${esc(v.antwort)}</span>` : ''}</div>
    ${vbBudgets(pos).length && regl('trainer', v.saisonId) ? `<div class="notice" style="margin:14px 0 10px"><b>Bestandteil dieser Vereinbarung</b>${offen ? '<br>Bitte lies das Reglement, bevor du annimmst.' : ''}<br>${reglLink(regl('trainer', v.saisonId), `📄 Reglement lesen${regl('trainer', v.saisonId).entwurf ? ' (Entwurf)' : ''}`, ' class="btn" style="display:inline-block;margin-top:8px;text-decoration:none;color:var(--text)"')}</div>` : ''}
    <div class="toolbar"><button class="btn" data-act="vbPdf" data-id="${esc(v.id)}">📄 PDF</button><span class="sp"></span>${offen ? `<button class="btn" data-act="vbFrage" data-id="${esc(v.id)}">❓ Frage melden</button><button class="btn pri" data-act="vbJa" data-id="${esc(v.id)}">✓ Einverstanden</button>` : ''}</div>
    <p class="hint" style="margin-bottom:0">${offen ? 'Mit «Einverstanden» bestätigst du die Vereinbarung. Name, Datum und Zeit werden gespeichert und erscheinen auf dem PDF.' : v.status === 'frage' ? `Deine Frage: «${esc(v.frage)}». Du bekommst eine Antwort oder eine neue Version.` : 'Danke! Das PDF kannst du jederzeit speichern.'}</p></div>`;
}
async function vbJa(id){
  const v = vbFind(id); if (!v || !await frage(`Vereinbarung ${v.nr} (CHF ${chf0(v.total)} pro Saison) annehmen?`, '✓ Einverstanden')) return;
  try { await vbNachher(await vbPatch(id, {status: 'angenommen', antwortAm: new Date().toISOString(), antwortVon: src.user})); toast('Danke, Vereinbarung angenommen'); } catch(e){ vbFehler(e); }
}
function vbFrage(id){
  const v = vbFind(id); if (!v) return;
  dialog('Frage zur Vereinbarung', `<p class="hint" style="margin:0 0 10px">Deine Frage geht an den zuständigen Bereich. Er antwortet dir oder schickt dir eine neue Version.</p><label class="full">Was stimmt nicht oder ist unklar?<textarea name="frage" style="min-height:90px;font-size:16px" required></textarea></label>`,
    `<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Frage senden</button>`, async (rv, f) => {
      const t = String(f.frage || '').trim(); if (t.length < 3) return hinweis('Bitte die Frage kurz beschreiben.');
      try { await vbNachher(await vbPatch(id, {status: 'frage', frage: t, antwortAm: new Date().toISOString(), antwortVon: src.user})); }
      catch(e){ return vbFehler(e); }
      const j = await mailSenden('vereinbarung_frage', {id}); toast(j.ok ? 'Frage gesendet' : 'Frage gespeichert, die Mail an den Bereich ging nicht raus');
    });
}

function saisonEdit(id){
  const s = D.saisons.find(x => x.id === id);
  dialog('Saison bearbeiten', `<div class="form">${ff('name', 'Name', s.name, 'text', 'w2')}${fs('status', 'Status', s.status, ['planung', 'laufend', 'abgeschlossen'])}<label class="full">Notiz<textarea name="notiz">${esc(s.notiz)}</textarea></label></div>`,
    `<button class="btn" value="del" formnovalidate style="margin-right:auto">Saison löschen</button><button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`,
    async (rv, f) => {
      if (rv === 'del') { if (D.saisons.length < 2) { hinweis('Mindestens eine Saison muss bleiben.'); return; } if (!await frage(`${s.name} mit allen Zuordnungen, Erfassungen und Belegen löschen?`)) return; D.saisons = D.saisons.filter(x => x !== s); migrate(); }
      else Object.assign(s, f);
      persist(); render();
    });
}
function saisonNeu(){
  const last = D.saisons[D.saisons.length - 1]; const y = parseInt(last.id) + 1 || new Date().getFullYear();
  const nid = `${y}-${String(y + 1).slice(2)}`;
  dialog('Neue Saison', `<div class="form">${ff('id', 'ID', nid)}${ff('name', 'Name', `Saison ${y}/${String(y + 1).slice(2)}`)}
    ${fs('von', 'Vorlage', last.id, [['', 'leer starten']].concat(D.saisons.map(s => [s.id, s.name])))}
    <label>Übernehmen<select name="was"><option value="beides">Zuordnungen und Teambudget</option><option value="zu">nur Zuordnungen</option><option value="tb">nur Teambudget</option></select></label>
    <p class="hint full">Erfassungen und Belege werden nie kopiert. Inaktive Personen und Teams werden ausgelassen.</p></div>`, null,
    async (rv, f) => {
      if (D.saisons.some(s => s.id === f.id)) { hinweis('Saison existiert schon'); return; }
      const v = D.saisons.find(s => s.id === f.von);
      const n = {id: f.id, name: f.name, status: 'planung', teamBudget: {}, teamEckdaten: {}, zuordnungen: [], erfassung: {H1: {}, H2: {}}, belege: {H1: {}, H2: {}}, notiz: v ? `Vorlage: ${v.name}` : ''};
      if (v && f.was !== 'tb') n.zuordnungen = v.zuordnungen.filter(z => idx.t[z.teamId]?.aktiv !== false && (!z.personId || idx.p[z.personId]?.aktiv !== false)).map(z => ({...z, id: uid('z')}));
      if (v && f.was !== 'zu') { n.teamBudget = JSON.parse(JSON.stringify(v.teamBudget)); n.teamEckdaten = JSON.parse(JSON.stringify(v.teamEckdaten)); }
      D.saisons.push(n); D.saisons.sort((a, b) => a.id.localeCompare(b.id)); ui.saison = n.id; persist(); render(); toast(n.name + ' angelegt');
    });
}
