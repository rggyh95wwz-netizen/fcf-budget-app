// Vergleich Club Corner / FCF Staff mit Sportmember, ohne Datenbank und Netz (mit Node testbar).
// Gleiche Regeln wie tsAbgleich() und tsTrainer() in index.html: Änderungen immer an beiden Orten.
export type Mitglied = { ccId: string; nachname: string; vorname: string; geburtstag: string; spieler: boolean; trainer: boolean; funktionaer: boolean; appTeams: string[] | null; smTeams: string[] | null; smId: number | null };
export type SmPerson = { smId: number; vorname: string; nachname: string; geburtstag: string; mitgliedNr: string };
export type Mitgliedschaft = { smId: number; smTeamId: string; rolle: string };
export type Staff = { id: string; vorname: string; nachname: string; geburtsdatum: string; ccId: string; teamId: string; aushilfe?: boolean };
export type Team = { id: string; name: string; kategorie: string };
export type Anmeldung = { id: string; ccNr: string | null; vorname?: string; nachname?: string; geburtsdatum?: string | null; status?: string; transfer?: string | null };
export type Eintrag = { art: string; name: string; nr?: string; hinweis?: string; smId?: number; faellig?: boolean };
export type TeamErgebnis = { id: string; name: string; hinweis?: string; punkte: Eintrag[] };
export type Eingabe = { mitglieder: Mitglied[]; personen: SmPerson[]; mitgliedschaften: Mitgliedschaft[]; staff: Staff[]; teams: Team[]; anmeldungen: Anmeldung[];
  teamMap: Record<string, string>; teamSysteme: Record<string, { sm?: boolean; cc?: boolean; ccVerein?: string }>; verschieden?: string[]; schnuppert?: Record<string, { seit: string }>; transfer?: Record<string, unknown>; gruppe?: Record<string, unknown>; anderswo?: Record<string, unknown>; fenster?: { von?: string; bis?: string }; heute?: string };

const STAFF = ["trainer", "assistenz", "teamleiter"];
export const norm = (s: unknown) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
export const datum = (v: unknown) => {
  const s = String(v || "").trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
};
const key = (p: { nachname: string; vorname: string }) => norm(p.nachname) + "|" + norm(p.vorname);
const nummer = (p: SmPerson) => String(p.mitgliedNr || "").trim();
const voll = (p: { nachname: string; vorname: string }) => `${p.nachname} ${p.vorname}`.trim();
const vorlaeufig = (p: SmPerson) => /^N-/i.test(nummer(p));
const AHV = /^756[.\s]?\d/;
/* AHV-Nummern stehen in Sportmember teils im Feld Mitgliedsnummer: nie speichern */
const nrOk = (p: SmPerson) => AHV.test(nummer(p)) ? { hinweis: "AHV-Nummer im Feld Mitgliedsnummer, bitte löschen" } : { nr: nummer(p) };
/* Saison nach Datum, ab 1. Juli die neue */
export const saisonId = (d: Date) => { const j = d.getFullYear() - (d.getMonth() < 6 ? 1 : 0); return `${j}-${String(j + 1).slice(2)}`; };
/** Welche Team-Zuordnung gilt: die Saison nach Datum, sobald dort ein Team zugeordnet ist, sonst die laufende (gleich wie tmSid() in index.html) */
export function zuordnungsSaison(teamMap: Record<string, any> | undefined, saisons: { id: string; status: string }[], teams: string[], heute: string) {
  const belegt = ["cc", "sm"].some((k) => Object.values(teamMap?.[heute]?.[k] || {}).some((v) => teams.includes(String(v))));
  return saisons.some((s) => s.id === heute) && belegt ? heute : saisons.find((s) => s.status === "laufend")?.id || "";
}
const mitSm = (t: Team, sys: Eingabe["teamSysteme"]) => typeof sys[t.id]?.sm === "boolean" ? sys[t.id].sm! : /juniorinnen|frauen|damen|\bFF\d/i.test(`${t.name} ${t.kategorie || ""}`);

