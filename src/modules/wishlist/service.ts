import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity, logChanges } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { demandPriority, demandScore } from "@/lib/business";
import { findGraphCycles } from "@/lib/graph";
import { INCLUYENDO_ELIMINADOS } from "@/lib/identity";
import type { ImpactName, UrgencyName } from "@/config/demand";
import { assertCaptureOpen, openRoundOf } from "@/modules/wishlist-rounds/service";
import type { CaptureInput, DisposeInput, TriageInput } from "./schema";

const AUDIT_FIELDS = [
  "title",
  "problem",
  "tribe",
  "requesterArea",
  "okrRef",
  "kpiNote",
  "ownerId",
  "impact",
  "urgency",
  "score",
  "priority",
  "tshirt",
  "rank",
  "disposition",
] as const;

/**
 * Puntaje y prioridad salen siempre de acá. Es el único lugar que los escribe,
 * de modo que no hay forma de guardar un valor que no se corresponda con el
 * impacto y la urgencia del pedido.
 */
function derived(impact: ImpactName | null, urgency: UrgencyName | null) {
  const score = demandScore(impact, urgency);
  return { score, priority: demandPriority(score) };
}

const MAX_INTENTOS = 5;

/**
 * Aparta el próximo código libre, tipo `W-0042`.
 *
 * Lo asigna el sistema y no se acepta de afuera: en la hoja de origen `W-007` y
 * `W-056` están repetidos, y en el segundo caso son dos pedidos distintos con el
 * mismo número.
 *
 * Mira **también lo eliminado**, con el mismo criterio que el código de tarea: un
 * código que se reusa rompe el rastro de lo que se habló en su momento.
 *
 * El relleno a cuatro dígitos hace que el orden alfabético y el numérico
 * coincidan. Con diez mil pedidos dejaría de coincidir, y para entonces esto
 * merece una secuencia de Postgres y no una lectura del máximo.
 */
async function allocateCode(): Promise<string> {
  for (let intento = 0; intento < MAX_INTENTOS; intento += 1) {
    const ultimo = await prisma.wishlistItem.findFirst({
      where: { deletedAt: INCLUYENDO_ELIMINADOS },
      orderBy: { code: "desc" },
      select: { code: true },
    });
    const n = ultimo ? Number(ultimo.code.replace(/\D/g, "")) : 0;
    const code = `W-${String(n + 1 + intento).padStart(4, "0")}`;
    const ocupado = await prisma.wishlistItem.findFirst({
      where: { code, deletedAt: INCLUYENDO_ELIMINADOS },
      select: { id: true },
    });
    if (!ocupado) return code;
  }
  throw new Error("Could not reserve a free code for the request.");
}

// ---------------------------------------------------------------------------
// Captura
// ---------------------------------------------------------------------------

/**
 * Da de alta un pedido en la ronda abierta de su tribu.
 *
 * Si la tribu no tiene ronda abierta, el pedido no se pierde: el error lo dice y
 * quien conduce la tribu abre la ronda siguiente. Perder el pedido sería
 * exactamente lo que hace hoy la planilla cuando alguien escribe fuera de plazo.
 */
export async function captureItem(input: CaptureInput, actorId: string | null) {
  const round = await openRoundOf(input.tribe);
  if (!round) {
    throw new ValidationError(
      `${input.tribe} has no open intake round. The request comes in when the next one opens.`
    );
  }

  const impact = (input.impact ?? null) as ImpactName | null;
  const urgency = (input.urgency ?? null) as UrgencyName | null;

  const item = await prisma.wishlistItem.create({
    data: {
      code: await allocateCode(),
      roundId: round.id,
      title: input.title,
      problem: input.problem,
      outcome: input.outcome,
      okrRef: input.okrRef,
      kpiNote: input.kpiNote,
      tribe: input.tribe,
      requesterArea: input.requesterArea,
      requestedById: input.requestedById,
      impact: impact as never,
      urgency: urgency as never,
      ...derived(impact, urgency),
      tshirt: (input.tshirt ?? null) as never,
      dependsOnTribes: [],
    },
  });

  await logActivity({
    actorId,
    action: "CREATE",
    entityType: "WishlistItem",
    entityId: item.id,
    newValue: `${item.code} · ${item.title}`,
  });
  return item;
}

// ---------------------------------------------------------------------------
// Curación
// ---------------------------------------------------------------------------

