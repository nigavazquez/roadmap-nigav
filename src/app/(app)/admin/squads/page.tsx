import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/rbac/session";
import { listSquads } from "@/modules/squads/queries";
import { toSquadFormValues } from "@/modules/squads/form-values";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CreateSquadButton } from "@/components/squads/create-squad-button";
import { SquadActionsMenu } from "@/components/squads/squad-actions-menu";

export const metadata: Metadata = { title: "Squads" };

export default async function SquadsAdminPage() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/dashboard");

  const squads = await listSquads();

  return (
    <div>
      <PageHeader
        title="Squads"
        description="Technology area teams, their tribes and lead. Every roadmap belongs to a squad."
      >
        <CreateSquadButton />
      </PageHeader>

      <Table>
        <THead>
          <TR>
            <TH>Squad</TH>
            <TH>Tribes</TH>
            <TH>Lead</TH>
            <TH>Roadmaps</TH>
            <TH>Status</TH>
            <TH aria-label="Actions" />
          </TR>
        </THead>
        <TBody>
          {squads.map((s) => (
            <TR key={s.id}>
              <TD className="font-medium">{s.name}</TD>
              <TD>
                <div className="flex flex-wrap gap-1">
                  {s.tribes.map((t) => (
                    <Badge key={t} tone="info">
                      {t}
                    </Badge>
                  ))}
                </div>
              </TD>
              {/*
                Quién conduce ya no es un campo del squad: son sus integrantes
                con rol Technical Lead. Pueden ser ninguno —y entonces hay algo
                que arreglar en el padrón, así que se dice— o varios.
              */}
              <TD className="text-muted-foreground">
                {(() => {
                  const tls = s.members.filter(
                    (m) => m.role === "TECHNICAL_LEAD"
                  );
                  if (tls.length === 0)
                    return <span className="text-2xs">No Technical Lead</span>;
                  return tls.map((m) => m.name ?? m.email).join(", ");
                })()}
              </TD>
              <TD className="text-muted-foreground">{s._count.roadmaps}</TD>
              <TD>
                {s.isActive ? (
                  <Badge tone="success">Active</Badge>
                ) : (
                  <Badge tone="neutral">Inactive</Badge>
                )}
              </TD>
              <TD className="text-right">
                <SquadActionsMenu
                  id={s.id}
                  name={s.name}
                  values={toSquadFormValues(s)}
                />
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  );
}
