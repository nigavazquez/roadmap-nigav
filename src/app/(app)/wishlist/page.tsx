import type { Metadata } from "next";
import Link from "next/link";
import { Inbox, Lock } from "lucide-react";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/rbac/session";
import { can } from "@/lib/rbac/permissions";
import { getActiveSquad } from "@/lib/squad-context";
import { listActiveUsers } from "@/modules/users/queries";
import {
  listRounds,
  tribesOfSquads,
} from "@/modules/wishlist-rounds/queries";
import {
  duplicateCandidates,
  getWishlistItem,
  listWishlistPaged,
  wishlistStageCounts,
  type StageFilter,
} from "@/modules/wishlist/queries";
import { toTriageValues } from "@/modules/wishlist/form-values";
import {
  parseColumns,
  WISHLIST_COLUMNS,
  WISHLIST_COLUMNS_COOKIE,
} from "@/modules/wishlist/columns";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CaptureButton } from "@/components/wishlist/capture-dialog";
import { OpenRoundButton } from "@/components/wishlist/open-round-dialog";
import { RoundActions } from "@/components/wishlist/round-actions";
import { WishlistRowActions } from "@/components/wishlist/row-actions";
import { ColumnPicker } from "@/components/wishlist/column-picker";
import { ItemCell } from "@/components/wishlist/item-cell";
import { ItemDetailDialog } from "@/components/wishlist/item-detail-dialog";
import { TRIBES } from "@/config/squads";
import {
  ROUND_STATUS_LABELS,
  ROUND_STATUS_TONE,
  type RoundStatusName,
} from "@/config/demand";

export const metadata: Metadata = { title: "Wishlist" };

const STAGE_LABELS: Record<StageFilter, string> = {
  UNEVALUATED: "Unrated",
  EVALUATED: "Rated",
  RANKED: "Ordered",
  DISPOSED: "Decided",
};

type SP = {
  round?: string;
  tribe?: string;
  stage?: string;
  page?: string;
  /** El pedido abierto en detalle. */
  item?: string;
};

