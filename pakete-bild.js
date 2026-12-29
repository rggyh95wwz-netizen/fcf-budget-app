/* Hochkantbild und Text für WhatsApp zu einem Sponsoring-Paket oder einem Element daraus. Eine Quelle für alle drei Orte:
   FCF Staff (Sponsoring › Pakete), Webseite (pakete-widget.js) und Prospekt (sponsoring.html). Wird erst beim Klick geladen.
   window.FCFPaketBild: text(p, o), bild(p, o, art), senden(datei, text) = an WhatsApp geben, teilen(p, o) = Fenster «Weitersagen» für Webseite und Prospekt.
   p.optionen enthält nur, was noch frei ist. */
(() => {
  if (window.FCFPaketBild) return;
  const SB = (window.FCF_DEMO ? window.FCF_DEMO.url : 'https://sudpqpimuisvokekmdoz.supabase.co'), BASIS = document.currentScript ? new URL('.', document.currentScript.src).href : 'https://rggyh95wwz-netizen.github.io/fcf-budget-app/';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), chf0 = v => (Number(v) || 0).toLocaleString('de-CH', {maximumFractionDigits: 0});
  const bildUrl = p => /^https:\/\//i.test(p || '') ? p : SB + '/storage/v1/object/public/patronate/' + String(p).split('/').map(encodeURIComponent).join('/');
  /* Kinder-Patronat: auch Private helfen, darum «Patron» statt «Sponsor» und «jemanden» statt «eine Firma» */
  const istKind = p => p.id === 'kind';
  /* über fetch, damit das Canvas danach gespeichert werden darf */
  const holen = async u => { let url; try { const r = await fetch(u); if (!r.ok) return null; url = URL.createObjectURL(await r.blob()); return await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; }); } catch(e){ return null; } finally { if (url) setTimeout(() => URL.revokeObjectURL(url), 30000); } };
  const RH = {jahr: 'pro Jahr', saison: 'pro Saison', halbjahr: 'pro Halbjahr', einmalig: 'einmalig'};
  /* Angaben für Bild und Text: eine Option (o) oder das ganze Paket (ohne o) */
  function inhalt(p, o){
    const satz = t => (t || '').trim().replace(/\.$/, ''), rh = o => RH[o.rhythmus] || '', leist = (p.leistungen || '').split('\n').map(satz).filter(Boolean);
    if (!o) { const os = p.optionen || [], bs = os.map(x => +x.betrag).filter(Boolean), min = Math.min(...bs);
      return {gruppe: p.gruppe || 'Sponsoring', titel: p.titel, satz: satz(p.untertitel), punkte: os.map(x => x.name.split(': ')[0] + (x.preisText ? `, ${x.preisText}` : '')),
        preis: bs.length ? `${bs.length > 1 ? 'ab ' : ''}CHF ${chf0(min)}` : '', zusatz: bs.length > 1 ? 'je nach Element' : '', bild: (p.bilder || [])[0] || (os.find(x => x.bild) || {}).bild}; }
    const [titel, ...rest] = o.name.split(': '), m = (o.preisText || (o.betrag ? 'CHF ' + chf0(o.betrag) : '')).match(/^((?:ab )?CHF [\d'’.–-]+)\s*(.*)$/i);
    const punkte = [...new Set([satz(o.kurz), satz(o.hinweis), o.kurz ? '' : rest.join(': '), ...(o.hinweis ? [] : leist)].filter(t => t && t !== titel))], unter = [satz(p.untertitel), satz(p.laufzeit)].filter(t => t && t !== titel);
    return {gruppe: p.titel !== titel && p.titel.length < 34 ? p.titel : p.gruppe || 'Sponsoring', titel, satz: (punkte[0] || unter[0] || '').replace(/^Ihr Logo/, 'Logo'), punkte: punkte.length ? punkte : unter,
      preis: m ? m[1] : o.preisText || '', zusatz: m ? m[2] || rh(o) : '', bild: o.bild || (p.bilder || [])[0]};
  }
  function text(p, o){
    const link = `https://rggyh95wwz-netizen.github.io/fcf-budget-app/sponsoring.html#${p.id}`;
    if (o) { const x = inhalt(p, o); return [`*${istKind(p) ? 'Patron' : 'Sponsor'} gesucht: ${x.titel}*`, [x.satz ? x.satz + '.' : '', x.preis ? `${x.preis}${x.zusatz ? ' ' + x.zusatz : ''}.` : ''].filter(Boolean).join('\n'), `${istKind(p) ? 'Kennst du jemanden, der hilft? Private und Firmen sind willkommen. Hier ansehen:' : 'Kennst du eine Firma, die passt? Hier ansehen und direkt buchen:'}\n${link}`].filter(Boolean).join('\n\n'); }
    const os = p.optionen || [], rh = {jahr: 'pro Jahr', saison: 'pro Saison', halbjahr: 'pro Halbjahr'};
    return [`*${p.titel}*`, p.untertitel ? `_${p.untertitel}_` : '', (p.beschreibung || '').trim().replace(/^\s*\+\s+/gm, '• '), os.length ? os.map(o => `• ${o.name}${o.preisText || o.betrag ? ': ' + (o.preisText || 'CHF ' + chf0(o.betrag)) : ''}${o.rhythmus && rh[o.rhythmus] && !/(pro|einmalig)/.test(o.preisText || '') ? ' ' + rh[o.rhythmus] : ''}`).join('\n') : '',
      p.leistungen ? `*Das erhalten Sie:*\n${p.leistungen.trim()}` : '', p.laufzeit ? `Laufzeit: ${p.laufzeit}` : '', `👉 Alle Details und direkt buchen:\n${link}`].filter(Boolean).join('\n\n');
  }
  async function schriften(){
    if (!document.getElementById('pkFont')) { const l = document.createElement('link'); l.id = 'pkFont'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,300;1,800&family=Barlow:wght@400;600;700&display=swap'; document.head.append(l); await new Promise(r => { l.onload = r; l.onerror = r; setTimeout(r, 3000); }); }
    try { await Promise.all(['italic 300 42px "Barlow Condensed"', 'italic 800 80px "Barlow Condensed"', '400 28px Barlow', '600 36px Barlow', '700 38px Barlow'].map(f => document.fonts.load(f))); } catch(e){}
  }
  /* Hochkantbild 1080x1350 für WhatsApp. art 'angebot' (Vorteile und Preis) oder 'frage' («Kennst du eine Firma, die uns hilft?») */
  async function bildMachen(p, o, art){
    await schriften();
    const x = inhalt(p, o), W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), ROT = '#d0312d', X = art === 'frage' ? 56 : 48;
    const FETT = n => `italic 800 ${n}px "Barlow Condensed", "Arial Narrow", sans-serif`, DUENN = n => `italic 300 ${n}px "Barlow Condensed", "Arial Narrow", sans-serif`, TEXT = (n, w = 600) => `${w} ${n}px Barlow, Arial, sans-serif`;
    const zeilen = (t, max, font) => { g.font = font; const l = []; let z = ''; for (const w of String(t || '').split(/\s+/)) { const n = z ? z + ' ' + w : w; if (g.measureText(n).width > max && z) { l.push(z); z = w; } else z = n; } if (z) l.push(z); return l; };
    const kuerzen = (l, n) => l.length > n ? [...l.slice(0, n - 1), l[n - 1] + ' …'] : l;
    const schrift = (t, x, y, font, farbe, rechts) => { g.font = font; g.fillStyle = farbe; g.textAlign = rechts ? 'right' : 'left'; g.fillText(t, x, y); g.textAlign = 'left'; };
    const bild = x.bild ? await holen(bildUrl(x.bild)) : null;
    const logo = await holen(BASIS + 'logo.png'), logoZu = (lx, ly, h) => { if (logo) g.drawImage(logo, lx, ly, h * logo.width / logo.height, h); return logo ? h * logo.width / logo.height : 0; };
    const verlauf = (y, h) => { const v = g.createLinearGradient(0, y, W, y + h); v.addColorStop(0, '#d8362f'); v.addColorStop(1, '#a11c17'); g.fillStyle = v; g.fillRect(0, y, W, h); };
    g.fillStyle = art === 'frage' ? '#fff' : '#f4f4f4'; g.fillRect(0, 0, W, H);
    // Titel höchstens zwei Zeilen, sonst kleiner
    let tg = 82, tl; do { tl = zeilen(x.titel.toUpperCase(), W - 2 * X, FETT(tg)); tg -= 4; } while (tl.length > 2 && tg > 48); tg += 4; tl = kuerzen(tl, 2);
    const kopf = art === 'frage' ? 268 : 148, fuss = art === 'frage' ? 176 : 164, zh = art === 'frage' ? 50 : 47;
    let punkte = art === 'frage' ? [kuerzen(zeilen(x.satz, W - 2 * X, TEXT(40)), 3)] : [];
    if (art !== 'frage') { let n = 0; for (const t of x.punkte) { const z = kuerzen(zeilen(t, W - 2 * X - 36, TEXT(36)), 3); if (n + z.length > (tl.length > 1 ? 5 : 6)) break; punkte.push(z); n += z.length; } }
    const th = 78 + tl.length * tg * .98 + 14 + punkte.reduce((s, z) => s + z.length * zh + 8, 0) + 16, platz = H - kopf - fuss - th;
    const bh = Math.round(bild ? Math.min(platz, Math.max(W * bild.height / bild.width, 420)) : platz), by = kopf;
    // Bild ganz zeigen, nichts abschneiden
    if (bild) { g.fillStyle = '#fff'; g.fillRect(0, by, W, bh); const f = Math.min(W / bild.width, bh / bild.height), bw = bild.width * f, hh = bild.height * f; g.drawImage(bild, (W - bw) / 2, by + (bh - hh) / 2, bw, hh); }
    else { const v = g.createRadialGradient(W / 2, by + bh * .4, 40, W / 2, by + bh / 2, W * .7); v.addColorStop(0, '#e04a43'); v.addColorStop(1, '#9e1d18'); g.fillStyle = v; g.fillRect(0, by, W, bh); if (logo) { const h = Math.min(bh * .76, 480); logoZu((W - h * logo.width / logo.height) / 2, by + (bh - h) / 2, h); } }
    verlauf(0, kopf);
    if (art === 'frage') (istKind(p) ? ['KENNST DU JEMANDEN,', 'DER HILFT?'] : ['KENNST DU EINE FIRMA,', 'DIE UNS HILFT?']).forEach((z, i) => schrift(z, X, 124 + i * 92, FETT(92), '#fff'));
    else { const lb = logoZu(X, 16, 116); schrift('FC Frauenfeld', X + lb + 28, 58, TEXT(30, 400), '#fff'); schrift(istKind(p) ? 'PATRON GESUCHT' : 'SPONSOR GESUCHT', X + lb + 28, 112, FETT(56), '#fff'); }
    let y = by + bh + Math.min(40, (platz - bh) / 2) + 58;
    schrift(x.gruppe.toUpperCase(), X, y, DUENN(42), '#1d1d1f'); y += 12 + tg * .82;
    tl.forEach(z => { schrift(z, X, y, FETT(tg), ROT); y += tg * .98; }); y += 14 - tg * .82 + 36;
    punkte.forEach(z => { if (art !== 'frage') { g.fillStyle = ROT; g.fillRect(X, y - 20, 16, 16); } z.forEach(t => { schrift(t, X + (art === 'frage' ? 0 : 36), y, TEXT(art === 'frage' ? 40 : 36), '#1d1d1f'); y += zh; }); y += 8; });
    if (art === 'frage') { const u = H - 44; if (x.preis) { schrift(x.preis, X, u - (x.zusatz ? 42 : 6), FETT(92), '#161616'); schrift(x.zusatz, X, u, TEXT(32, 400), '#555'); } logoZu(W - X - 126, H - 184, 146); }
    else { const u = H - fuss; g.fillStyle = '#161616'; g.fillRect(0, u, W, fuss); if (x.preis) { let n = 72; g.font = FETT(n); while (g.measureText(x.preis).width > 560) g.font = FETT(n -= 4); schrift(x.preis, X, u + (x.zusatz ? 88 : 104), FETT(n), '#fff'); schrift(x.zusatz, X, u + 130, TEXT(28, 400), '#ccc'); }
      g.fillStyle = ROT; g.beginPath(); g.roundRect(W - X - 330, u + 26, 330, 112, 8); g.fill(); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = TEXT(38, 700); g.fillText(istKind(p) ? 'Jetzt helfen' : 'Jetzt buchen', W - X - 165, u + 76); g.font = TEXT(27, 400); g.fillText('Link in der Nachricht', W - X - 165, u + 114); g.textAlign = 'left'; }
    return new Promise(res => c.toBlob(res, 'image/jpeg', 0.92));
  }

  /* Fenster «Weitersagen» */
  const WA = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.600 15.100L2 22l5-1.300A10 10 0 1 0 12 2zm0 18.200a8.200 8.200 0 0 1-4.200-1.150l-.3-.18-2.950.77.790-2.870-.2-.3A8.200 8.200 0 1 1 12 20.200zm4.600-6.100c-.25-.13-1.490-.73-1.720-.82-.23-.08-.4-.12-.57.13-.17.25-.65.82-.8.99-.15.17-.3.19-.55.06-1.500-.75-2.480-1.340-3.470-3.030-.26-.45.26-.42.75-1.390.08-.17.04-.31-.02-.44-.06-.12-.57-1.370-.78-1.870-.2-.5-.41-.42-.57-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.100s.9 2.430 1.030 2.600c.13.17 1.770 2.700 4.290 3.790 1.590.69 2.220.75 3.010.63.48-.07 1.490-.61 1.700-1.200.21-.59.21-1.090.15-1.200-.06-.1-.23-.16-.48-.29z"/></svg>';
  function stil(){
    if (document.getElementById('fcf-ws-stil')) return;
    const s = document.createElement('style'); s.id = 'fcf-ws-stil';
    s.textContent = '.fcf-ws{box-sizing:border-box;border:0;border-radius:14px;padding:18px;width:min(380px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;margin:auto;background:#fff;color:#1d1d1f;font:400 14px/1.45 Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.35)}.fcf-ws::backdrop{background:rgba(0,0,0,.55)}.fcf-ws *{box-sizing:border-box}' +
      '.fcf-ws .k{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin:0 0 12px;font-weight:700;font-size:17px;line-height:1.3}.fcf-ws .z{border:0;background:none;color:#555;font-size:20px;line-height:1;padding:4px 6px;margin:-4px -6px 0 0;cursor:pointer}' +
      '.fcf-ws .v{display:flex;align-items:center;justify-content:center;aspect-ratio:4/5;max-height:58vh;margin:0 auto;border:1px solid #ddd;border-radius:8px;overflow:hidden;background:#f4f4f4;color:#666;text-align:center}.fcf-ws .v img{display:block;width:100%;height:100%;object-fit:contain}.fcf-ws p{margin:12px 0;color:#444}' +
      '.fcf-ws .w{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;border:0;border-radius:8px;background:#178344;color:#fff;font:700 15px Arial,sans-serif;padding:13px;cursor:pointer}.fcf-ws .w:disabled,.fcf-ws .n:disabled{opacity:.5;cursor:default}.fcf-ws .r{display:flex;gap:8px;margin-top:8px}.fcf-ws .n{flex:1;border:1px solid #bbb;border-radius:8px;background:#fff;color:#1d1d1f;font:400 14px Arial,sans-serif;padding:10px;cursor:pointer}.fcf-ws .m{min-height:20px;margin:8px 0 0;font-size:13px;color:#178344}';
    document.head.appendChild(s);
  }
  const handy = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), TASTE = /Mac/.test(navigator.userAgent) ? 'Cmd+V' : 'Ctrl+V';
  /* Die Zwischenablage nimmt nur PNG */
  const alsPng = async b => { const i = await createImageBitmap(b), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return new Promise((ok, nein) => c.toBlob(x => x ? ok(x) : nein(new Error('PNG')), 'image/png')); };
  /* sobald das Bild da ist, schon umwandeln: nach dem Klick muss es schnell gehen, sonst blockiert der Browser das neue Fenster */
  const pngs = new WeakMap(), bereit = datei => { if (handy || pngs.has(datei)) return; const p = alsPng(datei); p.catch(() => {}); pngs.set(datei, p); };
  /* Bild und Text an WhatsApp geben, liefert den Hinweis für die Person. Handy: Teilen-Auswahl mit beidem.
     Computer: WhatsApp nimmt über den Link nur Text an, darum liegt das Bild in der Zwischenablage und wird im Chat eingefügt. */
  async function senden(datei, t){
    if (handy && datei && navigator.canShare && navigator.canShare({files: [datei]})) {
      try { await navigator.share({files: [datei], text: t}); return ''; } catch(e){ return e.name === 'AbortError' ? '' : 'Teilen ging nicht. Bitte das Bild speichern und den Text kopieren.'; }
    }
    let kopiert = false;
    if (datei) try { bereit(datei); const png = pngs.get(datei) || alsPng(datei); await Promise.race([navigator.clipboard.write([new ClipboardItem({'image/png': png})]), new Promise((_, nein) => setTimeout(() => nein(new Error('Zeit')), 800))]); kopiert = true; } catch(e){}
    const w = window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank'); if (w) try { w.opener = null; } catch(e){}
    return !w ? 'Der Browser hat WhatsApp blockiert. Bitte Pop-ups erlauben und nochmals klicken.' : kopiert ? `Das Bild ist kopiert. Im Chat ins Textfeld klicken und ${handy ? 'einfügen' : TASTE + ' drücken'}.` : 'WhatsApp hat nur den Text. Bitte das Bild speichern und im Chat anhängen.';
  }
  function teilen(p, o){
    stil();
    const t = text(p, o);
    const d = document.createElement('dialog'); d.className = 'fcf-ws'; d.setAttribute('aria-label', 'Weitersagen');
    d.innerHTML = `<div class="k"><span>Weitersagen: ${esc(o.name.split(': ')[0])}</span><button type="button" class="z" data-w="zu" aria-label="Schliessen">✕</button></div><div class="v">Bild wird erstellt …</div>
      <p>${handy ? 'Schicke das Bild in deinen Chat. Der Link zum Angebot ist im Text dabei.' : `WhatsApp öffnet sich mit Text und Link. Das Bild wird kopiert: im Chat ins Textfeld klicken und <b>${TASTE}</b> drücken.`}</p>
      <button type="button" class="w" data-w="wa" disabled>${WA}In WhatsApp teilen</button><div class="r"><button type="button" class="n" data-w="bild" disabled>Bild speichern</button><button type="button" class="n" data-w="text">Text kopieren</button></div><div class="m" role="status"></div>`;
    document.body.appendChild(d);
    let datei = null, url = null; const v = d.querySelector('.v'), sag = m => { d.querySelector('.m').textContent = m; }, frei = () => d.querySelectorAll('button:disabled').forEach(b => { b.disabled = false; });
    bildMachen(p, o, 'angebot').then(b => { if (!b) throw new Error('leer'); datei = new File([b], `FC-Frauenfeld-${o.id}.jpg`, {type: 'image/jpeg'}); if (!d.isConnected) return; bereit(datei); url = URL.createObjectURL(b); v.innerHTML = `<img src="${url}" alt="${esc(t)}">`; frei(); })
      .catch(() => { v.textContent = 'Das Bild konnte nicht erstellt werden. Text und Link kannst du trotzdem teilen.'; d.querySelector('[data-w=wa]').disabled = false; });
    d.addEventListener('close', () => { if (url) URL.revokeObjectURL(url); d.remove(); });
    d.addEventListener('click', async e => {
      if (e.target === d) return d.close();
      const b = e.target.closest('[data-w]'), w = b && b.dataset.w; if (!w) return;
      if (w === 'zu') d.close();
      if (w === 'text') try { await navigator.clipboard.writeText(t); sag('Text kopiert'); } catch(err){ sag('Kopieren ging nicht.'); }
      if (w === 'bild' && url) { const a = document.createElement('a'); a.href = url; a.download = datei.name; a.click(); sag('Bild gespeichert'); }
      if (w === 'wa') sag(await senden(datei, t));
    });
    d.showModal();
  }
  window.FCFPaketBild = {text, bild: bildMachen, teilen, senden, bereit};
})();
