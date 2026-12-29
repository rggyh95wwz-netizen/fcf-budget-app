"use strict";
/* ---------- Beleg ---------- */
/* Hinweis «Fehler melden» auf dem Beleg und in der Beleg-Mail: Sportchef der Teams auf dem Beleg und die Geschäftsstelle, je als mailto mit Beleg-Nr. im Betreff. */
/* Kopf für Belege und Listen: d = dünne Zeile, f = rote Zeile, sub = Zeile darunter (HTML), meta = rechts (HTML) */
const docKopf = (d, f, sub, meta) => `<div class="dkopf"><img class="dlogo" src="logo.png" alt=""><div class="dt"><h1><span class="dd">${d}</span><span class="df">${f}</span></h1><div class="dsub">${sub}</div></div>${meta ? `<div class="meta">${meta}</div>` : ''}</div>`;
const hjKurz = (s, hj) => `${hj === 'H1' ? 'Vorrunde' : 'Rückrunde'} ${stSaisonKurz(s)}`;
const vereinZeile = () => { const v = D.verein; return esc([v.name, v.adresse, `${v.plz || ''} ${v.ort || ''}`.trim(), v.email].filter(Boolean).join(' · ')); };
function belegFehlerAn(s, a, p, nr, hj){
  const zu = zustaendig(), v = D.verein;
  const kt = Object.fromEntries((src?.scKontakt || []).map(k => [k.personId, k]));   // Trainer sehen die Mail des Sportchefs nur über sportchef_kontakt()
  const scs = [...new Set(a.pos.map(x => zu[x.z.teamId]).filter(Boolean))].map(id => { const q = idx.p[id], k = kt[id]; return {name: q ? pname(q) : `${k?.vorname || ''} ${k?.nachname || ''}`.trim(), email: q?.email || k?.email || ''}; }).filter(x => x.email);
  const betreff = `Fehler auf Beleg ${nr}`, text = `Hallo\n\nAuf meinem Beleg ${nr} (${HJ[hj]}, ${s.name}) stimmt etwas nicht:\n\n…\n\nFreundliche Grüsse\n${pname(p)}`;
  const href = mail => `mailto:${mail}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`;
  return [...scs.map(x => ({wer: 'Sportchef', name: x.name, mail: x.email.trim(), href: href(x.email.trim())})), ...(v.email ? [{wer: 'Geschäftsstelle', name: '', mail: v.email.trim(), href: href(v.email.trim())}] : [])];
}
const oderListe = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' oder ' + l.at(-1) : l[0] || '';
function belegFehler(s, a, p, nr, hj){
  const an = belegFehlerAn(s, a, p, nr, hj); if (!an.length) return '';
  return `<div class="fehler"><b>Stimmt etwas nicht?</b> Bitte melde Fehler (z. B. Einheiten, Funktion, IBAN oder Adresse) mit der Beleg-Nr. ${esc(nr)} an ${oderListe(an.map(x => `${x.wer} <a href="${esc(x.href)}">${esc(x.name ? `${x.name} (${x.mail})` : x.mail)}</a>`))}.</div>`;
}
function belegHTML(s, pid, hj){
  const p = idx.p[pid], a = abrechnung(s, pid, hj), v = D.verein, E = D.einstellungen;
  const b = s.belege[hj]?.[pid] || {};
  const nr = `${s.id}-${hj}-${pid}`;
  const nix = !(a.netto > 0) && (a.gutschein > 0 || a.verzicht > 0 || a.nichtAus > 0), g = a.gutschein > 0 ? lgGutschein(s, pid, hj) : null;   // nichts zu überweisen
  const datum = b.datum ? new Date(b.datum).toLocaleDateString('de-CH') : new Date().toLocaleDateString('de-CH');
  return `<div class="beleg fcfdoc">
    ${docKopf('Abrechnung', 'Entschädigung', `<span class="dlab">${esc(hjKurz(s, hj))}</span> · ${esc(HJ[hj])}<br><span style="font-size:8pt;color:#666">${vereinZeile()}</span>`, `Beleg-Nr. <b>${esc(nr)}</b><br>Datum ${esc(datum)}<br>${nix ? 'keine Auszahlung' : b.status === 'ausbezahlt' ? '<b>ausbezahlt</b>' : 'zur Auszahlung'}`)}
    <div class="addr">${esc(p.anrede || '')}<br><b>${esc(pname(p))}</b><br>${esc(p.adresse || '')}<br>${esc(`${p.plz || ''} ${p.ort || ''}`.trim())}</div>
    <table><thead><tr><th>Funktion</th><th>Team</th><th>Berechnung</th><th style="text-align:right">Betrag CHF</th></tr></thead><tbody>
      ${a.pos.map(x => `<tr><td>${esc(x.z.rolle || fname(x.z.funktionId))}</td><td>${esc(tname(x.z.teamId))}</td><td>${esc(x.detail)}</td><td style="text-align:right">${chf(x.betrag)}</td></tr>`).join('')}
    </tbody></table>
    <table class="tot" style="width:60%;margin-left:auto"><tbody>
      ${a.gutschein || a.verzicht ? `<tr><td>Total Entschädigung</td><td style="text-align:right">${chf(a.bruttoVoll + num(a.verzicht))}</td></tr>` : ''}
      ${a.verzicht ? `<tr><td>Davon freiwillig verzichtet (nicht ausbezahlt)</td><td style="text-align:right;white-space:nowrap">−&nbsp;${chf(a.verzicht)}</td></tr>` : ''}
      ${a.gutschein ? `<tr><td>Davon als Ausrüstungsgutschein bezogen (nur Arbeitsmittel)</td><td style="text-align:right;white-space:nowrap">−&nbsp;${chf(a.gutschein)}</td></tr>${a.gsSpesen || a.gsLohn ? `<tr><td colspan="2" style="color:#666;font-size:9pt;padding-left:14px">${a.gsSpesen && a.gsLohn ? `aus Spesenanteil ${chf(a.gsSpesen)}, aus Lohnanteil ${chf(a.gsLohn)}` : a.gsSpesen ? 'ganz aus dem Spesenanteil' : 'ganz aus dem Lohnanteil'}</td></tr>` : ''}` : ''}
      <tr><td>${a.gutschein || a.verzicht ? 'Entschädigung zur Auszahlung brutto' : 'Total Entschädigung brutto'}</td><td style="text-align:right">${chf(a.brutto)}</td></tr>
      ${(a.spesen || a.gsSpesen) && a.brutto ? `<tr><td>davon Spesenanteil pauschal</td><td style="text-align:right">${chf(a.spesen)}</td></tr><tr><td>davon Lohnanteil</td><td style="text-align:right">${chf(a.lohn)}</td></tr>` : ''}
      ${a.pflicht && !a.brutto ? '' : a.pflicht ? `<tr><td>Abzug AHV/IV/EO/ALV ${chf(E.ahvSatz, 1)} % ${E.ahvBasis === 'lohn' ? 'auf Lohnanteil' : ''}</td><td style="text-align:right;white-space:nowrap">−&nbsp;${chf(a.ahv)}</td></tr>` : `<tr><td colspan="2" style="color:#666;font-size:9pt">Kein AHV-Abzug (Entschädigung unter der Freigrenze)</td></tr>`}
      <tr class="net"><td>Auszahlung netto</td><td style="text-align:right;white-space:nowrap">CHF ${chf(a.netto)}</td></tr>
    </tbody></table>
    ${nix ? `<div class="pay"><b>Keine Auszahlung.</b> ${a.gutschein > 0 ? `Die Entschädigung ist ${a.verzicht > 0 ? 'als Ausrüstungsgutschein bezogen bzw. verzichtet' : 'vollständig als Ausrüstungsgutschein bezogen'}.${g ? ` Gutschein-Code <b>${esc(g.code)}</b>, gültig bis ${esc(gsDatum(g.gueltigBis))}.` : ' Der Gutschein wird separat per Mail zugestellt.'}` : a.verzicht > 0 ? 'Auf die Entschädigung wurde freiwillig verzichtet.' : 'Die Funktion wurde nicht ausgeübt, es besteht kein Anspruch.'}${a.gutschein > 0 ? '<br><span style="color:#555">Der Gutschein gilt nur für Arbeitsmittel im Vereinsshop, kein Bargeld.</span>' : ''}</div>`
      : `<div class="pay">Zahlung an: <b>${esc(p.iban ? ibanMaske(p.iban) : 'IBAN fehlt')}</b>, ${esc(pname(p))}${b.datum && b.status === 'ausbezahlt' ? `<br>Ausbezahlt am ${esc(datum)}` : ''}${v.zahlungshinweis ? `<br><span style="color:#555">${esc(v.zahlungshinweis)}</span>` : ''}</div>`}
    ${(v => v ? `<div style="font-size:8.5pt;color:#555;margin-top:6px">Gemäss Funktionsvereinbarung ${esc(v.nr)}, Version ${esc(v.version)}${v.status === 'angenommen' ? `, angenommen am ${esc(vbDat(v.antwortAm || v.papierAm))}` : ''}.</div>` : '')(vbGilt(s.id, pid))}
    ${belegFehler(s, a, p, nr, hj)}
    <div class="dank"><b>Herzlichen Dank für deinen Einsatz!</b><br>Dein Engagement für den FC Frauenfeld ist mit keinem Betrag aufzuwiegen.</div>
    <div class="foot">${esc(v.name)} · ${esc(s.name)} · ${esc(HJ[hj])} · Beleg ${esc(nr)}${p.ahvNr ? ' · AHV-Nr. ' + esc(p.ahvNr) : ''}</div>
  </div>`;
}

