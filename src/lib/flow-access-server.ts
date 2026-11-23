import "server-only";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/rbac/session";
import { canSeeFlow } from "@/lib/flow-access";

/** Si la persona que está mirando puede ver Flow. Ver `flow-access.ts`. */
export async function currentUserSeesFlow(): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return false;
  const row = await prisma.user.findFirst({
    where: { id: user.id },
    select: { role: true, squad: { select: { tribes: true, isActive: true } } },
  });
  if (!row) return false;
  const tribes = row.squad?.isActive ? row.squad.tribes : [];
  return canSeeFlow({ role: row.role, tribes });
}
