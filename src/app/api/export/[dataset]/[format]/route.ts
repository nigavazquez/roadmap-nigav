import { guardExport } from "@/lib/export-guard";
import { getActiveSquad } from "@/lib/squad-context";
import {
  getExportDataset,
  type DatasetKey,
} from "@/modules/exports/datasets";
import { buildCsv, buildXlsx, XLSX_MIME } from "@/modules/exports/format";

const DATASETS = new Set<DatasetKey>([
  "projects",
  "tasks",
  "risks",
  "blockers",
  "kpis",
]);

export async function GET(
  req: Request,
  { params }: { params: Promise<{ dataset: string; format: string }> }
) {
  // Sesión y freno de volumen: una descarga barre tablas enteras.
  const guard = await guardExport();
  if (!guard.ok) return guard.response;

  const { dataset, format } = await params;
  if (!DATASETS.has(dataset as DatasetKey)) {
    return new Response("Invalid dataset", { status: 400 });
  }

  const url = new URL(req.url);
  /*
    El alcance sale de la sesión y no de la dirección.

    Antes venía en el querystring, y como encima el parámetro se llamaba
    `squadId` cuando el filtro espera `squadIds`, nunca llegaba: pedir
    /api/export/tasks/csv a secas devolvía el trabajo de todas las tribus a
    cualquiera con sesión. El objeto va literal en la llamada a propósito, para
    que TypeScript avise si un nombre vuelve a no coincidir —armarlo en una
    variable intermedia es lo que apagó ese aviso—.
  */
  const active = await getActiveSquad();
  const ds = await getExportDataset(dataset as DatasetKey, {
    roadmapId: url.searchParams.get("roadmapId") ?? undefined,
    projectId: url.searchParams.get("projectId") ?? undefined,
    squadIds: active.scopeIds,
  });

  if (format === "csv") {
    return new Response(buildCsv(ds), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${ds.filename}.csv"`,
      },
    });
  }

  if (format === "xlsx") {
    const buf = await buildXlsx(ds);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": XLSX_MIME,
        "Content-Disposition": `attachment; filename="${ds.filename}.xlsx"`,
      },
    });
  }

  return new Response("Invalid format", { status: 400 });
}