/* Belege, Spesen und Listen als echtes PDF (statt Drucken): jede Seite mit html2canvas als Bild, jsPDF A4. Danach öffnen oder herunterladen. */
let pdfLibs = null;
const dateiTeil = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
/* Safari (iPhone) zeichnet Text im Canvas breiter, als er im DOM gesetzt ist. html2canvas setzt jedes Zeichen an seine DOM-Position
   (letter-spacing in .pdfbox), darum gleichen wir hier den Zeichenabstand pro Element an die Canvas-Breite an: dann stimmen Abstände und Wortlücken. */
const VS_FONTS = ['400 10px Roboto', '500 10px Roboto', '700 10px Roboto', 'italic 800 10px "Roboto Condensed"', 'italic 300 10px "Roboto Condensed"'];
async function pdfSchriftAngleichen(doc){
  const root = doc.querySelector('.pdfbox'); if (!root) return;
  // html2canvas zeichnet jede Seite in einer Kopie des Dokuments (iframe). Safari lädt die Schrift dort neu und zeichnet sonst mit Ersatzschrift: erst warten.
  if (root.querySelector('.fcfdoc,.vspdf')) {
    if (doc.fonts) { try { await Promise.race([Promise.all(VS_FONTS.map(x => doc.fonts.load(x))).then(() => doc.fonts.ready), new Promise(r => setTimeout(r, 4000))]); } catch(e){} }
    // Roboto ist eingebettet, Seite und Canvas kennen dieselbe Schrift: kein Nachmessen. Safari misst im Canvas ohne Unterschneidung und Ligaturen,
    // der zusätzliche Zeichenabstand machte sonst Lücken («off en») und schob Spaltentitel aus der Spalte («Funktione»).
    return;
  }
  // Messen mit einem Canvas im Hauptdokument: dort zeichnet html2canvas. Ein Canvas in der Kopie kennt in Safari die Schrift evtl. noch nicht und misst falsch.
  const ctx = document.createElement('canvas').getContext('2d'), win = doc.defaultView || window, plan = new Map();
  const tw = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) {
    const t = n.textContent.replace(/\s+/g, ' ').trim(), el = n.parentElement; if (t.length < 2 || !el) continue;
    const cs = win.getComputedStyle(el); if (cs.display === 'none') continue;
    ctx.font = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' ');
    const r = doc.createRange(); r.selectNodeContents(n); const dw = [...r.getClientRects()].reduce((a, x) => a + x.width, 0); if (!dw) continue;
    const ls = parseFloat(cs.letterSpacing) || 0, plus = (ctx.measureText(t).width - (dw - ls * t.length)) / t.length;
    if (Math.abs(plus) > 0.02) plan.set(el, Math.max(plan.get(el) ?? -1e9, plus));
  }
  plan.forEach((plus, el) => { el.style.letterSpacing = Math.max(0.03, plus + 0.03) + 'px'; });
}
/* Inhaltsverzeichnis im Bild-PDF: Abschnitte mit data-toc werden Lesezeichen (Seitenleiste im PDF-Programm),
   Einträge a.vtoce[href="#id"] werden anklickbar und bekommen die Seitenzahl. Im Druckweg wirken die normalen #-Links. */
