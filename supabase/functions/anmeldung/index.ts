// Öffentliche Mitglieder-Anmeldung der App FCF Staff (ohne Login, verify_jwt = false).
// POST {aktion: 'info'}                       → Vereinsname, aktive Teams, Datenschutz-Text, Formular offen?
// POST {aktion: 'senden', daten, dateien, hp, ms} → speichert die Anmeldung (Tabelle anmeldungen, Bilder im privaten Bucket «anmeldungen»),
//                                                  Bestätigung an die angegebene E-Mail, Info an alle aktiven Admins und die Geschäftsstelle.
// POST {aktion: 'aufraeumen', token}              → täglicher Datenschutz-Lauf (nur mit Schlüssel aus dem Vault, siehe schema.sql),
//                                                  danach Erinnerung an die Admins, wenn ein Club Corner Pflicht-Export fehlt oder älter als 7 Tage ist.
// POST {aktion: 'sponsoring_info'}               → Sponsoring-Pakete, freie Spieler-Patronate, Teams (für sponsoring-formular.js)
// POST {aktion: 'sponsoring', daten, dateien:{logo}, hp, ms} → Sponsoring-Anfrage als Neuanmeldung mit Rolle «sponsoring», Logo Pflicht
// POST {aktion: 'warteliste', daten, hp, ms}      → kurzes Formular für die Team-Warteliste (Jungs Junioren G bis D, supabase/teamwarteliste.sql)
// POST {aktion: 'warteliste_link', schluessel, was} → Link aus der E-Mail: ansehen, 'bleiben' oder 'weg' (austragen)
// POST {aktion: 'warteliste_mails'}               → verschickt offene E-Mails zur Warteliste, nur für die angemeldete Sportleitung. Der tägliche Lauf holt Liegengebliebenes nach.
// POST {aktion: 'transfer', daten, hp, ms}        → Transferanfrage aus dem Widget «Mitmachen beim FCF» (supabase/transfer_anfragen.sql): Bestätigung an die Familie, Info an den zuständigen Sportchef
// POST {aktion: 'transfer_entscheid', id, zusage, team, text} → Entscheid mit Mail an die Familie, nur für die angemeldete Sportleitung. Geht die Mail nicht raus, bleibt die Anfrage offen.
// Schutz: Honeypot-Feld, Mindest-Ausfüllzeit, max. 5 Anmeldungen pro Stunde und Anschluss, 60 pro Stunde gesamt, Grössen- und Typprüfung.
// Lesen kann nur die App mit Admin-Login (RLS), diese Funktion gibt keine Anmeldungen zurück (warteliste_link: nur den Vornamen).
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
  o.geschlecht = ["m", "w"].includes(d.geschlecht) ? d.geschlecht : "";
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

