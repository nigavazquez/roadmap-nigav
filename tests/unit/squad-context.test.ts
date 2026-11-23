import { describe, expect, it } from "vitest";
import { resolveActiveSquad } from "@/lib/squad-context";

const squad = { id: "sq1", name: "Cloud", tribes: ["Platforms"] };
const otro = { id: "sq9", name: "Finance", tribes: ["Finance&ERP"] };

/**
 * `resolveActiveSquad` decide dos cosas a la vez: qué squad se está mirando y
 * qué squads se pueden ver. La segunda es la que importa, porque antes no
 * existía: el selector ofrecía todo y elegir era una preferencia.
 */
describe("resolveActiveSquad", () => {
  it("sin cookie y sin límite → se ve todo", () => {
    expect(resolveActiveSquad(undefined, null)).toEqual({
      squadId: null,
      squad: null,
      scopeIds: undefined,
      allowedIds: undefined,
      tribe: null,
    });
  });

  it("sin cookie pero con límite → se ven los squads permitidos", () => {
    expect(resolveActiveSquad(undefined, null, ["sq1", "sq2"])).toEqual({
      squadId: null,
      squad: null,
      scopeIds: ["sq1", "sq2"],
      allowedIds: ["sq1", "sq2"],
      tribe: null,
    });
  });

  it("elegir uno permitido acota a ése", () => {
    expect(resolveActiveSquad("sq1", squad, ["sq1", "sq2"])).toEqual({
      squadId: "sq1",
      squad,
      scopeIds: ["sq1"],
      // Elegir recorta la pantalla, no el permiso: lo permitido sigue siendo la tribu.
      allowedIds: ["sq1", "sq2"],
      tribe: null,
    });
  });

  it("elegir uno ajeno no amplía: se ignora y queda el límite", () => {
    // Es la defensa contra editar la cookie a mano. Elegir acota; nunca amplía.
    expect(resolveActiveSquad("sq9", otro, ["sq1", "sq2"])).toEqual({
      squadId: null,
      squad: null,
      scopeIds: ["sq1", "sq2"],
      allowedIds: ["sq1", "sq2"],
      tribe: null,
    });
  });

  it("cookie con squad inexistente o borrado → cae al límite", () => {
    expect(resolveActiveSquad("sq-viejo", null, ["sq1"])).toEqual({
      squadId: null,
      squad: null,
      scopeIds: ["sq1"],
      allowedIds: ["sq1"],
      tribe: null,
    });
  });

  /**
   * `allowedIds` es el permiso y `scopeIds` la elección. Las vistas de detalle
   * miran el permiso: se llega por un enlace, y un filtro puesto en otra
   * pantalla no puede convertir en "no existe" algo que sí se puede ver.
   */
  it("el permiso no se achica al elegir un squad", () => {
    const { scopeIds, allowedIds } = resolveActiveSquad("sq1", squad, [
      "sq1",
      "sq2",
    ]);
    expect(scopeIds).toEqual(["sq1"]);
    expect(allowedIds).toEqual(["sq1", "sq2"]);
  });
});
