// Abgleich jede Nacht: liest Sportmember (nur lesen), vergleicht mit Club Corner (mitglieder) und den Zuordnungen in FCF Staff.
// POST {token}: Schlüssel aus dem Vault (aufraeumen_ok), sonst passiert nichts. verify_jwt ist AUS. Zeitplan und Tabelle: supabase/abgleich.sql.
// Speichert Sportmember-ID und Teams pro Mitglied und die Liste «Zu tun» (14 Tage). Keine Kontaktdaten. In Sportmember ändert sich nichts.
// Mail an die in FCF Staff gewählten Empfänger nur bei neuen Punkten, einem neuen Fehler oder einem Termin im Transferfenster, mit Zahlen statt Namen.
// Secrets: SM_USER, SM_PASS (wie Function «sportmember»), SMTP_* (wie Function «anmeldung»).
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";
import { neuSeit, saisonId, SmPerson, TeamErgebnis, transferTermin, vergleiche, zuordnungsSaison } from "./vergleich.ts";

const API = "https://api.holdsport.dk", TAGE = 14;
const ROLLE: Record<string, string> = { "1": "spieler", "2": "trainer", "3": "assistenz", "4": "verletzt", "5": "inaktiv", "6": "teamleiter", "null": "admin" };
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const txt = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

async function alle(db: SupabaseClient, tabelle: string, spalten: string, sort: string, filter: (q: any) => any = (q) => q) {
  const l: any[] = [];
  for (let o = 0; ; o += 1000) {
    const { data, error } = await filter(db.from(tabelle).select(spalten)).order(sort).range(o, o + 999);
    if (error) throw new Error(`${tabelle}: ${error.message}`);
    l.push(...data); if (data.length < 1000) return l;
  }
}

/* Alle Teams. Ist ein zugeordnetes nicht lesbar, bricht der Lauf ab: ein halber Stand würde falsche Lücken melden. */
async function sportmember(ids: Set<string>) {
  const user = Deno.env.get("SM_USER"), pass = Deno.env.get("SM_PASS");
  if (!user || !pass) throw new Error("Sportmember ist nicht eingerichtet (Secrets fehlen)");
  const hol = async (pfad: string) => {
    const r = await fetch(API + pfad, { headers: { Authorization: "Basic " + btoa(`${user}:${pass}`), Accept: "application/json", "User-Agent": "FCF-Staff/1.0" }, signal: AbortSignal.timeout(30000) });
    if (r.status === 401) throw new Error("Sportmember-Login abgelehnt");
    if (!r.ok) throw new Error(`Sportmember antwortet ${r.status}`);
    return r.json();
  };
  const roh: any[] = await hol("/v1/teams"), personen = new Map<number, SmPerson>(), mitgliedschaften: { smId: number; smTeamId: string; rolle: string }[] = [];
  const fehlt = [...ids].filter((id) => !roh.some((t) => String(t.id) === id));
  if (fehlt.length) throw new Error(`${fehlt.length} zugeordnete${fehlt.length > 1 ? "" : "s"} Sportmember-Team${fehlt.length > 1 ? "s" : ""} nicht gefunden, bitte die Team-Zuordnung prüfen`);
  let vollstaendig = true;
  for (const t of roh) for (const m of await hol(`/v1/teams/${t.id}/members`).catch((e) => { if (ids.has(String(t.id))) throw e; vollstaendig = false; return []; })) {
    if (!personen.has(m.id)) personen.set(m.id, { smId: m.id, vorname: txt(m.firstname), nachname: txt(m.lastname), geburtstag: txt(m.birthday), mitgliedNr: txt(m.member_number) });
    mitgliedschaften.push({ smId: m.id, smTeamId: String(t.id), rolle: ROLLE[String(m.role ?? null)] || "" });
  }
  return { personen: [...personen.values()], mitgliedschaften, vollstaendig, unbekannt: roh.filter((t) => !ids.has(String(t.id))).map((t) => ({ id: String(t.id), name: txt(t.name) })) };
}

