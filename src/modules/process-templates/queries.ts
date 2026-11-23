import "server-only";
import { prisma } from "@/lib/prisma";
import { TRIBES } from "@/config/squads";
import type { TemplateNodeInput } from "./validation";

/**
 * Lecturas del catálogo de procesos.
 *
 * Todas arrancan por la tribu, que es la unidad de pertenencia del catálogo, y
 * la tribu siempre se deriva —del squad de la persona, o del squad del roadmap
 * del proyecto—. Nunca se pide por separado.
 */

export type TemplateSummary = {
  id: string;
  tribe: string;
  name: string;
  description: string | null;
  retired: boolean;
  /// Última versión publicada. Es la que se instancia.
  version: number | null;
  versionId: string | null;
  stages: number;
  /// Cuántos proyectos nacieron de esta plantilla, en cualquiera de sus
  /// versiones. Es lo que vuelve visible el costo de cambiarla.
  projects: number;
};

async function summarize(
  where: { tribe?: { in: string[] } } = {}
): Promise<TemplateSummary[]> {
  const rows = await prisma.processTemplate.findMany({
    where: { deletedAt: null, ...where },
    orderBy: [{ tribe: "asc" }, { name: "asc" }],
    select: {
      id: true,
      tribe: true,
      name: true,
      description: true,
      retiredAt: true,
      _count: { select: { projects: true } },
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        select: { id: true, version: true, _count: { select: { nodes: true } } },
      },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    tribe: r.tribe,
    name: r.name,
    description: r.description,
    retired: r.retiredAt !== null,
    version: r.versions[0]?.version ?? null,
    versionId: r.versions[0]?.id ?? null,
    stages: r.versions[0]?._count.nodes ?? 0,
    projects: r._count.projects,
  }));
}

/**
 * El catálogo que alcanza una persona.
 *
 * `null` en `tribes` es la administración, que ve todas: es el rol y no un
 * campo vacío lo que abre el alcance, igual que en el resto del sistema.
 */
export async function listTemplates(
  tribes: string[] | null
): Promise<TemplateSummary[]> {
  if (tribes === null) return summarize();
  if (tribes.length === 0) return [];
  return summarize({ tribe: { in: tribes } });
}

/** Las tribus sobre las que una persona puede escribir plantillas. */
export function writableTribes(
  role: string,
  tribes: string[]
): string[] {
  // La administración prepara el sistema, así que puede sembrar el catálogo de
  // cualquier tribu, incluso sin pertenecer a ninguna.
  if (role === "ADMIN") return TRIBES;
  return tribes;
}

export type TemplateOption = {
  versionId: string;
  templateId: string;
  tribe: string;
  name: string;
  version: number;
  stages: number;
  /// Si alguna etapa se ramifica: es lo que decide si el alta pregunta por los
  /// destinos o ni los menciona.
  hasDestinations: boolean;
};

/**
 * Qué plantillas se le pueden ofrecer a un proyecto de cada roadmap.
 *
 * Se resuelve para todos los roadmaps de una vez porque el formulario de alta
 * tiene el selector de roadmap adentro: pedirlo por roadmap obligaría a ir al
 * servidor cada vez que alguien cambia esa lista.
 *
 * Un roadmap cuya tribu no tiene catálogo no aparece en el mapa, y el
 * formulario entonces no muestra ningún selector: el alta queda igual que antes
 * de que las plantillas existieran.
 */