// ---------- Team-Warteliste ----------
type Warteliste = { id: string; art: "neu" | "team_ja" | "team_nein" | "frage"; vorname: string; nachname: string; jahrgang: number; eltern: string; email: string; schluessel: string; neuanmeldung: string | null };
export function wartelisteMail(w: Warteliste, basis: string) {
  const liste = `${basis}?anmeldung&liste=${encodeURIComponent(w.schluessel)}`, angebote = `${basis}fussball/#angebote`, voll = (w.neuanmeldung || "").includes("?anmeldung") ? w.neuanmeldung! : `${basis}?anmeldung`, k = w.vorname;
  const bis = "Bis dahin kann dein Kind bei FCF Flex (einzelne Nachmittage) oder FCF Play (ganzer Kurs) mitspielen, solange es Platz hat.";
  const T: Record<Warteliste["art"], { titel: string; text: string[]; link: string; knopf: string; weg?: boolean }> = {
    neu: { titel: `${k} ist auf der Warteliste für ein Team`, text: [`${k} steht jetzt auf unserer Warteliste.`, "Jedes halbe Jahr schauen wir uns alle Kinder an und vergeben die Plätze neu. Pro Jahrgang haben wir rund 22 Plätze, darum bekommt nicht jedes Kind einen. Wir melden uns, wenn ihr zu einem Training eingeladen seid.", bis], link: angebote, knopf: "Flex und Play ansehen", weg: true },
    team_ja: { titel: `${k} hat einen Platz im FCF Team`, text: [`Wir haben evaluiert: ${k} bekommt einen Platz im Team. Herzliche Gratulation!`, "Bitte melde dein Kind jetzt mit dem Formular an. Halte Pass oder Identitätskarte, ein Porträtfoto und die AHV-Nummer bereit.", "Der Platz gilt ein halbes Jahr, dann evaluieren wir alle Kinder neu."], link: voll + (/[?&]platz=/.test(voll) ? "" : "&platz=1"), knopf: "Zum Anmeldeformular" },
    team_nein: { titel: `Evaluation: diesmal kein Platz für ${k}`, text: [`Wir haben evaluiert. Diesmal hat es für ${k} nicht für einen Platz im Team gereicht. Wir haben mehr Kinder als Plätze.`, `${k} bleibt auf der Warteliste und ist bei der nächsten Evaluation in einem halben Jahr wieder dabei. Du musst nichts tun.`, bis], link: angebote, knopf: "Flex und Play ansehen", weg: true },
    frage: { titel: `Soll ${k} auf der Warteliste bleiben?`, text: [`${k} ist seit einem Jahr auf unserer Warteliste für ein Team. Möchtet ihr weiterhin einen Platz?`, "Bitte antworte innert 30 Tagen über den Knopf. Hören wir nichts, nehmen wir dein Kind von der Liste und löschen die Angaben."], link: liste, knopf: "Jetzt antworten" },
  };
  const m = T[w.art], gruss = `Hallo ${w.eltern}`, weg = m.weg ? "Kein Interesse mehr? Hier nimmst du dein Kind von der Liste:" : "";
  return { subject: m.titel, text: [gruss, "", ...m.text.flatMap((x) => [x, ""]), `${m.knopf}: ${m.link}`, "", ...(weg ? [`${weg} ${liste}`, ""] : []), "Sportliche Grüsse", "FC Frauenfeld"].join("\n"),
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111;max-width:560px"><p>${esc(gruss)}</p>${m.text.map((x) => `<p>${esc(x)}</p>`).join("")}<p><a href="${esc(m.link)}" style="display:inline-block;background:#c50c0d;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:bold">${esc(m.knopf)}</a></p>${weg ? `<p style="color:#555;font-size:13px">${esc(weg)} <a href="${esc(liste)}" style="color:#555">von der Warteliste nehmen</a></p>` : ""}<p>Sportliche Grüsse<br>FC Frauenfeld</p></div>` };
}
async function wartelisteMails(db: SupabaseClient, basis: string) {
  const pass = Deno.env.get("SMTP_PASS"); if (!pass) return 0;
  const { data, error } = await db.rpc("tw_post_holen"); if (error) { console.error("Warteliste lesen", error.message); return 0; }
  const l = (data || []) as Warteliste[]; if (!l.length) return 0;
  const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com", ein = await einstellungen(db), port = Deno.env.get("SMTP_PORT") || "465";
  const tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port: +port, secure: port === "465", auth: { user, pass } }), from = `"${Deno.env.get("SMTP_NAME") || "FC Frauenfeld"}" <${user}>`;
  let n = 0;
  for (const w of l) {
    try { await tr.sendMail({ from, to: w.email, replyTo: ein.verein?.email || undefined, ...wartelisteMail(w, basis) }); } catch (e) { console.error("Warteliste-Mail", w.art, (e as Error).message); continue; }
    const { error: x } = await db.rpc("tw_post_ok", { tid: w.id, was: w.art }); if (x) console.error("Warteliste-Mail merken", x.message); n++;
  }
  const neu = l.filter((w) => w.art === "neu"); if (!neu.length) return n;
  const { data: ad } = await db.from("benutzer").select("email").in("rolle", ["admin", "geschaeftsstelle", "sportchef"]).eq("aktiv", true), an = [...new Set((ad || []).map((b: any) => String(b.email).toLowerCase()))]; if (!an.length) return n;
  const link = `${basis}?v=bewertung&tab=warteliste`, wer = neu.map((w) => `${w.vorname} ${w.nachname}, Jahrgang ${w.jahrgang}`);
  await tr.sendMail({ from, to: an.join(", "), subject: neu.length === 1 ? `Neu auf der Team-Warteliste: ${neu[0].vorname} ${neu[0].nachname}` : `Neu auf der Team-Warteliste: ${neu.length} Kinder`, text: [...wer, "", `Zur Warteliste: ${link}`].join("\n"),
    html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px"><p>${wer.map(esc).join("<br>")}</p><p style="margin:18px 0"><a href="${esc(link)}" style="background:#c50c0d;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Zur Warteliste</a></p></div>` }).catch((e: Error) => console.error("Warteliste-Info", e.message));
  return n;
}
async function warteliste(db: SupabaseClient, body: Record<string, any>, ip: string, basis: string) {
  const ein = await einstellungen(db); if (ein.einstellungen?.anmeldung?.offen === false) throw new Fehler(403, "Die Online-Anmeldung ist zurzeit geschlossen.");
  const d = body.daten || {}, o = { vorname: txt(d.vorname, 60), nachname: txt(d.nachname, 60), geburtsdatum: txt(d.geburtsdatum, 10), eltern: txt(d.eltern), email: txt(d.email).toLowerCase(), handy: txt(d.handy, 30), vorVerein: d.transfer === "ja" ? txt(d.vorVerein) : "" };
  for (const [k, l, f] of [["vorname", "den Vornamen", "vorname"], ["nachname", "den Nachnamen", "nachname"], ["eltern", "Vor- und Nachname der erziehungsberechtigten Person", "w_eltern"], ["handy", "die Handynummer", "w_handy"]] as const) if (!o[k]) throw new Fehler(400, `Bitte ${l} angeben`, f);
  if (!mailOk(o.email)) throw new Fehler(400, "Bitte eine gültige E-Mail angeben", "w_email");
  if (alter(o.geburtsdatum) < 3) throw new Fehler(400, "Bitte den Geburtstag prüfen", "geburtsdatum");
  if (!["ja", "nein"].includes(d.transfer)) throw new Fehler(400, "Bitte angeben, ob dein Kind schon in einem Verein gespielt hat", "w_transfer");
  if (d.transfer === "ja" && !o.vorVerein) throw new Fehler(400, "Bitte den letzten Verein angeben", "w_vorVerein");
  if (d.zustimmung !== true) throw new Fehler(400, "Bitte den Datenschutz-Hinweis bestätigen", "w_zustimmung");
  const { error } = await db.rpc("tw_aufnehmen", { d: o, vonip: ip });
  if (error) { if (error.code === "54000") throw new Fehler(429, error.message); if (error.code === "P0001") throw new Fehler(400, error.message, "geburtsdatum"); console.error("Warteliste", error.message); throw new Fehler(500, "Speichern fehlgeschlagen, bitte nochmals versuchen"); }
  await wartelisteMails(db, basis).catch((e) => console.error("Warteliste-Mail", (e as Error).message));
  return { ok: true };
}

// ---------- Transferanfragen (Widget mitmachen-widget.js) ----------
// Fester Einladungslink pro Team in Sportmember, gleich wie EINLADUNG in mitmachen-widget.js. Alle anderen Teams führen wir dort noch nicht, die Kinder kommen zuerst ins Team «Warteliste».
const SM_TEAM: Record<string, string> = { FF11: "867780/7cfb4a7f40fe1a7706894e22714f8746bf16e745", FF14: "867781/c424bc3a12325deddf022de79c397737d783b351", FF17: "878931/bb3fc45e1f6d4e75af9562de20c9f5600ca5df8f", DAMEN1: "867602/8af62c94afca10419634d12c337a1b2d532225cb", FRAUEN4: "225989/6ef0ba2c1852aacbb1a9226a9847531771889d9c", WARTE: "979799/7a837f164cb39ced7f1837c378c9468323fb3822" };
export const smLink = (team: string) => `https://www.sportmember.ch/team_invitation/${SM_TEAM[team] || SM_TEAM.WARTE}`;
type Mail = { typ: string; an: string[]; betreff: string; absaetze: string[]; schritte?: { titel: string; text: string; link: string; knopf: string }[]; schluss?: string; replyTo?: string; ref: string; von: string };
async function transferMail(db: SupabaseClient, m: Mail) {
  const pass = Deno.env.get("SMTP_PASS"); if (!pass) throw new Error("SMTP_PASS fehlt");
  const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com", port = Deno.env.get("SMTP_PORT") || "465", s = m.schritte || [];
  const tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port: +port, secure: port === "465", auth: { user, pass } });
  const log = (ok: boolean, fehler?: string) => db.from("mail_log").insert({ typ: m.typ, an: m.an.join(", "), betreff: m.betreff, von: m.von, ok, fehler: fehler || null, ref: m.ref });
  const br = (x: string) => esc(x).replace(/\n/g, "<br>");
  try {
    await tr.sendMail({ from: `"${Deno.env.get("SMTP_NAME") || "FC Frauenfeld"}" <${user}>`, to: m.an.join(", "), replyTo: m.replyTo, subject: m.betreff,
      text: [...m.absaetze.flatMap((x) => [x, ""]), ...s.flatMap((x) => [x.titel, ...(x.text ? [x.text] : []), `${x.knopf}: ${x.link}`, ""]), m.schluss || ""].join("\n").trim(),
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111;max-width:560px">${m.absaetze.map((x) => `<p>${br(x)}</p>`).join("")}${s.map((x) => `<div style="border-top:1px solid #ddd;padding:14px 0"><p style="margin:0 0 10px">${x.titel ? `<b>${esc(x.titel)}</b><br>` : ""}${esc(x.text)}</p><a href="${esc(x.link)}" style="display:inline-block;background:#c50c0d;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:bold">${esc(x.knopf)}</a></div>`).join("")}${m.schluss ? `<p>${br(m.schluss)}</p>` : ""}</div>` });
  } catch (e) { await log(false, String((e as Error).message).slice(0, 300)); throw e; }
  await log(true);
}
// Zuständiger Sportchef laut Einstellungen › Bereiche. Ist niemand eingetragen, bekommen es alle Sportchefs und Admins.
async function transferChefs(db: SupabaseClient, ein: Record<string, any>, team: string) {
  const zu = ein.einstellungen?.zustaendig || {}, pid = new Set((team === "H1" ? ["H1", "A-Prom"] : [team]).map((t) => zu[t]).filter(Boolean));   // Männer ab 18: Aktive oder A-Junioren
  const { data } = await db.from("benutzer").select("email,rolle,personId").eq("aktiv", true), l = (data || []) as { email: string; rolle: string; personId: string | null }[];
  const da = l.filter((b) => b.personId && pid.has(b.personId)), an = da.length ? da : l.filter((b) => ["admin", "sportchef"].includes(b.rolle));
  return [...new Set(an.map((b) => String(b.email).toLowerCase()))];
}
async function transfer(db: SupabaseClient, body: Record<string, any>, ip: string, basis: string) {
  const ein = await einstellungen(db); if (ein.einstellungen?.anmeldung?.offen === false) throw new Fehler(403, "Die Online-Anmeldung ist zurzeit geschlossen.");
  const d = body.daten || {}, o = { geschlecht: d.geschlecht === "w" ? "w" : d.geschlecht === "m" ? "m" : "", jahrgang: Math.trunc(+d.jahrgang) || 0, name: txt(d.name), verein: txt(d.verein), team: txt(d.team, 60), kontakt: txt(d.kontakt) || txt(d.name), email: txt(d.email).toLowerCase(), handy: txt(d.handy, 30), text: txt(d.text, 1000) };
  for (const [k, l] of [["name", "Vorname und Name"], ["verein", "den bisherigen Verein"], ["team", "das bisherige Team"], ["handy", "die Handynummer"]] as const) if (!o[k]) throw new Fehler(400, `Bitte ${l} angeben`, k);
  if (!mailOk(o.email)) throw new Fehler(400, "Bitte eine gültige E-Mail angeben", "email");
  if (d.zustimmung !== true) throw new Fehler(400, "Bitte den Datenschutz-Hinweis bestätigen", "zustimmung");
  const { data, error } = await db.rpc("tr_aufnehmen", { d: o, vonip: ip });
  if (error) { if (error.code === "54000") throw new Fehler(429, error.message); if (error.code === "P0001") throw new Fehler(400, error.message); console.error("Transferanfrage", error.message); throw new Fehler(500, "Speichern fehlgeschlagen, bitte nochmals versuchen"); }
  if (!data) return { ok: true };   // gleiche Anfrage nochmals: keine zweite Mail
  const chefs = await transferChefs(db, ein, data.teamId), jg = o.jahrgang, team = (await teams(db)).find((t) => t.id === data.teamId)?.name || data.teamId;
  await transferMail(db, { typ: "transfer_bestaetigung", an: [o.email], ref: data.id, von: "formular", replyTo: ein.verein?.email || undefined, betreff: `Anfrage für ${o.name} beim FC Frauenfeld erhalten`,
    absaetze: [`Hallo ${o.kontakt}`, `Danke für die Anfrage für einen Wechsel von ${o.name} zum FC Frauenfeld. Der zuständige Sportchef meldet sich bei dir und vereinbart ein Probetraining.`, "Bitte melde dich bis dahin noch nicht in Sportmember an. Die Links dafür bekommst du nach einer Zusage von uns.", "Sportliche Grüsse\nFC Frauenfeld"] }).catch((e) => console.error("Transfer-Bestätigung", (e as Error).message));
  if (chefs.length) await transferMail(db, { typ: "transfer_info", an: chefs, ref: data.id, von: "formular", replyTo: o.email, betreff: `Transferanfrage: ${o.name}, ${o.verein}`,
    absaetze: [`${o.name} möchte zum FC Frauenfeld wechseln.`, [`Jahrgang: ${jg}, passt zu ${team}`, `Bisher: ${o.verein}, ${o.team}`, `Kontakt: ${o.kontakt}, ${o.handy}, ${o.email}`, ...(o.text ? [`Nachricht: ${o.text}`] : [])].join("\n"), "Bitte melde dich und vereinbare ein Probetraining. Danach drückst du in FCF Staff «Zusagen» oder «Absagen», die Mail geht dann automatisch raus."],
    schritte: [{ titel: "", text: "", link: `${basis}?v=bewertung&tab=transfer`, knopf: "In FCF Staff öffnen" }] }).catch((e) => console.error("Transfer-Info", (e as Error).message));
  return { ok: true };
}
async function transferEntscheid(db: SupabaseClient, nutzer: SupabaseClient, wer: string, body: Record<string, any>, basis: string) {
  const zusage = body.zusage === true, text = String(body.text ?? "").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, 4000);
  if (!text) throw new Fehler(400, "Bitte einen Text für die E-Mail schreiben");
  const { data: a, error } = await nutzer.rpc("tr_entscheid", { tid: String(body.id || ""), zusage, team: zusage ? String(body.team || "") : null });
  if (error) { if (["P0001", "42501"].includes(error.code)) throw new Fehler(400, error.message); throw new Error(error.message); }
  const eigen = !!SM_TEAM[a.teamId];
  try {
    await transferMail(db, { typ: zusage ? "transfer_zusage" : "transfer_absage", an: [a.email], ref: a.id, von: wer, replyTo: wer, betreff: zusage ? `Zusage: ${a.name} kann zum FC Frauenfeld wechseln` : `Deine Anfrage für ${a.name} beim FC Frauenfeld`, absaetze: text.split(/\n{2,}/), schluss: zusage ? "Sportliche Grüsse\nFC Frauenfeld" : "",
      schritte: zusage ? [{ titel: "1. In Sportmember anmelden", text: `Sportmember ist die App unseres Vereins, dort siehst du Trainings und Spiele.${eigen ? "" : " Du kommst dort zuerst ins Team «Warteliste», der Platz im Team ist aber sicher. Wir teilen danach das richtige Team zu."} Erstelle ein Konto mit Name und Geburtsdatum der Person, die spielt.`, link: smLink(a.teamId), knopf: "Zu Sportmember" },
        { titel: "2. Anmeldung ausfüllen", text: "Halte Ausweis, Foto und AHV-Nummer bereit. Beim früheren Verein wählst du «Ja». Den Transfer erledigen wir, sobald das nächste Transferfenster offen ist.", link: `${basis}?anmeldung=${encodeURIComponent(a.teamId)}&platz=1`, knopf: "Zur Anmeldung" }] : [] });
  } catch (e) {
    console.error("Transfer-Entscheid", (e as Error).message);
    const { error: x } = await db.rpc("tr_zurueck", { tid: a.id, vorher: a.vorher }); if (x) console.error("Transfer-Entscheid zurück", x.message);
    throw new Fehler(502, "Die E-Mail ging nicht raus, der Entscheid ist nicht gespeichert. Bitte später nochmals versuchen.");
  }
  return { ok: true };
}

