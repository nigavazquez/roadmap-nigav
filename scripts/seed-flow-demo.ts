/**
 * Datos de demostración para la vista Flow, **sólo en la base local**.
 *
 * Plataforma en local tiene un proyecto y ningún sprint, y con eso el grafo es
 * una línea. Esto carga un año de sprints y once proyectos con la forma que
 * tiene el trabajo de Plataforma: mucho en paralelo, poca gente, un par de
 * dependencias —una violada— y lo abierto que ya debió cerrar.
 *
 * Todo lo que crea lleva `externalSource = 'flow-demo'`, y `--down` lo borra.
 * Se niega a correr si `DATABASE_URL` no apunta a localhost: no hay stage, y
 * producción es el ambiente.
 *
 * Uso:
 *   npx tsx scripts/seed-flow-demo.ts          # carga (borra antes lo anterior)
 *   npx tsx scripts/seed-flow-demo.ts --down   # sólo borra
 */
import "dotenv/config";
import pg from "pg";

const SOURCE = "flow-demo";
const url = process.env.DATABASE_URL ?? "";
const host = (() => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
})();
if (!["localhost", "127.0.0.1"].includes(host)) {
  console.error(`Me niego: DATABASE_URL apunta a "${host || "?"}", no a localhost.`);
  process.exit(1);
}

/** PRNG determinista: la demo sale igual cada vez. */
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

const day = (s: string) => new Date(`${s}T12:00:00Z`);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const TODAY = day(new Date().toISOString().slice(0, 10));

type Demo = {
  key: string;
  name: string;
  status: string;
  start: string;
  end: string | null;
  tasks: number;
  after?: string;
};

const PROJECTS: Demo[] = [
  { key: "lz", name: "Landing zone AWS v2", status: "COMPLETED", start: "2026-04-06", end: "2026-06-12", tasks: 10 },
  { key: "data", name: "Data platform ingest", status: "IN_PROGRESS", start: "2026-04-20", end: "2026-10-09", tasks: 14 },
  { key: "obs", name: "Unified observability", status: "IN_PROGRESS", start: "2026-05-04", end: "2026-09-18", tasks: 12 },
  { key: "sso", name: "Internal SSO", status: "COMPLETED", start: "2026-05-18", end: "2026-07-24", tasks: 8 },
  { key: "iam", name: "IAM hardening", status: "CANCELLED", start: "2026-06-01", end: "2026-07-10", tasks: 4 },
  { key: "fargate", name: "Fargate migration", status: "IN_PROGRESS", start: "2026-06-15", end: "2026-10-30", tasks: 12, after: "lz" },
  { key: "cicd", name: "Standard CI/CD pipeline", status: "IN_PROGRESS", start: "2026-07-06", end: "2026-10-16", tasks: 10 },
  { key: "finops", name: "FinOps dashboard", status: "COMPLETED", start: "2026-07-20", end: "2026-09-04", tasks: 6 },
  { key: "dr", name: "Backups & DR", status: "IN_PROGRESS", start: "2026-08-03", end: null, tasks: 7 },
  { key: "mcp", name: "MCP gateway", status: "IN_PROGRESS", start: "2026-08-31", end: "2026-11-13", tasks: 9, after: "fargate" },
  { key: "secrets", name: "Secret management", status: "PLANNED", start: "2026-10-12", end: "2026-11-27", tasks: 6, after: "cicd" },
];

