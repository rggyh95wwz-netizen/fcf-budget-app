// Vereinsbusse: Push-Mitteilungen und Mails zu Logbuch und Führerausweis (Datenbank: supabase/bus_logbuch.sql).
// verify_jwt = false, die Funktion prüft selbst: pg_cron meldet sich mit dem Schlüssel aus dem Vault (aufraeumen_ok), alle anderen mit ihrer Anmeldung (app_info).
//   {aktion: 'faellig', token}       pg_cron: fällige Erinnerungen verschicken
//   {aktion: 'aufraeumen', token}    pg_cron, täglich: nicht mehr gebrauchte Fotos und Ausweise von Ausgetretenen löschen
//   {aktion: 'mangel', id}           Mangel aus dem Logbuch per Mail an die Busverwaltung
//   {aktion: 'ausweis_neu'}          eigener Ausweis wartet auf die Prüfung, Mail an die Busverwaltung
//   {aktion: 'ausweis_entscheid', personId}  Ergebnis an die Person
//   {aktion: 'ausweis_weg'}          eigene, nicht mehr gebrauchte Ausweisfotos sofort löschen
//   {aktion: 'erinnern', id, art}    Leitung erinnert von Hand (abfahrt, rueckgabe, ausweis)
//   {aktion: 'schluessel'} / {aktion: 'test'}  Push einrichten und ausprobieren
// Push zuerst, ohne Push eine Mail. Empfänger kommen immer aus der Datenbank, nie vom Browser.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";
import webpush from "npm:web-push@3.6.7";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
class Fehler extends Error { constructor(public status: number, msg: string) { super(msg); } }
const APP = Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/", LINK = `${APP}?v=buchungen&tab=bus`;
const dt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleString("de-CH", { timeZone: "Europe/Zurich", ...o });
const uhr = (d: string) => dt(d, { hour: "2-digit", minute: "2-digit" }), tag = (d: string) => dt(d, { weekday: "short", day: "numeric", month: "numeric" });
const wagen = (o: string) => o === "vw" ? "VW" : "Ford";
type Nachricht = { titel: string; text: string; ref: string; knopf?: string };

