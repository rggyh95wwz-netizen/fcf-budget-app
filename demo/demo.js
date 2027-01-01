/* Demo von FCF Staff: index.html?demo (Rolle wählen mit &rolle=trainer usw.).
   Die Seite läuft mit erfundenen Daten aus daten.js. Diese Datei ersetzt den Weg zur Datenbank vollständig: fetch wird hier beantwortet, eine Regel im Browser (CSP)
   lässt keine Verbindung zu einem anderen Server zu, und der Speicher der echten App auf demselben Gerät wird weder gelesen noch geschrieben.
   Änderungen bleiben in diesem Tab bis «Zurücksetzen» oder bis der Tab geschlossen wird. Die Rechte der echten App setzt die Datenbank durch (supabase/*.sql),
   hier sind sie nur nachgestellt (SICHT), damit jede Rolle etwa das Richtige sieht. */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), DATEN = window.FCF_DEMO_DATEN, KEY = 'fcf_demo_v1';
  if (!DATEN) return;   // index.html bricht dann ab, die echte App startet nicht
  /* Einfaches Passwort, damit die Demo nicht jedem Besucher offen steht. Kein echter Schutz: Code und erfundene Daten liegen im öffentlichen Repo.
     Neues Passwort: SHA-256 von «fcf-demo:» und dem Passwort in Kleinbuchstaben hier eintragen. Das Gerät merkt sich die Eingabe. */
  const PASS = '329ce47b1d662782f8bb569f77ba6663f7fd9ebb8e805176944c12d4d8311e21', PASS_KEY = 'fcf_demo_pass';
  let frei = false; try { frei = localStorage.getItem(PASS_KEY) === PASS; } catch (e) {}
  if (!frei) {
    window.FCF_DEMO_SPERRE = () => {   // Aufruf aus index.html, danach bricht das Skript der App ab
      document.title = 'FCF Staff Demo';
      document.body.innerHTML = '<style>#dp{max-width:340px;margin:14vh auto 0;padding:0 20px;font:16px/1.45 Roboto,system-ui,sans-serif;text-align:center}#dp h1{font-size:22px;margin:14px 0 4px}#dp input,#dp button{width:100%;box-sizing:border-box;font:inherit;min-height:48px;border-radius:10px;margin-top:10px;padding:0 14px}#dp label{display:block;text-align:left;margin-top:20px}#dp input{border:1px solid var(--line);background:var(--panel);color:var(--text)}#dp button{border:0;background:#c8102e;color:#fff;font-weight:600;cursor:pointer}#dp :focus-visible{outline:3px solid #ffd23f;outline-offset:2px}#dp [role=alert]{min-height:24px;margin:10px 0 0}</style>'
        + '<form id="dp"><img src="logo.png" alt="FC Frauenfeld" width="72"><h1>FCF Staff Demo</h1><div>Ganze App mit erfundenen Daten</div><label for="dpw">Passwort</label><input id="dpw" type="password" autocomplete="off" autocapitalize="none" required autofocus><button>Öffnen</button><p role="alert"></p></form>';
      const f = document.getElementById('dp'), feld = f.querySelector('input'); feld.focus();
      f.onsubmit = async e => {
        e.preventDefault(); const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fcf-demo:' + feld.value.trim().toLowerCase())))].map(x => x.toString(16).padStart(2, '0')).join('');
        if (h !== PASS) { f.querySelector('[role=alert]').textContent = 'Das Passwort stimmt nicht.'; feld.select(); return; }
        try { localStorage.setItem(PASS_KEY, h); } catch (x) {} location.reload();
      };
    };
    return;
  }
  const PERSON = {admin: 'x2', geschaeftsstelle: 'x13', sportchef: 'x4', vorstand: 'x5', trainer: 'x1', funktionaer: 'x7', shop: 'x14', medien: null};
  const NAMEN = {admin: 'Admin', geschaeftsstelle: 'Geschäftsstelle', sportchef: 'Sportchef', vorstand: 'Vorstand', trainer: 'Trainer', funktionaer: 'Funktionär', shop: 'Shop', medien: 'Medien und Matchberichte'};
  const rolle = Object.hasOwn(PERSON, q.get('rolle')) ? q.get('rolle') : 'admin', ich = PERSON[rolle];
  const BASIS = new URL('demo/db', location.href.split(/[?#]/)[0]).href, kopie = x => JSON.parse(JSON.stringify(x));

  /* 1. Keine Verbindung nach aussen. Nur die Bibliotheken für PDF und Excel kommen von cdnjs. */
  const csp = document.createElement('meta'); csp.httpEquiv = 'Content-Security-Policy';
  csp.content = "connect-src 'self' data: blob:; img-src 'self' data: blob:; media-src 'self' data: blob:; frame-src 'self' blob: data:; form-action 'self'; worker-src 'self' blob:";
  document.head.append(csp);

  /* 2. Eigener Speicher statt localStorage, eigene Uhr. Gilt auch für den Rahmen der Aufstellung. */
  const echt = window.sessionStorage, speicher = start => {
    const m = new Map(Object.entries(start || {}));
    const api = {getItem: k => m.has(String(k)) ? m.get(String(k)) : null, setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: k => { m.delete(String(k)); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null};
    return new Proxy(api, {get: (t, k) => k === 'length' ? m.size : k in t ? t[k] : m.get(k), set: (t, k, v) => { m.set(String(k), String(v)); return true; }, has: (t, k) => k in t || m.has(k),
      deleteProperty: (t, k) => { m.delete(k); return true; }, ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: (t, k) => m.has(k) ? {value: m.get(k), writable: true, enumerable: true, configurable: true} : undefined});
  };
  const mail = DATEN.tabellen.benutzer.find(b => ich ? b.personId === ich : b.rolle === rolle).email, versatz = Date.parse(DATEN.jetzt) - Date.now();
  const lokal = speicher({fcf_budget_sb_v1: JSON.stringify({access_token: 'demo', refresh_token: 'demo', expires_at: 9e9, email: mail}), fcf_budget_sb_cfg_v1: JSON.stringify({url: BASIS, key: 'demo'}), fcf_sc: '', fcf_auf_team: 'FF14'}), sitzung = speicher({fcf_ansicht_gewaehlt: mail});   // keine Frage nach der Ansicht beim Start
  function rahmen(w) {
    Object.defineProperty(w, 'localStorage', {value: lokal, configurable: true}); Object.defineProperty(w, 'sessionStorage', {value: sitzung, configurable: true});
    const Echt = w.Date; w.Date = class Date extends Echt { constructor(...a) { if (a.length) super(...a); else super(Echt.now() + versatz); } static now() { return Echt.now() + versatz; } };
  }
  rahmen(window);
  window.addEventListener('storage', e => e.stopImmediatePropagation(), true);   // Abmelden in der echten App betrifft die Demo nicht
  try { delete Navigator.prototype.serviceWorker; } catch (e) {}   // keine Mitteilungen aus der Demo
  /* Die App räumt ihre Adresse auf. «demo» muss stehen bleiben, sonst öffnet Neuladen die echte App. */
  const adresse = history.replaceState.bind(history); history.replaceState = (z, t, u) => { const n = new URL(u ?? location.href, location.href); if (!n.searchParams.has('demo')) n.search = '?demo&rolle=' + rolle; adresse(z, t, n.href); };
  try { Object.defineProperty(window, 'indexedDB', {value: {open: () => { const r = {}; setTimeout(() => r.onerror?.({}), 0); return r; }}, configurable: true}); } catch (e) {}

  /* 3. Nachgestellte Datenbank */
  let T; try { T = JSON.parse(echt.getItem(KEY)); } catch (e) {}
  T ||= kopie(DATEN.tabellen);
  const merken = () => { try { echt.setItem(KEY, JSON.stringify(T)); } catch (e) {} };
  const LEITUNG = ['admin', 'sportchef', 'geschaeftsstelle', 'vorstand'].includes(rolle), R = {...DATEN.alle, ...(LEITUNG ? DATEN.leitung : DATEN.team)};
  const teams = () => new Set(T.zuordnungen.filter(z => z.personId === ich).map(z => z.teamId));
  const eigene = r => r.personId === ich, team = r => teams().has(r.teamId), nie = () => false, nur = (...l) => l.includes(rolle) ? null : nie;
  /* Wer welche Zeilen sieht. null = alle, Funktion = Bedingung */
  const SICHT = {
    personen_privat: rolle === 'admin' ? null : r => r.id === ich, benutzer: ['admin', 'geschaeftsstelle'].includes(rolle) ? null : r => r.email === mail,
    personen: LEITUNG ? null : r => r.id === ich || T.zuordnungen.some(z => z.personId === r.id && teams().has(z.teamId)), zuordnungen: LEITUNG ? null : eigene,
    teambudget: LEITUNG ? null : team, team_eckdaten: LEITUNG ? null : r => r.teamId === '_PARAM' || team(r), ausgaben: LEITUNG ? null : team, spesen_abr: LEITUNG ? null : team, material_buchungen: LEITUNG ? null : team,
    erfassung: LEITUNG ? null : r => T.zuordnungen.some(z => z.id === r.zuordnungId && z.personId === ich), belege: LEITUNG ? null : eigene, gutscheine: LEITUNG ? null : eigene, vereinbarungen: LEITUNG ? null : eigene,
    mitglieder: LEITUNG ? null : r => r.appTeams.some(t => teams().has(t)), spieler: LEITUNG ? null : team, bewertungen: LEITUNG ? null : team, anwesenheit: LEITUNG ? null : team, defekte: LEITUNG ? null : r => r.von === mail,
    anmeldungen: nur('admin', 'geschaeftsstelle'), beitrag_person: nur('admin', 'geschaeftsstelle'), abgleich: nur('admin', 'geschaeftsstelle'), cc_mitglieder: nur('admin', 'geschaeftsstelle'), mail_log: nur('admin'),
    budget_log: LEITUNG ? null : nie, sponsoren: LEITUNG ? null : nie, sponsor_vertraege: LEITUNG ? null : nie, sponsor_rechnungen: LEITUNG ? null : nie, kinder_beitraege: LEITUNG ? null : nie,
  };
  const wert = (v, x) => x === 'null' ? v == null : x === 'true' ? v === true : x === 'false' ? v === false : String(v) === x;
  const liste = s => (s.match(/"[^"]*"|[^,]+/g) || []).map(x => x.replace(/^"|"$/g, '')), text = s => s.replace(/^"(.*)"$/, '$1');
  function bedingung(feld, b) {
    if (b.startsWith('not.')) { const f = bedingung(feld, b.slice(4)); return r => !f(r); }
    const i = b.indexOf('.'), op = b.slice(0, i), x = b.slice(i + 1), v = r => r[feld], z = (a, c) => typeof a === 'number' ? a - Number(c) : /^\d{4}-\d\d-\d\dT/.test(a) && /^\d{4}-\d\d-\d\dT/.test(c) ? Date.parse(a) - Date.parse(c) : String(a ?? '').localeCompare(c);
    switch (op) {
      case 'eq': return r => wert(v(r), text(x)); case 'neq': return r => v(r) != null && !wert(v(r), text(x)); case 'is': return r => wert(v(r) ?? null, x);
      case 'in': { const l = liste(x.replace(/^\(|\)$/g, '')); return r => l.includes(String(v(r))); }
      case 'gt': return r => v(r) != null && z(v(r), x) > 0; case 'gte': return r => v(r) != null && z(v(r), x) >= 0; case 'lt': return r => v(r) != null && z(v(r), x) < 0; case 'lte': return r => v(r) != null && z(v(r), x) <= 0;
      case 'like': case 'ilike': { const re = new RegExp('^' + x.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$', 'i'); return r => re.test(v(r) ?? ''); }
      case 'cs': { const l = liste(x.replace(/^\{|\}$/g, '')); return r => l.every(y => (v(r) || []).includes(y)); }
      default: return () => true;
    }
  }
  const OHNE = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
  function filter(p) {
    const l = [...p].filter(([k]) => !OHNE.has(k)).map(([k, v]) => k === 'or' ? (() => { const o = (v.slice(1, -1).match(/(?:[^,(]|\([^)]*\))+/g) || []).map(t => { const i = t.indexOf('.'); return bedingung(t.slice(0, i), t.slice(i + 1)); }); return r => o.some(f => f(r)); })() : bedingung(k, v));
    return r => l.every(f => f(r));
  }
  const antwort = (daten, status = 200) => new Response(status === 204 || daten === undefined ? null : JSON.stringify(daten), {status, headers: {'Content-Type': 'application/json'}});
  const NEIN = 'In der Demo ausgeschaltet: Diese Aktion läuft in der Datenbank des Vereins';
  function tabelle(name, p, o) {
    const alle = T[name] ||= [], sicht = SICHT[name], art = (o.method || 'GET').toUpperCase(), f = filter(p), passt = r => (!sicht || sicht(r)) && f(r), h = new Headers(o.headers || {}), zurueck = /representation/.test(h.get('Prefer') || '');
    if (art === 'GET' || art === 'HEAD') {
      let l = alle.filter(passt); const ord = p.get('order');
      if (ord) { const k = ord.split(',').map(x => x.split('.')); l = l.slice().sort((a, b) => { for (const [c, ...d] of k) { const x = a[c], y = b[c]; if (x === y) continue; const s = x == null ? 1 : y == null ? -1 : typeof x === 'number' ? x - y : String(x).localeCompare(String(y)); if (s) return x == null || y == null ? (d.includes('nullsfirst') ? -s : s) : d.includes('desc') ? -s : s; } return 0; }); }
      const ra = (h.get('Range') || '').match(/^(\d+)-(\d+)/), von = ra ? +ra[1] : +p.get('offset') || 0, bis = ra ? +ra[2] + 1 : p.has('limit') ? von + +p.get('limit') : Infinity;
      return antwort(l.slice(von, bis));
    }
    const body = o.body ? JSON.parse(o.body) : null; let l = [];
    if (art === 'POST') {
      const k = (p.get('on_conflict') || (alle[0] && 'id' in alle[0] ? 'id' : '')).split(',').filter(Boolean).map(decodeURIComponent);
      l = [body].flat().map(n => { const a = k.length && k.every(x => n[x] != null) && alle.find(r => k.every(x => String(r[x]) === String(n[x]))); if (a) return Object.assign(a, n); const neu = {...('id' in n || !alle[0] || !('id' in alle[0]) ? {} : {id: 'demo' + Math.random().toString(36).slice(2, 10)}), erstellt: new Date().toISOString(), ...n}; if (name === 'defekte') neu.von ||= mail; alle.push(neu); return neu; });
    } else if (art === 'PATCH') { l = alle.filter(passt); l.forEach(r => Object.assign(r, body)); }
    else if (art === 'DELETE') { l = alle.filter(passt); T[name] = alle.filter(r => !l.includes(r)); }
    merken(); return antwort(zurueck ? l : undefined, zurueck ? 200 : 204);
  }
  const RPC = {
    app_info: () => ({rolle: rolle === 'medien' ? null : rolle, personId: ich, email: mail, version: 1}), data_version: () => 1,
    mb_start: () => { const t = T.zuordnungen.filter(z => z.personId === ich).map(z => z.teamId); return {nur: rolle === 'medien', name: mail.split('.')[0].replace(/^./, c => c.toUpperCase()), leitung: LEITUNG, verein: LEITUNG, teams: R.mbTeams.filter(x => LEITUNG || rolle === 'medien' || t.includes(x.id))}; },
    mb_alles: () => ({...R.mb_alles, leitung: LEITUNG, verein: LEITUNG, pin: ['admin', 'geschaeftsstelle'].includes(rolle)}),
    mb_plan: () => null, mb_pin_ordnung: () => null, push_aus: () => null, benutzer_mfa: () => R.benutzer_mfa || [], tr_offen: () => R.tr_liste.filter(x => x.status === 'neu').length,
    /* Nummern der Mädchenteams, vereinfacht nachgestellt (supabase/tenue_nummern.sql) */
    tn_liste: () => { const l = T.tenue_nummern ||= [], pool = T.spieler.filter(s => s.aktiv && ['FF11', 'FF14'].includes(s.teamId)).map(s => ({...s, jahr: +s.geb.slice(0, 4)})).sort((a, b) => a.jahr - b.jahr || a.nachname.localeCompare(b.nachname)), nr = id => l.find(x => x.spielerId === id);
      for (const p of pool) if (!nr(p.id)) for (let k = 2; k < 100; k++) if (!pool.some(o => nr(o.id)?.nr === k && Math.abs(o.jahr - p.jahr) < 4)) { l.push({spielerId: p.id, nr: k, gedrucktAm: k === 3 || k === 6 ? DATEN.jetzt : null}); break; }
      merken(); const lt = ['admin', 'geschaeftsstelle', 'sportchef'].includes(rolle);
      return {schieben: rolle !== 'shop', drucken: lt || rolle === 'shop', entsperren: lt, spieler: pool.map(p => ({id: p.id, vorname: p.vorname, nachname: p.nachname, jahr: p.jahr, team: /FF-?0?9/.test(p.ccTeam) ? 'FF09' : p.teamId, nr: nr(p.id).nr, gedruckt: nr(p.id).gedrucktAm}))}; },
    tn_setzen: a => { const l = T.tenue_nummern, j = id => +T.spieler.find(s => s.id === id).geb.slice(0, 4); l.filter(x => x.nr === a.neu && Math.abs(j(x.spielerId) - j(a.sid)) < 4).forEach(x => { x.nr = a.alt; }); l.find(x => x.spielerId === a.sid).nr = a.neu; merken(); return null; },
    tn_gedruckt: a => { T.tenue_nummern.find(x => x.spielerId === a.sid).gedrucktAm = a.an ? new Date().toISOString() : null; merken(); return null; },
    au_team_holen: a => { let x = T.au_team.find(r => r.teamId === a.tid); if (!x) { x = {teamId: a.tid, n: 9, sz: {}, nummern: {}, taktik: {}, an: false, sicht: {tore: 2, nam: 1, info: 1, auf: 1, tak: 1, jetzt: 0, fo: 1, le: 0}, ohne: [], pin: '123456', schluessel: '11111111-1111-4111-8111-111111111111'}; T.au_team.push(x); } return x; },
    au_team_speichern: a => { Object.assign(T.au_team.find(r => r.teamId === a.tid), a.d); merken(); return null; },
    au_spiel_speichern: a => { const x = T.au_spiele.find(r => r.id === a.d.id), n = {...a.d, geaendert: new Date().toISOString()}; if (x) Object.assign(x, n); else T.au_spiele.push(n); merken(); return {geaendert: n.geaendert, zeile: n}; },
    au_spiel_loeschen: a => { T.au_spiele = T.au_spiele.filter(r => r.id !== (a.sid || a.id)); merken(); return null; },
    training_zugang_stand: () => null, training_zugang_weg: () => null, training_zugang_neu: () => 'fcf_' + 'demo'.repeat(16),
    mitglieder_sm: () => null, aushilfe_personen: () => R.aushilfe_personen,
  };
  const FN = {
    heimspiele: () => DATEN.heimspiele, sportmember: () => DATEN.sportmember, mail: () => { meldung('Demo: Es wurde keine E-Mail verschickt'); return {ok: true, an: 'demo@example.ch'}; },
    /* Anmeldungen zum Training aus Sportmember, erfunden (Function «training») */
    training: o => { const tid = JSON.parse(o.body || '{}').teamId, k = T.mitglieder.filter(m => m.spieler && (m.appTeams || []).includes(tid)), staff = ['Lena Muster', 'Timo Beispiel'], tag = n => new Date(Date.parse(DATEN.jetzt) + n * 864e5).toISOString().slice(0, 10);
      const plan = [[0, {4: 'nein', 11: 'nein', 8: 'offen'}], [2, {1: 'nein', 4: 'nein', 6: 'nein', 9: 'nein', 3: 'offen', 8: 'offen'}], [7, {5: 'nein', 0: 'offen', 2: 'offen', 7: 'offen', 10: 'offen'}], [9, {11: 'nein', 8: 'offen'}]];
      return {zeit: DATEN.jetzt, trainings: plan.map(([n, w], i) => ({id: i + 1, start: tag(n) + 'T17:30:00+02:00', ende: tag(n) + 'T19:00:00+02:00', name: 'Training', ort: 'Kleine Allmend', weitere: 0,
        personen: [...k.map((m, j) => ({ccId: String(m.ccId), name: `${m.vorname} ${m.nachname}`, antwort: w[j] || 'ja', staff: false, am: w[j] === 'nein' ? tag(-1) + 'T19:40:00+02:00' : '', grund: w[j] === 'nein' && j === 4 ? 'Zahnarzt' : ''})), ...staff.map((s, j) => ({ccId: '', name: s, antwort: i === 1 && j ? 'nein' : 'ja', staff: true, am: '', grund: ''}))]}))}; },
    kalender: () => ({termine: [], spiele: []}), youtube: () => ({verbunden: false}),
  };
  const statisch = window.fetch.bind(window), offen = window.FCF_DEMO_OFFEN = [];   // offen: Anfragen ohne Beispieldaten, für die Prüfung
  const bildName = p => { const n = decodeURIComponent(String(p).split('/').pop()); return /^(k\d+\.jpg|logo\d\.png)$/.test(n) ? n : 'beleg.jpg'; }, signiert = p => '/object/public/patronate/' + bildName(p);
  async function beantworten(u, o) {
    let m;
    if ((m = u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/))) {
      const n = m[1], a = o.body ? JSON.parse(o.body) : {};
      if (Object.hasOwn(RPC, n)) return antwort(kopie(RPC[n](a) ?? null)); if (Object.hasOwn(R, n)) return antwort(R[n]);
      offen.push('rpc ' + n); return antwort({message: NEIN, code: 'DEMO'}, 400);
    }
    if ((m = u.pathname.match(/\/rest\/v1\/(\w+)/))) { if (!T[m[1]]) offen.push('tabelle ' + m[1]); return tabelle(m[1], u.searchParams, o); }
    if ((m = u.pathname.match(/\/functions\/v1\/([\w-]+)/))) { if (Object.hasOwn(FN, m[1])) return antwort(FN[m[1]](o)); offen.push('function ' + m[1]); return antwort({error: NEIN}, 400); }
    if (u.pathname.includes('/auth/v1/')) return u.pathname.includes('/logout') ? antwort(undefined, 204) : antwort({message: NEIN}, 400);
    if ((m = u.pathname.match(/\/storage\/v1\/(.*)/))) {
      const art = (o.method || 'GET').toUpperCase();
      if (m[1].startsWith('object/sign/')) { let j = {}; try { j = JSON.parse(o.body); } catch (e) {} return antwort(j.paths ? j.paths.map(p => ({path: p, signedURL: signiert(p)})) : {signedURL: signiert(m[1])}); }
      if (art !== 'GET') return antwort({Key: m[1]});
      return statisch(BASIS + '/storage/v1/' + (m[1].startsWith('object/public/') ? m[1] : 'object/public/patronate/' + bildName(m[1])));
    }
    return null;
  }
  window.fetch = async (ein, o = {}) => {
    const u = new URL(ein instanceof Request ? ein.url : ein, location.href), r = await beantworten(u, o); if (r) return r;
    if (['data:', 'blob:'].includes(u.protocol) || u.origin === location.origin && ['GET', 'HEAD'].includes((o.method || 'GET').toUpperCase())) return statisch(ein, o);
    offen.push('fremd ' + u.host + u.pathname); throw new TypeError(NEIN);
  };

  /* 4. Leiste mit Hinweis und Wahl der Rolle */
  function meldung(t) { setTimeout(() => { try { window.toast ? window.toast(t) : 0; } catch (e) {} }, 1200); }
  const wechsel = (r, neu) => { if (neu) echt.removeItem(KEY); window.onbeforeunload = null; location.href = location.pathname + '?demo&rolle=' + r; };
  document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = 'body{padding-top:var(--demoh,50px)}@media print{body{padding-top:0}}#demoleiste{position:fixed;top:0;left:0;right:0;z-index:36;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;justify-content:center;padding:7px 12px;background:#c8102e;color:#fff;font:16px/1.35 Roboto,system-ui,sans-serif}#demoleiste label{display:flex;gap:8px;align-items:center}#demoleiste select,#demoleiste button{font:inherit;font-size:16px;min-height:36px;padding:2px 10px;border-radius:8px;border:1px solid #fff;background:#fff;color:#1c2230;width:auto;cursor:pointer}@media(max-width:560px){#demoleiste label span{display:none}#demoleiste select{max-width:200px}#demoleiste{padding:5px 8px}}#demoleiste :focus-visible{outline:3px solid #ffd23f;outline-offset:2px}nav:not(.hnav){top:var(--demoh,50px);height:calc(100vh - var(--demoh,50px))}nav.hnav{top:calc(var(--demoh,50px) + 12px)!important;max-height:calc(100vh - var(--demoh,50px) - 24px)!important}#apptop{top:var(--demoh,50px)}#auf,html.rail #auf{top:var(--demoh,50px)}@media print{#demoleiste{display:none}}';
    const d = document.createElement('div'); d.id = 'demoleiste'; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'Demo');
    d.innerHTML = '<span><b style="letter-spacing:.08em">DEMO</b> mit erfundenen Daten</span><label><span>Ansicht als</span><select aria-label="Ansicht als">' + Object.entries(NAMEN).map(([k, n]) => `<option value="${k}"${k === rolle ? ' selected' : ''}>${n}</option>`).join('') + '</select></label><button type="button">Zurücksetzen</button>';
    d.querySelector('select').onchange = e => wechsel(e.target.value); d.querySelector('button').onclick = () => wechsel(rolle, true);
    document.head.append(s); document.body.prepend(d); new ResizeObserver(() => document.documentElement.style.setProperty('--demoh', d.offsetHeight + 'px')).observe(d); document.title = 'FCF Staff Demo';
  });
  window.FCF_DEMO = {url: BASIS, rolle, rahmen};
})();
