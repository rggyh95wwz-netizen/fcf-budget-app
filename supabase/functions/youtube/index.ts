// Highlight-Videos aus FCF Staff auf den YouTube-Kanal des FCF laden (Tabelle: supabase/youtube.sql).
// verify_jwt = false, die Funktion prüft selbst.
//   {aktion: 'stand'}       wer News oder Matchberichte schreibt: ist der Kanal verbunden?
//   {aktion: 'verbinden'}   Admin und Geschäftsstelle: Adresse der Freigabe bei Google
//   {aktion: 'trennen'}     Admin und Geschäftsstelle: Freigabe bei Google zurückziehen und Token löschen
//   {aktion: 'sitzung', titel, text, groesse, sponsor}   wer schreibt: Adresse, an die der Browser genau dieses eine Video schickt
//   GET ?code&state         Rückkehr von Google, leitet in die App weiter
// Das Video selbst läuft nie über diese Function, und der Browser bekommt nie ein Token.
// Secrets: YOUTUBE_CLIENT_ID und YOUTUBE_CLIENT_SECRET (Google Auth Platform, Modus «Personal»: nur das Konto, das den Client angelegt hat, kann freigeben).
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
class Fehler extends Error { constructor(public status: number, msg: string) { super(msg); } }
const APP = Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/", MAX = 1024 ** 3;
// deno-lint-ignore no-explicit-any
type Json = any;
const geheim = (n: string) => { const w = (Deno.env.get(n) || "").trim(); if (!w) throw new Fehler(503, `YouTube ist noch nicht eingerichtet (${n} fehlt)`); return w; };
const rueckkehr = () => `${Deno.env.get("SUPABASE_URL")}/functions/v1/youtube`;

async function google(daten: Record<string, string>): Promise<Json> {
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({ client_id: geheim("YOUTUBE_CLIENT_ID"), client_secret: geheim("YOUTUBE_CLIENT_SECRET"), ...daten }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("Google", r.status, j.error, j.error_description); throw new Fehler(502, j.error === "invalid_grant" ? "Die Freigabe für YouTube ist abgelaufen. Bitte den Kanal neu verbinden." : "Google nimmt die Anmeldung nicht an"); }
  return j;
}
async function konto(db: SupabaseClient): Promise<Json> {
  const { data, error } = await db.from("yt_konto").select("*").eq("id", 1).maybeSingle();
  if (error) { console.error(error.message); throw new Fehler(503, "YouTube ist noch nicht eingerichtet (Tabelle fehlt)"); }
  return data || {};
}
async function setze(db: SupabaseClient, d: Json) { const { error } = await db.from("yt_konto").upsert({ id: 1, ...d }); if (error) { console.error(error.message); throw new Fehler(500, "Die Verbindung liess sich nicht speichern"); } }