async function main() {
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("BEGIN");
    // La auditoría no cuelga de la tarea por FK: se borra a mano.
    await db.query(`DELETE FROM "ActivityLog" WHERE "entityId" LIKE 'flowdemo-%'`);
    await db.query(`DELETE FROM "Project" WHERE "externalSource" = $1`, [SOURCE]);
    await db.query(`DELETE FROM "Sprint" WHERE "externalSource" = $1`, [SOURCE]);
    if (process.argv.includes("--down")) {
      await db.query("COMMIT");
      console.log("Demo de Flow borrada.");
      return;
    }

    const { rows: roadmaps } = await db.query(
      `SELECT r.id FROM "Roadmap" r JOIN "Squad" s ON s.id = r."squadId"
       WHERE s.name = 'Platform' AND r."deletedAt" IS NULL LIMIT 1`
    );
    if (roadmaps.length === 0) throw new Error("No hay roadmap del squad Platform en local.");
    const roadmapId = roadmaps[0].id as string;

    const { rows: people } = await db.query(
      `SELECT id FROM "User" WHERE "deletedAt" IS NULL AND coalesce(name, email) NOT LIKE 'ZZZ%'
       ORDER BY "createdAt" LIMIT 4`
    );
    if (people.length === 0) throw new Error("No hay usuarios en local.");
    // La primera persona carga con más: es el paralelismo aparente que la vista tiene que mostrar.
    const pickOwner = () => people[rand() < 0.45 ? 0 : 1 + Math.floor(rand() * (people.length - 1))]?.id ?? people[0].id;

    // Sprints de dos semanas, todo 2026, si el calendario local está vacío.
    const { rows: existing } = await db.query(`SELECT count(*)::int n FROM "Sprint" WHERE year = 2026`);
    if (existing[0].n === 0) {
      let s = day("2026-01-05");
      for (let i = 1; i <= 26; i++) {
        await db.query(
          `INSERT INTO "Sprint" (id, name, year, number, "startDate", "endDate", "externalSource", "externalId", "updatedAt")
           VALUES ($1, $2, 2026, $3, $4, $5, $6, $7, now())`,
          [`flowdemo-s${i}`, `Sprint ${i}`, i, s, addDays(s, 11), SOURCE, `s${i}`]
        );
        s = addDays(s, 14);
      }
    }

    const ids = new Map<string, string>();
    let taskN = 0;
    for (const p of PROJECTS) {
      const id = `flowdemo-${p.key}`;
      ids.set(p.key, id);
      const start = day(p.start);
      const end = p.end ? day(p.end) : null;
      const closed = p.status === "COMPLETED" || p.status === "CANCELLED";
      await db.query(
        `INSERT INTO "Project" (id, "roadmapId", name, status, progress, "plannedStart", "plannedEnd",
           "actualStart", "actualEnd", destinations, "externalSource", "externalId", "updatedAt")
         VALUES ($1, $2, $3, $4, 0, $5, $6, $5, $7, '{}', $8, $9, now())`,
        [id, roadmapId, p.name, p.status, start, end, closed ? end : null, SOURCE, p.key]
      );

      // Tareas repartidas a lo largo de la rama; sin fin, hasta dos meses después de hoy.
      const span = ((end ?? addDays(TODAY, 60)).getTime() - start.getTime()) / 86_400_000;
      let done = 0;
      for (let i = 0; i < p.tasks; i++) {
        const due = addDays(start, Math.round(((i + 1) / p.tasks) * span));
        const s = addDays(due, -7 - Math.floor(rand() * 10));
        let status: string;
        let completed: Date | null = null;
        if (p.status === "CANCELLED") status = due < TODAY && rand() < 0.5 ? "COMPLETED" : "CANCELLED";
        else if (p.status === "COMPLETED") status = "COMPLETED";
        else if (due < TODAY) status = rand() < 0.8 ? "COMPLETED" : "IN_PROGRESS";
        else status = s < TODAY ? "IN_PROGRESS" : "NOT_STARTED";
        if (status === "COMPLETED") {
          completed = addDays(due, Math.floor(rand() * 6) - 2);
          done += 1;
        }
        taskN += 1;
        const taskId = `flowdemo-t${taskN}`;
        await db.query(
          `INSERT INTO "Task" (id, "projectId", title, status, progress, "startDate", "dueDate",
             "completedAt", "actualEnd", "externalSource", "externalId", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $10, now())`,
          [taskId, id, `${p.name} · step ${i + 1}`, status, status === "COMPLETED" ? 100 : 0, s, due, completed, SOURCE, taskId]
        );
        await db.query(
          `INSERT INTO "TaskAssignee" (id, "taskId", "userId", "isOwner") VALUES ($1, $2, $3, true)`,
          [`flowdemo-a${taskN}`, taskId, pickOwner()]
        );
      }
      await db.query(`UPDATE "Project" SET progress = $2 WHERE id = $1`, [id, Math.round((done / p.tasks) * 100)]);
    }

    for (const p of PROJECTS) {
      if (!p.after) continue;
      await db.query(
        `INSERT INTO "ProjectDependency" (id, "projectId", "dependsOnId") VALUES ($1, $2, $3)`,
        [`flowdemo-d-${p.key}`, ids.get(p.key), ids.get(p.after)]
      );
    }

    const tickets = await seedAgenticTickets(db, ids, people.map((p) => p.id as string));
    await seedShowcase(db, roadmapId, people.map((p) => p.id as string));

    await db.query("COMMIT");
    console.log(
      `Demo de Flow cargada: ${PROJECTS.length} proyectos, ${taskN} tareas y ${tickets} tickets agénticos.`
    );
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    await db.end();
  }
}

