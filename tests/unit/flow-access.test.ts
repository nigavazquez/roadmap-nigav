/**
 * Flow es de Plataforma, más la administración.
 *
 * Mira la tribu del squad propio y no el alcance: un admin tiene alcance total
 * pero tribu nula, y por alcance quedaría afuera aunque su squad sea de Plataforma.
 */
import { describe, expect, it } from "vitest";
import { canSeeFlow } from "@/lib/flow-access";

describe("canSeeFlow", () => {
  it("lo ve quien tiene su squad en la tribu Platforms, cualquiera sea el squad", () => {
    expect(canSeeFlow({ role: "DEVELOPER", tribes: ["Platforms"] })).toBe(true);
    // Un squad puede estar en varias tribus: alcanza con que una sea Platforms.
    expect(canSeeFlow({ role: "TECHNICAL_LEAD", tribes: ["Planning", "Platforms"] })).toBe(true);
  });

  it("no lo ve el resto, ni quien no tiene squad", () => {
    expect(canSeeFlow({ role: "DEVELOPER", tribes: ["Product"] })).toBe(false);
    expect(canSeeFlow({ role: "DEVELOPER", tribes: [] })).toBe(false);
    expect(canSeeFlow({ role: null, tribes: [] })).toBe(false);
  });

  it("la administración lo ve siempre, tenga o no squad", () => {
    expect(canSeeFlow({ role: "ADMIN", tribes: [] })).toBe(true);
    expect(canSeeFlow({ role: "ADMIN", tribes: ["Product"] })).toBe(true);
  });
});
