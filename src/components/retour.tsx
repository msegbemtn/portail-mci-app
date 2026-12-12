"use client";
import { useRouter } from "next/navigation";

/** Revient à la page précédente ; à défaut (lien ouvert directement), va à la page indiquée. */
export function BoutonRetour({ defaut }: { defaut: string }) {
  const router = useRouter();
  return (
    <a href={defaut} className="back" onClick={(e) => { if (window.history.length > 1) { e.preventDefault(); router.back(); } }}>← Retour</a>
  );
}
