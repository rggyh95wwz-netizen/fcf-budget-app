// Fussball für Alle: Mitteilung an angemeldete Eltern, wenn ein Nachmittag abgesagt ist (Datenbank: supabase/fussball.sql).
// verify_jwt = false, die Funktion prüft selbst.
//   {aktion: 'schluessel'}         öffentlicher Push-Schlüssel, für alle mit Anmeldung (Eltern haben keine Rolle)
//   {aktion: 'absage', terminId}   Leitung, nach ff_absagen(): meldet genau einmal, ff_absage_holen() setzt den Stempel
//   {aktion: 'helfer'}             verschickt fällige Mails an die Helfer (Kalendereintrag, Erinnerungen 7 Tage und 24 Stunden vorher). Von pg_cron mit {token} oder mit Anmeldung,
//                                  welche Mails fällig sind, bestimmt allein ff_helfer_holen(). Secrets wie bei der Funktion mail (SMTP_PASS …).
// Empfänger und Text kommen immer aus der Datenbank, nie vom Browser. Der Schlüssel ist derselbe wie bei den Vereinsbussen (Vault, push_schluessel).
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";
import nodemailer from "npm:nodemailer@6.9.16";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
class Fehler extends Error { constructor(public status: number, msg: string) { super(msg); } }
const APP = Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/";
type Abo = { endpoint: string; p256dh: string; auth: string };

