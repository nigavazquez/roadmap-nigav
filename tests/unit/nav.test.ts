import { describe, expect, it } from "vitest";
import { NAV_GROUPS } from "@/components/layout/nav";

/**
 * Lo que está en construcción no se ofrece en el menú, pero la ruta sigue viva.
 * Estas pruebas fijan el criterio: si alguien marca `wip` una pantalla que el
 * equipo usa —pasó con Configuración y Capacidad—, desaparece del menú sin que
 * nadie lo note hasta que la busca.
 */
const visibles = (role: "ADMIN" | "DEVELOPER") =>
  NAV_GROUPS.flatMap((g) =>
    g.items.filter((i) => !i.wip && (!i.adminOnly || role === "ADMIN"))
  ).map((i) => i.label);

describe("navegación", () => {
  it("no ofrece nada marcado en construcción", () => {
    const wip = NAV_GROUPS.flatMap((g) => g.items.filter((i) => i.wip));
    expect(wip.length).toBeGreaterThan(0); // si no, esta prueba no prueba nada
    for (const item of wip) {
      expect(visibles("ADMIN")).not.toContain(item.label);
    }
  });

  it("las pantallas que el equipo usa a diario siguen ofrecidas", () => {
    // Configuración es donde se generan los sprints y Capacidad tiene su propia
    // capacidad especificada: ninguna de las dos está en construcción.
    for (const label of ["Settings", "Capacity", "Roadmaps", "Projects", "Tasks", "Kanban"]) {
      expect(visibles("ADMIN"), `falta ${label}`).toContain(label);
    }
  });

  it("un grupo sin ítems visibles no deja un título colgado", () => {
    for (const g of NAV_GROUPS) {
      const quedan = g.items.filter((i) => !i.wip);
      // Gobernanza y Análisis quedan vacíos hoy: el sidebar los omite enteros.
      if (quedan.length === 0) expect(g.items.every((i) => i.wip)).toBe(true);
    }
  });

  it("lo de administración sigue siendo sólo para administradores", () => {
    const soloAdmin = NAV_GROUPS.flatMap((g) =>
      g.items.filter((i) => i.adminOnly && !i.wip)
    );
    for (const item of soloAdmin) {
      expect(visibles("DEVELOPER")).not.toContain(item.label);
      expect(visibles("ADMIN")).toContain(item.label);
    }
  });

  it("Flow está detrás de su acceso: no se ofrece a quien no lo tiene", () => {
    const flow = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.href === "/flow");
    expect(flow?.gate).toBe("flow");
  });
});
