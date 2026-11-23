import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { can } from "@/lib/rbac/permissions";
import { getSessionBoard } from "@/modules/estimation/session-queries";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AddTaskForm,
  OpenSessionButton,
  RevealButton,
  SessionBoard,
} from "@/components/estimation/session-board";

export const metadata: Metadata = { title: "Estimar" };

export default async function EstimarPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const { itemId } = await params;
  const user = await requireUser();
  const board = await getSessionBoard(itemId, user.id);
  if (!board) notFound();

  const { item, session, revelada, tasks } = board;
  const cerrada = session?.status === "CLOSED";
  const puedeCerrar = can("estimation:close", { globalRole: user.role });
  const puedeVotar = can("estimation:vote", { globalRole: user.role });

  const total = tasks.reduce((s, t) => s + (t.acordado ?? 0), 0);

  return (
    <div>
      <PageHeader
        title={`Estimate ${item.code}`}
        description={item.title}
        titleBadge={
          session && (
            <Badge
              tone={
                cerrada ? "success" : revelada ? "warning" : "progress"
              }
            >
              {cerrada ? "Closed" : revelada ? "Revealed" : "Voting"}
            </Badge>
          )
        }
      >
        <Button asChild variant="outline" size="sm">
          <Link href="/wishlist">
            <ArrowLeft /> Back
          </Link>
        </Button>
      </PageHeader>

      {/* La ronda abierta no impide estimar, pero sí conviene decirlo: lo que se
          estima puede cambiar después. */}
      {!item.round.closedAt && (
        <div className="mb-4 rounded-md border tone-warning px-3 py-2 text-sm">
          Intake for {item.round.tribe} is still open: this request can still change after being estimated.
        </div>
      )}

      {!session ? (
        <EmptyState
          title="No estimation session yet"
          description="Opening the session enables the breakdown into tasks and the vote in hours. The agent that proposes the tasks by reading the repositories and the transcripts is not here yet: for now the breakdown is entered by hand."
          action={
            puedeCerrar ? <OpenSessionButton itemId={itemId} /> : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {!cerrada && puedeVotar && <AddTaskForm itemId={itemId} parents={tasks.filter((t) => !t.parentId)} />}

          {tasks.length === 0 ? (
            <EmptyState
              title="The breakdown is empty"
              description="Add the tasks this request needs. Then everyone votes in hours, the votes are revealed and the number is agreed."
            />
          ) : (
            <SessionBoard
              itemId={itemId}
              sessionId={session.id}
              tasks={tasks}
              revelada={revelada}
              cerrada={cerrada}
              puedeCerrar={puedeCerrar}
            />
          )}

          {!revelada && tasks.length > 0 && puedeCerrar && (
            <RevealButton itemId={itemId} sessionId={session.id} />
          )}

          {cerrada && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
              <Lock className="size-4 text-muted-foreground" aria-hidden />
              Estimation closed:{" "}
              <span className="font-semibold tabular-nums">{total} h</span> across{" "}
              {tasks.length} tasks.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
