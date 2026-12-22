// Heimspiele am nächsten Wochenende (Freitag bis Sonntag) für heimspiele-widget.js, gelesen aus dem öffentlichen Vereinsspielplan von football.ch.
// Adresse: https://<projekt>.supabase.co/functions/v1/heimspiele . Öffentlich (verify_jwt = false), nimmt keine Eingaben an. Der Umweg ist nötig, weil football.ch direkte Abfragen aus dem Browser nicht erlaubt.
// Antwort: {stand, spiele: [{datum, anstoss, team, gegner, art}]}, art = '' (Meisterschaft), 'test' oder 'cup'
const PLAN = "https://www.football.ch/portaldata/1/nisrd/WebService/verein/calendar.asmx/Verein?v=1784&away=1&sp=de&calName=FC%20Frauenfeld%20-%20Vereinsspielplan&format=ics";
const VEREIN = "FC Frauenfeld", ANLAGE = "Kleine Allmend", FRISCH = 15 * 60e3;
type Spiel = { datum: string; anstoss: string; team: string; gegner: string; art: string };
const KLAMMER = /\s*\(((?:[^()]|\([^()]*\))*)\)$/;

// «FC Frauenfeld b (Jun.B P)» wird «Junioren Bb», «FC Frauenfeld 1 (2. Int.)» wird «Herren 1. Mannschaft»
export function teamName(roh: string) {
  const liga = roh.match(KLAMMER)?.[1] ?? "", nr = roh.replace(KLAMMER, "").replace(VEREIN, "").replace(/\s*\bGrp\.$/, "").trim();
  let m;
  if ((m = liga.match(/^YL ([A-E])/))) return `Youth League ${m[1]}`;
  if ((m = liga.match(/^Jun\.([A-G])/))) return `Junioren ${m[1]}${nr}`;
  if ((m = liga.match(/^FF-?(\d+)/))) return `Juniorinnen FF-${m[1]}${nr ? " " + nr : ""}`;
  if ((m = liga.match(/^Sen\.\s*(\d+\+)/))) return `Senioren ${m[1]}${nr ? " " + nr : ""}`;
  const wer = /\(F\)|^Frauen/.test(liga) ? "Frauen" : /^\d\./.test(liga) ? "Herren" : "";
  if (wer) return /^\d$/.test(nr) ? `${wer} ${nr}. Mannschaft` : `${wer} ${nr}`.trim();
  return roh.replace(VEREIN, "").trim() || VEREIN;
}
export function lesen(ics: string): Spiel[] {
  const out: Spiel[] = [];
  for (const block of ics.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1)) {
    const feld = (k: string) => (block.match(new RegExp(`^${k}[^:\\n]*:(.*)$`, "m"))?.[1] ?? "").replace(/\\n/gi, "\n").replace(/\\(.)/g, "$1").trim();
    const z = feld("DTSTART").match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/), titel = feld("SUMMARY").replace(/\s+/g, " "), text = feld("DESCRIPTION");
    const t = titel.match(/^(.*?\)) - (.*)$/) ?? titel.match(/^(.*?) - (.*)$/);
    if (!z || !t || !new RegExp(`^${VEREIN}(?![\\w-])`).test(t[1]) || !feld("LOCATION").includes(ANLAGE)) continue;
    if (/verschoben|abgesagt|annulliert|findet nicht statt/i.test(text) || /CANCELLED/i.test(feld("STATUS"))) continue;
    out.push({ datum: `${z[1]}-${z[2]}-${z[3]}`, anstoss: z[4] + z[5] === "0000" ? "offen" : `${z[4]}:${z[5]}`, team: teamName(t[1]),
      gegner: t[2].replace(KLAMMER, "").replace(/\s*\bGrp\.$/, "").trim(), art: /^Trainingsspiel/i.test(text) ? "test" : /^Cup|^[^\n]*\bCup\b/i.test(text) ? "cup" : "" });
  }
  return out.sort((a, b) => (a.datum + a.anstoss + a.team).localeCompare(b.datum + b.anstoss + b.team));
}
// jetzt = Schweizer Zeit als «2027-01-23T14:05». Jedes Spiel verschwindet 120 Minuten nach dem Anpfiff, nach dem letzten kommt das nächste Wochenende. Ohne Anspielzeit bleibt es bis Ende Tag.
export function wochenende(alle: Spiel[], jetzt: string) {
  const ms = (d: string, z = "00:00") => Date.parse(`${d}T${z}:00Z`), nun = Date.parse(jetzt + ":00Z");
  const tag = (d: string) => new Date(ms(d)).getUTCDay();   // 0 = Sonntag
  const we = alle.filter((s) => [0, 5, 6].includes(tag(s.datum)) && ms(s.datum, s.anstoss === "offen" ? "22:00" : s.anstoss) + 120 * 60e3 > nun);
  const erstes = we[0];
  if (!erstes) return [];
  const freitag = ms(erstes.datum) - ((tag(erstes.datum) + 2) % 7) * 864e5;
  return we.filter((s) => ms(s.datum) >= freitag && ms(s.datum) <= freitag + 2 * 864e5);
}

let kopie: { zeit: number; spiele: Spiel[] } | null = null;
async function plan() {
  if (kopie && Date.now() - kopie.zeit < FRISCH) return kopie;
  try {
    const r = await fetch(PLAN, { signal: AbortSignal.timeout(20000) }), ics = await r.text();
    if (!r.ok || !ics.includes("BEGIN:VCALENDAR")) throw new Error(`football.ch ${r.status}`);
    kopie = { zeit: Date.now(), spiele: lesen(ics) };
  } catch (e) { console.error(String(e)); if (!kopie) throw e; }   // lieber die letzte Fassung als gar nichts
  return kopie;
}
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "GET, OPTIONS" };
if (typeof Deno !== "undefined") Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "GET") return new Response("Nur GET", { status: 405, headers: cors });
  try {
    const p = await plan(), jetzt = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Zurich" }).slice(0, 16).replace(" ", "T");
    return new Response(JSON.stringify({ stand: new Date(p.zeit).toISOString(), spiele: wochenende(p.spiele, jetzt) }), { headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" } });
  } catch { return new Response(JSON.stringify({ fehler: "Spielplan nicht verfügbar" }), { status: 502, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } }); }
});
