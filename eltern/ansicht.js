/* Ansicht der Elternseite «Matchprogramm und Live-Stand». Gemeinsam für eltern/index.html und die Vorschau in aufstellung/index.html.
   Daten d kommen von der Datenbankfunktion au_seite (supabase/aufstellung.sql). Was jemand nicht sehen darf, fehlt darin schon, hier wird nichts versteckt.
   d = {team, voll, mehr, fo, le, spiel: {id, datum, zeit, gegner, ort, sz, halte, raus, ab, u, tore, info, auf, tak, jetzt, namen}} */
(function () {
  const BASIS = document.currentScript.src.replace(/eltern\/ansicht\.js.*$/, '');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const CSS = `@font-face{font-family:FCFK;font-weight:800;font-style:italic;font-display:swap;src:url(${BASIS}fonts/roboto-condensed-latin-800-italic.woff2) format("woff2")}
.fe-k{color:#fff;padding:16px;background:linear-gradient(100deg,rgba(176,8,14,.93),rgba(196,10,14,.6)),#c40a0e url(${BASIS}heimspiele/hintergrund.jpg) 50% 45%/cover}
.fe-o{display:flex;justify-content:space-between;align-items:center;gap:10px}.fe-o img{height:54px;display:block}.fe-o b{font:italic 800 19px/1 FCFK,Arial Narrow,sans-serif;text-transform:uppercase;letter-spacing:.4px;background:#fff;color:#b00d10;padding:7px 14px;transform:skewX(-9deg)}.fe-o i{display:block;transform:skewX(9deg)}
.fe-r{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:10px;align-items:center;margin:16px 0 12px;text-align:center}.fe-r b{font:italic 800 clamp(17px,4.7vw,25px)/1.05 FCFK,Arial Narrow,sans-serif;text-transform:uppercase;overflow-wrap:break-word}.fe-r strong{font:italic 800 48px/1 FCFK,Arial Narrow,sans-serif;background:#111;padding:4px 12px;border-radius:4px;transform:skewX(-6deg);font-variant-numeric:tabular-nums}.fe-r .vs{font-size:22px;background:none;padding:0}
.fe-u{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.fe-u span{background:#fff;color:#111;font-weight:600;font-size:14px;padding:5px 10px;border-radius:4px}.fe-u .li{background:#111;color:#fff}
.fe-b{color:#1c2230;font-size:16px;line-height:1.45}.fe-b h2{font-size:18px;margin:20px 0 6px}.fe-b h2:first-child{margin-top:0}.fe-b h3{font-size:16px;margin:14px 0 6px}.fe-b table{border-collapse:collapse;width:100%}.fe-b th,.fe-b td{text-align:left;vertical-align:top;padding:6px 6px 6px 0;border-bottom:1px solid #e3e6eb}.fe-b .i th{width:105px;color:#5c667a;font-weight:500}
.fe-z{background:#fff4d6;border-left:5px solid #ffb02e;padding:10px 12px;white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0 0}.fe-b figure{margin:0}.fe-b figcaption{font-weight:600;font-size:14px;margin-bottom:3px}.fe-b svg{display:block;width:100%}.fe-g{display:grid;grid-template-columns:1fr 1fr;gap:10px}.fe-d{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}.fe-e{max-width:420px}
.fe-t{display:grid;grid-template-columns:42px 48px 1fr;gap:6px;padding:8px 0;border-top:1px solid #e3e6eb}.fe-t em{font-style:normal;color:#5c667a}.fe-t.n{color:#5c667a}.fe-t small{font-size:14px;color:#5c667a}`;
  const ZN = ['Hinten', 'Mitte', 'Vorne'];
  const wer = (d, i) => esc(d.spiel.namen?.[i] || '');
  /* Spielminute: rechnet mit der Uhr des Servers (ab = Unterschied in ms) und bleibt an jeder Pause stehen, auch wenn das Handy am Spielfeld aus ist */
  function minute(s, ab = 0) { const u = s.u; if (!u) return 0; const halt = (s.halte || []).find(h => h > u.base + 1e-6) ?? s.sz; return Math.min(u.on ? halt : s.sz, Math.max(0, u.base + (u.on ? Math.max(0, Date.now() + ab - u.at) / 60000 : 0))); }
  const laeuft = (s, ab) => !!s.u?.on && !(s.halte || []).some(h => Math.abs(h - minute(s, ab)) < 1e-6 && h > s.u.base + 1e-6);
  const lage = (s, ab) => { const e = minute(s, ab); return e >= s.sz - 1e-6 && e ? 'Spielende' : laeuft(s, ab) ? Math.min(s.sz, Math.floor(e + 1e-6) + 1) + '. Minute' : e || s.u?.on ? 'Pause' : ''; };
  const stand = s => (s.tore || []).reduce((a, x) => (a[x.wir ? 0 : 1]++, a), [0, 0]);
  const tag = (d, lang) => d ? new Date(d + 'T12:00').toLocaleDateString('de-CH', lang ? {weekday: 'long', day: 'numeric', month: 'long'} : {weekday: 'short', day: 'numeric', month: 'numeric'}) : 'Datum offen';
  function banner(d, ab) {
    const s = d.spiel, l = lage(s, ab), [w, g] = stand(s), da = l && s.tore;
    return `<div class="fe-k"><div class="fe-o"><b><i>Matchprogramm</i></b><img src="${BASIS}logo.png" alt="FC Frauenfeld"></div><div class="fe-r"><b>FC Frauenfeld</b><strong class="${da ? '' : 'vs'}">${da ? w + ':' + g : 'gegen'}</strong><b>${esc(s.gegner || 'Gegner')}</b></div><div class="fe-u">${da ? `<span class="li">${laeuft(s, ab) ? '● Live, ' + l : l}</span>` : `<span>${tag(s.datum, 1)}</span><span>${s.zeit ? 'Anpfiff ' + esc(s.zeit) + ' Uhr' : 'Anpfiff offen'}</span>`}${s.ort ? `<span>${esc(s.ort)}</span>` : ''}</div></div>`;
  }
  /* Spielfeld als Bild: P = [[x, y, Text im Kreis, Tor?, Name, ganzer Name]]. data-w = ganzer Name, darüber zeigt die Elternseite das Foto, f = Phase (m0 bis o2) */
  const feld = (P, f) => `<svg viewBox="0 0 100 138" role="img" aria-label="Spielfeld"><rect width="100" height="138" rx="4" fill="#23804a"/>${f ? `<rect x="4" y="${[91, 47.6, 4][f[1]]}" width="92" height="43" fill="#fff" opacity=".2"/>` : ''}<g fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".6"><path d="M4 4H96V134H4ZM4 69H96M26 4V20H74V4M26 134V118H74V134"/><circle cx="50" cy="69" r="11"/></g>${f ? `<circle cx="${f[0] === 'm' ? 94 : 6}" cy="${f[0] === 'm' ? 132 : 6}" r="3.6" fill="#fff" stroke="#111"/>` : ''}${P.map(([x, y0, t, tor, name, ganz]) => { x = +x; const y = y0 * 1.38, b = (name || '').length * 2.7 + 4, nx = Math.min(98 - b / 2, Math.max(2 + b / 2, x)); return `<g${ganz ? ` data-w="${esc(ganz)}"` : ''}><circle cx="${x}" cy="${y}" r="6.3" fill="${tor ? '#2b2f38' : '#b80f2a'}" stroke="#fff" stroke-width="1.2"/><text x="${x}" y="${y + 1.9}" font-size="5.4" font-weight="700" fill="#fff" text-anchor="middle">${esc(t)}</text>${name ? `<rect x="${nx - b / 2}" y="${y + 7}" width="${b}" height="6.2" rx="1.6" fill="#fff"/><text x="${nx}" y="${y + 11.6}" font-size="4.6" font-weight="600" fill="#111" text-anchor="middle">${esc(name)}</text>` : ''}</g>`; }).join('')}</svg>`;
  /* Lange Vornamen kürzen, damit sich die Schilder auf dem Feld nicht überdecken: «Sarah Maria» wird «Sarah M.» */
  const kurz = n => n && n.length > 9 && n.includes(' ') ? n.replace(/^(\S+)\s+(\S).*$/, '$1 $2.') : n;
  /* 9er und 7er: nur das Viertel, das läuft. Vor dem Spiel das erste, in der Pause das nächste. -1 = alle, wenn die Uhr am Spieltag nicht freigegeben ist. */
  const viertel = (s, ab) => { const n = s.auf?.felder.length || 0; if (n < 2) return 0; if (!s.u) return s.datum > new Date().toLocaleDateString('sv', {timeZone: 'Europe/Zurich'}) ? 0 : -1; const e = minute(s, ab); return Math.min(n - 1, (s.halte || []).filter(h => h <= e + 1e-6).length); };
  function programm(d, ab = 0, tipp = '') {
    const s = d.spiel, a = s.auf, z = (x, l) => l ? `<tr><th>${x}</th><td>${esc(l)}</td></tr>` : '', mit = P => P.map(([x, y, i, tor]) => [x, y, a.nr?.[i] || '', tor, kurz(s.namen?.[i]), s.namen?.[i]]), nn = i => `<span data-w="${wer(d, i)}">${`${esc(a.nr?.[i] || '')} ${wer(d, i)}`.trim()}</span>`;
    let h = '';
    if (s.info) h += `<table class="i">${z('Treffpunkt', s.info.treff)}${z('Mitnehmen', s.info.mit)}</table>${s.info.ziel ? `<p class="fe-z"><b>Darauf achten wir</b><br>${esc(s.info.ziel)}</p>` : ''}`;
    if (a) {
      const v = viertel(s, ab), felder = v < 0 ? a.felder : a.felder.length > 1 ? [{...a.felder[v], t: 'Aufstellung, ' + a.felder[v].t}] : a.felder;
      h += felder.length > 1 ? `<h2>Aufstellung</h2><div class="fe-g">${felder.map(f => `<figure><figcaption>${esc(f.t)}</figcaption>${feld(mit(f.p))}</figure>`).join('')}</div>` : felder.map(f => `<h2>${esc(f.t)}</h2><div class="fe-e">${feld(mit(f.p))}</div>`).join('');
      h += tipp;
      if (a.bank?.length) h += `<p><b>Bank:</b> ${a.bank.map(nn).join(', ')}</p>`;
      if (a.bloecke) h += `<h2>Blöcke</h2><p>Im Block wechselt ihr euch ab und spielt alle gleich viel.</p>${a.bloecke.map(([n, l]) => `<p><b>${esc(n)}:</b> ${l.map(nn).join(', ')}</p>`).join('')}`;
    }
    if (s.tak) h += `<h2>Unsere Taktik ${esc(s.tak.f)}</h2><p>Die Kürzel sind deine Position. Die helle Zone zeigt, wo wir gerade spielen.</p>${[['m', 'Wir haben den Ball'], ['o', 'Der Gegner hat den Ball']].map(([b, x]) => `<h3>${x}</h3><div class="fe-d">${ZN.map((n, k) => `<figure><figcaption>${n}</figcaption>${feld(s.tak.p[b + k] || [], b + k)}</figure>`).join('')}</div>`).join('')}`;
    return h;
  }
  const torText = (x, gegner) => x.wir ? x.eigen ? 'Eigentor des Gegners' : `Tor für Frauenfeld${x.s ? `: <b>${esc(x.s)}</b>` : ''}${x.a ? `<br><small>Assist ${esc(x.a)}</small>` : ''}` : `Tor für ${esc(gegner || 'den Gegner')}`;
  function verlauf(d, ab) {
    const s = d.spiel, e = minute(s, ab); if (!lage(s, ab)) return '<p>Hier siehst du ab dem Anpfiff den Stand und die Tore.</p>';
    let w = 0, g = 0; const v = (s.halte || []).length === 4, Z = [[0, '', '', 'Anpfiff', 1], ...(s.halte || []).filter(h => h <= e + 1e-6).map((h, k) => [h + .5, '', '', h >= s.sz ? 'Spielende' : v ? `Ende ${k + 1}. Viertel` : 'Pause', 1]),
      ...(s.tore || []).map(x => { x.wir ? w++ : g++; return [x.m ?? 0, x.m ? x.m + "'" : '', w + ':' + g, torText(x, s.gegner), 0]; })].map((z, i) => [...z, i]).sort((a, b) => b[0] - a[0] || b[5] - a[5]);
    const j = s.jetzt && e < s.sz ? s.jetzt.filter(x => x[0] <= e + 1e-6).at(-1)?.[1].map(i => wer(d, i)).filter(Boolean).map(n => `<span data-w="${n}">${n}</span>`) : null;
    return `<h2>Spielverlauf</h2>${Z.map(z => `<div class="fe-t ${z[4] ? 'n' : ''}"><em>${z[1]}</em><b>${z[2]}</b><span>${z[3]}</span></div>`).join('')}${j?.length ? `<h2>Jetzt auf dem Feld</h2><p>${j.join(', ')}</p>` : ''}`;
  }
  const WAS = {info: 'Treffpunkt', auf: 'Aufstellung', tak: 'Taktik', tore: 'Stand und Tore', nam: 'Namen', fo: 'Fotos', le: 'das Spiel «Namen lernen»'};
  const mehr = l => ['info', 'auf', 'tak', 'tore', 'nam', 'fo', 'le'].filter(k => l.includes(k)).map(k => WAS[k]).join(', ').replace(/, ([^,]*)$/, ' und $1');
  window.FCFE = {CSS, BASIS, esc, banner, programm, verlauf, minute, laeuft, lage, viertel, stand, tag, mehr};
})();
