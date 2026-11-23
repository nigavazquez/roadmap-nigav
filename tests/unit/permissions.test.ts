import { describe, expect, it } from "vitest";
import { can, leads, type Action } from "@/lib/rbac/permissions";
import { GLOBAL_ROLE_LABELS, type GlobalRoleName } from "@/config/enums";

/**
 * Un solo eje.
 *
 * Estas pruebas fijan el permiso, no el alcance. Que un Technical Lead sólo
 * pueda en su tribu no se ve acá: lo aplica `assertCan` con el techo, antes de
 * preguntar por el rol. Acá se responde "¿esta acción, este rol?" y nada más.
 */

const ROLES = Object.keys(GLOBAL_ROLE_LABELS) as GlobalRoleName[];

/** Lo que puede cada rol, escrito a mano para que la tabla no se derive de sí misma. */
const ESPERADO: Record<GlobalRoleName, Action[]> = {
  ADMIN: [],
  TECHNICAL_LEAD: [
    "roadmap:create",
    "roadmap:update",
    "roadmap:delete",
    "project:create",
    "project:update",
    "project:delete",
    "project:member:manage",
    "phase:manage",
    "task:create",
    "task:update",
    "task:delete",
    "task:status:change",
    "risk:manage",
    "blocker:manage",
    "milestone:manage",
    "kpi:manage",
    "comment:create",
    "attachment:manage",
    "capacity:manage",
    "report:view",
    "template:manage",
    "wishlist:create",
    "wishlist:triage",
    "wishlist:round:manage",
    "estimation:vote",
    "estimation:close",
    "mcp:credential:self",
  ],
  DEVELOPER: [
    "project:create",
    "project:update",
    "project:delete",
    "phase:manage",
    "task:create",
    "task:update",
    "task:delete",
    "task:status:change",
    "blocker:manage",
    "comment:create",
    "attachment:manage",
    "report:view",
    "wishlist:create",
    "estimation:vote",
    "mcp:credential:self",
  ],
  STAKEHOLDER: ["report:view", "wishlist:create"],
};

/** Nadie que no sea administrador toca esto. */
const SOLO_ADMIN: Action[] = ["user:manage", "squad:manage", "settings:manage"];

describe("permisos por rol global", () => {
  it("el catálogo de roles es el que dice el dominio", () => {
    expect(ROLES).toEqual([
      "ADMIN",
      "TECHNICAL_LEAD",
      "DEVELOPER",
      "STAKEHOLDER",
    ]);
  });

  it("el Administrador puede todo", () => {
    const todas: Action[] = [
      ...ESPERADO.TECHNICAL_LEAD,
      ...SOLO_ADMIN,
      "user:manage",
    ];
    for (const accion of todas) {
      expect(can(accion, { globalRole: "ADMIN" }), accion).toBe(true);
    }
  });

  for (const rol of ["TECHNICAL_LEAD", "DEVELOPER", "STAKEHOLDER"] as const) {
    it(`${rol} puede exactamente lo suyo`, () => {
      const permitidas = new Set(ESPERADO[rol]);
      const universo = new Set([
        ...ESPERADO.TECHNICAL_LEAD,
        ...ESPERADO.DEVELOPER,
        ...ESPERADO.STAKEHOLDER,
        ...SOLO_ADMIN,
      ]);
      for (const accion of universo) {
        expect(can(accion, { globalRole: rol }), `${rol} / ${accion}`).toBe(
          permitidas.has(accion)
        );
      }
    });
  }
});

describe("el Technical Lead conduce", () => {
  it("abre los contenedores del trabajo", () => {
    for (const accion of [
      "roadmap:create",
      "project:create",
      "phase:manage",
    ] as const) {
      expect(can(accion, { globalRole: "TECHNICAL_LEAD" })).toBe(true);
    }
  });

  it("carga capacidad", () => {
    expect(can("capacity:manage", { globalRole: "TECHNICAL_LEAD" })).toBe(true);
  });
});

