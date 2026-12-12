"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type Groupe = { titre: string; liens: { href: string; libelle: string; compteur?: number; exact?: boolean }[] };

export function Navigation({ groupes }: { groupes: Groupe[] }) {
  const p = usePathname();
  const actif = (href: string, exact?: boolean) => (exact || href === "/" ? p === href : p === href || p.startsWith(href + "/"));
  // Le lien le plus précis gagne (évite que /taches soit actif sur /taches/equipe).
  const tous = groupes.flatMap((g) => g.liens).filter((l) => actif(l.href, l.exact)).sort((a, b) => b.href.length - a.href.length);
  const courant = tous[0]?.href;
  return (
    <nav className="nav" aria-label="Navigation principale">
      {groupes.map((g) => (
        <div key={g.titre}>
          <h4>{g.titre}</h4>
          {g.liens.map((l) => (
            <Link key={l.href} href={l.href} aria-current={l.href === courant ? "page" : undefined}>
              <span>{l.libelle}</span>
              {!!l.compteur && <span className="cnt">{l.compteur}</span>}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
