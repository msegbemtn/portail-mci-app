import { auditLogs } from "@/server/db/schema";
import type { Tx } from "@/server/db/client";

export type EntreeAudit = {
  actorId: string | null;
  module: "socle" | "admin" | "besoins" | "taches";
  action: string;
  entityType?: string;
  entityId?: string;
  summary?: string;
  details?: Record<string, unknown>;
  ip?: string | null;
};

/** Inscrit une action au journal (table en ajout seul). À appeler dans la même transaction que l'action. */
export async function audit(tx: Tx, e: EntreeAudit) {
  await tx.insert(auditLogs).values({
    actorId: e.actorId, module: e.module, action: e.action, entityType: e.entityType, entityId: e.entityId,
    summary: e.summary ?? "", details: e.details, ip: e.ip ?? null,
  });
}
