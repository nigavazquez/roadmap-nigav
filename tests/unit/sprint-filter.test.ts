import { describe, expect, it } from "vitest";
import { whereForSprints } from "@/lib/filters";

/**
 * El recorte por sprint acepta varios, y tiene que seguir entendiendo lo que
 * escribían los enlaces de cuando aceptaba uno.
 */
describe("whereForSprints", () => {
  it("sin valor no recorta", () => {
    expect(whereForSprints(undefined)).toEqual({});
    expect(whereForSprints("")).toEqual({});
  });

  it("«all» significa lo mismo que nada: los enlaces viejos lo llevan escrito", () => {
    expect(whereForSprints("all")).toEqual({});
  });

  it("un id solo se comporta como antes", () => {
    expect(whereForSprints("s19")).toEqual({ sprintId: { in: ["s19"] } });
  });

  it("varios ids entran juntos", () => {
    expect(whereForSprints("s18,s19")).toEqual({
      sprintId: { in: ["s18", "s19"] },
    });
  });

  it("«backlog» solo es «sin sprint»", () => {
    expect(whereForSprints("backlog")).toEqual({ sprintId: null });
  });

  it("«backlog» con sprints es una unión, no una contradicción", () => {
    /*
      Es la pregunta de una transición: lo que cierra el sprint más lo que
      todavía no se ubicó en ninguno.
    */
    expect(whereForSprints("backlog,s19")).toEqual({
      OR: [{ sprintId: null }, { sprintId: { in: ["s19"] } }],
    });
  });

  it("tolera espacios y valores vacíos de una lista mal armada a mano", () => {
    expect(whereForSprints(" s18 , ,s19,")).toEqual({
      sprintId: { in: ["s18", "s19"] },
    });
  });

  it("«all» mezclado con un sprint no anula el recorte", () => {
    /*
      No debería llegar así desde la interfaz —«all» es la lista vacía—, pero
      una URL escrita a mano puede traerlo, y que «all» ganara dejaría un filtro
      puesto que no filtra nada.
    */
    expect(whereForSprints("all,s19")).toEqual({ sprintId: { in: ["s19"] } });
  });
});