function pdfVerweise(doc, box, teile){
  const lage = x => { const r = x.getBoundingClientRect(), t = teile.find(t => t.el.contains(x) && (r.top - t.top0) * t.f >= t.y0 - 1 && (r.top - t.top0) * t.f < t.y1); if (!t) return null;
    return {seite: t.seite, x: (r.left - t.left0) * t.f * t.mm, y: t.off + ((r.top - t.top0) * t.f - t.y0) * t.mm, w: r.width * t.f * t.mm, h: r.height * t.f * t.mm}; };
  const ziele = {};
  box.querySelectorAll('[data-toc]').forEach(x => { const L = lage(x); if (!L) return; if (x.id) ziele[x.id] = L.seite; try { doc.outline.add(null, x.dataset.toc, {pageNumber: L.seite}); } catch(e){} });
  box.querySelectorAll('a.vtoce').forEach(a => { const p = ziele[(a.getAttribute('href') || '').slice(1)], L = lage(a); if (!p || !L) return;
    doc.setPage(L.seite); doc.link(L.x, L.y, L.w, L.h, {pageNumber: p});
    const sp = a.querySelector('.vtocp'), S = sp && lage(sp); if (S) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(142, 30, 27); doc.text(String(p), S.x + S.w, S.y + S.h * 0.78, {align: 'right'}); } });
}
async function pdfAusHTML(html, quer = false){
  if (/fcfdoc|vspdf/.test(html)) await vsSchrift();
  const PW = quer ? 297 : 210, PH = quer ? 210 : 297, hilfe = /class="(hilfepdf|fib)"/.test(html);   // ganze Hilfe: rund 50 Themen mit vielen Bildern, pro Thema nur dieses zeichnen (sonst dauert es Minuten)
  pdfLibs ||= Promise.all([gsLadeJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', () => window.jspdf), gsLadeJs('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', () => window.html2canvas)]).catch(e => { pdfLibs = null; throw e; });
  await pdfLibs;
  const box = document.createElement('div'); box.className = 'pdfbox' + (quer ? ' quer' : '') + (istSafari ? ' safari' : ''); box.innerHTML = html; document.body.appendChild(box);
  try {
    await Promise.all([...box.querySelectorAll('img')].map(async i => { try { const bl = await fetch(i.src).then(r => r.ok ? r.blob() : Promise.reject());
      i.src = await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(bl); }); await i.decode().catch(() => {}); } catch(e){ i.remove(); } }));
    const doc = new window.jspdf.jsPDF({unit: 'mm', format: 'a4', orientation: quer ? 'landscape' : 'portrait'}), seiten = [...box.children], teile = []; let erste = true;
    for (const el of seiten) {
      // Schema «Vom Interesse zum Mitglied»: schmale Spalten brechen in der Kopie von html2canvas teils anders um. Darum dort messen, wo gezeichnet wird.
      let kopie = null; const mass = x => { const o = x.getBoundingClientRect().top, u = q => [...x.querySelectorAll(q)].map(z => z.getBoundingClientRect().bottom - o); return {stelle: u('tr, .pdfstelle'), ende: Math.max(0, ...u('*'))}; };
      const c = await window.html2canvas(el, {scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: quer ? 1123 : 794, onclone: async (d, x) => { await pdfSchriftAngleichen(d); if (x?.querySelector('.abl')) kopie = mass(x); },
        ...(hilfe ? {ignoreElements: x => x.id === 'app' || (x.parentElement === box && x !== el)} : {})});
      const seiteH = Math.floor(c.width * PH / PW), f = c.width / el.offsetWidth, top0 = el.getBoundingClientRect().top, left0 = el.getBoundingClientRect().left, rand = Math.round(seiteH * 10 / PH);
      // mögliche Umbruchstellen: Ende einer Tabellenzeile, aber nicht direkt nach einer Team-Titelzeile
      const stellen = [...el.querySelectorAll('tr, .pdfstelle')].filter(tr => !tr.classList.contains('kopf') && !(tr.tagName === 'TR' && tr.closest('.vfb'))).map(tr => Math.round((tr.getBoundingClientRect().bottom - top0) * f));
      // Ende des Inhalts (ohne Innenabstand unten): sonst entsteht eine fast leere Seite, wenn der letzte Umbruch genau am Inhaltsende liegt
      if (kopie) stellen.splice(0, stellen.length, ...kopie.stelle.map(x => Math.round(x * f)));
      const ende = Math.min(c.height, Math.round((kopie?.ende ?? Math.max(0, ...[...el.querySelectorAll('*')].map(x => x.getBoundingClientRect().bottom - top0))) * f) + 4);
      let y = 0, folge = false;
      while (y < ende - 8) {
        const platz = seiteH - (folge ? 2 * rand : 0); let h = Math.min(platz, c.height - y);
        if (y + platz < ende) { const s2 = stellen.filter(p => p > y + platz * 0.5 && p <= y + platz); if (s2.length) h = Math.max(...s2) - y; }
        const t = document.createElement('canvas'); t.width = c.width; t.height = h;
        t.getContext('2d').drawImage(c, 0, y, c.width, h, 0, 0, c.width, h);
        if (!erste) doc.addPage(); erste = false;
        doc.addImage(t.toDataURL('image/jpeg', hilfe ? 0.85 : 0.92), 'JPEG', 0, folge ? 10 : 0, PW, h * PW / c.width);
        teile.push({el, f, top0, left0, mm: PW / c.width, y0: y, y1: y + h, off: folge ? 10 : 0, seite: doc.getNumberOfPages()});
        y += h; folge = true;
      }
    }
    pdfVerweise(doc, box, teile);
    const vt = versionText('PDF'), n = doc.getNumberOfPages(); doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(150, 150, 150);
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.text(vt, 6, PH - 3); }
    return doc.output('blob');
  } finally { box.remove(); }
}
// Safari (Mac, iPhone, iPad) zeichnet Text im Canvas anders breit als auf der Seite: das Bild-PDF über html2canvas wird dort unsauber.
// Darum in Safari bei allen PDFs direkt der Druckdialog: «Als PDF sichern» (Mac) bzw. Teilen (iPhone) gibt ein sauberes PDF mit echtem Text.
const istSafari = /Safari\//.test(navigator.userAgent) && !/Chrome\/|Chromium\/|CriOS\/|FxiOS\/|Edg\/|EdgiOS\/|OPR\//.test(navigator.userAgent);
async function pdfZeigen(html, name, quer = false){
  if (istSafari) {
    const alt = document.title; document.title = dateiTeil(name.replace(/\.pdf$/i, ''));   // Dateiname beim «Als PDF sichern»
    window.addEventListener('afterprint', () => { document.title = alt; }, {once: true});
    toast('Safari: im Druckdialog «Als PDF sichern» wählen'); return printHTML(html, quer);
  }
  toast('PDF wird erstellt …');
  let blob; try { blob = await pdfAusHTML(html, quer); } catch(e){ return toast('PDF nicht möglich: ' + e.message); }
  const url = URL.createObjectURL(blob), datei = dateiTeil(name.replace(/\.pdf$/i, '')) + '.pdf';
  dialog('PDF bereit', `<p style="font-size:15px;margin:0 0 6px"><b>${esc(datei)}</b></p><p class="hint" style="margin:0">${(blob.size / 1024).toFixed(0)} KB. Öffnen zum Ansehen, Teilen oder Drucken. Herunterladen speichert die Datei.</p>`,
    `<button class="btn" value="cancel">Schliessen</button><button class="btn" value="druck" title="Druckdialog: drucken oder «Als PDF sichern». Schrift bleibt scharf.">🖨 Drucken</button><a class="btn" href="${url}" download="${esc(datei)}" style="text-decoration:none;color:var(--text)">⬇ Herunterladen</a><a class="btn pri" href="${url}" target="_blank" rel="noopener" style="text-decoration:none">PDF öffnen</a>`,
    rv => { if (rv === 'druck') setTimeout(() => printHTML(html, quer), 100); });
  const dlg = $('#dlg'), alt = dlg.onclose; dlg.onclose = () => { alt?.(); setTimeout(() => URL.revokeObjectURL(url), 120000); };
}
/* Drucken bzw. «Als PDF sichern» im Druckdialog: Text bleibt Text (scharf, durchsuchbar), anders als das Bild-PDF über html2canvas */
async function printHTML(html, quer = false){
  const neu = /fcfdoc|vspdf/.test(html); if (neu) await vsSchrift();   // Roboto muss geladen sein, sonst druckt der Browser mit Ersatzschrift (zu breit, Spalten abgeschnitten)
  const pa = $('#printArea'), vt = `<div class="printver">${esc(versionText('Druck'))}</div>`;   // im Druck unten auf jeder Seite (position:fixed), braucht keine eigene Seite
  pa.innerHTML = quer ? `${vt}<div class="printquer">${html}</div>` : vt + html;
  // Mehrseitige Listen: Rand oben/unten, damit Folgeseiten nicht am Papierrand kleben. Einzelbelege füllen die Seite selber (Rand 0).
  const rand = /vspdf|dliste/.test(html) ? '8mm 0 10mm' : '0';
  let st = null; if (quer || neu) { st = document.createElement('style'); st.textContent = `@media print{@page{size:A4${quer ? ' landscape' : ''};margin:${rand}}}`; document.head.appendChild(st); }
  window.addEventListener('afterprint', () => st?.remove(), {once: true});
  setTimeout(() => window.print(), 50);
}
function showBeleg(pid, sid, hj){
  vsSchrift();
  const s = D.saisons.find(x => x.id === sid) || S(); hj = hj || ui.hj;
  dialog('Beleg', `<div style="background:#ddd;padding:10px;overflow:auto"><div style="transform:scale(.8);transform-origin:top left;width:125%">${belegHTML(s, pid, hj)}</div></div>`,
    `<button class="btn" value="cancel">Schliessen</button><button class="btn pri" value="pdf">📄 PDF</button>`,
    rv => { if (rv === 'pdf') setTimeout(() => pdfZeigen(belegHTML(s, pid, hj), `Beleg ${pname(idx.p[pid])} ${hj} ${s.name}`), 0); });
  $('#dlg').style.width = 'min(900px,96vw)'; $('#dlg').addEventListener('close', () => $('#dlg').style.width = '', {once: true});
}

