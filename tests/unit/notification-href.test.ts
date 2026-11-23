import { describe, expect, it } from "vitest";
import { notificationHref } from "@/modules/notifications/format";

/**
 * El enlace de la notificación. Devolver `null` no es un caso de borde: es lo
 * que hace que la notificación se muestre sin enlace en vez de mandar a alguien
 * a una pantalla que no existe.
 */
describe("notificationHref", () => {
  it("lleva a la pantalla de la entidad", () => {
    expect(notificationHref("Project", "p1")).toBe("/projects/p1");
    expect(notificationHref("Roadmap", "r1")).toBe("/roadmaps/r1");
  });

  it("una entidad sin pantalla propia no arma enlace", () => {
    expect(notificationHref("Task", "t1")).toBeNull();
  });

  it("sin entidad o sin id, no hay a dónde ir", () => {
    expect(notificationHref(null, "p1")).toBeNull();
    expect(notificationHref("Project", null)).toBeNull();
    expect(notificationHref(null, null)).toBeNull();
  });
});
