/* Highlight-Video für Matchberichte, geladen von matchberichte.js erst beim Wählen eines Videos.
   bearbeiten: setzt im Browser das FCF-Logo oben links und den Sponsor oben rechts ins Video und hängt 3 Sekunden Schlussbild an. Der Ton wird unverändert kopiert.
   laden: schickt das Video in die Sitzung, die die Function «youtube» geöffnet hat, und gibt die Kennung auf YouTube zurück.
   Mediabunny (mediabunny.min.mjs, Version 1.66.8, Lizenz MPL-2.0, https://mediabunny.dev) liest und schreibt die Datei, gerechnet wird mit WebCodecs des Geräts. */
(function () {
  if (window.fcfVideo) return;
  const skript = document.currentScript?.src, HIER = skript ? skript.replace(/[^/]*$/, '') : 'bericht/', SCHLUSS = 3;
  const F = '"FCF Bericht",Arial,sans-serif';
  const bild = src => new Promise((ok, err) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => err(new Error('Bild fehlt')); i.src = src; });
  const kasten = (x, l, o, b, h, r) => { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(l, o, b, h, r); x.fill(); };
  const schrift = (x, text, g, b, dicke = 700) => { x.font = `${dicke} ${g}px ${F}`; const w = x.measureText(text).width; if (b && w > b) x.font = `${dicke} ${g * b / w}px ${F}`; };
  /* Logo in ein Feld einpassen, ohne Logo steht der Name der Firma da */
  function marke(x, s, l, o, b, h) {
    if (s.bild) { const k = Math.min(b / s.bild.width, h / s.bild.height), w = s.bild.width * k, g = s.bild.height * k; x.drawImage(s.bild, l + (b - w) / 2, o + (h - g) / 2, w, g); return; }
    x.fillStyle = '#1c1f23'; x.textAlign = 'center'; x.textBaseline = 'middle'; schrift(x, s.firma, h * .5, b); x.fillText(s.firma, l + b / 2, o + h / 2);
  }
  function rahmen(x, W, H, logo, sponsor) {
    const u = H / 1080, lh = 120 * u; x.drawImage(logo, 44 * u, 36 * u, lh * logo.width / logo.height, lh); if (!sponsor) return;
    const b = 300 * u, h = 146 * u, l = W - 40 * u - b, o = 36 * u; kasten(x, l, o, b, h, 16 * u);
    x.fillStyle = '#333'; x.textAlign = 'center'; x.textBaseline = 'middle'; schrift(x, 'Präsentiert von', 22 * u); x.fillText('Präsentiert von', l + b / 2, o + 27 * u); marke(x, sponsor, l + 24 * u, o + 50 * u, b - 48 * u, 80 * u);
  }
  function schluss(x, W, H, logo, grund, sponsor) {
    const u = H / 1080, k = Math.max(W / grund.width, H / grund.height), lh = 290 * u, oben = sponsor ? 150 * u : 280 * u;
    x.drawImage(grund, (W - grund.width * k) / 2, (H - grund.height * k) / 2, grund.width * k, grund.height * k); x.fillStyle = 'rgba(184,8,15,.8)'; x.fillRect(0, 0, W, H);
    x.drawImage(logo, (W - lh * logo.width / logo.height) / 2, oben, lh * logo.width / logo.height, lh); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    if (sponsor) { schrift(x, 'Highlights präsentiert von', 44 * u); x.fillText('Highlights präsentiert von', W / 2, 520 * u); kasten(x, W / 2 - 330 * u, 580 * u, 660 * u, 190 * u, 24 * u); marke(x, sponsor, W / 2 - 290 * u, 605 * u, 580 * u, 140 * u); }
    x.fillStyle = '#fff'; x.textAlign = 'center'; schrift(x, 'Ganzer Matchbericht auf www.fcf.ch', 34 * u, 0, 600); x.fillText('Ganzer Matchbericht auf www.fcf.ch', W / 2, sponsor ? 860 * u : 680 * u);
  }
  /* sponsor: null oder {firma, logo: Blob oder null}. weiter(0 bis 1) meldet den Fortschritt, signal bricht ab. */
  async function bearbeiten(datei, sponsor, weiter, signal) {
    if (!window.VideoEncoder || !window.VideoDecoder || !window.OffscreenCanvas) throw new Error('Dieser Browser kann das Logo nicht einsetzen');
    const MB = await import(HIER + 'mediabunny.min.mjs'), url = sponsor?.logo ? URL.createObjectURL(sponsor.logo) : '';
    let wach, aus, lesen;
    try {
      const [logo, grund, marken] = await Promise.all([bild(HIER + '../logo.png'), bild(HIER + '../heimspiele/hintergrund.jpg'), url ? bild(url).catch(() => null) : null, ...[600, 700].map(w => document.fonts.load(`${w} 20px "FCF Bericht"`).catch(() => {}))]);
      const s = sponsor && {firma: sponsor.firma, bild: marken};
      lesen = new MB.Input({formats: MB.ALL_FORMATS, source: new MB.BlobSource(datei)});
      const v = await lesen.getPrimaryVideoTrack().catch(() => null), a = v && await lesen.getPrimaryAudioTrack(); if (!v) throw new Error('In dieser Datei ist kein Video'); if (!await v.canDecode()) throw new Error('Dieser Browser kann das Video nicht lesen');
      const hoch = Math.min(v.displayHeight, 1080), H = hoch - hoch % 2, W0 = Math.round(v.displayWidth * H / v.displayHeight), W = W0 - W0 % 2, dauer = await v.computeDuration();
      const bitrate = Math.round(3.8e6 * W * H / 2073600) + 3e5; if (!await MB.canEncodeVideo('avc', {width: W, height: H, bitrate})) throw new Error('Dieses Gerät kann das Logo nicht einsetzen');
      try { wach = await navigator.wakeLock?.request('screen'); } catch (e) {}
      const c = new OffscreenCanvas(W, H), x = c.getContext('2d', {alpha: false}), r = new OffscreenCanvas(W, H); rahmen(r.getContext('2d'), W, H, logo, s);
      aus = new MB.Output({format: new MB.Mp4OutputFormat({fastStart: 'in-memory'}), target: new MB.BufferTarget()});
      const vs = new MB.CanvasSource(c, {codec: 'avc', bitrate, keyFrameInterval: 2}); aus.addVideoTrack(vs);
      const as = a?.codec && new MB.EncodedAudioPacketSource(a.codec); if (as) aus.addAudioTrack(as); await aus.start();
      const halt = () => { if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError'); };
      const ton = async () => { if (!as) return; const decoderConfig = await a.getDecoderConfig(); let n = 0; for await (const p of new MB.EncodedPacketSink(a).packets()) { halt(); if (p.timestamp >= 0) await as.add(p, n++ ? undefined : {decoderConfig}); } as.close(); };
      const film = async () => {
        let ende = 0, letzte = -1; /* An Schnittstellen haben Dateien teils doppelte oder zurückspringende Zeiten, solche Bilder fallen weg */
        for await (const f of new MB.VideoSampleSink(v).samples()) { const t = Math.max(0, f.timestamp), d = Math.max(.001, f.duration || 1 / 30); try { halt(); if (t < letzte + .005) continue; f.draw(x, 0, 0, W, H); } finally { f.close(); } x.drawImage(r, 0, 0); await vs.add(t, d); letzte = t; ende = t + d; weiter(Math.min(.99, ende / (dauer + SCHLUSS))); }
        schluss(x, W, H, logo, grund, s); for (let i = 0; i < SCHLUSS * 5; i++) await vs.add(Math.max(ende, letzte + .005) + i / 5, 1 / 5); vs.close();
      };
      await Promise.all([ton(), film()]); await aus.finalize(); weiter(1); return new Blob([aus.target.buffer], {type: 'video/mp4'});
    } catch (e) { if (aus) await aus.cancel().catch(() => {}); throw e; }
    finally { if (url) URL.revokeObjectURL(url); wach?.release?.(); lesen?.dispose?.(); }
  }
  /* Ein Stück ab «von» schicken. Antwort: {id} wenn fertig, {von} wenn YouTube noch Daten will. */
  const schicke = (url, blob, von, weiter, signal) => new Promise((ok, err) => {
    const r = new XMLHttpRequest(), ab = () => r.abort(), frage = von < 0; r.open('PUT', url); r.setRequestHeader('Content-Range', frage ? `bytes */${blob.size}` : `bytes ${von}-${blob.size - 1}/${blob.size}`);
    if (!frage) { r.setRequestHeader('Content-Type', 'video/mp4'); r.upload.onprogress = e => weiter((von + e.loaded) / blob.size); } signal?.addEventListener('abort', ab, {once: true});
    r.onloadend = () => {
      signal?.removeEventListener('abort', ab); if (signal?.aborted) return err(new DOMException('Abgebrochen', 'AbortError'));
      if (r.status === 200 || r.status === 201) { let id = ''; try { id = JSON.parse(r.responseText).id; } catch (e) {} return id ? ok({id}) : err(Object.assign(new Error('YouTube hat keine Adresse zurückgegeben'), {endgueltig: true})); }
      if (r.status === 308) { const m = /-(\d+)$/.exec(r.getResponseHeader('Range') || ''); return ok({von: m ? +m[1] + 1 : 0}); }
      err(Object.assign(new Error('Das Hochladen auf YouTube hat nicht geklappt'), {endgueltig: r.status >= 400 && r.status < 500}));
    };
    r.send(frage ? null : von ? blob.slice(von) : blob);
  });
  async function laden(url, blob, weiter, signal) {
    let von = 0, fehler = 0;
    for (;;) {
      try { const a = await schicke(url, blob, von, weiter, signal); if (a.id) return a.id; von = a.von; }
      catch (e) { if (e.name === 'AbortError' || e.endgueltig || ++fehler > 5) throw e; await new Promise(ok => setTimeout(ok, 1500 * fehler)); von = -1; }
    }
  }
  window.fcfVideo = {bearbeiten, laden};
})();
