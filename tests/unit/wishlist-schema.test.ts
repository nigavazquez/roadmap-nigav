import { describe, expect, it } from "vitest";
import {
  captureSchema,
  formDataToObject,
  triageSchema,
} from "@/modules/wishlist/schema";

/** Arma el `FormData` tal como lo manda el navegador: todo cadena. */
function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.append(k, v);
  return formDataToObject(fd);
}

const pedido = {
  title: "Rotar secretos de RDS",
  problem: "Hay secretos sin rotar desde 2024.",
  requestedById: "u1",
  requesterArea: "Data",
  tribe: "Platforms",
  outcome: "",
  okrRef: "",
  kpiNote: "",
};

/**
 * La opción «sin evaluar» de los `select` manda `""`. El pedido que la dejaba así
 * —el caso más común al pedir— no se grababa: el enum la rechazaba en campos que
 * no muestran error, y el formulario volvía vacío sin decir nada.
 */
describe("niveles sin evaluar", () => {
  it("la captura acepta impacto, urgencia y tamaño en blanco, como nulos", () => {
    const r = captureSchema.safeParse(
      form({ ...pedido, impact: "", urgency: "", tshirt: "" })
    );
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ impact: null, urgency: null, tshirt: null });
  });

  it("la captura sigue aceptando los niveles elegidos", () => {
    const r = captureSchema.safeParse(
      form({ ...pedido, impact: "HIGH", urgency: "LOW", tshirt: "M" })
    );
    expect(r.data).toMatchObject({ impact: "HIGH", urgency: "LOW", tshirt: "M" });
  });

  it("un valor fuera del catálogo se sigue rechazando", () => {
    const r = captureSchema.safeParse(form({ ...pedido, impact: "ALTO" }));
    expect(r.success).toBe(false);
  });

  it("en la edición, blanco vacía el nivel y ausente no lo toca", () => {
    const r = triageSchema.safeParse(form({ impact: "" }));
    expect(r.data?.impact).toBeNull();
    expect(r.data?.urgency).toBeUndefined();
  });
});
