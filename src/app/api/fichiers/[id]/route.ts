import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { utilisateurCourant } from "@/server/auth/session";
import { fichierAutorise } from "@/server/modules/taches/service";
import { ErreurMetier } from "@/server/core/errors";

/** Téléchargement d'une pièce jointe : uniquement pour les personnes qui voient la tâche. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await utilisateurCourant();
  if (!u) return NextResponse.json({ erreur: "Non connecté" }, { status: 401 });
  try {
    const f = await fichierAutorise({ id: u.id, roles: u.roles, structureId: u.structureId }, (await params).id);
    const data = await readFile(f.chemin);
    return new NextResponse(new Uint8Array(data), { headers: { "Content-Type": f.mime, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.nom)}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (e) {
    if (e instanceof ErreurMetier) return NextResponse.json({ erreur: e.message }, { status: e.code === "introuvable" ? 404 : 403 });
    return NextResponse.json({ erreur: "Fichier indisponible" }, { status: 404 });
  }
}
