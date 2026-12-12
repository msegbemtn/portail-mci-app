import type { ReactNode } from "react";

/** Mise en page des écrans d'authentification : bandeau institutionnel + formulaire. */
export function CadreAuth({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <section className="auth-brand">
        <div>
          <div className="flag"><i /><i /><i /></div>
          <h1>Portail des services internes</h1>
          <p>République du Bénin · Ministère du Commerce intérieur, en charge de la Formalisation de l'Économie</p>
        </div>
        <p style={{ fontSize: 13.5 }}>Besoins en matériel · Suivi des tâches et des projets</p>
      </section>
      <section className="auth-form"><div className="auth-card">{children}</div></section>
    </div>
  );
}
