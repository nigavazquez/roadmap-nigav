import {
  checkRate as check,
  resetRateLimit,
  type RateVerdict,
} from "@/lib/rate-limit";

/**
 * Límite de volumen del servidor MCP.
 *
 * La cuenta es la de `@/lib/rate-limit`, compartida con las descargas de la
 * aplicación: es el mismo problema —algo automatizado que barre datos más
 * rápido de lo que una persona podría— y tener dos implementaciones era
 * garantizar que en algún momento difieran. Lo propio de acá son los números y
 * que se puedan cambiar por variables de entorno sin desplegar.
 *
 * El presupuesto va por identidad y prefijado con `mcp:`: una descarga no
 * consume las llamadas del asistente ni al revés.
 */

/**
 * Holgado a propósito. Una persona no llega ni cerca; un asistente que lee un
 * tablero y después veinte tareas tampoco. El objetivo no es la precisión sino
 * que un bucle no tire abajo la aplicación.
 *
 * Era 120 y se duplicó en la fase de prueba: el uso que se busca son corridas
 * automatizadas que auditan una tribu entera, y frenarlas es frenar la adopción.
 * El número definitivo sale de lo que mida `usage.ts`.
 */
const DEFAULT_MAX = 240;
const DEFAULT_WINDOW_MS = 60_000;

function config() {
  return {
    max: Number(process.env.ROADMAP_MCP_RATE_MAX) || DEFAULT_MAX,
    windowMs:
      Number(process.env.ROADMAP_MCP_RATE_WINDOW_MS) || DEFAULT_WINDOW_MS,
  };
}

export type { RateVerdict };
export { resetRateLimit };

/** El techo vigente, para quien mide el volumen contra él. */
export function rateMax(): number {
  return config().max;
}

export function checkRate(identity: string, now = Date.now()): RateVerdict {
  return check(`mcp:${identity}`, config(), now);
}
