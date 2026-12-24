// Elternseite (eltern/index.html, Datenbank: supabase/aufstellung.sql): Bilder und Mitteilungen. Stand, Tore und Programm holt die Seite direkt aus der Datenbank (au_seite).
// verify_jwt = false: Eltern haben kein Konto. Bilder gibt es nur mit dem Zugang aus dem PIN, geprüft in der Datenbank.
//   {aktion: 'bilder', team, zugang, spiel}      Links auf die Fotos vom Spiel und auf die Gesichter für «Namen lernen», gültig eine Stunde
//   {aktion: 'schluessel'}                       öffentlicher Teil des Push-Schlüssels
//   {aktion: 'abo', team, zugang, abo, weg}      Mitteilungen für ein Gerät ein- oder ausschalten
//   {aktion: 'melden', id}                       Trainer (mit Anmeldung): Anpfiff, Tor oder Schluss an die Eltern melden. Was neu ist, bestimmt die Datenbank
//   {aktion: 'aufraeumen', token}                pg_cron, täglich: Fotos nach 30 Tagen löschen
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
class Fehler extends Error { constructor(public status: number, msg: string) { super(msg); } }
const APP = Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/";
const text = (v: unknown, max = 200) => typeof v === "string" ? v.slice(0, max) : null;

async function schluessel(db: SupabaseClient) {
  let { data } = await db.rpc("push_schluessel");
  if (!data?.push_privat) { const k = webpush.generateVAPIDKeys(); ({ data } = await db.rpc("push_schluessel", { oeffentlich: k.publicKey, privat: k.privateKey })); }
  if (!data?.push_privat) throw new Fehler(500, "Push ist nicht eingerichtet");
  return { oeffentlich: data.push_oeffentlich as string, privat: data.push_privat as string };
}
async function links(db: SupabaseClient, eimer: string, pfade: string[]) {
  if (!pfade.length) return new Map<string, string>();
  const { data, error } = await db.storage.from(eimer).createSignedUrls(pfade, 3600); if (error) throw error;
  return new Map((data || []).filter((x) => x.signedUrl && x.path).map((x) => [x.path!, x.signedUrl]));
}

