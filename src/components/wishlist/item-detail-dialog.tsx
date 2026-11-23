"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gauge, Pencil } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { WishlistRow } from "@/modules/wishlist/queries";
import type { Option, TriageFormValues } from "@/modules/wishlist/form-values";
import {
  DEMAND_PRIORITY_TONE,
  DISPOSITION_LABELS,
  IMPACT_LABELS,
  TSHIRT_GLOSS,
  URGENCY_LABELS,
  type DemandPriorityName,
  type DispositionName,
} from "@/config/demand";
import { EditItemDialog } from "./edit-dialog";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="border-b border-border pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </h4>
  );
}

/** Un campo de sólo lectura. El vacío se muestra como vacío, igual que en la tabla. */
function Dato({
  label,
  children,
  wide,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const vacio =
    children == null ||
    children === false ||
    (typeof children === "string" && !children.trim());
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm">
        {vacio ? <span className="text-muted-foreground">—</span> : children}
      </dd>
    </div>
  );
}

const persona = (p: { name: string | null; email: string | null } | null) =>
  p ? (p.name ?? p.email) : null;

/**
 * El pedido completo, para leerlo. La tabla corta los textos largos y sólo
 * muestra las columnas elegidas; acá va **todo**, incluso lo vacío, por la
 * misma razón que el formulario de edición: ver el hueco es lo que dice qué
 * falta completar.
 *
 * Se abre desde la URL (`?item=`) para que un pedido se pueda compartir con un
 * enlace, y cerrarlo vuelve a la tabla sin perder los filtros.
 */
export function ItemDetailDialog({
  item,
  closeHref,
  triageValues,
  people,
  locked,
}: {
  item: WishlistRow;
  closeHref: string;
  triageValues: TriageFormValues;
  people: Option[];
  locked: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const close = () => router.replace(closeHref, { scroll: false });

  if (editing) {
    return (
      <EditItemDialog
        itemId={item.id}
        code={item.code}
        defaultValues={triageValues}
        people={people}
        open
        onOpenChange={(n) => !n && setEditing(false)}
      />
    );
  }

  return (
    <Dialog open onOpenChange={(n) => !n && close()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="pr-6">
            <span className="mr-2 font-mono text-sm text-muted-foreground">
              {item.rank != null && `#${item.rank} · `}
              {item.code}
            </span>
            {item.title}
          </DialogTitle>
          <DialogDescription>
            {item.round.tribe} · {item.round.quarter} {item.round.year} · filed{" "}
            {item.submittedAt.toLocaleDateString("en-GB")}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5">
          <section className="space-y-3">
            <SectionTitle>The request</SectionTitle>
            <dl className="space-y-3">
              <Dato label="Problem or need">{item.problem}</Dato>
              <Dato label="Expected business outcome">{item.outcome}</Dato>
            </dl>
          </section>

          <section className="space-y-3">
            <SectionTitle>Who and to whom</SectionTitle>
            <dl className="grid gap-3 sm:grid-cols-2">
              <Dato label="Requesting area">{item.requesterArea}</Dato>
              <Dato label="Tribe being asked">{item.tribe}</Dato>
              <Dato label="Requested by">{persona(item.requestedBy)}</Dato>
              <Dato label="Owner">{persona(item.owner)}</Dato>
            </dl>
          </section>

          <section className="space-y-3">
            <SectionTitle>Impact</SectionTitle>
            <dl className="grid gap-3 sm:grid-cols-2">
              <Dato label="OKR it serves">
                {item.okrRef?.trim() && (
                  <span className="font-mono">{item.okrRef}</span>
                )}
              </Dato>
              <Dato label="KPI impacted">{item.kpiNote}</Dato>
              <Dato label="Impact">
                {item.impact &&
                  IMPACT_LABELS[item.impact as keyof typeof IMPACT_LABELS]}
              </Dato>
              <Dato label="Urgency">
                {item.urgency &&
                  URGENCY_LABELS[item.urgency as keyof typeof URGENCY_LABELS]}
              </Dato>
              <Dato label="Score and priority">
                {item.score != null && (
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums">{item.score}</span>
                    {item.priority && (
                      <Badge
                        tone={
                          DEMAND_PRIORITY_TONE[item.priority as DemandPriorityName]
                        }
                      >
                        {item.priority}
                      </Badge>
                    )}
                  </span>
                )}
              </Dato>
              <Dato label="Size">
                {item.tshirt && (
                  <>
                    {item.tshirt}{" "}
                    <span className="text-xs text-muted-foreground">
                      {TSHIRT_GLOSS[item.tshirt as keyof typeof TSHIRT_GLOSS]}
                    </span>
                  </>
                )}
              </Dato>
            </dl>
          </section>

          <section className="space-y-3">
            <SectionTitle>Dependencies and notes</SectionTitle>
            <dl className="grid gap-3 sm:grid-cols-2">
              <Dato label="Tribes it depends on">
                {item.dependsOnTribes.length > 0 &&
                  item.dependsOnTribes.join(", ")}
              </Dato>
              <Dato label="Waits for">
                {item.dependsOn.length > 0 && (
                  <ul className="space-y-0.5">
                    {item.dependsOn.map((d) => (
                      <li key={d.dependsOn.id}>
                        <span className="font-mono text-xs text-muted-foreground">
                          {d.dependsOn.code}
                        </span>{" "}
                        {d.dependsOn.title}
                      </li>
                    ))}
                  </ul>
                )}
              </Dato>
              <Dato label="Dependency detail" wide>
                {item.dependencyNotes}
              </Dato>
              <Dato label="Tech note" wide>
                {item.techRef}
              </Dato>
            </dl>
          </section>

          <section className="space-y-3">
            <SectionTitle>Decision</SectionTitle>
            <dl className="grid gap-3 sm:grid-cols-2">
              <Dato label="Decision">
                {item.disposition && (
                  <>
                    {DISPOSITION_LABELS[item.disposition as DispositionName]}
                    {item.duplicateOf &&
                      ` of ${item.duplicateOf.code} · ${item.duplicateOf.title}`}
                  </>
                )}
              </Dato>
              <Dato label="Order">{item.rank != null && `#${item.rank}`}</Dato>
              {item.discardReason?.trim() && (
                <Dato label="Reason for discarding" wide>
                  {item.discardReason}
                </Dato>
              )}
            </dl>
          </section>
        </DialogBody>

        <DialogFooter>
          <Button asChild variant="outline">
            <Link href={`/wishlist/${item.id}/estimar`}>
              <Gauge /> Estimate
            </Link>
          </Button>
          <Button onClick={() => setEditing(true)} disabled={locked}>
            <Pencil /> Edit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
