// Bälle online kaufen mit Twint, Apple Pay oder Karte über Stripe Checkout (Datenbank: supabase/fussball.sql, Abschnitt «Online kaufen»).
// verify_jwt = false, die Funktion prüft selbst.
//   {aktion: 'kauf', anzahl}   Eltern mit Anmeldung: legt den Kauf an und gibt die Adresse der Bezahlseite zurück
//   {aktion: 'pruefen', id}    nach der Rückkehr: fragt Stripe, ob bezahlt ist, falls die Meldung von Stripe noch nicht da war
//   Meldung von Stripe         mit Kopfzeile stripe-signature: checkout.session.completed, checkout.session.async_payment_succeeded, charge.refunded
// Preis und Familie kommen immer aus der Datenbank, nie vom Browser. Gutgeschrieben wird nur, was Stripe als bezahlt meldet, und jeder Kauf nur einmal (ff_kauf_ok).
// Secrets: STRIPE_KEY und STRIPE_WEBHOOK für echte Zahlungen, STRIPE_KEY_TEST und STRIPE_WEBHOOK_TEST für die Testumgebung.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
class Fehler extends Error { constructor(public status: number, msg: string) { super(msg); } }
const SEITE = (Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/") + "fussball/";
// deno-lint-ignore no-explicit-any
type Json = any;

async function stripe(live: boolean, pfad: string, daten?: Record<string, string>, einmal?: string): Promise<Json> {
  const key = Deno.env.get(live ? "STRIPE_KEY" : "STRIPE_KEY_TEST"); if (!key) throw new Fehler(503, "Der Online-Kauf ist noch nicht eingerichtet");
  const r = await fetch("https://api.stripe.com/v1/" + pfad, { method: daten ? "POST" : "GET", body: daten && new URLSearchParams(daten), signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${key}`, "Stripe-Version": "2024-06-20", ...(einmal ? { "Idempotency-Key": einmal } : {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("Stripe", r.status, j.error?.code, j.error?.param, j.error?.message); throw Object.assign(new Fehler(502, "Die Bezahlseite ist im Moment nicht erreichbar"), { param: j.error?.param }); }
  return j;
}
// Unterschrift von Stripe: HMAC-SHA256 über «Zeit.Inhalt», höchstens 5 Minuten alt
export async function echt(inhalt: string, kopf: string, geheim: string, jetzt = Date.now() / 1000) {
  const teile = kopf.split(",").map((x) => x.split("=")), t = teile.find(([k]) => k === "t")?.[1]; if (!t || !(Math.abs(jetzt - +t) <= 300)) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(geheim), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]), daten = new TextEncoder().encode(`${t}.${inhalt}`);
  for (const [k, v] of teile) if (k === "v1" && /^[0-9a-f]{64}$/.test(v || "") && await crypto.subtle.verify("HMAC", key, Uint8Array.from(v.match(/../g)!, (b) => parseInt(b, 16)), daten)) return true;
  return false;
}
async function gutschreiben(db: SupabaseClient, s: Json) {
  const id = s.metadata?.ff_kauf; if (!id || s.payment_status !== "paid") return;
  let art = "karte", hinweis: string | null = null;
  try {
    const d = (await stripe(s.livemode, `payment_intents/${s.payment_intent}?expand[]=latest_charge`)).latest_charge?.payment_method_details;
    if (d?.type === "twint") art = "twint"; else hinweis = ({ apple_pay: "Apple Pay", google_pay: "Google Pay" } as Record<string, string>)[d?.card?.wallet?.type] || null;
  } catch (e) { console.error("Zahlart", (e as Error).message); hinweis = "Zahlart unbekannt, siehe Stripe"; }              // die Bälle kommen trotzdem
  const { error } = await db.rpc("ff_kauf_ok", { zid: id, rappen: s.amount_total, waehrung: s.currency, echt: s.livemode, art, hinweis, beleg: s.payment_intent });
  if (error) { console.error("Gutschrift", error.message); throw new Fehler(500, "Gutschrift fehlgeschlagen"); }
}
async function meldung(db: SupabaseClient, req: Request) {
  const inhalt = await req.text(), kopf = req.headers.get("stripe-signature")!; let live: boolean | null = null;
  for (const [n, l] of [["STRIPE_WEBHOOK", true], ["STRIPE_WEBHOOK_TEST", false]] as [string, boolean][]) { const g = Deno.env.get(n); if (g && await echt(inhalt, kopf, g)) { live = l; break; } }
  if (live === null) throw new Fehler(400, "Unterschrift stimmt nicht");
  const e = JSON.parse(inhalt), o = e.data?.object || {}; if (e.livemode !== live) throw new Fehler(400, "Falsche Umgebung");
  if (e.type === "checkout.session.completed" || e.type === "checkout.session.async_payment_succeeded") await gutschreiben(db, o);
  if (e.type === "charge.refunded" && o.refunded === true && o.metadata?.ff_kauf) {
    const { error } = await db.rpc("ff_kauf_zurueck", { zid: o.metadata.ff_kauf, echt: live }); if (error) { console.error("Rückerstattung", error.message); throw new Fehler(500, "Rückerstattung nicht verbucht"); }
  }
  return antwort(200, { ok: true });
}

export async function bedienen(req: Request) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    if (req.headers.get("stripe-signature")) return await meldung(db, req);
    const body = await req.json().catch(() => ({})), nutzer = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    if (body.aktion === "kauf") {
      const { data: k, error } = await nutzer.rpc("ff_kauf_start", { anzahl: Number(body.anzahl) || 0 }); if (error) throw new Fehler(400, error.message);
      const was = `${k.anzahl} ${k.anzahl === 1 ? "Ball" : "Bälle"} für den FC Frauenfeld`, daten: Record<string, string> = {
        mode: "payment", locale: "de", submit_type: "pay", customer_email: k.email, client_reference_id: k.id, expires_at: String(Math.floor(Date.now() / 1000) + 1860),
        "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "chf", "line_items[0][price_data][unit_amount]": String(k.rappen),
        "line_items[0][price_data][product_data][name]": was, "line_items[0][price_data][product_data][description]": "1 Ball = 1 Training für 1 Kind",
        "metadata[ff_kauf]": k.id, "payment_intent_data[metadata][ff_kauf]": k.id, "payment_intent_data[description]": was, "payment_intent_data[receipt_email]": k.email,
        success_url: `${SEITE}#kauf=${k.id}`, cancel_url: `${SEITE}#kauf=abbruch`, "payment_method_types[0]": "twint", "payment_method_types[1]": "card" };
      let s: Json;
      try { s = await stripe(k.echt, "checkout/sessions", daten, k.id); }
      catch (e) {
        if (!String((e as Json).param || "").startsWith("payment_method_types")) throw e;                                  // Twint noch nicht freigegeben: vorerst nur Karte und Apple Pay
        delete daten["payment_method_types[1]"]; daten["payment_method_types[0]"] = "card"; s = await stripe(k.echt, "checkout/sessions", daten, k.id + "k");
      }
      const { error: x } = await db.rpc("ff_kauf_sitzung", { zid: k.id, sitzung: s.id }); if (x) throw new Fehler(500, "Der Kauf liess sich nicht anlegen");
      return antwort(200, { ok: true, url: s.url });
    }
    if (body.aktion === "pruefen") {
      const lesen = async () => { const { data, error } = await nutzer.rpc("ff_kauf_stand", { zid: String(body.id || "") }); if (error) throw new Fehler(400, error.message); return data; };
      let k = await lesen(); if (k.status === "offen" && k.sitzung) { await gutschreiben(db, await stripe(k.echt, `checkout/sessions/${encodeURIComponent(k.sitzung)}`)); k = await lesen(); }
      return antwort(200, { ok: true, status: k.status, anzahl: k.anzahl });
    }
    throw new Fehler(400, "Unbekannte Aktion");
  } catch (e) { const f = e instanceof Fehler ? e : new Fehler(500, "Unerwarteter Fehler"); if (!(e instanceof Fehler)) console.error(e); return antwort(f.status, { error: f.message }); }
}
Deno.serve(bedienen);
