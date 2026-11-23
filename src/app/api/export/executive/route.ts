import { guardExport } from "@/lib/export-guard";
import { getActiveSquad } from "@/lib/squad-context";
import { getExecutiveData } from "@/modules/exports/executive";
import { renderExecutivePdf } from "@/modules/exports/executive-pdf";
import { formatDateTime } from "@/lib/dates";

export const runtime = "nodejs";

export async function GET() {
  // Sesión y freno de volumen: una descarga barre tablas enteras.
  const guard = await guardExport();
  if (!guard.ok) return guard.response;

  /*
    El alcance sale de la sesión y no de la query. Antes se leía `squadId` del
    URL: cualquiera podía pedir el de otra tribu, o no mandar ninguno y llevarse
    todo. Un exportable es una lectura como cualquier otra y tiene que respetar
    el mismo límite.
  */
  const active = await getActiveSquad();
  const data = await getExecutiveData(active.scopeIds);
  const buf = await renderExecutivePdf(data, formatDateTime(new Date()));

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="informe-ejecutivo.pdf"`,
    },
  });
}