// ---------- Sponsoring- und Patronats-Anfragen (Formular-Widget sponsoring-formular.js auf der Vereinswebseite) ----------
// Ersatzliste, falls die Pakete aus FCF Staff nicht geladen werden können (Stand Dossier Januar 2024, Spieler-Patronat CHF 500). Gepflegt werden die Pakete in der App unter Sponsoren › Pakete.
export const PAKETE: Paket[] = [
  { id: "platin", gruppe: "Aktive (Herren, Frauen, Senioren), Vertrag 3 Jahre", label: "Platin-Sponsor", preis: "CHF 15'000 pro Jahr" },
  { id: "gold", gruppe: "Aktive (Herren, Frauen, Senioren), Vertrag 3 Jahre", label: "Gold-Sponsor", preis: "CHF 5'000 pro Jahr" },
  { id: "silber", gruppe: "Aktive (Herren, Frauen, Senioren), Vertrag 3 Jahre", label: "Silber-Sponsor", preis: "CHF 3'000 pro Jahr" },
  { id: "spieler", gruppe: "Spieler-Patronat (Herren und Frauen)", label: "Spieler-Patronat: Logo neben dem Bild einer Spielerin oder eines Spielers", preis: "CHF 500 pro Saison", spieler: true },
  { id: "junioren", gruppe: "Nachwuchs und Teamsponsoring, Vertrag 2 Jahre", label: "Teampatronat Junior*innen (Junioren A–C, FF15/FF19)", preis: "ab CHF 2'200 einmalig", team: true },
  { id: "kinderfussball", gruppe: "Nachwuchs und Teamsponsoring, Vertrag 2 Jahre", label: "Teampatronat Kinderfussball (G–D, FF12)", preis: "CHF 1'300–1'900 einmalig", team: true },
  { id: "tenue", gruppe: "Nachwuchs und Teamsponsoring, Vertrag 2 Jahre", label: "Tenuesponsor Aktive, Frauen oder Senioren", preis: "ab CHF 2'600 einmalig", team: true },
  { id: "trainingslager", gruppe: "1. Mannschaft", label: "Trainingslager", preis: "ab CHF 1'000" },
  { id: "matchball1", gruppe: "Matchball (Nennung durch den Speaker an einem Heimspiel der 1. Mannschaft)", label: "Matchball für ein Heimspiel", preis: "CHF 150" },
  { id: "matchballRunde", gruppe: "Matchball (Nennung durch den Speaker an einem Heimspiel der 1. Mannschaft)", label: "Matchball Hin- oder Rückrunde inkl. Cup", preis: "CHF 500" },
  { id: "matchballSaison", gruppe: "Matchball (Nennung durch den Speaker an einem Heimspiel der 1. Mannschaft)", label: "Matchball ganze Saison", preis: "CHF 800" },
  { id: "programmRunde", gruppe: "Matchprogramm", label: "Matchprogramm-Sponsor Hin- oder Rückrunde", preis: "CHF 700" },
  { id: "programmSaison", gruppe: "Matchprogramm", label: "Matchprogramm-Sponsor ganze Saison", preis: "CHF 1'200" },
  { id: "turnierSach", gruppe: "Nachwuchsturnier im Juni", label: "Sachpreis, Inserat oder Werbeauftritt", preis: "ab CHF 100" },
  { id: "turnierName", gruppe: "Nachwuchsturnier im Juni", label: "Namensgebung des Turniers", preis: "ab CHF 3'000" },
  { id: "screen", gruppe: "Weitere", label: "Sponsoring-Screen im FCF-Beizli", preis: "ab CHF 200" },
  { id: "beratung", gruppe: "Weitere", label: "Anderes oder persönliche Beratung gewünscht", preis: "" },
];
const SPONS_DS = "Wir verwenden die Angaben nur für die Bearbeitung der Anfrage und die Sponsoring-Partnerschaft (Vertrag, Rechnung, Logo auf Webseite und Werbemitteln, beim Kinder-Patronat Name oder Logo nur auf Wunsch). Die Daten liegen auf Servern in der Schweiz (Zürich); Bestätigungsmails versenden wir über Google (Gmail). Kommt keine Partnerschaft zustande, löschen wir die Anfrage spätestens 90 Tage nach Abschluss. Auskunft und Löschung: sponsoring@fcf.ch";

