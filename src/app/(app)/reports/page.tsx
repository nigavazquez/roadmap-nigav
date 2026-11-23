import type { Metadata } from "next";
import {
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  FileType,
} from "lucide-react";
import { requireUser } from "@/lib/rbac/session";
import { getActiveSquad } from "@/lib/squad-context";
import { PageHeader } from "@/components/shared/page-header";
import { SquadChip } from "@/components/shared/squad-chip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DATASET_LABELS, type DatasetKey } from "@/modules/exports/datasets";

export const metadata: Metadata = { title: "Reportes" };

const DATASETS = Object.keys(DATASET_LABELS) as DatasetKey[];

export default async function ReportsPage() {
  await requireUser();
  const active = await getActiveSquad();
  const q = active.squadId ? `?squadId=${active.squadId}` : "";

  return (
    <div>
      <PageHeader
        title="Reports and exports"
        description="Download listings and the executive report to present to management."
        titleBadge={<SquadChip squad={active.squad} tribe={active.tribe} />}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileType className="size-4 text-primary" />
              Informe ejecutivo
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Portfolio summary with key indicators, project status and top risks, as PDF.
            </p>
            <Button asChild>
              <a href={`/api/export/executive${q}`}>
                <FileType />
                Download PDF
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileBarChart2 className="size-4 text-primary" />
              Listados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {DATASETS.map((key) => (
                <li
                  key={key}
                  className="flex items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <span className="text-sm font-medium">
                    {DATASET_LABELS[key]}
                  </span>
                  <div className="flex gap-2">
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/export/${key}/csv${q}`}>
                        <FileText />
                        CSV
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/export/${key}/xlsx${q}`}>
                        <FileSpreadsheet />
                        Excel
                      </a>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