describe("el Developer trabaja", () => {
  it("crea tareas y subtareas: las dos usan la misma acción", () => {
    expect(can("task:create", { globalRole: "DEVELOPER" })).toBe(true);
  });

  it("no abre roadmaps", () => {
    expect(can("roadmap:create", { globalRole: "DEVELOPER" })).toBe(false);
    expect(can("roadmap:update", { globalRole: "DEVELOPER" })).toBe(false);
  });

  it("crea, modifica y borra proyectos, fases, tareas y subtareas", () => {
    for (const accion of [
      "project:create",
      "project:update",
      "project:delete",
      "phase:manage",
      "task:delete",
    ] as const) {
      expect(can(accion, { globalRole: "DEVELOPER" }), accion).toBe(true);
    }
  });

  it("no administra los integrantes del proyecto", () => {
    expect(can("project:member:manage", { globalRole: "DEVELOPER" })).toBe(false);
  });

  it("no carga capacidad", () => {
    expect(can("capacity:manage", { globalRole: "DEVELOPER" })).toBe(false);
  });
});

describe("el Stakeholder mira y no toca", () => {
  it("no modifica el trabajo", () => {
    for (const accion of [
      "task:create",
      "task:update",
      "task:status:change",
      "task:delete",
      "project:create",
      "project:update",
      "roadmap:create",
      "capacity:manage",
      "comment:create",
    ] as const) {
      expect(can(accion, { globalRole: "STAKEHOLDER" }), accion).toBe(false);
    }
  });

  it("lee reportes", () => {
    expect(can("report:view", { globalRole: "STAKEHOLDER" })).toBe(true);
  });
});

describe("administración", () => {
  it("nadie más gestiona usuarios, squads ni configuración", () => {
    for (const rol of ROLES.filter((r) => r !== "ADMIN")) {
      for (const accion of SOLO_ADMIN) {
        expect(can(accion, { globalRole: rol }), `${rol} / ${accion}`).toBe(
          false
        );
      }
    }
  });
});

describe("leads()", () => {
  it("conduce quien administra y quien es Technical Lead", () => {
    expect(leads("ADMIN")).toBe(true);
    expect(leads("TECHNICAL_LEAD")).toBe(true);
    expect(leads("DEVELOPER")).toBe(false);
    expect(leads("STAKEHOLDER")).toBe(false);
  });
});

describe("el catálogo de plantillas lo define quien conduce la tribu", () => {
  it("lo puede el Administrador y el Technical Lead", () => {
    expect(can("template:manage", { globalRole: "ADMIN" })).toBe(true);
    expect(can("template:manage", { globalRole: "TECHNICAL_LEAD" })).toBe(true);
  });

  it("no lo puede un Developer, aunque sí instancie proyectos con ella", () => {
    expect(can("template:manage", { globalRole: "DEVELOPER" })).toBe(false);
    // Lo que sí puede: crear el trabajo que la plantilla produce.
    expect(can("task:create", { globalRole: "DEVELOPER" })).toBe(true);
  });

  it("no lo puede un Stakeholder", () => {
    expect(can("template:manage", { globalRole: "STAKEHOLDER" })).toBe(false);
  });
});

describe("el embudo de demanda", () => {
  it("pedir está abierto a cualquier sesión", () => {
    for (const rol of ROLES) {
      expect(can("wishlist:create", { globalRole: rol }), rol).toBe(true);
    }
  });

  it("cerrar y reabrir la ronda es de quien conduce", () => {
    expect(can("wishlist:round:manage", { globalRole: "TECHNICAL_LEAD" })).toBe(
      true
    );
    expect(can("wishlist:round:manage", { globalRole: "DEVELOPER" })).toBe(
      false
    );
    expect(can("wishlist:round:manage", { globalRole: "STAKEHOLDER" })).toBe(
      false
    );
  });

  it("curar un pedido no lo hace quien lo pide", () => {
    expect(can("wishlist:triage", { globalRole: "TECHNICAL_LEAD" })).toBe(true);
    expect(can("wishlist:triage", { globalRole: "DEVELOPER" })).toBe(false);
  });
});

describe("la sesión de estimación", () => {
  it("estima el equipo que va a hacer el trabajo", () => {
    expect(can("estimation:vote", { globalRole: "DEVELOPER" })).toBe(true);
    expect(can("estimation:vote", { globalRole: "TECHNICAL_LEAD" })).toBe(true);
  });

  it("el Stakeholder no estima: estimar es comprometer trabajo", () => {
    expect(can("estimation:vote", { globalRole: "STAKEHOLDER" })).toBe(false);
  });

  it("cerrar la sesión fija el número, y eso es de quien conduce", () => {
    expect(can("estimation:close", { globalRole: "TECHNICAL_LEAD" })).toBe(true);
    expect(can("estimation:close", { globalRole: "DEVELOPER" })).toBe(false);
  });
});
