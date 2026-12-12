import { describe, expect, it, vi } from "vitest";
vi.mock("pg-boss", () => ({ PgBoss: class {} }));

describe("worker : heure locale de Porto-Novo", () => {
  it("convertit l'heure UTC en heure du Bénin (UTC+1)", async () => {
    const { maintenantLocal } = await import("@/server/jobs/worker");
    expect(maintenantLocal(new Date("2026-12-11T16:30:00Z"))).toEqual({ jour: "vendredi", heure: 17 });
    expect(maintenantLocal(new Date("2026-12-13T23:10:00Z"))).toEqual({ jour: "lundi", heure: 0 });
  });
});
