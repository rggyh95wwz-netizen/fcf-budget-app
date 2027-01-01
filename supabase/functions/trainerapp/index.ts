// Anmeldungen zum Training für die private Trainer-App (nur lesen, speichert nichts).
// GET ?teams=FF11,FF14 mit Kopfzeile «x-zugang: fcf_…». Den Code holt die Person in FCF Staff (supabase/training_zugang.sql), er gehört nur ihr.
// Geliefert werden nur verlangte Teams, denen sie in der geltenden Saison als Trainer/in zugeordnet ist: Zeiten und Antworten mit Vornamen, keine Gründe, keine Kennungen.
// verify_jwt ist AUS: Die Trainer-App kennt kein Login von FCF Staff. Secrets: SM_USER, SM_PASS (wie «training»).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { saison, trainings } from "../training/auswerten.ts";
import { knapp } from "./kurz.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "x-zugang", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Max-Age": "86400" };
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const API = "https://api.holdsport.dk";
const TRAINER = ["HT", "TR", "HTR", "TH", "SPEZ", "TRP", "BET", "BETP"];   // gleich wie in «training»
const FRISCH = 60e3, merk = new Map<string, { zeit: number; daten: Promise<ReturnType<typeof knapp>> }>();   // eine Minute, damit Sportmember nicht bei jedem Tippen gefragt wird

async function team(ids: string[], heute: string) {
  const user = Deno.env.get("SM_USER"), pass = Deno.env.get("SM_PASS");
  if (!user || !pass) throw new Error("Sportmember ist noch nicht eingerichtet");
  const hol = async (pfad: string) => {
    const r = await fetch(API + pfad, { headers: { Authorization: "Basic " + btoa(`${user}:${pass}`), Accept: "application/json", "User-Agent": "FCF-Staff/1.0" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`Sportmember antwortet ${r.status}`);
    return r.json();
  };
  return (await Promise.all(ids.map(async (id) => {
    const [mitglieder, termine] = await Promise.all([hol(`/v1/teams/${id}/members`), hol(`/v1/teams/${id}/activities?date=${heute}&per_page=30`)]);
    return knapp(trainings(termine, mitglieder), mitglieder);
  }))).flat().sort((a, b) => (a.datum + a.von).localeCompare(b.datum + b.von)).slice(0, 12);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const code = req.headers.get("x-zugang") || "";
  if (req.method !== "GET" || !/^fcf_[0-9a-f]{64}$/.test(code)) return antwort(401, { error: "Der Code stimmt nicht" });
  const verlangt = (new URL(req.url).searchParams.get("teams") || "").split(",");
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const z = await db.from("training_zugang").select("personId").eq("hash", hash).maybeSingle(); if (z.error) throw new Error(z.error.message);
    if (!z.data) return antwort(401, { error: "Der Code gilt nicht mehr" });
    const personId = z.data.personId;
    const [be, ez, sa, te, zu] = await Promise.all([
      db.from("benutzer").select("rolle").eq("personId", personId).eq("aktiv", true), db.from("einstellungen").select("data").limit(1).single(),
      db.from("saisons").select("id,status"), db.from("teams").select("id"), db.from("zuordnungen").select("saisonId,teamId,funktionId").eq("personId", personId),
    ]);
    const f = be.error || ez.error || sa.error || te.error || zu.error; if (f) throw new Error(f.message);
    if (!be.data!.some((b) => b.rolle === "admin")) return antwort(401, { error: "Der Code gilt nicht mehr" });
    const map = ez.data!.data?.einstellungen?.teamMap, sid = saison(map, sa.data!, te.data!.map((t) => t.id), new Date());
    const meine = [...new Set(zu.data!.filter((x) => x.saisonId === sid && TRAINER.includes(x.funktionId) && verlangt.includes(String(x.teamId))).map((x) => String(x.teamId)))];
    const heute = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
    const l = await Promise.all(meine.map(async (teamId) => {
      const sm = Object.entries(map?.[sid]?.sm || {}).filter(([, v]) => v === teamId).map(([id]) => id); if (!sm.length) return [];
      let m = merk.get(teamId);
      if (!m || Date.now() - m.zeit > FRISCH) { merk.set(teamId, m = { zeit: Date.now(), daten: team(sm, heute) }); m.daten.catch(() => merk.delete(teamId)); }
      return (await m.daten).map((t) => ({ team: teamId, ...t }));
    }));
    await db.from("training_zugang").update({ genutzt: new Date().toISOString() }).eq("personId", personId);
    return antwort(200, { zeit: new Date().toISOString(), teams: meine, trainings: l.flat() });
  } catch (err) {
    console.error(err); return antwort(502, { error: "Die Anmeldungen sind gerade nicht erreichbar" });
  }
});
