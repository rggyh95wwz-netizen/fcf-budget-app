// Gutschein-Mail: schickt den Gutschein (PDF im Anhang) an den Trainer, Shop in CC.
// Nur Admin/Sportchef (nicht in der Vorschau). E-Mail des Trainers wird serverseitig gelesen.
// Secrets: SMTP_PASS (Gmail-App-Passwort), optional SMTP_USER (Default appfcfrauenfeld@gmail.com).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const antwort = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const datum = (d: string) => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : ""; };
const chf = (n: unknown) => Number(n || 0).toFixed(2);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") || "";
    const nutzer = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: info, error: ie } = await nutzer.rpc("app_info");
    if (ie || !info) return antwort(401, { error: "Nicht angemeldet" });
    if (!["admin", "sportchef"].includes(info.rolle) || info.vorschau) return antwort(403, { error: "Nur Sportchef und Admin können Gutscheine versenden" });

    const pass = Deno.env.get("SMTP_PASS");
    if (!pass) return antwort(503, { error: "Mailversand ist noch nicht eingerichtet (Secret SMTP_PASS fehlt)", setup: true });
    const user = Deno.env.get("SMTP_USER") || "appfcfrauenfeld@gmail.com";

    const { code, pdf, absender } = await req.json();
    if (!code) return antwort(400, { error: "Code fehlt" });
    if (pdf && pdf.length > 3_000_000) return antwort(400, { error: "PDF zu gross" });
    const db = createClient(url, service);
    const { data: g } = await db.from("gutscheine").select("*").eq("code", code).maybeSingle();
    if (!g) return antwort(404, { error: "Gutschein nicht gefunden (noch nicht gespeichert?)" });
    if (g.status !== "versendet") return antwort(409, { error: `Gutschein ist ${g.status}` });
    const [{ data: p }, { data: pp }, { data: set }, { data: team }, { data: ein }] = await Promise.all([
      db.from("personen").select("vorname,nachname").eq("id", g.personId).maybeSingle(),
      db.from("personen_privat").select("email").eq("id", g.personId).maybeSingle(),
      g.setId ? db.from("ausstattung_sets").select("name,inhalt,link").eq("id", g.setId).maybeSingle() : Promise.resolve({ data: null }),
      db.from("teams").select("name").eq("id", g.teamId).maybeSingle(),
      db.from("einstellungen").select("data").eq("id", 1).maybeSingle(),
    ]);
    const an = String(pp?.email || "").trim();
    if (!an) return antwort(422, { error: "Für diesen Trainer ist keine E-Mail hinterlegt" });
    const e = ein?.data || {}, verein = e.verein?.name || "FC Frauenfeld";
    const shop = String(e.einstellungen?.shopEmail || "joel.ruh@gmail.com").trim();
    const link = String(req.headers.get("origin") || "https://rggyh95wwz-netizen.github.io") + "/fcf-budget-app/?gs=" + encodeURIComponent(g.code);
    const shopUrl = set?.link ? (/^https?:\/\//.test(set.link) ? set.link : "https://" + set.link) : "";
    const zeilen: [string, string][] = [["Set", set?.name || ""], ["Inhalt", set?.inhalt || ""], ["Betrag", `CHF ${chf(g.betrag)}`], ["Team", team?.name || ""], ["Gültig bis", datum(g.gueltigBis)], ["Code", g.code]];
    const text = [`Hallo ${p?.vorname || ""}`, "", `Du erhältst einen Gutschein für deine Trainer-Ausstattung beim ${verein}.`, "",
      ...zeilen.filter((z) => z[1]).map(([l, v]) => `${l}: ${v}`), shopUrl ? `Shop: ${shopUrl}` : "", "",
      "Der Gutschein ist als PDF angehängt. Zeig ihn im Shop vor (QR-Code). Grössen wählst du direkt im Shop, die Rechnung geht an den Verein.",
      `Für den Shop: ${link}`, "", "Sportliche Grüsse", absender || info.email].join("\n");
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px">
      <p>Hallo ${esc(p?.vorname)}</p><p>Du erhältst einen Gutschein für deine Trainer-Ausstattung beim ${esc(verein)}.</p>
      <table style="border-collapse:collapse;font-size:14px">${zeilen.filter((z) => z[1]).map(([l, v]) => `<tr><td style="color:#666;padding:3px 14px 3px 0">${esc(l)}</td><td>${l === "Code" ? `<b style="font-family:monospace;font-size:15px">${esc(v)}</b>` : esc(v)}</td></tr>`).join("")}
      ${shopUrl ? `<tr><td style="color:#666;padding:3px 14px 3px 0">Shop</td><td><a href="${esc(shopUrl)}">Zum Set im Shop</a></td></tr>` : ""}</table>
      <p>Der Gutschein ist als PDF angehängt. Zeig ihn im Shop vor (QR-Code). Grössen wählst du direkt im Shop, die Rechnung geht an den Verein.</p>
      <p style="font-size:12px;color:#666">Für den Shop: <a href="${esc(link)}">Gutschein online prüfen</a></p><p>Sportliche Grüsse<br>${esc(absender || info.email)}</p></div>`;

    const tr = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
    await tr.sendMail({
      from: `"${verein} Trainer-Ausstattung" <${user}>`, to: an, cc: shop || undefined, replyTo: info.email,
      subject: `Gutschein Trainer-Ausstattung ${g.code}`, text, html,
      attachments: pdf ? [{ filename: `Gutschein_${g.code}.pdf`, content: pdf, encoding: "base64", contentType: "application/pdf" }] : [],
    });
    const jetzt = new Date().toLocaleString("de-CH", { timeZone: "Europe/Zurich", dateStyle: "short", timeStyle: "short" });
    await db.from("gutscheine").update({ notiz: `Mail gesendet ${jetzt} von ${info.email}` }).eq("saisonId", g.saisonId).eq("id", g.id);
    return antwort(200, { ok: true, cc: shop, gesendet: jetzt });
  } catch (err) {
    return antwort(500, { error: String((err as Error)?.message || err) });
  }
});
