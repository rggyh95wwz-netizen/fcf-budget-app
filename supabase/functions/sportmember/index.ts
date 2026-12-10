// Sportmember (= Holdsport) Abfrage: alle Teams + Mitglieder lesen, für den Abgleich mit Club Corner.
// Nur Admin/Geschäftsstelle (nicht in der Vorschau), mit 2FA (aal2), weil Kontaktdaten von Kindern drin sind.
// Secrets: SM_USER, SM_PASS (Sportmember-Login mit Klub-Admin-Rechten). Body {demo:true} = öffentliches Demo-Konto zum Testen.
// Liest nur, speichert nichts. API-Doku: https://api.holdsport.dk/docs
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const antwort = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const API = "https://api.holdsport.dk";
const ROLLE: Record<string, string> = { "1": "spieler", "2": "trainer", "3": "assistenz", "4": "verletzt", "5": "inaktiv", "6": "teamleiter", "null": "admin" };
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const nutzer = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: info, error: ie } = await nutzer.rpc("app_info");
    if (ie || !info) return antwort(401, { error: "Nicht angemeldet" });
    if (info.rolle !== "admin" || info.vorschau) return antwort(403, { error: "Nur Admin und Geschäftsstelle können Sportmember abfragen" });
    const body = await req.json().catch(() => ({}));
    const demo = body?.demo === true;
    if (!demo && info.aal !== "aal2") return antwort(403, { error: "Bitte zuerst mit dem Authenticator-Code freischalten", mfa: true });

    const user = demo ? "demo" : Deno.env.get("SM_USER"), pass = demo ? "demo" : Deno.env.get("SM_PASS");
    if (!user || !pass) return antwort(503, { error: "Sportmember ist noch nicht eingerichtet (Secrets SM_USER und SM_PASS fehlen)", setup: true });
    const headers = { Authorization: "Basic " + btoa(`${user}:${pass}`), Accept: "application/json", "User-Agent": "FCF-Staff/1.0" };
    const hol = async (pfad: string) => {
      const r = await fetch(API + pfad, { headers });
      if (r.status === 401) throw Object.assign(new Error("Sportmember-Login abgelehnt oder keine Berechtigung"), { status: r.status, pfad });
      if (!r.ok) throw Object.assign(new Error(`Sportmember antwortet ${r.status}`), { status: r.status, pfad });
      return r.json();
    };

    const teamsRoh = await hol("/v1/teams");
    const teams: unknown[] = [], mitgliedschaften: unknown[] = [], fehler: unknown[] = [];
    const personen = new Map<number, Record<string, unknown>>();
    for (const t of teamsRoh) {
      let mem: any[] = [];
      try { mem = await hol(`/v1/teams/${t.id}/members`); }
      catch (e) { fehler.push({ teamId: t.id, team: t.name, error: (e as Error).message }); continue; }
      teams.push({ smTeamId: t.id, name: t.name, meineRolle: ROLLE[String(t.role)], anzahl: mem.length });
      for (const m of mem) {
        const a = (m.addresses || [])[0] || {}, a2 = (m.addresses || [])[1] || {};
        if (!personen.has(m.id)) personen.set(m.id, {
          smId: m.id, vorname: txt(m.firstname), nachname: txt(m.lastname),
          geburtstag: typeof m.birthday === "string" ? m.birthday : "", kontaktSichtbar: m.birthday !== false,
          email: txt(a.email), email2: txt(a.email_ex), handy: txt(a.mobile), telefon: txt(a.telephone),
          adresse: txt(a.street), plz: txt(a.postcode), ort: txt(a.city),
          kontaktperson: txt(a.parents_name) || txt(a2.parents_name), kontaktEmail: txt(a2.email), kontaktHandy: txt(a2.mobile),
          mitgliedNr: txt(m.member_number), klubfelder: Array.isArray(m.club_fields) ? m.club_fields : [],
        });
        mitgliedschaften.push({ smId: m.id, smTeamId: t.id, team: t.name, rolle: ROLLE[String(m.role)] });
      }
    }
    return antwort(200, {
      ok: true, demo, zeit: new Date().toISOString(), teams, personen: [...personen.values()], mitgliedschaften, fehler,
      zusammenfassung: { teams: teams.length, personen: personen.size, mitgliedschaften: mitgliedschaften.length,
        mitKontakt: [...personen.values()].filter((p) => p.kontaktSichtbar).length,
        mitMitgliedNr: [...personen.values()].filter((p) => p.mitgliedNr).length,
        mitKlubfeldern: [...personen.values()].filter((p) => (p.klubfelder as unknown[]).length).length },
    });
  } catch (err) {
    const e = err as Error & { status?: number };
    return antwort(e.status === 401 ? 502 : 500, { error: String(e?.message || err) });
  }
});
