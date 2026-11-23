/**
 * Vacía el trabajo cargado dejando la configuración en pie.
 *
 * Borra proyectos, fases, tareas, sprints y todo lo que cuelga de ellos.
 * Conserva usuarios, squads, roadmaps, categorías y los factores de estimación:
 * así nadie pierde su acceso ni hay que reconfigurar el squad para volver a
 * empezar.
 *
 * El corte entre las dos listas es "trabajo" contra "configuración".
 *
 * Escribe con `pg` y no con Prisma a propósito: el cliente tiene una extensión
 * de borrado lógico que convierte `delete` en `update`, y acá hace falta que
 * las filas se vayan de verdad.
 *
 * Uso:
 *   npm run db:reset:work            # ensayo: cuenta todo y revierte
 *   npm run db:reset:work -- --yes   # aplica
 *   npm run db:reset:work -- --sql   # imprime el SQL, sin conectarse
 *
 * El modo `--sql` existe para producción: `tsx` no está en la imagen y el
 * contenedor de Postgres no publica puerto, así que allá esto corre como
 * `docker compose exec -T postgres psql`. Que el SQL salga de la misma lista
 * evita que las dos vías se desincronicen.
 */
import "dotenv/config";
import pg from "pg";

const APPLY = process.argv.includes("--yes");
const SQL_ONLY = process.argv.includes("--sql");

/**
 * Orden de borrado.
 *
 * Casi todo cae en cascada desde `Project`, pero hay tres tablas que hay que
 * nombrar:
 *  - `AdHocRequest` tiene la FK en SET NULL, así que la cascada la dejaría
 *    huérfana con `projectId` en null en vez de borrarla.
 *  - `Notification` y `ActivityLog` referencian entidades por id sin FK, así
 *    que sobrevivirían apuntando a cosas que ya no existen.
 */
const TABLES = [
  {
    name: "Notification",
    why: "avisos sobre tareas que dejan de existir",
  },
  {
    name: "ActivityLog",
    why: "auditoría de entidades que dejan de existir",
  },
  {
    name: "AdHocRequest",
    why: "su FK es SET NULL: la cascada la dejaría huérfana",
  },
  {
    name: "Sprint",
    why: "arrastra las capacidades cargadas por persona",
  },
  {
    name: "Project",
    why: "arrastra fases, tareas, asignaciones, relaciones, bloqueos, hitos, riesgos, KPIs, comentarios, adjuntos, miembros y dependencias",
  },
] as const;

/** Tablas que se conservan, con lo que hay en cada una. */
const KEPT = [
  "User",
  "Account",
  "Session",
  "Squad",
  "Roadmap",
  "Category",
  "EstimationFactor",
] as const;

async function count(c: pg.Client, table: string): Promise<number> {
  const r = await c.query(`SELECT count(*)::int AS n FROM "${table}"`);
  return r.rows[0].n as number;
}

/** Las mismas sentencias que ejecuta el script, para correrlas con psql. */
function printSql(): void {
  console.log("BEGIN;");
  for (const t of TABLES) {
    console.log(`DELETE FROM "${t.name}";   -- ${t.why}`);
  }
  console.log('UPDATE "Roadmap" SET progress = NULL, "derivedProgress" = 0;');
  console.log("COMMIT;");
  console.log("-- Verificación (tiene que dar 0 en las tres):");
  console.log(
    'SELECT (SELECT count(*) FROM "Project") AS proyectos,' +
      ' (SELECT count(*) FROM "Task") AS tareas,' +
      ' (SELECT count(*) FROM "Sprint") AS sprints;'
  );
}

async function main() {
  if (SQL_ONLY) {
    printSql();
    return;
  }

  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) {
    throw new Error("Falta DATABASE_URL_UNPOOLED (ver .env.example).");
  }

  const client = new pg.Client({
    connectionString,
    ssl: connectionString.includes("localhost")
      ? undefined
      : { rejectUnauthorized: false },
  });
  await client.connect();

  const host = new URL(connectionString.replace(/^postgres/, "http")).host;
  console.log(`→ ${host} · base ${await current(client)}`);
  console.log(APPLY ? "  MODO: aplicar\n" : "  MODO: ensayo (revierte al final)\n");

  await client.query("BEGIN");
  try {
    console.log("Se borra:");
    let borradas = 0;
    for (const t of TABLES) {
      const antes = await count(client, t.name);
      const r = await client.query(`DELETE FROM "${t.name}"`);
      const n = r.rowCount ?? 0;
      borradas += n;
      // El total de la cascada no lo reporta Postgres: se ve en el recuento
      // final de las tablas dependientes.
      console.log(`  ${t.name.padEnd(14)} ${String(antes).padStart(5)} filas   (${t.why})`);
    }

    // Los roadmaps quedan, pero su avance era el de proyectos que ya no están.
    const rm = await client.query(
      `UPDATE "Roadmap" SET progress = NULL, "derivedProgress" = 0`
    );
    console.log(`\n  Roadmap        ${String(rm.rowCount ?? 0).padStart(5)} filas con el avance reseteado`);

    console.log("\nQueda en pie:");
    for (const t of KEPT) {
      console.log(`  ${t.padEnd(18)} ${String(await count(client, t)).padStart(5)} filas`);
    }

    console.log("\nVerificación de que no quedó trabajo suelto:");
    const leftovers = [
      "Project",
      "Phase",
      "Task",
      "TaskAssignee",
      "TaskRelation",
      "Sprint",
      "SprintCapacity",
      "Blocker",
      "Milestone",
      "Risk",
      "Kpi",
      "Comment",
      "Attachment",
      "ProjectMember",
      "ProjectDependency",
      "AdHocRequest",
      "Notification",
      "ActivityLog",
    ];
    let sucias = 0;
    for (const t of leftovers) {
      const n = await count(client, t);
      if (n > 0) {
        sucias += 1;
        console.log(`  ✗ ${t}: ${n} filas`);
      }
    }
    if (sucias === 0) {
      // El número sale de la lista: hardcodearlo lo dejaba viejo cada vez que
      // se sumaba una tabla.
      console.log(
        `  ✓ las ${leftovers.length} tablas de trabajo quedaron vacías`
      );
    }

    if (APPLY) {
      await client.query("COMMIT");
      console.log(`\n✓ Aplicado. ${borradas} filas borradas directamente, más las de cascada.`);
    } else {
      await client.query("ROLLBACK");
      console.log("\n↩ Ensayo revertido. Nada cambió.");
      console.log("  Para aplicar: npm run db:reset:work -- --yes");
      console.log("  En producción, ANTES: /usr/local/bin/backup-db.sh");
    }

    if (sucias > 0) process.exitCode = 1;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

async function current(c: pg.Client): Promise<string> {
  const r = await c.query("SELECT current_database() AS d");
  return r.rows[0].d as string;
}

main().catch((err) => {
  console.error("✗", err instanceof Error ? err.message : err);
  process.exit(1);
});
