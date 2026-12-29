"use strict";
/* Patronate: Spieler/innen-Patronate für die Vereins-Webseite. Tabelle patronate + öffentlicher Bucket patronate (supabase/patronate.sql).
   Direkt über REST gelesen und geschrieben (wie Defekte). Die Webseite (Holdsport) lädt die sichtbaren Einträge öffentlich über patronate-widget.js.
   Bearbeiten: Leitung (Admin, Sportchef) oder Person mit Zuordnung im Team SPONSORING, auch aus dem Vorstand. */
const PT_POS = ['Tor', 'Verteidigung', 'Mittelfeld', 'Sturm', 'Staff'];
const PT_BUCKET = 'patronate';
const ptImTeam = () => !!src?.personId && D.saisons.some(s => s.zuordnungen.some(z => z.teamId === 'SPONSORING' && z.personId === src.personId));
const ptChef = () => spLeitung() || ptImTeam();
/* Vorstand nur mit Zuordnung im Team SPONSORING, gleich wie ist_sponsoring() in der Datenbank */
const ptDarf = () => src?.kind === 'sb' && !src?.vorschau && (!istVorstand() || ptImTeam()) && (rolle() === 'admin' || rolle() === 'sportchef' || istGS() || ptChef());
const ptBild = p => /^https:\/\//i.test(p || '') ? p : p ? `${sbCfg().url}/storage/v1/object/public/${PT_BUCKET}/${String(p).split('/').map(encodeURIComponent).join('/')}` : '';
const ptSlug = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ptIni = s => String(s || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
async function ptLaden(){
  const pt = ui.pt ||= {}; if (pt.laden) return; pt.laden = true;
  try { pt.l = await sb('patronate?select=*&order=pos.asc.nullslast,name.asc&limit=2000'); pt.err = ''; } catch(e){ pt.l = []; pt.err = e.status === 404 || /schema cache|does not exist/i.test(e.message) ? 'fehlt' : e.message; }
  pt.laden = false; if (ui.view === 'patronate') render();
}
const ptTeams = () => { const l = ui.pt?.l || [], ids = [...new Set(['DAMEN1', 'H1', ...l.map(p => p.teamId)])].filter(id => idx.t[id] || l.some(p => p.teamId === id)); return ids; };
function ptKarte(p, darf){
  const frei = !p.patron;
  return `<div class="ptk${p.sichtbar ? '' : ' aus'}${frei ? ' frei' : ''}">
    <div class="ptf">${p.foto ? `<img src="${esc(ptBild(p.foto))}" alt="" loading="lazy">` : `<span>${esc(ptIni(p.name))}</span>`}${p.nummer ? `<b>${esc(p.nummer)}</b>` : ''}</div>
    <div class="pth"><div>${esc(p.name)}</div><small>${esc(p.position || '')}</small></div>
    <div class="ptb"><small>Patronat</small>${frei ? '<div class="muted">Noch frei</div>' : `<div class="ptl">${p.logo ? `<img src="${esc(ptBild(p.logo))}" alt="" loading="lazy">` : `<i>${esc(ptIni(p.patron))}</i>`}</div><div class="ptn">${esc(p.patron)}</div>`}
      ${p.sichtbar ? '' : '<span class="tag">ausgeblendet</span>'}
      ${darf ? `<button class="btn sm" data-act="ptEdit" data-id="${esc(p.id)}">✎ Bearbeiten</button>` : ''}</div></div>`;
}
V.patronate = () => {
  const pt = ui.pt ||= {}; if (src?.kind !== 'sb') return pageTop('Patronate', false) + '<div class="card empty">Nur mit Anmeldung.</div>';
  if (!pt.l) { setTimeout(ptLaden, 0); return pageTop('Patronate', false) + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (pt.err === 'fehlt') return pageTop('Patronate', false) + '<div class="notice warn">Patronate sind noch nicht eingerichtet: Der Admin muss einmal das SQL «patronate.sql» im Supabase SQL Editor ausführen.</div>';
  if (pt.err) return pageTop('Patronate', false) + `<div class="notice warn">Fehler beim Laden: ${esc(pt.err)}</div>`;
  const teams = ptTeams(), t = teams.includes(ui.ptTeam) ? ui.ptTeam : teams[0] || 'DAMEN1', darf = ptDarf(), adm = darf && (istAdmin() || istGS());
  const l = pt.l.filter(p => p.teamId === t), n = l.filter(p => p.patron).length;
  return pageTop('Patronate', false) + `<div class="toolbar" style="margin-bottom:12px;flex-wrap:wrap">
      <div class="seg etabs">${teams.map(id => `<button class="${id === t ? 'on' : ''}" data-act="ptTeam" data-id="${esc(id)}">${esc(tname(id))} (${pt.l.filter(p => p.teamId === id).length})</button>`).join('')}</div>
      <span class="sp"></span><button class="btn" data-act="ptNeuLaden">↻ Neu laden</button>
      ${darf ? `${adm ? `<button class="btn" data-act="ptCode" data-id="${esc(t)}">⧉ Code für Webseite</button>` : ''}<button class="btn pri" data-act="ptNeu" data-id="${esc(t)}">+ Karte</button>` : ''}</div>
    <p class="hint" style="margin-top:0">${l.length} Karten, ${n} mit Patron, ${l.length - n} noch frei. Änderungen erscheinen sofort auf der Webseite (nur sichtbare Karten).${darf ? ' Reihenfolge: Feld «Reihenfolge» in der Karte.' : ''}</p>
    <div class="ptgrid">${l.map(p => ptKarte(p, darf)).join('') || '<div class="card empty">Noch keine Karten für dieses Team.</div>'}</div>
    ${adm ? `<div class="card" style="margin-top:16px"><b>Aus Ordner übernehmen</b><p class="hint" style="margin:4px 0 8px">Ordner «Patronate» (Nextcloud) wählen: pro Team ein Ordner (Frauen → Frauen 2. Liga, Herren → 1. Mannschaft Herren), darin pro Person ein Ordner mit spieler.md, foto.* und logo.*. Vorhandene Karten mit gleichem Namen werden aktualisiert.</p>
      <label class="btn" style="cursor:pointer">📁 Ordner wählen<input type="file" webkitdirectory multiple style="display:none" onchange="ptImport(this)"></label> <span id="ptImpStatus" class="hint"></span></div>` : ''}`;
};
function ptBlob(file, max, png){
  return new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => { const f = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
      const g = c.getContext('2d'); if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => b ? res(b) : rej(new Error('Bild nicht lesbar')), png ? 'image/png' : 'image/jpeg', 0.85); };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Bild nicht lesbar')); }; img.src = u; });
}
async function ptHochladen(p, art, file){
  const blob = await ptBlob(file, art === 'foto' ? 900 : 600, art === 'logo'), pfad = `${p.teamId}/${p.id}-${art}-${Date.now().toString(36)}.${art === 'logo' ? 'png' : 'jpg'}`;
  await sbStorage('POST', `object/${PT_BUCKET}/${pfad}`, blob, {'Content-Type': blob.type, 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000'});
  if (p[art]) sbStorage('DELETE', `object/${PT_BUCKET}/${p[art]}`).catch(() => {});
  return pfad;
}
async function ptSpeichern(p){
  const r = await sb('patronate?on_conflict=id', {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=representation'}, body: JSON.stringify({...p, geaendertAm: new Date().toISOString(), geaendertVon: src.user})});
  if (!r?.length) throw new Error('Keine Berechtigung');
  const l = ui.pt.l, i = l.findIndex(x => x.id === r[0].id); if (i < 0) l.push(r[0]); else l[i] = r[0];
  l.sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9) || a.name.localeCompare(b.name, 'de')); return r[0];
}
function ptDialog(p){
  const neu = !p.id, bildFeld = (art, label) => `<label>${label}${p[art] ? `<span class="hint"> (vorhanden)</span>` : ''}<input type="file" name="${art}Datei" accept="image/*" ${art === 'foto' ? 'capture="environment"' : ''}></label>${p[art] ? `<label class="chk"><input type="checkbox" name="${art}Weg"> ${label} entfernen</label>` : ''}`;
  dialog(neu ? 'Neue Karte' : 'Karte bearbeiten', `<div class="grid2">
    ${ff('name', 'Name', p.name)}${ff('nummer', 'Nummer', p.nummer)}
    <label>Position<select name="position"><option value=""></option>${PT_POS.map(x => `<option ${p.position === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>${ff('pos', 'Reihenfolge', p.pos, 'number')}
    ${ff('patron', 'Patron (leer = noch frei)', p.patron)}${ff('link', 'Webseite des Patrons', p.link, 'url')}
    ${bildFeld('foto', 'Foto')}${bildFeld('logo', 'Logo')}
    <label class="chk"><input type="checkbox" name="sichtbar" ${p.sichtbar !== false ? 'checked' : ''}> Auf der Webseite zeigen</label></div>`,
    `${neu ? '' : '<button class="btn" value="del" formnovalidate style="margin-right:auto">🗑 Löschen</button>'}<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>`);
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const b = e.currentTarget, f = formData(), body = $('#dlgBody');
    if (!f.name.trim()) { toast('Name fehlt'); return; }
    b.disabled = true; b.textContent = 'Speichere …';
    try { const q = {id: p.id || `${p.teamId}-${ptSlug(f.name)}-${Date.now().toString(36)}`, teamId: p.teamId, name: f.name.trim(), nummer: f.nummer.trim() || null, position: f.position || null,
        patron: f.patron.trim() || null, link: f.link.trim() || null, sichtbar: f.sichtbar, pos: f.pos === '' ? null : +f.pos, foto: p.foto || null, logo: p.logo || null};
      for (const art of ['foto', 'logo']) { const inp = body.querySelector(`[name=${art}Datei]`);
        if (inp?.files?.length) q[art] = await ptHochladen({...p, ...q}, art, inp.files[0]);
        else if (f[art + 'Weg']) { if (p[art]) sbStorage('DELETE', `object/${PT_BUCKET}/${p[art]}`).catch(() => {}); q[art] = null; } }
      await ptSpeichern(q); $('#dlg').close('cancel'); render(); toast('Gespeichert, auf der Webseite sofort sichtbar');
    } catch(err){ toast('Nicht gespeichert: ' + err.message); b.disabled = false; b.textContent = 'Speichern'; } };
  const del = $('#dlgFoot [value=del]'); if (del) del.onclick = async e => { e.preventDefault();
    if (!confirm(`Karte «${p.name}» wirklich löschen? Foto und Logo werden auch gelöscht.`)) return;
    try { const r = await sb(`patronate?id=eq.${encodeURIComponent(p.id)}`, {method: 'DELETE', headers: {Prefer: 'return=representation'}}); if (!r?.length) throw new Error('Keine Berechtigung');
      for (const art of ['foto', 'logo']) if (p[art]) sbStorage('DELETE', `object/${PT_BUCKET}/${p[art]}`).catch(() => {});
      ui.pt.l = ui.pt.l.filter(x => x.id !== p.id); $('#dlg').close('cancel'); render(); toast('Gelöscht'); }
    catch(err){ toast('Nicht gelöscht: ' + err.message); } };
}
function ptCode(teamId){
  const url = new URL('patronate-widget.js', location.href.split('?')[0].split('#')[0]).href;
  const code = `<div class="fcf-patronate" data-team="${teamId}" data-kontakt="sponsoring@fcf.ch" data-intro="Herzlichen Dank an alle, die unser Team mit einem Patronat unterstützen."></div>\n<script src="${url}"><\/script>`;
  dialog('Code für die Webseite', `<p style="margin-top:0">Diesen Code einmal in einen Einbettungs-Block der Webseite (Holdsport) einfügen. Er lädt die Karten von <b>${esc(tname(teamId))}</b> immer aktuell aus FCF Staff. Mail-Adresse und Einleitungssatz kann man im Code anpassen.</p>
    <textarea id="ptCodeTxt" rows="5" style="width:100%;font:12px ui-monospace,monospace" readonly>${esc(code)}</textarea>`,
    '<button class="btn" value="cancel">Schliessen</button><button class="btn pri" value="ok">Kopieren</button>');
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); navigator.clipboard?.writeText(code).then(() => toast('Kopiert'), () => { $('#ptCodeTxt').select(); toast('Bitte mit Cmd/Ctrl+C kopieren'); }); };
}
/* Import aus dem Nextcloud-Ordner (Struktur: <Team>/<NN Vorname Nachname>/spieler.md, foto.*, logo.*) */
const PT_ORDNER = {frauen: 'DAMEN1', herren: 'H1'};
async function ptImport(inp){
  const st = t => { const el = $('#ptImpStatus'); if (el) el.textContent = t; };
  const files = [...inp.files], grp = {};
  for (const f of files) { const parts = (f.webkitRelativePath || f.name).split('/'); if (parts.length < 4) continue;
    const team = parts[parts.length - 3], dir = parts[parts.length - 2], name = parts[parts.length - 1];
    if (/^[_.]/.test(dir) || /^[_.]/.test(name)) continue;
    const tid = PT_ORDNER[team.toLowerCase()] || (idx.t[team] ? team : ''); if (!tid) continue;
    (grp[tid + '|' + dir] ||= {tid, dir, files: {}}).files[name.split('.')[0].toLowerCase()] = f; }
  const liste = Object.values(grp).filter(g => g.files.spieler); if (!liste.length) { st('Keine Spielerordner gefunden. Bitte den Ordner «Patronate» wählen.'); inp.value = ''; return; }
  if (!confirm(`${liste.length} Karten aus dem Ordner übernehmen? Vorhandene Karten mit gleichem Namen werden aktualisiert.`)) { inp.value = ''; return; }
  let ok = 0, fehler = [];
  liste.sort((a, b) => a.dir.localeCompare(b.dir, 'de', {numeric: true}));
  const posNr = {};
  for (const g of liste) {
    st(`Übernehme ${ok + fehler.length + 1} von ${liste.length} …`);
    try { const txt = await g.files.spieler.text(), fm = {}; (txt.split('---')[1] || '').split('\n').forEach(z => { const m = z.match(/^(\w+):\s*(.*)$/); if (m) fm[m[1]] = m[2].trim(); });
      const name = fm.name || g.dir.replace(/^\d+\s+/, ''), alt = ui.pt.l.find(x => x.teamId === g.tid && x.name.toLowerCase() === name.toLowerCase());
      posNr[g.tid] = (posNr[g.tid] || 0) + 1;
      const q = {id: alt?.id || `${g.tid}-${ptSlug(name)}`, teamId: g.tid, name, nummer: fm.nummer || null, position: fm.position || null, patron: fm.patron || null, link: fm.link || null,
        sichtbar: (fm.sichtbar || 'ja').toLowerCase() !== 'nein', pos: alt?.pos ?? posNr[g.tid], foto: alt?.foto || null, logo: alt?.logo || null};
      for (const art of ['foto', 'logo']) if (g.files[art]) q[art] = await ptHochladen({...alt, ...q, [art]: alt?.[art]}, art, g.files[art]);
      await ptSpeichern(q); ok++;
    } catch(e){ fehler.push(`${g.dir}: ${e.message}`); }
  }
  inp.value = ''; render(); st(''); toast(`${ok} Karten übernommen${fehler.length ? `, ${fehler.length} Fehler` : ''}`);
  if (fehler.length) dialog('Nicht übernommen', `<ul>${fehler.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`, '<button class="btn pri" value="cancel">OK</button>');
}
const PT_ACTS = {
  ptTeam: id => { ui.ptTeam = id; render(); },
  ptNeuLaden: () => { if (ui.pt) ui.pt.l = null; render(); },
  ptNeu: id => ptDialog({teamId: id, sichtbar: true, pos: (ui.pt.l.filter(p => p.teamId === id).reduce((m, p) => Math.max(m, p.pos || 0), 0) + 1)}),
  ptEdit: id => { const p = ui.pt?.l?.find(x => x.id === id); if (p) ptDialog(p); },
  ptCode: id => ptCode(id),
};
