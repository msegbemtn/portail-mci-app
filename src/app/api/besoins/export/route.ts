import { NextResponse, type NextRequest } from "next/server";
import { utilisateurCourant, aRole } from "@/server/auth/session";
import { exporterClasseur, exporterRapport } from "@/server/modules/besoins/exports";
import { audit } from "@/server/core/audit";
import { db } from "@/server/db/client";
import { campagneParId } from "@/server/modules/besoins/service";

/** Téléchargement du classeur Excel ou du rapport Word (chargé de compte et administrateur). */
export async function GET(req: NextRequest) {
  const u = await utilisateurCourant();
  if (!u) return NextResponse.json({ erreur: "Non connecté" }, { status: 401 });
  if (!aRole(u, "charge_compte", "admin")) return NextResponse.json({ erreur: "Accès réservé" }, { status: 403 });
  const p = req.nextUrl.searchParams;
  const c = await campagneParId(Number(p.get("campagne")));
  if (!c) return NextResponse.json({ erreur: "Campagne introuvable" }, { status: 404 });
  const docx = p.get("format") === "docx";
  const buf = docx ? await exporterRapport(c.id, { validesSeulement: p.get("valides") === "1", structureId: p.get("structure") ? Number(p.get("structure")) : undefined }) : await exporterClasseur(c.id);
  const nom = docx ? `rapport-besoins-materiel-${c.exercice}.docx` : `besoins-materiel-${c.exercice}.xlsx`;
  await audit(db, { actorId: u.id, module: "besoins", action: docx ? "rapport.genere" : "export.excel", entityType: "campagne", entityId: String(c.id), summary: nom });
  return new NextResponse(new Uint8Array(buf), { headers: {
    "Content-Type": docx ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${nom}"`, "Cache-Control": "no-store" } });
}
