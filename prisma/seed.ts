import "dotenv/config";
import type { Category, Roadmap, Squad } from "@prisma/client";
import { findOrRestore } from "../src/lib/identity";
import { PrismaClient, Priority, ProjectStatus, WorkKind } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * Seed inicial: roadmap "Q3 2026 – Infraestructura IT" con sus 4 iniciativas
 * y las tareas sugeridas. Idempotente: se puede ejecutar varias veces.
 *
 * Ejecutar con: `npm run db:seed` (Prisma carga las variables de .env).
 */
const connectionString =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "Falta DATABASE_URL_UNPOOLED o DATABASE_URL para ejecutar el seed."
  );
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

interface ProjectSeed {
  name: string;
  category: string;
  priority: Priority;
  status: ProjectStatus;
  objective: string;
  problem: string;
  businessImpact: string;
  tasks: string[];
}

const CATEGORIES = [
  { name: "Seguridad & IAM", color: "#6366f1" },
  { name: "Identidad & Accesos", color: "#0ea5e9" },
  { name: "Redes & Conectividad", color: "#22c55e" },
  { name: "Optimización & Costos", color: "#f59e0b" },
];

const PROJECTS: ProjectSeed[] = [
  {
    name: "Gobernanza IAM",
    category: "Seguridad & IAM",
    priority: "CRITICAL",
    status: "IN_PROGRESS",
    objective:
      "Centralizar y mejorar el control de accesos a aplicaciones corporativas.",
    problem:
      "Accesos dispersos y sin revisión periódica que aumentan el riesgo de seguridad.",
    businessImpact:
      "Reducción de superficie de riesgo y cumplimiento de controles de acceso.",
    tasks: [
      "Relevar todas las aplicaciones utilizadas.",
      "Identificar propietarios de cada aplicación.",
      "Identificar usuarios con acceso.",
      "Clasificar aplicaciones por criticidad.",
      "Definir matriz de roles y permisos.",
      "Detectar accesos innecesarios.",
      "Crear proceso de alta, modificación y baja.",
      "Implementar revisiones periódicas de acceso.",
      "Documentar responsables y procedimientos.",
      "Definir indicadores de cumplimiento.",
    ],
  },
  {
    name: "Mejoras en onboarding y offboarding",
    category: "Identidad & Accesos",
    priority: "HIGH",
    status: "PLANNED",
    objective:
      "Automatizar y controlar el ciclo de vida de los usuarios desde su ingreso hasta su salida.",
    problem:
      "Procesos manuales de alta y baja propensos a errores y demoras.",
    businessImpact:
      "Menor tiempo de aprovisionamiento y revocación segura de accesos.",
    tasks: [
      "Relevar el proceso actual.",
      "Identificar puntos manuales y errores frecuentes.",
      "Mejorar el portal de solicitudes de alta y baja.",
      "Registrar las aplicaciones asignadas a cada usuario.",
      "Integrar solicitudes con la ticketera interna.",
      "Enviar notificaciones a responsables.",
      "Crear checklist automático de alta.",
      "Crear checklist automático de baja.",
      "Validar la devolución de activos.",
      "Revocar accesos.",
      "Generar evidencia de cierre.",
      "Crear indicadores de cumplimiento y tiempos.",
    ],
  },
  {
    name: "Recambio de networking por obsolescencia",
    category: "Redes & Conectividad",
    priority: "HIGH",
    status: "PLANNED",
    objective:
      "Actualizar componentes de red obsoletos y mejorar disponibilidad, capacidad y seguridad.",
    problem:
      "Equipos de red fuera de soporte que afectan disponibilidad y seguridad.",
    businessImpact:
      "Mayor disponibilidad y capacidad de la red, reduciendo riesgos operativos.",
    tasks: [
      "Relevar equipos actuales.",
      "Identificar equipos fuera de soporte.",
      "Revisar capacidad y utilización.",
      "Crear mapa de red actual.",
      "Definir arquitectura objetivo.",
      "Evaluar puntos de acceso.",
      "Evaluar switches.",
      "Solicitar cotizaciones.",
      "Definir presupuesto.",
      "Planificar ventanas de mantenimiento.",
      "Ejecutar instalación.",
      "Realizar pruebas de cobertura y rendimiento.",
      "Documentar nueva topología.",
      "Actualizar inventario.",
      "Generar informe de cierre.",
    ],
  },
  {
    name: "Consolidación de la baja de Monday",
    category: "Optimización & Costos",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    objective:
      "Finalizar la migración de procesos de Monday hacia soluciones internas o alternativas.",
    problem:
      "Procesos residuales en Monday que impiden concretar el ahorro comprometido.",
    businessImpact:
      "Ahorro de costos por cancelación de la suscripción y continuidad operativa.",
    tasks: [
      "Validar que todas las áreas hayan migrado.",
      "Identificar procesos pendientes.",
      "Confirmar responsables de las nuevas herramientas.",
      "Verificar respaldos de información.",
      "Documentar soluciones reemplazantes.",
      "Confirmar cancelación de la suscripción.",
      "Validar el ahorro obtenido.",
      "Realizar seguimiento posterior a la baja.",
      "Documentar lecciones aprendidas.",
    ],
  },
];

