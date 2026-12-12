import Link from "next/link";
import { desc, eq, and, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/server/db/client";
import { notifications } from "@/server/db/schema";
import { exigerUtilisateur } from "@/server/auth/session";
import { dateHeureFr } from "@/lib/dates";
import { EnTete } from "@/components/ui";

export const metadata = { title: "Notifications" };

async function toutLire() {
  "use server";
  const u = await exigerUtilisateur();
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, u.id), isNull(notifications.readAt)));
  revalidatePath("/", "layout");
}

export default async function Notifications() {
  const u = await exigerUtilisateur();
  const L = await db.select().from(notifications).where(eq(notifications.userId, u.id)).orderBy(desc(notifications.at)).limit(100);
  return (
    <>
      <EnTete titre="Notifications" sousTitre="Assignations, reports, validations, commentaires." actions={L.some((n) => !n.readAt) && <form action={toutLire}><button className="btn sec">Tout marquer comme lu</button></form>} />
      <div className="card" style={{ padding: "4px 16px" }}>
        {L.length ? L.map((n) => (
          <div className="prow" key={n.id}>
            <div><b style={{ fontWeight: n.readAt ? 500 : 700 }}>{!n.readAt && "● "}{n.title}</b><span>{dateHeureFr(n.at)}</span></div>
            {n.link && <Link href={n.link} className="btn ghost sm">Ouvrir →</Link>}
          </div>
        )) : <p className="empty">Aucune notification.</p>}
      </div>
    </>
  );
}