/**
 * Un mes de tickets como los deja el ciclo `platform-flow`: IN_PROGRESS al
 * arrancar, IN_REVIEW al abrir el PR, COMPLETED al cerrar, y notas de bitácora
 * mientras el agente construye. Algunos rebotan de revisión, algunos esperan
 * días a que alguien los mire y dos quedan colgados.
 */
async function seedAgenticTickets(db: pg.Client, projectIds: Map<string, string>, people: string[]) {
  const H = 3_600_000;
  const now = Date.now();
  const hosts = ["data", "obs", "fargate", "cicd", "dr", "mcp"].map((k) => projectIds.get(k)!);
  const operators = people.slice(0, 3);
  let n = 0;

  const log = async (taskId: string, at: number, from: string, to: string, actor: string) =>
    db.query(
      `INSERT INTO "ActivityLog" (id, "actorId", action, "entityType", "entityId", field, "oldValue", "newValue", "createdAt")
       VALUES ($1, $2, 'STATUS_CHANGE', 'Task', $3, 'status', $4, $5, $6)`,
      [`flowdemo-l${taskId}-${at}`, actor, taskId, from, to, new Date(at)]
    );
  const note = async (taskId: string, at: number, actor: string, i: number) =>
    db.query(
      `INSERT INTO "Comment" (id, "authorId", "taskId", kind, content, mentions, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, 'AGENT', $4, '{}', $5, $5)`,
      [`flowdemo-c${taskId}-${i}`, actor, taskId, "Avance del agente (demo).", new Date(at)]
    );

  for (let i = 0; i < 38; i++) {
    n += 1;
    const id = `flowdemo-k${n}`;
    const project = hosts[i % hosts.length];
    // El primer operador sostiene más agentes: es la palanca que la vista mide.
    const owner = operators[rand() < 0.5 ? 0 : 1 + Math.floor(rand() * (operators.length - 1))] ?? people[0];
    const stall = i === 7 || i === 23;
    // Uno de cada cinco arrancó en el último día y medio: es lo que está en vuelo hoy.
    const recent = i % 5 === 0;
    const start = stall
      ? now - (70 + rand() * 40) * H
      : now - (recent ? rand() * 36 : rand() * 29 * 24) * H;

    // Etapas: construir, revisar, a veces rebotar y volver a revisar.
    const plan: [string, number][] = [["IN_PROGRESS", 2 + rand() * 26]];
    plan.push(["IN_REVIEW", 1 + rand() * (rand() < 0.25 ? 70 : 18)]);
    if (rand() < 0.22) plan.push(["IN_PROGRESS", 2 + rand() * 10], ["IN_REVIEW", 1 + rand() * 16]);
    if (stall) plan.splice(1);

    let t = start;
    let prev = "NOT_STARTED";
    let status = "COMPLETED";
    const trail: [number, string, string][] = [];
    const notes: number[] = [];
    for (const [stage, hours] of plan) {
      if (t > now) break;
      trail.push([t, prev, stage]);
      status = stage;
      prev = stage;
      const end = t + hours * H;
      if (stage === "IN_PROGRESS") {
        // Una sesión colgada deja de escribir a las pocas horas.
        const stop = stall ? t + 6 * H : Math.min(end, now);
        for (let at = t + H; at < stop; at += (2 + rand() * 4) * H) notes.push(at);
      }
      t = end;
    }
    const done = !stall && t <= now;
    if (done) {
      trail.push([t, prev, "COMPLETED"]);
      status = "COMPLETED";
    }

    await db.query(
      `INSERT INTO "Task" (id, "projectId", title, code, status, progress, "startDate", "completedAt", "actualEnd",
         "externalSource", "externalId", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $1, $10)`,
      [
        id,
        project,
        `Ticket agéntico ${n}`,
        `FLOW-${100 + n}`,
        status,
        done ? 100 : 0,
        new Date(start),
        done ? new Date(t) : null,
        SOURCE,
        new Date(done ? t : now),
      ]
    );
    await db.query(`INSERT INTO "TaskAssignee" (id, "taskId", "userId", "isOwner") VALUES ($1, $2, $3, true)`, [
      `flowdemo-ka${n}`,
      id,
      owner,
    ]);
    for (const [at, from, to] of trail) await log(id, Math.round(at), from, to, owner);
    for (const [j, at] of notes.entries()) await note(id, Math.round(at), owner, j);
  }
  return n;
}

