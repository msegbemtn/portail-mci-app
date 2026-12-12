/** Exports du module Besoins : classeur Excel (4 feuilles) et rapport Word prêt à signer. */
import ExcelJS from "exceljs";
import { AlignmentType, BorderStyle, Document, Packer, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType } from "docx";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { demandeLignes, demandes, materiels, structures, users } from "@/server/db/schema";
import { CATEGORIES, NATURES, PERIODES, PRIORITES, STATUTS, USAGES, campagneParId, campagnePrecedente, consolide, remplissage } from "./service";
import { aujourdhui, dateFr, dateHeureFr } from "@/lib/dates";

const VERT = "FF0B3324", VERT_CLAIR = "FFE8F3EC";
const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)} %`);

export async function exporterClasseur(campagneId: number): Promise<Buffer> {
  const c = await campagneParId(campagneId);
  if (!c) throw new Error("Campagne introuvable");
  const sigles = (await db.select({ sigle: structures.sigle }).from(structures).where(eq(structures.actif, true)).orderBy(asc(structures.groupe), asc(structures.id))).map((s) => s.sigle);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Portail MCI"; wb.created = new Date();
  const entete = (ws: ExcelJS.Worksheet) => { const r = ws.getRow(1); r.font = { bold: true, color: { argb: "FFFFFFFF" } }; r.fill = { type: "pattern", pattern: "solid", fgColor: { argb: VERT } }; ws.views = [{ state: "frozen", ySplit: 1 }]; };

  const cons = await consolide(campagneId, { statuts: ["envoyee", "validee"] });
  const w1 = wb.addWorksheet("Consolidé");
  w1.columns = [{ header: "N°", width: 6 }, { header: "Matériels", width: 40 }, ...sigles.map((s) => ({ header: s, width: 9 })), { header: "TOTAL", width: 10 }];
  cons.forEach((m, i) => w1.addRow([i + 1, m.libelle, ...sigles.map((s) => m.parStructure[s] ?? null), m.total]));
  const tot = w1.addRow(["", "TOTAL", ...sigles.map((s) => cons.reduce((a, m) => a + (m.parStructure[s] ?? 0), 0)), cons.reduce((a, m) => a + m.total, 0)]);
  tot.font = { bold: true }; tot.fill = { type: "pattern", pattern: "solid", fgColor: { argb: VERT_CLAIR } };
  entete(w1);

  const lignes = await db.select({ ref: demandes.reference, statut: demandes.statut, nom: users.nom, prenoms: users.prenoms, sigle: structures.sigle, fonction: users.fonction, code: demandeLignes.materielCode, libelle: materiels.libelle, libre: demandeLignes.libelleLibre, categorie: materiels.categorie, qte: demandeLignes.quantite, nature: demandeLignes.nature, priorite: demandeLignes.priorite, usage: demandeLignes.usage, precisions: demandeLignes.precisions })
    .from(demandeLignes).innerJoin(demandes, eq(demandes.id, demandeLignes.demandeId)).innerJoin(users, eq(users.id, demandes.userId)).innerJoin(structures, eq(structures.id, users.structureId)).leftJoin(materiels, eq(materiels.code, demandeLignes.materielCode))
    .where(eq(demandes.campagneId, campagneId));
  const w2 = wb.addWorksheet("Lignes");
  w2.columns = ["Référence", "Statut", "Nom", "Prénoms", "Structure", "Fonction", "Code", "Matériel", "Catégorie", "Quantité", "Nature", "Priorité", "Usage", "Précisions"].map((h, i) => ({ header: h, width: [18, 11, 16, 16, 10, 22, 8, 36, 22, 9, 18, 10, 11, 40][i] }));
  lignes.forEach((l) => w2.addRow([l.ref, STATUTS[l.statut], l.nom, l.prenoms, l.sigle, l.fonction, l.code ?? "AUTRE", l.libelle ?? l.libre, l.categorie ? CATEGORIES[l.categorie] : "Autre", l.qte, NATURES[l.nature], PRIORITES[l.priorite], USAGES[l.usage], l.precisions]));
  entete(w2);

  const dem = await db.select({ ref: demandes.reference, statut: demandes.statut, nom: users.nom, prenoms: users.prenoms, email: users.email, sigle: structures.sigle, service: users.service, fonction: users.fonction, creee: demandes.createdAt, envoyee: demandes.envoyeeAt, validee: demandes.valideeAt, justification: demandes.justification, commentaire: demandes.commentaireSuperviseur, unites: sql<number>`(select coalesce(sum(l.quantite),0)::int from ${demandeLignes} l where l.demande_id = "demandes"."id")` })
    .from(demandes).innerJoin(users, eq(users.id, demandes.userId)).innerJoin(structures, eq(structures.id, users.structureId)).where(eq(demandes.campagneId, campagneId));
  const w3 = wb.addWorksheet("Demandes");
  w3.columns = ["Référence", "Statut", "Nom", "Prénoms", "E-mail", "Structure", "Service", "Fonction", "Créée le", "Envoyée le", "Validée le", "Unités", "Justification", "Commentaire du superviseur"].map((h, i) => ({ header: h, width: [18, 11, 16, 16, 28, 10, 20, 22, 16, 16, 16, 8, 50, 40][i] }));
  dem.forEach((d) => w3.addRow([d.ref, STATUTS[d.statut], d.nom, d.prenoms, d.email, d.sigle, d.service, d.fonction, dateHeureFr(d.creee), dateHeureFr(d.envoyee), dateHeureFr(d.validee), d.unites, d.justification, d.commentaire]));
  entete(w3);

  const rem = await remplissage(campagneId);
  const w4 = wb.addWorksheet("Remplissage");
  w4.columns = ["Structure", "Libellé", "Effectif", "Répondants", "Taux", "Envoyées", "Validées"].map((h, i) => ({ header: h, width: [10, 46, 9, 11, 8, 9, 9][i] }));
  rem.forEach((r) => { const row = w4.addRow([r.sigle, r.libelle, r.effectif, r.repondants, r.taux, r.envoyees, r.validees]); row.getCell(5).numFmt = "0%"; });
  entete(w4);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Rapport officiel : en-tête du ministère, synthèse, consolidé, remplissage, bloc de signatures. */
export async function exporterRapport(campagneId: number, opts: { validesSeulement: boolean; structureId?: number }): Promise<Buffer> {
  const c = await campagneParId(campagneId);
  if (!c) throw new Error("Campagne introuvable");
  const statuts: ("envoyee" | "validee")[] = opts.validesSeulement ? ["validee"] : ["envoyee", "validee"];
  const st = opts.structureId ? (await db.select().from(structures).where(eq(structures.id, opts.structureId)))[0] : null;
  const sigles = st ? [st.sigle] : (await db.select({ sigle: structures.sigle }).from(structures).where(eq(structures.actif, true)).orderBy(asc(structures.groupe), asc(structures.id))).map((s) => s.sigle);
  const cons = await consolide(campagneId, { statuts, structureId: opts.structureId });
  const rem = (await remplissage(campagneId)).filter((r) => !st || r.id === st.id);
  const E = rem.reduce((a, r) => a + r.effectif, 0), R = rem.reduce((a, r) => a + r.repondants, 0);
  const units = cons.reduce((a, m) => a + m.total, 0), urg = cons.reduce((a, m) => a + m.urgent, 0);
  const nbDem = (await db.select({ n: sql<number>`count(*)::int` }).from(demandes).innerJoin(users, eq(users.id, demandes.userId)).where(and(eq(demandes.campagneId, campagneId), inArray(demandes.statut, statuts), st ? eq(users.structureId, st.id) : sql`true`)))[0].n;
  const prev = await campagnePrecedente(c);

  const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const sansBord = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };
  const P = (t: string, o: { b?: boolean; size?: number; al?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number; color?: string } = {}) =>
    new Paragraph({ alignment: o.al, spacing: { before: o.before ?? 0, after: o.after ?? 80 }, children: [new TextRun({ text: t, bold: o.b, size: o.size ?? 20, font: "Arial", color: o.color })] });
  const W = 15200;
  const tableau = (rows: (string | number)[][], fixes: Record<number, number>, gauche: number[]) => {
    const n = rows[0].length, reste = W - Object.values(fixes).reduce((a, b) => a + b, 0), autres = n - Object.keys(fixes).length;
    const wd = rows[0].map((_, j) => fixes[j] ?? Math.floor(reste / Math.max(1, autres)));
    const taille = n > 10 ? 13 : 16;
    return new Table({ layout: TableLayoutType.FIXED, width: { size: W, type: WidthType.DXA }, columnWidths: wd, rows: rows.map((row, i) => new TableRow({ tableHeader: i === 0, children: row.map((v, j) => new TableCell({ width: { size: wd[j], type: WidthType.DXA }, shading: i === 0 ? { type: ShadingType.CLEAR, fill: "E8F3EC", color: "auto" } : undefined, children: [new Paragraph({ alignment: gauche.includes(j) ? AlignmentType.LEFT : AlignmentType.RIGHT, children: [new TextRun({ text: String(v), bold: i === 0, size: taille, font: "Arial" })] })] })) })) });
  };
  const cell = (children: Paragraph[]) => new TableCell({ borders: sansBord, children });
  const sig = (t: string) => cell([P(t, { b: true, al: AlignmentType.CENTER }), P(" ", { after: 900 }), P("____________________", { al: AlignmentType.CENTER })]);

  const prevTxt = prev ? (await db.select({ n: sql<number>`coalesce(sum(${demandeLignes.quantite}),0)::int` }).from(demandeLignes).innerJoin(demandes, eq(demandes.id, demandeLignes.demandeId)).where(and(eq(demandes.campagneId, prev.id), eq(demandes.statut, "validee"))))[0].n : null;
  const doc = new Document({
    creator: "Portail MCI", title: `Rapport des besoins en matériel ${c.exercice}`,
    sections: [{ properties: { page: { size: { orientation: PageOrientation.LANDSCAPE }, margin: { top: 800, bottom: 800, left: 800, right: 800 } } }, children: [
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: sansBord, rows: [new TableRow({ children: [
        cell([P("RÉPUBLIQUE DU BÉNIN", { b: true }), P("Fraternité – Justice – Travail", { size: 18 }), P("MINISTÈRE DU COMMERCE INTÉRIEUR,", { b: true, before: 120, after: 0 }), P("EN CHARGE DE LA FORMALISATION DE L'ÉCONOMIE", { b: true }), P("Secrétariat général du ministère", { size: 18 }), P("Direction des ressources financières et du matériel", { size: 18 })]),
        cell([P(`Cotonou, le ${dateFr(aujourdhui())}`, { al: AlignmentType.RIGHT }), P("N° ______ /MCI/SGM/DRFM", { al: AlignmentType.RIGHT, before: 200 })]),
      ] })] }),
      P("RAPPORT CONSOLIDÉ DES BESOINS EN MATÉRIEL", { b: true, size: 28, al: AlignmentType.CENTER, before: 300 }),
      P(`Exercice ${c.exercice}${st ? " – " + st.libelle : ""} · ${PERIODES[c.periode]}`, { b: true, size: 22, al: AlignmentType.CENTER }),
      P(`Campagne du ${dateFr(c.ouverture)} au ${dateFr(c.cloture)} · ${opts.validesSeulement ? "demandes validées" : "demandes envoyées et validées"}`, { size: 18, al: AlignmentType.CENTER, after: 240 }),
      P("1. Synthèse", { b: true, size: 22, color: "0B3324", before: 200 }),
      P(`Sur un effectif de ${E} agents, ${R} ont exprimé leurs besoins, soit un taux de remplissage de ${pct(E ? R / E : null)}. ${nbDem} demandes sont retenues, pour ${units} unités de matériel, dont ${pct(units ? urg / units : null)} jugées urgentes.${prevTxt != null ? ` L'exercice ${prev!.exercice} totalisait ${prevTxt} unités validées.` : ""}`),
      P("2. Tableau consolidé des besoins", { b: true, size: 22, color: "0B3324", before: 240 }),
      tableau([["N°", "Matériels", ...sigles, ...(sigles.length > 1 ? ["TOTAL"] : [])], ...cons.map((m, i) => [String(i + 1).padStart(2, "0"), m.libelle, ...sigles.map((s) => m.parStructure[s] ?? ""), ...(sigles.length > 1 ? [m.total] : [])])], { 0: 450, 1: 3000 }, [1]),
      P("3. Remplissage par structure", { b: true, size: 22, color: "0B3324", before: 240 }),
      tableau([["Structure", "Libellé", "Effectif", "Répondants", "Taux", "Validées"], ...rem.map((r) => [r.sigle, r.libelle, r.effectif, r.repondants, pct(r.taux), r.validees])], { 0: 1500, 1: 6200 }, [0, 1]),
      P(" ", { after: 300 }),
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: sansBord, rows: [new TableRow({ children: [sig("Établi par le Chargé de compte"), sig("Visa du Directeur des ressources financières et du matériel"), sig("Approbation du Secrétaire général du ministère")] })] }),
    ] }],
  });
  return Packer.toBuffer(doc);
}
