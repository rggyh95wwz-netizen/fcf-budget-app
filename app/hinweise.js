"use strict";
/* Rückmeldung (Fehler, Vorschlag, Frage) per Mail an die Admins */
const feedbackMoeglich = () => src?.kind === 'sb' && !src.vorschau;
function bildVerkleinern(file, max = 1600){
  return new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => { const f = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.8)); };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Bild nicht lesbar')); }; img.src = u; });
}
function feedbackDialog(art = 'vorschlag'){
  if (!feedbackMoeglich()) return toast('Rückmeldung geht nur, wenn du angemeldet bist');
  const ansicht = (NAV.flatMap(g => g[1]).find(x => x[0] === ui.view) || [ui.view, '', ui.view])[2];
  dialog('Rückmeldung senden', `<div class="form">
    <label class="w2">Was möchtest du melden?<select name="art">${[['fehler', '🐞 Fehler: etwas funktioniert nicht'], ['vorschlag', '💡 Vorschlag: so wäre es besser'], ['frage', '❓ Frage']].map(([k, l]) => `<option value="${k}" ${k === art ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="w2">Beschreibung<textarea name="text" id="fbText" rows="6" maxlength="5000" placeholder="Was hast du gemacht, was ist passiert, was hast du erwartet?" style="font-size:16px"></textarea></label>
    <label class="w2">Bild oder Screenshot (freiwillig)<input type="file" id="fbBild" accept="image/*"></label>
    <p class="hint" style="grid-column:1/-1;margin:0">Geht per Mail an den Admin, zusammen mit deinem Namen, der Ansicht «${esc(ansicht)}» und dem Gerät. Bitte keine IBAN oder Passwörter hineinschreiben.</p></div>`,
    `<button class="btn" value="cancel">Abbrechen</button><button class="btn pri" value="ok">Senden</button>`, () => {});
  $('#dlgFoot .pri').onclick = async e => {
    e.preventDefault(); const b = e.currentTarget, text = $('#fbText').value.trim(), artW = $('#dlgBody [name=art]').value;
    if (text.length < 3) { $('#fbText').focus(); return toast('Bitte kurz beschreiben'); }
    b.disabled = true; b.textContent = 'Sende …';
    try {
      const f = $('#fbBild').files[0], bild = f ? await bildVerkleinern(f) : '';
      const j = await mailSenden('feedback', {art: artW, text, bild, ansicht, absender: pname(idx.p[src.personId]) || '', geraet: `${navigator.userAgent.slice(0, 200)} · ${innerWidth}×${innerHeight}${matchMedia('(display-mode: standalone)').matches ? ' · App' : ''}`});
      if (j.ok) { $('#dlg').close('cancel'); toast('Danke! Deine Rückmeldung ist unterwegs.'); }
      else { toast(j.status === 503 ? 'Mailversand ist noch nicht eingerichtet' : 'Nicht gesendet: ' + j.error); b.disabled = false; b.textContent = 'Senden'; }
    } catch (err) { toast('Nicht gesendet: ' + err.message); b.disabled = false; b.textContent = 'Senden'; }
  };
  setTimeout(() => $('#fbText').focus(), 50);
}
/* Admin: Balken oben mit dem Alter des letzten Club Corner Imports (Stammdaten). Älter als 7 Tage = rot.
   Der Server (Funktion anmeldung, täglicher Lauf) mailt den Admins dann höchstens einmal pro Woche eine Erinnerung. */
const CC_IMPORT_MAX_STD = 168;
/* Pro Club-Corner-Export: Schlüssel, Name, was er liefert, Pflicht. Schiedsrichter ist optional (Qualifikation steht auch im Mitgliederverzeichnis). */
const CC_DATEIEN = [['mv', 'Mitgliederverzeichnis', 'Club-Corner-ID, wer aktiv ist (Trainer, Funktionär, Schiri, Mini-Schiri), Adressen und Kontakte', true, 'https://www.clubcorner.ch/vereine/1784/mitgliederverzeichnis'],
  ['tr', 'Trainer', 'AHV-Nr., IBAN, J+S-Diplom (Ansatz +10 pro Einheit), Team und Liga', true, 'https://www.clubcorner.ch/vereine/1784/trainer'],
  ['fk', 'Funktionäre', 'IBAN der Funktionäre, alle Funktionen (AHV-Nr. wird hier nicht übernommen)', true, 'https://www.clubcorner.ch/vereine/1784/funktionaere'],
  ['sr', 'Schiedsrichter', 'nur Qualifikation mit Datum, steht schon im Mitgliederverzeichnis', false]];
const ccStd = z => z ? Math.max(0, Math.floor((Date.now() - new Date(z).getTime()) / 36e5)) : null;
/* Letzter Import einer Datei: gespeicherter Stand, sonst aus dem Verlauf (ältere Einträge kennen nur die Texte in arten) */
function ccDateiStand(k){
  const e = D?.einstellungen || {}, st = e.ccDateien?.[k]; if (st?.zeit) return st;
  const name = CC_DATEIEN.find(d => d[0] === k)[1], l = e.ccImporte || (e.ccImport ? [e.ccImport] : []);
  for (const x of l) { const a = (x.arten || []).find(t => t.startsWith(name + ' (')); if (a) return {zeit: x.zeit, n: +(a.match(/\((\d+)\)/)?.[1] || 0), von: x.von}; }
  return null;
}
/* Alter in Stunden der ältesten Pflicht-Datei, null wenn eine Pflicht-Datei noch nie importiert wurde */
const ccImportStd = () => { let max = 0; for (const [k, , , pf] of CC_DATEIEN) { if (!pf) continue; const h = ccStd(ccDateiStand(k)?.zeit); if (h === null) return null; max = Math.max(max, h); } return max; };
const ccAeltester = () => CC_DATEIEN.filter(d => d[3]).map(d => [d[1], ccStd(ccDateiStand(d[0])?.zeit)]).sort((x, y) => (y[1] ?? 1e9) - (x[1] ?? 1e9))[0]?.[0] || '';
const ccFehlend = () => CC_DATEIEN.filter(d => d[3] && !ccDateiStand(d[0])).map(d => d[1]);
function ccStatusHTML(){
  const zt = z => new Date(z).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'});
  return `<div class="tw" style="margin-bottom:12px"><table><thead><tr><th class="ns">Export aus Club Corner</th><th class="ns">Liefert</th><th class="ns">Letzter Import</th><th class="ns n">Zeilen</th><th class="ns">Status</th></tr></thead><tbody>
    ${CC_DATEIEN.map(([k, name, liefert, pf, url]) => { const st = ccDateiStand(k), h = ccStd(st?.zeit);
      const tag = !pf ? '<span class="tag">optional, nicht nötig</span>' : h === null ? '<span class="tag red">fehlt</span>' : h > CC_IMPORT_MAX_STD ? `<span class="tag red">⚠ ${ccStdText(h)}</span>` : `<span class="tag pau">✓ vor ${ccStdText(h)}</span>`;
      return `<tr${pf ? '' : ' class="muted"'}><td><b>${url ? `<a href="${url}" target="_blank" rel="noopener" title="In Club Corner öffnen">${name} ↗</a>` : name}</b></td><td style="white-space:normal">${liefert}</td><td>${st?.zeit ? esc(zt(st.zeit)) + (st.von ? ` <span class="muted">${esc(st.von)}</span>` : '') : '–'}</td><td class="n">${st?.n ?? ''}</td><td>${tag}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}
const ccStdText = h => h === null ? '' : `${h} Std.${h >= 48 ? ` (${Math.floor(h / 24)} Tage)` : ''}`;
/* Verlauf der Imports als Tabelle: Zeitpunkt, Abstand zum vorherigen Import, wer, welche Dateien, Ergebnis */
function ccVerlaufHTML(){
  const l = D.einstellungen.ccImporte || (D.einstellungen.ccImport ? [D.einstellungen.ccImport] : []); if (!l.length) return '';
  const zt = z => new Date(z).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'});
  const dauer = (a, b) => ccStdText(Math.max(0, Math.floor((new Date(a) - new Date(b)) / 36e5)));
  return `<details ${l.length <= 5 ? 'open' : ''} style="margin-bottom:12px"><summary class="hint" style="cursor:pointer">Verlauf der Imports (${l.length})</summary>
    <div class="tw" style="max-height:260px;margin-top:6px"><table><thead><tr><th class="ns">Zeitpunkt</th><th class="ns">Seit vorherigem Import</th><th class="ns">Von</th><th class="ns">Dateien</th><th class="ns n">Neu</th><th class="ns n">Aktualisiert</th></tr></thead><tbody>
    ${l.map((x, i) => `<tr><td>${esc(zt(x.zeit))}</td><td>${l[i + 1] ? esc(dauer(x.zeit, l[i + 1].zeit)) : '<span class="muted">erster erfasster</span>'}</td><td>${esc(x.von || '')}</td><td>${esc((x.arten || []).join(', '))}</td><td class="n">${x.neu || 0}</td><td class="n">${x.aktualisiert || 0}</td></tr>`).join('')}
    </tbody></table></div></details>`;
}
function ccStandBalken(){
  if (src?.kind !== 'sb' || src.vorschau || !istAdmin() || ui.mfa || !D) return;
  const m = $('#main'); $('#ccStand')?.remove(); if (!m || !['dashboard', 'importe'].includes(ui.view)) return;
  const h = ccImportStd(), alt = h === null || h > CC_IMPORT_MAX_STD;
  m.insertAdjacentHTML('afterbegin', `<div id="ccStand" class="ccstand ${alt ? 'alt' : ''}"><span>${alt ? '⚠ ' : ''}Club Corner Import: ${h === null ? `fehlt noch: <b>${esc(ccFehlend().join(', '))}</b>` : `ältester Export (${esc(ccAeltester())}) vor <b>${ccStdText(h)}</b>`}</span>${alt || ui.view !== 'einstellungen' ? `<button class="btn" data-act="ccStandGehe">${alt ? 'Jetzt importieren' : 'Import'}</button>` : ''}</div>`);
}
/* Admin: roter Hinweis oben, wenn in den letzten 24 Stunden eine Mail nicht verschickt werden konnte (z. B. Gmail-Tageslimit).
   Alle 5 Minuten neu geprüft. «Gesehen» blendet die bisherigen Fehler aus, neue erscheinen wieder. */
const MW_KEY = 'fcf_mailwarn_gesehen';
async function mailWarnung(){
  if (src?.kind !== 'sb' || src.vorschau || !istAdmin() || ui.mfa) return;
  const mw = ui.mw ||= {};
  if (!mw.zeit || Date.now() - mw.zeit > 300_000) {
    if (mw.laden) return; mw.laden = true;
    try { const seit = new Date(Date.now() - 864e5).toISOString(); mw.l = await sb(`mail_log?select=zeit,typ,fehler&ok=eq.false&zeit=gte.${encodeURIComponent(seit)}&order=zeit.desc&limit=50`); mw.zeit = Date.now(); }
    catch(e){ mw.l = []; mw.zeit = Date.now(); }
    mw.laden = false;
  }
  let gesehen = ''; try { gesehen = localStorage.getItem(MW_KEY) || ''; } catch(e){}
  const l = (mw.l || []).filter(x => !gesehen || x.zeit > gesehen), m = $('#main');
  $('#mailWarn')?.remove(); if (!l.length || !m) return;
  const limit = l.some(x => /limit/i.test(x.fehler || ''));
  m.insertAdjacentHTML('afterbegin', `<div id="mailWarn" class="notice" style="background:var(--accentSoft);color:var(--text);border:2px solid var(--accent)"><b>⚠ ${l.length === 1 ? '1 Mail' : l.length + ' Mails'} in den letzten 24 Stunden nicht verschickt.</b> ${limit ? 'Gmail meldet das Tageslimit. Mails gehen meist nach einigen Stunden wieder, nicht verschickte Mails aber nicht automatisch.' : 'Letzter Fehler: ' + esc(l[0].fehler || 'unbekannt')}
    <div class="toolbar" style="margin-top:8px"><button class="btn" data-act="mwZeigen">Zum Mailversand</button><button class="btn" data-act="mwGesehen">Gesehen</button></div></div>`);
}
async function mailLaden(){
  const el = $('#mailCard'); if (!el) return;
  let rows = []; try { rows = await sb('mail_log?select=*&order=zeit.desc&limit=30'); } catch(e){}
  el.innerHTML = `<h2>Mailversand <small>über appfcfrauenfeld@gmail.com</small></h2><p class="hint">Mailarten: Einladung und Erinnerung (Benutzer), Gutschein mit PDF (Trainer-Ausstattung), Teamspesen bestätigt/ausbezahlt (automatisch), Erinnerung «Spesen einreichen» (Teamspesen-Übersicht), Beleg-Info (Auszahlung). Gleiche Infos werden nicht doppelt verschickt.</p><div class="toolbar"><button class="btn" data-act="mailTest">Testmail an mich senden</button><label class="hint" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-act="mailSpesenSet" ${D.einstellungen.mailSpesen !== false ? 'checked' : ''}> Trainer bei Freigabe und Auszahlung der Teamspesen automatisch informieren</label><span class="hint">Passwort steht in Supabase unter Edge Functions › Secrets (SMTP_PASS, Gmail-App-Passwort).</span></div>
    ${rows.length ? `<div class="tw" style="max-height:320px"><table><thead><tr><th class="ns">Zeit</th><th class="ns">Art</th><th class="ns">An</th><th class="ns">Betreff</th><th class="ns">Von</th><th class="ns">Status</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(new Date(r.zeit).toLocaleString('de-CH', {dateStyle: 'short', timeStyle: 'short'}))}</td><td>${esc(r.typ)}</td><td>${esc(r.an || '')}${r.cc ? `<br><span class="hint">cc ${esc(r.cc)}</span>` : ''}</td><td>${esc(r.betreff || '')}</td><td>${esc(r.von || '')}</td><td>${r.ok ? '<span class="tag pau">gesendet</span>' : `<span class="tag red">Fehler</span> <span class="hint">${esc(r.fehler || '')}</span>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Noch keine Mails verschickt.</p>'}`;
}
