/**
 * Encuentra y repara los huérfanos que dejó la cascada que nunca corría.
 *
 * `onDelete: Cascade` lo ejecuta Postgres al borrar la fila; como acá borrar se
 * convierte en marcar, la fila nunca se iba y la cascada nunca corría. Los hijos
 * quedaban vivos con el padre eliminado: invisibles como proyecto, visibles como
 * tareas en el tablero y como horas en la capacidad del período.
 *
 * La extensión ya no los produce. Éste limpia los que quedaron de antes.
 *
 * A cada huérfano se le pone **la fecha de eliminación de su padre**, no la de
 * hoy: es la que le habría correspondido si la cascada hubiera funcionado, y así
 * el conjunto que cayó junto se puede reconocer más adelante.
 *
 * Uso:
 *   npx tsx scripts/repair-orphans.ts          # sólo informa, no escribe
 *   npx tsx scripts/repair-orphans.ts --yes    # repara
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * Copiada de `CASCADE_ON_SOFT_DELETE` en src/lib/prisma.ts, que a su vez está
 * copiada del esquema. Si agregás una relación en cascada, va en los tres lados.
 */
const CASCADAS: { padre: string; hijo: string; fk: string }[] = [
  { padre: "Roadmap", hijo: "Project", fk: "roadmapId" },
  { padre: "Project", hijo: "Phase", fk: "projectId" },
  { padre: "Project", hijo: "Task", fk: "projectId" },
  { padre: "Project", hijo: "Milestone", fk: "projectId" },
  { padre: "Project", hijo: "Risk", fk: "projectId" },
  { padre: "Project", hijo: "Blocker", fk: "projectId" },
  { padre: "Project", hijo: "Kpi", fk: "projectId" },
  { padre: "Project", hijo: "Comment", fk: "projectId" },
  { padre: "Task", hijo: "Task", fk: "parentId" },
  { padre: "Task", hijo: "Blocker", fk: "taskId" },
  { padre: "Task", hijo: "Comment", fk: "taskId" },
];

const APLICAR = process.argv.includes("--yes");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

/** Vivos cuyo padre está eliminado, para una relación. */
function consulta(c: (typeof CASCADAS)[number], contar: boolean) {
  const campos = contar
    ? "count(*)::int AS n"
    : `h.id, p."deletedAt" AS "padreDeletedAt"`;
  return `
    SELECT ${campos}
    FROM "${c.hijo}" h
    JOIN "${c.padre}" p ON p.id = h."${c.fk}"
    WHERE h."deletedAt" IS NULL AND p."deletedAt" IS NOT NULL
  `;
}

async function main() {
  console.log(
    APLICAR
      ? "→ Reparando huérfanos (se escribe en la base)\n"
      : "→ Ensayo: sólo se informa, no se escribe. Agregá --yes para aplicar.\n"
  );

  let totalGeneral = 0;
  // Se repite hasta que una pasada no encuentre nada: reparar un padre puede
  // convertir a sus hijos en huérfanos de la pasada siguiente (un proyecto que
  // cae arrastra tareas, y esas tareas arrastran sus bloqueos).
  for (let pasada = 1; ; pasada++) {
    let enEstaPasada = 0;

    for (const c of CASCADAS) {
      const filas = (await prisma.$queryRawUnsafe(
        consulta(c, false)
      )) as { id: string; padreDeletedAt: Date }[];
      if (filas.length === 0) continue;

      enEstaPasada += filas.length;
      console.log(
        `  pasada ${pasada} · ${c.hijo} sin ${c.padre} vivo: ${filas.length}`
      );

      if (APLICAR) {
        // Uno por uno porque cada huérfano hereda la fecha de SU padre, que no
        // es la misma para todos.
        for (const f of filas) {
          await prisma.$executeRawUnsafe(
            `UPDATE "${c.hijo}" SET "deletedAt" = $1 WHERE id = $2`,
            f.padreDeletedAt,
            f.id
          );
        }
      }
    }

    totalGeneral += enEstaPasada;
    if (enEstaPasada === 0) break;
    if (!APLICAR) {
      console.log(
        "\n  (en ensayo no se repite: sin escribir, la pasada siguiente" +
          " encontraría lo mismo)"
      );
      break;
    }
    if (pasada > 20) throw new Error("Demasiadas pasadas; hay un ciclo.");
  }

  console.log(
    totalGeneral === 0
      ? "\n✓ No hay huérfanos."
      : `\n${APLICAR ? "✓ Reparados" : "Encontrados"}: ${totalGeneral}`
  );
}

main()
  .catch((e) => {
    console.error("✗ Error:", e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
