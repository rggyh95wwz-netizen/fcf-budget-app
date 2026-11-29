// Allgemeiner Mailversand der App FCF Staff.
// Aufruf: POST /functions/v1/mail  {typ: 'test' | 'gutschein' | 'einladung', ...}
// Jeder Typ prüft selbst, wer senden darf, und sucht die Empfänger serverseitig (keine freien Adressen vom Browser).
// Neue Mailarten: unten in TYPEN einen Eintrag ergänzen.
// Secrets: SMTP_PASS (Pflicht, Gmail-App-Passwort), optional SMTP_USER, SMTP_HOST, SMTP_PORT, SMTP_NAME.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const antwort = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const datum = (d: string) => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : ""; };
const chf = (n: unknown) => Number(n || 0).toFixed(2);
class Fehler extends Error { constructor(public status: number, msg: string, public extra: Record<string, unknown> = {}) { super(msg); } }

type Info = { rolle: string; email: string; personId?: string; vorschau?: boolean };
type Mail = { an: string; cc?: string; personId?: string; betreff: string; text: string; html: string; anhaenge?: { filename: string; content: string; encoding: string; contentType: string }[]; ref?: string; nachher?: () => Promise<unknown> };
type Ctx = { db: SupabaseClient; info: Info; body: Record<string, any>; verein: string; ein: Record<string, any>; origin: string };

const LEITUNG = ["admin", "sportchef"];
const rahmen = (inhalt: string, absender: string) => `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px">${inhalt}<p>Sportliche Grüsse<br>${esc(absender)}</p></div>`;
async function emailVon(db: SupabaseClient, personId: string) {
  const [{ data: p }, { data: pp }] = await Promise.all([db.from("personen").select("vorname,nachname").eq("id", personId).maybeSingle(), db.from("personen_privat").select("email").eq("id", personId).maybeSingle()]);
  const an = String(pp?.email || "").trim(); if (!an) throw new Fehler(422, "Für diese Person ist keine E-Mail hinterlegt");
  return { an, vorname: p?.vorname || "", name: `${p?.vorname || ""} ${p?.nachname || ""}`.trim() };
}

