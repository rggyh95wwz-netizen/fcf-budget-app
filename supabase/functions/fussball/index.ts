// Fussball für Alle: Mitteilung an angemeldete Eltern, wenn ein Nachmittag abgesagt ist (Datenbank: supabase/fussball.sql).
// verify_jwt = false, die Funktion prüft selbst.
//   {aktion: 'schluessel'}         öffentlicher Push-Schlüssel, für alle mit Anmeldung (Eltern haben keine Rolle)
//   {aktion: 'absage', terminId}   Leitung, nach ff_absagen(): meldet genau einmal, ff_absage_holen() setzt den Stempel
// Empfänger und Text kommen immer aus der Datenbank, nie vom Browser. Der Schlüssel ist derselbe wie bei den Vereinsbussen (Vault, push_schluessel).
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const body = await req.json().catch(() => ({})), aktion = String(body.aktion || "");
    const nutzer = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: info, error } = await nutzer.rpc("app_info");
    if (error || !info?.echt) throw new Fehler(401, "Nicht angemeldet");
    if (aktion === "schluessel") return antwort(200, { ok: true, schluessel: (await schluessel(db)).oeffentlich });
    if (aktion === "absage") {
      if (!["admin", "sportchef", "geschaeftsstelle"].includes(info.rolle)) throw new Fehler(403, "Keine Berechtigung");
      if (info.vorschau) throw new Fehler(403, "In der Vorschau wird nichts verschickt");
      const k = await schluessel(db), { data: t, error: e } = await db.rpc("ff_absage_holen", { tid: String(body.terminId || "") });
      if (e) throw new Fehler(500, "Lesen fehlgeschlagen"); if (!t) return antwort(200, { ok: true, geraete: 0, schon: true });
      const tag = new Date(t.datum + "T12:00:00Z").toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Zurich" });
      const ersatz = t.ersatz ? ` Ersatz: ${new Date(t.ersatz + "T12:00:00Z").toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Zurich" })}.` : "";
      const inhalt = JSON.stringify({ titel: `${t.kurs || "Fussball für Alle"}: abgesagt`, text: `${tag} fällt aus${t.grund ? ` (${t.grund})` : ""}.${t.ganz ? "" : " Der Nachmittag ist wieder auf deinem Guthaben."}${ersatz}`, ref: `ff-${body.terminId}` });
      let n = 0; const abos = t.abos as Abo[];
      for (let i = 0; i < abos.length; i += 10) n += (await Promise.all(abos.slice(i, i + 10).map((a) => senden(db, k, a, inhalt)))).filter(Boolean).length;
      return antwort(200, { ok: true, geraete: n, von: abos.length });
    }
    throw new Fehler(400, "Unbekannte Aktion");
  } catch (e) { const f = e instanceof Fehler ? e : new Fehler(500, "Unerwarteter Fehler"); if (!(e instanceof Fehler)) console.error(e); return antwort(f.status, { error: f.message }); }
});