type Neu = { art: "los" | "tor" | "aus"; wir?: boolean; m?: number | null; name?: string | null };
type Meldung = { team: string; gegner: string; stand: string; neu: Neu[]; nam: number; tore: number; zugang: string };
type Abo = { endpoint: string; p256dh: string; auth: string; zugang: string | null };
export function nachricht(x: Neu, d: Meldung, mitName: boolean) {
  if (x.art === "los") return { titel: "Anpfiff", text: `FC Frauenfeld gegen ${d.gegner} hat begonnen.` };
  if (x.art === "aus") return { titel: `Spielende ${d.stand}`, text: `FC Frauenfeld gegen ${d.gegner}` };
  return { titel: x.wir ? `Tor! ${d.stand} für Frauenfeld` : `${d.stand}, Tor für ${d.gegner}`, text: [x.m ? `${x.m}. Minute` : "", x.wir && mitName ? x.name || "" : ""].filter(Boolean).join(", ") || `FC Frauenfeld gegen ${d.gegner}` };
}
async function melden(db: SupabaseClient, id: string) {
  const { data, error } = await db.rpc("au_melden", { sid: id }); if (error) throw error;
  const d = data as Meldung | null; if (!d?.neu?.length) return 0;
  const { data: alle, error: e2 } = await db.from("au_abos").select("endpoint,p256dh,auth,zugang").eq("teamId", d.team); if (e2) throw e2;
  const mitPin = (a: Abo) => a.zugang === d.zugang, abos = ((alle || []) as Abo[]).filter((a) => d.tore === 2 || mitPin(a)); if (!abos.length) return 0;
  const k = await schluessel(db), weg: string[] = []; let ok = 0;
  const sende = async (a: Abo, x: Neu) => {
    try {
      const n = nachricht(x, d, d.nam === 2 || (d.nam === 1 && mitPin(a)));
      const r = webpush.generateRequestDetails({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify({ ...n, team: d.team, ref: `spiel-${id}` }),
        { vapidDetails: { subject: APP, publicKey: k.oeffentlich, privateKey: k.privat }, TTL: 3600, urgency: "high" });
      const { "Content-Length": _, ...headers } = r.headers as Record<string, string>;
      const y = await fetch(r.endpoint, { method: "POST", headers, body: r.body as BodyInit, redirect: "error", signal: AbortSignal.timeout(8000) }); await y.body?.cancel();
      if (y.ok) ok++; else if (y.status === 404 || y.status === 410) weg.push(a.endpoint); else console.error("Push", y.status);
    } catch (e) { console.error("Push", (e as Error).message); }
  };
  for (const x of d.neu) for (let i = 0; i < abos.length; i += 25) await Promise.all(abos.slice(i, i + 25).map((a) => sende(a, x)));
  if (weg.length) await db.from("au_abos").delete().in("endpoint", weg); // Gerät hat Mitteilungen ausgeschaltet
  return ok;
}
async function aufraeumen(db: SupabaseClient) {
  const { data, error } = await db.rpc("au_alte_fotos"); if (error) throw error;
  const l = (data || []) as string[];
  for (let i = 0; i < l.length; i += 100) { const t = l.slice(i, i + 100), { error: e } = await db.storage.from("spielfotos").remove(t); if (e) throw e; await db.from("au_fotos").delete().in("pfad", t); }
  return l.length;
}

if (import.meta.main) Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!, db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const body = await req.json().catch(() => ({})), aktion = String(body.aktion || ""), team = text(body.team, 40), zugang = text(body.zugang);
    if (aktion === "schluessel") return antwort(200, { schluessel: (await schluessel(db)).oeffentlich });
    if (aktion === "bilder") {
      const { data, error } = await db.rpc("au_bilder", { team, zugang, spiel: text(body.spiel, 40) }); if (error) throw error;
      if (!data) throw new Fehler(403, "Bitte den PIN nochmals eingeben");
      const kinder = data.kinder as { name: string; pfad: string; nr: string | null }[], [f, k] = await Promise.all([links(db, "spielfotos", data.fotos), links(db, "fotos", kinder.map((x) => x.pfad))]);
      return antwort(200, { fotos: (data.fotos as string[]).map((p) => f.get(p)).filter(Boolean), kinder: kinder.map((x) => ({ name: x.name, nr: x.nr, url: k.get(x.pfad) })).filter((x) => x.url) });
    }
    if (aktion === "abo") {
      const { data, error } = await db.rpc("au_abo", { team, zugang, abo: { endpoint: text(body.abo?.endpoint, 1000), keys: { p256dh: text(body.abo?.keys?.p256dh), auth: text(body.abo?.keys?.auth, 100) } }, weg: body.weg === true }); if (error) throw error;
      if (!data) throw new Fehler(409, "Mitteilungen gehen für dieses Team gerade nicht"); return antwort(200, { ok: true });
    }
    if (aktion === "melden") {
      // Nur wer das Spiel mit seiner Anmeldung sehen darf (RLS), kann eine Mitteilung auslösen
      const id = text(body.id, 40) || "", nutzer = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
      const { data } = await nutzer.from("au_spiele").select("id").eq("id", id).maybeSingle(); if (!data) throw new Fehler(403, "Keine Berechtigung");
      return antwort(200, { ok: true, verschickt: await melden(db, id) });
    }
    if (aktion === "aufraeumen") {
      const { data: ok } = await db.rpc("aufraeumen_ok", { t: String(body.token || "") }); if (ok !== true) throw new Fehler(403, "Nicht erlaubt");
      return antwort(200, { ok: true, geloescht: await aufraeumen(db) });
    }
    throw new Fehler(400, "Unbekannte Aktion");
  } catch (e) { const f = e instanceof Fehler ? e : new Fehler(500, "Unerwarteter Fehler"); if (!(e instanceof Fehler)) console.error(e); return antwort(f.status, { error: f.message }); }
});
