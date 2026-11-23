import "server-only";
import type { NotificationType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  appUrl,
  isEmailEnabled,
  notificationEmailHtml,
  sendEmail,
} from "@/lib/mailer";
import { notificationHref } from "./format";

interface NotifBase {
  type: NotificationType;
  title: string;
  body?: string | null;
  entityType?: string | null;
  entityId?: string | null;
}

/**
 * Envía por email la notificación a los destinatarios (si el email está
 * habilitado). Best-effort: nunca interrumpe el flujo principal.
 */
async function deliverEmails(recipientIds: string[], base: NotifBase) {
  if (!isEmailEnabled() || recipientIds.length === 0) return;
  try {
    const users = await prisma.user.findMany({
      where: { id: { in: recipientIds }, isActive: true },
      select: { email: true },
    });
    const link = appUrl(
      notificationHref(base.entityType ?? null, base.entityId ?? null)
    );
    const html = notificationEmailHtml(base.title, base.body, link);
    await Promise.allSettled(
      users.map((u) => sendEmail({ to: u.email, subject: base.title, html }))
    );
  } catch (error) {
    console.error("[notifications:email]", error);
  }
}

/** Crea una notificación para un destinatario. */
export async function notify(recipientId: string, base: NotifBase) {
  await prisma.notification.create({
    data: {
      recipientId,
      type: base.type,
      title: base.title,
      body: base.body ?? null,
      entityType: base.entityType ?? null,
      entityId: base.entityId ?? null,
    },
  });
  await deliverEmails([recipientId], base);
}

/** Crea la misma notificación para varios destinatarios (deduplica y excluye al actor). */
export async function notifyMany(
  recipientIds: (string | null | undefined)[],
  base: NotifBase,
  excludeUserId?: string | null
) {
  const ids = [...new Set(recipientIds)].filter(
    (id): id is string => Boolean(id) && id !== excludeUserId
  );
  if (ids.length === 0) return;
  await prisma.notification.createMany({
    data: ids.map((recipientId) => ({
      recipientId,
      type: base.type,
      title: base.title,
      body: base.body ?? null,
      entityType: base.entityType ?? null,
      entityId: base.entityId ?? null,
    })),
  });
  await deliverEmails(ids, base);
}

/**
 * Notifica a quienes conducen el proyecto y a su responsable.
 *
 * Eran las membresías con rol LEAD. Sin rol en la membresía, "quien conduce" se
 * resuelve cruzando el equipo con el rol global: los integrantes que son
 * Technical Lead. No es el equipo entero a propósito —esto avisa de cosas que
 * piden una decisión, y mandárselas a todos las convierte en ruido que nadie
 * lee—, y sigue cayendo el responsable, que puede no estar en el equipo.
 */
export async function notifyProjectLeads(
  projectId: string,
  base: NotifBase,
  excludeUserId?: string | null
) {
  const [leads, project] = await Promise.all([
    prisma.projectMember.findMany({
      where: { projectId, user: { role: "TECHNICAL_LEAD", isActive: true } },
      select: { userId: true },
    }),
    prisma.project.findFirst({
      where: { id: projectId },
      select: { ownerId: true },
    }),
  ]);
  const ids = leads.map((l) => l.userId);
  if (project?.ownerId) ids.push(project.ownerId);
  await notifyMany(ids, base, excludeUserId);
}
