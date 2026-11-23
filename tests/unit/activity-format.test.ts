import { describe, expect, it } from "vitest";
import { describeActivity, type ActivityEntry } from "@/lib/activity-format";

const base: ActivityEntry = {
  action: "STATUS_CHANGE",
  entityType: "Task",
  field: "status",
  oldValue: "IN_PROGRESS",
  newValue: "COMPLETED",
  actor: { name: "Sofia Mendez", email: "smendez@example.com" },
};

describe("describeActivity · cambio de estado", () => {
  it("sin día declarado no insinúa una demora que no hubo", () => {
    const texto = describeActivity(base);
    expect(texto).toContain("changed the status of the task");
    expect(texto).not.toContain("happened on");
  });

  it("con día declarado dice cuándo ocurrió, además de cuándo se registró", () => {
    const texto = describeActivity({
      ...base,
      occurredOn: new Date("2026-09-07T00:00:00-03:00"),
    });
    expect(texto).toContain("happened on 07/09/2026");
  });

  it("un actor sin persona detrás se lee como un proceso", () => {
    const texto = describeActivity({ ...base, actor: null });
    expect(texto.startsWith("A process")).toBe(true);
  });
});