/* Rückkehr von Google. Der Zustand gilt einmal und 10 Minuten. */
async function zurueck(db: SupabaseClient, q: URLSearchParams) {
  let yt = "ok";
  try {
    const k = await konto(db), z = q.get("state"); if (!z || !k.zustand || z !== k.zustand || !(Date.parse(k.zustandBis) > Date.now())) throw new Fehler(400, "zustand");
    await setze(db, { zustand: null, zustandBis: null });
    if (!q.get("code")) throw new Fehler(400, "abbruch");
    const t = await google({ grant_type: "authorization_code", code: q.get("code")!, redirect_uri: rueckkehr() });
    if (!t.refresh_token || !String(t.scope).includes("youtube.upload")) throw new Fehler(400, "rechte");
    const r = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${t.access_token}` }, signal: AbortSignal.timeout(15000) }), j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error("Kanal", r.status, j.error?.message); throw new Fehler(502, j.error?.errors?.[0]?.reason === "accessNotConfigured" ? "api" : "kanal"); }
    const c = j.items?.[0]; if (!c) throw new Fehler(400, "kanal");
    await setze(db, { token: t.refresh_token, kanal: c.snippet.title, kanalId: c.id, seit: new Date().toISOString() });
  } catch (e) { console.error("Verbinden", (e as Error).message); yt = e instanceof Fehler && /^[a-z]+$/.test(e.message) ? e.message : "fehler"; }
  return new Response(null, { status: 302, headers: { Location: `${APP}?v=berichte&yt=${yt}`, "Cache-Control": "no-store" } });
}

export async function bedienen(req: Request) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (req.method === "GET") return await zurueck(db, new URL(req.url).searchParams);
  try {
    const b: Json = await req.json().catch(() => ({})), nutzer = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const [{ data: ich }, { data: mb }] = await Promise.all([nutzer.rpc("app_info"), nutzer.rpc("mb_start")]);
    if (!ich?.echt || !mb || !(mb.leitung || mb.teams?.length)) throw new Fehler(403, "Keine Berechtigung");
    const admin = ich.rolle === "admin" && !ich.vorschau && !(ich.mfa && ich.aal !== "aal2");
    if (b.aktion === "stand") { const k = await konto(db); return antwort(200, { verbunden: !!k.token, kanal: k.token ? k.kanal : "", admin }); }
    if (ich.vorschau) throw new Fehler(403, "In der Vorschau wird nichts hochgeladen");
    if (b.aktion === "verbinden" || b.aktion === "trennen") {
      if (!admin) throw new Fehler(403, "Den Kanal verbindet nur ein Admin oder die Geschäftsstelle");
      if (b.aktion === "trennen") {
        const k = await konto(db); if (k.token) await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", body: new URLSearchParams({ token: k.token }), signal: AbortSignal.timeout(15000) }).catch((e) => console.error("Widerruf", e.message));
        await setze(db, { token: null, kanal: "", kanalId: "", seit: null }); return antwort(200, { ok: true });
      }
      geheim("YOUTUBE_CLIENT_SECRET"); const zustand = crypto.randomUUID() + crypto.randomUUID();
      await setze(db, { zustand, zustandBis: new Date(Date.now() + 600000).toISOString(), von: ich.echt });
      return antwort(200, { url: "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: geheim("YOUTUBE_CLIENT_ID"), redirect_uri: rueckkehr(), response_type: "code", access_type: "offline", prompt: "consent", state: zustand, scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly" }) });
    }
    if (b.aktion === "sitzung") {
      const sauber = (x: unknown, n: number) => String(x ?? "").replace(/[<>]/g, "").trim().slice(0, n), titel = sauber(b.titel, 100), groesse = Math.floor(Number(b.groesse));
      if (!titel) throw new Fehler(400, "Der Titel fehlt"); if (!(groesse > 0 && groesse <= MAX)) throw new Fehler(400, "Das Video ist zu gross, höchstens 1 GB");
      const k = await konto(db); if (!k.token) throw new Fehler(409, "Der YouTube-Kanal ist noch nicht verbunden");
      const t = await google({ grant_type: "refresh_token", refresh_token: k.token });
      // Der Origin gehört zur Sitzung: Nur damit erlaubt YouTube dem Browser der App das Hochladen
      const r = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status,paidProductPlacementDetails", { method: "POST", signal: AbortSignal.timeout(20000),
        headers: { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(groesse), Origin: new URL(APP).origin },
        body: JSON.stringify({ snippet: { title: titel, description: sauber(b.text, 4000), categoryId: "17", defaultLanguage: "de" }, status: { privacyStatus: "public", selfDeclaredMadeForKids: false }, paidProductPlacementDetails: { hasPaidProductPlacement: !!b.sponsor } }) });
      const ziel = r.headers.get("location");
      if (!r.ok || !ziel) {
        const j = await r.json().catch(() => ({})), g = j.error?.errors?.[0]?.reason; console.error("Sitzung", r.status, g, j.error?.message);
        throw new Fehler(502, g === "quotaExceeded" || g === "uploadLimitExceeded" ? "YouTube nimmt heute keine weiteren Videos an. Bitte morgen nochmals versuchen." : g === "accessNotConfigured" ? "Bei Google ist die YouTube Data API noch nicht aktiviert" : "YouTube nimmt das Video im Moment nicht an");
      }
      return antwort(200, { url: ziel });
    }
    throw new Fehler(400, "Unbekannte Aktion");
  } catch (e) { const f = e instanceof Fehler ? e : new Fehler(500, "Unerwarteter Fehler"); if (!(e instanceof Fehler)) console.error(e); return antwort(f.status, { error: f.message }); }
}
Deno.serve(bedienen);
