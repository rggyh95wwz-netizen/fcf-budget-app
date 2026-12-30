// Regeln der Function «training», ohne Netz und Datenbank (läuft darum auch in Node).
export type Antwort = "ja" | "nein" | "frei" | "offen";
export type Person = { smId: number; name: string; antwort: Antwort; staff: boolean; am: string; grund: string };
export type Training = { id: number; start: string; ende: string; name: string; ort: string; weitere: number; personen: Person[] };

const TRAINING = 2;   // event_type_id «Training» in Sportmember
const STAFF = ["2", "3", "6", "null"];   // Trainer, Assistenz, Teamleitung, Admin
const CODE: Record<number, Antwort> = { 1: "ja", 2: "nein", 3: "frei", 4: "ja", 5: "offen" };
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };
const ohneHtml = (v: unknown) => txt(v).replace(/<[^>]*>/g, " ").replace(/&(#?\w+);/g, (m, k) => ENT[k] ?? m).replace(/\s+/g, " ").trim().slice(0, 200);

/** Geltende Saison: nach Datum, sobald dort ein Team zugeordnet ist, sonst die laufende (gleich wie tmSid() in der App und zuordnungsSaison() in abgleich) */
export function saison(teamMap: Record<string, any> | undefined, saisons: { id: string; status: string }[], teams: string[], d: Date) {
  const j = d.getFullYear() - (d.getMonth() < 6 ? 1 : 0), heute = `${j}-${String(j + 1).slice(2)}`;
  const belegt = ["cc", "sm"].some((k) => Object.values(teamMap?.[heute]?.[k] || {}).some((v) => teams.includes(String(v))));
  return saisons.some((s) => s.id === heute) && belegt ? heute : saisons.find((s) => s.status === "laufend")?.id || "";
}

/** Nur Trainings, pro Person eine Antwort. Sportmember nennt höchstens 20 Personen ohne Antwort, der Rest kommt aus der Mitgliederliste, wenn die Zahl aufgeht. */
export function trainings(termine: any[], mitglieder: any[]): Training[] {
  const rolle = new Map<number, string>(mitglieder.map((m) => [m.id, String(m.role ?? null)]));
  return termine.filter((a) => a.event_type_id === TRAINING && a.registration_type !== 5 && a.starttime).map((a) => {
    const staff = (id: number) => rolle.has(id) && STAFF.includes(rolle.get(id)!), pers = new Map<number, Person>();
    const grund = (id: number) => ohneHtml((a.comments || []).find((c: any) => c.user_id === id)?.comment);
    for (const u of [...(a.activities_users || []), ...(a.activities_coaches || [])]) {
      const w = CODE[u.status_code] || "offen", nein = w === "nein";
      pers.set(u.user_id, { smId: u.user_id, name: txt(u.name), antwort: w, staff: staff(u.user_id), am: nein ? txt(u.updated_at) : "", grund: nein ? grund(u.user_id) : "" });
    }
    let offen: { id: number; name: string }[] = (a.no_rsvp || []).filter((u: any) => !pers.has(u.id)), weitere = 0;
    if (offen.length >= 20 && a.no_rsvp_count > offen.length) {
      const rest = mitglieder.filter((m) => !pers.has(m.id)).map((m) => ({ id: m.id, name: `${txt(m.firstname)} ${txt(m.lastname)}`.trim() }));
      if (rest.length === a.no_rsvp_count) offen = rest; else weitere = a.no_rsvp_count - offen.length;
    }
    for (const u of offen) pers.set(u.id, { smId: u.id, name: txt(u.name), antwort: "offen", staff: staff(u.id), am: "", grund: "" });
    return { id: a.id, start: a.starttime, ende: txt(a.endtime), name: txt(a.name), ort: txt(a.place), weitere, personen: [...pers.values()].sort((x, y) => x.name.localeCompare(y.name, "de")) };
  });
}
