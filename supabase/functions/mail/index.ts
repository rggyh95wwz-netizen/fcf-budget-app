// Allgemeiner Mailversand der App FCF Staff.
// Aufruf: POST /functions/v1/mail  {typ: 'test' | 'gutschein' | 'einladung' | 'spesen_status' | 'spesen_erinnerung' | 'beleg_info' | 'feedback' | 'material_abgabe' | 'anmeldung' | 'defekt' | 'defekt_erledigt' | 'training_abmeldung' | 'vereinbarung' | 'vereinbarung_frage', ...}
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
type Mail = { skip?: string; an: string; cc?: string; personId?: string; betreff: string; text: string; html: string; anhaenge?: { filename: string; content: string; encoding: string; contentType: string }[]; ref?: string; nachher?: (fehler?: string) => Promise<unknown>; auchBeiFehler?: boolean }; // auchBeiFehler: nachher() läuft auch, wenn Gmail die Mail ablehnt (z. B. Defekt trotzdem speichern)
type Ctx = { db: SupabaseClient; info: Info; body: Record<string, any>; verein: string; ein: Record<string, any>; origin: string }; // origin = App-Adresse mit / am Ende

const LEITUNG = ["admin", "sportchef"];
const rahmen = (inhalt: string, absender: string) => `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:560px">${inhalt}<p>Sportliche Grüsse<br>${esc(absender)}</p></div>`;
async function emailVon(db: SupabaseClient, personId: string) {
  const [{ data: p }, { data: pp }] = await Promise.all([db.from("personen").select("vorname,nachname").eq("id", personId).maybeSingle(), db.from("personen_privat").select("email").eq("id", personId).maybeSingle()]);
  const an = String(pp?.email || "").trim(); if (!an) throw new Fehler(422, "Für diese Person ist keine E-Mail hinterlegt");
  return { an, vorname: p?.vorname || "", name: `${p?.vorname || ""} ${p?.nachname || ""}`.trim() };
}
// Empfänger eines Schuhgeld-Gutscheins (Vorname aus der Mitgliederliste)
async function spielerVon(db: SupabaseClient, g: any) {
  const an = String(g.mail || "").trim(); if (!an) throw new Fehler(422, "Auf dem Gutschein ist keine E-Mail hinterlegt");
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(an)) throw new Fehler(422, "Die E-Mail auf dem Gutschein ist ungültig");
  const { data: m } = await db.from("mitglieder").select("vorname").eq("ccId", g.mitgliedId).maybeSingle();
  return { an, vorname: m?.vorname || g.empfaenger || "", name: g.empfaenger || "" };
}