/* Wer ist wer: 1. Mitgliedsnummer = PersonID, 2. gemerkte Sportmember-ID, 3. Name und Geburtstag (nur wenn eindeutig).
   Eine fremde PersonID als Mitgliedsnummer schliesst 2 und 3 aus. */
export function verknuepfe(mitglieder: Mitglied[], personen: SmPerson[]) {
  const link = new Map<string, SmPerson>(), frei = new Set(personen), ids = new Set(mitglieder.map((m) => String(m.ccId)));
  const nimm = (m: Mitglied, p?: SmPerson) => { if (p && frei.has(p) && !link.has(m.ccId)) { link.set(m.ccId, p); frei.delete(p); } };
  const nachNr = new Map<string, SmPerson>(); personen.forEach((p) => { if (nummer(p) && !nachNr.has(nummer(p))) nachNr.set(nummer(p), p); });
  mitglieder.forEach((m) => nimm(m, nachNr.get(String(m.ccId))));
  const offen = (p?: SmPerson) => p && !ids.has(nummer(p)) ? p : undefined;
  const nachId = new Map(personen.map((p) => [Number(p.smId), p]));
  mitglieder.forEach((m) => { if (m.smId) nimm(m, offen(nachId.get(Number(m.smId)))); });
  const nachName = new Map<string, SmPerson[]>(); frei.forEach((p) => { if (offen(p)) nachName.set(key(p), [...(nachName.get(key(p)) || []), p]); });
  const gleiche = new Map<string, number>(); mitglieder.forEach((m) => gleiche.set(key(m), (gleiche.get(key(m)) || 0) + 1));
  mitglieder.forEach((m) => {
    if (link.has(m.ccId)) return;
    const g = datum(m.geburtstag), l = (nachName.get(key(m)) || []).filter((p) => frei.has(p)), genau = l.filter((p) => g && datum(p.geburtstag) === g);
    if (genau.length === 1) return nimm(m, genau[0]);
    const ohne = l.filter((p) => !g || !datum(p.geburtstag)); if (!genau.length && ohne.length === 1 && gleiche.get(key(m)) === 1) nimm(m, ohne[0]);
  });
  return link;
}

/* Vermutlich die gleiche Person: ein Vorname und ein Nachname stimmen (zweite Vornamen, Doppelnamen, kleine Schreibfehler),
   oder ein Name und der Geburtstag. Nur ein Vorschlag, bestätigt wird in der App. Gleich wie smAehnlich() in index.html. */
const worte = (...l: string[]) => l.flatMap((x) => String(x || "").split(/[\s-]+/)).map(norm).filter((w) => w.length > 1);
export function aehnlich(m: { vorname: string; nachname: string; geburtstag: string }, p: { vorname: string; nachname: string; geburtstag: string }) {
  const v = worte(m.vorname), n = worte(m.nachname), a = worte(p.vorname, p.nachname), pv = worte(p.vorname);
  const vor = v.find((w) => a.includes(w) || pv.some((x) => w.length > 3 && x.length > 3 && w.slice(0, 4) === x.slice(0, 4))), nach = n.some((w) => w !== vor && a.includes(w));
  return !!(vor && nach) || !!(datum(m.geburtstag) && datum(m.geburtstag) === datum(p.geburtstag) && (vor || nach));
}
export function vermute(mitglieder: Mitglied[], personen: SmPerson[], link: Map<string, SmPerson>, verschieden: string[] = []) {
  const weg = new Set([...link.values()]), ids = new Set(mitglieder.map((m) => String(m.ccId))), frei = personen.filter((p) => !weg.has(p) && !ids.has(nummer(p))), o = new Map<string, SmPerson>();
  for (const m of mitglieder) {
    if (!m.spieler || link.has(m.ccId)) continue;
    const l = frei.filter((p) => !weg.has(p) && !verschieden.includes(`${m.ccId}|${p.smId}`) && aehnlich(m, p)), g = datum(m.geburtstag), p = l.find((q) => g && datum(q.geburtstag) === g) || l[0];
    if (p) { o.set(m.ccId, p); weg.add(p); }
  }
  return o;
}