async function freieKarten(db: SupabaseClient) {
  const [{ data: p }, ts] = await Promise.all([db.from("patronate").select("id,teamId,name,nummer,position,patron,sichtbar,pos").eq("sichtbar", true), teams(db)]);
  const tn = new Map(ts.map((t) => [t.id, t.name]));
  return (p || []).filter((x: any) => !String(x.patron || "").trim() && x.name)
    .sort((a: any, b: any) => (a.teamId || "").localeCompare(b.teamId || "") || (a.pos ?? 999) - (b.pos ?? 999) || String(a.name).localeCompare(String(b.name)))
    .map((x: any) => ({ id: x.id, teamId: x.teamId, team: tn.get(x.teamId) || x.teamId, name: x.name, nummer: x.nummer || "", position: x.position || "" }));
}
// Pakete aus FCF Staff (Sponsoren › Pakete): nur aktive Pakete und freie Optionen (Funktion sponsor_pakete_web, öffentlich). Fällt auf PAKETE zurück, wenn nichts kommt.
type Paket = { id: string; gruppe: string; label: string; preis: string; team?: boolean; spieler?: boolean; paketId?: string; betrag?: number | null; rhythmus?: string; beginn?: string | null; ende?: string | null; teams?: string[]; hinweis?: string; aufteilung?: string };
async function paketeLaden(): Promise<Paket[]> {
  try {
    const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
    const { data, error } = await anon.rpc("sponsor_pakete_web");
    if (error || !Array.isArray(data) || !data.length) return PAKETE;
    const l: Paket[] = [];
    for (const p of data) for (const o of (p.optionen || [])) l.push({ id: String(o.id), gruppe: String(p.titel || ""), label: String(o.name || ""), preis: String(o.preisText || (o.betrag ? `CHF ${o.betrag}` : "")), team: !!p.teamWahl, spieler: !!p.spieler,
      paketId: String(p.id), betrag: o.betrag ?? null, rhythmus: o.rhythmus || p.rhythmus || "einmalig", beginn: p.beginn || null, ende: p.ende || null, teams: p.teams || [], hinweis: o.hinweis || "", aufteilung: o.aufteilung || "" });
    return l.length ? l : PAKETE;
  } catch { return PAKETE; }
}
async function sponsoringInfo(db: SupabaseClient) {
  const [ein, karten, ts, pakete] = await Promise.all([einstellungen(db), freieKarten(db), teams(db), paketeLaden()]);
  return { verein: ein.verein?.name || "FC Frauenfeld", pakete, karten, teams: ts.map((t) => ({ id: t.id, name: t.name, kategorie: t.kategorie })), datenschutz: SPONS_DS };
}