export async function triageItem(
  id: string,
  input: TriageInput,
  actorId: string | null
) {
  const before = await prisma.wishlistItem.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The request does not exist.");
  await assertCaptureOpen(before.roundId);

  const impact = (input.impact ?? before.impact) as ImpactName | null;
  const urgency = (input.urgency ?? before.urgency) as UrgencyName | null;

  const after = await prisma.wishlistItem.update({
    where: { id },
    data: {
      ...(input.title ? { title: input.title } : {}),
      ...(input.problem ? { problem: input.problem } : {}),
      ...(input.requesterArea ? { requesterArea: input.requesterArea } : {}),
      ...(input.tribe ? { tribe: input.tribe } : {}),
      ownerId: input.ownerId !== undefined ? input.ownerId : before.ownerId,
      impact: impact as never,
      urgency: urgency as never,
      ...derived(impact, urgency),
      tshirt: (input.tshirt ?? before.tshirt) as never,
      // `undefined` es "no vino en el formulario" y `null` es "vaciámelo". Con
      // `??` los dos darían lo mismo y un campo mal cargado no se podría borrar.
      outcome: input.outcome !== undefined ? input.outcome : before.outcome,
      okrRef: input.okrRef !== undefined ? input.okrRef : before.okrRef,
      kpiNote: input.kpiNote !== undefined ? input.kpiNote : before.kpiNote,
      dependsOnTribes: input.dependsOnTribes ?? before.dependsOnTribes,
      dependencyNotes:
        input.dependencyNotes !== undefined
          ? input.dependencyNotes
          : before.dependencyNotes,
      techRef: input.techRef !== undefined ? input.techRef : before.techRef,
    },
  });

  await logChanges({
    actorId,
    entityType: "WishlistItem",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

// ---------------------------------------------------------------------------
// Dependencias entre pedidos
// ---------------------------------------------------------------------------

/**
 * Declara que un pedido espera a otro.
 *
 * Rechaza dos cosas: que un pedido dependa de sí mismo —la hoja real tiene una
 * fila así— y que la dependencia cierre un ciclo. El ciclo se nombra entero,
 * porque saber que existe sin saber dónde está obliga a buscarlo a mano entre
 * ciento veintinueve pedidos.
 */
export async function addDependency(
  itemId: string,
  dependsOnId: string,
  actorId: string | null
) {
  if (itemId === dependsOnId) {
    throw new ValidationError("A request cannot depend on itself.");
  }

  const [item, blocker] = await Promise.all([
    prisma.wishlistItem.findFirst({
      where: { id: itemId },
      select: { id: true, code: true, roundId: true },
    }),
    prisma.wishlistItem.findFirst({
      where: { id: dependsOnId },
      select: { id: true, code: true },
    }),
  ]);
  if (!item) throw new NotFoundError("The request does not exist.");
  if (!blocker) throw new ValidationError("The request it depends on does not exist.");
  await assertCaptureOpen(item.roundId);

  const existentes = await prisma.wishlistItemDependency.findMany({
    select: { itemId: true, dependsOnId: true },
  });
  const codes = new Map<string, string>();
  for (const row of await prisma.wishlistItem.findMany({
    select: { id: true, code: true },
  })) {
    codes.set(row.id, row.code);
  }

  const grafo = new Map<string, string[]>();
  for (const id of codes.keys()) grafo.set(id, []);
  for (const dep of [...existentes, { itemId, dependsOnId }]) {
    grafo.set(dep.itemId, [...(grafo.get(dep.itemId) ?? []), dep.dependsOnId]);
  }

  const ciclos = findGraphCycles(grafo);
  const nuevo = ciclos.find((c) => c.includes(itemId));
  if (nuevo) {
    const nombres = nuevo.map((id) => codes.get(id) ?? id);
    throw new ValidationError(
      `That dependency bites its own tail: ${nombres.join(" → ")} → ${nombres[0]}. One of those waits is not real.`
    );
  }

  const row = await prisma.wishlistItemDependency.create({
    data: { itemId, dependsOnId },
  });

  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "WishlistItem",
    entityId: itemId,
    field: "dependsOn",
    newValue: blocker.code,
  });
  return row;
}

export async function removeDependency(
  itemId: string,
  dependsOnId: string,
  actorId: string | null
) {
  const item = await prisma.wishlistItem.findFirst({
    where: { id: itemId },
    select: { roundId: true },
  });
  if (!item) throw new NotFoundError("The request does not exist.");
  await assertCaptureOpen(item.roundId);

  await prisma.wishlistItemDependency.deleteMany({
    where: { itemId, dependsOnId },
  });

  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "WishlistItem",
    entityId: itemId,
    field: "dependsOn",
    oldValue: dependsOnId,
  });
}