export function vergleiche(e: Eingabe) {
  const P = new Map(e.personen.map((p) => [p.smId, p])), link = verknuepfe(e.mitglieder, e.personen), nachCc = new Map(e.mitglieder.map((m) => [String(m.ccId), m]));
  const anm = new Map(e.anmeldungen.map((a) => ["N-" + String(a.id).slice(-6).toUpperCase(), a]));
  const appTeam = (id: string) => { const v = e.teamMap[String(id)]; return v && e.teams.some((t) => t.id === v) ? v : ""; };
  const imTeam = new Map<string, Mitgliedschaft[]>(), teamsVon = new Map<number, Set<string>>();
  e.mitgliedschaften.forEach((x) => { const t = appTeam(x.smTeamId); if (!t || !P.has(x.smId)) return; imTeam.set(t, [...(imTeam.get(t) || []), x]); teamsVon.set(x.smId, (teamsVon.get(x.smId) || new Set()).add(t)); });

  const mitTeam = new Set(e.teams.filter((t) => mitSm(t, e.teamSysteme)).map((t) => t.id));
  const vermutet = vermute(e.mitglieder.filter((m) => link.has(m.ccId) || (m.appTeams || []).some((t) => mitTeam.has(t))), e.personen.filter((p) => !nachCc.has(nummer(p))), link, e.verschieden), vermutetSm = new Set([...vermutet.values()].map((p) => p.smId));
  // Im Team, aber dort weder Spieler noch Trainer (gleich wie smExtra() in index.html)
  const mitglied = new Set([...link.values()].map((p) => p.smId)), heute = Date.parse(e.heute || new Date().toISOString().slice(0, 10));
  const faellig = tag(e.heute) >= { ...TRANSFER_FENSTER, ...e.fenster }.von;
  const extra = (p: SmPerson) => {
    if (mitglied.has(p.smId)) return "auch";
    if (e.gruppe?.[String(p.smId)]) return "gruppe";
    if (e.transfer?.[String(p.smId)]) return "transfer";
    if (e.anmeldungen.some((a) => a.nachname && a.status !== "abgelehnt" && aehnlich({ vorname: a.vorname || "", nachname: a.nachname, geburtstag: a.geburtsdatum || "" }, p))) return "angemeldet";
    const seit = e.schnuppert?.[String(p.smId)]?.seit; return seit && (heute - Date.parse(seit)) / 864e5 <= SCHNUPPER_TAGE ? "schnuppert" : "zuviel";
  };
  const teams: TeamErgebnis[] = e.teams.filter((t) => mitSm(t, e.teamSysteme)).map((t) => {
    // Team läuft in Club Corner über einen anderen Verein (Gruppierung): dort ist niemand «zu viel»
    const punkte: Eintrag[] = [], da = imTeam.get(t.id) || [], ohneCc = e.teamSysteme[t.id]?.cc === false;
    if (!Object.values(e.teamMap).includes(t.id)) return { id: t.id, name: t.name, hinweis: "Kein Sportmember-Team zugeordnet", punkte };
    const staff = new Set(da.filter((x) => STAFF.includes(x.rolle)).map((x) => x.smId)), admins = new Set(da.filter((x) => x.rolle === "admin").map((x) => x.smId)), alle = new Set(da.map((x) => x.smId));
    const spieler = new Set([...alle].filter((id) => !staff.has(id) && !admins.has(id)));

    // Spieler: Soll ist Club Corner. Trainer und Funktionäre über 5 Jahre neben dem Team-Median spielen anderswo.
    let soll = e.mitglieder.filter((m) => m.spieler && (m.appTeams || []).includes(t.id));
    const jahr = (m: Mitglied) => +String(m.geburtstag || "").slice(0, 4), jg = soll.filter((m) => !m.trainer && !m.funktionaer).map(jahr).filter(Boolean).sort((a, b) => a - b), med = jg[Math.floor(jg.length / 2)];
    if (med) soll = soll.filter((m) => !(m.trainer || m.funktionaer) || Math.abs(jahr(m) - med) <= 5);
    const spielt = new Set<number>();
    soll.forEach((m) => {
      const p = link.get(m.ccId), q = p ? undefined : vermutet.get(m.ccId);
      if (q) { const g = datum(q.geburtstag); punkte.push({ art: "gleich", name: voll(m), nr: m.ccId, smId: Number(q.smId), hinweis: `in Sportmember «${voll(q)}»${g && g !== datum(m.geburtstag) ? ", Geburtstag verschieden" : ""}${alle.has(q.smId) ? "" : ", nicht in diesem Team"}` }); return; }
      if ((!p || !alle.has(p.smId)) && e.anderswo?.[String(m.ccId)]) { punkte.push({ art: "anderswo", name: voll(m), nr: m.ccId }); return; }
      if (!p || !alle.has(p.smId)) { punkte.push({ art: "neu", name: voll(m), nr: m.ccId, ...(p ? { hinweis: "in Sportmember vorhanden, nicht in diesem Team" } : {}) }); return; }
      spielt.add(p.smId);
      if (nummer(p) !== String(m.ccId)) punkte.push({ art: "nummer", name: voll(m), nr: m.ccId });
    });

    // Trainer: Soll sind die Zuordnungen der Saison in FCF Staff
    const erledigt = new Set<number>(), trainer = e.staff.filter((s) => s.teamId === t.id), pers = new Map(trainer.filter((s) => !s.aushilfe).map((s) => [s.id, s]));
    const kand = [...staff, ...admins, ...spieler].map((id) => P.get(id)!);
    const finde = (s: Staff) => {
      const nr = String(s.ccId || "").trim(), m = nr ? nachCc.get(nr) : undefined;
      const p = (m && link.get(nr) && alle.has(link.get(nr)!.smId) ? link.get(nr) : undefined) || (nr ? kand.find((q) => nummer(q) === nr) : undefined)
        || kand.find((q) => !erledigt.has(q.smId) && !spielt.has(q.smId) && key(q) === key(s) && (!nummer(q) || vorlaeufig(q) || !nachCc.has(nummer(q)) || nummer(q) === nr));
      return { nr, p };
    };
    pers.forEach((s) => {
      const { nr, p } = finde(s);
      if (p && spielt.has(p.smId)) { erledigt.add(p.smId); return; }
      if (p) erledigt.add(p.smId);
      if (!nr) { punkte.push({ art: "tr_ohne", name: voll(s) }); }
      else if (!p) punkte.push({ art: "tr_neu", name: voll(s), nr });
      else if (nummer(p) !== nr) punkte.push({ art: "tr_nummer", name: voll(s), nr });
      if (p && spieler.has(p.smId)) punkte.push({ art: "tr_rolle", name: voll(s), nr });
    });
    // Aushilfen müssen nicht in Sportmember sein. Sind sie es trotzdem, zählen sie nicht als «zu viel».
    trainer.filter((s) => s.aushilfe && !pers.has(s.id)).forEach((s) => { const { p } = finde(s); if (p) erledigt.add(p.smId); });
    if (!ohneCc) [...staff].map((id) => P.get(id)!).filter((p) => !erledigt.has(p.smId) && !spielt.has(p.smId) && !admins.has(p.smId) && !vorlaeufig(p)).forEach((p) => punkte.push({ art: "tr_zuviel", name: voll(p), ...nrOk(p) }));

    // Zu viel: im Team, aber weder Spieler noch Trainer. N-Nummern gehören zu laufenden Neuanmeldungen.
    [...spieler].map((id) => P.get(id)!).filter((p) => !spielt.has(p.smId) && !erledigt.has(p.smId) && !vermutetSm.has(p.smId)).forEach((p) => {
      const cc = String(anm.get(nummer(p).toUpperCase())?.ccNr || "").trim();
      if (cc) punkte.push({ art: "nummer", name: voll(p), nr: cc }); else if (!vorlaeufig(p) || e.transfer?.[String(p.smId)]) { const art = ohneCc ? "auch" : extra(p); punkte.push({ art, name: voll(p), smId: Number(p.smId), ...nrOk(p), ...(art === "transfer" ? { faellig } : {}) }); }
    });
    punkte.sort((a, b) => a.art.localeCompare(b.art) || a.name.localeCompare(b.name, "de"));
    return { id: t.id, name: t.name, punkte };
  });

  const zeilen = e.mitglieder.map((m) => { const p = link.get(m.ccId); return { ccId: m.ccId, smId: p ? Number(p.smId) : null, smTeams: p ? [...(teamsVon.get(p.smId) || [])].sort() : [] }; })
    .filter((z) => { const m = nachCc.get(String(z.ccId))!; return Number(m.smId || 0) !== Number(z.smId || 0) || !m.smTeams || JSON.stringify([...m.smTeams].sort()) !== JSON.stringify(z.smTeams); });
  // Transfers: markierte Personen, dazu Neuanmeldungen mit Vereinswechsel ohne PersonID, die nicht schon markiert sind
  const wartet = new Set(teams.flatMap((t) => t.punkte.filter((p) => p.art === "transfer").map((p) => p.smId!)));
  const anmeldungen = e.anmeldungen.filter((a) => a.transfer === "ja" && !String(a.ccNr || "").trim() && a.status !== "abgelehnt" && a.nachname
    && ![...wartet].some((id) => aehnlich({ vorname: a.vorname || "", nachname: a.nachname!, geburtstag: a.geburtsdatum || "" }, P.get(id)!))).length;
  return { teams, zeilen, transfer: { personen: wartet.size, anmeldungen }, offen: teams.reduce((n, t) => n + t.punkte.filter(zaehlt).length, 0), verknuepft: link.size };
}