async function verein(db: SupabaseClient) { const { data } = await db.from("einstellungen").select("data").eq("id", 1).maybeSingle(); return data?.data || {}; }
async function mail(db: SupabaseClient, an: string, n: Nachricht, von = "automatisch", antwortAn?: string, personId?: string) {
  const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com", pass = Deno.env.get("SMTP_PASS"), name = "FC Frauenfeld";
  let fehler = "";
  try {
    if (!pass) throw new Error("Mailversand ist nicht eingerichtet (SMTP_PASS)");
    const port = +(Deno.env.get("SMTP_PORT") || 465);
    const tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port, secure: port === 465, auth: { user, pass } });
    await tr.sendMail({ from: `"${Deno.env.get("SMTP_NAME") || name}" <${user}>`, to: an, replyTo: antwortAn, subject: n.titel, text: [n.text, "", LINK, "", "Sportliche Grüsse", name].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px"><p>${esc(n.text).replace(/\n/g, "<br>")}</p><p style="margin:18px 0"><a href="${esc(LINK)}" style="background:#d61f2c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">${esc(n.knopf || "In der App öffnen")}</a></p><p>Sportliche Grüsse<br>${name}</p></div>` });
  } catch (e) { fehler = String((e as Error)?.message || e).slice(0, 300); }
  await db.from("mail_log").insert({ typ: "bus", an, personId: personId || null, betreff: n.titel, von, ok: !fehler, fehler: fehler || null, ref: n.ref });
  return !fehler;
}
async function schluessel(db: SupabaseClient) {
  let { data } = await db.rpc("push_schluessel");
  if (!data?.push_privat) { const k = webpush.generateVAPIDKeys(); ({ data } = await db.rpc("push_schluessel", { oeffentlich: k.publicKey, privat: k.privateKey })); }
  if (!data?.push_privat) throw new Fehler(500, "Push ist nicht eingerichtet");
  return { oeffentlich: data.push_oeffentlich as string, privat: data.push_privat as string };
}
async function push(db: SupabaseClient, personId: string, n: Nachricht, von = "automatisch") {
  const { data: abos } = await db.from("push_abos").select("endpoint,p256dh,auth").eq("personId", personId).eq("aktiv", true);
  if (!abos?.length) return 0;
  const k = await schluessel(db); let ok = 0;
  for (const a of abos) {
    try {
      const r = webpush.generateRequestDetails({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify({ titel: n.titel, text: n.text, url: LINK, ref: n.ref }),
        { vapidDetails: { subject: APP, publicKey: k.oeffentlich, privateKey: k.privat }, TTL: 43200, urgency: "high" });
      const { "Content-Length": _, ...headers } = r.headers as Record<string, string>;
      const x = await fetch(r.endpoint, { method: "POST", headers, body: r.body as BodyInit, signal: AbortSignal.timeout(8000) }); await x.body?.cancel();
      if (x.ok) ok++; else if (x.status === 404 || x.status === 410) await db.from("push_abos").update({ aktiv: false }).eq("endpoint", a.endpoint); // Gerät hat Mitteilungen ausgeschaltet
      else console.error("Push", x.status);
    } catch (e) { console.error("Push", (e as Error).message); }
  }
  if (ok) await db.from("mail_log").insert({ typ: "bus", an: "Push", personId, betreff: n.titel, von, ok: true, ref: n.ref });
  return ok;
}
async function adresse(db: SupabaseClient, personId: string) {
  const [{ data: p }, { data: b }] = await Promise.all([db.from("personen_privat").select("email").eq("id", personId).maybeSingle(), db.from("benutzer").select("email").eq("personId", personId).eq("aktiv", true).limit(1)]);
  return String(b?.[0]?.email || p?.email || "").trim();
}
/** Push, sonst Mail. Gibt true zurück, wenn etwas angekommen ist. */
async function melden(db: SupabaseClient, personId: string | null, ersatz: string | null, n: Nachricht, von?: string, antwortAn?: string) {
  if (personId && await push(db, personId, n, von)) return true;
  const an = (personId && await adresse(db, personId)) || ersatz; if (!an) return false;
  return await mail(db, an, n, von, antwortAn, personId || undefined);
}
async function zentrale(db: SupabaseClient) { return String((await verein(db)).einstellungen?.buchung?.bus || "bus@fcf.ch"); }
async function name(db: SupabaseClient, id: string | null) { if (!id) return ""; const { data: p } = await db.from("personen").select("vorname,nachname").eq("id", id).maybeSingle(); return p ? `${p.vorname || ""} ${p.nachname || ""}`.trim() : ""; }

async function erinnern(db: SupabaseClient, bid: string, art: string, von?: string, antwortAn?: string) {
  const { data: b } = await db.from("buchungen").select("*").eq("id", bid).maybeSingle();
  if (!b || b.art !== "bus" || b.status !== "bestaetigt") return true;
  const { data: t } = await db.from("teams").select("name").eq("id", b.teamId || "-").maybeSingle(), bus = `Bus ${wagen(b.objekt)}`, team = t?.name || b.gegner || "";
  const n: Record<string, [string, string, string]> = {
    abfahrt: [`Heute ${bus}`, `${team}, Abfahrt ${uhr(b.von)}. Bitte vor der Abfahrt Kilometerstand und Zustand erfassen.`, "Abfahrt erfassen"],
    rueckgabe: [`${bus} zurück?`, `${team}: Bitte bei der Rückgabe Kilometerstand, Tank und Zustand erfassen.`, "Rückgabe erfassen"],
    nachfrage: [`${bus}: Rückgabe fehlt`, `${team}, Fahrt vom ${tag(b.von)}: Im Logbuch fehlt die Rückgabe. Bitte jetzt nachtragen.`, "Rückgabe erfassen"],
    ausweis: ["Dein Führerausweis fehlt", `Du fährst am ${tag(b.von)} den ${bus} (${team}). Bitte fotografiere deinen Führerausweis in der App.`, "Ausweis fotografieren"] };
  const [titel, text, knopf] = n[art.replace(/\d$/, "")] || []; if (!titel) throw new Fehler(400, "Unbekannte Erinnerung");
  const ausweis = art.startsWith("ausweis"); if (ausweis && !b.fahrerId) return true;
  return await melden(db, b.fahrerId || (ausweis ? null : b.personId), ausweis ? null : b.vonMail, { titel, text, knopf, ref: `${bid}-${art}` }, von, antwortAn);
}

async function aufraeumen(db: SupabaseClient, nur?: string) {
  if (!nur) { // Ausgetretene: Ausweis zurücksetzen
    const { data: a } = await db.from("fuehrerausweise").select("personId").not("vorne", "is", null);
    const { data: p } = a?.length ? await db.from("personen").select("id").in("id", a.map((x) => x.personId)).eq("aktiv", false) : { data: [] };
    for (const x of p || []) await db.from("fuehrerausweise").update({ vorne: null, hinten: null, status: "fehlt", geprueftAm: null, geprueftVon: null }).eq("personId", x.id);
  }
  const { data: aw, error: e1 } = await db.from("fuehrerausweise").select("vorne,hinten"), { data: lb, error: e2 } = await db.from("bus_logbuch").select("foto,mangelFoto");
  if (e1 || e2 || !aw || !lb) throw new Fehler(500, "Lesen fehlgeschlagen"); // ohne vollständige Liste nie löschen
  const gebraucht = new Set([...aw.flatMap((x) => [x.vorne, x.hinten]), ...lb.flatMap((x) => [x.foto, x.mangelFoto])].filter(Boolean)), weg: string[] = [], s = db.storage.from("bus");
  if (lb.length >= 1000 && !nur) return 0; // Abfrage ist auf 1000 Zeilen begrenzt: lieber nichts löschen
  const ordner = async (o: string) => { const { data } = await s.list(o, { limit: 1000 }); return data || []; };
  for (const wurzel of nur ? ["ausweis"] : ["ausweis", "logbuch"]) for (const u of nur ? [{ name: nur }] : await ordner(wurzel)) for (const d of await ordner(`${wurzel}/${u.name}`)) {
    const pfad = `${wurzel}/${u.name}/${d.name}`; if (!gebraucht.has(pfad) && (nur || Date.now() - +new Date(d.created_at) > 864e5)) weg.push(pfad); // einen Tag warten: Foto kann gerade erst hochgeladen sein
  }
  for (let i = 0; i < weg.length; i += 100) await s.remove(weg.slice(i, i + 100));
  return weg.length;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const body = await req.json().catch(() => ({})), aktion = String(body.aktion || "");
    if (aktion === "faellig" || aktion === "aufraeumen") {
      const { data: ok } = await db.rpc("aufraeumen_ok", { t: String(body.token || "") }); if (ok !== true) throw new Fehler(403, "Nicht erlaubt");
      if (aktion === "aufraeumen") return antwort(200, { ok: true, geloescht: await aufraeumen(db) });
      const { data: l, error } = await db.rpc("bl_holen"); if (error) throw new Fehler(500, "Lesen fehlgeschlagen");
      let n = 0; for (const x of l || []) if (await erinnern(db, x.bid, x.art).catch((e) => { console.error(e.message); return false; })) { n++; await db.from("bus_erinnerungen").update({ ok: true }).eq("buchungId", x.bid).eq("art", x.art); }
      return antwort(200, { ok: true, faellig: (l || []).length, verschickt: n });
    }
    const nutzer = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: info, error } = await nutzer.rpc("app_info");
    if (error || !info?.rolle || info.rolle === "shop") throw new Fehler(401, "Nicht angemeldet");
    if (info.vorschau) throw new Fehler(403, "In der Vorschau wird nichts verschickt");
    const ich = info.personId as string | null, kuerzlich = async (ref: string, min: number) => { const { data } = await db.from("mail_log").select("id").eq("typ", "bus").eq("ref", ref).eq("ok", true).gt("zeit", new Date(Date.now() - min * 6e4).toISOString()).limit(1); return !!data?.length; };
    if (aktion === "schluessel") return antwort(200, { ok: true, schluessel: (await schluessel(db)).oeffentlich });
    if (aktion === "test") {
      if (!ich) throw new Fehler(422, "Dein Zugang ist mit keiner Person verknüpft"); if (await kuerzlich(`test-${ich}`, 0.25)) return antwort(200, { ok: true });
      if (!await push(db, ich, { titel: "Mitteilungen sind eingeschaltet", text: "Hier meldet sich FCF Staff, zum Beispiel am Tag einer Busfahrt.", ref: `test-${ich}` }, info.email)) throw new Fehler(502, "Die Testmitteilung ging nicht raus");
      return antwort(200, { ok: true });
    }
    if (aktion === "ausweis_weg") { if (!ich) throw new Fehler(422, "Keine Person verknüpft"); return antwort(200, { ok: true, geloescht: await aufraeumen(db, ich) }); }
    if (aktion === "mangel") {
      const { data: l } = await db.from("bus_logbuch").select("*").eq("id", String(body.id || "")).maybeSingle();
      if (!l?.mangel || l.vonMail !== String(info.email).toLowerCase()) throw new Fehler(404, "Eintrag nicht gefunden");
      if (await kuerzlich(`mangel-${l.id}`, 1e6)) return antwort(200, { ok: true, uebersprungen: true });
      const { data: b } = await db.from("buchungen").select("teamId,von").eq("id", l.buchungId).maybeSingle(), { data: t } = await db.from("teams").select("name").eq("id", b?.teamId || "-").maybeSingle();
      const text = `Am Bus ${wagen(l.objekt)} wurde ein Mangel gemeldet.\n\n${l.mangel}\n\nGemeldet von: ${await name(db, l.personId) || info.email}, ${t?.name || ""}\nBei: ${l.art === "abfahrt" ? "Abfahrt" : "Rückgabe"} am ${tag(l.erstelltAm)}, ${uhr(l.erstelltAm)}, ${l.km} km\n\nDas Foto steht im Logbuch.`;
      if (!await mail(db, await zentrale(db), { titel: `Mangel am Bus ${wagen(l.objekt)}`, text, ref: `mangel-${l.id}`, knopf: "Logbuch öffnen" }, info.email, info.email)) throw new Fehler(502, "Die Mail ging nicht raus");
      return antwort(200, { ok: true });
    }
    if (aktion === "ausweis_neu") {
      const { data: a } = await db.from("fuehrerausweise").select("status").eq("personId", ich || "-").maybeSingle(); if (a?.status !== "offen") throw new Fehler(409, "Kein Ausweis zum Prüfen");
      if (await kuerzlich(`ausweis-${ich}`, 60)) return antwort(200, { ok: true, uebersprungen: true });
      const wer = await name(db, ich);
      if (!await mail(db, await zentrale(db), { titel: `Führerausweis prüfen: ${wer}`, text: `${wer} hat den Führerausweis fotografiert. Bitte in der App prüfen, ob die Kategorie für die Vereinsbusse reicht.`, ref: `ausweis-${ich}`, knopf: "Ausweis prüfen" }, info.email, info.email)) throw new Fehler(502, "Die Mail ging nicht raus");
      return antwort(200, { ok: true });
    }
    if (aktion === "ausweis_entscheid") {
      const pid = String(body.personId || ""); if (info.rolle !== "admin" && info.rolle !== "geschaeftsstelle") throw new Fehler(403, "Keine Berechtigung");
      const { data: a } = await db.from("fuehrerausweise").select("status,grund,geprueftAm").eq("personId", pid).maybeSingle(); if (!a || !["geprueft", "zurueck"].includes(a.status)) throw new Fehler(409, "Noch nicht geprüft");
      const ref = `entscheid-${pid}-${a.geprueftAm}`; if (await kuerzlich(ref, 1e6)) return antwort(200, { ok: true, uebersprungen: true });
      const ok = a.status === "geprueft";
      if (!await melden(db, pid, null, { titel: ok ? "Führerausweis geprüft" : "Führerausweis: bitte neues Foto", text: ok ? "Dein Führerausweis ist geprüft. Du darfst die Vereinsbusse fahren." : `Dein Führerausweis konnte nicht bestätigt werden: ${a.grund}`, ref }, info.email, info.email)) throw new Fehler(502, "Die Nachricht ging nicht raus");
      return antwort(200, { ok: true });
    }
    if (aktion === "erinnern") {
      if (!["admin", "sportchef", "geschaeftsstelle"].includes(info.rolle)) throw new Fehler(403, "Keine Berechtigung");
      const bid = String(body.id || ""), art = ({ abfahrt: "abfahrt", rueckgabe: "nachfrage", ausweis: "ausweis" } as Record<string, string>)[body.art]; if (!art) throw new Fehler(400, "Unbekannte Erinnerung");
      if (await kuerzlich(`${bid}-${art}`, 60)) throw new Fehler(409, "In der letzten Stunde schon erinnert");
      if (!await erinnern(db, bid, art, info.email, info.email)) throw new Fehler(502, "Die Erinnerung ging nicht raus, es fehlt eine E-Mail-Adresse");
      return antwort(200, { ok: true });
    }
    throw new Fehler(400, "Unbekannte Aktion");
  } catch (e) { const f = e instanceof Fehler ? e : new Fehler(500, "Unerwarteter Fehler"); if (!(e instanceof Fehler)) console.error(e); return antwort(f.status, { error: f.message }); }
});