export async function templateOptionsByRoadmap(
  roadmapIds: string[]
): Promise<Record<string, TemplateOption[]>> {
  if (roadmapIds.length === 0) return {};

  const roadmaps = await prisma.roadmap.findMany({
    where: { id: { in: roadmapIds } },
    select: { id: true, squad: { select: { tribes: true } } },
  });

  const tribus = [...new Set(roadmaps.flatMap((r) => r.squad?.tribes ?? []))];
  if (tribus.length === 0) return {};

  const plantillas = await prisma.processTemplate.findMany({
    where: { deletedAt: null, retiredAt: null, tribe: { in: tribus } },
    orderBy: [{ tribe: "asc" }, { name: "asc" }],
    select: {
      id: true,
      tribe: true,
      name: true,
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        select: {
          id: true,
          version: true,
          _count: { select: { nodes: true } },
          nodes: {
            where: { perDestination: true },
            take: 1,
            select: { id: true },
          },
        },
      },
    },
  });

  const porTribu = new Map<string, TemplateOption[]>();
  for (const p of plantillas) {
    const v = p.versions[0];
    // Una plantilla sin versión publicada no se puede instanciar.
    if (!v) continue;
    const opt: TemplateOption = {
      versionId: v.id,
      templateId: p.id,
      tribe: p.tribe,
      name: p.name,
      version: v.version,
      stages: v._count.nodes,
      hasDestinations: v.nodes.length > 0,
    };
    porTribu.set(p.tribe, [...(porTribu.get(p.tribe) ?? []), opt]);
  }

  const out: Record<string, TemplateOption[]> = {};
  for (const r of roadmaps) {
    // Un squad puede atender varias tribus: se ofrece la unión.
    const opciones = (r.squad?.tribes ?? []).flatMap(
      (t) => porTribu.get(t) ?? []
    );
    if (opciones.length > 0) out[r.id] = opciones;
  }
  return out;
}

export type TemplateTree = {
  id: string;
  tribe: string;
  name: string;
  description: string | null;
  version: number;
  versionId: string;
  nodes: TemplateNodeInput[];
};

/** El árbol de la última versión, en la forma que el editor y el validador usan. */
export async function getTemplateTree(
  templateId: string
): Promise<TemplateTree | null> {
  const t = await prisma.processTemplate.findFirst({
    where: { id: templateId, deletedAt: null },
    select: {
      id: true,
      tribe: true,
      name: true,
      description: true,
      versions: {
        orderBy: { version: "desc" },
        take: 1,
        select: {
          id: true,
          version: true,
          nodes: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              kind: true,
              parentId: true,
              name: true,
              description: true,
              owner: true,
              durationDays: true,
              acceptanceCriteria: true,
              perDestination: true,
              destinations: {
                select: {
                  destination: true,
                  applies: true,
                  durationDays: true,
                },
              },
              dependsOn: { select: { dependsOnId: true } },
            },
          },
        },
      },
    },
  });
  if (!t || !t.versions[0]) return null;
  const v = t.versions[0];

  return {
    id: t.id,
    tribe: t.tribe,
    name: t.name,
    description: t.description,
    version: v.version,
    versionId: v.id,
    nodes: v.nodes.map((n) => ({
      key: n.id,
      kind: n.kind,
      parentKey: n.parentId,
      name: n.name,
      description: n.description,
      owner: n.owner,
      durationDays: n.durationDays,
      acceptanceCriteria: n.acceptanceCriteria,
      perDestination: n.perDestination,
      destinations: n.destinations.map((d) => ({
        destination: d.destination,
        applies: d.applies,
        durationDays: d.durationDays,
      })),
      dependsOn: n.dependsOn.map((d) => d.dependsOnId),
    })),
  };
}

/** Con qué plantilla y versión nació un proyecto, para mostrarlo en su panel. */
export async function templateOriginOfProject(projectId: string): Promise<{
  name: string;
  tribe: string;
  version: number;
  retired: boolean;
  outdated: boolean;
} | null> {
  const p = await prisma.project.findFirst({
    where: { id: projectId },
    select: {
      template: {
        select: {
          name: true,
          tribe: true,
          retiredAt: true,
          versions: { orderBy: { version: "desc" }, take: 1, select: { version: true } },
        },
      },
      templateVersion: { select: { version: true } },
    },
  });
  if (!p?.template || !p.templateVersion) return null;
  const ultima = p.template.versions[0]?.version ?? p.templateVersion.version;
  return {
    name: p.template.name,
    tribe: p.template.tribe,
    version: p.templateVersion.version,
    retired: p.template.retiredAt !== null,
    // El proceso siguió y este proyecto quedó con el de antes. No es un error:
    // es exactamente lo que el versionado existe para poder decir.
    outdated: ultima > p.templateVersion.version,
  };
}
