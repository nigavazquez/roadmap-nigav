import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { TD } from "@/components/ui/table";
import type { WishlistRow } from "@/modules/wishlist/queries";
import type { WishlistColumn } from "@/modules/wishlist/columns";
import {
  DEMAND_PRIORITY_TONE,
  DISPOSITION_LABELS,
  IMPACT_LABELS,
  TSHIRT_GLOSS,
  URGENCY_LABELS,
  type DemandPriorityName,
  type DispositionName,
} from "@/config/demand";

/** Un guion, para que una celda vacía se lea como vacía y no como rota. */
function Vacio() {
  return <span className="text-muted-foreground">—</span>;
}

/**
 * Un texto largo de la fila. Se corta recién a las seis líneas: dos alcanzaban
 * para adivinar de qué se trataba, no para leerlo. Lo que pasa de ahí se lee
 * entero en el detalle del pedido.
 */
function Texto({ value, clamp }: { value: string | null; clamp?: boolean }) {
  if (!value?.trim()) return <Vacio />;
  return (
    <span
      className={clamp ? "line-clamp-6 text-xs leading-relaxed" : "text-sm"}
      title={clamp ? value : undefined}
    >
      {value}
    </span>
  );
}

/** El código y el título abren el detalle: son lo que uno mira para elegir la fila. */
function AlDetalle({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      className="rounded-sm hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </Link>
  );
}

/**
 * Una celda de la tabla de wishlist.
 *
 * Está separada del arreglo de columnas a propósito: con veintidós columnas
 * posibles, un `switch` dentro del `map` de la fila haría ilegible la página, y
 * cada celda tiene su propia forma de mostrar el vacío.
 */
export function ItemCell({
  column,
  item,
  detailHref,
}: {
  column: WishlistColumn;
  item: WishlistRow;
  /** Adónde lleva el código o el título: la misma vista con el detalle abierto. */
  detailHref: string;
}) {
  switch (column) {
    case "code":
      return (
        <TD className="whitespace-nowrap font-mono text-xs text-muted-foreground">
          {item.rank != null && (
            <span className="mr-1 font-semibold text-foreground">
              #{item.rank}
            </span>
          )}
          <AlDetalle href={detailHref}>{item.code}</AlDetalle>
        </TD>
      );

    case "title":
      return (
        <TD className="min-w-48 max-w-sm">
          <p className="text-sm font-medium">
            <AlDetalle href={detailHref}>{item.title}</AlDetalle>
          </p>
          {item.disposition && (
            <Badge tone="neutral" className="mt-1">
              {DISPOSITION_LABELS[item.disposition as DispositionName]}
              {item.duplicateOf ? ` of ${item.duplicateOf.code}` : ""}
            </Badge>
          )}
        </TD>
      );

    case "problem":
      return (
        <TD className="min-w-64 max-w-md align-top">
          <Texto value={item.problem} clamp />
        </TD>
      );

    case "outcome":
      return (
        <TD className="min-w-64 max-w-md align-top">
          <Texto value={item.outcome} clamp />
        </TD>
      );

    case "requesterArea":
      return (
        <TD className="whitespace-nowrap text-sm text-muted-foreground">
          {item.requesterArea}
        </TD>
      );

    case "tribe":
      return (
        <TD className="whitespace-nowrap text-sm text-muted-foreground">
          {item.tribe}
        </TD>
      );

    case "requestedBy":
      return (
        <TD className="whitespace-nowrap text-sm text-muted-foreground">
          {item.requestedBy.name ?? item.requestedBy.email}
        </TD>
      );

    case "owner":
      return (
        <TD className="whitespace-nowrap text-sm text-muted-foreground">
          {item.owner ? (item.owner.name ?? item.owner.email) : <Vacio />}
        </TD>
      );

    case "impact":
      return (
        <TD className="whitespace-nowrap text-sm">
          {item.impact ? (
            IMPACT_LABELS[item.impact as keyof typeof IMPACT_LABELS]
          ) : (
            <Badge tone="neutral">Not assessed</Badge>
          )}
        </TD>
      );

    case "urgency":
      return (
        <TD className="whitespace-nowrap text-sm">
          {item.urgency ? (
            URGENCY_LABELS[item.urgency as keyof typeof URGENCY_LABELS]
          ) : (
            <Vacio />
          )}
        </TD>
      );

    case "score":
      return (
        <TD className="tabular-nums text-sm">
          {/* Sin evaluar no tiene puntaje: mostrar 0 sería decir "vale poco". */}
          {item.score ?? <Vacio />}
        </TD>
      );

    case "priority":
      return (
        <TD>
          {item.priority ? (
            <Badge tone={DEMAND_PRIORITY_TONE[item.priority as DemandPriorityName]}>
              {item.priority}
            </Badge>
          ) : (
            <Vacio />
          )}
        </TD>
      );

    case "okrRef":
      return (
        <TD className="text-xs">
          {item.okrRef?.trim() ? (
            <span className="font-mono text-muted-foreground">{item.okrRef}</span>
          ) : (
            <Vacio />
          )}
        </TD>
      );

    case "kpiNote":
      return (
        <TD className="max-w-48 text-xs">
          <Texto value={item.kpiNote} clamp />
        </TD>
      );

    case "tshirt":
      return (
        <TD className="whitespace-nowrap text-sm">
          {item.tshirt ? (
            <>
              {item.tshirt}{" "}
              <span className="text-xs text-muted-foreground">
                {TSHIRT_GLOSS[item.tshirt as keyof typeof TSHIRT_GLOSS]}
              </span>
            </>
          ) : (
            <Vacio />
          )}
        </TD>
      );

    case "rank":
      return (
        <TD className="tabular-nums text-sm">{item.rank ?? <Vacio />}</TD>
      );

    case "dependsOnTribes":
      return (
        <TD className="text-xs text-muted-foreground">
          {item.dependsOnTribes.length > 0 ? (
            item.dependsOnTribes.join(", ")
          ) : (
            <Vacio />
          )}
        </TD>
      );

    case "dependsOn":
      return (
        <TD className="whitespace-nowrap font-mono text-xs text-muted-foreground">
          {item.dependsOn.length > 0 ? (
            item.dependsOn.map((d) => d.dependsOn.code).join(", ")
          ) : (
            <Vacio />
          )}
        </TD>
      );

    case "dependencyNotes":
      return (
        <TD className="max-w-xs">
          <Texto value={item.dependencyNotes} clamp />
        </TD>
      );

    case "techRef":
      return (
        <TD className="max-w-xs">
          <Texto value={item.techRef} clamp />
        </TD>
      );

    case "disposition":
      return (
        <TD className="whitespace-nowrap text-sm">
          {item.disposition ? (
            DISPOSITION_LABELS[item.disposition as DispositionName]
          ) : (
            <Vacio />
          )}
        </TD>
      );

    case "submittedAt":
      return (
        <TD className="whitespace-nowrap text-xs text-muted-foreground">
          {item.submittedAt.toLocaleDateString("en-GB")}
        </TD>
      );
  }
}