const TYPEN: Record<string, { rollen: string[]; bauen: (c: Ctx) => Promise<Mail> }> = {
  // Testmail an sich selbst (Einrichtung prüfen)
  test: { rollen: LEITUNG, bauen: async ({ info, verein }) => ({
    an: info.email, betreff: `Testmail FCF Staff`, text: "Der Mailversand der App funktioniert.",
    html: rahmen("<p>Der Mailversand der App funktioniert. 🎉</p>", verein) }) },

  // Gutschein Trainer-Ausstattung an den Trainer, Shop in CC, PDF im Anhang
  gutschein: { rollen: LEITUNG, bauen: async ({ db, info, body, verein, ein, origin }) => {
    const { code, pdf, absender } = body; if (!code) throw new Fehler(400, "Code fehlt");
    if (pdf && pdf.length > 3_000_000) throw new Fehler(400, "PDF zu gross");
    const { data: g, error } = await db.from("gutscheine").select("*").eq("code", code).maybeSingle();
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!g) throw new Fehler(404, "Gutschein nicht gefunden");
    if (g.status !== "versendet") throw new Fehler(409, `Gutschein ist ${g.status}`);
    const [t, { data: set }, { data: team }] = await Promise.all([emailVon(db, g.personId),
      g.setId ? db.from("ausstattung_sets").select("name,inhalt,link").eq("id", g.setId).maybeSingle() : Promise.resolve({ data: null }),
      db.from("teams").select("name").eq("id", g.teamId).maybeSingle()]);
    const shop = String(ein.einstellungen?.shopEmail || "").trim();
    const link = origin + "/fcf-budget-app/?gs=" + encodeURIComponent(g.code);
    const shopUrl = set?.link ? (/^https?:\/\//.test(set.link) ? set.link : "https://" + set.link) : "";
    const zeilen: [string, string][] = [["Set", set?.name || ""], ["Inhalt", set?.inhalt || ""], ["Betrag", `CHF ${chf(g.betrag)}`], ["Team", team?.name || ""], ["Gültig bis", datum(g.gueltigBis)], ["Code", g.code]];
    const hinweis = "Der Gutschein ist als PDF angehängt. Zeig ihn im Shop vor (QR-Code). Grössen wählst du direkt im Shop, die Rechnung geht an den Verein.";
    const ab = absender || info.email;
    return { an: t.an, cc: shop, personId: g.personId, ref: g.code, betreff: `Gutschein Trainer-Ausstattung ${g.code}`,
      text: [`Hallo ${t.vorname}`, "", `Du erhältst einen Gutschein für deine Trainer-Ausstattung beim ${verein}.`, "", ...zeilen.filter((z) => z[1]).map(([l, v]) => `${l}: ${v}`), shopUrl ? `Shop: ${shopUrl}` : "", "", hinweis, `Für den Shop: ${link}`, "", "Sportliche Grüsse", ab].join("\n"),
      html: rahmen(`<p>Hallo ${esc(t.vorname)}</p><p>Du erhältst einen Gutschein für deine Trainer-Ausstattung beim ${esc(verein)}.</p>
        <table style="border-collapse:collapse;font-size:14px">${zeilen.filter((z) => z[1]).map(([l, v]) => `<tr><td style="color:#666;padding:3px 14px 3px 0">${esc(l)}</td><td>${l === "Code" ? `<b style="font-family:monospace;font-size:15px">${esc(v)}</b>` : esc(v)}</td></tr>`).join("")}
        ${shopUrl ? `<tr><td style="color:#666;padding:3px 14px 3px 0">Shop</td><td><a href="${esc(shopUrl)}">Zum Set im Shop</a></td></tr>` : ""}</table>
        <p>${hinweis}</p><p style="font-size:12px;color:#666">Für den Shop: <a href="${esc(link)}">Gutschein online prüfen</a></p>`, ab),
      anhaenge: pdf ? [{ filename: `Gutschein_${g.code}.pdf`, content: pdf, encoding: "base64", contentType: "application/pdf" }] : [],
      nachher: async () => { const jetzt = new Date().toLocaleString("de-CH", { timeZone: "Europe/Zurich", dateStyle: "short", timeStyle: "short" });
        await db.from("gutscheine").update({ notiz: `Mail gesendet ${jetzt} von ${info.email}` }).eq("saisonId", g.saisonId).eq("id", g.id); } };
  } },
  // Einladung in die App an einen eingetragenen Zugang (nur Admin)
  einladung: { rollen: ["admin"], bauen: async ({ db, info, body, verein, origin }) => {
    const email = String(body.email || "").trim().toLowerCase(); if (!email) throw new Fehler(400, "E-Mail fehlt");
    const { data: b, error } = await db.from("benutzer").select("email,rolle,personId,aktiv").eq("email", email).maybeSingle();
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!b) throw new Fehler(404, "Kein Zugang für " + email);
    if (!b.aktiv) throw new Fehler(409, "Zugang ist nicht aktiv");
    const { data: p } = b.personId ? await db.from("personen").select("vorname").eq("id", b.personId).maybeSingle() : { data: null };
    const link = origin + "/fcf-budget-app/";
    const was: Record<string, string[]> = {
      trainer: ["dein Team, den Staff und das Teambudget sehen", "Teamspesen mit Foto der Quittung erfassen", "deine Einsätze, dein Budget und deine Belege pro Halbjahr ansehen", "Gutscheine für die Trainer-Ausstattung erhalten"],
      sportchef: ["alle Teams, Budgets und Zuteilungen verwalten", "Teamspesen prüfen und freigeben", "Gutscheine für die Trainer-Ausstattung ausstellen"],
      admin: ["alles verwalten, inklusive Auszahlungen und Benutzer"],
      shop: ["Gutscheine der Trainer prüfen und als bezogen markieren"],
    };
    const punkte = was[b.rolle] || was.trainer;
    const notiz = String(body.notiz || "").trim().slice(0, 1000), ab = String(body.absender || info.email);
    const schritte = ["App öffnen: " + link, "Deine E-Mail-Adresse eingeben (" + email + ")", "Du bekommst einen Code per Mail. Code eingeben, fertig. Ein Passwort brauchst du nicht."];
    return { an: email, personId: b.personId || undefined, ref: email, betreff: `Einladung zur App FCF Staff`,
      text: [`Hallo ${p?.vorname || ""}`.trim(), "", notiz, notiz ? "" : null, `Der ${verein} hat mit «FCF Staff» eine eigene App für Budget, Spesen und Auszahlungen der Trainer und Funktionäre. Du hast jetzt einen Zugang.`, "", "Damit kannst du:", ...punkte.map((x) => "- " + x), "", "So meldest du dich an:", ...schritte.map((x, i) => `${i + 1}. ${x}`), "", "Tipp: Auf dem Handy die Seite «Zum Home-Bildschirm» hinzufügen, dann ist sie wie eine App.", "In der App findest du unter «Hilfe» eine kurze Anleitung.", "", "Sportliche Grüsse", ab].filter((x) => x !== null).join("\n"),
      html: rahmen(`<p>Hallo ${esc(p?.vorname || "")}</p>${notiz ? `<p>${esc(notiz).replace(/\n/g, "<br>")}</p>` : ""}
        <p>Der ${esc(verein)} hat mit «FCF Staff» eine eigene App für Budget, Spesen und Auszahlungen der Trainer und Funktionäre. Du hast jetzt einen Zugang.</p>
        <p style="margin-bottom:4px"><b>Damit kannst du:</b></p><ul style="margin-top:0">${punkte.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        <p style="margin:18px 0"><a href="${esc(link)}" style="background:#d61f2c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Zur App</a></p>
        <p style="margin-bottom:4px"><b>So meldest du dich an:</b></p><ol style="margin-top:0"><li>App öffnen (Knopf oben)</li><li>Deine E-Mail-Adresse eingeben: <b>${esc(email)}</b></li><li>Du bekommst einen Code per Mail. Code eingeben, fertig. Ein Passwort brauchst du nicht.</li></ol>
        <p style="font-size:13px;color:#555">Tipp: Auf dem Handy die Seite «Zum Home-Bildschirm» hinzufügen, dann ist sie wie eine App. In der App findest du unter «Hilfe» eine kurze Anleitung.</p>`, ab),
      nachher: async () => { await db.from("benutzer").update({ eingeladen: new Date().toISOString() }).eq("email", email); } };
  } },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, service);
  let mail: Mail | null = null, typ = "", info: Info | null = null;
  try {
    const nutzer = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const r = await nutzer.rpc("app_info"); info = r.data;
    if (r.error || !info?.rolle) throw new Fehler(401, "Nicht angemeldet");
    const body = await req.json().catch(() => ({})); typ = String(body.typ || "");
    const T = TYPEN[typ]; if (!T) throw new Fehler(400, `Unbekannte Mailart «${typ}»`);
    if (!T.rollen.includes(info.rolle) || info.vorschau) throw new Fehler(403, "Keine Berechtigung für diesen Versand");
    const pass = Deno.env.get("SMTP_PASS"); if (!pass) throw new Fehler(503, "Mailversand ist noch nicht eingerichtet (Secret SMTP_PASS fehlt)", { setup: true });
    const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com";
    const { data: e } = await db.from("einstellungen").select("data").eq("id", 1).maybeSingle();
    const ein = e?.data || {}, verein = ein.verein?.name || "FC Frauenfeld";
    mail = await T.bauen({ db, info, body, verein, ein, origin: String(req.headers.get("origin") || "https://rggyh95wwz-netizen.github.io") });
    const tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port: +(Deno.env.get("SMTP_PORT") || 465), secure: (Deno.env.get("SMTP_PORT") || "465") === "465", auth: { user, pass } });
    try { await tr.sendMail({ from: `"${Deno.env.get("SMTP_NAME") || verein}" <${user}>`, to: mail.an, cc: mail.cc || undefined, replyTo: info.email, subject: mail.betreff, text: mail.text, html: mail.html, attachments: mail.anhaenge || [] }); }
    catch (err) { const m = String((err as Error)?.message || err); throw new Fehler(502, /534|535|Invalid login|Username and Password/i.test(m) ? "Gmail lehnt die Anmeldung ab: Im Secret SMTP_PASS muss ein Gmail-App-Passwort stehen (nicht das normale Passwort)." : "Mailserver: " + m); }
    await mail.nachher?.();
    await db.from("mail_log").insert({ typ, an: mail.an, cc: mail.cc || null, personId: mail.personId || null, betreff: mail.betreff, von: info.email, ok: true, ref: mail.ref || null });
    return antwort(200, { ok: true, an: mail.personId ? undefined : mail.an, cc: mail.cc || "" });
  } catch (err) {
    const f = err instanceof Fehler ? err : new Fehler(500, String((err as Error)?.message || err));
    if (info?.rolle) await db.from("mail_log").insert({ typ, an: mail?.an || null, cc: mail?.cc || null, personId: mail?.personId || null, betreff: mail?.betreff || null, von: info.email, ok: false, fehler: f.message, ref: mail?.ref || null });
    return antwort(f.status, { error: f.message, ...f.extra });
  }
});
