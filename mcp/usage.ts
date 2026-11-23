/**
 * Medición del volumen del servidor MCP.
 *
 * Existe para poder decidir el límite de `rate-limit.ts` con números: cuántas
 * llamadas por minuto necesita de verdad un uso automatizado, cuántas se
 * rechazaron y qué herramientas las explican. Sin esto, subir el techo es
 * adivinar.
 *
 * Se cuenta por identidad y por minuto de reloj, y se escribe **una línea por
 * minuto** cuando ese minuto se cierra —al llegar la primera llamada del minuto
 * siguiente—, no una por llamada: el log de un asistente en bucle sería ilegible
 * y el número que importa es el agregado. El costo es que el último minuto de
 * una corrida aparece recién con la próxima llamada de esa persona; la línea
 * lleva el minuto al que corresponde, así que no se confunde.
 *
 * Los minutos de uso humano no se escriben: por debajo de un cuarto del límite
 * y sin rechazos no aportan nada a la decisión.
 *
 * En memoria del proceso, por la misma razón que el límite.
 */

const MINUTO_MS = 60_000;

interface Minuto {
  inicio: number;
  permitidas: number;
  rechazadas: number;
  herramientas: Map<string, number>;
}

const minutos = new Map<string, Minuto>();

type Sink = (linea: string) => void;
let sink: Sink = (linea) => console.log(linea);

/**
 * Qué pide una petición JSON-RPC: el nombre de la herramienta en `tools/call` y
 * el método en el resto (`initialize`, `tools/list`…), que también gastan
 * presupuesto. Un lote trae varias.
 */
export function requestedTools(body: unknown): string[] {
  const mensajes = Array.isArray(body) ? body : [body];
  return mensajes.flatMap((m) => {
    if (!m || typeof m !== "object") return [];
    const { method, params } = m as { method?: unknown; params?: { name?: unknown } };
    if (method === "tools/call" && typeof params?.name === "string") return [params.name];
    return typeof method === "string" ? [method] : [];
  });
}

function escribir(identity: string, m: Minuto, max: number): void {
  if (m.rechazadas === 0 && m.permitidas < max / 4) return;
  const herramientas = [...m.herramientas]
    .sort((a, b) => b[1] - a[1])
    .map(([nombre, n]) => `${nombre}:${n}`)
    .join(",");
  sink(
    `[mcp:volumen] ${identity} minuto=${new Date(m.inicio).toISOString()} ` +
      `permitidas=${m.permitidas} rechazadas=${m.rechazadas} limite=${max} ` +
      `herramientas=${herramientas}`
  );
}

/** Registra una petición ya juzgada por el límite. */
export function recordUsage(
  identity: string,
  { allowed, tools, max }: { allowed: boolean; tools: string[]; max: number },
  now = Date.now()
): void {
  const inicio = now - (now % MINUTO_MS);
  let m = minutos.get(identity);
  if (m && m.inicio !== inicio) {
    escribir(identity, m, max);
    m = undefined;
  }
  if (!m) {
    m = { inicio, permitidas: 0, rechazadas: 0, herramientas: new Map() };
    minutos.set(identity, m);
  }
  if (allowed) m.permitidas++;
  else m.rechazadas++;
  for (const t of tools) m.herramientas.set(t, (m.herramientas.get(t) ?? 0) + 1);
}

/** Sólo para las pruebas. */
export function resetUsage(capturar?: Sink): void {
  minutos.clear();
  sink = capturar ?? ((linea) => console.log(linea));
}