async function schluessel(db: SupabaseClient) {
  let { data } = await db.rpc("push_schluessel");
  if (!data?.push_privat) { const k = webpush.generateVAPIDKeys(); ({ data } = await db.rpc("push_schluessel", { oeffentlich: k.publicKey, privat: k.privateKey })); }
  if (!data?.push_privat) throw new Fehler(500, "Push ist nicht eingerichtet");
  return { oeffentlich: data.push_oeffentlich as string, privat: data.push_privat as string };
}
async function senden(db: SupabaseClient, k: { oeffentlich: string; privat: string }, a: Abo, inhalt: string) {
  try {
    const r = webpush.generateRequestDetails({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, inhalt, { vapidDetails: { subject: APP, publicKey: k.oeffentlich, privateKey: k.privat }, TTL: 86400, urgency: "high" });
    const { "Content-Length": _, ...headers } = r.headers as Record<string, string>;
    const x = await fetch(r.endpoint, { method: "POST", headers, body: r.body as BodyInit, signal: AbortSignal.timeout(8000) }); await x.body?.cancel();
    if (x.status === 404 || x.status === 410) await db.from("ff_push").delete().eq("endpoint", a.endpoint); // Gerät hat Mitteilungen ausgeschaltet
    else if (!x.ok) console.error("Push", x.status);
    return x.ok;
  } catch (e) { console.error("Push", (e as Error).message); return false; }
}

type Helfer = { karte: string; termin: string; art: "kalender" | "woche" | "tag" | "abgesagt" | "weg" | "uebernommen" | "zurueck"; email: string; eltern: string; kind: string; helfer: string | null; wer: string | null; kursId: string; kurs: string; ort: string | null; grund: string | null; ab: string; bis: string; kontakt: string | null };
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const zeit = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleString("de-CH", { timeZone: "Europe/Zurich", ...o });
const uhr = (d: string) => zeit(d, { hour: "2-digit", minute: "2-digit" }).replace(/^0/, "").replace(":", ".");
// Kalendereintrag mit zwei Erinnerungen. Zeilen über 75 Zeichen werden nach RFC 5545 umbrochen.
function kalender(h: Helfer, link: string) {
  const z = (d: string) => new Date(d).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", t = (v: string) => v.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n"), titel = `Helfer ${h.kurs}, FC Frauenfeld`;
  const alarm = (v: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${t(titel)}`, `TRIGGER:${v}`, "END:VALARM"];
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FC Frauenfeld//Fussball fuer Alle//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:${h.karte}-${h.termin}@fcf-staff`, `DTSTAMP:${z(new Date().toISOString())}`, `DTSTART:${z(h.ab)}`, `DTEND:${z(h.bis)}`,
    `SUMMARY:${t(titel)}`, ...(h.ort ? [`LOCATION:${t(h.ort)}`] : []), `DESCRIPTION:${t(`${h.helfer} hilft mit, Kind: ${h.kind}\nTag ändern: ${link}`)}`, ...alarm("-P7D"), ...alarm("-PT24H"), "END:VEVENT", "END:VCALENDAR", ""]
    .flatMap((l) => { const r: string[] = []; let s = ""; for (const c of l) { if (new TextEncoder().encode(s + c).length > 74) { r.push(s); s = " "; } s += c; } return [...r, s]; }).join("\r\n");
}
function helferMail(h: Helfer) {
  const tag = zeit(h.ab, { weekday: "long", day: "numeric", month: "long" }), link = `${APP}fussball/#kurs=${encodeURIComponent(h.kursId)}`, wann = `${tag}, ${uhr(h.ab)} bis ${uhr(h.bis)} Uhr`;
  const T = {
    kalender: [`Dein Einsatz als Helfer am ${tag}`, "Danke, dass du mithilfst! Im Anhang ist der Eintrag für deinen Kalender. Wir erinnern dich 7 Tage und 24 Stunden vorher.", "Geht es doch nicht? Auf der Seite kannst du bis 18 Uhr am Vorabend einen anderen Tag wählen oder eine andere Person eintragen."],
    woche: [`In einer Woche: dein Einsatz als Helfer am ${tag}`, "Kleine Erinnerung: In einer Woche hilfst du mit.", "Geht es doch nicht? Auf der Seite kannst du bis 18 Uhr am Vorabend einen anderen Tag wählen oder eine andere Person eintragen."],
    tag: [`Morgen: dein Einsatz als Helfer im ${h.kurs}`, "Kleine Erinnerung: Morgen hilfst du mit. Danke dafür!", "Kannst du kurzfristig nicht kommen, schick bitte eine andere Person oder melde dich bei uns."],
    abgesagt: [`Fällt aus: dein Einsatz als Helfer am ${tag}`, `Dieser Termin fällt aus${h.grund ? ` (${h.grund})` : ""}. Bitte lösche den Eintrag in deinem Kalender.`, "Bitte wähle auf der Seite einen neuen Tag, an dem du mithilfst, sofern noch einer frei ist."],
    uebernommen: [`Übernommen: dein Einsatz als Helfer am ${tag}`, `${h.wer} hat deinen Einsatz übernommen. Für dich ist er damit erledigt. Bitte lösche den Eintrag in deinem Kalender.`, "Habt ihr euch nicht abgesprochen? Auf der Seite kannst du den Einsatz zurückholen."],
    zurueck: [`Zurückgegeben: Einsatz als Helfer am ${tag}`, `Diesen Einsatz macht wieder ${h.wer}. Bitte lösche den Eintrag in deinem Kalender.`, "Im Helferplan auf der Seite siehst du, wer wann mithilft."],
    weg: [`Nicht mehr nötig: dein Einsatz als Helfer am ${tag}`, "Du bist an diesem Tag nicht mehr als Helfer eingetragen. Bitte lösche den Eintrag in deinem Kalender.", "Auf der Seite siehst du, wann du mithilfst."],
  }[h.art];
  const zeilen = ([["Kurs", h.kurs], ["Wann", wann], ["Wo", h.ort], ["Helfer", h.helfer], ["Kind", h.kind]] as [string, string | null][]).filter(([, v]) => v), gruss = `Hallo ${h.eltern}`, fragen = h.kontakt ? `Fragen: ${h.kontakt}` : "";
  return { subject: T[0], text: [gruss, "", T[1], "", ...zeilen.map(([k, v]) => `${k}: ${v}`), "", T[2], link, "", ...(fragen ? [fragen, ""] : []), "Sportliche Grüsse", "FC Frauenfeld"].join("\n"),
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111;max-width:560px"><p>${esc(gruss)}</p><p>${esc(T[1])}</p><table style="border-collapse:collapse;font-size:15px">${zeilen.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#555">${esc(k)}</td><td style="padding:3px 0"><b>${esc(v!)}</b></td></tr>`).join("")}</table><p>${esc(T[2])}</p><p><a href="${esc(link)}" style="display:inline-block;background:#c50c0d;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:bold">Zum Kurs</a></p>${fragen ? `<p style="color:#555">${esc(fragen)}</p>` : ""}<p>Sportliche Grüsse<br>FC Frauenfeld</p></div>`,
    attachments: ["kalender", "woche"].includes(h.art) ? [{ filename: "helfer.ics", content: kalender(h, link), contentType: "text/calendar; charset=utf-8; method=PUBLISH" }] : [] };
}
async function helferMails(db: SupabaseClient) {
  const pass = Deno.env.get("SMTP_PASS"); if (!pass) { console.error("SMTP_PASS fehlt"); return 0; }
  const { data, error } = await db.rpc("ff_helfer_holen"); if (error) throw new Fehler(500, "Lesen fehlgeschlagen"); const l = (data || []) as Helfer[]; if (!l.length) return 0;
  const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com", port = +(Deno.env.get("SMTP_PORT") || 465), tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port, secure: port === 465, auth: { user, pass } });
  let n = 0;
  for (const h of l) {
    try { await tr.sendMail({ from: `"${Deno.env.get("SMTP_NAME") || "FC Frauenfeld"}" <${user}>`, to: h.email, replyTo: /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(h.kontakt || "")?.[0], ...helferMail(h) }); }
    catch (e) { console.error("Helfer-Mail", h.art, (e as Error).message); continue; }                                   // bleibt offen, der Zeitplan versucht es nochmals
    const { error: x } = await db.rpc("ff_helfer_ok", { karte: h.karte, termin: h.termin, was: h.art }); if (x) console.error("Helfer-Mail merken", x.message); n++;
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const body = await req.json().catch(() => ({})), aktion = String(body.aktion || "");
    if (aktion === "helfer" && body.token) {
      const { data: ok } = await db.rpc("aufraeumen_ok", { t: String(body.token) }); if (ok !== true) throw new Fehler(403, "Keine Berechtigung");
      return antwort(200, { ok: true, mails: await helferMails(db) });
    }
    const nutzer = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: info, error } = await nutzer.rpc("app_info");
    if (error || !info?.echt) throw new Fehler(401, "Nicht angemeldet");
    if (aktion === "schluessel") return antwort(200, { ok: true, schluessel: (await schluessel(db)).oeffentlich });
    if (aktion === "helfer") return antwort(200, { ok: true, mails: await helferMails(db) });
    if (aktion === "absage") {
      if (!["admin", "sportchef", "geschaeftsstelle"].includes(info.rolle)) throw new Fehler(403, "Keine Berechtigung");
      if (info.vorschau) throw new Fehler(403, "In der Vorschau wird nichts verschickt");
      const k = await schluessel(db), { data: t, error: e } = await db.rpc("ff_absage_holen", { tid: String(body.terminId || "") });
      if (e) throw new Fehler(500, "Lesen fehlgeschlagen"); if (!t) return antwort(200, { ok: true, geraete: 0, schon: true });
      const tag = new Date(t.datum + "T12:00:00Z").toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Zurich" });
      const ersatz = t.ersatz ? ` Ersatz: ${new Date(t.ersatz + "T12:00:00Z").toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Zurich" })}.` : "";
      const inhalt = JSON.stringify({ titel: `${t.kurs || "Fussball für Alle"}: abgesagt`, text: `${tag} fällt aus${t.grund ? ` (${t.grund})` : ""}.${t.ganz && t.ersatz ? "" : " Der Ball ist wieder auf deinem Guthaben."}${ersatz}`, ref: `ff-${body.terminId}` });
      let n = 0; const abos = t.abos as Abo[];
      for (let i = 0; i < abos.length; i += 10) n += (await Promise.all(abos.slice(i, i + 10).map((a) => senden(db, k, a, inhalt)))).filter(Boolean).length;
      await helferMails(db).catch((e) => console.error("Helfer-Mail", (e as Error).message));
      return antwort(200, { ok: true, geraete: n, von: abos.length });
    }
    throw new Fehler(400, "Unbekannte Aktion");
  } catch (e) { const f = e instanceof Fehler ? e : new Fehler(500, "Unerwarteter Fehler"); if (!(e instanceof Fehler)) console.error(e); return antwort(f.status, { error: f.message }); }
});