/* Empfänger: einstellungen.smMail (in FCF Staff unter Importe angehakt), nur aktive Admins und Geschäftsstelle. Ohne Auswahl nur die Geschäftsstelle. */
async function mail(db: SupabaseClient, verein: any, wahl: string[] | undefined, betreff: string, saetze: string[], liste: string[], typ = "abgleich", ref?: string) {
  const pass = Deno.env.get("SMTP_PASS"); if (!pass) return "kein Mailversand";
  const { data: ad } = await db.from("benutzer").select("email,rolle").in("rolle", ["admin", "geschaeftsstelle"]).eq("aktiv", true);
  const an = [...new Set((ad || []).filter((b: any) => Array.isArray(wahl) ? wahl.includes(String(b.email).toLowerCase()) : b.rolle === "geschaeftsstelle").map((b: any) => String(b.email).toLowerCase()))].join(", "); if (!an) return "kein Empfänger";
  const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com", port = Deno.env.get("SMTP_PORT") || "465";
  const tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port: +port, secure: port === "465", auth: { user, pass } });
  const link = (Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/") + "?v=einstellungen&tab=import";
  let fehler = "";
  try {
    await tr.sendMail({ from: `"${Deno.env.get("SMTP_NAME") || verein?.name || "FC Frauenfeld"}" <${user}>`, to: an, subject: betreff,
      text: ["Hallo zusammen", "", ...saetze, ...(liste.length ? ["", ...liste.map((x) => `- ${x}`)] : []), "", `Namen und Liste in FCF Staff: ${link}`].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px"><p>Hallo zusammen</p><p>${saetze.map(esc).join("<br>")}</p>${liste.length ? `<ul>${liste.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}<p style="margin:18px 0"><a href="${esc(link)}" style="background:#d61f2c;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Liste in FCF Staff öffnen</a></p></div>` });
  } catch (e) { fehler = String((e as Error).message).slice(0, 300); }
  await db.from("mail_log").insert({ typ, an, betreff, von: "automatisch", ok: !fehler, ...(ref ? { ref } : {}), ...(fehler ? { fehler } : {}) });
  return fehler ? "Mailfehler" : "gesendet";
}

/* Erinnerung ans Transferfenster, nur wenn jemand wartet. Zahlen statt Namen. */
async function transferMail(db: SupabaseClient, verein: any, ein: any, e: any) {
  const n = (e?.transfer?.personen || 0) + (e?.transfer?.anmeldungen || 0), t = transferTermin(ein.smFenster); if (!n || !t) return "nichts fällig";
  const { data } = await db.from("mail_log").select("id").eq("typ", "transfer").eq("ref", t.ref).eq("ok", true).limit(1); if (data?.length) return "schon gesendet";
  const d = (s: string) => s.split("-").reverse().join("."), wer = n === 1 ? "1 Person wartet" : `${n} Personen warten`;
  const [betreff, satz] = t.stand === "vorher" ? [`Transferfenster öffnet am ${d(t.von)}: ${wer}`, "Bitte jetzt vorbereiten: Anmeldung, Unterlagen und alten Verein klären."]
    : t.stand === "offen" ? [`Jetzt transferieren bis ${d(t.bis)}: ${wer}`, `Das Transferfenster ist offen bis ${d(t.bis)}. Bitte in Club Corner transferieren.`]
    : [`Transferfenster vorbei: ${wer} noch`, "Bitte in FCF Staff das Datum des nächsten Fensters eintragen, dann kommt die Erinnerung wieder rechtzeitig."];
  const liste = (e.teams || []).map((x: any) => [x.name, x.punkte.filter((p: any) => p.art === "transfer").length]).filter((x: any) => x[1]).map((x: any) => `${x[0]}: ${x[1]}`);
  if (e.transfer.anmeldungen) liste.push(`Neuanmeldungen von einem anderen Verein: ${e.transfer.anmeldungen}`);
  return await mail(db, verein, ein.smMail, betreff, [`${wer} auf den Transfer zu uns.`, satz], liste, "transfer", t.ref);
}

async function lauf(db: SupabaseClient) {
  const { data: ez, error: ee } = await db.from("einstellungen").select("data").limit(1).single(); if (ee) throw new Error(ee.message);
  const ein = ez.data?.einstellungen || {}, verein = ez.data?.verein;
  const { data: letzte } = await db.from("abgleich").select("ok,ergebnis").order("id", { ascending: false }).limit(TAGE + 1);
  const vorher = letzte?.[0], letzterGuter = letzte?.find((x: any) => x.ok);
  try {
    const saisons = await alle(db, "saisons", "id,name,status", "id"), laufend = saisons.find((s) => s.status === "laufend")?.id;
    // Trainer-Soll: Saison nach Datum, sonst die laufende (wie smTrSaison() in der App)
    const trSaison = saisons.find((s) => s.id === saisonId(new Date())) || saisons.find((s) => s.id === laufend);
    const teams = (await alle(db, "teams", "id,name,kategorie,aktiv", "id")).filter((t) => t.aktiv !== false);
    // Team-Zuordnung: Saison nach Datum, sobald dort etwas zugeordnet ist, sonst die laufende (wie tmSid() in der App)
    const zuSaison = zuordnungsSaison(ein.teamMap, saisons, teams.map((t) => t.id), saisonId(new Date()));
    const teamMap: Record<string, string> = Object.fromEntries(Object.entries(ein.teamMap?.[zuSaison]?.sm || {}).filter(([, v]) => teams.some((t) => t.id === v))) as Record<string, string>;
    if (!Object.keys(teamMap).length) throw new Error("In der Team-Zuordnung ist kein Sportmember-Team zugeordnet");
    const [mitglieder, zu, fk, personen, anmeldungen, sm] = await Promise.all([
      alle(db, "mitglieder", '"ccId",nachname,vorname,geburtstag,spieler,trainer,funktionaer,"appTeams","smTeams","smId","zuletztImport"', "ccId", (q) => q.eq("aktiv", true)),
      alle(db, "zuordnungen", 'id,"personId","teamId","funktionId",rolle', "id", (q) => q.eq("saisonId", trSaison?.id || "")),
      alle(db, "funktionen", "id,bereich", "id", (q) => q.in("bereich", ["Trainer", "Spezialtrainer"])),
      alle(db, "personen", 'id,vorname,nachname,"ccId",aktiv', "id"),
      alle(db, "anmeldungen", 'id,"ccNr",vorname,nachname,geburtsdatum,status,transfer:daten->>transfer', "id"),
      sportmember(new Set(Object.keys(teamMap))),
    ]);
    if (!mitglieder.length) throw new Error("Die Mitgliederliste ist leer");
    const pid = new Map(personen.filter((p) => p.aktiv !== false).map((p) => [p.id, p])), fid = new Set(fk.map((f) => f.id));
    const staff = zu.filter((z) => fid.has(z.funktionId) && pid.has(z.personId)).map((z) => ({ geburtsdatum: "", ...pid.get(z.personId), teamId: z.teamId, aushilfe: /^aushilfe/i.test(String(z.rolle || "").trim()) }));
    const r = vergleiche({ mitglieder, personen: sm.personen, mitgliedschaften: sm.mitgliedschaften, staff, teams, anmeldungen, teamMap, teamSysteme: ein.teamSysteme || {}, verschieden: ein.smVerschieden || [], schnuppert: ein.smSchnuppert || {}, transfer: ein.smTransfer || {}, gruppe: ein.smGruppe || {}, anderswo: ein.smAnderswo || {}, fenster: ein.smFenster });
    // Fehlt ein Team ohne Zuordnung, bleiben gemerkte IDs stehen
    const zeilen = sm.vollstaendig ? r.zeilen : r.zeilen.filter((z) => z.smId);
    if (zeilen.length) { const { error } = await db.rpc("mitglieder_sm", { zeilen }); if (error) throw new Error("Sportmember-ID nicht gespeichert: " + error.message); }
    const zugeordnet = ein.teamMap?.[zuSaison]?.sm || {}, unbekannt = sm.unbekannt.filter((t) => !zugeordnet[t.id] && !/warteliste/i.test(t.name)).map((t) => t.name);
    const ergebnis = { saison: trSaison?.name || "", ccStand: mitglieder.map((m) => m.zuletztImport || "").sort().pop() || null, verknuepft: r.verknuepft, personenSm: sm.personen.length, unbekannt, transfer: r.transfer, teams: r.teams };
    const { error } = await db.from("abgleich").insert({ ok: true, offen: r.offen, ergebnis }); if (error) throw new Error(error.message);
    const neu = neuSeit(r.teams, (letzterGuter?.ergebnis?.teams || []) as TeamErgebnis[]), n = neu.reduce((a, t) => a + t.punkte.length, 0);
    const post = n ? await mail(db, verein, ein.smMail, n === 1 ? "Sportmember: 1 neuer Punkt zu erledigen" : `Sportmember: ${n} neue Punkte zu erledigen`,
      [`Der Abgleich von heute Nacht hat ${n === 1 ? "einen neuen Unterschied" : `${n} neue Unterschiede`} zwischen Club Corner, FCF Staff und Sportmember gefunden. Offen sind insgesamt ${r.offen}.`], neu.map((t) => `${t.name}: ${t.punkte.length}`)) : "nichts Neues";
    return { ok: true, offen: r.offen, neu: n, nachgefuehrt: zeilen.length, mail: post, transfer: await transferMail(db, verein, ein, ergebnis).catch(() => "Fehler") };
  } catch (e) {
    const fehler = String((e as Error).message).slice(0, 300);
    await db.from("abgleich").insert({ ok: false, fehler });
    if (vorher?.ok !== false) await mail(db, verein, ein.smMail, "Sportmember: Abgleich hat nicht geklappt", [`Der Abgleich von heute Nacht ist abgebrochen: ${fehler}.`, "Die nächste Mail kommt erst, wenn es wieder klappt und es etwas Neues gibt."], []);
    await transferMail(db, verein, ein, letzterGuter?.ergebnis).catch(() => {});
    return { ok: false, fehler };
  } finally {
    await db.from("abgleich").delete().lt("zeit", new Date(Date.now() - TAGE * 864e5).toISOString());
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return antwort(405, { error: "Nur POST" });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), body = await req.json().catch(() => ({}));
    const { data: ok } = await db.rpc("aufraeumen_ok", { t: String(body?.token || "") });
    if (ok !== true) return antwort(403, { error: "Keine Berechtigung" });
    return antwort(200, await lauf(db));
  } catch (e) { console.error("abgleich", (e as Error).message); return antwort(500, { error: "Abgleich nicht möglich" }); }
});
