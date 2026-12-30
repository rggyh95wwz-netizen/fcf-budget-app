// Wer kommt ins Training? Liest die nächsten Trainings eines Teams mit den An- und Abmeldungen aus Sportmember (nur lesen, speichert nichts).
// POST {teamId}. Nur für Personen, die dem Team in der geltenden Saison als Trainer/in zugeordnet sind, nicht in der Vorschau. verify_jwt ist AN.
// Geliefert werden Namen, Antwort und ein allfälliger Kommentar zur Absage. Keine Kontaktdaten.
// Secrets: SM_USER, SM_PASS (wie Function «sportmember»). Doku der Schnittstelle: https://github.com/Holdsport/holdsport-api
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { saison, trainings } from "./auswerten.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const API = "https://api.holdsport.dk";
const TRAINER = ["HT", "TR", "HTR", "TH", "SPEZ", "TRP", "BET", "BETP"];   // Funktionen, die das Trainerteam bilden (funktionen.id)

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const nutzer = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: info, error: ie } = await nutzer.rpc("app_info");
    if (ie || !info?.rolle || !info.personId) return antwort(401, { error: "Nicht angemeldet" });
    if (info.vorschau) return antwort(403, { error: "In der Vorschau nicht verfügbar", aus: true });
    if (info.mfa) return antwort(403, { error: "Bitte zuerst mit dem Authenticator-Code freischalten" });
    const teamId = String((await req.json().catch(() => ({})))?.teamId || "");

    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const [ez, sa, te, zu] = await Promise.all([
      db.from("einstellungen").select("data").limit(1).single(), db.from("saisons").select("id,status"), db.from("teams").select("id"),
      db.from("zuordnungen").select("saisonId,funktionId").eq("personId", info.personId).eq("teamId", teamId),
    ]);
    const f = ez.error || sa.error || te.error || zu.error; if (f) throw new Error(f.message);
    const map = ez.data!.data?.einstellungen?.teamMap, sid = saison(map, sa.data!, te.data!.map((t) => t.id), new Date());
    if (!zu.data!.some((z) => z.saisonId === sid && TRAINER.includes(z.funktionId))) return antwort(403, { error: "Nur für das Trainerteam", aus: true });
    const sm = Object.entries(map?.[sid]?.sm || {}).filter(([, v]) => v === teamId).map(([id]) => id);
    if (!sm.length) return antwort(200, { aus: true, trainings: [] });

    const user = Deno.env.get("SM_USER"), pass = Deno.env.get("SM_PASS");
    if (!user || !pass) return antwort(503, { error: "Sportmember ist noch nicht eingerichtet" });
    const hol = async (pfad: string) => {
      const r = await fetch(API + pfad, { headers: { Authorization: "Basic " + btoa(`${user}:${pass}`), Accept: "application/json", "User-Agent": "FCF-Staff/1.0" }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`Sportmember antwortet ${r.status}`);
      return r.json();
    };
    const heute = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
    const l = (await Promise.all(sm.map(async (id) => {
      const [mitglieder, termine] = await Promise.all([hol(`/v1/teams/${id}/members`), hol(`/v1/teams/${id}/activities?date=${heute}&per_page=30`)]);
      return trainings(termine, mitglieder);
    }))).flat().sort((a, b) => a.start.localeCompare(b.start)).slice(0, 10);

    // Sportmember-ID → PersonID, damit die App Foto und Rückennummer zeigen kann
    const ids = [...new Set(l.flatMap((t) => t.personen.map((p) => p.smId)))], cc = new Map<number, string>();
    if (ids.length) { const { data } = await db.from("mitglieder").select("ccId,smId").in("smId", ids); for (const m of data || []) cc.set(Number(m.smId), String(m.ccId)); }
    return antwort(200, { zeit: new Date().toISOString(), trainings: l.map((t) => ({ ...t, personen: t.personen.map(({ smId, ...p }) => ({ ...p, ccId: cc.get(smId) || "" })) })) });
  } catch (err) {
    return antwort(502, { error: String((err as Error)?.message || err) });
  }
});
