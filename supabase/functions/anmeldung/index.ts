// Öffentliche Mitglieder-Anmeldung der App FCF Staff (ohne Login, verify_jwt = false).
// POST {aktion: 'info'}                       → Vereinsname, aktive Teams, Datenschutz-Text, Formular offen?
// POST {aktion: 'senden', daten, dateien, hp, ms} → speichert die Anmeldung (Tabelle anmeldungen, Bilder im privaten Bucket «anmeldungen»),
//                                                  Bestätigung an die angegebene E-Mail, Info an alle aktiven Admins und die Geschäftsstelle.
// POST {aktion: 'aufraeumen', token}              → täglicher Datenschutz-Lauf (nur mit Schlüssel aus dem Vault, siehe schema.sql),
//                                                  danach Erinnerung an die Admins, wenn ein Club Corner Pflicht-Export fehlt oder älter als 7 Tage ist.
// Schutz: Honeypot-Feld, Mindest-Ausfüllzeit, max. 5 Anmeldungen pro Stunde und Anschluss, 60 pro Stunde gesamt, Grössen- und Typprüfung.
// Lesen kann nur die App mit Admin-Login (RLS), diese Funktion gibt nie Daten zurück.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
class Fehler extends Error { constructor(public status: number, msg: string, public feld = "") { super(msg); } }

