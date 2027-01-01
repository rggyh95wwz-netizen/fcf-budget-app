// Kurze Namen für die Trainer-App, ohne Netz und Datenbank (läuft darum auch in Node).
import type { Training } from "../training/auswerten.ts";

type Mitglied = { id: number; firstname?: string; lastname?: string };
const wort = (v: unknown) => String(v ?? "").trim();

/** Vorname. Nur bei gleichen Vornamen dazu der erste Buchstabe des Nachnamens, reicht das nicht, höchstens drei. */
export function kurzeNamen(personen: { id: number; vorname: string; nachname: string }[]) {
  const gruppen = new Map<string, typeof personen>(), out = new Map<number, string>();
  for (const p of personen) { const k = p.vorname.toLowerCase(); gruppen.set(k, [...(gruppen.get(k) || []), p]); }
  for (const g of gruppen.values()) {
    const mit = (n: number) => g.map((p) => (g.length > 1 && p.nachname ? `${p.vorname} ${[...p.nachname].slice(0, n).join("")}.` : p.vorname));
    const gleich = (n: number) => new Set(mit(n).map((x) => x.toLowerCase())).size < g.length;
    let n = 1; while (n < 3 && gleich(n)) n++;
    mit(gleich(n) ? 1 : n).forEach((name, i) => out.set(g[i].id, name));
  }
  return out;
}

/** Ein Training ohne ganze Namen, Gründe und Kennungen. Vom Trainerteam nur, wie viele kommen. */
export function knapp(l: Training[], mitglieder: Mitglied[]) {
  const alle = new Map(mitglieder.map((m) => [m.id, { id: m.id, vorname: wort(m.firstname).split(/\s+/)[0], nachname: wort(m.lastname) }]));
  for (const p of l.flatMap((t) => t.personen)) if (!alle.get(p.smId)?.vorname) { const [vorname, ...rest] = wort(p.name).split(/\s+/); alle.set(p.smId, { id: p.smId, vorname, nachname: rest.at(-1) || "" }); }
  const namen = kurzeNamen([...alle.values()]);
  return l.map((t) => {
    const wer = (a: string) => t.personen.filter((p) => !p.staff && p.antwort === a).map((p) => namen.get(p.smId)!).sort((x, y) => x.localeCompare(y, "de"));
    return { datum: t.start.slice(0, 10), von: t.start.slice(11, 16), bis: t.ende.slice(11, 16), ort: t.ort, dabei: wer("ja"), verfuegbar: wer("frei"), abgemeldet: wer("nein"), offen: wer("offen"), weitere: t.weitere,
      staff: t.personen.filter((p) => p.staff && p.antwort === "ja").length };
  });
}
