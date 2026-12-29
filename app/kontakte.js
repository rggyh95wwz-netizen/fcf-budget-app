"use strict";
/* Kontakte für die Webseite: Vorstand, Funktionäre, Schiedsrichter und Trainer aus den Zuordnungen der laufenden Saison (supabase/kontakte.sql).
   Pro Person und Team: sichtbar, Titel, Reihenfolge, Funktionsadresse (Mail/Telefon). Private Nummer/Mail nur mit Einwilligung der Person.
   Die Webseite (Holdsport) lädt die sichtbaren Kontakte öffentlich über kontakte-widget.js.
   Bearbeiten: Admin, Sportchef, Vorstand, Geschäftsstelle und wer im Team KOORD eingetragen ist. */
const KX_ANSICHTEN = [['vorstand', 'Vorstand'], ['funktionaere', 'Funktionäre'], ['schiedsrichter', 'Schiedsrichter'], ['trainer', 'Trainer']];
const kxKoord = () => !!src?.personId && D.saisons.some(s => s.zuordnungen.some(z => z.teamId === 'KOORD' && z.personId === src.personId));
const kxDarf = () => src?.kind === 'sb' && !src?.vorschau && (['admin', 'sportchef', 'vorstand', 'geschaeftsstelle'].includes(rolle()) || kxKoord());
async function kxLaden(){
  const kx = ui.kx ||= {}; if (kx.laden) return; kx.laden = true;
  try { kx.l = await sbRpc('kontakte_basis'); kx.err = ''; } catch(e){ kx.l = []; kx.err = e.status === 404 || /schema cache|does not exist|Could not find/i.test(e.message) ? 'fehlt' : e.message; }
  kx.laden = false; if (ui.view === 'kontakte') render();
}
/* Was die Webseite zeigt: Funktionsadresse, sonst privat mit Einwilligung */
function kxWert(k, art){
  const f = k[art], hat = k['hat_' + art], ok = k['ok_' + art];
  if (f) return `<span title="Funktionsadresse">${esc(f)}</span>`;
  if (hat && ok) return '<span class="tag pau" title="Private Angabe, Einwilligung liegt vor">privat ✓</span>';
  if (hat) return '<span class="muted" title="Private Angabe vorhanden, aber keine Einwilligung">– (keine Einwilligung)</span>';
  return '<span class="muted">–</span>';
}
V.kontakte = () => {
  const kx = ui.kx ||= {}, top = pageTop('Kontakte für die Webseite', false);
  if (src?.kind !== 'sb') return top + '<div class="card empty">Nur mit Anmeldung.</div>';
  if (!kx.l) { setTimeout(kxLaden, 0); return top + '<div class="card"><p class="muted">Lade …</p></div>'; }
  if (kx.err === 'fehlt') return top + '<div class="notice warn">Kontakte sind noch nicht eingerichtet: Der Admin muss einmal das SQL «kontakte.sql» im Supabase SQL Editor ausführen.</div>';
  if (kx.err) return top + `<div class="notice warn">Fehler beim Laden: ${esc(kx.err)}</div>`;
  const a = KX_ANSICHTEN.some(x => x[0] === ui.kxAnsicht) ? ui.kxAnsicht : 'vorstand', darf = kxDarf();
  const l = kx.l.filter(k => k.ansicht === a).sort((x, y) => x.team_pos - y.team_pos || x.teamId.localeCompare(y.teamId) || (x.pos ?? x.rang * 10) - (y.pos ?? y.rang * 10) || x.name.localeCompare(y.name, 'de'));
  const teams = [...new Set(l.map(k => k.teamId))];
  const zeile = k => `<tr class="${k.sichtbar ? '' : 'muted'}">
      <td>${darf ? `<button class="btn sm" data-act="kxSicht" data-id="${esc(k.id)}" title="Auf der Webseite zeigen oder verbergen">${k.sichtbar ? '👁 sichtbar' : '— verborgen'}</button>` : k.sichtbar ? '👁' : '—'}</td>
      <td><b>${esc(k.name)}</b></td><td>${esc(k.titel)}${k.titel !== k.titel_standard ? ' <span class="hint">(angepasst)</span>' : ''}</td>
      <td>${kxWert(k, 'tel')}</td><td>${kxWert(k, 'mail')}</td>
      <td>${darf ? `<button class="btn sm" data-act="kxBearb" data-id="${esc(k.id)}">✎</button>` : ''}</td></tr>`;
  return top + `<div class="toolbar" style="margin-bottom:12px;flex-wrap:wrap">
      <div class="seg etabs">${KX_ANSICHTEN.map(([id, n]) => `<button class="${id === a ? 'on' : ''}" data-act="kxAnsicht" data-id="${id}">${n} (${kx.l.filter(k => k.ansicht === id && k.sichtbar).length})</button>`).join('')}</div>
      <span class="sp"></span><button class="btn" data-act="kxNeuLaden">↻ Neu laden</button>${darf ? '<button class="btn" data-act="kxCode">⧉ Code für Webseite</button>' : ''}</div>
    <p class="hint" style="margin-top:0">Die Liste kommt aus den Zuordnungen der laufenden Saison (Staff › zuordnen). Wer dort neu eingetragen wird, erscheint automatisch. Änderungen hier sind sofort auf der Webseite sichtbar.
      Private Telefonnummern und E-Mails erscheinen nur mit Einwilligung der Person, sonst die Funktionsadresse (z. B. spielbetrieb@fcf.ch) oder nichts.</p>
    ${teams.map(t => { const tl = l.filter(k => k.teamId === t); return `<div class="card" style="margin-bottom:12px;padding:0"><div style="padding:10px 14px;font-weight:700">${esc(tl[0].team_name)} <span class="hint">${tl.filter(k => k.sichtbar).length} von ${tl.length} sichtbar</span></div>
      <div class="tw"><table><thead><tr><th>Webseite</th><th>Name</th><th>Titel</th><th>Telefon</th><th>E-Mail</th><th></th></tr></thead><tbody>${tl.map(zeile).join('')}</tbody></table></div></div>`; }).join('') || '<div class="card empty">Keine Zuordnungen in dieser Saison.</div>'}`;
};
async function kxSpeichern(k, q){
  const r = await sb('web_kontakte?on_conflict=id', {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=representation'},
    body: JSON.stringify({id: k.id, personId: k.personId, teamId: k.teamId, ...q, geaendertAm: new Date().toISOString(), geaendertVon: src.user})});
  if (!r?.length) throw new Error('Keine Berechtigung');
}
async function kxEinwilligung(personId, tel, mail){
  const r = await sb('web_einwilligung?on_conflict=personId', {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=representation'},
    body: JSON.stringify({personId, tel, mail, am: new Date().toISOString(), erfasstVon: src.user, geaendertAm: new Date().toISOString(), geaendertVon: src.user})});
  if (!r?.length) throw new Error('Keine Berechtigung');
}
async function kxSicht(id){
  const k = ui.kx?.l?.find(x => x.id === id); if (!k) return;
  const neu = !k.sichtbar;
  try { await kxSpeichern(k, {sichtbar: neu === k.sichtbar_standard ? null : neu}); k.sichtbar = neu; render(); toast(neu ? 'Auf der Webseite sichtbar' : 'Auf der Webseite verborgen'); }
  catch(e){ toast('Nicht gespeichert: ' + e.message); }
}
function kxDialog(id){
  const k = ui.kx?.l?.find(x => x.id === id); if (!k) return;
  const andere = ui.kx.l.filter(x => x.personId === k.personId && x.id !== k.id).map(x => x.team_name);
  dialog(`${k.name} · ${k.team_name}`, `<div class="grid2">
    <label>Titel auf der Webseite<input name="titel" value="${esc(k.titel !== k.titel_standard ? k.titel : '')}" placeholder="${esc(k.titel_standard)}"></label>${ff('pos', 'Reihenfolge (leer = automatisch)', k.pos, 'number')}
    ${ff('tel', 'Funktionstelefon (statt privat)', k.tel, 'tel')}${ff('mail', 'Funktions-E-Mail, z. B. spielbetrieb@fcf.ch', k.mail, 'email')}
    <label class="chk full"><input type="checkbox" name="sichtbar" ${k.sichtbar ? 'checked' : ''}> Auf der Webseite zeigen</label></div>
    <h4 style="margin:14px 0 4px">Einwilligung von ${esc(k.name)}</h4>
    <p class="hint" style="margin:0 0 6px">Nur ankreuzen, wenn die Person zugestimmt hat. Gilt für alle ihre Funktionen${andere.length ? ` (auch ${esc(andere.join(', '))})` : ''}. Eine Funktionsadresse hat immer Vorrang.</p>
    <label class="chk"><input type="checkbox" name="okTel" ${k.ok_tel ? 'checked' : ''} ${k.hat_tel ? '' : 'disabled'}> Private Telefonnummer zeigen${k.hat_tel ? '' : ' <span class="hint">(keine hinterlegt)</span>'}</label>
    <label class="chk"><input type="checkbox" name="okMail" ${k.ok_mail ? 'checked' : ''} ${k.hat_mail ? '' : 'disabled'}> Private E-Mail zeigen${k.hat_mail ? '' : ' <span class="hint">(keine hinterlegt)</span>'}</label>`,
    '<button class="btn" value="cancel" formnovalidate>Abbrechen</button><button class="btn pri" value="ok">Speichern</button>');
  $('#dlgFoot .pri').onclick = async e => { e.preventDefault(); const b = e.currentTarget, f = formData();
    b.disabled = true; b.textContent = 'Speichere …';
    try { const titel = f.titel.trim();
      await kxSpeichern(k, {titel: titel && titel !== k.titel_standard ? titel : null, pos: f.pos === '' ? null : +f.pos, tel: f.tel.trim() || null, mail: f.mail.trim().toLowerCase() || null,
        sichtbar: f.sichtbar === k.sichtbar_standard ? null : f.sichtbar});
      const okTel = k.hat_tel ? !!f.okTel : k.ok_tel, okMail = k.hat_mail ? !!f.okMail : k.ok_mail;
      if (okTel !== k.ok_tel || okMail !== k.ok_mail) await kxEinwilligung(k.personId, okTel, okMail);
      $('#dlg').close('cancel'); ui.kx.l = null; render(); toast('Gespeichert, auf der Webseite sofort sichtbar');
    } catch(err){ toast('Nicht gespeichert: ' + err.message); b.disabled = false; b.textContent = 'Speichern'; } };
}
function kxCode(){
  const url = new URL('kontakte-widget.js', location.href.split('?')[0].split('#')[0]).href;
  const teams = [...new Map((ui.kx?.l || []).filter(k => k.ansicht === 'trainer').map(k => [k.teamId, k.team_name])).entries()];
  const code = (attr) => `<div class="fcf-kontakte" ${attr}></div>\n<script src="${url}"><\/script>`;
  const zeilen = [['Vorstand', 'data-ansicht="vorstand"'], ['Funktionäre', 'data-ansicht="funktionaere"'], ['Schiedsrichter', 'data-ansicht="schiedsrichter"'], ['Alle Teams & Trainer', 'data-ansicht="trainer"'],
    ...teams.map(([id, n]) => [`Team: ${n}`, `data-team="${id}"`])];
  dialog('Code für die Webseite', `<p style="margin-top:0">Den passenden Code einmal in einen Einbettungs-Block der Webseite (Holdsport) einfügen. Er lädt die Kontakte immer aktuell aus FCF Staff.</p>
    <label>Seite<select id="kxCodeSel">${zeilen.map(([n, a], i) => `<option value="${i}">${esc(n)}</option>`).join('')}</select></label>
    <textarea id="kxCodeTxt" rows="4" style="width:100%;font:12px ui-monospace,monospace;margin-top:8px" readonly>${esc(code(zeilen[0][1]))}</textarea>`,
    '<button class="btn" value="cancel">Schliessen</button><button class="btn pri" value="ok">Kopieren</button>');
  $('#kxCodeSel').onchange = e => { $('#kxCodeTxt').value = code(zeilen[+e.target.value][1]); };
  $('#dlgFoot .pri').onclick = e => { e.preventDefault(); const t = $('#kxCodeTxt').value; navigator.clipboard?.writeText(t).then(() => toast('Kopiert'), () => { $('#kxCodeTxt').select(); toast('Bitte mit Cmd/Ctrl+C kopieren'); }); };
}
const KX_ACTS = {
  kxAnsicht: id => { ui.kxAnsicht = id; render(); },
  kxNeuLaden: () => { if (ui.kx) ui.kx.l = null; render(); },
  kxSicht: id => kxSicht(id),
  kxBearb: id => kxDialog(id),
  kxCode: () => kxCode(),
};