/**
 * Un proyecto con forma de grafo, para el mapa: tres fases, precedencias
 * cargadas, y un poco de todo encima —lo hecho, un agente construyendo, uno
 * colgado, algo esperando revisión, lo listo sin tomar, una precedencia violada
 * y un bloqueo—.
 */
async function seedShowcase(db: pg.Client, roadmapId: string, people: string[]) {
  const H = 3_600_000;
  const now = Date.now();
  const id = "flowdemo-rollout";
  await db.query(
    `INSERT INTO "Project" (id, "roadmapId", name, status, progress, "plannedStart", "plannedEnd", destinations,
       "externalSource", "externalId", "updatedAt", key)
     VALUES ($1, $2, 'Agent platform rollout', 'IN_PROGRESS', 0, $3, $4, '{}', $5, 'rollout', now(), 'ROLL')`,
    [id, roadmapId, new Date(now - 20 * 24 * H), new Date(now + 30 * 24 * H), SOURCE]
  );
  const phases = ["Discovery", "Build", "Rollout"];
  for (const [i, name] of phases.entries()) {
    await db.query(
      `INSERT INTO "Phase" (id, "projectId", name, "order", "updatedAt") VALUES ($1, $2, $3, $4, now())`,
      [`${id}-ph${i}`, id, name, i + 1]
    );
  }

  // [n, fase, título, estado, predecesoras, notas de agente, horas desde el último rastro]
  const plan: [number, number, string, string, number[], number, number][] = [
    [1, 0, "Inventory current services", "COMPLETED", [], 4, 400],
    [2, 0, "Define target architecture", "COMPLETED", [1], 6, 300],
    [3, 0, "Security review of the design", "COMPLETED", [2], 0, 250],
    [4, 1, "Terraform module: VPC", "COMPLETED", [2], 5, 120],
    [5, 1, "Terraform module: ECS cluster", "IN_PROGRESS", [4], 7, 1],
    [6, 1, "Secrets in Parameter Store", "IN_REVIEW", [3], 3, 20],
    [7, 1, "CI pipeline template", "IN_PROGRESS", [2], 2, 70],
    [8, 1, "Observability baseline", "NOT_STARTED", [4], 0, 200],
    [9, 1, "Service mesh spike", "NOT_STARTED", [2], 0, 200],
    [10, 1, "Blue/green deploy", "NOT_STARTED", [5, 7], 0, 200],
    [11, 1, "Cost alarms", "IN_PROGRESS", [8], 0, 5],
    [12, 2, "Pilot: billing service", "NOT_STARTED", [10, 6], 0, 200],
    [13, 2, "Runbooks", "NOT_STARTED", [3], 0, 200],
    [14, 2, "Migrate remaining services", "NOT_STARTED", [12], 0, 200],
    [15, 2, "Decommission legacy", "NOT_STARTED", [14], 0, 200],
    [16, 2, "Access review", "BLOCKED", [6], 0, 30],
  ];
  for (const [n, ph, title, status, , notes, idle] of plan) {
    const taskId = `${id}-t${n}`;
    const last = new Date(now - idle * H);
    await db.query(
      `INSERT INTO "Task" (id, "projectId", "phaseId", title, code, status, progress, "completedAt",
         "externalSource", "externalId", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $1, $10)`,
      [taskId, id, `${id}-ph${ph}`, title, `ROLL-${n}`, status, status === "COMPLETED" ? 100 : 0,
        status === "COMPLETED" ? last : null, SOURCE, last]
    );
    await db.query(`INSERT INTO "TaskAssignee" (id, "taskId", "userId", "isOwner") VALUES ($1, $2, $3, true)`, [
      `${taskId}-a`,
      taskId,
      people[n % people.length],
    ]);
    for (let j = 0; j < notes; j++) {
      const at = new Date(now - (idle + (notes - j - 1) * 3) * H);
      await db.query(
        `INSERT INTO "Comment" (id, "authorId", "taskId", kind, content, mentions, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, 'AGENT', 'Avance del agente (demo).', '{}', $4, $4)`,
        [`${taskId}-c${j}`, people[n % people.length], taskId, at]
      );
    }
  }
  // Horas estimadas y vencimiento (días desde hoy) por tarea: dan la holgura del
  // camino crítico y lo atrasado. Dos quedan vencidas a propósito.
  const effort: Record<number, [number, number]> = {
    5: [24, 3], 6: [8, -2], 7: [32, -1], 8: [16, 6], 9: [12, 10], 10: [24, 12],
    11: [8, 4], 12: [40, 20], 13: [8, 15], 14: [64, 30], 15: [16, 34], 16: [4, 8],
  };
  for (const [n, [hours, due]] of Object.entries(effort)) {
    await db.query(`UPDATE "Task" SET "estimatedHours" = $2, "dueDate" = $3 WHERE id = $1`, [
      `${id}-t${n}`,
      hours,
      new Date(now + due * 24 * H),
    ]);
  }
  // Secrets volvió una vez de revisión antes de volver a quedar esperando.
  const rebote = [
    ["IN_PROGRESS", 70],
    ["IN_REVIEW", 50],
    ["IN_PROGRESS", 40],
    ["IN_REVIEW", 20],
  ] as const;
  let prev = "NOT_STARTED";
  for (const [to, hoursAgo] of rebote) {
    await db.query(
      `INSERT INTO "ActivityLog" (id, "actorId", action, "entityType", "entityId", field, "oldValue", "newValue", "createdAt")
       VALUES ($1, $2, 'STATUS_CHANGE', 'Task', $3, 'status', $4, $5, $6)`,
      [`flowdemo-l-${id}-t6-${hoursAgo}`, people[6 % people.length], `${id}-t6`, prev, to, new Date(now - hoursAgo * H)]
    );
    prev = to;
  }

  for (const [n, , , , deps] of plan) {
    for (const d of deps) {
      // En `PRECEDES`, `taskId` es la predecesora.
      await db.query(
        `INSERT INTO "TaskRelation" (id, "taskId", "dependsOnId", kind) VALUES ($1, $2, $3, 'PRECEDES')`,
        [`${id}-r${d}-${n}`, `${id}-t${d}`, `${id}-t${n}`]
      );
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