const HJT: Record<string, string> = { H1: "1. Halbjahr (Vorrunde)", H2: "2. Halbjahr (Rückrunde)" };
// App-Adresse für Links in Mails: nur bekannte Adressen, nie ein beliebiger Origin-Header (sonst könnte eine gefälschte Anfrage fremde Links in Mails setzen)
const APP_ORTE: Record<string, string> = { "https://staff.fcf.ch": "https://staff.fcf.ch/", "https://rggyh95wwz-netizen.github.io": "https://rggyh95wwz-netizen.github.io/fcf-budget-app/" };
const appBasis = (req: Request) => APP_ORTE[String(req.headers.get("origin") || "").replace(/\/$/, "")] || Deno.env.get("APP_URL") || "https://rggyh95wwz-netizen.github.io/fcf-budget-app/";
const appLink = (basis: string) => basis;
const knopf = (link: string, text = "Zur App") => `<p style="margin:18px 0"><a href="${esc(link)}" style="background:#d61f2c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">${esc(text)}</a></p>`;
async function schonGesendet(db: SupabaseClient, typ: string, ref: string) {
  const { data } = await db.from("mail_log").select("zeit").eq("typ", typ).eq("ref", ref).eq("ok", true).limit(1);
  return data?.[0]?.zeit as string | undefined;
}
async function saisonName(db: SupabaseClient, id: string) { const { data } = await db.from("saisons").select("name").eq("id", id).maybeSingle(); return data?.name || id; }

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
    const schuh = g.setId === "schuh";   // Schuhgeld: Spieler sind keine Personen im Staff, Adresse und Name stehen auf dem Gutschein
    const [t, { data: set }, { data: team }] = await Promise.all([schuh ? spielerVon(db, g) : emailVon(db, g.personId),
      g.setId ? db.from("ausstattung_sets").select("name,inhalt,link").eq("id", g.setId).maybeSingle() : Promise.resolve({ data: null }),
      db.from("teams").select("name").eq("id", g.teamId).maybeSingle()]);
    const shop = String(ein.einstellungen?.shopEmail || "").trim();
    const link = origin + "?gs=" + encodeURIComponent(g.code);
    const shopUrl = set?.link ? (/^https?:\/\//.test(set.link) ? set.link : "https://" + set.link) : "";
    const zeilen: [string, string][] = [["Set", set?.name || ""], ["Inhalt", set?.inhalt || ""], ["Betrag", `CHF ${chf(g.betrag)}`], ["Team", team?.name || ""], ["Gültig bis", datum(g.gueltigBis)], ["Code", g.code]];
    const hinweis = "Der Gutschein ist als PDF angehängt. Zeig ihn im Shop vor (QR-Code). Grössen wählst du direkt im Shop, die Rechnung geht an den Verein.";
    const ab = absender || info.email, titel = schuh ? "Gutschein Schuhgeld" : "Gutschein Trainer-Ausstattung";
    const satz = schuh ? `Du erhältst dein Schuhgeld beim ${verein} als Gutschein.` : `Du erhältst einen Gutschein für deine Trainer-Ausstattung beim ${verein}.`;
    return { an: t.an, cc: shop, personId: g.personId || undefined, ref: g.code, betreff: `${titel} ${g.code}`,
      text: [`Hallo ${t.vorname}`, "", satz, "", ...zeilen.filter((z) => z[1]).map(([l, v]) => `${l}: ${v}`), shopUrl ? `Shop: ${shopUrl}` : "", "", hinweis, `Für den Shop: ${link}`, "", "Sportliche Grüsse", ab].join("\n"),
      html: rahmen(`<p>Hallo ${esc(t.vorname)}</p><p>${esc(satz)}</p>
        <table style="border-collapse:collapse;font-size:14px">${zeilen.filter((z) => z[1]).map(([l, v]) => `<tr><td style="color:#666;padding:3px 14px 3px 0">${esc(l)}</td><td>${l === "Code" ? `<b style="font-family:monospace;font-size:15px">${esc(v)}</b>` : esc(v)}</td></tr>`).join("")}
        ${shopUrl ? `<tr><td style="color:#666;padding:3px 14px 3px 0">Shop</td><td><a href="${esc(shopUrl)}">${schuh ? "Zum Shop" : "Zum Set im Shop"}</a></td></tr>` : ""}</table>
        <p>${hinweis}</p><p style="font-size:12px;color:#666">Für den Shop: <a href="${esc(link)}">Gutschein online prüfen</a></p>`, ab),
      anhaenge: pdf ? [{ filename: `Gutschein_${g.code}.pdf`, content: pdf, encoding: "base64", contentType: "application/pdf" }] : [],
      nachher: async () => { const jetzt = new Date().toLocaleString("de-CH", { timeZone: "Europe/Zurich", dateStyle: "short", timeStyle: "short" });
        await db.from("gutscheine").update({ notiz: `Mail gesendet ${jetzt} von ${info.email}` }).eq("saisonId", g.saisonId).eq("id", g.id); } };
  } },
  // Persönlicher QR-Code für eine Konsumation im Beizli an den Spieler (konsum_codes, supabase/konsumation.sql)
  konsumation: { rollen: LEITUNG, bauen: async ({ db, info, body, verein, origin }) => {
    const mid = String(body.mitglied || ""); if (!mid) throw new Fehler(400, "Spieler fehlt");
    const [{ data: c, error }, { data: m }] = await Promise.all([db.from("konsum_codes").select("*").eq("mitgliedId", mid).maybeSingle(), db.from("mitglieder").select("vorname").eq("ccId", mid).maybeSingle()]);
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!c) throw new Fehler(404, "Kein QR-Code für diesen Spieler");
    if (!c.mail) throw new Fehler(422, "Für diesen Spieler ist keine E-Mail hinterlegt");
    const link = new URL("beizli.html", origin).href + "?c=" + encodeURIComponent(c.code), ab = String(body.absender || info.email);
    const satz = `An jedem Heimspiel, bei dem du im Aufgebot bist, bezahlt dir der ${verein} eine Konsumation im Beizli.`, wie = "Öffne den Link und zeig den QR-Code an der Kasse. Er gilt nur am Spieltag und nur einmal pro Tag. Was du nicht brauchst, verfällt. Speichere die Seite als Lesezeichen, der Code bleibt immer gleich.";
    return { an: c.mail, ref: c.code, betreff: "Dein Gutschein fürs Beizli",
      text: [`Hallo ${m?.vorname || ""}`.trim(), "", satz, "", `Dein QR-Code: ${link}`, "", wie, "", "Sportliche Grüsse", ab].join("\n"),
      html: rahmen(`<p>Hallo ${esc(m?.vorname || "")}</p><p>${esc(satz)}</p>${knopf(link, "Mein QR-Code")}<p>${esc(wie)}</p>`, ab),
      nachher: async () => { await db.from("konsum_codes").update({ gesendetAm: new Date().toISOString() }).eq("mitgliedId", mid); } };
  } },
  // Einladung in die App an einen eingetragenen Zugang (nur Admin)
  einladung: { rollen: ["admin"], bauen: async ({ db, info, body, verein, origin }) => {
    const email = String(body.email || "").trim().toLowerCase(); if (!email) throw new Fehler(400, "E-Mail fehlt");
    const { data: b, error } = await db.from("benutzer").select("*").eq("email", email).maybeSingle();
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!b) throw new Fehler(404, "Kein Zugang für " + email);
    if (!b.aktiv) throw new Fehler(409, "Zugang ist nicht aktiv");
    const { data: p } = b.personId ? await db.from("personen").select("vorname").eq("id", b.personId).maybeSingle() : { data: b.name ? { vorname: b.name } : null };
    const link = origin;
    const was: Record<string, string[]> = {
      trainer: ["dein Team, den Staff und das Teambudget sehen", "Teamspesen mit Foto der Quittung erfassen", "bei den Teams G bis D deine Spielerinnen und Spieler pro Halbjahr bewerten", "deine Einsätze, dein Budget und deine Belege pro Halbjahr ansehen", "Gutscheine für die Trainer-Ausstattung erhalten"],
      funktionaer: ["deine Teams und deine Funktionen sehen", "Spesen mit Foto der Quittung erfassen", "deine Einsätze, dein Budget und deine Belege pro Halbjahr ansehen"],
      vorstand: ["alle Teams, Budgets, Spesen und Auszahlungen sehen, das Budget bearbeiten und Entschädigungen freigeben (ohne private Personendaten)"],
      sportchef: ["alle Teams, Budgets und Zuteilungen verwalten", "Teamspesen prüfen und bestätigen", "Gutscheine für die Trainer-Ausstattung ausstellen"],
      admin: ["alles verwalten, inklusive Auszahlungen und Benutzer"],
      shop: ["Gutscheine der Trainer prüfen und als bezogen markieren"],
      geschaeftsstelle: ["alles verwalten wie ein Admin, inklusive Auszahlungen und Benutzer", "neue Mitglieder-Anmeldungen bearbeiten (bei jeder Anmeldung bekommst du eine Mail)"],
      medien: ["Matchberichte mit Bildern schreiben", "sie direkt auf der Webseite des Vereins veröffentlichen"],
    };
    const wozu = b.rolle === "medien" ? "für Matchberichte und die Arbeit rund ums Team" : "für Budget, Spesen und Auszahlungen der Trainer und Funktionäre";
    const punkte = was[b.rolle] || was.trainer;
    const notiz = String(body.notiz || "").trim().slice(0, 1000), ab = String(body.absender || info.email);
    const schritte = ["App öffnen: " + link, "Deine E-Mail-Adresse eingeben (" + email + ")", "Du bekommst einen Code per Mail. Code eingeben, fertig. Ein Passwort brauchst du nicht."];
    const erinn = !!body.erinnerung;
    return { an: email, personId: b.personId || undefined, ref: email, betreff: erinn ? `Erinnerung: Einladung zur App FCF Staff` : `Einladung zur App FCF Staff`,
      text: [`Hallo ${p?.vorname || ""}`.trim(), "", erinn ? "Kurze Erinnerung: Du hast dich noch nicht in der App angemeldet." : null, erinn ? "" : null, notiz, notiz ? "" : null, `Der ${verein} hat mit «FCF Staff» eine eigene App ${wozu}. Du hast jetzt einen Zugang.`, "", "Damit kannst du:", ...punkte.map((x) => "- " + x), "", "So meldest du dich an:", ...schritte.map((x, i) => `${i + 1}. ${x}`), "", "Tipp: Auf dem Handy die Seite «Zum Home-Bildschirm» hinzufügen, dann ist sie wie eine App.", "In der App findest du unter «Hilfe» eine kurze Anleitung.", "", "Sportliche Grüsse", ab].filter((x) => x !== null).join("\n"),
      html: rahmen(`<p>Hallo ${esc(p?.vorname || "")}</p>${erinn ? "<p><b>Kurze Erinnerung:</b> Du hast dich noch nicht in der App angemeldet.</p>" : ""}${notiz ? `<p>${esc(notiz).replace(/\n/g, "<br>")}</p>` : ""}
        <p>Der ${esc(verein)} hat mit «FCF Staff» eine eigene App ${wozu}. Du hast jetzt einen Zugang.</p>
        <p style="margin-bottom:4px"><b>Damit kannst du:</b></p><ul style="margin-top:0">${punkte.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        <p style="margin:18px 0"><a href="${esc(link)}" style="background:#d61f2c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Zur App</a></p>
        <p style="margin-bottom:4px"><b>So meldest du dich an:</b></p><ol style="margin-top:0"><li>App öffnen (Knopf oben)</li><li>Deine E-Mail-Adresse eingeben: <b>${esc(email)}</b></li><li>Du bekommst einen Code per Mail. Code eingeben, fertig. Ein Passwort brauchst du nicht.</li></ol>
        <p style="font-size:13px;color:#555">Tipp: Auf dem Handy die Seite «Zum Home-Bildschirm» hinzufügen, dann ist sie wie eine App. In der App findest du unter «Hilfe» eine kurze Anleitung.</p>`, ab),
      nachher: async () => { await db.from("benutzer").update({ eingeladen: new Date().toISOString() }).eq("email", email); } };
  } },

  // Teamspesen bestätigt oder ausbezahlt: Info an die Person, die das Geld bekommt
  spesen_status: { rollen: LEITUNG, bauen: async ({ db, body, verein, origin, info }) => {
    const { saisonId, teamId, halbjahr } = body; if (!saisonId || !teamId || !halbjahr) throw new Fehler(400, "Angaben fehlen");
    const { data: a } = await db.from("spesen_abr").select("*").eq("saisonId", saisonId).eq("teamId", teamId).eq("halbjahr", halbjahr).maybeSingle();
    if (!a || !["geprueft", "ausbezahlt"].includes(a.status)) throw new Fehler(409, "Abrechnung ist nicht bestätigt");
    if (!a.empfaengerId) throw new Fehler(422, "Kein Empfänger gewählt");
    const ref = `${saisonId}-${halbjahr}-${teamId}-${a.status}`;
    if (!body.nochmals && await schonGesendet(db, "spesen_status", ref)) return { skip: "schon informiert" } as Mail;
    const [t, { data: team }, sn] = await Promise.all([emailVon(db, a.empfaengerId), db.from("teams").select("name").eq("id", teamId).maybeSingle(), saisonName(db, saisonId)]);
    const aus = a.status === "ausbezahlt", betrag = Number(body.betrag || 0);
    const satz = aus ? `Die Teamspesen von ${team?.name || teamId} für das ${HJT[halbjahr]} ${sn} wurden ausbezahlt${betrag ? `: CHF ${chf(betrag)}` : ""}.`
      : `Die Teamspesen von ${team?.name || teamId} für das ${HJT[halbjahr]} ${sn} wurden vom Bereich bestätigt${betrag ? ` (CHF ${chf(betrag)})` : ""}. Die Auszahlung folgt.`;
    const ab = String(body.absender || info.email);
    return { an: t.an, personId: a.empfaengerId, ref, betreff: `Teamspesen ${team?.name || teamId} ${aus ? "ausbezahlt" : "bestätigt"}`,
      text: [`Hallo ${t.vorname}`, "", satz, "", `Details in der App: ${appLink(origin)}`, "", "Sportliche Grüsse", ab].join("\n"),
      html: rahmen(`<p>Hallo ${esc(t.vorname)}</p><p>${esc(satz)}</p>${knopf(appLink(origin), "Abrechnung ansehen")}`, ab) };
  } },

  // Erinnerung «Spesen einreichen» an alle Trainer eines Teams mit Zugang
  spesen_erinnerung: { rollen: LEITUNG, bauen: async ({ db, body, origin, info }) => {
    const { saisonId, teamId, halbjahr } = body; if (!saisonId || !teamId || !halbjahr) throw new Fehler(400, "Angaben fehlen");
    const { data: a } = await db.from("spesen_abr").select("status").eq("saisonId", saisonId).eq("teamId", teamId).eq("halbjahr", halbjahr).maybeSingle();
    if (a && a.status !== "offen") return { skip: "schon eingereicht" } as Mail;
    const { data: zs } = await db.from("zuordnungen").select("personId").eq("saisonId", saisonId).eq("teamId", teamId);
    const ids = [...new Set((zs || []).map((z: any) => z.personId).filter(Boolean))];
    if (!ids.length) return { skip: "keine Personen" } as Mail;
    const { data: bs } = await db.from("benutzer").select("email").in("personId", ids).eq("aktiv", true);
    const an = [...new Set((bs || []).map((b: any) => String(b.email).toLowerCase()))];
    if (!an.length) return { skip: "niemand mit Zugang" } as Mail;
    const [{ data: team }, sn] = await Promise.all([db.from("teams").select("name").eq("id", teamId).maybeSingle(), saisonName(db, saisonId)]);
    const ab = String(body.absender || info.email), bis = String(body.bis || "").trim();
    const satz = `Das ${HJT[halbjahr]} ${sn} geht zu Ende. Bitte erfasse die letzten Teamspesen von ${team?.name || teamId} mit Foto der Quittung und drücke dann «Zur Prüfung einreichen»${bis ? ` (bis ${bis})` : ""}.`;
    return { an: an.join(", "), ref: `${saisonId}-${halbjahr}-${teamId}`, betreff: `Erinnerung: Teamspesen ${team?.name || teamId} einreichen`,
      text: ["Hallo zusammen", "", satz, "", `Zur App: ${appLink(origin)}`, "", "Sportliche Grüsse", ab].join("\n"),
      html: rahmen(`<p>Hallo zusammen</p><p>${esc(satz)}</p>${knopf(appLink(origin), "Spesen erfassen")}`, ab) };
  } },

  // Info an eine Person: Beleg ist bereit bzw. ausbezahlt (ohne IBAN, ohne Beträge im Detail). Zuständiger Sportchef im CC, Hinweis «Fehler melden» mit mailto.
  beleg_info: { rollen: ["admin"], bauen: async ({ db, body, origin, info }) => {
    const { personId, saisonId, halbjahr } = body; if (!personId || !saisonId || !halbjahr) throw new Fehler(400, "Angaben fehlen");
    const ref = `${saisonId}-${halbjahr}-${personId}`;
    if (!body.nochmals && await schonGesendet(db, "beleg_info", ref)) return { skip: "schon informiert" } as Mail;
    const [t, sn, { data: b }] = await Promise.all([emailVon(db, personId), saisonName(db, saisonId), db.from("belege").select("status,datum").eq("saisonId", saisonId).eq("halbjahr", halbjahr).eq("personId", personId).maybeSingle()]);
    const aus = b?.status === "ausbezahlt", netto = Number(body.netto || 0), ab = String(body.absender || info.email);
    const satz = aus ? `Deine Entschädigung für das ${HJT[halbjahr]} ${sn} wurde ausbezahlt${netto ? `: CHF ${chf(netto)} netto` : ""}${b?.datum ? ` am ${datum(b.datum)}` : ""}.`
      : `Dein Beleg für das ${HJT[halbjahr]} ${sn} ist bereit${netto ? ` (CHF ${chf(netto)} netto)` : ""}.`;
    // Fehler melden: Sportchef(s) der Teams auf dem Beleg und Geschäftsstelle, von der App mitgegeben (nur Admin darf diesen Typ senden)
    const fa = (Array.isArray(body.fehlerAn) ? body.fehlerAn : []).slice(0, 5).map((x: any) => ({ wer: String(x?.wer || "").slice(0, 40), name: String(x?.name || "").slice(0, 80), mail: String(x?.mail || "").trim() }))
      .filter((x: any) => /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(x.mail));
    const oder = (l: string[]) => l.length > 1 ? l.slice(0, -1).join(", ") + " oder " + l[l.length - 1] : l[0] || "";
    const fBetreff = `Fehler auf Beleg ${ref}`, fText = `Hallo\n\nAuf meinem Beleg ${ref} (${HJT[halbjahr]}, ${sn}) stimmt etwas nicht:\n\n…\n\nFreundliche Grüsse\n${t.name}`;
    const fHref = (m: string) => `mailto:${m}?subject=${encodeURIComponent(fBetreff)}&body=${encodeURIComponent(fText)}`;
    const fSatz = `Stimmt etwas nicht? Bitte melde Fehler (z. B. Einheiten, Funktion, IBAN oder Adresse) mit der Beleg-Nr. ${ref} an `;
    const fehlerTxt = fa.length ? fSatz + oder(fa.map((x: any) => `${x.wer} ${x.name ? `${x.name} (${x.mail})` : x.mail}`)) + "." : "";
    const fehlerHtml = fa.length ? `<p style="font-size:13px;color:#444"><b>Stimmt etwas nicht?</b> ${esc(fSatz.replace("Stimmt etwas nicht? ", ""))}${oder(fa.map((x: any) => `${esc(x.wer)} <a href="${esc(fHref(x.mail))}" style="color:#d61f2c">${esc(x.name ? `${x.name} (${x.mail})` : x.mail)}</a>`))}.</p>` : "";
    const cc = [...new Set(fa.filter((x: any) => x.wer === "Sportchef").map((x: any) => x.mail.toLowerCase()))].filter((m) => m !== t.an.toLowerCase()).join(", ");   // zuständiger Sportchef im CC
    return { an: t.an, cc: cc || undefined, personId, ref, betreff: `Dein Beleg ${HJT[halbjahr]} ${sn}`,
      text: [`Hallo ${t.vorname}`, "", satz, "Den Beleg findest du in der App unter «Meine Entschädigung › Dokumente» (als PDF speicherbar).", "", appLink(origin), ...(fehlerTxt ? ["", fehlerTxt] : []), "", "Sportliche Grüsse", ab].join("\n"),
      html: rahmen(`<p>Hallo ${esc(t.vorname)}</p><p>${esc(satz)}</p><p>Den Beleg findest du in der App unter «Meine Entschädigung › Dokumente» (als PDF speicherbar).</p>${knopf(appLink(origin), "Dokumente öffnen")}${fehlerHtml}`, ab) };
  } },

  // Rückmeldung aus der App (Fehler, Vorschlag, Frage) an alle aktiven Admins. Jede Rolle darf senden, max. 10 pro Stunde.
  feedback: { rollen: ["admin", "sportchef", "vorstand", "trainer", "funktionaer", "shop", "geschaeftsstelle"], bauen: async ({ db, body, info }) => {
    const ARTEN: Record<string, string> = { fehler: "Fehler", vorschlag: "Vorschlag", frage: "Frage" };
    const art = ARTEN[String(body.art)] || "Rückmeldung", text = String(body.text || "").trim().slice(0, 5000);
    if (text.length < 3) throw new Fehler(400, "Bitte kurz beschreiben");
    const seit = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await db.from("mail_log").select("zeit", { count: "exact", head: true }).eq("typ", "feedback").eq("von", info.email).gte("zeit", seit);
    if ((count || 0) >= 10) throw new Fehler(429, "Zu viele Rückmeldungen in kurzer Zeit. Bitte später nochmals.");
    const { data: ad } = await db.from("benutzer").select("email").eq("rolle", "admin").eq("aktiv", true);
    const an = [...new Set((ad || []).map((b: any) => String(b.email).toLowerCase()))];
    if (!an.length) throw new Fehler(422, "Kein Admin hinterlegt");
    const kurz = (v: unknown, n = 200) => String(v ?? "").slice(0, n);
    const ansicht = kurz(body.ansicht, 60), geraet = kurz(body.geraet, 300);
    const anhaenge: Mail["anhaenge"] = [];
    const bild = String(body.bild || ""), m = bild.match(/^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (bild && !m) throw new Fehler(400, "Bild nicht lesbar");
    if (m) { if (m[3].length > 4_000_000) throw new Fehler(413, "Bild ist zu gross"); anhaenge.push({ filename: `bild.${m[2] === "jpeg" ? "jpg" : m[2]}`, content: m[3], encoding: "base64", contentType: m[1] }); }
    const wer = `${kurz(body.absender || "", 80)} <${info.email}>`.trim(), rolle = info.rolle;
    const zeilen = [`${art} von ${wer} (${rolle})`, ansicht ? `Ansicht: ${ansicht}` : null, geraet ? `Gerät: ${geraet}` : null].filter(Boolean) as string[];
    return { an: an.join(", "), betreff: `FCF Staff ${art}: ${text.split("\n")[0].slice(0, 60)}`, anhaenge,
      text: [...zeilen, "", text, "", "Antworten geht direkt an die Person."].join("\n"),
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111;max-width:620px"><p style="color:#555">${zeilen.map(esc).join("<br>")}</p><div style="border-left:3px solid #d61f2c;padding:6px 12px;white-space:pre-wrap">${esc(text)}</div><p style="color:#555;font-size:12px">Mit «Antworten» geht die Mail direkt an ${esc(info.email)}.</p></div>` };
  } },
  // Quittung Materialabgabe an alle Personen des Teams mit App-Zugang, PDF im Anhang, Absender in Kopie. Sportleitung und Materialchef.
  material_abgabe: { rollen: ["admin", "sportchef", "trainer", "funktionaer"], bauen: async ({ db, info, body, verein, origin }) => {
    if (!LEITUNG.includes(info.rolle)) {
      const { data: mz } = await db.from("zuordnungen").select("personId").eq("teamId", "MATERIAL").eq("personId", info.personId || "-").limit(1);
      if (!mz?.length) throw new Fehler(403, "Nur Sportleitung und Materialchef");
    }
    const gruppe = String(body.gruppe || ""); if (!gruppe) throw new Fehler(400, "Abgabe fehlt");
    const pdf = String(body.pdf || ""); if (pdf.length > 8_000_000) throw new Fehler(413, "PDF zu gross");
    const { data: bs, error } = await db.from("material_buchungen").select("*").eq("gruppe", gruppe).eq("typ", "aus");
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!bs?.length) throw new Fehler(404, "Abgabe nicht gefunden");
    const b0 = bs[0];
    const { data: zs } = await db.from("zuordnungen").select("personId").eq("saisonId", b0.saison).eq("teamId", b0.teamId);
    const ids = [...new Set((zs || []).map((z: any) => z.personId).filter(Boolean))];
    const { data: be } = ids.length ? await db.from("benutzer").select("email").in("personId", ids).eq("aktiv", true) : { data: [] };
    const an = [...new Set((be || []).map((b: any) => String(b.email).toLowerCase()))];
    if (!an.length) throw new Fehler(422, "Im Team hat niemand einen App-Zugang mit E-Mail");
    const [{ data: arts }, { data: team }, { data: pos }, sn] = await Promise.all([
      db.from("material_artikel").select("id,name,einheit").in("id", bs.map((b: any) => b.artikelId)),
      db.from("teams").select("name").eq("id", b0.teamId).maybeSingle(),
      db.from("budgetpositionen").select("name").eq("id", b0.positionId || "material").maybeSingle(), saisonName(db, b0.saison)]);
    const art = (id: string) => (arts || []).find((a: any) => a.id === id);
    const zeilen = bs.map((b: any) => ({ name: art(b.artikelId)?.name || b.artikelId, einheit: art(b.artikelId)?.einheit || "", menge: Number(b.menge || 0), betrag: Number(b.betrag || 0) }));
    const total = zeilen.reduce((a: number, z: any) => a + z.betrag, 0), gratis = bs.some((b: any) => b.gratis), tn = team?.name || b0.teamId;
    const ab = String(body.absender || info.email).slice(0, 120);
    const kosten = gratis ? "Umlagerung / Schenkung: belastet das Teambudget nicht." : `Belastet das Teambudget «${pos?.name || "Material"}».`;
    const satz = `${tn} hat am ${datum(b0.datum)} Material aus dem Vereinslager bekommen (${sn}).`;
    return { an: an.join(", "), cc: info.email, ref: gruppe, betreff: `Quittung Materialabgabe ${tn} ${datum(b0.datum)}`,
      text: ["Hallo zusammen", "", satz, "", ...zeilen.map((z: any) => `- ${z.menge}${z.einheit ? " " + z.einheit : ""} × ${z.name}: CHF ${chf(z.betrag)}`), `Total Warenwert: CHF ${chf(total)}`, kosten, b0.text ? `Bemerkung: ${b0.text}` : "", "", "Die Quittung mit Foto ist als PDF angehängt.", `Teambudget in der App: ${appLink(origin)}`, "", "Sportliche Grüsse", ab].join("\n"),
      html: rahmen(`<p>Hallo zusammen</p><p>${esc(satz)}</p>
        <table style="border-collapse:collapse;font-size:14px;min-width:320px"><tr><th style="text-align:left;padding:4px 10px 4px 0;border-bottom:1px solid #ccc">Artikel</th><th style="text-align:right;padding:4px 10px;border-bottom:1px solid #ccc">Menge</th><th style="text-align:right;padding:4px 0 4px 10px;border-bottom:1px solid #ccc">CHF</th></tr>
        ${zeilen.map((z: any) => `<tr><td style="padding:3px 10px 3px 0">${esc(z.name)}</td><td style="text-align:right;padding:3px 10px">${z.menge}${z.einheit ? " " + esc(z.einheit) : ""}</td><td style="text-align:right;padding:3px 0 3px 10px">${chf(z.betrag)}</td></tr>`).join("")}
        <tr><td style="padding:6px 10px 3px 0;border-top:2px solid #111"><b>Total Warenwert</b></td><td style="border-top:2px solid #111"></td><td style="text-align:right;padding:6px 0 3px 10px;border-top:2px solid #111"><b>${chf(total)}</b></td></tr></table>
        <p>${esc(kosten)}${b0.text ? `<br>Bemerkung: ${esc(b0.text)}` : ""}</p><p>Die Quittung mit Foto ist als PDF angehängt.</p>${knopf(appLink(origin), "Teambudget ansehen")}`, ab),
      anhaenge: pdf ? [{ filename: `Quittung_Material_${String(b0.datum || "").slice(0, 10)}_${String(tn).replace(/[^A-Za-z0-9]+/g, "_")}.pdf`, content: pdf, encoding: "base64", contentType: "application/pdf" }] : [] };
  } },
  // Defekt melden: an «Betreiber der Anlage» oder «Materialwart». Empfänger nur aus einstellungen.data.einstellungen.defekt (Admin pflegt sie), Foto im Anhang, Absender in Kopie. Max. 20 pro Stunde.
  defekt: { rollen: ["admin", "sportchef", "trainer", "funktionaer", "geschaeftsstelle"], bauen: async ({ db, body, info, verein, ein }) => {
    const ziel = body.ziel === "anlage" || body.ziel === "material" ? body.ziel as "anlage" | "material" : "";
    if (!ziel) throw new Fehler(400, "Bitte wählen, an wen die Meldung geht");
    const g = ein.einstellungen?.defekt?.[ziel] || {}, gname = String(g.name || (ziel === "anlage" ? "Betreiber der Anlage" : "Materialwart FC Frauenfeld"));
    const an = [...new Set((Array.isArray(g.an) ? g.an : []).map((x: any) => String(x?.email || "").trim().toLowerCase()).filter((m: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)))];
    if (!an.length) throw new Fehler(422, `Für «${gname}» ist noch niemand eingetragen (Admin: Einstellungen › Mailversand)`);
    const seit = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await db.from("mail_log").select("zeit", { count: "exact", head: true }).eq("typ", "defekt").eq("von", info.email).gte("zeit", seit);
    if ((count || 0) >= 20) throw new Fehler(429, "Zu viele Meldungen in kurzer Zeit. Bitte später nochmals.");
    const kurz = (v: unknown, n = 200) => String(v ?? "").trim().slice(0, n);
    const material = kurz(body.material, 80) || "Material", ort = kurz(body.ort, 120), text = kurz(body.text, 3000), ab = kurz(body.absender, 80) || info.email;
    let team = "", teamId = ""; if (body.teamId) { const { data: t } = await db.from("teams").select("id,name").eq("id", kurz(body.teamId, 40)).maybeSingle(); team = t?.name || ""; teamId = t?.id || ""; }
    const id = "dk" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const anhaenge: Mail["anhaenge"] = [];
    const bild = String(body.bild || ""), m = bild.match(/^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (bild && !m) throw new Fehler(400, "Foto nicht lesbar");
    if (m) { if (m[3].length > 6_000_000) throw new Fehler(413, "Foto ist zu gross"); anhaenge.push({ filename: `defekt_${new Date().toISOString().slice(0, 10)}.${m[2] === "jpeg" ? "jpg" : m[2]}`, content: m[3], encoding: "base64", contentType: m[1] }); }
    const jetzt = new Date().toLocaleString("de-CH", { timeZone: "Europe/Zurich", dateStyle: "medium", timeStyle: "short" });
    const zeilen: [string, string][] = [["Was", material], ["Wo", ort || "–"], ["Team", team || "–"], ["Gemeldet", `${jetzt} von ${ab}`]];
    // Nach dem Versand in die Liste «Defekte» eintragen, Foto in den Bucket belege. Fehlt die Tabelle noch, geht die Mail trotzdem.
    const nachher = async (fehler?: string) => { try {
      let foto: string | null = null;
      if (m) { const pfad = `DEFEKT/${teamId || "ALLG"}/dk_${id}.${m[2] === "jpeg" ? "jpg" : m[2]}`, bytes = Uint8Array.from(atob(m[3]), (c) => c.charCodeAt(0));
        const { error } = await db.storage.from("belege").upload(pfad, bytes, { contentType: m[1] }); if (!error) foto = pfad; }
      const { error } = await db.from("defekte").insert({ id, von: info.email, vonName: ab, personId: info.personId || null, material, teamId: teamId || null, ort: ort || null, text: text || null, ziel, foto, notiz: fehler ? ("Mail nicht gesendet: " + fehler).slice(0, 300) : null });
      if (error) console.error("defekte:", error.message); return !error;
    } catch (e) { console.error("defekte:", (e as Error).message); return false; } };
    return { an: an.join(", "), cc: info.email, ref: id, anhaenge, nachher, auchBeiFehler: true, betreff: `Defekt gemeldet: ${material}${ort ? " · " + ort : ""}`,
      text: ["Guten Tag", "", `${ab} hat in der App FCF Staff einen Defekt gemeldet.`, "", ...zeilen.map(([k, v]) => `${k}: ${v}`), text ? `Beschreibung: ${text}` : "", m ? "Das Foto ist angehängt." : "Kein Foto.", "", `Rückfragen bitte direkt an ${ab} (Antworten geht an ${info.email}).`, "", "Sportliche Grüsse", `${ab}, ${verein}`].join("\n"),
      html: rahmen(`<p>Guten Tag</p><p>${esc(ab)} hat in der App FCF Staff einen Defekt gemeldet.</p>
        <table style="border-collapse:collapse;font-size:14px">${zeilen.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#555">${esc(k)}</td><td style="padding:3px 0"><b>${esc(v)}</b></td></tr>`).join("")}</table>
        ${text ? `<div style="border-left:3px solid #d61f2c;padding:6px 12px;margin:12px 0;white-space:pre-wrap">${esc(text)}</div>` : ""}<p>${m ? "Das Foto ist angehängt." : "Es wurde kein Foto mitgeschickt."}</p>
        <p style="color:#555">Rückfragen bitte direkt an ${esc(ab)}: «Antworten» geht an ${esc(info.email)}.</p>`, `${ab}, ${verein}`) };
  } },
  // Defekt erledigt oder verworfen: Info an die Person, die ihn gemeldet hat. Leitung und Materialchef, Text von ihnen.
  defekt_erledigt: { rollen: ["admin", "sportchef", "trainer", "funktionaer", "geschaeftsstelle"], bauen: async ({ db, body, info, verein }) => {
    if (!LEITUNG.includes(info.rolle) && info.rolle !== "geschaeftsstelle") {
      const { data: mz } = await db.from("zuordnungen").select("personId").eq("teamId", "MATERIAL").eq("personId", info.personId || "-").limit(1);
      if (!mz?.length) throw new Fehler(403, "Nur Sportleitung und Materialchef");
    }
    const id = String(body.id || ""); const { data: d, error } = await db.from("defekte").select("*").eq("id", id).maybeSingle();
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!d) throw new Fehler(404, "Meldung nicht gefunden");
    if (!["erledigt", "verworfen"].includes(d.status)) throw new Fehler(409, "Meldung ist noch nicht abgeschlossen");
    const an = String(d.von || "").trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(an)) throw new Fehler(422, "Keine E-Mail der meldenden Person");
    const nachricht = String(body.text || "").trim().slice(0, 3000), ab = String(body.absender || info.email).slice(0, 120);
    const vorname = String(d.vonName || "").split(" ")[0], erl = d.status === "erledigt";
    const wo = [d.ort, d.teamId ? (await db.from("teams").select("name").eq("id", d.teamId).maybeSingle()).data?.name : ""].filter(Boolean).join(", ");
    const satz = `Deine Meldung vom ${new Date(d.erstellt).toLocaleDateString("de-CH", { timeZone: "Europe/Zurich" })}: «${d.material}»${wo ? ` (${wo})` : ""} ${erl ? "ist erledigt" : "wurde abgeschlossen, ohne dass etwas zu reparieren war"}.`;
    return { an, ref: id, betreff: `${erl ? "Erledigt" : "Abgeschlossen"}: ${d.material}${d.ort ? " · " + d.ort : ""}`,
      text: [`Hallo ${vorname}`.trim(), "", satz, nachricht ? "" : null, nachricht || null, "", "Danke fürs Melden!", "", "Sportliche Grüsse", ab].filter((x) => x !== null).join("\n"),
      html: rahmen(`<p>Hallo ${esc(vorname)}</p><p>${esc(satz)}</p>${nachricht ? `<div style="border-left:3px solid #d61f2c;padding:6px 12px;white-space:pre-wrap">${esc(nachricht)}</div>` : ""}<p>Danke fürs Melden!</p>`, ab),
      nachher: async () => { await db.from("defekte").update({ infoGesendet: new Date().toISOString() }).eq("id", id); } };
  } },
  // Training abmelden: an die Gruppe «Anlage» aus einstellungen.data.einstellungen.defekt.anlage (dieselbe Liste wie bei Defekten), Absender in Kopie. Max. 30 pro Stunde.
  training_abmeldung: { rollen: ["admin", "sportchef", "trainer", "funktionaer", "geschaeftsstelle"], bauen: async ({ db, body, info, verein, ein }) => {
    const g = ein.einstellungen?.defekt?.anlage || {}, gname = String(g.name || "Betreiber der Anlage");
    const an = [...new Set((Array.isArray(g.an) ? g.an : []).map((x: any) => String(x?.email || "").trim().toLowerCase()).filter((m: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)))];
    if (!an.length) throw new Fehler(422, `Für «${gname}» ist noch niemand eingetragen (Admin: Einstellungen › Mailversand)`);
    const kurz = (v: unknown, n = 200) => String(v ?? "").trim().slice(0, n);
    const tid = kurz(body.teamId, 40), tag = kurz(body.datum, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || isNaN(Date.parse(tag + "T12:00:00Z"))) throw new Fehler(400, "Datum fehlt");
    const { data: t } = await db.from("teams").select("id,name").eq("id", tid).maybeSingle(); if (!t) throw new Fehler(400, "Team fehlt");
    if (!LEITUNG.includes(info.rolle) && info.rolle !== "geschaeftsstelle") {
      const { data: z } = await db.from("zuordnungen").select("personId").eq("teamId", t.id).eq("personId", info.personId || "-").limit(1);
      if (!z?.length) throw new Fehler(403, "Du kannst nur Trainings deiner Teams abmelden");
    }
    const seit = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await db.from("mail_log").select("zeit", { count: "exact", head: true }).eq("typ", "training_abmeldung").eq("von", info.email).gte("zeit", seit);
    if ((count || 0) >= 30) throw new Fehler(429, "Zu viele Abmeldungen in kurzer Zeit. Bitte später nochmals.");
    const datumLang = new Date(tag + "T12:00:00Z").toLocaleDateString("de-CH", { timeZone: "Europe/Zurich", weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const zeit = kurz(body.zeit, 60), platz = kurz(body.platz, 100), grund = kurz(body.grund, 80), text = kurz(body.text, 1000), ab = kurz(body.absender, 80) || info.email;
    const zeilen: [string, string][] = [["Team", t.name], ["Datum", datumLang], ["Zeit", zeit || "–"], ["Platz", platz || "–"], ["Grund", grund || "–"], ["Abgemeldet von", ab]];
    return { an: an.join(", "), cc: info.email, ref: `${t.id}-${tag}`, betreff: `Training abgemeldet: ${t.name} am ${datum(tag)}${zeit ? " " + zeit : ""}`,
      text: ["Guten Tag", "", `Das Training von ${t.name} am ${datumLang} fällt aus.`, "", ...zeilen.map(([k, v]) => `${k}: ${v}`), text ? `Bemerkung: ${text}` : "", "", `Rückfragen bitte direkt an ${ab} (Antworten geht an ${info.email}).`, "", "Sportliche Grüsse", `${ab}, ${verein}`].join("\n"),
      html: rahmen(`<p>Guten Tag</p><p>Das Training von <b>${esc(t.name)}</b> am <b>${esc(datumLang)}</b> fällt aus.</p>
        <table style="border-collapse:collapse;font-size:14px">${zeilen.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#555">${esc(k)}</td><td style="padding:3px 0"><b>${esc(v)}</b></td></tr>`).join("")}</table>
        ${text ? `<div style="border-left:3px solid #d61f2c;padding:6px 12px;margin:12px 0;white-space:pre-wrap">${esc(text)}</div>` : ""}
        <p style="color:#555">Rückfragen bitte direkt an ${esc(ab)}: «Antworten» geht an ${esc(info.email)}.</p>`, `${ab}, ${verein}`) };
  } },
  // Buchung (Testspiel auf dem Kunstrasen oder Vereinsbus): Anfrage an Spiko oder Busverwaltung, Entscheid an die anfragende Person, Absage an alle Betroffenen.
  // Der Stand kommt immer aus der Datenbank, die Mail geht pro Buchung und Stand nur einmal raus.
  buchung: { rollen: ["admin", "sportchef", "vorstand", "trainer", "funktionaer", "geschaeftsstelle"], bauen: async ({ db, body, info, verein, ein, origin }) => {
    const { data: b, error } = await db.from("buchungen").select("*").eq("id", String(body.id || "")).maybeSingle();
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!b || b.art === "sperre") throw new Fehler(404, "Buchung nicht gefunden");
    const ich = info.email.toLowerCase(), bus = b.art === "bus", offen = b.status === "angefragt";
    if ((offen ? b.vonMail : b.entschiedenVon) !== ich) throw new Fehler(403, "Diese Mail verschickt nur, wer die Buchung bearbeitet hat");
    const ref = `${b.id}-${b.status}`; if (await schonGesendet(db, "buchung", ref)) return { skip: "schon gesendet", an: "", betreff: "", text: "", html: "" };
    const zentrale = String(ein.einstellungen?.buchung?.[bus ? "bus" : "spiko"] || (bus ? "bus@fcf.ch" : "spiko@fcf.ch"));
    let an = offen || !b.vonMail ? zentrale : b.vonMail;
    if (b.status === "abgesagt") { // alle Betroffenen: Team der laufenden Saison, Fahrer/in, anfragende Person, Spiko oder Busverwaltung; ohne die Person, die löscht
      const [j, m] = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Zurich" }).split("-").map(Number), s = m >= 7 ? j : j - 1;
      const { data: zs } = await db.from("zuordnungen").select("personId").eq("saisonId", `${s}-${String(s + 1).slice(2)}`).eq("teamId", b.teamId || "-");
      const ids = [...new Set([...(zs || []).map((z: any) => z.personId), b.fahrerId, b.personId].filter(Boolean))];
      const { data: be } = ids.length ? await db.from("benutzer").select("email").in("personId", ids).eq("aktiv", true) : { data: [] };
      an = [...new Set([zentrale, b.vonMail, ...(be || []).map((x: any) => x.email)].map((x) => String(x || "").trim().toLowerCase()).filter((x) => x && x !== ich))].join(", ") || zentrale;
    }
    const [{ data: t }, { data: p }, { data: f }] = await Promise.all([db.from("teams").select("name").eq("id", b.teamId || "-").maybeSingle(),
      db.from("personen").select("vorname,nachname").eq("id", b.personId || "-").maybeSingle(), db.from("personen").select("vorname,nachname").eq("id", b.fahrerId || "-").maybeSingle()]);
    const nm = (x: any) => x ? `${x.vorname || ""} ${x.nachname || ""}`.trim() : "", team = t?.name || b.titel || "FC Frauenfeld";
    const dt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleString("de-CH", { timeZone: "Europe/Zurich", ...o });
    const tag = (d: string) => dt(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), uhr = (d: string) => dt(d, { hour: "2-digit", minute: "2-digit" });
    const kurz = dt(b.von, { day: "2-digit", month: "2-digit", year: "numeric" }), wagen = b.objekt === "vw" ? "VW" : "Ford", ab = String(body.absender || "").trim().slice(0, 80) || info.email;
    const was = bus ? `Bus ${wagen}` : "Testspiel", kosten = b.kosten == null ? "auf Anfrage" : +b.kosten ? `CHF ${b.kosten}` : "gratis";
    const zeilen = ([["Team", team], ...(bus
      ? [["Bus", wagen], ["Abfahrt", `${tag(b.von)}, ${uhr(b.von)}`], ["Rückgabe", `${tag(b.bis)}, ${uhr(b.bis)}`], ["Gegner oder Zweck", b.gegner], ["Ort", b.ort], ["Spielzeit", String(b.spielzeit || "").slice(0, 5)], ["Fahrer/in", nm(f) || b.fahrerText], ["Kosten", kosten]]
      : [["Gegner", b.gegner], ["Datum", tag(b.von)], ["Anspiel", uhr(b.von)], ["Platz", "Kunstrasen, Kleine Allmend"], ["Verband", b.status !== "bestaetigt" || b.verband == null ? "" : b.verband ? "ja, im Club Corner eingetragen" : "nein, nur intern"], ["Kontakt Gegner", offen || b.status === "abgesagt" ? b.kontakt : ""]]),
      ["Angefragt von", offen ? nm(p) || b.vonMail : ""], ["Bemerkung", b.bemerkung], ["Grund", b.grund]] as [string, string][]).filter(([, v]) => v);
    const [titel, satz, tun] = offen ? [`Anfrage ${was}`, `${team} fragt an: ${was} am ${kurz}.`, bus ? "Bitte in der App bestätigen oder ablehnen." : "Bitte Spiel prüfen, bei Bedarf im Club Corner eintragen und danach in der App bestätigen oder ablehnen."]
      : b.status === "bestaetigt" ? [`Bestätigt: ${was}`, `Deine Anfrage ist bestätigt.`, bus ? "Kannst du nicht fahren? Dann lösche die Fahrt bitte in der App." : "Fällt das Spiel aus? Dann lösche es bitte in der App, damit der Platz wieder frei wird."]
      : b.status === "abgelehnt" ? [`Abgelehnt: ${was}`, "Deine Anfrage konnte leider nicht bestätigt werden.", "In der App siehst du, was noch frei ist."]
      : [`Abgesagt: ${was}`, `${was} am ${kurz} ist abgesagt.`, bus ? "Der Bus ist in dieser Zeit wieder frei." : "Der Platz ist wieder frei. Team: Bitte den Gegner informieren. Spiko: Bitte das Spiel auch im Club Corner absagen, falls es dort eingetragen ist."];
    const link = `${appLink(origin)}?v=buchungen`, z8 = (d: string) => new Date(d).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", ie = (v: string) => v.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, " ");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FCF Staff//Buchungen//DE", "BEGIN:VEVENT", `UID:${b.id}@fcf-staff`, `DTSTAMP:${z8(new Date().toISOString())}`, `DTSTART:${z8(b.von)}`, `DTEND:${z8(b.bis)}`,
      `SUMMARY:${ie(bus ? `Vereinsbus ${wagen}: ${[b.gegner, b.ort].filter(Boolean).join(", ")}` : `Testspiel ${team} gegen ${b.gegner}`)}`, ...(bus ? (b.ort ? [`LOCATION:${ie(b.ort)}`] : []) : ["LOCATION:Kunstrasen\\, Kleine Allmend\\, Frauenfeld"]), "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
    return { an, ref, betreff: `${titel} ${team} am ${kurz}`,
      anhaenge: b.status === "bestaetigt" ? [{ filename: "termin.ics", content: btoa(String.fromCharCode(...new TextEncoder().encode(ics))), encoding: "base64", contentType: "text/calendar; charset=utf-8" }] : [],
      text: ["Guten Tag", "", satz, "", ...zeilen.map(([k, v]) => `${k}: ${v}`), "", tun, link, "", "Sportliche Grüsse", `${ab}, ${verein}`].join("\n"),
      html: rahmen(`<p>Guten Tag</p><p>${esc(satz)}</p>
        <table style="border-collapse:collapse;font-size:14px">${zeilen.map(([k, v]) => `<tr><td style="padding:3px 14px 3px 0;color:#555">${esc(k)}</td><td style="padding:3px 0"><b>${esc(v)}</b></td></tr>`).join("")}</table>
        <p>${esc(tun)}</p>${knopf(link, "Buchung in der App öffnen")}`, `${ab}, ${verein}`) };
  } },
  // Mitglieder-Anmeldung: Rückfrage oder Begrüssung an die angemeldete Person (und Kontaktperson bei unter 18). Admin und Geschäftsstelle, Text von ihnen.
  anmeldung: { rollen: ["admin", "geschaeftsstelle"], bauen: async ({ db, body, info, verein }) => {
    const id = String(body.id || ""), art = body.art === "willkommen" ? "willkommen" : "rueckfrage";
    const { data: a, error } = await db.from("anmeldungen").select("id,vorname,nachname,email,daten").eq("id", id).maybeSingle();
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!a) throw new Fehler(404, "Anmeldung nicht gefunden");
    const text = String(body.text || "").trim().slice(0, 5000); if (text.length < 3) throw new Fehler(400, "Bitte einen Text schreiben");
    const k = a.daten?.kontakt || {}, kind = (a.daten?.alter ?? 99) < 18 || a.daten?.ausgefuelltVon === "eltern";
    const an = [...new Set([a.email, kind ? k.email : ""].map((x: string) => String(x || "").trim().toLowerCase()).filter(Boolean))];
    if (!an.length) throw new Fehler(422, "Keine E-Mail in der Anmeldung");
    const name = `${a.vorname} ${a.nachname}`, ab = String(body.absender || info.email);
    const betreff = String(body.betreff || "").trim().slice(0, 150) || (art === "willkommen" ? `Willkommen beim ${verein}` : `Anmeldung ${name}: Rückfrage`);
    return { an: an.join(", "), ref: `${id}-${art}`, betreff, text: [text, "", "Sportliche Grüsse", ab].join("\n"),
      html: rahmen(`<div style="white-space:pre-wrap">${esc(text)}</div>`, ab) };
  } },

  // Funktionsvereinbarung an die Person, nach der Freigabe durch den Vorstand (setzt den Status auf «versandt»), später als Erinnerung.
  vereinbarung: { rollen: ["admin", "geschaeftsstelle", "sportchef", "vorstand"], bauen: async ({ db, body, origin, info }) => {
    const id = String(body.id || ""); if (!id) throw new Fehler(400, "Vereinbarung fehlt");
    const { data: v, error } = await db.from("vereinbarungen").select("*").eq("id", id).maybeSingle();
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!v) throw new Fehler(404, "Vereinbarung nicht gefunden");
    if (!["freigegeben", "versandt"].includes(v.status)) throw new Fehler(409, "Versenden geht erst nach der Freigabe durch den Vorstand");
    const erinnerung = v.status === "versandt", heute = `${id}-erinnerung-${new Date().toISOString().slice(0, 10)}`;
    if (erinnerung && await schonGesendet(db, "vereinbarung", heute)) return { skip: "heute schon erinnert" } as Mail;
    const [t, sn] = await Promise.all([emailVon(db, v.personId), saisonName(db, v.saisonId)]);
    const ab = String(body.absender || info.email).slice(0, 80);
    const fkt = (Array.isArray(v.positionen) ? v.positionen : []).map((p: any) => `${p.funktion || p.funktionId || ""}${p.team ? " · " + p.team : ""}`).filter(Boolean).join(", ");
    const satz = erinnerung ? `Kurze Erinnerung: Deine Funktionsvereinbarung für die ${sn} wartet noch auf deine Bestätigung.`
      : `Deine Funktionsvereinbarung für die ${sn} ist bereit${fkt ? ` (${fkt})` : ""}.`;
    const tun = "Bitte lies sie in der App unter «Meine Entschädigung › Dokumente» durch und tippe auf «Einverstanden». Stimmt etwas nicht, tippe auf «Frage melden».";
    return { an: t.an, personId: v.personId, ref: erinnerung ? heute : id,
      betreff: `${erinnerung ? "Erinnerung: " : ""}Deine Funktionsvereinbarung ${sn}`,
      text: [`Hallo ${t.vorname}`, "", satz, tun, "", appLink(origin), "", `Nr. ${v.nr}, Version ${v.version}`, "", "Sportliche Grüsse", ab].join("\n"),
      html: rahmen(`<p>Hallo ${esc(t.vorname)}</p><p>${esc(satz)}</p><p>${esc(tun)}</p>${knopf(appLink(origin), "Dokumente öffnen")}<p style="font-size:12px;color:#666">Nr. ${esc(v.nr)}, Version ${esc(v.version)}</p>`, ab),
      nachher: async () => {
        if (erinnerung) return;
        const { error: e } = await db.from("vereinbarungen").update({ status: "versandt", versandtAm: new Date().toISOString() }).eq("id", id).eq("status", "freigegeben");
        if (e) throw new Fehler(500, "Mail verschickt, Status nicht gespeichert: " + e.message);
      } };
  } },

  // Frage der Person zu ihrer Vereinbarung an den zuständigen Bereich (Einstellungen › Zuständigkeit der Teams), sonst an die Admins.
  vereinbarung_frage: { rollen: ["admin", "geschaeftsstelle", "sportchef", "vorstand", "trainer", "funktionaer"], bauen: async ({ db, body, info, ein, origin }) => {
    const id = String(body.id || ""); if (!id) throw new Fehler(400, "Vereinbarung fehlt");
    const { data: v, error } = await db.from("vereinbarungen").select("*").eq("id", id).maybeSingle();
    if (error) throw new Fehler(500, "Datenbank: " + error.message);
    if (!v || !info.personId || v.personId !== info.personId) throw new Fehler(404, "Vereinbarung nicht gefunden");
    if (v.status !== "frage") throw new Fehler(409, "Keine offene Frage");
    const zu = ein.einstellungen?.zustaendig || {};
    const pos = Array.isArray(v.positionen) ? v.positionen : [];
    const pids = [...new Set(pos.map((p: any) => zu[p.teamId]).filter((x: any) => x && x !== "GV"))] as string[];
    let an = [...new Set((await Promise.all(pids.map((pid) => emailVon(db, pid).then((x) => x.an.toLowerCase()).catch(() => "")))).filter(Boolean))];
    if (!an.length) { const { data: ad } = await db.from("benutzer").select("email").eq("rolle", "admin").eq("aktiv", true); an = [...new Set((ad || []).map((b: any) => String(b.email).toLowerCase()))]; }
    if (!an.length) throw new Fehler(422, "Niemand für die Antwort hinterlegt");
    const [ich, sn] = await Promise.all([emailVon(db, v.personId).catch(() => ({ an: info.email, vorname: "", name: info.email })), saisonName(db, v.saisonId)]);
    const satz = `${ich.name} hat eine Frage zur Funktionsvereinbarung ${v.nr} (${sn}, Version ${v.version}):`;
    const tun = "In der App unter Saison planen › Vereinbarungen auf «Klären» tippen: antworten oder eine neue Version erstellen.";
    return { an: an.join(", "), ref: `${id}-frage`, betreff: `Frage zur Vereinbarung: ${ich.name}`,
      text: ["Hallo", "", satz, "", String(v.frage || ""), "", tun, appLink(origin), "", "Sportliche Grüsse", ich.name].join("\n"),
      html: rahmen(`<p>Hallo</p><p>${esc(satz)}</p><blockquote style="border-left:3px solid #d61f2c;margin:0;padding:4px 12px;white-space:pre-wrap">${esc(v.frage)}</blockquote><p>${esc(tun)}</p>${knopf(appLink(origin), "Zur App")}`, ich.name) };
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
    mail = await T.bauen({ db, info, body, verein, ein, origin: appBasis(req) });
    if (mail.skip) { const grund = mail.skip; mail = null; return antwort(200, { ok: true, uebersprungen: grund }); }
    const tr = nodemailer.createTransport({ host: Deno.env.get("SMTP_HOST") || "smtp.gmail.com", port: +(Deno.env.get("SMTP_PORT") || 465), secure: (Deno.env.get("SMTP_PORT") || "465") === "465", auth: { user, pass } });
    try { await tr.sendMail({ from: `"${Deno.env.get("SMTP_NAME") || verein}" <${user}>`, to: mail.an, cc: mail.cc || undefined, replyTo: info.email, subject: mail.betreff, text: mail.text, html: mail.html, attachments: mail.anhaenge || [] }); }
    catch (err) { const m = String((err as Error)?.message || err);
      const limit = /limit|quota|4\.7\.0|5\.4\.5|too many/i.test(m);
      const text = /534|535|Invalid login|Username and Password/i.test(m) ? "Gmail lehnt die Anmeldung ab: Im Secret SMTP_PASS muss ein Gmail-App-Passwort stehen (nicht das normale Passwort)."
        : limit ? "Gmail-Tageslimit erreicht, die Mail wurde nicht verschickt. Bitte später nochmals versuchen." : "Mailserver: " + m;
      let gespeichert = false;
      if (mail.auchBeiFehler) { try { gespeichert = (await mail.nachher?.(text)) === true; } catch (_) { /* Mailfehler bleibt die Hauptmeldung */ } }
      throw new Fehler(502, text, gespeichert ? { gespeichert: true } : {}); }
    await mail.nachher?.();
    await db.from("mail_log").insert({ typ, an: mail.an, cc: mail.cc || null, personId: mail.personId || null, betreff: mail.betreff, von: info.email, ok: true, ref: mail.ref || null });
    const still = ["feedback", "material_abgabe", "defekt", "defekt_erledigt", "training_abmeldung", "buchung"].includes(typ);
    return antwort(200, { ok: true, an: mail.personId || still ? undefined : mail.an, cc: still ? "" : mail.cc || "", anzahl: mail.an.split(",").filter(Boolean).length });
  } catch (err) {
    const f = err instanceof Fehler ? err : new Fehler(500, String((err as Error)?.message || err));
    if (info?.rolle) await db.from("mail_log").insert({ typ, an: mail?.an || null, cc: mail?.cc || null, personId: mail?.personId || null, betreff: mail?.betreff || null, von: info.email, ok: false, fehler: f.message, ref: mail?.ref || null });
    return antwort(f.status, { error: f.message, ...f.extra });
  }
});