// Kinder-Patronat (Option «kind»): Private ohne Firma und Logo, freier Betrag, Wahl zum öffentlichen Dank. Vorgabe ist anonym.
const KIND = "kind", KIND_BETRAG = 450;
function kinderPruefen(d: Record<string, any>, nurKind: boolean) {
  const k = d.kinder || {}, privat = nurKind && k.art === "privat", betrag = Number(k.betrag);
  if (!Number.isInteger(betrag) || betrag < 50 || betrag > 20000) throw new Fehler(400, "Bitte einen Betrag ab CHF 50 in ganzen Franken angeben", "kinderBetrag");
  const dank = ["name", "logo"].includes(k.dank) ? String(k.dank) : "anonym";
  if (privat && dank === "logo") throw new Fehler(400, "Ein Logo können nur Firmen zeigen", "dank");
  return { art: privat ? "privat" : "firma", betrag, dank };
}
const kinderText = (b: number) => `CHF ${String(b).replace(/\B(?=(\d{3})+$)/g, "'")}${b % KIND_BETRAG === 0 ? `, ${b / KIND_BETRAG === 1 ? "1 Kind" : `${b / KIND_BETRAG} Kinder`}` : ""}`;

function sponsPruefen(d: Record<string, any>, pakete: Paket[]) {
  const o: Record<string, any> = {};
  const gew = Array.isArray(d.pakete) ? d.pakete.map((x: unknown) => String(x)) : [], nurKind = gew.length > 0 && gew.every((x: string) => x === KIND);
  if (gew.includes(KIND)) { o.kinder = kinderPruefen(d, nurKind); if (o.kinder.art === "privat") d = { ...d, firma: `${txt(d.vorname, 60)} ${txt(d.nachname, 60)}`.trim(), webseite: "" }; }
  for (const [k, l, n] of [["firma", "Firma bzw. Name", 120], ["vorname", "Vorname der Kontaktperson", 60], ["nachname", "Nachname der Kontaktperson", 60], ["telefon", "Telefonnummer", 30], ["adresse", "Adresse", 120], ["plz", "Postleitzahl", 10], ["ort", "Ort", 60]] as const) {
    o[k] = txt(d[k], n); if (!o[k]) throw new Fehler(400, `Bitte ${l} angeben`, k);
  }
  o.email = txt(d.email, 120).toLowerCase(); if (!mailOk(o.email)) throw new Fehler(400, "Bitte eine gültige E-Mail angeben", "email");
  o.webseite = txt(d.webseite, 200).replace(/^(?!https?:\/\/)(?=\S)/i, "https://");
  if (o.webseite && !/^https?:\/\/[^\s"'<>]+\.[a-z]{2,}[^\s"'<>]*$/i.test(o.webseite)) throw new Fehler(400, "Webseite bitte als Adresse angeben, z. B. www.firma.ch", "webseite");
  o.logoText = txt(d.logoText, 120);
  const ids = Array.isArray(d.pakete) ? [...new Set(d.pakete.map((x: unknown) => String(x)))].slice(0, 8) : [];
  const pk = pakete.filter((p) => ids.includes(p.id));
  if (!pk.length) throw new Fehler(400, ids.length ? "Das gewählte Paket ist leider nicht mehr verfügbar. Bitte Seite neu laden." : "Bitte mindestens ein Sponsoring-Paket wählen", "pakete");
  o.pakete = pk.map((p) => p.id); o.paketeText = pk.map((p) => p.label + (p.preis ? ` (${p.preis})` : ""));
  if (o.kinder) o.paketeText = pk.map((p) => p.id === KIND ? `${p.label} (${kinderText(o.kinder.betrag)})` : p.label + (p.preis ? ` (${p.preis})` : ""));
  // Stand des Pakets bei der Anfrage, damit die App den Vertrag genau so anlegen kann
  o.paketeDetails = pk.map((p) => ({ id: p.id, paketId: p.paketId || "", paket: p.gruppe, option: p.label, preis: o.kinder && p.id === KIND ? kinderText(o.kinder.betrag) : p.preis, betrag: o.kinder && p.id === KIND ? o.kinder.betrag : p.betrag ?? null, ...(o.kinder && p.id === KIND ? { dank: o.kinder.dank } : {}), rhythmus: p.rhythmus || "", beginn: p.beginn || null, ende: p.ende || null, teams: p.teams || [], team: !!p.team, spieler: !!p.spieler }));
  o.bemerkung = txt(d.bemerkung, 1500);
  if (d.zustimmung !== true) throw new Fehler(400, "Bitte den Datenschutz-Hinweis bestätigen", "zustimmung");
  o.zustimmung = new Date().toISOString();
  return o;
}

async function sponsoringSenden(db: SupabaseClient, body: Record<string, any>, ip: string, origin: string) {
  const seit = new Date(Date.now() - 3600_000).toISOString();
  const [{ count: proIp }, { count: total }] = await Promise.all([
    db.from("anmeldungen").select("id", { count: "exact", head: true }).eq("ip", ip).gte("erstellt", seit),
    db.from("anmeldungen").select("id", { count: "exact", head: true }).gte("erstellt", seit)]);
  if ((proIp || 0) >= 5 || (total || 0) >= 60) throw new Fehler(429, "Zu viele Anfragen in kurzer Zeit. Bitte später nochmals versuchen.");
  const pakete = await paketeLaden(), d = sponsPruefen(body.daten || {}, pakete), ts = await teams(db);
  // Spieler-Patronat: gewählte Karte muss sichtbar und noch frei sein. Ohne Wahl schlägt der Verein eine Person vor.
  d.patronatId = ""; d.spieler = ""; d.teamId = "";
  if (pakete.some((p) => p.spieler && d.pakete.includes(p.id)) && body.daten?.patronatId) {
    const k = (await freieKarten(db)).find((x) => x.id === String(body.daten.patronatId));
    if (!k) throw new Fehler(409, "Diese Spielerin bzw. dieser Spieler hat inzwischen ein Patronat. Bitte eine andere Person wählen.", "patronatId");
    d.patronatId = k.id; d.spieler = `${k.name}${k.nummer ? " #" + k.nummer : ""}`; d.teamId = k.teamId;
  }
  if (!d.teamId && pakete.some((p) => p.team && d.pakete.includes(p.id))) { const t = txt(body.daten?.teamId, 40); if (ts.some((x) => x.id === t)) d.teamId = t; }
  const nurKind = d.kinder && d.pakete.length === 1, ohneLogo = nurKind && d.kinder.dank !== "logo";
  const v = ohneLogo ? "" : String(body.dateien?.logo || "");
  const id = "s" + Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const dateien: Record<string, unknown>[] = []; let pfad = "";
  if (!ohneLogo) {
  if (!v) throw new Fehler(400, "Bitte das Logo hochladen", "f_logo");
  const m = v.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Fehler(400, "Logo: Datei nicht lesbar (PNG, JPG oder SVG)", "f_logo");
  if (m[2].length > 4_000_000) throw new Fehler(413, "Logo ist zu gross (max. 3 MB)", "f_logo");
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  const ext = m[1].split("/")[1].replace("jpeg", "jpg"); pfad = `${id}/logo.${ext}`;
  const { error: e1 } = await db.storage.from("anmeldungen").upload(pfad, bytes, { contentType: m[1], upsert: false });
  if (e1) throw new Fehler(500, "Upload fehlgeschlagen, bitte nochmals versuchen");
  dateien.push({ typ: "logo", pfad, mime: m[1], kb: Math.round(bytes.length / 1024) });
  }
  const { error } = await db.from("anmeldungen").insert({ id, rolle: "sponsoring", vorname: d.vorname, nachname: d.firma, geburtsdatum: null, teamId: d.teamId || null, email: d.email, daten: d, dateien, quelle: txt(body.quelle, 40) || "webseite", ip });
  if (error) { if (pfad) await db.storage.from("anmeldungen").remove([pfad]); throw new Fehler(500, "Speichern fehlgeschlagen, bitte nochmals versuchen"); }
  await sponsMails(db, d, id, ts.find((t) => t.id === d.teamId)?.name || "", origin).catch(() => {});
  return { ok: true, id };
}

async function sponsMails(db: SupabaseClient, d: Record<string, any>, id: string, team: string, origin: string) {
  const pass = Deno.env.get("SMTP_PASS"); if (!pass) return;
  const ein = await einstellungen(db);
  const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com", verein = ein.verein?.name || "FC Frauenfeld";
  const tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port: +(Deno.env.get("SMTP_PORT") || 465), secure: (Deno.env.get("SMTP_PORT") || "465") === "465", auth: { user, pass } });
  const from = `"${Deno.env.get("SMTP_NAME") || verein}" <${user}>`;
  const log = (typ: string, an: string, betreff: string, ok: boolean, fehler?: string) => db.from("mail_log").insert({ typ, an, betreff, von: "formular", ok, fehler: fehler || null, ref: id });
  const was = d.paketeText.join(", ") + (d.spieler ? `, für ${d.spieler}` : "") + (team && !d.spieler ? `, ${team}` : "");
  const nurKind = d.kinder && d.pakete.length === 1;
  const satz = nurKind ? `Herzlichen Dank, dass Sie einem Kind Fussball beim ${verein} ermöglichen. Wir haben Ihre Anfrage erhalten (${was}) und melden uns in den nächsten Tagen persönlich bei Ihnen.`
    : `Vielen Dank für Ihr Interesse an einem Sponsoring beim ${verein}. Wir haben Ihre Anfrage erhalten (${was}) und melden uns in den nächsten Tagen persönlich bei Ihnen.`;
  const betreff = nurKind ? `Ihr Kinder-Patronat beim ${verein}` : `Ihre Sponsoring-Anfrage beim ${verein}`;
  try {
    await tr.sendMail({ from, to: d.email, replyTo: "sponsoring@fcf.ch", subject: betreff,
      text: [`Guten Tag ${d.vorname} ${d.nachname}`, "", satz, "", "Sportliche Grüsse", verein].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px"><p>Guten Tag ${esc(d.vorname)} ${esc(d.nachname)}</p><p>${esc(satz)}</p><p>Sportliche Grüsse<br>${esc(verein)}</p></div>` });
    await log("sponsoring_bestaetigung", d.email, betreff, true);
  } catch (e) { await log("sponsoring_bestaetigung", d.email, betreff, false, String((e as Error).message).slice(0, 300)); }
  // Info an Admins, Geschäftsstelle und alle Personen im Team «SPONSORING» mit FCF-Staff-Login
  const [{ data: ad }, { data: zu }] = await Promise.all([
    db.from("benutzer").select("email,rolle,personId").eq("aktiv", true),
    db.from("zuordnungen").select("personId").eq("teamId", "SPONSORING")]);
  const sp = new Set((zu || []).map((z: any) => z.personId).filter(Boolean));
  const an = [...new Set((ad || []).filter((b: any) => ["admin", "geschaeftsstelle"].includes(b.rolle) || sp.has(b.personId)).map((b: any) => String(b.email).toLowerCase()))];
  if (!an.length) return;
  const b2 = `Neue Sponsoring-Anfrage: ${d.firma}`, link = origin + "?v=anmeldungen";
  try {
    await tr.sendMail({ from, to: an.join(", "), subject: b2,
      text: [`${d.firma}, ${d.vorname} ${d.nachname}`, was, "", `In der App unter «Neuanmeldungen»: ${link}`].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px"><p><b>${esc(d.firma)}</b>, ${esc(d.vorname)} ${esc(d.nachname)}<br>${esc(was)}</p><p style="margin:18px 0"><a href="${esc(link)}" style="background:#d61f2c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">In FCF Staff öffnen</a></p></div>` });
    await log("sponsoring_info", an.join(", "), b2, true);
  } catch (e) { await log("sponsoring_info", an.join(", "), b2, false, String((e as Error).message).slice(0, 300)); }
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
  const warteliste = await wartelisteMails(db, Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/").catch((e) => "Fehler: " + (e as Error).message);
  const erinnerung = await importErinnerung(db).catch((e) => "Fehler: " + (e as Error).message);
  return { ok: true, dateienGeloescht: n, erinnerung, warteliste, ...(db2 || {}) };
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
      const [ein, ts, { data: ab }] = await Promise.all([einstellungen(db), teams(db), db.rpc("tw_ab_jahrgang")]), anm = ein.einstellungen?.anmeldung || {};
      return antwort(200, { verein: ein.verein?.name || "FC Frauenfeld", offen: anm.offen !== false, datenschutz: String(anm.datenschutz || ""), hinweis: String(anm.hinweis || ""), teams: ts.map((t) => ({ ...t, beitrag: beitrag(t) })), kategorien: ein.einstellungen?.kategorien || [], wartelisteAb: typeof ab === "number" ? ab : null });
    }
    if (body.aktion === "aufraeumen") return antwort(200, await aufraeumen(db, body.token));
    if (body.aktion === "sponsoring_info") return antwort(200, await sponsoringInfo(db));
    if (body.aktion === "warteliste_link") {
      const { data, error } = await db.rpc("tw_link", { s: String(body.schluessel || ""), was: ["bleiben", "weg"].includes(body.was) ? body.was : "" }); if (error) throw new Fehler(500, "Das hat nicht geklappt, bitte später nochmals versuchen");
      return antwort(200, data);
    }
    if (["warteliste_mails", "transfer_entscheid"].includes(body.aktion)) {
      const nutzer = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } }), { data: info } = await nutzer.rpc("app_info");
      if (!info?.echt || info.vorschau || !["admin", "sportchef", "geschaeftsstelle"].includes(info.rolle)) throw new Fehler(403, "Keine Berechtigung");
      if (body.aktion === "transfer_entscheid") return antwort(200, await transferEntscheid(db, nutzer, String(info.echt).toLowerCase(), body, appBasis(req)));
      return antwort(200, { ok: true, mails: await wartelisteMails(db, appBasis(req)) });
    }
    if (!["senden", "sponsoring", "warteliste", "transfer"].includes(body.aktion)) throw new Fehler(400, "Unbekannte Aktion");
    if (body.hp || +body.ms < 3000) return antwort(200, { ok: true });   // Bot: still verwerfen
    const roh = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
    const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(roh + "|" + Deno.env.get("SUPABASE_URL")));
    const ip = [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
    if (body.aktion === "transfer") return antwort(200, await transfer(db, body, ip, appBasis(req)));
    if (body.aktion === "warteliste") return antwort(200, await warteliste(db, body, ip, appBasis(req)));
    return antwort(200, body.aktion === "sponsoring" ? await sponsoringSenden(db, body, ip, appBasis(req)) : await senden(db, body, ip, appBasis(req)));
  } catch (err) {
    const f = err instanceof Fehler ? err : new Fehler(500, "Unerwarteter Fehler, bitte später nochmals versuchen");
    if (!(err instanceof Fehler)) console.error(err);
    return antwort(f.status, { error: f.message, feld: f.feld });
  }
});
