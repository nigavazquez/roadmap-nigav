import { describe, expect, it } from "vitest";
import { parseMentions } from "@/modules/comments/schema";

const gente = [
  { id: "u1", name: "Ana Pérez", email: "aperez@example.com" },
  { id: "u2", name: "Beto Díaz", email: "bdiaz@example.com" },
  { id: "u3", name: null, email: "caro@example.com" },
];

describe("parseMentions", () => {
  it("sin arrobas no menciona a nadie", () => {
    expect(parseMentions("Listo, lo dejo andando.", gente)).toEqual([]);
  });

  it("matchea por primer nombre", () => {
    expect(parseMentions("@Ana miralo cuando puedas", gente)).toEqual(["u1"]);
  });

  it("matchea por la parte local del email", () => {
    expect(parseMentions("dale @bdiaz", gente)).toEqual(["u2"]);
  });

  it("sin nombre cargado, se menciona por el email", () => {
    expect(parseMentions("@caro ídem", gente)).toEqual(["u3"]);
  });

  it("no distingue mayúsculas", () => {
    expect(parseMentions("@ANA @BDiaz", gente).sort()).toEqual(["u1", "u2"]);
  });

  it("no repite si se menciona dos veces", () => {
    expect(parseMentions("@Ana y de nuevo @aperez", gente)).toEqual(["u1"]);
  });

  it("una arroba que no matchea no inventa a nadie", () => {
    // El universo lo pasa el llamador. Si alguien queda afuera del alcance, no
    // está en la lista y por lo tanto no se lo menciona: es la forma en que el
    // límite de visibilidad llega hasta acá.
    expect(parseMentions("@nadie @otro", gente)).toEqual([]);
  });

  it("un apellido no alcanza: se menciona por nombre o por usuario", () => {
    expect(parseMentions("@Pérez", gente)).toEqual([]);
  });
});
