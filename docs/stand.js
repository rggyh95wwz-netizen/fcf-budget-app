/* Prüft, ob Handbuch, Hilfe und Sicherung zum Code passen: node docs/stand.js
   Läuft auf GitHub bei jedem Pull Request (.github/workflows/pruefen.yml). Rot heisst: nicht mergen.
   Dort kommen dazu: PR_NR, PR_TEXT und BASIS (Stand von main) für die Regeln zum einzelnen PR.
   Ob ein Text inhaltlich noch stimmt, kann das Programm nicht wissen. Dafür gilt die Liste in CLAUDE.md. */
const fs = require('fs'), path = require('path'), {execFileSync} = require('child_process');
const ROOT = path.dirname(__dirname), lies = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), fehler = [];
const pruefe = (ok, text) => { if (!ok) fehler.push(text); };
const liste = (ordner, endung) => fs.readdirSync(path.join(ROOT, ordner)).filter(f => f.endsWith(endung)).map(f => ordner + '/' + f);

/* ---------- Handbuch: alles aus dem Code muss in den Kapiteln stehen (Anhang zählt nicht, er entsteht von selbst) ---------- */
const handbuch = lies('docs/technik.html').replace(/<!--ANHANG-->[\s\S]*?<!--\/ANHANG-->/, '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/\s+/g, ' ');
const steht = (wort, text = handbuch) => new RegExp('(^|[^\\w-])' + wort + '($|[^\\w-])').test(text);
const sql = liste('supabase', '.sql').map(f => [f, lies(f).replace(/--[^\n]*/g, '')]);

const functions = fs.readdirSync(path.join(ROOT, 'supabase/functions')).filter(f => !f.startsWith('_'));
for (const f of functions) pruefe(steht(f), `Handbuch: Edge Function «${f}» fehlt (docs/technik.html, Komponenten im Detail)`);
const jwt = (handbuch.match(/verify_jwt muss bei [^.]*bleiben/) || [''])[0];
for (const f of functions.filter(f => f !== 'gutschein-mail')) pruefe(steht(f, jwt), `Handbuch: «${f}» fehlt im Satz «verify_jwt muss bei … bleiben»`);

const plan = handbuch.slice(handbuch.indexOf('Zeitpläne (pg_cron'));
for (const [f, s] of sql) {
  for (const m of s.matchAll(/cron\.schedule\('([\w-]+)'/g)) pruefe(steht(m[1], plan), `Handbuch: Zeitplan «${m[1]}» aus ${f} fehlt (Zeitpläne)`);
  for (const m of s.matchAll(/insert into storage\.buckets[^;]*/g)) for (const b of m[0].matchAll(/\('([\w-]+)', *'[\w-]+', *(?:true|false)/g)) pruefe(steht(b[1]), `Handbuch: Storage-Bucket «${b[1]}» aus ${f} fehlt (Storage-Buckets)`);
}
const mail = lies('supabase/functions/mail/index.ts'), typen = [...mail.slice(mail.indexOf('const TYPEN')).split('\n};')[0].matchAll(/^  (\w+): \{ rollen/gm)].map(m => m[1]);
pruefe(typen.length > 10, 'docs/stand.js findet die Mailarten (TYPEN) nicht mehr, bitte anpassen');
const arten = (handbuch.match(/Alle App-Mails\. Arten: [^.]*/) || [''])[0], arten5 = (lies('docs/bauen.py').match(/\['mail', '([^']*)'/) || ['', ''])[1];
for (const t of typen) { pruefe(steht(t, arten), `Handbuch: Mailart «${t}» fehlt (Komponenten, Edge Function mail)`); pruefe(steht(t, arten5), `Handbuch: Mailart «${t}» fehlt in Kapitel 5 (docs/bauen.py)`); }

/* ---------- Hilfe: jede Ansicht der App hat ein Thema ---------- */
const hilfe = lies('app/hilfe.js'), themen = new Set([...hilfe.matchAll(/^  \['(\w+)', '[^']*', '/gm)].map(m => m[1]));
/* Ansicht -> Thema, wenn die Namen verschieden sind. null: braucht keine Hilfe */
const THEMA = {abschluss: 'erfassung', mitgliederabgleich: 'smabgleich', platzplan: 'tagesplan', sportmember: 'smabgleich', teambudget: 'budgetmatrix', zahlungslauf: 'zahlungen', zutun: 'dashboard', hilfe: null};
const ansichten = new Set([...liste('app', '.js'), 'matchberichte.js'].flatMap(f => [...lies(f).matchAll(/^V\.(\w+) *=/gm)].map(m => m[1])));
pruefe(ansichten.size > 40, 'docs/stand.js findet die Ansichten (V.name = …) nicht mehr, bitte anpassen');
for (const v of ansichten) { const t = v in THEMA ? THEMA[v] : v; pruefe(t === null || themen.has(t), `Hilfe: Ansicht «${v}» hat kein Thema in app/hilfe.js. Neues Thema schreiben oder in THEMA (docs/stand.js) auf ein bestehendes zeigen`); }

/* Bilder der Abläufe und Rollen im Überblick für den Vorstand */
const blick = hilfe.slice(hilfe.indexOf('const BLICK = ['), hilfe.indexOf('const FUNKTIONEN'));
for (const m of blick.matchAll(/^ +(?:s: \[)?\['[^']*', '[^']*', '([\w.-]+)', \[/gm)) { const b = 'hilfe/' + (m[1].endsWith('.png') ? m[1] : m[1] + '.webp'); pruefe(fs.existsSync(path.join(ROOT, b)), `Hilfe: Bild ${b} fehlt («Funktionen im Bild»)`); }
const ueberblick = hilfe.slice(hilfe.indexOf('function ueberblickHTML'), hilfe.indexOf('function ueberblickZeigen'));
for (const m of (lies('app/oberflaeche.js').match(/^const ROLLEN = \{(.*)\};/m) || ['', ''])[1].matchAll(/: '([^' ]+)/g)) pruefe(steht(m[1], ueberblick), `Hilfe: Rolle «${m[1]}» fehlt in «FCF Staff auf einen Blick»`);

/* ---------- Sicherung: service_role muss jede Tabelle lesen dürfen (Standard aus supabase/sicherung.sql) ---------- */
for (const [f, s] of sql) for (const m of s.matchAll(/revoke (?:all|select)[^;]*? on (?:table )?(?!function|schema|sequence|all )([^;]*?) from ([^;]*)/g)) if (/service_role/.test(m[2]))
  for (const t of m[1].split(',').map(x => x.trim().replace(/^public\./, '').replace(/"/g, '')))
    pruefe([...s.slice(m.index).matchAll(/grant (?:all|select)[^;]*? on ([^;]*?) to ([^;]*)/g)].some(g => /service_role/.test(g[2]) && steht(t, g[1])), `Sicherung: ${f} nimmt service_role das Leserecht auf «${t}». Danach «grant select on ${t} to service_role» ergänzen`);

/* ---------- Regeln zum einzelnen PR ---------- */
const {PR_NR: nr, PR_TEXT: text = '', BASIS: basis} = process.env;
if (nr && basis) {
  const git = (...a) => execFileSync('git', a, {cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28});
  const dateien = git('diff', '--name-only', basis, 'HEAD').split('\n').filter(Boolean);
  const code = dateien.filter(f => !/^(docs|\.github)\/|\.md$|^index\.html$|^\.gitattributes$/.test(f));
  const antwort = wort => ((text.replace(/<!--[\s\S]*?-->/g, '').match(new RegExp(`^[-* ]*\\**${wort}:?\\**:? *(.*)$`, 'mi')) || [])[1] || '').trim().length > 3;
  if (code.length) {
    const zahlen = [...lies('docs/bauen.py').matchAll(/^ {12}\['(\d[^']*)',/gm)].flatMap(m => { const z = m[1].match(/\d+/g).map(Number); return m[1].includes('bis') ? Array.from({length: z[1] - z[0] + 1}, (_, i) => z[0] + i) : z; });
    pruefe(zahlen.includes(+nr), `Handbuch: Kapitel 12 «Zuletzt geändert» hat keine Zeile für PR ${nr} (docs/bauen.py)`);
  }
  if (code.some(f => f.startsWith('app/'))) pruefe(lies('app/grundlagen.js').includes(`APP_VERSION = 'PR ${nr}'`), `APP_VERSION in app/grundlagen.js muss 'PR ${nr}' heissen`);
  if (code.some(f => /\.(js|html|css)$/.test(f)) && !dateien.includes('app/hilfe.js')) pruefe(antwort('Hilfe'), 'Hilfe: app/hilfe.js ist unverändert. Im Text des PRs eine Zeile «Hilfe: nicht nötig, weil …» ergänzen oder die Hilfe anpassen');
  const neu = git('diff', '-U0', basis, 'HEAD', '--', 'supabase').split('\n').filter(z => /^\+(?!\+\+)/.test(z)).join('\n');
  if (/create table|add column|storage\.buckets|drop table/i.test(neu)) pruefe(antwort('Sicherung'), 'Sicherung: Der PR ändert Tabellen, Spalten oder Ablagen. Im Text des PRs eine Zeile «Sicherung: …» ergänzen (Liste in CLAUDE.md)');
}

if (fehler.length) {
  console.error(`${fehler.length} offen:\n` + fehler.map(f => '- ' + f).join('\n'));
  if (process.env.GITHUB_ACTIONS) for (const f of fehler) console.log('::error::' + f);
  process.exit(1);
}
console.log(`Handbuch, Hilfe und Sicherung passen zum Code: ${functions.length} Functions, ${typen.length} Mailarten, ${ansichten.size} Ansichten`);
