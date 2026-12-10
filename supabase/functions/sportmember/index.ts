// Sportmember (= Holdsport) Abfrage: alle Teams + Mitglieder lesen, für den Abgleich mit Club Corner.
// Nur Admin/Geschäftsstelle (nicht in der Vorschau), mit 2FA (aal2), weil Kontaktdaten von Kindern drin sind.
// Secrets: SM_USER, SM_PASS (Sportmember-Login mit Klub-Admin-Rechten). Body {demo:true} = öffentliches Demo-Konto zum Testen.
// Liest Teams, Mitglieder und Team-Notizen, speichert nichts. API-Doku: https://api.holdsport.dk/docs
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
/* Notiz-Text: HTML aus dem Web-Editor zu reinem Text (Zeilenumbrüche bleiben), damit die App nie fremdes HTML anzeigt */
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };
const ohneHtml = (v: unknown) => String(v ?? "")
  .replace(/<\s*br\s*\/?>/gi, "\n").replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, "\n").replace(/<li[^>]*>/gi, "• ")
  .replace(/<[^>]*>/g, "").replace(/&(#?\w+);/g, (m, k) => ENT[k.toLowerCase()] ?? (k[0] === "#" ? String.fromCharCode(parseInt(k.slice(1).replace(/^x/i, "0x"))) : m))
  .replace(/\n{3,}/g, "\n\n").trim();
const dateiName = (p: unknown) => { const n = String(p).split("?")[0].split("/").pop() || ""; try { return decodeURIComponent(n) || "Anhang"; } catch (_) { return n || "Anhang"; } };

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

    // Teams, die in der App als «gehört nicht zum FCF» markiert sind: Mitglieder und Notizen werden gar nicht geladen
    const { data: ein } = await nutzer.from("einstellungen").select("data").eq("id", 1).maybeSingle();
    const aus = new Set<number>(demo ? [] : (ein?.data?.einstellungen?.smAus || []).map(Number));
    const teamsRoh = await hol("/v1/teams");
    const teams: unknown[] = [], mitgliedschaften: unknown[] = [], fehler: unknown[] = [], notizen: unknown[] = [];
    let ohneNotizen = 0;
    const personen = new Map<number, Record<string, unknown>>();
    for (const t of teamsRoh) {
      const farbe = { farbe1: txt(t.primary_color), farbe2: txt(t.secondary_color) };
      if (aus.has(t.id)) { teams.push({ smTeamId: t.id, name: t.name, meineRolle: ROLLE[String(t.role)], anzahl: null, aus: true, ...farbe, klubfelder: "" }); continue; }
      let mem: any[] = [];
      try { mem = await hol(`/v1/teams/${t.id}/members`); }
      catch (e) { fehler.push({ teamId: t.id, team: t.name, error: (e as Error).message }); continue; }
      // Klubfelder gehören zum Verein des Teams: gleiche Feld-Nummern = gleicher Verein
      const kf = [...new Set(mem.flatMap((m) => Array.isArray(m.club_fields) ? m.club_fields.map((f: any) => f.club_field_id) : []))].sort((x, y) => x - y).join(",");
      teams.push({ smTeamId: t.id, name: t.name, meineRolle: ROLLE[String(t.role)], anzahl: mem.length, aus: false, ...farbe, klubfelder: kf });
      // Notizen sieht nur, wer im Team ist (Klub-Admins ohne Teamrolle bekommen 404)
      let ns: any[] = [];
      try { ns = t.role === null ? [] : await hol(`/v1/teams/${t.id}/notes`); } catch (_) { ns = []; }
      if (t.role === null) ohneNotizen++;
      for (const n of ns) notizen.push({ smTeamId: t.id, team: t.name, titel: txt(n.title), text: ohneHtml(n.body), zeit: n.created_at, von: txt(n.created_by),
        anhang: n.attachment_path ? API + n.attachment_path : "", anhangName: n.attachment_path ? dateiName(n.attachment_path) : "" });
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
      ok: true, demo, zeit: new Date().toISOString(), teams, personen: [...personen.values()], mitgliedschaften, fehler, notizen, ohneNotizen,
      ausgeblendet: aus.size,
      zusammenfassung: { teams: teams.length - teams.filter((t: any) => t.aus).length, personen: personen.size, mitgliedschaften: mitgliedschaften.length,
        mitKontakt: [...personen.values()].filter((p) => p.kontaktSichtbar).length,
        mitMitgliedNr: [...personen.values()].filter((p) => p.mitgliedNr).length,
        mitKlubfeldern: [...personen.values()].filter((p) => (p.klubfelder as unknown[]).length).length },
    });
  } catch (err) {
    const e = err as Error & { status?: number };
    return antwort(e.status === 401 ? 502 : 500, { error: String(e?.message || err) });
  }
});
