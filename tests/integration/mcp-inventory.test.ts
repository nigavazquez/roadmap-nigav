// @vitest-environment node
import "dotenv/config";
import { describe, expect, it } from "vitest";
import { TOOLS } from "@mcp/tools";
import { groupTools, summarizeTools } from "@mcp/inventory";

/**
 * La pantalla de administración documenta el MCP derivando la lista del código.
 * Estas pruebas fijan esa propiedad: si alguien agrega una tool sin título, sin
 * descripción, o una de borrado, la pantalla lo mostraría mal y esto falla
 * antes.
 */
describe("inventario de tools para la pantalla de administración", () => {
  const resumen = summarizeTools(TOOLS);

  it("resume todas las tools registradas, sin perder ninguna", () => {
    expect(resumen).toHaveLength(TOOLS.length);
    expect(new Set(resumen.map((t) => t.name)).size).toBe(TOOLS.length);
  });

  it("toda tool tiene título y descripción para mostrar", () => {
    for (const t of resumen) {
      expect(t.title.trim(), `${t.name} sin título`).not.toBe("");
      expect(t.description.trim(), `${t.name} sin descripción`).not.toBe("");
    }
  });

  it("extrae los parámetros de entrada de cada tool", () => {
    const whoami = resumen.find((t) => t.name === "whoami")!;
    expect(whoami.inputs).toEqual([]);
    const getTask = resumen.find((t) => t.name === "get_task")!;
    expect(getTask.inputs.length).toBeGreaterThan(0);
  });

  it("el corte entre lectura y escritura suma el total", () => {
    const { readOnly, write } = groupTools(resumen);
    expect(readOnly.length + write.length).toBe(TOOLS.length);
    expect(readOnly.length).toBeGreaterThan(0);
    expect(write.length).toBeGreaterThan(0);
  });

  it("las de escritura no están marcadas como sólo lectura", () => {
    // Marcar una escritura como readOnly haría que un cliente la apruebe sin
    // preguntar, que es exactamente lo que no se quiere.
    const { write } = groupTools(resumen);
    for (const t of write) expect(t.readOnly).toBe(false);
  });

  it("no hay ninguna tool de borrado", () => {
    // Lo pide la spec de la capacidad `mcp-server`.
    const sospechosas = resumen.filter((t) =>
      /delete|destroy|remove|purge|drop/i.test(t.name)
    );
    expect(sospechosas.map((t) => t.name)).toEqual([]);
  });

  it("las personas se indican por correo y no por identificador", () => {
    // Si aparece un parámetro `userId` en vez de un email, la documentación de
    // la pantalla estaría mintiendo.
    const conUserId = resumen.filter((t) =>
      t.inputs.some((i) => /^(userId|ownerId|assigneeId)$/.test(i))
    );
    expect(conUserId.map((t) => t.name)).toEqual([]);
  });
});

/**
 * La documentación del servidor MCP lista las tools a mano, y una lista escrita
 * a mano se separa del código sin que nadie se entere: fue exactamente lo que
 * pasó al agregar `list_process_templates`, que existía y funcionaba mientras
 * la tabla de `docs/mcp.md` seguía sin nombrarla.
 *
 * Que la doc se escriba a mano está bien —dice **por qué** sirve cada tool, que
 * no se deriva del código—. Lo que no puede pasar es que se olvide una.
 */
describe("docs/mcp.md no se queda atrás del código", () => {
  it("nombra todas las tools registradas", async () => {
    const { readFile } = await import("node:fs/promises");
    const doc = await readFile(
      new URL("../../docs/mcp.md", import.meta.url),
      "utf8"
    );
    const faltantes = TOOLS.map((t) => t.name).filter(
      (name) => !doc.includes(`\`${name}\``)
    );
    expect(
      faltantes,
      `sin documentar en docs/mcp.md: ${faltantes.join(", ")}`
    ).toEqual([]);
  });
});
