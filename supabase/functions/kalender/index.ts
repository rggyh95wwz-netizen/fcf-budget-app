// Kalender-Link pro Team (iCalendar) für Sportmember, Handy oder Outlook: bestätigte Testspiele als «Platzreservation Kunstrasen».
// Adresse: https://<projekt>.supabase.co/functions/v1/kalender?team=C1 . Öffentlich (verify_jwt = false), liefert keine Personen (Funktion kalender_web).
const z = (d: string) => new Date(d).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
const t = (v: unknown) => String(v ?? "").replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, " ");
// iCalendar: Zeilen höchstens 75 Bytes, danach umbrechen mit Leerzeichen
function falten(zeile: string) {
  const out: string[] = []; let akt = "", n = 0;
  for (const c of zeile) { const l = new TextEncoder().encode(c).length; if (n + l > 73) { out.push(akt); akt = " "; n = 1; } akt += c; n += l; }
  return [...out, akt].join("\r\n");
}
Deno.serve(async (req) => {
  const team = new URL(req.url).searchParams.get("team") || "";
  if (!["GET", "HEAD"].includes(req.method) || !/^[\w-]{1,20}$/.test(team)) return new Response("Team fehlt", { status: 400 });
  const key = Deno.env.get("SUPABASE_ANON_KEY")!;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/kalender_web`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ team }) });
  if (!r.ok) return new Response("Kalender nicht verfügbar", { status: 502 });
  const d = await r.json(); if (!d) return new Response("Team nicht gefunden", { status: 404 });
  const zeilen = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FCF Staff//Platzreservation//DE", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${t("Platzreservationen " + d.team)}`, "X-WR-TIMEZONE:Europe/Zurich",
    ...d.spiele.flatMap((s: Record<string, any>) => ["BEGIN:VEVENT", `UID:${s.id}@fcf-staff`, `DTSTAMP:${z(s.stand)}`, `DTSTART:${z(s.von)}`, `DTEND:${z(s.bis)}`,
      `SUMMARY:${t(`Platzreservation Kunstrasen: Testspiel gegen ${s.gegner || "offen"}`)}`, "LOCATION:Kunstrasen\\, Kleine Allmend\\, Frauenfeld",
      `DESCRIPTION:${t(s.verband == null ? "Reservation des Platzes." : s.verband ? "Reservation des Platzes. Das Spiel ist im Club Corner eingetragen und steht darum auch im Verbandskalender." : "Reservation des Platzes. Internes Testspiel, nicht über den Verband.")}`, "END:VEVENT"]), "END:VCALENDAR", ""];
  return new Response(zeilen.map(falten).join("\r\n"), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "public, max-age=900", "Content-Disposition": `inline; filename="platzreservation-${team}.ics"` } });
});
