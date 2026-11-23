import { guardExport } from "@/lib/export-guard";
import { getActiveSquad } from "@/lib/squad-context";
import { getExecutiveSummary } from "@/modules/executive/queries";
import { buildExecutiveHtml } from "@/modules/executive/html";

export const runtime = "nodejs";

/** Slug ASCII simple para el nombre de archivo (acentos/símbolos → "-"). */
function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "roadmap"
  );
}

/**
 * Resumen ejecutivo como HTML autocontenido.
 *  - `?roadmapId=` acota el resumen a ese roadmap (sin él, es global).
 *  - `?download=1` fuerza la descarga; inline por defecto.
 */
export async function GET(request: Request) {
  // Sesión y freno de volumen: una descarga barre tablas enteras.
  const guard = await guardExport();
  if (!guard.ok) return guard.response;

  const params = new URL(request.url).searchParams;
  const download = params.get("download") === "1";
  const roadmapId = params.get("roadmapId") ?? undefined;
  /*
    El alcance sale de la sesión y no de la query. Antes se leía `squadId` del
    URL: cualquiera podía pedir el de otra tribu, o no mandar ninguno y llevarse
    todo. Un exportable es una lectura como cualquier otra y tiene que respetar
    el mismo límite.
  */
  const active = await getActiveSquad();

  const summary = await getExecutiveSummary(roadmapId, active.scopeIds);
  const html = buildExecutiveHtml(summary);

  const headers: Record<string, string> = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  };
  if (download) {
    const scope = roadmapId ? slugify(summary.scopeLabel) : "global";
    headers["Content-Disposition"] = `attachment; filename="executive-summary-${scope}-${summary.today}.html"`;
  }

  return new Response(html, { headers });
}