/* ---------- Exporte ---------- */
const csv = rows => '﻿' + rows.map(r => r.map(v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\r\n');
const f2 = v => (Math.round(num(v) * 100) / 100).toFixed(2);
const EXP = {
  csvPersonen: () => download('Personen.csv', csv([['ID', 'Anrede', 'Vorname', 'Nachname', 'Adresse', 'PLZ', 'Ort', 'E-Mail', 'Telefon', 'IBAN', 'AHV-Nr', 'AHV', 'Eintritt', 'Aktiv', 'Notiz']].concat(D.personen.map(p => [p.id, p.anrede, p.vorname, p.nachname, p.adresse, p.plz, p.ort, p.email, p.telefon, p.iban, p.ahvNr, p.ahvPflicht, p.eintritt, p.aktiv !== false ? 'ja' : 'nein', p.notiz]))), 'text/csv'),
  csvZuordnungen: () => { const s = S(); download(`Budget_Personen_${s.id}.csv`, csv([['Person', 'Team', 'Funktion', 'Abrechnung', 'Einheiten Budget', 'Grund', 'J+S', 'Treue', 'Faktor', 'Ansatz', 'Pauschale 1. HJ', 'Pauschale 2. HJ', 'Budget', 'Ist 1. HJ', 'Ist 2. HJ', 'Notiz']].concat(s.zuordnungen.map(z => [pname(idx.p[z.personId]), tname(z.teamId), z.rolle || fname(z.funktionId), artName(z), z.einheitenBudget, z.grund, z.js, z.treue, z.faktor, f2(ansatzEff(z)), z.pauschaleH1, z.pauschaleH2, f2(budget(z)), f2(ist(s, z, 'H1')), f2(ist(s, z, 'H2')), z.notiz]))), 'text/csv'); },
  csvTeams: () => { const s = S(); download(`Budget_Teams_${s.id}.csv`, csv([['Team', 'Kategorie'].concat(bPos(s).map(p => `${p.gruppe}: ${p.name}`), ['Aufwand', 'Ertrag', 'DB'])].concat(D.teams.map(t => [t.name, t.kategorie].concat(bPos(s).map(p => num((s.teamBudget[t.id] || {})[p.id])), [teamAufwand(s, t.id), teamErtrag(s, t.id), teamErtrag(s, t.id) - teamAufwand(s, t.id)])))), 'text/csv'); },
  csvAuszahlung: () => { const s = S(); download(`Auszahlung_${s.id}_${ui.hj}${ui.q.azTeam ? '_' + ui.q.azTeam : ''}.csv`, csv([['Beleg-Nr', 'Anrede', 'Vorname', 'Nachname', 'Adresse', 'PLZ', 'Ort', 'IBAN', 'Funktionen', 'Brutto', 'Spesenanteil', 'Lohnanteil', 'AHV-Abzug', 'Netto', 'Status', 'Datum', 'Verzicht', 'Nicht ausgeübt', 'Kommentar Verzicht / nicht ausgeübt']].concat(azExport(s, ui.hj).map(({p, a}) => [`${s.id}-${ui.hj}-${p.id}`, p.anrede, p.vorname, p.nachname, p.adresse, p.plz, p.ort, p.iban, a.pos.map(x => x.z.rolle || fname(x.z.funktionId)).join(', '), f2(a.brutto), f2(a.spesen), f2(a.lohn), f2(a.ahv), f2(a.netto), s.belege[ui.hj]?.[p.id]?.status || 'offen', s.belege[ui.hj]?.[p.id]?.datum || '', a.verzicht ? f2(a.verzicht) : '', a.nichtAus ? f2(a.nichtAus) : '', vzListeText(a.vzPos || []).join(' | ')]))), 'text/csv'); },
  exportJson: () => download(`fcf_daten_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(D, null, 1), 'application/json'),
};
function markdown(s){
  const L = [`---`, `saison: "${s.id}"`, `status: ${s.status}`, `erstellt: ${new Date().toISOString().slice(0, 10)}`, `tags: [fcf, budget]`, `---`, ``, `# Budget & Auszahlungen ${s.name}`, ``, `> Automatisch erzeugt aus der FCF Budget App. Änderungen bitte in der App machen.`, ``];
  const zs = s.zuordnungen, bud = zs.reduce((a, z) => a + budget(z), 0);
  L.push(`## Übersicht`, ``, `| Kennzahl | CHF |`, `|---|---:|`, `| Budget Personen | ${chf0(bud)} |`, `| Ist 1. HJ | ${chf0(zs.reduce((a, z) => a + ist(s, z, 'H1'), 0))} |`, `| Ist 2. HJ | ${chf0(zs.reduce((a, z) => a + ist(s, z, 'H2'), 0))} |`, ``);
  L.push(`## Teams`, ``, `| Team | Teambudget ${bLohnL(s)} | Budget Personen | Ist 1. HJ | Ist 2. HJ |`, `|---|---:|---:|---:|---:|`);
  teamCompareRows(s).forEach(r => L.push(`| ${r.t.name} | ${chf0(r.tb)} | ${chf0(r.pb)} | ${chf0(r.i1)} | ${chf0(r.i2)} |`));
  L.push(``, `## Personen`, ``, `| Person | Team | Funktion | Budget | Ist 1. HJ | Ist 2. HJ |`, `|---|---|---|---:|---:|---:|`);
  [...zs].sort((a, b) => pnameRev(idx.p[a.personId]).localeCompare(pnameRev(idx.p[b.personId]), 'de')).forEach(z => L.push(`| ${pnameRev(idx.p[z.personId])} | ${tname(z.teamId)} | ${z.rolle || fname(z.funktionId)} | ${chf0(budget(z))} | ${chf0(ist(s, z, 'H1'))} | ${chf0(ist(s, z, 'H2'))} |`));
  ['H1', 'H2'].forEach(hj => { const l = personenMitBetrag(s, hj); if (!l.length) return;
    L.push(``, `## Auszahlung ${HJ[hj]}`, ``, `| Beleg | Person | Brutto | AHV | Netto | Status |`, `|---|---|---:|---:|---:|---|`);
    l.forEach(({p, a}) => L.push(`| ${s.id}-${hj}-${p.id} | ${pnameRev(p)} | ${chf(a.brutto)} | ${chf(a.ahv)} | ${chf(a.netto)} | ${s.belege[hj]?.[p.id]?.status || 'offen'} |`)); });
  return L.join('\n') + '\n';
}
async function mdExport(){
  const s = S(), name = `Budget ${s.id}.md`, text = markdown(s);
  if (src && !readOnly()) { try { await writeTo(['berichte'], name, text); toast(`berichte/${name} geschrieben`); return; } catch(e){ toast(e.message); } }
  download(name, text, 'text/markdown'); toast(`${name} heruntergeladen`);
}

/* ---------- Render & Events ---------- */
function connectCard(){
  const c = ghCfg() || {};
  return `<div class="card" style="max-width:720px;margin:40px auto"><h2>FCF Staff – Anmelden</h2>
    <p>Die Daten liegen im privaten GitHub-Repo <b>${esc(c.repo || GH_DEFAULT.repo)}</b>. Melde dich mit deinem persönlichen GitHub-Zugangsschlüssel an.</p>
    <form id="ghForm" class="form" onsubmit="return false">
      <label class="full">GitHub-Zugangsschlüssel (Token)<input name="token" type="password" autocomplete="current-password" value="${esc(c.token || '')}" placeholder="github_pat_… oder ghp_…"></label>
      <label class="full" style="flex-direction:row;align-items:center;gap:8px;color:var(--text)"><input type="checkbox" name="merken" checked> Auf diesem Gerät angemeldet bleiben</label>
      <details class="full"><summary class="hint" style="cursor:pointer">Erweitert</summary><label style="margin-top:8px">Repo<input name="repo" value="${esc(c.repo || GH_DEFAULT.repo)}"></label></details>
    </form>
    <div class="toolbar" style="margin-top:12px"><button class="btn pri" data-act="ghLogin">Anmelden</button></div>
    <div class="calc" style="margin-top:12px"><b>Zugangsschlüssel erstellen (einmalig):</b>
      <ol style="margin:6px 0 0;padding-left:18px">
        <li>Repo-Besitzer/in: <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Fine-grained Token erstellen</a> → Repository access: <i>Only select repositories</i> → <b>fcf-budget</b> → Permissions: <b>Contents: Read and write</b>.</li>
        <li>Kolleg/innen (eingeladen als Collaborator): <a href="https://github.com/settings/tokens/new?scopes=repo&description=FCF%20Budget" target="_blank" rel="noopener">Classic Token erstellen</a> mit Scope <b>repo</b>.</li>
        <li>Token kopieren und oben einfügen. Er wird nur in diesem Browser gespeichert.</li></ol></div>
    <p class="hint" style="margin-top:14px">Alternativ (Chrome/Edge): <a data-act="connect" style="cursor:pointer;text-decoration:underline">lokalen Repo-Ordner öffnen</a> · <a data-act="sbSetup" style="cursor:pointer;text-decoration:underline">Anmeldung mit E-Mail-Code (Supabase)</a>.</p></div>`;
}
function conflictCard(){
  return `<div class="notice">Die Datei <code>${esc(conflict)}</code> wurde inzwischen von jemand anderem geändert. Deine letzte Änderung ist noch nicht gespeichert.
    <div class="toolbar" style="margin-top:8px"><button class="btn pri" data-act="reloadData">Neu laden (meine letzte Änderung verwerfen)</button><button class="btn" data-act="forceSave">Trotzdem überschreiben</button></div></div>`;
}