export const ROLLEN: Record<string, string> = { mitglied: "Mitglied (Spieler/in)", funktionaer: "Funktionär/in", trainer: "Trainer/in" };
const STAFF = ["funktionaer", "trainer"];
const DATEIEN: Record<string, { label: string; pflicht: boolean; pdf: boolean }> = {
  ausweisVorne: { label: "Ausweis Vorderseite", pflicht: true, pdf: true },
  ausweisHinten: { label: "Ausweis Rückseite", pflicht: false, pdf: true },
  foto: { label: "Profilfoto", pflicht: true, pdf: false },
};
const txt = (v: unknown, n = 120) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
const mailOk = (s: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(s);
function ahvOk(s: string) {
  const d = s.replace(/\D/g, ""); if (!/^756\d{10}$/.test(d)) return false;
  const sum = d.slice(0, 12).split("").reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === +d[12];
}
function ibanOk(s: string) {
  const i = s.replace(/\s/g, "").toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(i)) return false;
  const r = (i.slice(4) + i.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let m = 0; for (const c of r) m = (m * 10 + +c) % 97; return m === 1;
}
function alter(geb: string) {
  const m = geb.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return -1;
  const h = new Date(), a = h.getFullYear() - +m[1] - ((h.getMonth() + 1 < +m[2] || (h.getMonth() + 1 === +m[2] && h.getDate() < +m[3])) ? 1 : 0);
  return a;
}
const datumCH = (d: string) => { const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : d; };

async function teams(db: SupabaseClient) {
  const { data } = await db.from("teams").select("id,name,kategorie,aktiv,pos").order("pos");
  return (data || []).filter((t: any) => t.aktiv !== false && t.name).map((t: any) => ({ id: t.id, name: t.name, kategorie: t.kategorie || "" }));
}
// Mitgliederbeitrag pro Jahr, feste Ansätze des Vereins: G 300, ab F (Junioren/Juniorinnen) 450, Aktive 500, Senioren 400
function beitrag(t: { id: string; name: string; kategorie: string }): number | null {
  if (t.id === "G") return 300;
  if (t.kategorie === "Senioren") return 400;
  if (["Kinderfussball", "Junioren"].includes(t.kategorie) || /^Juniorinnen/.test(t.name)) return 450;
  if (t.kategorie === "Herren" || /^Frauen/.test(t.name)) return 500;
  return null;
}
async function einstellungen(db: SupabaseClient) { const { data } = await db.from("einstellungen").select("data").eq("id", 1).maybeSingle(); return data?.data || {}; }

function pruefen(d: Record<string, any>, teamIds: Set<string>) {
  const o: Record<string, any> = {};
  o.rolle = ROLLEN[d.rolle] ? d.rolle : ""; if (!o.rolle) throw new Fehler(400, "Bitte die Rolle im Verein wählen", "rolle");
  for (const [k, l, n] of [["vorname", "Vorname", 60], ["nachname", "Nachname", 60], ["handy", "Handynummer", 30], ["adresse", "Adresse", 120], ["plz", "Postleitzahl", 10], ["ort", "Ort", 60]] as const) {
    o[k] = txt(d[k], n); if (!o[k]) throw new Fehler(400, `Bitte ${l} angeben`, k);
  }
  o.telefon = txt(d.telefon, 30);
  o.email = txt(d.email, 120).toLowerCase(); if (!mailOk(o.email)) throw new Fehler(400, "Bitte eine gültige E-Mail angeben", "email");
  o.email2 = txt(d.email2, 120).toLowerCase(); if (o.email2 && !mailOk(o.email2)) throw new Fehler(400, "Zusätzliche E-Mail ist ungültig", "email2");
  o.geburtsdatum = txt(d.geburtsdatum, 10); const a = alter(o.geburtsdatum);
  if (a < 3 || a > 99) throw new Fehler(400, "Bitte das Geburtsdatum prüfen", "geburtsdatum");
  const k = d.kontakt || {};
  o.kontakt = { name: txt(k.name, 120), email: txt(k.email, 120).toLowerCase(), email2: txt(k.email2, 120).toLowerCase(), telefon: txt(k.telefon, 30), handy: txt(k.handy, 30), adresse: txt(k.adresse, 120), plz: txt(k.plz, 10), ort: txt(k.ort, 60) };
  for (const f of ["email", "email2"]) if (o.kontakt[f] && !mailOk(o.kontakt[f])) throw new Fehler(400, "E-Mail der Kontaktperson ist ungültig", "k_" + f);
  if (a < 18) {
    if (!o.kontakt.name) throw new Fehler(400, "Unter 18: Bitte eine erziehungsberechtigte Person als Kontaktperson angeben", "k_name");
    if (!o.kontakt.handy && !o.kontakt.telefon) throw new Fehler(400, "Bitte die Handynummer der Kontaktperson angeben", "k_handy");
  }
  o.teamId = txt(d.teamId, 40); if (o.teamId && !teamIds.has(o.teamId)) o.teamId = "";
  o.teamWunsch = txt(d.teamWunsch, 120);
  o.jsNr = txt(d.jsNr, 20);
  o.ahvNr = txt(d.ahvNr, 20); if (o.ahvNr && !ahvOk(o.ahvNr)) throw new Fehler(400, "AHV-Nummer ist ungültig (756.xxxx.xxxx.xx)", "ahvNr");
  o.iban = STAFF.includes(o.rolle) ? txt(d.iban, 40).toUpperCase().replace(/\s/g, "") : "";
  if (o.iban && !ibanOk(o.iban)) throw new Fehler(400, "IBAN ist ungültig", "iban");
  o.bemerkung = txt(d.bemerkung, 1500);
  o.ausgefuelltVon = d.ausgefuelltVon === "eltern" ? "eltern" : "selbst";
  if (o.rolle === "mitglied") {
    o.transfer = d.transfer === "ja" ? "ja" : d.transfer === "nein" ? "nein" : "";
    if (!o.transfer) throw new Fehler(400, "Bitte angeben, ob schon einmal in einem anderen Fussballverein gespielt wurde", "transfer");
    o.vorVerein = o.transfer === "ja" ? txt(d.vorVerein, 120) : ""; o.vorLand = o.transfer === "ja" ? txt(d.vorLand, 60) : ""; o.vorBis = o.transfer === "ja" ? txt(d.vorBis, 20) : "";
    if (o.transfer === "ja" && !o.vorVerein) throw new Fehler(400, "Bitte den letzten Verein angeben", "vorVerein");
    if (o.transfer === "ja" && !o.vorLand) throw new Fehler(400, "Bitte das Land des letzten Vereins angeben", "vorLand");
    if (o.transfer === "nein" && d.keinVerein !== true) throw new Fehler(400, "Bitte bestätigen, dass bisher kein Verein im In- oder Ausland", "keinVerein");
    o.keinVerein = o.transfer === "nein" ? new Date().toISOString() : "";
  }
  if (o.rolle === "mitglied" && d.beitragOk !== true) throw new Fehler(400, "Bitte den Mitgliederbeitrag bestätigen", "beitragOk");
  if (d.kodex !== true) throw new Fehler(400, "Bitte den Ehrenkodex akzeptieren", "kodex");
  if (o.rolle === "mitglied" && d.mitarbeit !== true) throw new Fehler(400, "Bitte die Mitarbeit im Verein bestätigen", "mitarbeit");
  if (d.zustimmung !== true) throw new Fehler(400, "Bitte den Datenschutz-Hinweis bestätigen", "zustimmung");
  o.kodex = new Date().toISOString(); o.mitarbeit = o.rolle === "mitglied" ? o.kodex : "";
  o.zustimmung = new Date().toISOString(); o.alter = a;
  return o;
}

// App-Adresse für Links in Mails: nur bekannte Adressen, nie ein beliebiger Origin-Header (sonst könnte eine gefälschte Anfrage fremde Links in Mails setzen)
const APP_ORTE: Record<string, string> = { "https://staff.fcf.ch": "https://staff.fcf.ch/", "https://rggyh95wwz-netizen.github.io": "https://rggyh95wwz-netizen.github.io/fcf-budget-app/" };
const appBasis = (req: Request) => APP_ORTE[String(req.headers.get("origin") || "").replace(/\/$/, "")] || Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/";
async function senden(db: SupabaseClient, body: Record<string, any>, ip: string, origin: string) {
  const ein = await einstellungen(db), anm = ein.einstellungen?.anmeldung || {};
  if (anm.offen === false) throw new Fehler(403, "Die Online-Anmeldung ist zurzeit geschlossen.");
  const seit = new Date(Date.now() - 3600_000).toISOString();
  const [{ count: proIp }, { count: total }] = await Promise.all([
    db.from("anmeldungen").select("id", { count: "exact", head: true }).eq("ip", ip).gte("erstellt", seit),
    db.from("anmeldungen").select("id", { count: "exact", head: true }).gte("erstellt", seit)]);
  if ((proIp || 0) >= 5 || (total || 0) >= 60) throw new Fehler(429, "Zu viele Anmeldungen in kurzer Zeit. Bitte später nochmals versuchen.");
  const ts = await teams(db), d = pruefen(body.daten || {}, new Set(ts.map((t) => t.id)));
  if (d.rolle === "mitglied") { const t = ts.find((x) => x.id === d.teamId); d.beitrag = t ? beitrag(t) : null; d.beitragOk = new Date().toISOString(); }
  const files: { typ: string; mime: string; bytes: Uint8Array }[] = [];
  for (const [typ, def] of Object.entries(DATEIEN)) {
    const v = String(body.dateien?.[typ] || "");
    if (!v) { if (def.pflicht) throw new Fehler(400, `Bitte ${def.label} hochladen`, "f_" + typ); continue; }
    const m = v.match(/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/);
    if (!m || (m[1] === "application/pdf" && !def.pdf)) throw new Fehler(400, `${def.label}: Datei nicht lesbar (Foto oder PDF)`, "f_" + typ);
    if (m[2].length > 8_000_000) throw new Fehler(413, `${def.label} ist zu gross (max. 6 MB)`, "f_" + typ);
    files.push({ typ, mime: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) });
  }
  const id = "a" + Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const dateien = [];
  for (const f of files) {
    const ext = f.mime === "application/pdf" ? "pdf" : f.mime.split("/")[1].replace("jpeg", "jpg"), pfad = `${id}/${f.typ}.${ext}`;
    const { error } = await db.storage.from("anmeldungen").upload(pfad, f.bytes, { contentType: f.mime, upsert: false });
    if (error) { await db.storage.from("anmeldungen").remove(dateien.map((x) => x.pfad)); throw new Fehler(500, "Upload fehlgeschlagen, bitte nochmals versuchen"); }
    dateien.push({ typ: f.typ, pfad, mime: f.mime, kb: Math.round(f.bytes.length / 1024) });
  }
  const { error } = await db.from("anmeldungen").insert({ id, rolle: d.rolle, vorname: d.vorname, nachname: d.nachname, geburtsdatum: d.geburtsdatum, teamId: d.teamId || null, email: d.email, daten: d, dateien, quelle: txt(body.quelle, 40) || null, ip });
  if (error) { await db.storage.from("anmeldungen").remove(dateien.map((x) => x.pfad)); throw new Fehler(500, "Speichern fehlgeschlagen, bitte nochmals versuchen"); }
  await mails(db, ein, d, id, ts.find((t) => t.id === d.teamId)?.name || d.teamWunsch, origin).catch(() => {});
  return { ok: true, id };
}

