// @vitest-environment node
import "dotenv/config";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";

/**
 * Toda tabla lleva RLS habilitada.
 *
 * Es un piso, no el control de acceso: el rol con el que conecta la app tiene
 * BYPASSRLS y el aislamiento por tribu lo hace el código —está probado en
 * `tribe-visibility`—. Lo que esto garantiza es que cualquier **otro** rol que
 * llegue a la base (una herramienta de BI, un usuario de sólo lectura creado a
 * mano, una API de datos) empiece en denegar-todo en vez de en ver-todo.
 *
 * Existe porque ya falló una vez sin que nadie lo notara: `TaskRelation` salió
 * de renombrar `TaskDependency` y quedó sin la marca. Una regla que depende de
 * que alguien se acuerde en cada migración no es una regla.
 */
describe("aislamiento en la base", () => {
  it("ninguna tabla del esquema public quedó sin RLS", async () => {
    const filas = await prisma.$queryRaw<{ tabla: string }[]>`
      SELECT c.relname AS tabla
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND NOT c.relrowsecurity
      ORDER BY 1
    `;
    expect(filas.map((f) => f.tabla)).toEqual([]);
  });
});
