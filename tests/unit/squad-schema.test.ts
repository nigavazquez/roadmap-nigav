import { describe, expect, it } from "vitest";
import { squadFormSchema } from "@/modules/squads/schema";

describe("squadFormSchema", () => {
  it("acepta un squad con nombre y al menos una tribu", () => {
    const r = squadFormSchema.safeParse({
      name: "Cloud",
      tribes: ["Platforms"],
      isActive: "on",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.tribes).toEqual(["Platforms"]);
      expect(r.data.isActive).toBe(true);
    }
  });

  it("rechaza sin nombre", () => {
    const r = squadFormSchema.safeParse({ name: "", tribes: ["Platforms"] });
    expect(r.success).toBe(false);
  });

  it("rechaza sin ninguna tribu", () => {
    const r = squadFormSchema.safeParse({ name: "Cloud", tribes: [] });
    expect(r.success).toBe(false);
  });
});