// ---------------------------------------------------------------------------
// Disposición
// ---------------------------------------------------------------------------

/**
 * Marcar duplicado o descartar.
 *
 * No exige que el pedido esté evaluado: descartar algo que nadie puntuó es una
 * decisión perfectamente válida, y de hecho es lo que hay que poder hacer con la
 * mitad de un embudo sin curar.
 */
export async function disposeItem(
  id: string,
  input: DisposeInput,
  actorId: string | null
) {
  const before = await prisma.wishlistItem.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The request does not exist.");
  await assertCaptureOpen(before.roundId);

  if (input.disposition === "DUPLICATE") {
    if (input.duplicateOfId === id) {
      throw new ValidationError("A request cannot be a duplicate of itself.");
    }
    const original = await prisma.wishlistItem.findFirst({
      where: { id: input.duplicateOfId },
      select: { id: true },
    });
    if (!original) throw new ValidationError("The original request does not exist.");
  }

  const after = await prisma.wishlistItem.update({
    where: { id },
    data: {
      disposition: input.disposition as never,
      duplicateOfId:
        input.disposition === "DUPLICATE" ? (input.duplicateOfId ?? null) : null,
      discardReason:
        input.disposition === "DISCARDED" ? (input.discardReason ?? null) : null,
    },
  });

  await logChanges({
    actorId,
    entityType: "WishlistItem",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

/** Deshace la decisión y devuelve el pedido al embudo. */
export async function clearDisposition(id: string, actorId: string | null) {
  const before = await prisma.wishlistItem.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The request does not exist.");
  await assertCaptureOpen(before.roundId);

  const after = await prisma.wishlistItem.update({
    where: { id },
    data: { disposition: null, duplicateOfId: null, discardReason: null },
  });

  await logChanges({
    actorId,
    entityType: "WishlistItem",
    entityId: id,
    before,
    after,
    fields: [...AUDIT_FIELDS],
  });
  return after;
}

// ---------------------------------------------------------------------------
// Orden
// ---------------------------------------------------------------------------

/**
 * Guarda el orden de una ronda.
 *
 * Recibe los identificadores en la secuencia acordada y escribe el puesto de
 * cada uno. Se escribe entero y no de a uno porque un orden a medias no es un
 * orden: si la escritura se corta, la mitad de la ronda queda en la secuencia
 * vieja y la otra mitad en la nueva.
 *
 * **No exige que la carga esté cerrada.** Lo exigía, con el argumento de que
 * ordenar algo incompleto no sirve, y es un buen argumento para el día que el
 * proceso esté asentado. Hoy no: el embudo se está construyendo y probándolo
 * hay que poder ordenar y estimar sin haber cerrado nada, porque cerrar es un
 * acto con consecuencias —vuelve inmutable la ronda— y no algo que se haga para
 * destrabar una pantalla. Lo que se pierde es que el orden puede quedar viejo
 * si entra un pedido nuevo; eso lo dice la interfaz, que es donde se ve.
 */
export async function saveRanking(
  roundId: string,
  orderedIds: string[],
  actorId: string | null
) {
  const round = await prisma.wishlistRound.findFirst({
    where: { id: roundId },
    select: { id: true, closedAt: true },
  });
  if (!round) throw new NotFoundError("The round does not exist.");
  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.wishlistItem.update({
        where: { id },
        data: { rank: index + 1 },
      })
    )
  );

  await logActivity({
    actorId,
    action: "UPDATE",
    entityType: "WishlistRound",
    entityId: roundId,
    field: "rank",
    newValue: `${orderedIds.length} requests ordered`,
  });
}

export async function deleteItem(id: string, actorId: string | null) {
  const before = await prisma.wishlistItem.findFirst({ where: { id } });
  if (!before) throw new NotFoundError("The request does not exist.");
  await assertCaptureOpen(before.roundId);

  await prisma.wishlistItem.delete({ where: { id } }); // borrado lógico

  await logActivity({
    actorId,
    action: "DELETE",
    entityType: "WishlistItem",
    entityId: id,
    oldValue: `${before.code} · ${before.title}`,
  });
}