async function main() {
  console.log("→ Seed: administradores");
  // Los mismos de `ADMIN_EMAILS`. El nombre sale de la parte local del mail.
  const ADMINS: { email: string; name: string }[] = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .map((email) => ({ email, name: email.split("@")[0] }));
  /*
    Nacen SIN `isPlaceholder`, a diferencia del importador de ADO y del alta por
    invitación, que sí lo ponen porque crean gente que todavía no reclamó su
    cuenta. Es una excepción a propósito y no un olvido —el olvido equivalente
    en el alta por invitación fue un bug—: estos son el arranque de
    cualquier entorno, y el ingreso local de desarrollo no crea `Account`, así
    que marcarlos dejaría sin operar el servidor MCP en una máquina de
    desarrollo, donde nadie entra con Google.

    El precio es que un entorno recién sembrado tiene personas sin cuenta
    y sin marca, que es exactamente lo que `scripts/claim-signed-in-users.ts`
    informa —sin tocarlas— en su segundo bloque.
  */
  for (const a of ADMINS) {
    await prisma.user.upsert({
      where: { email: a.email },
      update: { role: "ADMIN", isActive: true },
      create: { email: a.email, name: a.name, role: "ADMIN" },
    });
    console.log(`  · Admin: ${a.name} <${a.email}>`);
  }

  console.log("→ Seed: categorías");
  for (const cat of CATEGORIES) {
    // El nombre es único sólo sobre lo no eliminado, así que ya no hay clave
    // por la cual hacer upsert. Además conviene: el seed es re-ejecutable, y
    // una categoría que alguien borró se recupera en vez de duplicarse.
    const { record } = await findOrRestore<Category>(
      prisma.category,
      { name: cat.name },
      cat
    );
    await prisma.category.update({
      where: { id: record.id },
      data: { color: cat.color },
    });
  }

  console.log("→ Seed: factores de estimación");
  // El equipo desarrolla con Claude Max, así que las estimaciones "clásicas"
  // sobreestiman. Estos factores son el punto de partida: se recalibran desde
  // Ajustes contra lo que efectivamente termina pasando.
  const FACTORS: { workKind: WorkKind; factor: number; notes: string }[] = [
    { workKind: "BUILD", factor: 0.5, notes: "Código nuevo: es donde más rinde el asistente." },
    { workKind: "INTEGRATION", factor: 0.65, notes: "Integraciones: el patrón se repite, pero hay que validar contra el sistema externo." },
    { workKind: "INFRA", factor: 0.75, notes: "Infra/IaC: el cuello de botella son los tiempos de aplicar y verificar." },
    { workKind: "TECH_DEBT", factor: 0.7, notes: "Deuda técnica: leer y entender lo existente se acelera bastante." },
    { workKind: "GOVERNANCE", factor: 0.9, notes: "Gobernanza: acordar con personas no se acelera." },
    { workKind: "DISCOVERY", factor: 0.9, notes: "Análisis: el límite es la disponibilidad de quien tiene el contexto." },
    { workKind: "OTHER", factor: 1.0, notes: "Sin clasificar: no se ajusta." },
  ];
  for (const f of FACTORS) {
    await prisma.estimationFactor.upsert({
      where: { workKind: f.workKind },
      update: {},
      create: f,
    });
  }
  console.log(`  · ${FACTORS.length} factores`);

  console.log("→ Seed: squads");
  const SQUADS: { name: string; tribes: string[] }[] = [
    { name: "Infraestructura IT", tribes: ["Platforms"] },
    { name: "Cloud", tribes: ["Platforms"] },
    { name: "Revenue&Growth", tribes: ["Revenue&Growth and Digital Products"] },
    { name: "Finance&ERP", tribes: ["Finance&ERP"] },
    { name: "Planning", tribes: ["Planning"] },
  ];
  for (const s of SQUADS) {
    const { record } = await findOrRestore<Squad>(
      prisma.squad,
      { name: s.name },
      { name: s.name, tribes: s.tribes }
    );
    await prisma.squad.update({
      where: { id: record.id },
      data: { tribes: s.tribes },
    });
    console.log(`  · Squad: ${s.name} (${s.tribes.join(", ")})`);
  }
  const squad = await prisma.squad.findFirstOrThrow({
    where: { name: "Infraestructura IT" },
  });

  console.log("→ Seed: roadmap Q3 2026");
  const { record: roadmap } = await findOrRestore<Roadmap>(
    prisma.roadmap,
    { squadId: squad.id, year: 2026, quarter: "Q3" },
    {
      name: "Q3 2026 – Infraestructura IT",
      year: 2026,
      quarter: "Q3",
      squadId: squad.id,
      startDate: new Date("2026-07-01T00:00:00-03:00"),
      endDate: new Date("2026-09-30T23:59:59-03:00"),
      objective:
        "Fortalecer la gobernanza de accesos, modernizar la red y consolidar ahorros del área de Infraestructura IT.",
      status: "IN_PROGRESS",
    }
  );

  const categories = await prisma.category.findMany();
  const categoryByName = new Map(categories.map((c) => [c.name, c.id]));

  const DAY = 24 * 60 * 60 * 1000;
  const Q3_BASE = new Date("2026-07-07T09:00:00-03:00");
  for (let i = 0; i < PROJECTS.length; i++) {
    const p = PROJECTS[i];
    const existing = await prisma.project.findFirst({
      where: { roadmapId: roadmap.id, name: p.name },
      select: { id: true },
    });
    if (existing) {
      console.log(`  · Proyecto ya existe, se omite: ${p.name}`);
      continue;
    }

    // Fechas de ejemplo escalonadas dentro del trimestre Q3 2026.
    const pStart = new Date(Q3_BASE.getTime() + i * 14 * DAY);
    const pEnd = new Date(pStart.getTime() + 42 * DAY);

    await prisma.project.create({
      data: {
        roadmapId: roadmap.id,
        name: p.name,
        objective: p.objective,
        problem: p.problem,
        businessImpact: p.businessImpact,
        priority: p.priority,
        status: p.status,
        plannedStart: pStart,
        plannedEnd: pEnd,
        categoryId: categoryByName.get(p.category) ?? null,
        tasks: {
          create: p.tasks.map((title, j) => ({
            title,
            status: "NOT_STARTED" as const,
            priority: "MEDIUM" as const,
            startDate: new Date(pStart.getTime() + j * 3 * DAY),
            dueDate: new Date(pStart.getTime() + (j * 3 + 5) * DAY),
          })),
        },
      },
    });
    console.log(`  · Proyecto creado: ${p.name} (${p.tasks.length} tareas)`);
  }

  console.log("✓ Seed completado.");
}

main()
  .catch((e) => {
    console.error("✗ Error en el seed:", e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