export default async function WishlistPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const active = await getActiveSquad();
  const columns = parseColumns(
    (await cookies()).get(WISHLIST_COLUMNS_COOKIE)?.value
  );

  const tribes = await tribesOfSquads(active.scopeIds);
  const visibles = tribes ?? TRIBES;

  const rounds = await listRounds({ tribes });
  const stage = sp.stage as StageFilter | undefined;

  /**
   * La ronda que se está mirando. Sin elección explícita, la primera sin cerrar;
   * si están todas cerradas, la más reciente. Arrancar en la abierta es lo que
   * hace que la pantalla sirva sin tocar nada.
   */
  const round =
    rounds.find((r) => r.id === sp.round) ??
    rounds.find((r) => !r.closedAt) ??
    rounds[0];

  const canManage = can("wishlist:round:manage", { globalRole: user.role });

  if (!round) {
    return (
      <div>
        <PageHeader
          title="Wishlist"
          description="The area's demand before the quarter is planned."
        >
          {canManage && <OpenRoundButton tribes={visibles} />}
        </PageHeader>
        <EmptyState
          icon={Inbox}
          title="No intake round yet"
          description="Demand is collected in rounds, one per tribe and quarter. While a round is open anyone can file requests; once the tribe lead closes it, what was filed is frozen and gets ordered."
          action={canManage ? <OpenRoundButton tribes={visibles} /> : undefined}
        />
      </div>
    );
  }

  const [data, counts, people, abierto] = await Promise.all([
    listWishlistPaged({
      roundId: round.id,
      tribes,
      tribe: sp.tribe,
      stage,
      page: sp.page ? Number(sp.page) : 1,
    }),
    wishlistStageCounts({ roundId: round.id }),
    listActiveUsers(),
    sp.item ? getWishlistItem(sp.item) : null,
  ]);

  /* Un enlace compartido no abre lo que quien mira no puede ver: el detalle
     respeta el mismo techo de tribus que la tabla. */
  const detalle =
    abierto && (!tribes || tribes.includes(abierto.tribe))
      ? abierto
      : null;

  const abiertas = rounds.filter((r) => !r.closedAt).map((r) => r.tribe);
  /* Se resuelven una vez por ronda y no por fila: son los mismos para todas. */
  const candidatos = await duplicateCandidates(round.id, "");
  const peopleOptions = people.map((p) => ({
    value: p.id,
    label: p.name ?? p.email ?? p.id,
  }));

  /** Preserva los filtros al navegar. */
  const withParams = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged = { ...sp, round: round.id, item: undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    return `/wishlist${q.toString() ? `?${q}` : ""}`;
  };

  const cerrada = Boolean(round.closedAt);

  return (
    <div>
      <PageHeader
        title="Wishlist"
        description="The area's demand before the quarter is planned. A request here is not work yet: it does not show on the board and does not consume capacity."
      >
        <CaptureButton
          tribesWithOpenRound={abiertas}
          people={peopleOptions}
          currentUserId={user.id}
        />
        {canManage && (
          <RoundActions
            roundId={round.id}
            isClosed={cerrada}
            itemCount={round._count.items}
          />
        )}
      </PageHeader>

      {/* La ronda que se está mirando, y en qué situación está. */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card/40 px-4 py-3">
        <span className="text-sm font-medium">{round.tribe}</span>
        <span className="text-sm text-muted-foreground">
          {round.quarter} {round.year}
        </span>
        <Badge tone={ROUND_STATUS_TONE[round.status as RoundStatusName]}>
          {ROUND_STATUS_LABELS[round.status as RoundStatusName]}
        </Badge>
        {cerrada && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="size-3" aria-hidden />
            closed by {round.closedBy?.name ?? round.closedBy?.email ?? "—"}
          </span>
        )}
        {round._count.reopens > 0 && (
          <Badge tone="warning">
            {round._count.reopens} reopening
            {round._count.reopens > 1 ? "s" : ""}
          </Badge>
        )}
        <span className="ml-auto text-sm text-muted-foreground">
          {round._count.items} requests
        </span>
      </div>

      {rounds.length > 1 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Other rounds:</span>
          {rounds
            .filter((r) => r.id !== round.id)
            .map((r) => (
              <Button key={r.id} asChild variant="ghost" size="sm">
                <Link href={withParams({ round: r.id, page: undefined })}>
                  {r.tribe} · {r.quarter} {r.year}
                </Link>
              </Button>
            ))}
        </div>
      )}

      {/* Filtros por situación derivada. No hay columna de estado: cada una sale
          de las columnas que la determinan, y las cuatro son excluyentes. */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button asChild variant={stage ? "outline" : "secondary"} size="sm">
          <Link href={withParams({ stage: undefined, page: undefined })}>
            All
          </Link>
        </Button>
        {(Object.keys(STAGE_LABELS) as StageFilter[]).map((s) => (
          <Button
            key={s}
            asChild
            variant={stage === s ? "secondary" : "outline"}
            size="sm"
          >
            <Link href={withParams({ stage: s, page: undefined })}>
              {STAGE_LABELS[s]}{" "}
              <span className="tabular-nums text-muted-foreground">
                {counts[s]}
              </span>
            </Link>
          </Button>
        ))}
        <span className="ml-auto">
          <ColumnPicker selected={columns} />
        </span>
      </div>

      {data.items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No requests match these filters"
          description="A request comes in through «New request»: title, problem, who is asking, from which area and to which tribe. Impact and urgency can be filled in by the requester, and if they do not know, the request still comes in and stays unrated."
        />
      ) : (
        <>
          <Table>
            <THead>
              <TR>
                {columns.map((c) => (
                  <TH key={c}>{WISHLIST_COLUMNS[c]}</TH>
                ))}
                <TH className="w-px" />
              </TR>
            </THead>
            <TBody>
              {data.items.map((i) => {
                const sinEvaluar = !i.impact || !i.urgency;
                return (
                  <TR key={i.id} className={sinEvaluar ? "opacity-70" : undefined}>
                    {columns.map((c) => (
                      <ItemCell
                        key={c}
                        column={c}
                        item={i}
                        detailHref={withParams({ item: i.id })}
                      />
                    ))}

                    <TD>
                      <WishlistRowActions
                        itemId={i.id}
                        code={i.code}
                        triageValues={toTriageValues(i)}
                        people={peopleOptions}
                        candidates={candidatos.filter((c) => c.id !== i.id)}
                        hasDisposition={i.disposition != null}
                        locked={cerrada}
                        /*
                          Cerrada no cuenta: la estimación ya está acordada y el
                          renglón no tiene nada que ofrecer. Para volver a
                          mirarla queda el menú, que es donde vive lo que no es
                          la acción del momento.
                        */
                        estimating={
                          i.sessions[0] != null &&
                          i.sessions[0].status !== "CLOSED"
                        }
                      />
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>

          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {data.total} requests · page {data.page} of {data.totalPages}
            </span>
            <div className="flex gap-2">
              {data.page <= 1 ? (
                <Button variant="outline" size="sm" disabled>
                  Previous
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={withParams({ page: String(data.page - 1) })}>
                    Previous
                  </Link>
                </Button>
              )}
              {data.page >= data.totalPages ? (
                <Button variant="outline" size="sm" disabled>
                  Next
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={withParams({ page: String(data.page + 1) })}>
                    Next
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </>
      )}

      {detalle && (
        <ItemDetailDialog
          key={detalle.id}
          item={detalle}
          closeHref={withParams({})}
          triageValues={toTriageValues(detalle)}
          people={peopleOptions}
          locked={Boolean(detalle.round.closedAt)}
        />
      )}
    </div>
  );
}
