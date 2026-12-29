/* Prüft die Teile in app/ ohne Browser: node docs/pruefen.js (läuft auch in docs/bauen.py mit).
   Lädt alle Teile in der Reihenfolge von index.html mit einem nachgestellten Browser und meldet:
   Schreibfehler im Code, ein Teil braucht beim Laden etwas aus einem späteren Teil, gleicher Name in zwei Teilen. */
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.dirname(__dirname), fehler = [];
const teile = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="(app\/[\w-]+\.js)/g)].map(m => m[1]);

/* Doppelte Namen: Funktionen überschreiben sich sonst still */
const wo = {};
for (const t of teile) for (const m of fs.readFileSync(path.join(ROOT, t), 'utf8').matchAll(/^(?:async )?(?:function\*?|const|let|class) +([\w$]+)/gm)) {
  if (wo[m[1]]) fehler.push(`«${m[1]}» gibt es zweimal: ${wo[m[1]]} und ${t}`); else wo[m[1]] = t;
}

/* Attrappe: lässt sich aufrufen, lesen und beschreiben, tut aber nichts */
const attrappe = () => { const p = new Proxy(function () {}, {get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'then' ? undefined : k === 'length' ? 0 : p, apply: () => p, construct: () => p, set: () => true}); return p; };
const leer = {getItem: () => null, setItem() {}, removeItem() {}}, nie = () => new Promise(() => {});
const w = {console: {log() {}, warn() {}, error() {}}, URL, URLSearchParams, Intl, TextEncoder, TextDecoder, AbortController, crypto: globalThis.crypto, localStorage: leer, sessionStorage: leer,
  document: attrappe(), navigator: {userAgent: '', onLine: true, platform: '', maxTouchPoints: 0}, history: {replaceState() {}}, location: new URL('https://example.ch/index.html'),
  addEventListener() {}, removeEventListener() {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, matchMedia: () => ({matches: false, addEventListener() {}}), fetch: nie};
for (const k of ['MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'Image', 'FileReader', 'Notification']) w[k] = attrappe();
w.window = w.self = w; vm.createContext(w);
process.on('unhandledRejection', () => {});
for (const t of teile) {
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, t), 'utf8'), w, {filename: t}); }
  catch (e) { const z = (String(e.stack).match(/app\/[\w-]+\.js:\d+/) || [t])[0]; fehler.push(`${z}: ${e.message}`); break; }
}
if (fehler.length) { console.error('FEHLER in app/:\n' + fehler.join('\n')); process.exit(1); }
console.log(`${teile.length} Teile geprüft: Reihenfolge und Namen in Ordnung`); process.exit(0);