/* Schnuppern: 30 Tage, danach braucht es die Anmeldung. Nichts zu tun gibt es bei schnuppert, auch (spielt auch hier), angemeldet, gruppe (in Club Corner bei einem Partnerverein) und anderswo (eigenes Mitglied, spielt in einem U-Team oder der Gruppierung). */
export const SCHNUPPER_TAGE = 30;
export const zaehlt = (p: Eintrag) => !["schnuppert", "auch", "angemeldet", "gruppe", "anderswo"].includes(p.art) && !(p.art === "transfer" && !p.faellig);
/* Punkte, die im letzten Lauf noch nicht da waren */
export function neuSeit(jetzt: TeamErgebnis[], vorher: TeamErgebnis[]) {
  const k = (t: TeamErgebnis, p: Eintrag) => [t.id, p.art, p.nr || p.name].join("|"), alt = new Set(vorher.flatMap((t) => t.punkte.map((p) => k(t, p))));
  return jetzt.map((t) => ({ ...t, punkte: t.punkte.filter((p) => zaehlt(p) && p.art !== "transfer" && !alt.has(k(t, p))) })).filter((t) => t.punkte.length);
}

/* Transferfenster: ohne Eintrag in einstellungen.smFenster gilt der Standard (gleich wie in index.html) */
export const TRANSFER_FENSTER = { von: "2027-01-15", bis: "2027-02-28" };
const tag = (d?: string) => d || new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Zurich" });
/* Letzter fälliger Termin für die Mail: 7 Tage vorher, am ersten Tag, dann jede Woche, 7 und 2 Tage vor Schluss, am Tag danach.
   Der Schlüssel steht im mail_log, darum geht jede Mail nur einmal raus, auch wenn ein Lauf ausfällt. */
export function transferTermin(fenster?: { von?: string; bis?: string }, heute?: string) {
  const f = { ...TRANSFER_FENSTER, ...fenster }, h = tag(heute), plus = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
  const l = [plus(f.von, -7), f.von, plus(f.bis, -7), plus(f.bis, -2), plus(f.bis, 1)]; for (let d = plus(f.von, 7); d <= plus(f.bis, -10); d = plus(d, 7)) l.push(d);
  const am = l.filter((d) => d <= h && (d >= f.von || h < f.von) && (d <= f.bis || h > f.bis)).sort().pop();
  return am ? { ...f, ref: `${f.von}/${f.bis}/${am}`, stand: h < f.von ? "vorher" : h <= f.bis ? "offen" : "vorbei" } : null;
}
