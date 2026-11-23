import { redirect } from "next/navigation";
import { Info } from "lucide-react";
import { getCurrentUser } from "@/lib/rbac/session";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import {
  countUnread,
  recentNotifications,
} from "@/modules/notifications/queries";
import { listSquadOptions } from "@/modules/squads/queries";
import { getActiveSquad } from "@/lib/squad-context";
import { currentUserSeesFlow } from "@/lib/flow-access-server";
import { ToastProvider } from "@/components/ui/toast";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  // Doble validación: el proxy ya protege, pero reforzamos en el servidor.
  if (!user) redirect("/login");

  const [unreadCount, recent, active, showFlow] = await Promise.all([
    countUnread(user.id),
    recentNotifications(user.id, 8),
    getActiveSquad(),
    currentUserSeesFlow(),
  ]);
  /*
    Las opciones del selector salen de `allowedIds` —lo que la persona **puede**
    ver— y no de `scopeIds`, que es el filtro con la elección ya aplicada
    adentro.

    Con `scopeIds` el selector se cerraba sobre sí mismo: elegir «Platform»
    dejaba `scopeIds` en `[platform]`, y con eso la única opción que se volvía a
    ofrecer era Platform. O sea que elegir un squad era un viaje de ida — la
    forma de volver era borrar la cookie a mano.

    La distinción entre los dos campos ya estaba escrita en `squad-context.ts`,
    con esta diferencia explicada; lo que faltaba era usarla acá. El límite no
    se relaja: `allowedIds` sigue siendo el techo de la tribu, y `undefined`
    —sin techo— es sólo el caso de administración.
  */
  const squads = await listSquadOptions(active.allowedIds);

  /*
    Sin squad no hay tribu de la cual derivar alcance, y por lo tanto no hay
    trabajo visible. Se avisa una vez acá y no pantalla por pantalla: quien está
    en esta situación no ve NADA en ninguna, y catorce listados vacíos sin
    explicación se leen como una aplicación rota en vez de como un dato que
    falta. `scopeIds` vacío es exactamente ese caso; `undefined` es no filtrar.
  */
  const sinAlcance = active.scopeIds?.length === 0;
  const notifications = recent.map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    entityType: n.entityType,
    entityId: n.entityId,
    isRead: n.isRead,
    createdAt: n.createdAt.toISOString(),
  }));

  return (
    // Los avisos de "se guardó" cuelgan de acá: cubren toda la aplicación y no
    // hace falta que cada pantalla se acuerde de montarlos.
    <ToastProvider>
      <div className="flex h-screen overflow-hidden">
        <Sidebar role={user.role} squads={squads} activeSquadId={active.squadId} tribe={active.tribe} showFlow={showFlow} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Header user={user} unreadCount={unreadCount} notifications={notifications} />
          <main className="flex-1 overflow-y-auto bg-background p-4 md:p-6">
            {sinAlcance && (
              <div className="mb-4 flex items-start gap-2 rounded-md border border-[var(--tone-warning-bd)] bg-[var(--tone-warning-bg)] px-3 py-2 text-sm text-[var(--tone-warning-fg)]">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p>
                  You have no <strong>squad</strong> assigned, and everything the app shows you comes from it: that is why the screens are empty. It is not an error and you are not missing a permission — ask an administrator to assign you one.
                </p>
              </div>
            )}
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