async function mails(db: SupabaseClient, ein: Record<string, any>, d: Record<string, any>, id: string, team: string, origin: string) {
  const pass = Deno.env.get("SMTP_PASS"); if (!pass) return;
  const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com", verein = ein.verein?.name || "FC Frauenfeld";
  const tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port: +(Deno.env.get("SMTP_PORT") || 465), secure: (Deno.env.get("SMTP_PORT") || "465") === "465", auth: { user, pass } });
  const from = `"${Deno.env.get("SMTP_NAME") || verein}" <${user}>`, name = `${d.vorname} ${d.nachname}`;
  const log = (typ: string, an: string, betreff: string, ok: boolean, fehler?: string) => db.from("mail_log").insert({ typ, an, betreff, von: "formular", ok, fehler: fehler || null, ref: id });
  const eltern = d.ausgefuelltVon === "eltern" || d.alter < 18;
  const gruss = eltern && d.kontakt.name ? `Hallo ${d.kontakt.name}` : `Hallo ${d.vorname}`;
  const satz = `Vielen Dank für die Anmeldung von ${name} beim ${verein}${team ? ` (${team})` : ""}. Wir haben die Angaben erhalten und prüfen sie. Fehlt etwas, melden wir uns bei dir.`;
  const betreff = `Anmeldung ${name} beim ${verein} erhalten`;
  const an = [d.email, eltern ? d.kontakt.email : ""].filter(Boolean);
  try {
    await tr.sendMail({ from, to: [...new Set(an)].join(", "), replyTo: ein.verein?.email || undefined, subject: betreff,
      text: [gruss, "", satz, "", "Sportliche Grüsse", verein].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px"><p>${esc(gruss)}</p><p>${esc(satz)}</p><p>Sportliche Grüsse<br>${esc(verein)}</p></div>` });
    await log("anmeldung_bestaetigung", an.join(", "), betreff, true);
  } catch (e) { await log("anmeldung_bestaetigung", an.join(", "), betreff, false, String((e as Error).message).slice(0, 300)); }
  const { data: ad } = await db.from("benutzer").select("email").in("rolle", ["admin", "geschaeftsstelle"]).eq("aktiv", true);
  const admins = [...new Set((ad || []).map((b: any) => String(b.email).toLowerCase()))]; if (!admins.length) return;
  const b2 = `Neue Anmeldung: ${name} (${ROLLEN[d.rolle]}${team ? ", " + team : ""})`, link = origin + "?v=anmeldungen";
  try {
    await tr.sendMail({ from, to: admins.join(", "), subject: b2,
      text: [`${name}, Jahrgang ${d.geburtsdatum.slice(0, 4)}, ${ROLLEN[d.rolle]}${team ? ", " + team : ""}`, "", `In der App unter «Neuanmeldungen»: ${link}`].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px"><p><b>${esc(name)}</b>, Jahrgang ${esc(d.geburtsdatum.slice(0, 4))}<br>${esc(ROLLEN[d.rolle])}${team ? " · " + esc(team) : ""}</p><p style="margin:18px 0"><a href="${esc(link)}" style="background:#d61f2c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">In FCF Staff öffnen</a></p><p style="font-size:12px;color:#666">Ausweis, AHV und IBAN stehen nur in der App.</p></div>` });
    await log("anmeldung_info", admins.join(", "), b2, true);
  } catch (e) { await log("anmeldung_info", admins.join(", "), b2, false, String((e as Error).message).slice(0, 300)); }
}

// Täglich per pg_cron (Job «datenschutz-dateien»): Ausweis und Foto 90 Tage nach der Anmeldung löschen, bei abgelehnten nach 14 Tagen.
// Der Aufruf braucht den Schlüssel aus dem Vault (aufraeumen_ok), sonst passiert nichts.
async function aufraeumen(db: SupabaseClient, token: string) {
  const { data: ok } = await db.rpc("aufraeumen_ok", { t: String(token || "") });
  if (ok !== true) throw new Fehler(403, "Nicht erlaubt");
  const jetzt = Date.now(), aelter = (t: string | null, n: number) => !!t && new Date(t).getTime() < jetzt - n * 864e5;
  const { data, error } = await db.from("anmeldungen").select("id,erstellt,geaendert,status,dateien,checkliste");
  if (error) throw new Fehler(500, "Lesen fehlgeschlagen");
  let n = 0;
  for (const a of data || []) {
    const pf = (a.dateien || []).map((d: any) => d.pfad).filter(Boolean); if (!pf.length) continue;
    if (!(aelter(a.erstellt, 90) || (a.status === "abgelehnt" && aelter(a.geaendert || a.erstellt, 14)))) continue;
    const { error: e1 } = await db.storage.from("anmeldungen").remove(pf); if (e1) continue;
    const am = new Date().toISOString();
    await db.from("anmeldungen").update({ dateien: [], dateienGeloescht: am, checkliste: { ...(a.checkliste || {}), geloescht: { am, von: "automatisch" } } }).eq("id", a.id);
    n++;
  }
  const { data: db2 } = await db.rpc("datenschutz_aufraeumen").then((r) => r, () => ({ data: null }));
  const erinnerung = await importErinnerung(db).catch((e) => "Fehler: " + (e as Error).message);
  return { ok: true, dateienGeloescht: n, erinnerung, ...(db2 || {}) };
}

// Stammdaten aus Club Corner: Die App speichert pro Export den Stand in einstellungen.data.einstellungen.ccDateien (mv, tr, fk, sr).
// Fehlt ein Pflicht-Export oder ist der älteste älter als 7 Tage, bekommen alle aktiven Admins und die Geschäftsstelle eine Mail, höchstens einmal pro Woche.
const CC_TAGE = 7;
async function importErinnerung(db: SupabaseClient) {
  const ein = await einstellungen(db), e = ein.einstellungen || {};
  // Pflicht-Exporte: Mitgliederverzeichnis, Trainer, Funktionäre. Massgebend ist der älteste (fehlt einer = null).
  const PFLICHT: [string, string][] = [["mv", "Mitgliederverzeichnis"], ["tr", "Trainer"], ["fk", "Funktionäre"]];
  const verlauf: any[] = e.ccImporte || (e.ccImport ? [e.ccImport] : []);
  const stand = ([k, name]: [string, string]): string | undefined => e.ccDateien?.[k]?.zeit || verlauf.find((x) => (x.arten || []).some((t: string) => t.startsWith(name + " (")))?.zeit;
  const fehlt = PFLICHT.filter((d) => !stand(d)).map((d) => d[1]);
  const z = fehlt.length ? undefined : PFLICHT.map(stand).sort()[0];
  const alterStd = z ? Math.floor((Date.now() - new Date(z).getTime()) / 36e5) : null;
  if (alterStd !== null && alterStd <= CC_TAGE * 24) return "aktuell";
  const seit = new Date(Date.now() - (CC_TAGE * 24 - 2) * 36e5).toISOString();
  const { data: frueher } = await db.from("mail_log").select("zeit").eq("typ", "import_erinnerung").eq("ok", true).gte("zeit", seit).limit(1);
  if (frueher?.length) return "schon erinnert";
  const pass = Deno.env.get("SMTP_PASS"); if (!pass) return "kein Mailversand";
  const { data: ad } = await db.from("benutzer").select("email").in("rolle", ["admin", "geschaeftsstelle"]).eq("aktiv", true);
  const admins = [...new Set((ad || []).map((b: any) => String(b.email).toLowerCase()))]; if (!admins.length) return "kein Admin";
  const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com", verein = ein.verein?.name || "FC Frauenfeld";
  const tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port: +(Deno.env.get("SMTP_PORT") || 465), secure: (Deno.env.get("SMTP_PORT") || "465") === "465", auth: { user, pass } });
  const link = (Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/") + "?v=einstellungen&tab=import";
  const wann = z ? new Date(z).toLocaleString("de-CH", { timeZone: "Europe/Zurich", dateStyle: "medium", timeStyle: "short" }) : "";
  const satz = alterStd === null ? `In FCF Staff fehlt noch ein Club Corner Import: ${fehlt.join(", ")}.` : `Der älteste Club Corner Export in FCF Staff ist ${Math.floor(alterStd / 24)} Tage alt (${wann}).`;
  const cc: [string, string][] = [["Mitgliederverzeichnis", "mitgliederverzeichnis"], ["Trainer", "trainer"], ["Funktionäre", "funktionaere"]].map(([n, p]) => [n, "https://www.clubcorner.ch/vereine/1784/" + p]);
  const ccHtml = "In Club Corner die drei Exporte herunterladen (CSV): " + cc.map(([n, u]) => `<a href="${esc(u)}">${esc(n)}</a>`).join(", ");
  const schritte = ["In Club Corner die drei Exporte herunterladen (CSV): " + cc.map(([n, u]) => `${n} ${u}`).join(", "), "In FCF Staff unter Einstellungen › Club Corner Import alle Dateien zusammen wählen.", "Änderungen prüfen und «Übernehmen» drücken."];
  const betreff = "Erinnerung: Stammdaten aus Club Corner importieren";
  try {
    await tr.sendMail({ from: `"${Deno.env.get("SMTP_NAME") || verein}" <${user}>`, to: admins.join(", "), subject: betreff,
      text: ["Hallo zusammen", "", satz, "Damit Adressen, IBAN, AHV-Nummern und J+S-Daten aktuell bleiben, bitte die Stammdaten neu importieren:", "", ...schritte.map((x, i) => `${i + 1}. ${x}`), "", `Direkt zum Import: ${link}`, "", "Diese Erinnerung kommt höchstens einmal pro Woche, solange ein Export fehlt oder älter als 7 Tage ist."].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px"><p>Hallo zusammen</p><p>${esc(satz)} Damit Adressen, IBAN, AHV-Nummern und J+S-Daten aktuell bleiben, bitte die Stammdaten neu importieren:</p><ol>${schritte.map((x, i) => `<li>${i ? esc(x) : ccHtml}</li>`).join("")}</ol><p style="margin:18px 0"><a href="${esc(link)}" style="background:#d61f2c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Zum Import</a></p><p style="font-size:12px;color:#666">Diese Erinnerung kommt höchstens einmal pro Woche, solange ein Export fehlt oder älter als 7 Tage ist.</p></div>` });
    await db.from("mail_log").insert({ typ: "import_erinnerung", an: admins.join(", "), betreff, von: "automatisch", ok: true });
    return "gesendet";
  } catch (e) {
    await db.from("mail_log").insert({ typ: "import_erinnerung", an: admins.join(", "), betreff, von: "automatisch", ok: false, fehler: String((e as Error).message).slice(0, 300) });
    return "Mailfehler";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return antwort(405, { error: "Nur POST" });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    if (+(req.headers.get("content-length") || 0) > 26_000_000) throw new Fehler(413, "Dateien sind zu gross");
    const body = await req.json().catch(() => ({}));
    if (body.aktion === "info") {
      const [ein, ts] = await Promise.all([einstellungen(db), teams(db)]), anm = ein.einstellungen?.anmeldung || {};
      return antwort(200, { verein: ein.verein?.name || "FC Frauenfeld", offen: anm.offen !== false, datenschutz: String(anm.datenschutz || ""), hinweis: String(anm.hinweis || ""), teams: ts.map((t) => ({ ...t, beitrag: beitrag(t) })), kategorien: ein.einstellungen?.kategorien || [] });
    }
    if (body.aktion === "aufraeumen") return antwort(200, await aufraeumen(db, body.token));
    if (body.aktion !== "senden") throw new Fehler(400, "Unbekannte Aktion");
    if (body.hp || +body.ms < 3000) return antwort(200, { ok: true });   // Bot: still verwerfen
    const roh = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
    const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(roh + "|" + Deno.env.get("SUPABASE_URL")));
    const ip = [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
    return antwort(200, await senden(db, body, ip, appBasis(req)));
  } catch (err) {
    const f = err instanceof Fehler ? err : new Fehler(500, "Unerwarteter Fehler, bitte später nochmals versuchen");
    if (!(err instanceof Fehler)) console.error(err);
    return antwort(f.status, { error: f.message, feld: f.feld });
  }
});
